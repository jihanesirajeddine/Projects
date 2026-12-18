import tempfile, csv, json
from pathlib import Path
from predict import train,prob,features
with tempfile.TemporaryDirectory() as folder:
    data=Path(folder)/'historique.csv'
    model=Path(folder)/'model.json'
    with data.open('w',newline='') as f:
        w=csv.writer(f)
        w.writerow(['timestamp_ms','place','free'])
        for h in range(96):
            for i in range(4):w.writerow([1750000000000+h*3600000,'P'+str(i+1),int((i+h)%3>0)])
    train(data,model)
    assert 0<prob(json.loads(model.read_text()),features('P2',1750000000000))<1
    print('Essai sur données artificielles uniquement')
