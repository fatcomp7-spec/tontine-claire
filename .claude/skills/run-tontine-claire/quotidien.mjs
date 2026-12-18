// Smoke driver for « tontine au quotidien » (lot A): member search, edit and removal, draw of the order,
// swap of two tours, WhatsApp calendar, .ics export, several tours paid at once with a note, due-date banner.
// Usage: node quotidien.mjs [baseUrl] [outDir]   (defaults: http://localhost:4200, ./shots) -> screenshots q01…q07
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const tel = '5' + String(Date.now()).slice(-7);
const nomTontine = 'Tontine quotidien ' + tel;

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })).newPage();
const erreurs = [];
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept());
const shot = async (nom) => { const f = `${out}/${nom}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };
const verifier = (ok, msg) => { if (!ok) throw new Error(msg); };

try {
  await page.goto(base);
  await creerCompte(page, { nom: 'Trésorière Test', tel, pin: '2468' });
  await page.getByRole('link', { name: /Nouvelle tontine/ }).click();
  await page.fill('#nom', nomTontine);
  await page.fill('#montant', '5000'); // first tour today (default date) -> due-date banner on the home page
  await page.getByRole('button', { name: 'Créer la tontine' }).click();
  await page.waitForURL(/\/g\/[^/]+\/membres$/);
  const gid = page.url().split('/g/')[1].split('/')[0];
  const membres = [['Awa Ouédraogo', '70112233'], ['Issa Kaboré', '76445566'], ['Mariam Sawadogo', '71001122'],
    ['Salif Compaoré', '78990011'], ['Céline Zongo', ''], ['Boukary Traoré', '65001122']];
  for (const [nom, t] of membres) {
    await page.fill('#nom', nom); await page.fill('#tel', t);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByRole('link', { name: new RegExp(nom) }).waitFor();
  }

  // A1 search (accents ignored)
  await page.fill('#cherche', 'celine');
  await page.getByRole('link', { name: /Céline Zongo/ }).waitFor();
  verifier(await page.locator('ul.liste li').count() === 1, 'search should show one member');
  await shot('q01-recherche');
  await page.fill('#cherche', '');

  // A2 edit, A3 remove (allowed: nobody has paid yet)
  await page.getByRole('link', { name: /Salif Compaoré/ }).click();
  await page.getByRole('button', { name: /Corriger le nom/ }).click();
  await page.fill('#mnom', 'Salif Compaoré (fils)');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('heading', { name: 'Salif Compaoré (fils)' }).waitFor();
  await page.getByRole('button', { name: 'Retirer ce membre' }).click();
  await page.fill('#motif', 'A quitté le village');
  await shot('q02-retrait');
  await page.getByRole('button', { name: 'Retirer du groupe' }).click();
  await page.waitForURL(/\/membres$/);
  await page.getByRole('heading', { name: 'Membres (5)' }).waitFor();

  // A6 draw, A7 swap, A8 WhatsApp, A9 agenda
  await page.goto(`${base}/#/g/${gid}/tours`);
  await page.getByRole('button', { name: /Tirer l'ordre au sort/ }).click();
  await page.getByText(/Tirage fait/).waitFor();
  const wa = await page.getByRole('link', { name: /Partager sur WhatsApp/ }).getAttribute('href');
  verifier(decodeURIComponent(wa).includes('calendrier des tours'), 'WhatsApp text');
  const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /agenda/ }).click()]);
  const ics = readFileSync(await telechargement.path(), 'utf8');
  verifier((ics.match(/BEGIN:VEVENT/g) ?? []).length === 5, 'ics should hold 5 tours');
  const options = await page.locator('#ea option').allTextContents();
  await page.selectOption('#ea', { label: options[2] });
  await page.selectOption('#eb', { label: options[3] });
  await page.fill('#emotif', 'Frais de scolarité');
  await page.getByRole('button', { name: /Échanger les tours/ }).click();
  await page.getByText(/Tours échangés/).first().waitFor();
  await shot('q03-tours');

  // A4 several tours at once (Orange Money, one reference), A5 note
  await page.goto(`${base}/#/g/${gid}/cotiser`);
  await page.locator('#nb').waitFor();
  await page.selectOption('#nb', { index: 2 });
  await page.getByLabel('Orange Money').check();
  await page.fill('#ref', 'PP' + tel);
  await page.fill('#note', 'Payé par son mari');
  await shot('q04-cotiser-3-tours');
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await page.getByRole('heading', { name: /Cotisation enregistrée/ }).waitFor();
  await page.getByText('Tours 1, 2, 3').waitFor();
  await page.getByText('15 000 F').waitFor();
  await shot('q05-recu-lot');

  // A10 due-date banner
  await page.goto(base);
  await page.getByRole('heading', { name: /Échéances proches/ }).waitFor();
  await shot('q06-accueil-echeances');

  await page.goto(`${base}/#/g/${gid}/journal`);
  for (const t of [/tiré au sort/, /Tours échangés entre/, /Membre retiré : Salif/, /« Payé par son mari »/]) await page.getByText(t).first().waitFor();
  await shot('q07-historique');

  const types = await page.evaluate(async (gid) => {
    const jeton = JSON.parse(localStorage.getItem('tc:session')).jeton;
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`/api/groupes/${gid}/evenements`, { headers: { Authorization: 'Bearer ' + jeton } });
      const l = r.ok ? await r.json() : [];
      if (l.length >= 14) return l.map((e) => e.type);
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return [];
  }, gid);
  console.log('events on server', types.length);
  for (const t of ['membre_modifie', 'membre_retire', 'tours_echanges', 'ordre_modifie']) verifier(types.includes(t), `server lacks ${t}`);
  verifier(types.filter((t) => t === 'cotisation').length === 3, 'three cotisations on server');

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
