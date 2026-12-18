// Smoke driver for the admin area (/#/admin/...) and the read-only member pages (/#/voir/<gid>/<jeton>).
// Usage: node admin.mjs [baseUrl] [outDir]   (defaults: http://localhost:4200, ./shots)
// Needs the API started with SUPER_ADMIN_TELEPHONE=70000001: registering that number gives the super_admin role.
// The account is created on first run, then reused (PIN 2468).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { connecter, creerCompte, garderAppareil, reprendreAppareil } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const SUPER_ADMIN = '70000001';
const PIN = '2468';
const suffixe = String(Date.now()).slice(-6);

const browser = await chromium.launch();
const erreurs = [];
const nouvellePage = async (viewport) => {
  const contexte = await browser.newContext({ viewport });
  await reprendreAppareil(contexte, SUPER_ADMIN); // phone already verified on a previous run: no SMS code needed
  const p = await contexte.newPage();
  p.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('dialog', (d) => d.accept());
  return p;
};
const telephone = { width: 390, height: 844 };
const ordinateur = { width: 1280, height: 900 };
let page = await nouvellePage(telephone);
const shot = async (nom, p = page) => { const f = `${out}/${nom}.png`; await p.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };
const aller = async (chemin) => { await page.goto(`${base}/#${chemin}`); await page.locator('h1').first().waitFor(); };

try {
  // Super admin account: register, or log in if it already exists.
  await page.goto(base);
  // Signup answers « déjà un compte » (409) when the account exists: then log in instead.
  if (!(await creerCompte(page, { nom: 'Super Admin', tel: SUPER_ADMIN, pin: PIN }))) {
    await page.getByRole('button', { name: "J'ai déjà un compte" }).click();
    console.log('login', await connecter(page, { tel: SUPER_ADMIN, pin: PIN }) === 'otp' ? 'with SMS code' : 'on a known device');
  }
  await garderAppareil(page, SUPER_ADMIN);
  await page.getByRole('link', { name: /Espace administration/ }).waitFor();
  console.log('super admin connected');

  // A tontine with data.
  await page.getByRole('link', { name: /Nouvelle/ }).click();
  await page.fill('#nom', 'Tontine admin ' + suffixe);
  await page.fill('#montant', '10000');
  await page.getByRole('button', { name: 'Créer la tontine' }).click();
  await page.waitForURL(/\/g\/[^/]+\/membres$/);
  const gid = page.url().split('/g/')[1].split('/')[0];
  for (const [nom, t] of [['Fatimata Ilboudo', '70556677'], ['Seydou Ouattara', '']]) {
    await page.fill('#nom', nom); await page.fill('#tel', t);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByRole('link', { name: new RegExp(nom) }).waitFor();
  }
  await aller(`/g/${gid}/cotiser`);
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await page.getByRole('heading', { name: /Cotisation enregistrée/ }).waitFor();

  // A cooperative with one weighing.
  await page.goto(`${base}/#/nouveau`);
  await page.getByLabel(/Coopérative agricole/).check();
  await page.fill('#cnom', 'Coop admin ' + suffixe);
  await page.fill('#produits', 'Sésame');
  await page.getByRole('button', { name: 'Créer la coopérative' }).click();
  await page.waitForURL(/\/c\/[^/]+\/producteurs$/);
  const cid = page.url().split('/c/')[1].split('/')[0];
  await page.fill('#nom', 'Mariam Sawadogo'); await page.fill('#village', 'Koudougou');
  await page.getByRole('button', { name: /Ajouter/ }).click();
  await page.getByRole('link', { name: /Mariam Sawadogo/ }).waitFor();
  await aller(`/c/${cid}/collecte`);
  await page.fill('#poids', '80'); await page.fill('#prix', '450');
  await page.getByRole('button', { name: /Enregistrer la pesée/ }).click();
  await page.getByRole('heading', { name: /Pesée enregistrée/ }).waitFor();

  // Consultation tokens, once the outbox has pushed everything.
  const jetons = await page.evaluate(async (ids) => {
    const jeton = JSON.parse(localStorage.getItem('tc:session')).jeton;
    const h = { Authorization: 'Bearer ' + jeton };
    const res = {};
    for (const [id, attendus] of ids) {
      for (let i = 0; i < 30; i++) {
        const r = await fetch(`/api/groupes/${id}/evenements`, { headers: h });
        if (r.ok && (await r.json()).length >= attendus) break;
        await new Promise((ok) => setTimeout(ok, 500));
      }
      res[id] = (await (await fetch(`/api/groupes/${id}/lien`, { headers: h })).json()).jeton;
    }
    return res;
  }, [[gid, 4], [cid, 3]]);
  console.log('tontine', gid, 'cooperative', cid);

  // Admin pages, on a computer screen (main use) then the dashboard on a phone.
  const session = await page.evaluate(() => localStorage.getItem('tc:session'));
  await page.screenshot({ path: `${out}/a00-accueil-admin.png`, fullPage: true });
  page = await nouvellePage(ordinateur);
  await page.goto(base);
  await page.evaluate((s) => localStorage.setItem('tc:session', s), session);
  for (const [chemin, nom] of [['/admin', 'a01-tableau-de-bord'], ['/admin/tontines', 'a02-tontines'],
    ['/admin/utilisateurs', 'a04-comptes'], ['/admin/commissions', 'a06-commissions'], ['/admin/controles', 'a07-controles'],
    ['/admin/audit', 'a08-audit'], ['/admin/parametres', 'a09-parametres']]) {
    await aller(chemin);
    await page.waitForLoadState('networkidle');
    // Lists load after the heading: wait for a row we know exists.
    if (chemin === '/admin/tontines') await page.getByRole('link', { name: new RegExp('Tontine admin ' + suffixe) }).first().waitFor();
    if (chemin === '/admin/utilisateurs') await page.getByRole('link', { name: /Super Admin/ }).first().waitFor();
    await shot(nom);
    if (chemin === '/admin/tontines') {
      await page.getByRole('link', { name: new RegExp('Tontine admin ' + suffixe) }).first().click();
      await page.waitForLoadState('networkidle');
      await shot('a03-tontine-detail');
    }
    if (chemin === '/admin/utilisateurs') {
      await page.getByRole('link', { name: /Super Admin/ }).first().click();
      await page.waitForLoadState('networkidle');
      await shot('a05-compte-detail');
    }
  }
  const pageAdmin = page;
  page = await nouvellePage(telephone);
  await page.goto(base);
  await page.evaluate((s) => localStorage.setItem('tc:session', s), session);
  await aller('/admin');
  await page.waitForLoadState('networkidle');
  await shot('a10-tableau-de-bord-telephone');
  await pageAdmin.close();

  // Member view: fresh browser, no account, phone screen.
  page = await nouvellePage(telephone);
  await aller(`/voir/${gid}/${jetons[gid]}`);
  await page.getByText('Consultation').waitFor();
  await shot('v01-consultation-tontine');
  // Same tab, another link: the page must reload (Angular reuses the component).
  await aller(`/voir/${cid}/${jetons[cid]}`);
  await page.getByRole('heading', { name: /Coop admin/ }).waitFor();
  await page.getByRole('heading', { name: 'Producteurs' }).waitFor();
  await shot('v02-consultation-coop');
  await aller(`/voir/${gid}/jeton-faux`);
  await page.getByRole('heading', { name: 'Lien invalide' }).waitFor();
  await shot('v03-lien-invalide');
  page = await nouvellePage(telephone); // and in a fresh browser
  await aller(`/voir/${gid}/jeton-faux`);
  await page.getByRole('heading', { name: 'Lien invalide' }).waitFor();

  if (erreurs.length) console.log('console errors:\n  ' + erreurs.join('\n  '));
  console.log('OK');
} catch (e) {
  await shot('zz-echec-admin').catch(() => {});
  console.error('FAIL', e.message);
  if (erreurs.length) console.error('console errors:\n  ' + erreurs.join('\n  '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
