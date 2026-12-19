"""Run without Docker, credentials, real VPN changes or internet access."""
import base64
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
from contextlib import ExitStack

spec = importlib.util.spec_from_file_location("watch",Path(__file__).resolve().parents[1]/"pi/wizarrd/vpn_watch.py")
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)
KEY = base64.b64encode(b'x'*32).decode()
ALT = base64.b64encode(b'y'*32).decode()
ORIG = ('[Interface]\nPrivateKey = private\nAddress = local\n[Peer]\nPublicKey = '+KEY+
        '\nAllowedIPs = all\nEndpoint = 1.1.1.1:51820\n').encode()
NEW = w.replace_peer(ORIG,'8.8.8.8',ALT)


class Policy(unittest.TestCase):
    def test_samples(self):
        state={}
        def take(kind,t):
            return w.decision(state,kind,t)
        self.assertEqual(take('site',100),'confirming')
        self.assertEqual(take('site',105),'confirming')
        self.assertEqual(take('site',160),'confirming')
        self.assertEqual(take('site',220),'switch')
        self.assertEqual(take('tunnel',300),'confirming')
        self.assertEqual(take('tunnel',361),'confirming')
        self.assertEqual(take('tunnel',430),'switch')
        self.assertEqual(take('tunnel',900),'confirming')
        for reason in ['offline','paused','inconclusive','ok','starting','route']:
            self.assertEqual(take(reason,960),reason)
            self.assertEqual(state['failures'],0)

    def test_limits(self):
        for history in ([9999],[1000,4000]):
            state={'attempts':history}
            self.assertEqual([w.decision(state,'site',t) for t in (10000,10060,10120)],
                             ['confirming','confirming','hold'])
        self.assertEqual(w.decision({'kind':'site','sampled':110000,'failures':2,
                                     'attempts':[5000,9000]},'site',110060),'switch')

    def test_http_refusal_pause_and_network(self):
        with patch.object(w,'check',return_value=False) as check,patch.object(w,'probe') as probe, \
             patch.object(w,'site_url',return_value='fixture'):
            self.assertEqual(w.site_sample(),'paused')
            probe.assert_not_called()
            check.return_value=True
            probe.side_effect=['http','unknown','network','network','network','ok']
            self.assertEqual([w.site_sample() for _ in range(4)],
                             ['inconclusive','inconclusive','inconclusive','site'])
        for code,body,err in [(0,'403',''),(0,'429',''),(0,'503',''),(60,'000','SSL')]:
            with patch.object(w.subprocess,'run',return_value=Mock(returncode=code,stdout=body,stderr=err)):
                self.assertNotEqual(w.probe('fixture'),'network')

    def test_peer(self):
        self.assertEqual(w.peer(NEW),('8.8.8.8',ALT))
        self.assertEqual(w.replace_peer(NEW,'1.1.1.1',KEY),ORIG)
        for ip in ['127.0.0.1','192.168.3.4']:
            with self.assertRaises(RuntimeError):
                w.replace_peer(ORIG,ip,ALT)
        with self.assertRaises(RuntimeError):
            w.peer(ORIG+ORIG)
        row=dict(server_name='UK#4',wgpubkey=ALT,ips=['8.8.8.8'],hostname='fixture',country='United Kingdom')
        with patch.object(w.socket,'gethostbyname',return_value='9.9.9.9'):
            with self.assertRaises(RuntimeError):
                w.alternative(ORIG,[row],None)

    def test_no_restart_when_rules_missing(self):
        with patch.object(w,'run',return_value='-P OUTPUT ACCEPT'):
            with self.assertRaises(RuntimeError):
                w.protected(ORIG)


class Recovery(unittest.TestCase):
    def setUp(self):
        self.stack=ExitStack()
        self.addCleanup(self.stack.close)
        if not hasattr(w.os,'fchmod'):
            self.stack.enter_context(patch.object(w.os,'fchmod',create=True))
        d=Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.stack.enter_context(patch.multiple(w,BACKUP=d/'old',PROFILE=d/'wg',STATE=d/'state'))
        def stub(name,result=None):
            return self.stack.enter_context(patch.object(w,name,return_value=result))
        self.state={'kind':'site','failures':3,'server':'UK#4'}
        stub('layout')
        stub('verify_only_peers')
        w.PROFILE.write_bytes(ORIG)
        stub('profile').side_effect=lambda:w.PROFILE.read_bytes()
        stub('site_url','fixture')
        stub('servers',[])
        stub('identify','UK#4')
        stub('alternative',(NEW,'UK#9'))
        self.check=stub('check',True)
        self.protected=stub('protected',True)
        self.run=stub('run','')
        self.inspect=stub('inspect')
        self.inspect.side_effect=lambda n:dict(Id='id',HostConfig=dict(NetworkMode='container:id'),
            State=dict(Health=dict(Status='healthy'),Running=False))
        self.probe=stub('probe','ok')

    def test_busy_or_paused(self):
        for answers in ([False],[True,True,False],[True,False],[True,True,True,False]):
            self.check.side_effect=answers
            w.switch(self.state,1000)
            self.assertIn(self.state['status'],('paused','busy'))
            self.assertFalse(self.state.get('pending'))
            self.assertFalse(any('stop' in c.args for c in self.run.call_args_list))

    def test_success(self):
        w.switch(self.state,1000)
        self.assertEqual(w.BACKUP.read_bytes(),ORIG)
        self.assertEqual(w.PROFILE.read_bytes(),NEW)
        self.assertFalse(self.state['pending'])
        self.assertEqual(self.state['last'],'switched')
        self.assertEqual(self.state['server'],'UK#9')
        self.assertEqual(self.state['attempts'],[1000])

    def test_bad_candidate_rolls_back_before_qbit(self):
        self.probe.side_effect=['ok','network']
        w.switch(self.state,1000)
        self.assertEqual(w.PROFILE.read_bytes(),ORIG)
        self.assertEqual(self.state['last'],'restored')
        starts=[c for c in self.run.call_args_list if 'start' in c.args and w.CLIENT in c.args]
        self.assertEqual(len(starts),1)
        self.assertFalse(self.state['pending'])

    def test_unsafe_both_times(self):
        self.protected.side_effect=[True,False,False]
        with self.assertRaises(RuntimeError):
            w.switch(self.state,1000)
        self.assertTrue(self.state['pending'])
        self.assertFalse(any('start' in c.args and w.CLIENT in c.args for c in self.run.call_args_list))

    def test_interrupted(self):
        w.BACKUP.write_bytes(ORIG)
        w.STATE.write_text(w.json.dumps({'pending':True,'from':'UK#4','oldEndpoint':'1.1.1.1','candidate':'8.8.8.8'}))
        w.tick(True)
        self.assertEqual(w.PROFILE.read_bytes(),ORIG)
        self.assertEqual(w.json.loads(w.STATE.read_text())['last'],'restored')


if __name__=='__main__':
    unittest.main(verbosity=2)
