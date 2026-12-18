// Smoke driver for Tontine Claire: drives the real app in headless Chromium.
// Usage: node driver.mjs [baseUrl] [outDir]
//   baseUrl defaults to http://localhost:4200 (Angular dev server, proxies /api to :8080)
//   outDir  defaults to ./shots (relative to the current directory)
// Flow: create a treasurer account -> create a tontine -> add 2 members ->
//       open the group page -> check the events reached the API.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });

// Unique phone per run: the API refuses a number that already has an account.
const tel = '7' + String(Date.now()).slice(-7);
const pin = '2468';
const nomTontine = 'Tontine test ' + tel;

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const erreurs = [];
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept()); // confirm()/alert() would otherwise block
const shot = async (nom) => { const f = `${out}/${nom}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };

try {
  await page.goto(base);
  await page.getByRole('heading', { name: /Mes (groupes|tontines)/ }).waitFor({ timeout: 60000 });
  await shot('01-accueil');

  // Creating a group needs an account: without one, « Nouvelle tontine » leads to the account page.
  await page.getByRole('link', { name: /Nouvelle tontine/ }).click();
  await page.getByText(/il faut un compte trésorier/).waitFor();
  await page.getByRole('link', { name: /Retour/ }).click();

  // Account (phone + PIN + SMS code read from the API log).
  await creerCompte(page, { nom: 'Trésorier Test', tel, pin });
  console.log('account created', tel, 'pin', pin);

  // Tontine
  await page.getByRole('link', { name: /Nouvelle tontine/ }).click();
  await page.fill('#nom', nomTontine);
  await page.fill('#montant', '5000');
  await page.getByRole('button', { name: 'Créer la tontine' }).click();
  await page.waitForURL(/\/g\/[^/]+\/membres$/);
  const gid = page.url().split('/g/')[1].split('/')[0];
  console.log('tontine created', gid);

  // Members
  for (const [nom, t] of [['Awa Ouédraogo', '70112233'], ['Issa Kaboré', '76445566']]) {
    await page.fill('#nom', nom);
    await page.fill('#tel', t);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByText(nom).first().waitFor();
  }
  await shot('02-membres');

  await page.goto(`${base}/#/g/${gid}`); // hash routing (withHashLocation): deep links need /#/
  await page.getByRole('heading', { name: nomTontine }).waitFor();
  await page.getByText('Bénéficiaire').waitFor();
  await shot('03-groupe');

  // Server side: the outbox pushes events in the background; poll the API with the stored token.
  const nb = await page.evaluate(async (gid) => {
    const jeton = JSON.parse(localStorage.getItem('tc:session')).jeton; // session key used by StockageService
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`/api/groupes/${gid}/evenements`, { headers: { Authorization: 'Bearer ' + jeton } });
      if (r.ok) { const l = await r.json(); if (l.length >= 3) return l.length; } // group created + 2 members
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return -1;
  }, gid);
  console.log('events on server', nb);
  if (nb < 3) throw new Error('events did not reach the API');

  // Cotisation (cash) -> receipt.
  const groupe = () => page.goto(`${base}/#/g/${gid}`);
  await page.getByRole('link', { name: /cotisation/i }).click();
  await page.getByRole('heading', { name: /cotisation/i }).waitFor();
  await shot('04-cotiser');
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await page.getByRole('heading', { name: /Cotisation enregistrée/ }).waitFor();
  await shot('05-recu');

  // Every other page reachable from the group page.
  const pages = [['Tours', '06-tours'], ['Historique', '07-historique'], ['Retards', '08-retards'],
    ['Caisse', '09-caisse'], ['Règlement', '10-reglement']];
  for (const [lien, nom] of pages) {
    await groupe();
    await page.getByRole('link', { name: new RegExp(lien) }).first().click();
    await page.locator('h1').waitFor();
    await shot(nom);
  }
  await groupe();
  await page.getByRole('link', { name: /Membres/ }).click();
  await page.getByRole('link', { name: /Awa Ouédraogo/ }).click();
  await page.getByRole('heading', { name: 'Awa Ouédraogo' }).waitFor();
  await shot('11-releve');

  await page.goto(`${base}/#/`);
  await page.locator('.titre-carte', { hasText: nomTontine }).waitFor();
  await shot('12-accueil-avec-tontine');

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
