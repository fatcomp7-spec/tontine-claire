// Règles métier de la tontine. Aucune dépendance au navigateur : testable avec Node.
//
// Principe de transparence : on ne modifie ni ne supprime jamais rien.
// Chaque action est un « événement » ajouté au journal. L'état du groupe
// (membres, cotisations, tours) est recalculé en relisant le journal.
// Une erreur se corrige par un événement d'annulation, visible de tous.

export const FREQUENCES = {
  hebdo: { label: 'Chaque semaine', jours: 7 },
  quinzaine: { label: 'Toutes les 2 semaines', jours: 14 },
  mensuel: { label: 'Chaque mois', mois: 1 },
};

export const MODES = {
  especes: 'Espèces',
  orange: 'Orange Money',
  moov: 'Moov Money',
  autre: 'Autre',
};

export function nouvelId(prefixe = 'x') {
  return prefixe + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function evenement(type, donnees, auteur = 'trésorier', date = new Date()) {
  return { id: nouvelId('ev'), type, date: date.toISOString(), auteur, ...donnees };
}

// Rejoue le journal et renvoie l'état du groupe.
export function etatGroupe(journal) {
  const etat = { groupe: null, membres: [], cotisations: [], versements: [], erreurs: [] };
  for (const ev of journal) {
    switch (ev.type) {
      case 'groupe_cree':
        etat.groupe = {
          nom: ev.nom, montant: ev.montant, frequence: ev.frequence,
          debut: ev.debut, creeLe: ev.date,
        };
        break;
      case 'membre_ajoute':
        etat.membres.push({ id: ev.membreId, nom: ev.nom, tel: ev.tel || '', ajouteLe: ev.date });
        break;
      case 'ordre_modifie': {
        const parId = new Map(etat.membres.map((m) => [m.id, m]));
        const nouvelOrdre = ev.ordre.map((id) => parId.get(id)).filter(Boolean);
        if (nouvelOrdre.length === etat.membres.length) etat.membres = nouvelOrdre;
        else etat.erreurs.push(`Ordre ignoré (${ev.id}) : liste de membres incomplète.`);
        break;
      }
      case 'cotisation':
        etat.cotisations.push({
          id: ev.cotisationId, membreId: ev.membreId, tour: ev.tour, montant: ev.montant,
          mode: ev.mode, ref: ev.ref || '', date: ev.date, annulee: null,
        });
        break;
      case 'cotisation_annulee': {
        const c = etat.cotisations.find((x) => x.id === ev.cotisationId);
        if (c && !c.annulee) c.annulee = { motif: ev.motif, date: ev.date };
        else etat.erreurs.push(`Annulation ignorée (${ev.id}).`);
        break;
      }
      case 'tour_verse':
        etat.versements.push({ tour: ev.tour, montant: ev.montant, mode: ev.mode, ref: ev.ref || '', date: ev.date });
        break;
      default:
        etat.erreurs.push(`Événement inconnu : ${ev.type}`);
    }
  }
  return etat;
}

export function ajouterPeriode(dateIso, frequence, n) {
  const [a, m, j] = dateIso.split('-').map(Number);
  const f = FREQUENCES[frequence];
  let d;
  if (f.mois) {
    // Garde le même jour du mois ; si le mois est plus court, prend le dernier jour.
    const mois = m - 1 + n * f.mois;
    const dernierJour = new Date(Date.UTC(a, mois + 1, 0)).getUTCDate();
    d = new Date(Date.UTC(a, mois, Math.min(j, dernierJour)));
  } else {
    d = new Date(Date.UTC(a, m - 1, j + n * f.jours));
  }
  return d.toISOString().slice(0, 10);
}

// Un tour par membre, dans l'ordre de la liste. Tours numérotés à partir de 1.
export function calendrier(etat) {
  const { groupe, membres } = etat;
  if (!groupe) return [];
  const pot = groupe.montant * membres.length;
  return membres.map((m, i) => {
    const numero = i + 1;
    const payes = cotisationsValides(etat).filter((c) => c.tour === numero);
    const collecte = payes.reduce((s, c) => s + c.montant, 0);
    const versement = etat.versements.find((v) => v.tour === numero) || null;
    const ontPaye = new Set(payes.map((c) => c.membreId));
    return {
      numero,
      date: ajouterPeriode(groupe.debut, groupe.frequence, i),
      beneficiaire: m,
      pot,
      collecte,
      manquants: membres.filter((x) => !ontPaye.has(x.id)),
      versement,
    };
  });
}

export function cotisationsValides(etat) {
  return etat.cotisations.filter((c) => !c.annulee);
}

// Le tour en cours est le dernier dont la date est passée (ou le premier si rien n'a commencé).
export function tourEnCours(etat, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const cal = calendrier(etat);
  if (!cal.length) return null;
  let courant = cal[0];
  for (const t of cal) if (t.date <= aujourdhui) courant = t;
  return courant;
}

export function releveMembre(etat, membreId, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const membre = etat.membres.find((m) => m.id === membreId);
  if (!membre) return null;
  const cal = calendrier(etat);
  const toursEchus = cal.filter((t) => t.date <= aujourdhui).map((t) => t.numero);
  const siennes = cotisationsValides(etat).filter((c) => c.membreId === membreId);
  const toursPayes = new Set(siennes.map((c) => c.tour));
  const totalVerse = siennes.reduce((s, c) => s + c.montant, 0);
  const sonTour = cal.find((t) => t.beneficiaire.id === membreId);
  const toursEnRetard = toursEchus.filter((n) => !toursPayes.has(n));
  return {
    membre,
    totalVerse,
    attendu: toursEchus.length * etat.groupe.montant,
    toursEnRetard,
    sonTour,
    recu: sonTour?.versement || null,
    cotisations: siennes,
    annulees: etat.cotisations.filter((c) => c.membreId === membreId && c.annulee),
  };
}

export function fcfa(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' F';
}

export function dateFr(iso) {
  const [a, m, j] = iso.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

// Texte court pour SMS (≈ 160 caractères si possible) : pas d'accents superflus ni d'emoji.
export function texteReleve(etat, r) {
  const g = etat.groupe;
  const lignes = [
    `${g.nom} - ${r.membre.nom}`,
    `Verse: ${fcfa(r.totalVerse)} / attendu ${fcfa(r.attendu)}`,
  ];
  if (r.toursEnRetard.length) lignes.push(`Retard: tour ${r.toursEnRetard.join(', ')}`);
  else lignes.push('A jour');
  if (r.sonTour) lignes.push(`Votre tour: n°${r.sonTour.numero} le ${dateFr(r.sonTour.date)} (${fcfa(r.sonTour.pot)})`);
  return lignes.join('\n');
}

// Contrôles avant d'enregistrer une cotisation. Renvoie une liste de messages (vide = OK).
export function verifierCotisation(etat, { membreId, tour, montant, mode, ref }) {
  const pb = [];
  if (!etat.membres.some((m) => m.id === membreId)) pb.push('Choisissez un membre.');
  if (!(tour >= 1 && tour <= etat.membres.length)) pb.push('Tour invalide.');
  if (!(montant > 0)) pb.push('Le montant doit être positif.');
  if (!MODES[mode]) pb.push('Choisissez un mode de paiement.');
  if ((mode === 'orange' || mode === 'moov') && !String(ref || '').trim())
    pb.push('Saisissez la référence de la transaction Mobile Money.');
  if (ref && cotisationsValides(etat).some((c) => c.ref && c.ref.trim().toUpperCase() === ref.trim().toUpperCase()))
    pb.push('Cette référence Mobile Money est déjà enregistrée.');
  if (cotisationsValides(etat).some((c) => c.membreId === membreId && c.tour === tour))
    pb.push('Ce membre a déjà cotisé pour ce tour.');
  return pb;
}
