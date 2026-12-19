"""Démonstration intégrée isolée, sans courtier ni matériel."""
import os,sys,subprocess,secrets,threading,time
from pathlib import Path
from getpass import getpass
import psycopg
from dotenv import set_key
NAME="smartparking_labo26"
def prepare():
    os.chdir(Path(__file__).resolve().parent)
    if Path('.env').exists():
        raise SystemExit('Ce dossier est déjà configuré. Utilisez 02-LANCER ou une nouvelle extraction.')
    user=input('Utilisateur PostgreSQL [postgres] : ').strip() or 'postgres'
    pw=getpass('Mot de passe PostgreSQL local : ')
    with psycopg.connect(host='127.0.0.1',port=5432,user=user,password=pw,dbname='postgres',autocommit=True) as c:
        if c.execute('select 1 from pg_database where datname=%s',(NAME,)).fetchone():
            raise SystemExit('La base de test existe déjà. Réutilisez le premier dossier ou choisissez le mode existant du guide.')
        c.execute('CREATE DATABASE smartparking_labo26')
    Path('.env').write_text('',encoding='utf8')
    for key,value in dict(DB_USER=user,DB_PASSWORD=pw,DB_PORT='5432',DB_HOST='127.0.0.1',DB_NAME=NAME,PARK_SECRET=secrets.token_hex(48),MQTT_ENABLED='false',MQTT_ALLOW_COMMANDS='false',APP_NAME='Smart Parking LAB 2.6').items():
        set_key('.env',key,value)
        os.environ[key]=value
    subprocess.run([sys.executable,'setup_web.py','--fresh'],check=True)
    subprocess.run([sys.executable,'setup_mobile.py'],check=True)
    print('Base de test prête.')
def simulate():
    from app.config import settings
    from app.database import SessionLocal
    from serial_parking import record
    if settings.DB_NAME!=NAME or settings.DB_HOST!='127.0.0.1' or settings.MQTT_ENABLED or settings.MQTT_ALLOW_COMMANDS:
        raise SystemExit('Simulation refusée en dehors de la base locale de test.')
    values=[40,8,40,8,50,50]
    def inputs():
        while True:
            try:parts=input().split()
            except EOFError:return
            if len(parts)==2 and parts[0] in '123456' and len(parts[0])==1 and parts[1] in ['libre','occupe','perdu']:
                values[int(parts[0])-1]={'libre':40,'occupe':8,'perdu':None}[parts[1]]
                print('S1 à S6',values,flush=True)
            else:print('Exemples : 1 occupe | 1 libre | 1 perdu')
    print('SIMULATION S1 à S6. Tapez 1 occupe, 1 libre ou 1 perdu puis Entrée. Ctrl+C pour fermer.',flush=True)
    threading.Thread(target=inputs,daemon=True).start()
    while True:
        with SessionLocal.begin() as db:record(db,values.copy())
        time.sleep(3)
if __name__=='__main__':
    if '--init' in sys.argv:prepare()
    else:simulate()
