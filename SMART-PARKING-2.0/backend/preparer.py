"""Choix explicite de la base, sauvegarde avant migration et reprise du .env local."""
import os,sys,subprocess,shutil
from pathlib import Path
from datetime import datetime
from dotenv import set_key
os.chdir(Path(__file__).resolve().parent)
def run(*args,**kw):
    subprocess.run(list(map(str,args)),check=True,**kw)

def main():
    config=Path('.env')
    if not config.exists():
        mode=input('1 = base existante smart_parking_db | 2 = nouveau laboratoire isole | autre = quitter : ').strip()
        if mode=='2':
            run(sys.executable,'laboratoire.py','--init')
            return
        if mode!='1':raise SystemExit('Installation interrompue.')
        source=Path.home()/'SmartParking28/backend/.env'
        if not source.is_file():
            source=Path.home()/'OneDrive/Desktop/Projects/SMART-PARKING-2.0/backend/.env'
        if source.is_file():
            print('Configuration proposée',source)
            other=input('Entrée pour accepter ou chemin complet vers un autre fichier .env : ').strip().strip('"')
            if other:source=Path(other)
        if not source.is_file():
            source=Path(input('Chemin complet de votre fichier backend/.env : ').strip().strip('"'))
        if not source.is_file():raise SystemExit('Fichier .env introuvable.')
        shutil.copyfile(source,config)
        set_key(str(config),'MQTT_ENABLED','false')
        set_key(str(config),'MQTT_ALLOW_COMMANDS','false')
    from app.config import settings as cfg
    from app.database import engine
    from sqlalchemy import text
    if cfg.DB_HOST not in ('127.0.0.1','localhost','::1') or cfg.DB_NAME not in ('smart_parking_db','smartparking_labo26'):
        raise SystemExit("Cible inattendue. Vérifiez backend/.env et vos variables système.")
    with engine.connect() as c:
        name=c.scalar(text('SELECT current_database()'))
        if name!=cfg.DB_NAME:raise SystemExit('Base inattendue')
        for table in ('reservations','parking_places','web_users','site_settings','parking_sessions'):
            if not c.scalar(text("SELECT to_regclass(:n)"),dict(n='public.'+table)):
                raise SystemExit('Schéma imprévu, table absente : '+table)
    print('Base locale à sauvegarder et mettre à jour :',name)
    if input('Tapez OUI pour continuer : ').strip()!='OUI':raise SystemExit('Aucune migration.')
    tools=Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'PostgreSQL/18/bin'
    folder=Path.home()/'SmartParking-Sauvegardes'
    folder.mkdir(exist_ok=True)
    backup=folder/(name+'-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.backup')
    env={**os.environ,'PGPASSWORD':cfg.DB_PASSWORD}
    run(tools/'pg_dump.exe','--no-password','-Fc','-h',cfg.DB_HOST,'-p',cfg.DB_PORT,'-U',cfg.DB_USER,'-d',name,'-f',backup,env=env)
    run(tools/'pg_restore.exe','--list',backup,stdout=subprocess.DEVNULL)
    print('Archive de sauvegarde vérifiée (catalogue) :',backup)
    run(sys.executable,'setup_web.py')
    run(sys.executable,'setup_mobile.py')
if __name__=='__main__':main()
