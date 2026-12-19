"""Offline only. Run in a network-disabled container with a new tmpfs database."""
import json
from . import config, db, audible, pagewave_series as s, pagewave_approvals as api
from . import pagewave_singles as singles

c=db.conn()
assert not c.execute("SELECT 1 FROM book").fetchone()
config.reload(c)
s.health.store.root.joinpath("series-enabled").touch()
series="B00000000S"
def book(n):
    return dict(asin="B00000000"+str(n),title="Amber: Story "+str(n),author="Rae",
        sequence=str(n),lang="en",series="Amber",series_asin=series,language="english",
        series_all=json.dumps([[series,"Amber",str(n)]]),narrator="Tessa",
        content_type="Product",format_type="Unabridged",subtitle=None,cover_url=None,
        runtime_min=500,release_date="2099-01-01" if n==3 else "2024-01-01")
b=book(1)
c.execute("""INSERT INTO book(lang,asin,title,author,series_all,owned,abs_item_id)
    VALUES('en',:asin,:title,:author,:series_all,1,'anchor')""",b)
audible.products=lambda lang,ids:[b]
audible.brief=lambda p,lang:p
audible.series_children=lambda lang,sid:("Amber",[book(1),book(2),book(3),dict(book(4),sequence="1-3")])
assert not singles.duplicate(book(2))
assert singles.duplicate(book(1))
assert singles.duplicate(dict(book(2),sequence=None,series_all=None))
assert not s.confirmed(dict(b,asin="B00000000X"),b)
assert not s.confirmed(dict(b,author="Another"),b)
s.scan()
rows=s.report()
assert len(rows)==1 and rows[0]["exact"] and not rows[0]["linked"],rows
ticket=rows[0]["ticket"]
assert [r["status"] for r in s.perform("seriesView",1,ticket)["rows"]]==["owned","missing","upcoming"]
assert s.perform("seriesView",1,"stale")["state"]=="changed"
cat=s.perform("seriesSearch",1,ticket)
assert [r["volume"] for r in cat["rows"]]==["2"]
assert api.JOBS[cat["ticket"]]["user"]==1
assert s.perform("seriesAuto",1,ticket)["state"]=="seriesTarget"
assert c.execute("select monitored from edition").fetchone()[0]==0
assert c.execute("select auto from series").fetchone()[0]==0
s.linked=lambda b,m:False
assert s.perform("seriesConfirm",1,ticket)["state"]=="changed"
s.linked=lambda b,m:True
assert s.perform("seriesConfirm",1,ticket)["state"]=="seriesLinked"
assert s.report()[0]["linked"]
assert s.perform("seriesMonitor",1,ticket)["state"]=="seriesMonitored"
assert not s.report()
assert c.execute("select monitored from edition").fetchone()[0]==1
assert c.execute("select auto from series").fetchone()[0]==0
assert c.execute("select count(*) from book where owned=0").fetchone()[0]==2
assert not c.execute("select 1 from download").fetchone()
assert s.perform("seriesMonitor",1,ticket)["state"]=="changed"
print("PASS exact, changed identity, listing, scoped choices, metadata confirmation, opt-in monitoring and zero downloads")
