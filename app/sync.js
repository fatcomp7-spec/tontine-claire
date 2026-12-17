// Synchronisation avec Supabase, sans bibliothèque externe (appels HTTP directs).
// Fonctionne en « boîte d'envoi » : chaque événement est d'abord écrit sur le téléphone,
// puis envoyé dès qu'il y a du réseau. Renvoyer un événement déjà reçu ne crée pas de doublon.

export function versLigne(groupeId, ev) {
  const { id, type, date, auteur, ...donnees } = ev;
  return { id, groupe_id: groupeId, type, donnees, date_appareil: date };
}

export function depuisLigne(l) {
  return { id: l.id, type: l.type, date: new Date(l.date_appareil).toISOString(), ...l.donnees };
}

export function creerSync({ url, cle, fetch = globalThis.fetch, memoire }) {
  const actif = Boolean(url && cle);
  const base = url ? url.replace(/\/$/, '') : '';

  async function appel(chemin, { methode = 'GET', corps, jeton, prefer } = {}) {
    const entetes = { apikey: cle, 'Content-Type': 'application/json', Authorization: `Bearer ${jeton || cle}` };
    if (prefer) entetes.Prefer = prefer;
    const r = await fetch(base + chemin, { method: methode, headers: entetes, body: corps ? JSON.stringify(corps) : undefined });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }

  function enregistrerSession(s) {
    const session = {
      access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
    };
    memoire.set('session', session);
    return session;
  }

  // Compte anonyme : le téléphone du trésorier reçoit une identité sans email ni mot de passe.
  async function session() {
    let s = memoire.get('session');
    if (!s) return enregistrerSession(await appel('/auth/v1/signup', { methode: 'POST', corps: {} }));
    if (s.expires_at - 60 < Date.now() / 1000) {
      s = enregistrerSession(await appel('/auth/v1/token?grant_type=refresh_token', { methode: 'POST', corps: { refresh_token: s.refresh_token } }));
    }
    return s;
  }

  // Envoie les événements pas encore reçus par le serveur. Renvoie le nombre envoyé.
  async function pousser(groupeId, journal) {
    if (!actif) return 0;
    const deja = memoire.get(`envoyes:${groupeId}`) || 0;
    const aEnvoyer = journal.slice(deja);
    if (!aEnvoyer.length) return 0;
    const { access_token } = await session();
    const prefer = 'resolution=ignore-duplicates,return=minimal';
    if (deja === 0) await appel('/rest/v1/groupes', { methode: 'POST', corps: { id: groupeId }, jeton: access_token, prefer });
    await appel('/rest/v1/evenements', { methode: 'POST', corps: aEnvoyer.map((ev) => versLigne(groupeId, ev)), jeton: access_token, prefer });
    memoire.set(`envoyes:${groupeId}`, journal.length);
    return aEnvoyer.length;
  }

  function enAttente(groupeId, journal) {
    return journal.length - (memoire.get(`envoyes:${groupeId}`) || 0);
  }

  async function jetonLecture(groupeId) {
    if (!actif) return null;
    const enCache = memoire.get(`jeton:${groupeId}`);
    if (enCache) return enCache;
    const { access_token } = await session();
    const r = await appel(`/rest/v1/groupes?id=eq.${encodeURIComponent(groupeId)}&select=jeton_lecture`, { jeton: access_token });
    const j = r?.[0]?.jeton_lecture || null;
    if (j) memoire.set(`jeton:${groupeId}`, j);
    return j;
  }

  // Lecture pour les membres : pas de compte, seulement le lien de consultation.
  async function lireAvecJeton(groupeId, jeton) {
    const lignes = await appel('/rest/v1/rpc/voir_journal', { methode: 'POST', corps: { p_groupe: groupeId, p_jeton: jeton } });
    return lignes.map(depuisLigne);
  }

  return { actif, session, pousser, enAttente, jetonLecture, lireAvecJeton };
}
