"""Platform-independent batch approval tests. No filesystem or download client access."""
import sys
from pathlib import Path
from types import ModuleType
from unittest.mock import Mock

sys.modules["abw"]=Mock()
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"pi/wizarrd"))
import pagewave_cleanup as m

m.retention=lambda:24
def review(n):
    return (dict(title=str(n),marker=str(n),client_id=str(n)*40),object())
one,two,three=[review(i) for i in (1,2,3)]
def seed(*reviews):
    m.CHECKED={r[0]["marker"]:r for r in reviews}
    m.ROWS=[dict(title=r[0]["title"],marker=r[0]["marker"],size=100) for r in reviews]+[dict(title="Active")]
    m.LAST=m.time.monotonic()
    m.REVIEWS.clear()

jobs=[]
m.POOL.submit=lambda *args:jobs.append(args)
def call(op,ticket="",owner=7):
    return m.handle(dict(op=op,ticket=ticket),owner)
def finish():
    fn,*args=jobs.pop()
    fn(*args)

seed(one)
assert "batchTicket" not in call("cleanupList")
seed(one,two)
info=call("cleanupStatus")["cleanup"]
assert len(info["ids"])==2 and info["size"]==200 and not m.REVIEWS
result=call("cleanupList")
assert "ticket" not in result["rows"][-1]
batch=result["batchTicket"]
assert call("approveCleanup",batch)["state"]=="changed"
assert call("approveCleanupBatch",result["rows"][0]["ticket"])["state"]=="changed"
assert call("approveCleanupBatch",batch,42)["state"]=="changed"
assert not jobs
m.REVIEWS[batch]=(0,*m.REVIEWS[batch][1:])
assert call("approveCleanupBatch",batch)["state"]=="changed"
batch=call("cleanupList")["batchTicket"]
assert call("approveCleanupBatch",batch)["busy"]
assert call("approveCleanupBatch",batch)["state"]=="changed"
assert call("cleanupStatus")["cleanup"] is None
m.scan=lambda hours:({},[])
seen=[]
def remove(item,hours):
    assert hours==24
    seen.append(item)
    if item is one:
        raise m.Keep("Now seeding")
m.remove=remove
m.CHECKED["3"]=three
finish()
assert seen==[one,two] and "1 of 2" in m.NOTICE and "Kept" in m.NOTICE
assert call("approveCleanupBatch",batch)["state"]=="changed"
seed(one,two,three)
seen.clear()
def uncertain(item,hours):
    seen.append(item)
    if item is two:
        raise m.Keep("Unconfirmed") from TimeoutError()
m.remove=uncertain
call("approveCleanupBatch",call("cleanupList")["batchTicket"])
finish()
assert seen==[one,two] and "Stopped" in m.NOTICE
seed(one,two)
m.remove=Mock()
call("approveCleanupBatch",call("cleanupList")["batchTicket"])
finish()
assert m.remove.call_count==2 and "2 of 2" in m.NOTICE and not jobs
print("PASS summary, expiry, scope, single use, exact group, skipped active item and ambiguous failure")
