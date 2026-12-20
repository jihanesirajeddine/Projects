import time,sys,json,socket
from urllib.request import urlopen
from urllib.error import HTTPError

def read(path):
    with urlopen('http://127.0.0.1:8000'+path,timeout=2) as response:
        return json.load(response)

if '--avant' in sys.argv:
    with socket.socket() as s:
        s.settimeout(1)
        if s.connect_ex(('127.0.0.1',8000))==0:
            sys.exit("Port 8000 deja utilise. Fermez l'ancienne API avec Ctrl+C dans sa fenetre puis relancez 02-LANCER.cmd.")
    sys.exit(0)

for _ in range(35):
    try:
        if read('/health').get('database')=='connected':
            routes=read('/openapi.json')['paths']
            for name in ['/api/v1/ai/week','/mobile/recommendations/{ts}']:
                if 'get' not in routes.get(name,{}):
                    sys.exit('API incompatible sur le port 8000. Route absente '+name+'. Verifiez le dossier backend et relancez 02-LANCER.cmd.')
            print('API OK - PostgreSQL et routes de previsions web et mobile detectes.')
            sys.exit(0)
    except HTTPError as e:
        if e.code==404:sys.exit("Serveur incompatible (404). Verifiez le processus sur le port 8000.")
    except (OSError,ValueError,KeyError):pass
    time.sleep(1)
sys.exit('API indisponible. Consultez le terminal API et PostgreSQL.')
