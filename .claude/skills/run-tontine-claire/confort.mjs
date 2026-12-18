// Smoke driver for lot D (app, account, comfort): dark mode, large text, voice buttons, app lock, my name,
// verified phones (2 browsers = 2 phones), sign out everywhere, pending-uploads badge, help page, quick amounts.
// Usage: node confort.mjs [baseUrl] [outDir]   (defaults: http://localhost:4200, ./shots) -> screenshots r01…r07
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { connecter, creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const tel = '5' + String(Date.now()).slice(-7);

const browser = await chromium.launch();
const erreurs = [];
const telephone = async () => {
  const contexte = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await contexte.newPage();
  p.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('dialog', (d) => d.accept());
  return { contexte, p };
};
const { contexte, p: page } = await telephone();
const shot = async (nom, p = page) => { const f = `${out}/${nom}.png`; await p.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };
const verifier = (ok, msg) => { if (!ok) throw new Error(msg); };
const jeton = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('tc:session') ?? 'null')?.jeton);
const statutApi = (p, j) => p.evaluate(async (j) => (await fetch('/api/groupes', { headers: { Authorization: 'Bearer ' + j } })).status, j);

try {
  await page.goto(base);
  await creerCompte(page, { nom: 'Trésorière Confort', tel, pin: '2468' });

  // D9 help
  await page.getByRole('link', { name: 'Aide', exact: true }).click();
  await page.getByRole('heading', { name: 'Aide pas à pas' }).waitFor();
  await shot('r01-aide');

  // D1 dark mode, D2 large text
  await page.getByRole('link', { name: 'Réglages', exact: true }).click();
  await page.getByRole('heading', { name: 'Réglages' }).waitFor();
  await page.getByLabel('🌙 Sombre').check();
  await page.getByLabel(/Gros texte/).check();
  verifier(await page.evaluate(() => document.documentElement.className.includes('theme-sombre') && document.documentElement.className.includes('gros-texte')), 'theme classes');
  // D7 my name
  await page.fill('#monnom', 'Awa Confort');
  await page.getByRole('button', { name: 'Enregistrer mon nom' }).click();
  await page.getByText('Nom enregistré').waitFor();
  // D5 verified phones
  await page.getByText('(ce téléphone)').waitFor();
  await shot('r02-reglages-sombre');

  // Second phone: login asks for an SMS code, then both phones are listed.
  const b = await telephone();
  await b.p.goto(base);
  await b.p.getByRole('link', { name: /Se connecter \/ créer un compte/ }).click();
  await b.p.getByRole('button', { name: "J'ai déjà un compte" }).click();
  verifier(await connecter(b.p, { tel, pin: '2468' }) === 'otp', 'second phone should need an SMS code');
  await page.reload();
  await page.getByRole('heading', { name: 'Mes téléphones vérifiés' }).waitFor();
  await page.locator('ul.liste li').nth(1).waitFor();
  verifier(await page.getByRole('button', { name: 'Oublier' }).count() === 1, 'one other phone to forget');
  // D6 sign out everywhere: the other phone's token stops working, this one keeps going.
  const jetonB = await jeton(b.p);
  verifier(await statutApi(b.p, jetonB) === 200, 'phone B works before');
  await new Promise((ok) => setTimeout(ok, 1100)); // tokens are cut at the second
  await page.getByRole('button', { name: 'Déconnecter tous les autres téléphones' }).click();
  await page.getByText('Tous les autres téléphones sont déconnectés').waitFor();
  verifier(await statutApi(b.p, jetonB) === 401, 'phone B should be signed out');
  verifier(await statutApi(page, await jeton(page)) === 200, 'this phone stays signed in');
  verifier(await page.getByRole('button', { name: 'Oublier' }).count() === 0, 'only this phone left');
  await shot('r03-deconnecte-partout');
  await b.contexte.close();

  // Back to light, keep large text; D10 quick amounts, D3 voice button
  await page.getByLabel('☀️ Clair').check();
  await page.goto(base);
  await page.getByText('Connecté : Awa Confort').waitFor();
  await page.getByRole('link', { name: /Nouvelle tontine/ }).click();
  await page.fill('#nom', 'Tontine confort ' + tel);
  await page.fill('#montant', '2500');
  await page.getByRole('button', { name: 'Créer la tontine' }).click();
  await page.waitForURL(/\/g\/[^/]+\/membres$/);
  const gid = page.url().split('/g/')[1].split('/')[0];
  await page.fill('#nom', 'Mariam'); await page.getByRole('button', { name: /Ajouter/ }).click();
  await page.getByRole('link', { name: /Mariam/ }).waitFor();
  await page.goto(`${base}/#/g/${gid}`);
  await page.getByRole('button', { name: /Écouter/ }).waitFor();
  await shot('r04-groupe-gros-texte');

  // D8 pending badge: offline cotisation, then send from the header.
  await page.goto(`${base}/#/g/${gid}/cotiser`);
  await page.locator('#montant').waitFor();
  await page.waitForLoadState('networkidle'); // all pages preloaded before going offline
  await contexte.setOffline(true);
  await page.getByRole('group', { name: 'Montants rapides' }).getByRole('button', { name: '10 000 F' }).click();
  // ngModel writes the field asynchronously after the click: wait for it instead of reading at once.
  const rempli = await page.waitForFunction(() => document.querySelector('#montant')?.value === '10000', null, { timeout: 5000 }).then(() => true, () => false);
  verifier(rempli, 'quick amount should fill the field');
  await shot('r05-montants-rapides');
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await page.getByRole('heading', { name: /Cotisation enregistrée/ }).waitFor();
  await page.getByRole('button', { name: /Écouter le reçu/ }).waitFor();
  await page.getByRole('button', { name: /en attente d'envoi/ }).waitFor();
  await page.getByText('📵 Hors ligne').waitFor();
  await shot('r06-attente-hors-ligne');
  await contexte.setOffline(false);
  // Back online the app syncs by itself; the badge also sends on touch if it is still there.
  await page.getByRole('button', { name: /en attente d'envoi/ }).click({ timeout: 2000 }).catch(() => {});
  await page.getByRole('button', { name: /en attente d'envoi/ }).waitFor({ state: 'detached' });

  // D4 app lock
  await page.goto(`${base}/#/reglages`);
  await page.fill('#v1', '4826'); await page.fill('#v2', '4826');
  await page.getByRole('button', { name: /Activer le verrouillage/ }).click();
  await page.getByText(/Un code est demandé à chaque ouverture/).waitFor();
  const neuf = await contexte.newPage(); // a new tab = a new opening of the app
  await neuf.goto(base);
  await neuf.getByRole('dialog').waitFor();
  await neuf.fill('#code-verrou', '1111');
  await neuf.getByRole('button', { name: 'Ouvrir' }).click();
  await neuf.getByText('Code incorrect.').waitFor();
  await shot('r07-verrou', neuf);
  await neuf.fill('#code-verrou', '4826');
  await neuf.getByRole('button', { name: 'Ouvrir' }).click();
  await neuf.getByRole('dialog').waitFor({ state: 'detached' });
  await neuf.getByRole('heading', { name: 'Mes groupes' }).waitFor();

  const attendues = (e) => /401|Unauthorized/.test(e); // phone B's checks after being signed out
  const autres = erreurs.filter((e) => !attendues(e) && !/ERR_INTERNET_DISCONNECTED|Failed to fetch|status of 0/.test(e));
  if (autres.length) console.log('console errors:\n  ' + autres.join('\n  '));
  console.log('OK');
} catch (e) {
  await shot('zz-echec').catch(() => {});
  console.error('FAIL', e.message);
  if (erreurs.length) console.error('console errors:\n  ' + erreurs.join('\n  '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
