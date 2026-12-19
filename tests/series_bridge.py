"""Owner-session metadata scope and refusal tests. No HTTP."""
import json
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest.mock import Mock, MagicMock
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"pi"))
from missing import Bridge


class SeriesBridge(unittest.TestCase):
    def setUp(self):
        self.bridge=Bridge.__new__(Bridge)
        self.ticket="a"*32
        self.msg=dict(action="seriesAuto",ticket=self.ticket,anchor="wrong",volume="999",series="forged")
        self.target=dict(ticket=self.ticket,series="Amber",volume="1",anchor="book",title="Rain",asin="B000000001",exact=True)
        self.md=dict(title="Rain",asin="B000000001",series=[])
        self.user=SimpleNamespace(books={"alias":("book",{})},
            get=Mock(return_value=dict(id="book",media={"metadata":self.md})),request=MagicMock())
        self.user.request.return_value.__enter__.return_value.status=200
        self.bridge.signed=Mock(side_effect=lambda op,**fields:{
            "seriesView":dict(state="seriesView",item=self.target),
            "seriesAuto":dict(state="seriesTarget",**self.target),
            "seriesConfirm":dict(state="seriesLinked")}[op])

    def test_only_series_sent(self):
        self.assertEqual(self.bridge.run(self.user,self.msg)["state"],"seriesLinked")
        self.user.request.assert_called_once()
        path,verb,body,_=self.user.request.call_args.args
        self.assertEqual((path,verb),("api/items/book/media","PATCH"))
        self.assertEqual(json.loads(body),dict(metadata=dict(series=[dict(name="Amber",sequence="1")])))

    def test_preserves_existing_data(self):
        for change in (dict(series=[dict(name="Another")]),dict(series=[dict(name="Amber",sequence="2")]),
                       dict(lockedFields=["series"]),dict(asin="B000000002"),dict(series=None)):
            self.md.update(series=[],lockedFields=[],asin="B000000001")
            self.md.update(change)
            self.assertEqual(self.bridge.run(self.user,self.msg)["state"],"protected")
        self.user.request.assert_not_called()

    def test_uncertain_or_invisible(self):
        self.target["exact"]=False
        self.assertEqual(self.bridge.run(self.user,self.msg)["state"],"changed")
        self.target["exact"]=True
        self.user.books={}
        self.assertEqual(self.bridge.run(self.user,self.msg)["state"],"changed")
        self.user.request.assert_not_called()


if __name__=="__main__":
    unittest.main()
