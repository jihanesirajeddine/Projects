"""Promotion locale d'un compte mobile existant, après vérification du titulaire."""
import sys,os
from pathlib import Path
root=Path.cwd()
if (root/'app/mobile_api.py').exists():
    sys.path.insert(0,str(root))
    from app import mobile_api as api
elif (root/'mobile_api.py').exists():
    sys.path.insert(0,str(root))
    import mobile_api as api
else:raise SystemExit('Ouvrez le terminal dans backend ou gateway.')
with api.SessionLocal.begin() as db:
    user=db.get(api.User,input('E-mail du compte mobile existant : ').lower().strip())
    if not user:raise SystemExit('Compte introuvable')
    print(user.name,user.email,user.uid)
    admin=db.get(api.MobileAdmin,user.uid)
    if input('Tapez RETIRER pour retirer les droits : ' if admin else 'Après vérification du titulaire, tapez ADMIN pour promouvoir : ').strip()==('RETIRER' if admin else 'ADMIN'):
        if admin:db.delete(admin)
        else:db.add(api.MobileAdmin(uid=user.uid))
        print('Rôle mis à jour.')
