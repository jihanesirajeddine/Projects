import time,sys,json
from urllib.request import urlopen
for _ in range(35):
    try:
        with urlopen('http://127.0.0.1:8000/health',timeout=2) as response:
            if json.load(response).get('database')=='connected':sys.exit(0)
    except Exception:pass
    time.sleep(1)
sys.exit('API indisponible. Consultez le terminal API et PostgreSQL.')
