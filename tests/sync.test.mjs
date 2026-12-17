import test from 'node:test';
import assert from 'node:assert/strict';
import { creerSync, versLigne, depuisLigne } from '../app/sync.js';

function memoire() { const m = new Map(); return { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; }

// Faux serveur Supabase : garde les lignes et refuse les doublons comme le ferait la clé primaire.
function fauxServeur() {
  const appels = []; const evenements = new Map(); const groupes = new Map();
  const fetch = async (url, opt) => {
    const u = new URL(url); const corps = opt.body ? JSON.parse(opt.body) : null;
    appels.push({ chemin: u.pathname + u.search, methode: opt.method, auth: opt.headers.Authorization, prefer: opt.headers.Prefer });
    const rep = (o, s = 200) => ({ ok: s < 300, status: s, text: async () => (o == null ? '' : JSON.stringify(o)) });
    if (u.pathname === '/auth/v1/signup') return rep({ access_token: 'AT1', refresh_token: 'RT1', expires_in: 3600 });
    if (u.pathname === '/rest/v1/groupes' && opt.method === 'POST') { if (!groupes.has(corps.id)) groupes.set(corps.id, 'jeton123'); return rep(null, 201); }
    if (u.pathname === '/rest/v1/groupes') return rep([{ jeton_lecture: groupes.get(u.searchParams.get('id').slice(3)) }]);
    if (u.pathname === '/rest/v1/evenements') { for (const l of corps) if (!evenements.has(l.id)) evenements.set(l.id, l); return rep(null, 201); }
    if (u.pathname === '/rest/v1/rpc/voir_journal')
      return rep(corps.p_jeton === groupes.get(corps.p_groupe) ? [...evenements.values()].map((l) => ({ ...l })) : []);
    return rep({ message: 'inconnu' }, 404);
  };
  return { fetch, appels, evenements };
}

const journal = [
  { id: 'ev_1', type: 'groupe_cree', date: '2026-12-17T08:00:00.000Z', auteur: 'trésorier', nom: 'T', montant: 5000, frequence: 'mensuel', debut: '2026-12-01' },
  { id: 'ev_2', type: 'membre_ajoute', date: '2026-12-17T08:01:00.000Z', auteur: 'trésorier', membreId: 'm_a', nom: 'Awa', tel: '' },
];

test('conversion aller-retour', () => {
  const l = versLigne('g_x', journal[0]);
  assert.equal(l.donnees.auteur, undefined);
  const { auteur, ...attendu } = journal[0];
  assert.deepEqual(depuisLigne(l), attendu);
});

test('sans configuration, rien n’est envoyé', async () => {
  const s = creerSync({ url: '', cle: '', memoire: memoire(), fetch: () => assert.fail('aucun appel attendu') });
  assert.equal(await s.pousser('g_x', journal), 0);
});

test('envoi incrémental, sans doublon, puis lecture par lien', async () => {
  const srv = fauxServeur(); const mem = memoire();
  const s = creerSync({ url: 'https://exemple.supabase.co', cle: 'ANON', fetch: srv.fetch, memoire: mem });
  assert.equal(s.enAttente('g_x', journal), 2);
  assert.equal(await s.pousser('g_x', journal), 2);
  assert.equal(await s.pousser('g_x', journal), 0, 'rien de nouveau');
  const j2 = [...journal, { id: 'ev_3', type: 'membre_ajoute', date: '2026-12-17T08:02:00.000Z', membreId: 'm_b', nom: 'Bila' }];
  assert.equal(await s.pousser('g_x', j2), 1);
  assert.equal(srv.evenements.size, 3);
  assert.equal(srv.appels.filter((a) => a.chemin === '/auth/v1/signup').length, 1, 'un seul compte créé');
  assert.ok(srv.appels.filter((a) => a.chemin.startsWith('/rest/v1/evenements')).every((a) => a.auth === 'Bearer AT1' && a.prefer.includes('ignore-duplicates')));

  const jeton = await s.jetonLecture('g_x');
  assert.equal(jeton, 'jeton123');
  const lu = await creerSync({ url: 'https://exemple.supabase.co', cle: 'ANON', fetch: srv.fetch, memoire: memoire() }).lireAvecJeton('g_x', jeton);
  assert.deepEqual(lu.map((e) => e.nom), ['T', 'Awa', 'Bila']);
  assert.deepEqual(await s.lireAvecJeton('g_x', 'faux'), []);
});

test('un envoi interrompu est repris sans perte', async () => {
  const srv = fauxServeur(); const mem = memoire(); let coupure = true;
  const fetch = async (url, opt) => {
    if (coupure && url.includes('/evenements')) { coupure = false; throw new Error('réseau coupé'); }
    return srv.fetch(url, opt);
  };
  const s = creerSync({ url: 'https://exemple.supabase.co', cle: 'ANON', fetch, memoire: mem });
  await assert.rejects(s.pousser('g_x', journal));
  assert.equal(s.enAttente('g_x', journal), 2);
  assert.equal(await s.pousser('g_x', journal), 2);
  assert.equal(srv.evenements.size, 2);
});
