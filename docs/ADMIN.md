# Espace d'administration et commissions

## Accès
- **Super admin** : le numéro indiqué dans la variable `SUPER_ADMIN_TELEPHONE` devient super admin à l'inscription ou à la connexion. Il peut ensuite nommer d'autres administrateurs.
- **Admin (support)** : consulte tout, débloque un compte, donne un code temporaire. Ne touche ni aux commissions, ni aux suspensions, ni aux rôles, ni aux paramètres.
- **Trésorier** : rôle par défaut, n'a pas accès à l'administration.

Le rôle et le statut sont relus à chaque appel : une suspension ou un retrait de rôle prend effet immédiatement.
Dans l'application : bouton « Espace administration » sur l'accueil (adresse `#/admin`).

## Les 34 fonctionnalités

| # | Rubrique | Fonctionnalité | Rôle |
|---|----------|----------------|------|
| 1 | Tableau de bord | Nombre de tontines, actives sur 30 jours, suspendues | admin |
| 2 | Tableau de bord | Nombre de membres et de comptes (trésoriers, nouveaux sur 30 j, suspendus) | admin |
| 3 | Tableau de bord | Total cotisé, total versé, nombre de cotisations et d'annulations | admin |
| 4 | Tableau de bord | Total des commissions | admin |
| 5 | Tableau de bord | Histogramme des cotisations des 30 derniers jours | admin |
| 6 | Tableau de bord | Répartition par moyen de paiement (espèces, Orange Money, Moov Money) et top 5 des tontines | admin |
| 7 | Comptes | Liste avec recherche (nom, numéro) et filtres (rôle, statut) | admin |
| 8 | Comptes | Fiche d'un compte : tontines gérées, création, dernière connexion, blocage | admin |
| 9 | Comptes | Suspendre un compte (effet immédiat) | super admin |
| 10 | Comptes | Réactiver un compte | super admin |
| 11 | Comptes | Code oublié : code temporaire à 6 chiffres, à changer à la connexion suivante | admin |
| 12 | Comptes | Débloquer après 5 essais ratés | admin |
| 13 | Comptes | Nommer ou retirer un administrateur | super admin |
| 14 | Comptes | Export CSV des comptes | admin |
| 15 | Tontines | Liste avec recherche (nom, trésorier, numéro) et filtres (statut, activité) | admin |
| 16 | Tontines | Détail : chiffres, tour en cours, membres et retards, historique complet | admin |
| 17 | Tontines | Suspendre une tontine (le trésorier ne peut plus rien enregistrer, les membres voient toujours les comptes) | super admin |
| 18 | Tontines | Réactiver une tontine | super admin |
| 19 | Tontines | Transférer à un autre trésorier (inscrit dans l'historique, visible des membres) | super admin |
| 20 | Tontines | Remplacer le lien de consultation des membres | super admin |
| 21 | Tontines | Export du journal complet (JSON) | admin |
| 22 | Tontines | Export CSV de toutes les tontines | admin |
| 23 | Commissions | Consulter la commission par défaut | admin |
| 24 | Commissions | Fixer la commission par défaut des nouvelles tontines | super admin |
| 25 | Commissions | Fixer la commission d'une tontine (pourcentage, ou montant fixe par tour ou par cotisation) | super admin |
| 26 | Commissions | Dispenser une tontine de commission (ex. partenariat ONG) | super admin |
| 27 | Commissions | Appliquer la commission par défaut à toutes les tontines qui n'en ont pas | super admin |
| 28 | Commissions | Rapport par tontine et par mois | admin |
| 29 | Commissions | Export CSV des commissions | admin |
| 30 | Supervision | Journal d'audit de toutes les actions d'administration (non effaçable), filtrable | admin |
| 31 | Supervision | Contrôles automatiques : références Mobile Money en double, annulations nombreuses, tontines inactives 60 j, trésoriers suspendus | admin |
| 32 | Paramètres | Annonce affichée à tous les utilisateurs | super admin |
| 33 | Paramètres | Mode maintenance (les saisies restent sur les téléphones) | super admin |
| 34 | Paramètres | État du système (base, taille, événements, mémoire, version) | admin |

## Commissions
- Types : **aucune**, **pourcentage** (0 à 20 %), **montant fixe** par tour versé ou par cotisation reçue.
- La commission est **prélevée au moment du versement** au bénéficiaire. L'écran de versement affiche « Collecte − commission = net » avant confirmation, et le montant est enregistré dans le versement.
- Chaque changement de commission est inscrit dans l'**historique de la tontine**, visible de tous les membres (avec le motif). Un trésorier ne peut pas fixer de commission lui-même.
- Une commission jamais supérieure à la somme collectée.

⚖️ **Réglementation** : prélever une commission sur des sommes collectées peut relever de la réglementation des services de paiement (BCEAO) et de la fiscalité (TVA). À vérifier avec un juriste avant d'activer les commissions en production, et à écrire clairement dans les conditions d'utilisation.
