import tempfile, os, time, unittest
from fastapi.testclient import TestClient
tmp=tempfile.TemporaryDirectory()
os.environ['PARK_DB']=tmp.name+'/test.sqlite'
os.environ['PARK_AGENTS']=''
import mobile_api as m

class Journey(unittest.TestCase):
 def test_full(self):
    c=TestClient(m.app)
    def call(op,status=200,**data):
        r=c.post('/mobile/'+op,json=data)
        self.assertEqual(r.status_code,status,r.text)
        return r.json()
    call('state',401)
    user={'name':'Test','email':'test@example.org','password':'example123'}
    a=call('register',**user)
    c.headers.update({'Authorization':'Bearer '+a['token']})
    call('cars',cars=[dict(plate='AB12',model='Car',type='',color='')])
    s=int(time.time()*1000)+60000
    data=dict(start=s,end=s+3600000,place='P2',plate='AB12')
    call('book',409,method='test',cents=1,**data)
    call('book',400,method='fake',**data)
    r=call('book',method='test',cents=500,**data)['rows'][0]
    self.assertEqual(r['payment']['cents'],500)
    self.assertEqual(r['payment']['method'],'test')
    self.assertEqual(r['payment'],call('state')['rows'][0]['payment'])
    call('book',409,**data)
    second=call('register',**{**user,'email':'second@example.org'})
    c.headers.update({'Authorization':'Bearer '+second['token']})
    self.assertNotIn('payment',call('state')['rows'][0])
    self.assertNotIn('qr',call('state')['rows'][0])
    call('cancel',403,id=r['id'])
    call('verify',403,scan=r['qr'])
    with m.SessionLocal.begin() as db:
        db.add(m.MobileAdmin(uid=db.get(m.User,'second@example.org').uid))
    self.assertEqual(call('state')['user']['role'],'admin')
    call('verify',scan=r['qr'])
    call('entry',scan=r['qr'])
    call('entry',400,scan=r['qr'])
    c.headers.update({'Authorization':'Bearer '+a['token']})
    call('book',id=r['id'],**{**data,'end':s+7200000})
    call('exit',id=r['id'])
    self.assertEqual(call('state')['rows'][0]['status'],'COMPLETED')
    r=call('book',**data)['rows'][-1]
    self.assertEqual(r['payment']['method'],'onsite')
    call('cancel',id=r['id'])
    call('delete',password=user['password'])
    call('state',401)
if __name__=='__main__':unittest.main()
