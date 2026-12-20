"""API de laboratoire hors production. Aucune donnée d'utilisateur."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from fastapi import FastAPI,Path as Param
from fastapi.responses import FileResponse
import json
root=Path(__file__).resolve().parent
model=json.loads((root/'grille_demo.json').read_text(encoding='utf8'))
app=FastAPI(title="Smart Parking • Simulation 2026",description="Grille synthétique uniquement. Ne pas exposer sur Internet.")
@app.get('/')
def home():
    return FileResponse(root/'Demo.html')
@app.get('/health')
def health():
    return {'source':'simulation','modele':model['modele']}
def scores(ms):
    dt=datetime.fromtimestamp(ms/1000,ZoneInfo('Africa/Casablanca'))
    day=model['grille'].get(dt.date().isoformat())
    if not day or not 7<=dt.hour<20:return [None]*4
    return day[(dt.hour-7)*2+dt.minute//30]
@app.get('/mobile/forecast/{ts}')
def forecast(ts:int=Param(gt=0,lt=4102444800000),window:bool=False):
    if window:return [scores(ts+i*1800000) for i in range(7)]
    return scores(ts)
