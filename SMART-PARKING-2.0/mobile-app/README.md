# Smart Parking · Application mobile 2.4

Extrayez SmartParking24 dans C:\Users\HP, hors de OneDrive. Conservez votre ancien dossier SmartParkingMobile. Le ZIP contient le code Expo complet, les tests, le serveur mobile autonome et la mise à jour du module mobile de votre backend existant. Il ne remplace ni Vite ni le firmware.

## 1. Démonstration immédiate avec Python 3

Double-cliquez sur DEMO-PC.cmd. Laissez la fenêtre ouverte. Cliquez sur « Essayer la démo ». Les données sont simulées, sans accès à votre base. Le lancement utilise un port local temporaire, l'historique de la démo peut donc changer à chaque lancement. Le calcul d'itinéraire nécessite Internet et votre autorisation GPS. OSRM reçoit les coordonnées du trajet et Esri fournit la carte. L'arrêt Faculté des Sciences sert de repère initial. Enregistrez le portail exact via Configurer l’entrée.

## 2. Tester une réservation

Ajoutez un véhicule si nécessaire. Choisissez demain, 11 h 30, une heure et une place disponible. À la confirmation, choisissez le paiement sur place ou une carte fictive. 4242 accepte la simulation. 0002 déclenche un refus local sans créer de réservation. Le ticket affiche montant, référence et statut. Le PDF est accessible sur les tickets valides. La modification d'une réservation remplace le choix de paiement et la référence. Une annulation invalide le règlement simulé.

Utilisez uniquement des données de test. Ces paiements ne débitent aucune carte et ne sont pas comptabilisés comme recettes dans le tableau de bord. Le paiement sur place reste à vérifier en caisse. Pour un vrai encaissement il reste à choisir le prestataire, configurer le compte marchand et HTTPS, vérifier les notifications signées côté serveur, gérer remboursements et rapprochement comptable.

## 3. Utiliser les vrais comptes du projet avec PostgreSQL

Arrêtez les anciens serveurs Expo et FastAPI avec Ctrl+C. Utilisez le terminal PowerShell de votre backend synchronisé, avec (.venv) actif. Sauvegardez votre base avant toute mise à jour. Lancez les commandes suivantes.

    Set-Location "$env:USERPROFILE\OneDrive\Desktop\Projects\SMART-PARKING-2.0\backend"
    python "$env:USERPROFILE\SmartParking24\integration\installer.py" "$PWD"
    python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

L'installateur sauvegarde app/mobile_api.py à côté du fichier, remplace uniquement ce module et crée les tables mobiles manquantes dont mobile_checkout. Il conserve .env et les anciens comptes. Les anciens tickets restent sans référence de paiement. En cas d'erreur d'installation, ne poursuivez pas. Pour revenir à l'ancienne API, arrêtez Uvicorn et restaurez la copie .bak datée.

## 4. Lancer Expo avec le backend ouvert

Node.js 24 LTS conseillé. Double-cliquez sur TELEPHONE.cmd pour Expo Go ou WEB-PC.cmd pour le navigateur sur le PC. Au premier lancement, npm ci télécharge les dépendances. Utilisez un seul lanceur à la fois. Pour le téléphone, connectez les deux appareils au même réseau privé de confiance. Le script affiche l'URL /health. Ouvrez-la sur le téléphone avant de scanner le nouveau QR. Si elle échoue, vérifiez l'IPv4 Wi-Fi avec ipconfig, les autorisations réseau privé pour Python et Node, et l'isolation éventuelle du réseau universitaire. Ne désactivez pas le pare-feu. Ports utilisés 8000 et 8081.

Si plusieurs interfaces sont détectées, ouvrez PowerShell dans SmartParking24. Remplacez l'adresse d'exemple par celle d'aujourd'hui.

    npm.cmd ci
    node connecter.cjs --ip=10.63.183.16

Si Expo Go refuse le SDK 58, utilisez une version compatible ou le navigateur. Pour la démo sur téléphone avec Expo Go, exécutez node connecter.cjs --demo après npm ci.

## 5. Alternative pour créer des comptes sans PostgreSQL

À utiliser à la place de l'étape 3. Le serveur autonome utilise SQLite et des capteurs simulés, sans synchronisation avec le tableau web. Depuis SmartParking24 dans PowerShell, avec Python installé, lancez

    Set-Location gateway
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe -m uvicorn mobile_api:app --host 0.0.0.0 --port 8000

Puis suivez l'étape 4. Les sessions expirent au redémarrage sans PARK_SECRET stable. L'envoi d'e-mails de récupération dépend de la configuration SMTP.

## 6. Capteurs et tests

P1 à P4 sont les places, S5 et S6 concernent les barrières. Un signal absent ne valide jamais une place libre. Pour le firmware série uniquement, integration/serial_parking.py est une option à copier dans backend et à lancer après installation de pyserial et fermeture du moniteur COM7. Ne l'utilisez pas si MQTT fournit déjà les données. Le mode connecté laisse la commande des barrières au système de gestion.

Tests depuis la racine après npm ci

    npm.cmd test
    npm.cmd run check
    node tests/network.cjs

Depuis gateway avec les dépendances Python installées

    python test_api.py
    python test_model.py
