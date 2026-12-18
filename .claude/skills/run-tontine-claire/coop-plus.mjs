// Smoke driver for lot C (cooperative): producer search, advance on inputs, payment slip, stock + group sale with margin,
// price history chart, villages and ranking, campaign + collection goals.
// Usage: node coop-plus.mjs [baseUrl] [outDir]   (defaults: http://localhost:4200, ./shots) -> screenshots k01…k07
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const tel = '6' + String(Date.now()).slice(-7);
const nomCoop = 'Coop plus ' + tel;

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const erreurs = [];
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept());
const shot = async (nom) => { const f = `${out}/${nom}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };
const verifier = (ok, msg) => { if (!ok) throw new Error(msg); };
const prix = async (gid, sesameA) => {
  await page.goto(`${base}/#/c/${gid}/prix`);
  await page.locator('#prix-0-A').fill(String(sesameA));
  await page.getByRole('button', { name: /Enregistrer les prix/ }).click();
  await page.waitForURL(new RegExp(`/c/${gid}$`));
};
const peser = async (gid, producteur, poids) => {
  await page.goto(`${base}/#/c/${gid}/collecte`);
  await page.selectOption('#prod', { label: producteur });
  await page.fill('#poids', String(poids));
  await page.getByRole('button', { name: /Enregistrer la pesée/ }).click();
  await page.getByRole('heading', { name: /Pesée enregistrée/ }).waitFor();
};

try {
  await page.goto(base);
  await creerCompte(page, { nom: 'Gérante Coop', tel, pin: '2468' });
  await page.getByRole('link', { name: /Nouvelle/ }).click();
  await page.getByLabel(/Coopérative agricole/).check();
  await page.fill('#cnom', nomCoop);
  await page.fill('#produits', 'Sésame, Karité');
  await page.getByRole('button', { name: 'Créer la coopérative' }).click();
  await page.waitForURL(/\/c\/[^/]+\/producteurs$/);
  const gid = page.url().split('/c/')[1].split('/')[0];
  const producteurs = [['Mariam Sawadogo', 'Koudougou (Sabou)'], ['Boukary Zongo', 'Réo'], ['Awa Yaméogo', 'Réo'],
    ['Issa Ouédraogo', 'Sabou'], ['Rasmata Kaboré', 'Poa'], ['Éric Bationo', 'Sabou']];
  for (const [nom, village] of producteurs) {
    await page.fill('#nom', nom); await page.fill('#village', village);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByRole('link', { name: new RegExp(nom) }).waitFor();
  }
  // C6 search by village, accents ignored
  await page.fill('#cherche', 'reo');
  await page.getByRole('link', { name: /Awa Yaméogo/ }).waitFor();
  verifier(await page.locator('ul.liste li').count() === 2, 'search "reo" should give 2 producers');
  await shot('k01-recherche');

  // C4 two price changes -> curve; weighings
  await prix(gid, 450);
  await prix(gid, 500);
  await peser(gid, 'Mariam Sawadogo (Koudougou (Sabou))', 300);
  await peser(gid, 'Boukary Zongo (Réo)', 100);
  await page.goto(`${base}/#/c/${gid}/prix`);
  await page.getByRole('heading', { name: 'Évolution des prix' }).waitFor();
  verifier(await page.locator('.graphique circle').count() === 2, 'price curve should have 2 points');
  await shot('k02-courbe-prix');

  // C3 advance, C8 payment slip
  await page.goto(`${base}/#/c/${gid}/producteurs`);
  await page.getByRole('link', { name: /Boukary Zongo/ }).click();
  await page.getByRole('button', { name: /Faire une avance/ }).click();
  await page.fill('#am', '10000');
  await page.fill('#amotif', "Sac d'engrais NPK");
  await page.getByRole('button', { name: /Enregistrer l'avance/ }).click();
  await page.getByText('Avances : 10 000 F').waitFor();
  await page.getByText('Reste 40 000 F').waitFor(); // 100 kg × 500 − 10 000
  await shot('k03-avance');
  await page.fill('#m', '15000');
  await page.getByRole('button', { name: /Enregistrer le paiement/ }).click();
  await page.getByRole('heading', { name: /Paiement enregistré/ }).waitFor();
  await page.getByText('Reste dû : 25 000 F').waitFor();
  await shot('k04-bon-paiement');

  // C1 stock, C2 sale with margin
  await page.goto(`${base}/#/c/${gid}/ventes`);
  await page.getByText('400 kg').first().waitFor();
  await page.fill('#acheteur', 'Exportateur Bobo');
  await page.fill('#vpoids', '500');
  await page.fill('#vprix', '650');
  await page.getByRole('button', { name: /Enregistrer la vente/ }).click();
  await page.getByText(/Il n'y a que 400 kg de Sésame en stock/).waitFor();
  await page.fill('#vpoids', '250');
  await page.getByRole('button', { name: /Enregistrer la vente/ }).click();
  await page.getByText(/marge 37 500 F/).waitFor(); // 250 × (650 − 500)
  await shot('k05-ventes');

  // C5 ranking, C7 villages
  await page.goto(`${base}/#/c/${gid}/villages`);
  await page.getByRole('heading', { name: /Villages et classement/ }).waitFor();
  await page.getByText('1. Mariam Sawadogo').waitFor();
  await shot('k06-villages');

  // C9 goals, C10 campaign
  await page.goto(`${base}/#/c/${gid}/campagne`);
  await page.fill('#cnom', 'Campagne 2027');
  await page.getByRole('button', { name: /Ouvrir la campagne/ }).click();
  await page.getByText(/Campagne en cours : Campagne 2027/).waitFor();
  await page.fill('#obj-0', '1000');
  await page.getByRole('button', { name: /Enregistrer les objectifs/ }).click();
  await peser(gid, 'Issa Ouédraogo (Sabou)', 250);
  await page.goto(`${base}/#/c/${gid}`);
  await page.getByText(/Sésame : 250 kg \/ 1 000 kg \(25 %\)/).waitFor();
  await shot('k07-tableau-objectifs');

  const types = await page.evaluate(async (gid) => {
    const jeton = JSON.parse(localStorage.getItem('tc:session')).jeton;
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`/api/groupes/${gid}/evenements`, { headers: { Authorization: 'Bearer ' + jeton } });
      const l = r.ok ? await r.json() : [];
      if (l.some((e) => e.type === 'objectif_fixe') && l.filter((e) => e.type === 'collecte').length === 3) return l.map((e) => e.type);
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return [];
  }, gid);
  for (const t of ['avance_producteur', 'vente', 'campagne_ouverte', 'objectif_fixe']) verifier(types.includes(t), `server lacks ${t}`);
  console.log('events on server', types.length);
  if (erreurs.length) console.log('console errors:\n  ' + erreurs.join('\n  '));
  console.log('OK');
} catch (e) {
  await shot('zz-echec').catch(() => {});
  console.error('FAIL', e.message);
  if (erreurs.length) console.error('console errors:\n  ' + erreurs.join('\n  '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
