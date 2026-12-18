---
name: run-tontine-claire
description: Start, run, test and drive Tontine Claire (Angular PWA + Spring Boot API + PostgreSQL) on this Windows machine. Use when asked to launch/start the app ("lance mon app"), run the frontend or backend tests, take screenshots of the UI, or check that a change works in the real running app.
---

Tontine Claire = Angular 22 PWA (`frontend/`, port 4200) + Spring Boot 4 API (`backend/`, port 8080) + PostgreSQL 16.
Agent path: DB in a Docker container, API via `mvn spring-boot:run`, front via `npm start`, then drive the UI with
`.claude/skills/run-tontine-claire/driver.mjs` (Playwright, headless Chromium) which screenshots a full user flow.

All paths are relative to the repo root. Commands are Git Bash (the Bash tool), verified on Windows 11.

## Prerequisites (already on this machine)

- Docker Desktop (`C:\Program Files\Docker\Docker\Docker Desktop.exe`), often **not running** — start it first.
- JDK 27 at `C:\Program Files\Java\jdk-27`. The default `java` on PATH is **17**, too old (pom wants 21).
- Maven 3.10, Node 24.

Start Docker Desktop and wait for the engine (PowerShell tool):

```powershell
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"; $i=0; while ($i -lt 40) { docker info --format '{{.ServerVersion}}' 2>$null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 3; $i++ }
```

## Setup (once)

Database on port **5433** (5432 is taken by the user's own PostgreSQL 18, which refuses user `tontine`):

```bash
docker run -d --name tontine-db -e POSTGRES_DB=tontine -e POSTGRES_USER=tontine -e POSTGRES_PASSWORD=tontine -p 5433:5432 postgres:16-alpine
for i in $(seq 30); do docker exec tontine-db pg_isready -U tontine && break; sleep 2; done
docker exec tontine-db createdb -U tontine tontine_test   # only for backend tests
```

If the container already exists but is stopped: `docker start tontine-db`.

Front deps and driver deps:

```bash
(cd frontend && npm install)
mkdir -p .claude/skills/run-tontine-claire/logs
(cd .claude/skills/run-tontine-claire && npm install && npx playwright install --only-shell chromium)
```

## Run (agent path)

Launch both servers with `run_in_background: true` (each its own Bash call), logs to `.claude/skills/run-tontine-claire/logs/`:

```bash
cd backend; export JAVA_HOME="/c/Program Files/Java/jdk-27"; export PATH="$JAVA_HOME/bin:$PATH"; DB_URL=jdbc:postgresql://localhost:5433/tontine SUPER_ADMIN_TELEPHONE=70000001 mvn -q spring-boot:run > ../.claude/skills/run-tontine-claire/logs/backend.log 2>&1
```

```bash
cd frontend; npm start > ../.claude/skills/run-tontine-claire/logs/frontend.log 2>&1
```

Wait until ready (API ~30 s, Angular build ~30 s):

```bash
for i in $(seq 60); do curl -s localhost:8080/actuator/health && break; sleep 3; done
for i in $(seq 60); do curl -s -o /dev/null -w "%{http_code}\n" localhost:4200 | grep -q 200 && break; sleep 3; done
```

Drive it:

```bash
cd .claude/skills/run-tontine-claire && node driver.mjs
```

The driver first checks that « Nouvelle tontine » without an account leads to the account page, then creates a treasurer
account (random phone `7xxxxxxx`, PIN `2468`, SMS code read from the API log), creates a tontine at 5 000 F,
adds 2 members, opens the group page, checks via `GET /api/groupes/{id}/evenements` that the 3 events
reached the server, then records a cash cotisation and visits every treasurer page. Prints `OK` / exit 0, or `FAIL <reason>` / exit 1 plus `zz-echec.png`.

Screenshots (390×844, phone-sized), one per page: `01-accueil` … `12-accueil-avec-tontine` (cotisation, reçu, tours, historique, retards, caisse, règlement, relevé) in `.claude/skills/run-tontine-claire/shots/` (2nd arg overrides; 1st arg = base URL, a trailing « / » is ignored). **Look at them.**
Cooperative module (routes `/#/c/<id>/...` and `/#/rapport/<id>`), same servers:

```bash
cd .claude/skills/run-tontine-claire && node coop.mjs
```

Creates a cooperative (Sésame, Karité), 2 producers, prices, a weighing, a payment, then screenshots
`c01-nouvelle-coop` … `c10-accueil` (incl. the partner report) and checks the 7 events reached the API.

Admin area and member read-only links (`/#/admin/...`, `/#/voir/<id>/<jeton>`):

```bash
cd .claude/skills/run-tontine-claire && node admin.mjs
```

Logs in as super admin `70000001` (needs `SUPER_ADMIN_TELEPHONE=70000001` on the API; the account is created on
the first run, then reused with PIN `2468`), seeds a tontine and a cooperative, screenshots every admin page on a
1280-px screen (`a01` … `a09`) plus the dashboard on a phone (`a10`), then opens both consultation links in a
browser with no account (`v01`, `v02`) and a fake link (`v03`, must say « Lien invalide »).
Expected console errors: one `409` (account already exists, the script then logs in) and two `404` (fake links).
It prints `login with SMS code` on the first run in a while, `login on a known device` afterwards.

Daily tontine features (member search/edit/removal, draw, swap, WhatsApp calendar, .ics, several tours paid at once, due-date banner):

```bash
cd .claude/skills/run-tontine-claire && node quotidien.mjs
```

Screenshots `q01-recherche` … `q07-historique`; checks the new event types reached the API.

Statistics and documents (stats + chart, CSV export, certificate, yearly statement, cycle report, new cycle, home summary):

```bash
cd .claude/skills/run-tontine-claire && node documents.mjs
```

Screenshots `d01-attestation` … `d06-accueil-resume`; it reads the downloaded CSV to check its rows.

Cooperative advanced features (search, advance, payment slip, stock + sale with margin, price curve, villages, campaign goals):

```bash
cd .claude/skills/run-tontine-claire && node coop-plus.mjs
```

Screenshots `k01-recherche` … `k07-tableau-objectifs`.

App, account and comfort (help, dark mode + large text, name, verified phones, a second browser context as a second phone, « Déconnecter tous les autres téléphones » → the other token gets 401, quick amounts, offline entry + ⏳ badge, app lock):

```bash
cd .claude/skills/run-tontine-claire && node confort.mjs
```

Screenshots `r01-aide` … `r07-verrou`. Every route is preloaded (`withPreloading(PreloadAllModules)`), so the driver waits for `networkidle` before `setOffline(true)`; the dev server has no service worker, and a lazy page not yet downloaded fails with « Failed to fetch dynamically imported module ». Back online the app syncs by itself, so the ⏳ badge can vanish before a click.

**Domain tests without Vite.** `ng test` cannot start on this PC (Application Control blocks Vite's rolldown binding).
The pure rules in `frontend/src/app/domaine/*.spec.ts` run with esbuild and a tiny vitest stand-in:

```bash
cd .claude/skills/run-tontine-claire && node domaine-tests.mjs
```

Prints each test and `N/N tests passent`; exit 1 on a failure. Supported matchers: toBe, toEqual, toContain, toMatch,
toMatchObject, toBeNull, toBeLessThan, toBeGreaterThan, toBeTruthy (+ `.not`). Add one there if a new spec needs it.

To cover another page, copy a block in `driver.mjs` — every page is reachable from the group page buttons
(Cotisation, Membres, Tours, Historique, Retards, Caisse et prêts, Règlement).

**Stop.** Stopping the background Bash task (TaskStop) does **not** kill `java`/`node` on Windows: the ports stay held.
Kill by port (PowerShell tool; it reports exit 1 but works, the final count is 0):

```powershell
Get-NetTCPConnection -LocalPort 8080,4200 -State Listen | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force }; Start-Sleep 2; Get-NetTCPConnection -LocalPort 8080,4200 -State Listen -ErrorAction SilentlyContinue | Measure-Object | Select-Object -ExpandProperty Count
```

## Run (human path)

Same two servers, then open http://localhost:4200. Super admin phone is `70000001` (env `SUPER_ADMIN_TELEPHONE`).
`docker compose up --build` (README) does **not** work while the local PostgreSQL holds port 5432.

## Test

```bash
cd frontend && npx ng test --watch=false        # 2 files, 16 tests pass
```

```bash
cd backend; export JAVA_HOME="/c/Program Files/Java/jdk-27"; export PATH="$JAVA_HOME/bin:$PATH"; DB_URL=jdbc:postgresql://localhost:5433/tontine_test mvn -q test
grep -h "Tests run" target/surefire-reports/*.txt  # AdminTest 6 + ApiTest 6, ~1 min
```

`mvn -q test` prints nothing on success; read the surefire reports.

## Gotchas

- **Hash routing** (`withHashLocation`): deep links are `http://localhost:4200/#/g/<id>`. `page.goto(base + '/g/<id>')`
  or `/compte` silently lands on the home page — use `/#/...` or click the links.
- **Local-first app**: tontines live in `localStorage` (`tc:*` keys) and are pushed to the API by a background outbox.
  The session (JWT in `.jeton`) is in `localStorage['tc:session']`. Poll the API, don't assume an immediate write.
- **SMS codes (OTP) are read from the API log.** The API runs with `SMS_MODE=test` (default): nothing is sent, each code is
  logged as `[SMS test] à +226XXXXXXXX : Tontine Claire : votre code est 123456 …`. `compte.mjs` (shared by the 3 drivers)
  greps `logs/backend.log` for it, so **the API's output must be redirected there** (as in Launch), or set `BACKEND_LOG`.
  Signup always needs a code; login needs one only from an unknown phone (no `tc:appareil` token in localStorage).
- **SMS limits bite when re-running**: 1 code per minute and 5 per hour per number. `admin.mjs` keeps the super admin's
  device token in `logs/appareil-70000001.json` so reruns skip the SMS; delete that file to test the SMS login again.
  If you hit « Trop de codes demandés », wait or `docker exec tontine-db psql -U tontine -c "delete from codes_otp"`.
- **One account per phone**: the API refuses a number already registered, hence the random phone in the driver.
  Each driver run leaves a user + tontine in the `tontine` DB; `docker rm -f tontine-db` resets everything.
- **`confirm()`/`alert()`** are used (logout, import errors): the driver auto-accepts dialogs.
- **Playwright version vs browsers**: the driver installs the latest `playwright`, which needs its own
  headless shell (`chromium_headless_shell-1259` for 1.66). The older browsers in `ms-playwright` don't match.

## Troubleshooting

- `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`: Docker Desktop not running. Start it (Prerequisites).
- `psql: ... authentification par mot de passe échouée pour l'utilisateur « tontine »` on 5432: that's the user's own PostgreSQL, not the app's. Use the container on 5433.
- `browserType.launch: Executable doesn't exist at ...chromium_headless_shell-XXXX...`: run `npx playwright install --only-shell chromium` in the skill dir.
- `npm install` warns `install-scripts ... esbuild / lmdb / msgpackr-extract`: harmless, the dev server and tests run anyway.
- `ng test` prints a Node stack trace (`loadESMFromCJS ...`) after the summary: harmless, the summary says 16 passed.
