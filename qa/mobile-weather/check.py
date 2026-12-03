import json,sys
from driver import Browser, OUT
device=sys.argv[1]
b=Browser(device)
try:
    b.entry()
    b.shot('entry')
    (OUT/(b.name+'.json')).write_text(json.dumps({'top':b.top,'game':b.game},ensure_ascii=False))
finally:
    b.close()
