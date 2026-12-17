# Tontine Claire — MVP

Le cahier de la tontine sur téléphone, visible par tous les membres. PWA en HTML/JS simple, sans outil de compilation.

## Ce que fait cette première version
1. Créer une tontine (montant, fréquence, date du premier tour) et ajouter les membres.
2. Calendrier des tours calculé automatiquement (qui reçoit quand, combien). Ordre modifiable tant qu'aucun tour n'a été versé.
3. Enregistrer les cotisations : espèces, Orange Money ou Moov Money. Pour Mobile Money, la référence de transaction est obligatoire et ne peut pas être utilisée deux fois.
4. Relevé personnel de chaque membre, envoyé par SMS ou WhatsApp en un clic.
5. Historique complet : rien ne s'efface. Une erreur se corrige par une annulation avec motif, visible de tous.
6. Fonctionne sans connexion. Sauvegarde / restauration par fichier.
7. Sauvegarde en ligne (Supabase, optionnelle) : chaque action est envoyée dès qu'il y a du réseau, sans doublon si l'envoi est coupé.
8. Lien de consultation : le trésorier le partage sur WhatsApp ; chaque membre voit les comptes, les retards et l'historique sur son téléphone, sans compte et sans pouvoir rien modifier. La page reste lisible hors ligne après une première ouverture.

L'app **ne détient ni ne transfère d'argent** : les paiements Mobile Money se font comme d'habitude, l'app les enregistre. Avant toute intégration de paiement dans l'app (version 2), vérifier la réglementation BCEAO sur les services de paiement.

## Activer la sauvegarde en ligne (Supabase, gratuit)
1. Créer un compte sur supabase.com, puis un projet (région la plus proche : Europe, par ex. Paris ou Francfort).
2. **Authentication > Sign In / Providers** : activer « Allow anonymous sign-ins ».
3. **SQL Editor > New query** : coller le contenu de `db/schema.sql`, puis Run.
4. **Project Settings > API** : copier « Project URL » et la clé « anon public » dans `app/config.js`.
5. Republier le dossier `app/`.

Sécurité, vérifiée sur PostgreSQL 16 : le journal ne peut être ni modifié ni effacé (même par le trésorier) ; un autre compte ne voit ni n'écrit rien dans le groupe ; sans le bon lien, un visiteur ne lit rien.

## Limites connues (prototype)
- Le trésorier a un compte anonyme lié à son téléphone. S'il change de téléphone, il garde ses données avec le fichier de sauvegarde, mais perd l'accès en écriture au groupe en ligne. Étape suivante : lier le compte à un numéro de téléphone ou un email.
- Un seul téléphone écrit par groupe (le trésorier). Plusieurs saisisseurs demandent une fusion des journaux, à prévoir plus tard.
- Le lien de consultation ne peut pas encore être changé s'il circule trop largement.
- « Marquer comme versé » utilise des fenêtres de saisie simples, à remplacer par un vrai formulaire.
- Les retards sont calculés sur la date du tour (pas de délai de grâce ni de pénalités pour l'instant : à définir avec les tontines rencontrées).

## Lancer en local
```
cd app && python3 -m http.server 8000
# puis ouvrir http://localhost:8000 (sur le téléphone : http://IP-de-l-ordinateur:8000)
```
Tests des règles : `npm test` (Node 20+).

## Mettre en ligne gratuitement
Cloudflare Pages ou GitHub Pages : publier le dossier `app/` tel quel (aucune compilation). HTTPS est fourni, ce qui permet d'installer l'app sur l'écran d'accueil Android.

## Organisation du code
- `app/tontine.js` : toutes les règles (calendrier, soldes, retards, contrôles). Sans dépendance, testé dans `tests/`.
- `app/stockage.js` : lecture / ajout dans le journal. Seul fichier à changer pour brancher Supabase.
- `app/app.js` : les écrans.
