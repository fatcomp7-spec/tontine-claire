import * as T from './tontine.js';
import * as S from './stockage.js';

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const retour = (href, texte = '← Retour') => `<a class="retour" href="${href}">${texte}</a>`;

function ajouter(gid, type, donnees) {
  S.ajouter(gid, T.evenement(type, donnees));
}

// ---------- Écrans ----------

function ecranAccueil() {
  const groupes = S.listeGroupes().map(({ id, journal }) => ({ id, etat: T.etatGroupe(journal) }));
  app.innerHTML = `
    <h1>Mes tontines</h1>
    ${groupes.length ? groupes.map(({ id, etat }) => `
      <a class="carte" href="#/g/${id}" style="display:block;color:inherit;text-decoration:none">
        <div class="gros" style="font-size:22px">${esc(etat.groupe.nom)}</div>
        <div class="discret">${etat.membres.length} membres · ${T.fcfa(etat.groupe.montant)} ${T.FREQUENCES[etat.groupe.frequence].label.toLowerCase()}</div>
      </a>`).join('') : '<p class="discret">Aucune tontine pour l\'instant.</p>'}
    <a class="bouton" href="#/nouveau">➕ Nouvelle tontine</a>
    <h2>Sauvegarde</h2>
    <p class="discret">Les données restent sur ce téléphone. Faites une copie de temps en temps.</p>
    <button class="secondaire" id="exporter">💾 Enregistrer une copie</button>
    <label class="bouton secondaire" style="margin:8px 0">📂 Restaurer une copie<input type="file" id="importer" accept="application/json" hidden></label>`;
  document.getElementById('exporter').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([S.exporter()], { type: 'application/json' }));
    a.download = `tontines-${aujourdhui()}.json`;
    a.click();
  };
  document.getElementById('importer').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { S.importer(await f.text()); route(); }
    catch (err) { alert('Impossible de lire ce fichier : ' + err.message); }
  };
}

function ecranNouveau() {
  app.innerHTML = `
    ${retour('#/')}
    <h1>Nouvelle tontine</h1>
    <form id="f" class="carte">
      <label for="nom">Nom du groupe</label>
      <input id="nom" required placeholder="Ex. : Tontine des femmes de Tanghin">
      <label for="montant">Cotisation par personne (F CFA)</label>
      <input id="montant" type="number" inputmode="numeric" min="1" required placeholder="5000">
      <label>Fréquence</label>
      <div class="choix">${Object.entries(T.FREQUENCES).map(([k, f], i) =>
        `<label><input type="radio" name="freq" value="${k}" ${i === 2 ? 'checked' : ''}> ${f.label}</label>`).join('')}</div>
      <label for="debut">Date du premier tour</label>
      <input id="debut" type="date" required value="${aujourdhui()}">
      <button type="submit">Créer la tontine</button>
    </form>`;
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault();
    const gid = T.nouvelId('g');
    S.creerGroupe(gid, T.evenement('groupe_cree', {
      nom: document.getElementById('nom').value.trim(),
      montant: Number(document.getElementById('montant').value),
      frequence: document.querySelector('input[name=freq]:checked').value,
      debut: document.getElementById('debut').value,
    }));
    location.hash = `#/g/${gid}/membres`;
  };
}

function ecranGroupe(gid) {
  const etat = T.etatGroupe(S.journal(gid));
  const g = etat.groupe;
  const t = T.tourEnCours(etat);
  const pct = t ? Math.min(100, Math.round((t.collecte / t.pot) * 100)) : 0;
  app.innerHTML = `
    ${retour('#/', '← Mes tontines')}
    <h1>${esc(g.nom)}</h1>
    ${t ? `
    <div class="carte">
      <div class="discret">Tour n°${t.numero} sur ${etat.membres.length} · ${T.dateFr(t.date)}</div>
      <div>Bénéficiaire : <strong>${esc(t.beneficiaire.nom)}</strong></div>
      <div class="gros">${T.fcfa(t.collecte)} <span class="discret">/ ${T.fcfa(t.pot)}</span></div>
      <div class="barre"><div style="width:${pct}%"></div></div>
      ${t.versement ? `<div class="ok">✅ Versé à ${esc(t.beneficiaire.nom)} le ${T.dateFr(t.versement.date)}</div>`
        : t.manquants.length ? `<div class="ko">Manque : ${t.manquants.map((m) => esc(m.nom)).join(', ')}</div>`
        : '<div class="ok">Tout le monde a cotisé ✅</div>'}
    </div>` : '<div class="carte">Ajoutez les membres pour créer le calendrier des tours.</div>'}
    <div class="grille">
      <a class="bouton" href="#/g/${gid}/cotiser"><span>💰</span>Cotisation</a>
      <a class="bouton" href="#/g/${gid}/membres"><span>👥</span>Membres</a>
      <a class="bouton" href="#/g/${gid}/tours"><span>📅</span>Tours</a>
      <a class="bouton" href="#/g/${gid}/journal"><span>📖</span>Historique</a>
    </div>
    <p class="discret">${T.fcfa(g.montant)} par personne · ${T.FREQUENCES[g.frequence].label.toLowerCase()}</p>`;
}

function ecranMembres(gid) {
  const etat = T.etatGroupe(S.journal(gid));
  const cal = T.calendrier(etat);
  app.innerHTML = `
    ${retour(`#/g/${gid}`)}
    <h1>Membres (${etat.membres.length})</h1>
    <div class="carte">
      <ul class="liste">${etat.membres.map((m, i) => {
        const r = T.releveMembre(etat, m.id);
        return `<li><a href="#/g/${gid}/m/${m.id}"><strong>${i + 1}. ${esc(m.nom)}</strong><br>
          <span class="discret">Tour le ${T.dateFr(cal[i].date)}${m.tel ? ' · ' + esc(m.tel) : ''}</span></a>
          ${r.toursEnRetard.length ? '<span class="badge ko">Retard</span>' : '<span class="badge ok">À jour</span>'}</li>`;
      }).join('') || '<li class="discret">Aucun membre.</li>'}</ul>
    </div>
    <form id="f" class="carte">
      <h2 style="margin-top:0">Ajouter un membre</h2>
      <p class="discret">L'ordre d'ajout donne l'ordre des tours. Vous pourrez le changer dans « Tours ».</p>
      <label for="nom">Nom</label><input id="nom" required autocomplete="off">
      <label for="tel">Téléphone (pour le relevé par SMS)</label>
      <input id="tel" type="tel" inputmode="tel" placeholder="70 00 00 00">
      <button type="submit">➕ Ajouter</button>
    </form>`;
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault();
    ajouter(gid, 'membre_ajoute', {
      membreId: T.nouvelId('m'),
      nom: document.getElementById('nom').value.trim(),
      tel: document.getElementById('tel').value.trim(),
    });
    ecranMembres(gid);
    document.getElementById('nom').focus();
  };
}

function ecranCotiser(gid) {
  const etat = T.etatGroupe(S.journal(gid));
  const t = T.tourEnCours(etat);
  if (!t) { location.hash = `#/g/${gid}/membres`; return; }
  const membreParDefaut = t.manquants[0]?.id;
  app.innerHTML = `
    ${retour(`#/g/${gid}`)}
    <h1>Enregistrer une cotisation</h1>
    <form id="f" class="carte">
      <label for="tour">Tour</label>
      <select id="tour">${T.calendrier(etat).map((x) =>
        `<option value="${x.numero}" ${x.numero === t.numero ? 'selected' : ''}>Tour ${x.numero} · ${T.dateFr(x.date)} · ${esc(x.beneficiaire.nom)}</option>`).join('')}</select>
      <label for="membre">Qui a payé ?</label>
      <select id="membre">${etat.membres.map((m) =>
        `<option value="${m.id}" ${m.id === membreParDefaut ? 'selected' : ''}>${esc(m.nom)}</option>`).join('')}</select>
      <label for="montant">Montant (F CFA)</label>
      <input id="montant" type="number" inputmode="numeric" value="${etat.groupe.montant}">
      <label>Comment ?</label>
      <div class="choix">${Object.entries(T.MODES).map(([k, v], i) =>
        `<label><input type="radio" name="mode" value="${k}" ${i === 0 ? 'checked' : ''}> ${v}</label>`).join('')}</div>
      <div id="blocRef" hidden>
        <label for="ref">Référence de la transaction (dans le SMS reçu)</label>
        <input id="ref" autocomplete="off" placeholder="Ex. : PP241217.1530.A12345">
      </div>
      <div id="erreurs"></div>
      <button type="submit">✅ Enregistrer</button>
    </form>
    <p class="discret">Une cotisation enregistrée ne peut pas être effacée. En cas d'erreur, on l'annule depuis l'historique et l'annulation reste visible.</p>`;
  const majRef = () => {
    const m = document.querySelector('input[name=mode]:checked').value;
    document.getElementById('blocRef').hidden = !(m === 'orange' || m === 'moov' || m === 'autre');
  };
  document.querySelectorAll('input[name=mode]').forEach((r) => (r.onchange = majRef));
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault();
    const saisie = {
      membreId: document.getElementById('membre').value,
      tour: Number(document.getElementById('tour').value),
      montant: Number(document.getElementById('montant').value),
      mode: document.querySelector('input[name=mode]:checked').value,
      ref: document.getElementById('blocRef').hidden ? '' : document.getElementById('ref').value.trim(),
    };
    const pb = T.verifierCotisation(etat, saisie);
    if (pb.length) {
      document.getElementById('erreurs').innerHTML = `<div class="erreurs">${pb.map(esc).join('<br>')}</div>`;
      return;
    }
    ajouter(gid, 'cotisation', { cotisationId: T.nouvelId('c'), ...saisie });
    location.hash = `#/g/${gid}`;
  };
}

function ecranTours(gid) {
  const etat = T.etatGroupe(S.journal(gid));
  const cal = T.calendrier(etat);
  const courant = T.tourEnCours(etat);
  app.innerHTML = `
    ${retour(`#/g/${gid}`)}
    <h1>Calendrier des tours</h1>
    ${cal.map((t) => `
      <div class="carte" ${t.numero === courant?.numero ? 'style="border:3px solid var(--vert)"' : ''}>
        <div class="discret">Tour ${t.numero} · ${T.dateFr(t.date)}</div>
        <div><strong>${esc(t.beneficiaire.nom)}</strong> reçoit ${T.fcfa(t.pot)}</div>
        <div>Collecté : ${T.fcfa(t.collecte)}${t.manquants.length && t.date <= aujourdhui() ? ` · <span class="ko">${t.manquants.length} manquant(s)</span>` : ''}</div>
        ${t.versement ? `<div class="ok">✅ Versé le ${T.dateFr(t.versement.date)} (${T.MODES[t.versement.mode]}${t.versement.ref ? ' · ' + esc(t.versement.ref) : ''})</div>`
          : `<button class="secondaire" data-verser="${t.numero}">Marquer comme versé à ${esc(t.beneficiaire.nom)}</button>`}
        ${!etat.versements.length && t.numero > 1 ? `<button class="secondaire" data-monter="${t.numero}">⬆ Avancer d'une place</button>` : ''}
      </div>`).join('')}
    ${etat.versements.length ? '<p class="discret">L\'ordre est bloqué : un premier tour a déjà été versé.</p>' : ''}`;
  app.querySelectorAll('[data-monter]').forEach((b) => (b.onclick = () => {
    const i = Number(b.dataset.monter) - 1;
    const ordre = etat.membres.map((m) => m.id);
    [ordre[i - 1], ordre[i]] = [ordre[i], ordre[i - 1]];
    ajouter(gid, 'ordre_modifie', { ordre });
    ecranTours(gid);
  }));
  app.querySelectorAll('[data-verser]').forEach((b) => (b.onclick = () => {
    const n = Number(b.dataset.verser);
    const t = cal[n - 1];
    const mode = prompt(`Comment ${t.beneficiaire.nom} a reçu l'argent ?\n1 = Espèces, 2 = Orange Money, 3 = Moov Money`, '1');
    const m = { 1: 'especes', 2: 'orange', 3: 'moov' }[String(mode).trim()];
    if (!m) return;
    const ref = m === 'especes' ? '' : (prompt('Référence de la transaction :') || '').trim();
    if (m !== 'especes' && !ref) return;
    ajouter(gid, 'tour_verse', { tour: n, montant: t.collecte, mode: m, ref });
    ecranTours(gid);
  }));
}

function ecranReleve(gid, mid) {
  const etat = T.etatGroupe(S.journal(gid));
  const r = T.releveMembre(etat, mid);
  if (!r) { location.hash = `#/g/${gid}/membres`; return; }
  const texte = T.texteReleve(etat, r);
  const tel = r.membre.tel.replace(/\D/g, '');
  const telIntl = tel.length === 8 ? '226' + tel : tel; // Burkina Faso : +226
  app.innerHTML = `
    ${retour(`#/g/${gid}/membres`)}
    <h1>${esc(r.membre.nom)}</h1>
    <div class="carte">
      <div class="discret">A versé</div>
      <div class="gros">${T.fcfa(r.totalVerse)} <span class="discret">/ ${T.fcfa(r.attendu)} attendus à ce jour</span></div>
      ${r.toursEnRetard.length ? `<div class="ko">En retard : tour ${r.toursEnRetard.join(', ')}</div>` : '<div class="ok">✅ À jour</div>'}
    </div>
    <div class="carte">
      <div class="discret">Son tour</div>
      <div><strong>Tour ${r.sonTour.numero}</strong> le ${T.dateFr(r.sonTour.date)} · ${T.fcfa(r.sonTour.pot)}</div>
      ${r.recu ? `<div class="ok">✅ Reçu le ${T.dateFr(r.recu.date)}</div>` : ''}
    </div>
    <h2>Envoyer le relevé</h2>
    ${tel ? `
      <a class="bouton" href="sms:${tel}?body=${encodeURIComponent(texte)}">✉️ Par SMS</a>
      <a class="bouton secondaire" href="https://wa.me/${telIntl}?text=${encodeURIComponent(texte)}" target="_blank" rel="noopener">💬 Par WhatsApp</a>`
      : '<p class="discret">Ajoutez un numéro de téléphone pour envoyer le relevé.</p>'}
    <h2>Détail des cotisations</h2>
    <div class="carte"><ul class="liste">${[...r.cotisations, ...r.annulees].sort((a, b) => a.date.localeCompare(b.date)).map((c) => `
      <li class="${c.annulee ? 'barree' : ''}"><span>Tour ${c.tour} · ${T.dateFr(c.date)}<br><span class="discret">${T.MODES[c.mode]}${c.ref ? ' · ' + esc(c.ref) : ''}${c.annulee ? ' · annulée : ' + esc(c.annulee.motif) : ''}</span></span>
      <strong>${T.fcfa(c.montant)}</strong></li>`).join('') || '<li class="discret">Aucune cotisation.</li>'}</ul></div>`;
}

const LIBELLES = {
  groupe_cree: (e) => `Tontine créée : ${T.fcfa(e.montant)}, ${T.FREQUENCES[e.frequence].label.toLowerCase()}`,
  membre_ajoute: (e) => `Membre ajouté : ${e.nom}`,
  ordre_modifie: () => 'Ordre des tours modifié',
  cotisation: (e, n) => `Cotisation de ${n(e.membreId)} : ${T.fcfa(e.montant)} pour le tour ${e.tour} (${T.MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`,
  cotisation_annulee: (e) => `Cotisation annulée. Motif : ${e.motif}`,
  tour_verse: (e) => `Tour ${e.tour} versé : ${T.fcfa(e.montant)} (${T.MODES[e.mode]}${e.ref ? ' · ' + e.ref : ''})`,
};

function ecranJournal(gid) {
  const journal = S.journal(gid);
  const etat = T.etatGroupe(journal);
  const nom = (id) => etat.membres.find((m) => m.id === id)?.nom || '?';
  app.innerHTML = `
    ${retour(`#/g/${gid}`)}
    <h1>Historique</h1>
    <p class="discret">Tout ce qui a été fait dans cette tontine, du plus récent au plus ancien. Rien ne peut être effacé.</p>
    <div class="carte"><ul class="liste journal">${[...journal].reverse().map((e) => {
      const c = e.type === 'cotisation' ? etat.cotisations.find((x) => x.id === e.cotisationId) : null;
      return `<li><span class="discret">${T.dateFr(e.date)} ${e.date.slice(11, 16)}</span>
        <span class="${c?.annulee ? 'barree' : ''}">${esc((LIBELLES[e.type] || (() => e.type))(e, nom))}</span>
        ${c && !c.annulee ? `<button class="danger" data-annuler="${c.id}" style="min-height:44px;font-size:16px">Annuler cette cotisation</button>` : ''}</li>`;
    }).join('')}</ul></div>`;
  app.querySelectorAll('[data-annuler]').forEach((b) => (b.onclick = () => {
    const motif = (prompt("Pourquoi annuler ? (visible par tous)") || '').trim();
    if (!motif) return;
    ajouter(gid, 'cotisation_annulee', { cotisationId: b.dataset.annuler, motif });
    ecranJournal(gid);
  }));
}

// ---------- Navigation ----------

function route() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  window.scrollTo(0, 0);
  if (p[0] === 'nouveau') return ecranNouveau();
  if (p[0] === 'g' && p[1] && S.journal(p[1]).length) {
    const [, gid, ecran, mid] = p;
    if (ecran === 'membres') return ecranMembres(gid);
    if (ecran === 'cotiser') return ecranCotiser(gid);
    if (ecran === 'tours') return ecranTours(gid);
    if (ecran === 'journal') return ecranJournal(gid);
    if (ecran === 'm') return ecranReleve(gid, mid);
    return ecranGroupe(gid);
  }
  return ecranAccueil();
}

window.addEventListener('hashchange', route);
const majReseau = () => (document.getElementById('reseau').hidden = navigator.onLine);
window.addEventListener('online', majReseau);
window.addEventListener('offline', majReseau);
majReseau();
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
