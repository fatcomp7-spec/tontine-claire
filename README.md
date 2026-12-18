# Tontine Claire

Le cahier de la tontine sur téléphone, visible par tous les membres.
Pensé pour le Burkina Faso : petits écrans, réseau faible, utilisateurs parfois peu à l'aise avec l'écrit.

- **frontend/** : Angular 22, application installable (PWA) qui marche **sans réseau**.
- **backend/** : Spring Boot 4 (Java 21), API REST.
- **PostgreSQL 16** : base de données, migrations Flyway.

## Fonctionnalités (MVP)
1. Créer une tontine (montant, fréquence, date du premier tour) et ajouter les membres.
2. Calendrier des tours calculé automatiquement. Ordre modifiable tant qu'aucun tour n'a été versé.
3. Cotisations en espèces, Orange Money ou Moov Money. Pour Mobile Money, la référence de transaction est obligatoire et ne peut pas servir deux fois.
4. Relevé de chaque membre, envoyé par SMS ou WhatsApp en un clic.
5. Historique complet : **rien ne s'efface**. Une erreur se corrige par une annulation avec motif, visible de tous.
6. Compte trésorier par **numéro de téléphone + code PIN**, numéro vérifié par **code SMS** à l'inscription ; un code SMS est redemandé seulement à la connexion depuis un nouveau téléphone. Le compte est obligatoire pour créer un groupe ; il sert aussi à sauvegarder en ligne et à tout retrouver sur un autre téléphone.
9. **Règlement du groupe** : délai de grâce, pénalité par retard, règles écrites, visibles des membres.
10. **Pénalités de retard** calculées automatiquement (impayé ou payé après la date limite), encaissement dans la caisse.
11. **Retards et rappels** : liste des membres à relancer, message de rappel prêt à envoyer par SMS ou WhatsApp.
12. **Reçu de cotisation** numéroté, envoyé au membre par SMS ou WhatsApp juste après la saisie.
13. **Caisse du groupe et prêts internes** : apports, dépenses, prêts avec ou sans intérêt, remboursements partiels, échéances dépassées signalées.
14. **Coopérative agricole** : producteurs (avec village), pesée par produit et qualité, prix au kg proposés automatiquement, bon de pesée par SMS, paiements aux producteurs (espèces ou Mobile Money), reste dû par producteur, annulation de pesée avec motif, lien de consultation pour les producteurs.
15. **Rapport pour les partenaires** (ONG, bailleurs, assemblée générale), imprimable ou en PDF, pour les tontines, les coopératives et les groupes d'épargne.
16. **Groupe d'épargne et de crédit (AVEC / VSLA)** : parts achetées à chaque réunion (valeur et nombre maximum fixés à la création), fonds social séparé pour les aides (naissance, décès, maladie), prêts sur l'épargne du groupe (jusqu'à 3 fois l'épargne du membre), amendes, valeur actuelle de la part, partage de fin de cycle au prorata des parts, puis nouveau cycle.
17. **Réunions et présence** pour tous les groupes : date, présents et absents, décisions visibles des membres, taux de présence par membre.
18. **Lecture du SMS Mobile Money** : le trésorier colle le SMS de confirmation (Orange Money, Moov Money) ; montant, référence, opérateur et membre (par son numéro) sont remplis automatiquement, à vérifier avant d'enregistrer.
19. **Référence Mobile Money déjà utilisée** : refusée, pour qu'une même transaction ne compte jamais deux fois.
20. **Vérification d'un reçu** : chaque membre peut taper le numéro de son reçu dans le lien du groupe et voir s'il est valable, annulé ou inconnu.
21. **Contrôle de caisse** : le trésorier compte espèces + solde Mobile Money devant un témoin ; l'écart avec l'attendu est inscrit pour toujours, visible des membres, et un manque remonte au super admin.
22. **Bouton « Écouter »** sur le lien des membres : la situation du groupe est lue à voix haute par le téléphone, pour ceux qui lisent peu.
8. **Espace d'administration** (34 fonctionnalités) et **commissions par tontine** : voir [docs/ADMIN.md](docs/ADMIN.md).
16. **Tontine au quotidien** : recherche de membres (sans accents), correction du nom ou du numéro d'un membre, retrait d'un membre tant que personne n'a cotisé, plusieurs tours payés d'un coup (un seul reçu, une seule référence Mobile Money), note sur une cotisation, tirage au sort de l'ordre des tours, échange de deux tours avec motif, calendrier partagé sur WhatsApp, export vers l'agenda du téléphone (.ics, rappel la veille), échéances du jour et du lendemain sur l'accueil avec notification du téléphone.
17. **Statistiques et documents** : tableau de bord du groupe (total collecté, ponctualité, tours versés, fin du cycle et reste à collecter), graphique de la collecte par tour, ponctualité de chaque membre, export Excel (CSV), relevé annuel d'un membre et attestation de versement imprimables en PDF, bilan du cycle (versé, reçu, solde de chacun), lancement du cycle suivant avec les mêmes membres, résumé de tous les groupes sur l'accueil.
18. **Coopérative, gestion avancée** : stock en magasin par produit, ventes groupées à un acheteur avec marge (prix de vente moins prix moyen d'achat), avances aux producteurs (intrants) déduites de ce qui leur est dû, courbe de l'évolution des prix, classement des producteurs, totaux par village, recherche par nom ou village, bon de paiement envoyé par SMS ou WhatsApp, campagnes (saisons) et objectifs de collecte avec barre d'avancement.
19. **Appli, compte et confort** : mode sombre, gros texte, lecture à voix haute des montants et des reçus (🔊), verrouillage de l'appli par un code propre au téléphone, changement de son nom, liste des téléphones vérifiés (en oublier un), « Déconnecter tous les autres téléphones » en cas de perte ou de vol, nombre de saisies en attente d'envoi dans l'en-tête (toucher pour envoyer), aide pas à pas, montants rapides (montant habituel en un geste).
7. **Lien de consultation** partagé sur WhatsApp : chaque membre voit les comptes et l'historique, sans compte et sans rien pouvoir modifier. Le lien peut être remplacé s'il a trop circulé.

L'application **ne détient ni ne transfère d'argent** : elle enregistre les paiements faits par Mobile Money ou en espèces. Avant d'intégrer un paiement dans l'app, vérifier la réglementation BCEAO sur les services de paiement.

## Comment ça marche
- Chaque action est un **événement** ajouté à un journal. L'état (soldes, retards, tours) est recalculé à partir du journal (`frontend/src/app/domaine/tontine.ts`).
- Le téléphone écrit d'abord chez lui, puis envoie au serveur dès qu'il y a du réseau (boîte d'envoi, par paquets). Un renvoi après coupure ne crée pas de doublon.
- La base PostgreSQL **refuse** toute modification ou suppression du journal (déclencheur dans `V1__init.sql`).
- Un PIN est bloqué 15 minutes après 5 essais ratés.

## Lancer en local
Avec Docker :
```
docker compose up --build
# http://localhost:8080
```
Sans Docker (pour développer) :
```
# 1. PostgreSQL : créer la base « tontine » (utilisateur/mot de passe « tontine »)
# 2. API
cd backend && mvn spring-boot:run
# 3. Application (http://localhost:4200, les appels /api passent vers le port 8080)
cd frontend && npm install && npm start
```

## Tests
```
cd frontend && npx ng test --watch=false      # règles de la tontine
cd backend && mvn test                          # API + base (nécessite une base « tontine_test »)
```

## Mise en ligne (petit budget)
Une seule image Docker (`Dockerfile`) sert l'API et l'application. Variables : `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` (32 caractères minimum), `SUPER_ADMIN_TELEPHONE`, `PORT`, `SMS_MODE`.

**SMS** : `SMS_MODE=test` (seul mode pour l'instant, par défaut) n'envoie aucun SMS : le code est écrit dans le journal du serveur (`[SMS test] à +226… : … votre code est 123456`). Un avertissement le rappelle au démarrage. Avant d'ouvrir à de vrais clients, brancher un fournisseur SMS dans `EnvoiSms.java`. Limites : un code par minute et 5 par heure et par numéro ; un code expire après 10 minutes et tombe après 5 essais ratés.
- **Gratuit pour une démo** : Render (service web gratuit, se met en veille) + PostgreSQL gratuit chez Neon. Le premier chargement après une veille prend environ une minute.
- **Pour le pilote** : un petit serveur (VPS ≈ 4 à 6 € par mois, soit ≈ 2 600 à 4 000 F CFA) avec `docker compose`.

## Limites connues
- Un seul téléphone écrit par groupe (celui du trésorier). Plusieurs saisisseurs demanderont une fusion des journaux.
- Les rappels d'échéance ne s'affichent qu'à l'ouverture de l'appli (pas de serveur de notifications).
- Le verrouillage de l'appli est un verrou de confort : il protège d'un regard curieux, pas d'une personne qui fouille la mémoire du téléphone.
- Pas de pénalités de retard ni de délai de grâce : à définir avec les tontines rencontrées sur le terrain.
