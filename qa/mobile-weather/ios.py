import json, os, subprocess

def apple(*args):
    return subprocess.check_output(['xcrun','simctl',*args], text=True)

inventory=json.loads(apple('list','-j','devices','available'))['devices']
choices=[]
for runtime,devices in inventory.items():
    if '.iOS-' not in runtime:
        continue
    version=tuple(int(x) for x in runtime.split('.iOS-')[-1].split('-'))
    for device in devices:
        if device.get('isAvailable') and 'iPhone' in device['name']:
            choices.append((version,device))
if not choices:
    raise SystemExit('No iOS simulator runtime installed on this runner')
newest=max(v for v,_ in choices)
devices=[d for v,d in choices if v==newest]
device=min(devices,key=lambda d:('SE' not in d['name'] and 'mini' not in d['name'],'Max' in d['name'] or 'Plus' in d['name'],len(d['name']),d['name']))
udid=device['udid']
print('Using iOS',newest,device['name'],flush=True)
if device['state']!='Booted':
    apple('boot',udid)
apple('bootstatus',udid,'-b')
with open(os.environ['GITHUB_ENV'],'a') as f:
    f.write('WEATHER_SIM_UDID='+udid+'\n')
