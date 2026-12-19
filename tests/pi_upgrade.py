"""Test the v10 installer in a temporary tree with simulated Docker and service failure."""
import json
import os
from pathlib import Path
from types import SimpleNamespace
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

PI=Path(__file__).resolve().parents[1]/"pi"
sys.path[:0]=[str(PI),str(PI/"wizarrd")]
import upgrade
import pagewave


class Setup(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir,Path.cwd())
        self.root=Path(tmp.name)
        self.src=self.root/"compose.yml"
        self.src.write_text("services:\n  wizarrd:\n    volumes:\n"+"".join(
            "      - ./old/"+m+".py:/app/abw/"+m+".py:ro\n" for m in ("api","importer",*upgrade.PREVIOUS)))
        self.original=self.src.read_bytes()

    def test_profile_snapshots(self):
        folder=self.root/"statistics-sessions-1-2"
        folder.mkdir()
        (folder/"secret.json").write_text('private')
        (folder/"audio.m4b").write_bytes(b"fixture")
        db=sqlite3.connect(folder/"journal.sqlite3")
        db.execute("CREATE TABLE notes(text)")
        db.execute("INSERT INTO notes VALUES('sample')")
        db.commit()
        pagewave.backup_profile(self.root/"sessions-1-2")
        pagewave.backup_profile(self.root/"sessions-1-2")
        db.close()
        files=list((folder/"backups").iterdir())
        self.assertEqual(len(files),1)
        db=sqlite3.connect(files[0])
        self.assertEqual(db.execute("SELECT text FROM notes").fetchone()[0],"sample")
        db.close()

    def test_portable_planner(self):
        import re
        original = "def execute(root, book):\n    series_dir, name = target_rel(book)\n    return root / series_dir / name\n"
        env = dict(re=re,target_rel=lambda b:(b["series"],b["title"]))
        exec(upgrade.portable_planner(original),env)
        book = dict(series="Shelf: One",title="Example: The Beginning")
        expected = self.root/"Shelf - One"/"Example - The Beginning"
        self.assertEqual(env["execute"](self.root,book),expected)
        expected.mkdir(parents=True)
        self.assertEqual(env["execute"](self.root,book),expected)
        self.assertEqual(book["title"],"Example: The Beginning")
        with self.assertRaises(RuntimeError):
            upgrade.portable_planner("unknown")

    def test_unknown_configuration(self):
        with self.assertRaises(RuntimeError):
            upgrade.overlay(self.src.read_text().replace(":ro",":rw"),"test")

    def test_bad_health_rolls_back(self):
        labels={"com.docker.compose."+k:v for k,v in {
            "service":"wizarrd","project":"fixture","project.config_files":str(self.src),
            "project.working_dir":str(self.root)}.items()}
        restarts=[]
        def fake(*cmd,text=None,timeout=None):
            if cmd[1]=="inspect":
                return json.dumps([dict(Mounts=[dict(Destination="/app/abw/pagewave_cleanup.py")],Config=dict(Labels=labels,Image="local"),Image="sha")])
            if cmd[-1]=="/app/abw/importer.py":
                return '# Pagewave portable folders\ndef execute():\n    series_dir, name = target_rel(book)\n'
            if "cat" in cmd:
                return '# pagewave_approvals.dispatch\n@app.on_event("startup")\ndef pagewave_recover(): pass'
            if "image" in cmd:
                return "sha"
            if "config" in cmd:
                work=next(self.root.glob("pagewave-v10-*"))
                mounts=[dict(source=str(work/(m+".py")),target="/app/abw/"+m+".py",read_only=True)
                        for m in ("api","importer",*upgrade.MODULES)]
                return json.dumps(dict(services=dict(wizarrd=dict(volumes=mounts,image="local"))))
            if "up" in cmd:
                restarts.append(self.src.read_bytes())
            if text:
                compile(text,"inner","exec")
                if "a.health" in text:
                    raise RuntimeError("Failed startup")
            return ""
        mask=os.umask(0o077)
        self.addCleanup(os.umask,mask)
        with patch.object(upgrade,"run",side_effect=fake),patch.object(os,"getuid",return_value=1000,create=True),patch.object(upgrade.time,"sleep"):
            with self.assertRaisesRegex(RuntimeError,"startup checks"):
                upgrade.main(SimpleNamespace(companion=None,check=False))
        self.assertEqual(len(restarts),2)
        self.assertIn(b"pagewave_cleanup",restarts[0])
        self.assertEqual(self.src.read_bytes(),self.original)


if __name__=="__main__":
    unittest.main(verbosity=2)
