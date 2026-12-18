// Smoke driver for the agricultural cooperative module (routes /c/...).
// Usage: node coop.mjs [baseUrl] [outDir]   (same defaults as driver.mjs: http://localhost:4200, ./shots)
// Flow: account -> new cooperative (Sésame, Karité) -> 2 producers -> prices -> weighing -> receipt
//       -> pay the producer -> history -> partner report, with a screenshot of each page,
//       then checks the events reached the API.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const tel = '6' + String(Date.now()).slice(-7);
const nomCoop = 'Coop test ' + tel;

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const erreurs = [];
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept());
const shot = async (nom) => { const f = `${out}/${nom}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };

try {
  await page.goto(base);
  await creerCompte(page, { nom: 'Gérant Coop', tel, pin: '2468' });

  // New cooperative
  await page.getByRole('link', { name: /Nouvelle/ }).click();
  await page.getByLabel(/Coopérative agricole/).check();
  await page.fill('#cnom', nomCoop);
  await page.fill('#produits', 'Sésame, Karité');
  await shot('c01-nouvelle-coop');
  await page.getByRole('button', { name: 'Créer la coopérative' }).click();
  await page.waitForURL(/\/c\/[^/]+\/producteurs$/);
  const gid = page.url().split('/c/')[1].split('/')[0];
  console.log('cooperative created', gid);

  // Producers
  for (const [nom, village, t] of [['Mariam Sawadogo', 'Koudougou', '70223344'], ['Boukary Zongo', 'Réo', '']]) {
    await page.fill('#nom', nom);
    await page.fill('#village', village);
    await page.fill('#tel', t);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByRole('link', { name: new RegExp(nom) }).waitFor();
  }
  await shot('c02-producteurs');

  // Prices: first input of each product card = quality A
  await page.goto(`${base}/#/c/${gid}/prix`);
  await page.locator('h1').waitFor();
  const champs = page.locator('input[type=number]');
  await champs.nth(0).fill('450'); // Sésame A
  await champs.nth(3).fill('200'); // Karité A
  await shot('c03-prix');
  await page.getByRole('button', { name: /Enregistrer les prix/ }).click();
  await page.waitForURL(new RegExp(`/c/${gid}$`));

  // Weighing
  await page.getByRole('link', { name: /pesée/i }).first().click();
  await page.locator('h1').waitFor();
  await page.fill('#poids', '125.5');
  await shot('c04-pesee');
  await page.getByRole('button', { name: /Enregistrer la pesée/ }).click();
  await page.getByRole('heading', { name: /Pesée enregistrée/ }).waitFor();
  await shot('c05-bon');

  // Pay the producer
  await page.goto(`${base}/#/c/${gid}/producteurs`);
  await page.getByRole('link', { name: /Mariam Sawadogo/ }).click();
  await page.getByRole('heading', { name: 'Mariam Sawadogo' }).waitFor();
  await page.fill('#m', '20000');
  await page.getByRole('button', { name: /Enregistrer le paiement/ }).click();
  await page.getByRole('heading', { name: /Paiement enregistré/ }).waitFor(); // payment slip, to send to the producer
  await page.getByRole('link', { name: /Retour au producteur/ }).click();
  await page.getByText(/Paiements/).first().waitFor();
  await shot('c06-producteur');

  await page.goto(`${base}/#/c/${gid}`);
  await page.getByRole('heading', { name: new RegExp(nomCoop) }).waitFor();
  await shot('c07-tableau');
  await page.getByRole('link', { name: /Historique/ }).click();
  await page.locator('h1').waitFor();
  await shot('c08-historique');
  await page.goto(`${base}/#/rapport/${gid}`);
  await page.locator('h1').waitFor();
  await shot('c09-rapport');
  await page.goto(`${base}/#/`);
  await page.getByText(nomCoop).waitFor();
  await shot('c10-accueil');

  // created + 2 producers + 2 prices + weighing + payment = 7
  const nb = await page.evaluate(async (gid) => {
    const jeton = JSON.parse(localStorage.getItem('tc:session')).jeton;
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`/api/groupes/${gid}/evenements`, { headers: { Authorization: 'Bearer ' + jeton } });
      if (r.ok) { const l = await r.json(); if (l.length >= 7) return l.length; }
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return -1;
  }, gid);
  console.log('events on server', nb);
  if (nb < 7) throw new Error('cooperative events did not reach the API');
  if (erreurs.length) console.log('console errors:\n  ' + erreurs.join('\n  '));
  console.log('OK');
} catch (e) {
  await shot('zz-echec-coop').catch(() => {});
  console.error('FAIL', e.message);
  if (erreurs.length) console.error('console errors:\n  ' + erreurs.join('\n  '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
