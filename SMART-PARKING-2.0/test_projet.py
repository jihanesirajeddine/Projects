"""Lancer depuis la racine SMART-PARKING-2.0 avec le Python du backend."""
from pathlib import Path
import sys, os, subprocess, shutil, json, tempfile, time
from urllib.request import urlopen
from datetime import datetime
R=Path.cwd()
if not (R/'backend/app').is_dir():sys.exit('Se placer dans SMART-PARKING-2.0')
report=R/('Bilan-SP-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.txt')
errors=[]
def log(msg):
    print(msg,flush=True)
    with report.open('a',encoding='utf8') as f:print(msg,file=f)
def test(name,fn):
    print('Test :',name,flush=True)
    try:log('[OK] '+name+' '+str(fn() or ''))
    except Exception as exc:
        errors.append(name)
        log('[A VERIFIER] '+name+' - '+str(exc)[-1300:])
def run(folder,*args):
    exe=shutil.which(args[0]) or args[0]
    p=subprocess.run([exe,*args[1:]],cwd=folder,capture_output=True,timeout=300,env=dict(os.environ,PYTHONUTF8='1'))
    out=(p.stdout+b'\n'+p.stderr).decode('utf8','replace').strip()
    if p.returncode:raise RuntimeError(out[:1200] or 'code '+str(p.returncode))
    return out[-180:]
def get(port,path='/'):
    with urlopen('http://127.0.0.1:'+str(port)+path,timeout=8) as u:return u.read()
def health():
    d=json.loads(get(8000,'/health'))
    if (d.get('status'),d.get('database'),d.get('mqtt'))!=('healthy','connected','connected'):raise RuntimeError(str(d))
    return d
def web():
    if b'html' not in get(5173).lower():raise ValueError('Page HTML absente')
def mobile():
    if b'packager-status:running' not in get(8081,'/status'):raise ValueError('Metro absent')
def firmware():
    with tempfile.TemporaryDirectory(prefix='sp34-') as tmp:
        t=Path(tmp)
        (t/'src').mkdir()
        shutil.copy2(R/'main.cpp',t/'src/main.cpp')
        shutil.copy2(R/'platformio.ini',t/'platformio.ini')
        return run(t,'pio','run')
def mqtt():
    out=subprocess.run(['docker','exec','smart-parking-mosquitto','mosquitto_sub','-R','-t','smartparking2/demo/sensors/all','-C','5','-W','25'],timeout=32,capture_output=True)
    rows=[json.loads(line) for line in out.stdout.splitlines() if line.strip()]
    if len(rows)!=5:raise ValueError(str(len(rows))+'/5 messages. Verifier le pont et Docker. '+out.stderr.decode(errors='replace')[-180:])
    if any(len(r['distances'])!=6 or len(r['states'])!=6 or r.get('source')!='usb' for r in rows):raise ValueError('Format ou source USB inattendu')
    log('Dernier message USB : '+str(rows[-1]))
    counts=[sum(2<=r['distances'][k]<=400 for r in rows) for k in range(6)]
    detail=' '.join('S%d=%d/5'%(k+1,n) for k,n in enumerate(counts))
    if min(counts)<5:raise ValueError(detail)
    return detail
def db():
    out=run_db()
    log(out)
    if 'sensors/all RECENT' not in out or 'ECART' in out: raise ValueError('Mesure ancienne, absente ou seuils divergents')
def run_db():
    p=subprocess.run([sys.executable,'verifier_mqtt.py'],timeout=30,capture_output=True,env=dict(os.environ,PYTHONUTF8='1'))
    if p.returncode:raise RuntimeError(p.stderr.decode(errors='replace')[-400:])
    return p.stdout.decode(errors='replace').strip()
log('SMART PARKING | '+datetime.now().isoformat(timespec='seconds'))
test('API, PostgreSQL, MQTT',health)
test('Interface web',web)
test('Metro Expo 8081',mobile)
test('Flux USB et distances',mqtt)
test('Derniers messages en base',db)
for name,folder,script in [('Integration serveur','backend','verify_web.py'),('Scores IA serveur','backend','verifier_ia.py'),('Simulation IA','ai_simulation','verifier.py')]:
    test(name,lambda:run(folder,sys.executable,script))
npm='npm.cmd' if os.name=='nt' else 'npm'
test('Build web',lambda:run('frontend-web',npm,'run','build'))
test('TypeScript mobile',lambda:run('mobile-app',npm,'run','check'))
test('Tests mobile',lambda:run('mobile-app',npm,'test'))
test('Compilation ESP32 sans televersement',firmware)
log('A verifier : '+(', '.join(errors) or 'aucune erreur automatique'))
log('Verifier physiquement LCD, places, barrieres et reservation sur les deux interfaces.')
print(report)
sys.exit(bool(errors))
