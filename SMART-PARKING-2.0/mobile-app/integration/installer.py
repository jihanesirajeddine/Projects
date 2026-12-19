"""Met à jour le serveur synchronisé uniquement, depuis son environnement Python."""
import sys,os,shutil,subprocess
from pathlib import Path
from datetime import datetime
source=Path(__file__).resolve().parent.parent/'gateway/mobile_api.py'
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path.home()/'OneDrive/Desktop/Projects/SMART-PARKING-2.0/backend'
target=root/'app/mobile_api.py'
if not target.is_file() or 'mobile_api.router' not in (root/'app/main.py').read_text(encoding='utf8'):
    raise SystemExit("Serveur synchronisé introuvable. Indiquez le chemin du dossier backend.")
if not (root/'.env').is_file(): raise SystemExit('Fichier backend/.env absent')
backup=target.with_suffix('.py.bak-'+datetime.now().strftime('%Y%m%d%H%M%S%f'))
shutil.copy2(target,backup)
print('Sauvegarde',backup)
try:
    shutil.copyfile(source,target)
    subprocess.run([sys.executable,'-c','from app.mobile_api import Base,engine; Base.metadata.create_all(engine); print("Tables mobiles OK")'],cwd=root,check=True)
except BaseException:
    shutil.copy2(backup,target)
    raise
print('Serveur mis à jour. Relancez Uvicorn.')
