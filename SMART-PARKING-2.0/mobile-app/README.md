# Smart Parking 2.0 • El Jadida

Application universitaire Expo SDK 58, React Native, TypeScript et Expo Router. L’archive fournit les sources, le verrou de dépendances et une extension serveur. Elle ne contient aucune clé, aucun compte actif, aucun APK signé ni base de données personnelle.

## Interface 2.1

Le dossier apercus contient neuf captures Web du mode démo. Les dessins vectoriels des véhicules, le logo et le décor du campus sont dans src/Artwork.tsx. Le thème et les composants communs se trouvent dans app/index.tsx. Manrope est embarquée avec sa licence dans assets. Les raccourcis du formulaire permettent de choisir une date et une durée. Le calendrier des réservations reste distinct de l’état mesuré. Le taux d’occupation figure sous le plan et les prévisions.

## 1 • Premier lancement avec Windows

1. Décompressez tout le ZIP dans un chemin court, par exemple C:\Projets\SmartParking-Mobile. Ouvrez le dossier qui contient package.json dans VS Code.
2. Installez Node.js 24 LTS (24.3 ou supérieur). Dans PowerShell, vérifiez node -v. Un accès Internet est nécessaire pour installer les dépendances.
3. Double-cliquez sur DEMARRER.cmd ou lancez les commandes suivantes dans ce dossier.

```powershell
npm.cmd ci
npm.cmd start
```

4. Utilisez le même Wi-Fi sur le téléphone et le PC. Scannez le QR d’Expo avec Expo Go compatible SDK 58 sur Android ou avec la caméra de l’iPhone. Si le SDK n’est pas pris en charge, utilisez la version Web avec la touche w ou une compilation de développement compatible. Le QR d’Expo lance l’application. Le QR du ticket sert au contrôle d’accès.
5. Appuyez sur « Essayer la démo » ou « Explorer la démo hors ligne ». Aucun compte n’est nécessaire. Le stockage des réservations de démonstration est local à cet appareil. Après installation, la démo fonctionne sans serveur métier. Le serveur de développement Expo doit rester accessible si vous utilisez Expo Go.

Si le Wi-Fi universitaire isole les appareils, essayez un réseau local de confiance ou la version Web sur le PC. Pour réinitialiser le cache, utilisez npx.cmd expo start --clear. N’exécutez pas de commande PlatformIO pour cette application.

## 2 • Parcours à montrer au jury

1. Accueil affiche P1 et P3 occupées, P2 et P4 libres dans la démo initiale. Touchez « Simulation » pour changer les distances et produire un NO ECHO. L’état inconnu ne compte jamais comme libre.
2. Choisissez Réserver, gardez l’heure proposée (environ cinq minutes dans le futur), puis Rechercher. Sélectionnez P4. Les scores de la démo sont fictifs. La sélection applique les conflits du calendrier et du véhicule.
3. Confirmez le montant simulé. Le ticket donne accès au QR et à l’export PDF sur téléphone. Le Web utilise la boîte d’impression du navigateur. Le QR est confidentiel. Ne publiez pas sa capture.
4. Avec P4 libre et S5 à 8 cm, touchez Accès puis Demander l’ouverture. La fenêtre commence quinze minutes avant la réservation. Le minuteur démarre avec la commande. Pour sortir, gardez S6 à 8 cm, puis demandez la sortie. Consultez l’historique.
5. Pour le contrôle, allez dans Profil → Espace agent → Vérifier un ticket. Le mode local propose les tickets à venir du même appareil. Deux téléphones doivent utiliser le même serveur connecté pour partager les tickets.
6. Le profil permet de gérer les véhicules, une photo locale, le thème, les alertes et le français, l’anglais ou l’arabe. Les dates utilisent le fuseau du téléphone. Pour les essais, régler les téléphones sur Casablanca. Les messages du serveur peuvent rester en français. Les rappels locaux nécessitent une autorisation et leur livraison dépend du système mobile.
7. ParkAI reconnaît des mots-clés sur les prix, les réservations et les prévisions. Le bouton Réserver ouvre le formulaire. Aucune donnée n’est envoyée à un service IA externe. Google Maps utilise une recherche de la faculté. Définissez la destination exacte si le site change.

## 3 • Comptes et essais à plusieurs téléphones

Le serveur autonome utilise SQLite et des capteurs simulés fixes. Installez Python 3.11 ou 3.12. Dans un second terminal ouvert à la racine du ZIP, exécutez les commandes suivantes sur un réseau privé de test.

```powershell
cd gateway
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:PARK_SECRET = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(48))"
.\.venv\Scripts\python.exe -m uvicorn mobile_api:app --host 0.0.0.0 --port 8010 --workers 1
```

Le secret doit rester côté serveur. Enregistrez-le dans un gestionnaire de secrets pour conserver les sessions après redémarrage. Sa rotation invalide les jetons. Les jetons JWT expirent après 24 h. Sur téléphone, ils utilisent SecureStore. Sur navigateur, ils utilisent sessionStorage.

À la racine, copiez .env.example dans .env. Pour le navigateur local, mettez EXPO_PUBLIC_API_URL=http://localhost:8010 et démarrez le Web sur http://localhost:8081. Sur le téléphone, localhost désigne le téléphone. Utilisez l’adresse IPv4 du PC indiquée par ipconfig, par exemple http://192.168.1.20:8010 sur réseau privé avec données fictives, ou de préférence une URL HTTPS approuvée. Certaines versions natives bloquent HTTP. Utilisez HTTPS dans ce cas et pour toutes les données sensibles. Relancez Expo après tout changement. Ne placez aucun secret dans EXPO_PUBLIC_.

Utilisez Créer un compte, puis Profil → Véhicules pour ajouter une plaque de test. Pour l’agent, créez d’abord le compte de test depuis un environnement privé, contrôlez son identité puis définissez PARK_AGENTS avec son adresse côté serveur et redémarrez. Les adresses listées sont réservées, leur inscription publique est bloquée. Plusieurs adresses se séparent par une virgule sans espaces. L’agent scanne le QR d’un conducteur puis valide manuellement le passage.

Variables serveur optionnelles
- PARK_RATE vaut 5 MAD par heure par défaut. Le montant indicatif est calculé au prorata du créneau, sans transaction ni facturation. La démo locale utilise 5 dans src/domain.ts.
- SMTP_HOST, SMTP_PORT (465), SMTP_USER et SMTP_PASSWORD activent la récupération par e-mail via SMTP SSL. Les codes expirent après dix minutes.
- PARK_DB choisit le fichier SQLite en mode autonome.
- PARK_HARDWARE reste désactivé par défaut.
- PARK_MODEL désigne le fichier du modèle expérimental.

## 4 • Relier le projet FastAPI et PostgreSQL existant

Utilisez une copie de développement du backend SMART-PARKING-2.0. Sauvegardez la base. Cette option remplace le serveur autonome. Elle suppose les modules app.database, app.models.reservation, app.models.sensor_reading et app.services.barrier_service de la version examinée.

1. Copiez gateway/mobile_api.py et gateway/predict.py dans backend/app/. Depuis l’environnement Python du backend installez PyJWT et tzdata en plus des dépendances existantes.
2. Ajoutez à la fin de backend/app/main.py, après la création de l’objet FastAPI, les lignes suivantes.

```python
from app.mobile_api import router as mobile_router
app.include_router(mobile_router)
```

3. Configurez PARK_SECRET, puis lancez le serveur existant depuis backend avec un seul processus Uvicorn. Le compte SQL doit pouvoir créer mobile_users et mobile_tickets lors de la première exécution. Les réservations sont partagées dans reservations. Les voitures du profil restent dans mobile_users, les heures de passage dans mobile_tickets. Le registre véhicules et les sessions de l’administration ne sont pas synchronisés automatiquement. Pour les essais Web, ajoutez l’origine exacte de votre navigateur à la configuration CORS existante.
4. Pointez EXPO_PUBLIC_API_URL vers la racine du backend. Testez /docs. Les routes mobiles sont sous /mobile. Les mesures proviennent de sensor_readings toutes les cinq secondes. Une distance hors 2–400 cm ou vieille de 15 secondes devient inconnue. Seuils 15 cm pour S1–S4 et 20 cm pour S5–S6.
5. Vérifiez le courtier MQTT, le programme ESP32 et le mode MANUAL dans l’interface de gestion. Avant de mettre PARK_HARDWARE à 1, faites contrôler les alimentations et la mécanique, gardez toute personne à distance et testez uniquement sur une maquette supervisée. En mode automatique, le micrologiciel pourrait ouvrir indépendamment du calendrier.
6. En entrée, l’extension vérifie le ticket, le créneau, S5 et la place attribuée. En sortie, elle vérifie la session et S6. Elle appelle send_barrier_command. Une publication MQTT ne confirme ni le mouvement ni le franchissement. Seul un agent peut demander la fermeture après vérification visuelle et mesure de voie libre. Un HC-SR04 par voie ne garantit pas la sécurité du bras. Garder une possibilité de sortie manuelle indépendante.

Ne publiez pas le backend existant directement sur Internet. Les anciennes routes de commande doivent aussi être protégées. Avant tout pilote réel, ajouter vérification d’adresse, limitation du débit, journalisation, gestion des secrets, transactions cohérentes entre tous les clients, authentification MQTT et capteurs de sécurité. Gardez un seul processus pour ce prototype. Le verrou des réservations mobiles ne garantit pas à lui seul l’absence de courses avec les écritures d’autres applications.

## 5 • Prévisions expérimentales

L’application sans modèle affiche uniquement les créneaux compatibles en mode connecté. Pour entraîner la régression logistique, préparez un CSV UTF-8 avec trois colonnes timestamp_ms,place,free. Le temps est un instant Unix en millisecondes, place vaut P1 à P4 et free vaut 1 si la place était libre, 0 si occupée. Excluez les états inconnus et vérifiez les mesures par observation. Répartissez les observations régulièrement sur plusieurs semaines. Ne mélangez pas les données de démonstration avec les relevés réels.

Depuis gateway, exécutez python predict.py historique.csv modele.json puis définissez PARK_MODEL sur le chemin absolu de modele.json pour le serveur. Le modèle utilise l’heure locale cyclique, le week-end et la place. Les derniers 20 % chronologiques évaluent le score de Brier face à la fréquence globale. Le minimum de 40 lignes sert seulement au contrôle technique. Vérifiez la couverture et la calibration avant toute interprétation. Les prévisions portent sur l’arrivée, sans garantie sur le séjour. La règle de conflit prime sur le classement.

## 6 • Vérifications et construction

- npm.cmd run check et npm.cmd test contrôlent TypeScript et les règles métier.
- Dans gateway avec les dépendances Python, python test_api.py et python test_model.py utilisent des données de test temporaires.
- npx.cmd expo export --platform all génère les bundles JavaScript, pas un binaire installable.
- Pour un APK de test, après vérification des identifiants app.json, utilisez un compte Expo et npx.cmd eas-cli@latest build --platform android --profile preview. EAS envoie les sources à son service de compilation. Vérifiez les données à exclure avant l’envoi. Pour iOS, prévoir les certificats et le compte Apple adaptés.
- Les réglages de caméra, localisation, stockage sécurisé et notifications doivent être validés sur un téléphone physique. Le mode Web peut avoir des restrictions liées à HTTPS ou au navigateur.

## 7 • Aperçu Web inclus sans installation npm

Si Python est disponible sur le PC, ouvrez PowerShell à la racine du dossier extrait. Lancez py -m http.server 8183 --bind 127.0.0.1 --directory demo-web puis ouvrez http://127.0.0.1:8183 dans Chrome ou Edge. Choisissez « Essayer la démo ». Ctrl+C arrête le serveur. Cet export précompilé fonctionne en démonstration locale uniquement. Pour utiliser une API, relancez les sources avec npm après configuration de .env.
