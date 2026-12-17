# Tontine Claire — MVP

Le cahier de la tontine sur téléphone, visible par tous les membres. PWA en HTML/JS simple, sans outil de compilation.

## Ce que fait cette première version
1. Créer une tontine (montant, fréquence, date du premier tour) et ajouter les membres.
2. Calendrier des tours calculé automatiquement (qui reçoit quand, combien). Ordre modifiable tant qu'aucun tour n'a été versé.
3. Enregistrer les cotisations : espèces, Orange Money ou Moov Money. Pour Mobile Money, la référence de transaction est obligatoire et ne peut pas être utilisée deux fois.
4. Relevé personnel de chaque membre, envoyé par SMS ou WhatsApp en un clic.
5. Historique complet : rien ne s'efface. Une erreur se corrige par une annulation avec motif, visible de tous.
6. Fonctionne sans connexion. Sauvegarde / restauration par fichier.

L'app **ne détient ni ne transfère d'argent** : les paiements Mobile Money se font comme d'habitude, l'app les enregistre. Avant toute intégration de paiement dans l'app (version 2), vérifier la réglementation BCEAO sur les services de paiement.

## Limites connues (prototype)
- Les données sont sur le téléphone du trésorier uniquement. La synchronisation en ligne (`db/schema.sql`, Supabase) est l'étape suivante, pour que chaque membre consulte l'historique depuis son propre téléphone.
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
