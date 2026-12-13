# TraceFlow

A MERN traceability system for small manufacturers. Every raw lot, semi-finished batch and finished product gets a QR code and a record of how it was made. One scan shows its full history: **backward** (what went into it) and **forward** (what was made from it).

## The problem

Small manufacturers often track materials on paper or spreadsheets. When a defect appears, finding which raw lots went into which products is slow and unreliable. TraceFlow records every link between lots as production happens, so the answer is one scan away.

## Features

- **Two roles with JWT login.**
  - **Admin:** manages users, items and recipes, can block lots and sees everything.
  - **Operator:** receives material, produces and scans.
- **Master data.**
  - Items of three types: raw, semi-finished and finished.
  - Recipes (BOMs) stating how much of each input makes one unit of output. Inputs must be exactly one stage earlier.
- **Receive raw material.** Creates a lot with a server-generated code such as `RAW-20261213-0001` and a printable QR label.
- **BOM-driven production with preview.**
  1. The operator picks the item and quantity.
  2. The server calculates what is needed, picks lots oldest first (FIFO, split across lots if needed) and shows the plan, or names the item and the missing amount.
  3. On confirm, it deducts stock and creates the linked output lot in **one MongoDB transaction**.
- **Double-submit protection.** Each production attempt carries a `requestId`. A double click or retry returns the lot already made instead of producing twice.
- **Traceability.**
  - Backward and forward trace trees.
  - Lot lookup by camera scan or typed code.
  - Movement history (an append-only audit log).
- **Blocking.** Admins can block a lot, for example after a quality issue. The app first shows which downstream lots were already made from it.
- **Dashboard.** Stock per item, lots by status and the latest movements.
- **Reconciliation check.** Proves that stock on the lots equals received + produced − consumed from the movement log. Shows PASS or FAIL per item.
- **Validation and errors.**
  - Zod validation on every body, parameter and query, with field-level 400 errors.
  - A central error handler that never leaks internals.

## Tech stack

| Layer    | Tools                                                                                   |
| -------- | --------------------------------------------------------------------------------------- |
| Database | MongoDB (Atlas or any replica set), Mongoose 9                                          |
| API      | Node.js 20+, Express 5, Zod 4, jsonwebtoken, bcryptjs, qrcode, helmet, cors, morgan     |
| Client   | React 19, Vite 8, React Router 7, Tailwind CSS 4, axios, html5-qrcode                   |
| Testing  | Jest 30, Supertest, mongodb-memory-server (in-memory replica set)                       |
| Quality  | ESLint 9 (flat config), Prettier                                                        |

## Architecture overview

```mermaid
flowchart LR
  A[Admin] -->|creates| I[Items]
  A -->|defines| R[Recipes / BOM]
  O[Operator] -->|receives| RL[Raw lot + QR]
  O -->|produce: item + qty| P[Preview: FIFO plan]
  R --> P
  RL --> P
  P -->|confirm, one transaction| SL[Semi-finished lot + QR]
  SL --> P2[Produce finished]
  P2 --> FL[Finished lot + QR]
  FL -->|scan| T[Trace: backward and forward]
```

The server is layered so that each file has one job:

```
request → route → auth / role middleware → Zod validate → controller → service → Mongoose model
                                                                 ↘ errors → central errorHandler
```

- **Routes** declare the URL, who may call it and which schema validates it.
- **Controllers** are thin. They call a service and send `{ success, data }`.
- **Services** hold the business rules: `lotService`, `productionService`, `traceService`, `dashboardService` and `reconciliationService`.
- **Models** hold the schema, indexes and model-level safety, such as append-only movements and hiding the password hash.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the key flows work.

```
traceflow/
├── server/
│   ├── src/
│   │   ├── app.js, server.js
│   │   ├── config/        env (validated), db, constants
│   │   ├── models/        User, Item, Recipe, Lot, Movement, Counter
│   │   ├── routes/  controllers/  services/  validators/
│   │   ├── middleware/    auth, role, validate, errorHandler
│   │   ├── utils/         AppError, generateLotCode, transaction, quantity, token, response
│   │   ├── seed/seed.js   full demo data
│   │   └── scripts/devMemory.js   run without Atlas
│   └── tests/             Jest + Supertest
└── client/src/
    ├── api/  context/  hooks/  routes/ProtectedRoute.jsx
    ├── components/        Navbar, DataTable, QRDisplay, QRScanner, TraceTree, StatusBadge, Toast, …
    └── pages/             Login, Dashboard, Items, Recipes, Users, ReceiveLot, Produce, Lots, LotDetail, Scan, Reconciliation
```

## Setup

Requires **Node.js 20 or later**.

### Quick start (no database needed)

This runs the API on a throwaway in-memory MongoDB replica set, already seeded with demo data. The data is lost when it stops.

```bash
cd server && npm install && npm run dev:memory      # API on http://localhost:5000/api
cd client && npm install && npm run dev             # App on http://localhost:5173
```

The first run downloads a MongoDB binary of about 85 MB for `mongodb-memory-server`.

### With MongoDB Atlas

1. Create a free Atlas cluster. Atlas clusters are replica sets, which transactions need.
2. Copy `server/.env.example` to `server/.env` and set the variables below.
3. Run:

```bash
cd server
npm install
npm run seed          # demo data; refuses if users exist. Use: npm run seed -- --reset
npm run dev           # http://localhost:5000/api

cd ../client
cp .env.example .env  # VITE_API_URL=/api works in development (Vite proxies to :5000)
npm install
npm run dev           # http://localhost:5173
```

| Variable         | Purpose                                                          |
| ---------------- | ---------------------------------------------------------------- |
| `PORT`           | API port (default 5000)                                          |
| `MONGODB_URI`    | MongoDB connection string. Must be a replica set (Atlas is one). |
| `JWT_SECRET`     | Signing secret, at least 32 characters                           |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `8h`                                        |
| `CLIENT_ORIGIN`  | Allowed CORS origin for the client                               |
| `VITE_API_URL`   | (client) API base URL; `/api` in development                     |

The server validates its environment on start and exits with a clear message if something is missing.

### Demo logins (created by the seed)

| Role     | Email                      | Password         |
| -------- | -------------------------- | ---------------- |
| Admin    | `admin@traceflow.local`    | `Admin@12345`    |
| Operator | `operator@traceflow.local` | `Operator@12345` |

The seed creates:

- 3 raw items: Steel Sheet, Grey Paint and M6 Screw.
- 2 semi-finished items: Cut Panel and Hardware Kit.
- 1 finished item: Steel Cabinet.
- Their recipes, 4 raw lots, and 3 production runs.

So the trace already has data. Open a `FIN-…` lot and choose **Backward**.

All demo names and suppliers are invented.

## API

Base path `/api`. Success: `{ success: true, data }`. Error: `{ success: false, message, errors? }`, where `errors` is `[{ field, message }]`.

| Method | Path                         | Who            | Purpose                                                       |
| ------ | ---------------------------- | -------------- | ------------------------------------------------------------- |
| GET    | `/health`                    | public         | Health check                                                  |
| POST   | `/auth/login`                | public         | Email + password → `{ token, user }`                          |
| GET    | `/auth/me`                   | logged in      | Current user                                                  |
| POST   | `/users`                     | admin          | Create a user                                                 |
| GET    | `/users`                     | admin          | List users                                                    |
| PATCH  | `/users/:id`                 | admin          | Change name, role or active state (not your own)              |
| POST   | `/items`                     | admin          | Create an item                                                |
| GET    | `/items?type=&active=`       | logged in      | List items                                                    |
| PATCH  | `/items/:id`                 | admin          | Change name, unit or active state (code and type are fixed)   |
| POST   | `/recipes`                   | admin          | Create a recipe (stage rule enforced)                         |
| GET    | `/recipes`                   | logged in      | List recipes                                                  |
| GET    | `/recipes/:outputItemId`     | logged in      | Recipe for one item                                           |
| PUT    | `/recipes/:id`               | admin          | Replace a recipe's inputs                                     |
| POST   | `/lots/receive`              | admin/operator | Receive a raw lot                                             |
| GET    | `/lots?type=&status=&item=&search=&page=&limit=` | logged in | Filtered, searchable, paginated list             |
| GET    | `/lots/code/:lotCode`        | logged in      | Lot details and movement history (used after a scan)          |
| GET    | `/lots/:id/qr`               | logged in      | QR image as a PNG data URL (encodes only the lot code)        |
| PATCH  | `/lots/:id/block`            | admin          | Block a lot; returns the affected downstream lots             |
| PATCH  | `/lots/:id/unblock`          | admin          | Unblock a lot                                                 |
| POST   | `/production/preview`        | admin/operator | `{ outputItemId, quantity }` → FIFO plan or shortages; no writes |
| POST   | `/production`                | admin/operator | `{ outputItemId, quantity, requestId }` → commits (201), or replays (200) |
| GET    | `/trace/:lotCode/backward`   | logged in      | Tree of everything that went into the lot                     |
| GET    | `/trace/:lotCode/forward`    | logged in      | Tree of everything made from the lot, plus a flat `affected` list |
| GET    | `/dashboard/summary`         | logged in      | Stock by item, lots by status, recent movements               |
| GET    | `/reconciliation`            | admin          | Stock consistency check, PASS or FAIL per item                |

Production follows the BOM-driven flow from section 15 of the brief, so the old `POST /lots/produce` with manual inputs is intentionally not implemented.

## Screenshots

Screenshots go in [`docs/screenshots/`](docs/screenshots/). See the list of pages to capture there.

## Testing

### Automated

```bash
cd server && npm test
```

There are 65 tests in 5 files. They run against an in-memory MongoDB **replica set**, so transactions are real.

| Area          | What is covered                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth          | Correct login, wrong password, unknown email (same message), deactivated user, missing, tampered and expired token, token of a later-deactivated user, malformed JSON |
| Roles         | Operator cannot create items or users, or run reconciliation                                                                                          |
| Master data   | Duplicate codes and emails (409), immutable item type, recipe stage rule, zero quantities, duplicate inputs, one recipe per item                    |
| Receive       | Valid lot and movement, negative quantity, unknown item, semi item rejected, **5 simultaneous receipts get 5 unique sequential codes**              |
| Production    | Preview writes nothing; FIFO split across lots; stock deducted, lot consumed at 0, parents linked; insufficient stock (409, nothing changed); blocked lots skipped; exact qtyPerUnit × quantity used; finished from semi |
| Concurrency   | **Two simultaneous requests cannot overdraw the same stock**; the **same `requestId` sent twice at once produces one lot**                        |
| Trace         | Backward and forward trees match known data, including a lot reached by two paths; block returns the affected lots                               |
| Consistency   | Reconciliation passes after every flow; movements refuse updates and deletes                                                                          |

Linting: `npm run lint` in both `server/` and `client/`.

### Manual checklist

- [ ] Admin: create an operator, items and recipes. Check that a wrong-stage recipe is refused.
- [ ] Operator: receive raw lots and print a label.
- [ ] Operator: preview production with too little stock. Check that the item and missing amount are named.
- [ ] Operator: produce a semi-finished item, then a finished item. Check that a new QR code is shown each time.
- [ ] Scan the printed or on-screen QR with a phone (needs HTTPS or localhost), or type the code.
- [ ] Lot Detail: backward trace from a finished lot, forward trace from a raw lot.
- [ ] Admin: block a raw lot. Check the downstream warning, and that production skips the blocked lot.
- [ ] Reconciliation shows PASS.
- [ ] Log in with an expired or invalid token, open a bad lot code and a bad id, and try an empty database.

### Testing and debugging log

Bugs found while building and how they were fixed:

1. **The test suite hung inside Jest.** Every database call timed out, while the same code worked in plain Node. The cause: MongoDB driver 7 loads Node's `os` module with a dynamic `import()`, which Jest's VM sandbox rejects. The driver then sent an empty handshake, and the server refused it with "Missing required sub-document 'driver'". **Fix:** the test helper passes `runtimeAdapters: { os }` to the connection ([tests/helpers.js](server/tests/helpers.js)).
2. **Unknown API routes returned 401 instead of 404.** The reports router is mounted at `/api` and used `router.use(authenticate)`, which ran for every path that reached it. The 404 test caught it. **Fix:** authentication is attached per route in [reportRoutes.js](server/src/routes/reportRoutes.js).
3. **The client build failed with "Cannot apply unknown utility class `btn`".** Tailwind v4 cannot `@apply` a class defined in `@layer components`. **Fix:** shared classes are declared with `@utility` in [index.css](client/src/index.css).
4. **Unclear validation message.** A missing field showed Zod 4's default "Invalid input: expected string, received undefined". **Fix:** a global Zod error map now says "This field is required".
5. **The main bundle was 740 kB**, mostly the camera library. **Fix:** the Scan page is lazy-loaded, which halves the main bundle.

## Design decisions

- **One `lots` collection for all three stages.**
  - Raw, semi-finished and finished lots share the same shape: an item, quantities, a status and `parents`.
  - With a single collection, tracing is the same query at every level: backward follows `parents.lot`, and forward finds lots whose `parents.lot` is in the current set.
  - Separate collections would need a different query per stage and could not hold a generic tree.
- **Transactions for production.**
  - One production deducts several lots, creates one lot and writes several movements.
  - Without a transaction, a failure halfway would leave stock deducted with no output lot.
  - Inside the transaction, each deduction is also conditional (`remainingQty ≥ qty` and `status: active`). Two concurrent requests therefore cannot both take the same stock: one conflicts, retries on fresh data and gets a clean 409.
- **The server recomputes the plan.**
  - The preview is for people only. On commit the server rebuilds the FIFO plan inside the transaction and never trusts a plan sent by the client.
- **Idempotent production with `requestId`.**
  - A unique partial index on `lots.requestId`, plus a check inside the transaction, means a retry returns the existing lot.
- **Lot codes from an atomic per-day counter.**
  - `findOneAndUpdate({ _id: 'RAW-20261213' }, { $inc: { seq: 1 } }, { upsert: true })` inside the same transaction. Codes never repeat, and an aborted production gives its number back.
- **An append-only movement log and reconciliation.**
  - Stock lives on the lots for fast reads. The movement log is the independent record.
  - The reconciliation check compares the two, so a bug that changes one without the other is visible.
- **Express 5.** It forwards errors from async handlers to the error middleware, so the `asyncHandler` wrapper from the original plan is not needed.

## Known limitations

- One organisation only (no multi-tenancy).
- No email, password reset or refresh tokens. The JWT expires after `JWT_EXPIRES_IN` and the user logs in again.
- The token is kept in `localStorage`. This is simple, but readable by any script on the page. An httpOnly cookie would be safer.
- Camera scanning needs HTTPS or localhost and a browser that supports `getUserMedia`. Typing the code always works.
- No offline mode.
- Transactions need a MongoDB replica set. Atlas provides one; a plain single local `mongod` does not.
- Quantities are plain numbers rounded to 6 decimal places, so very small decimals may show rounding.
- Lot-code dates use the server's local time zone.
- No file export or reports.
- No login rate limiting.

## Future improvements

- Purchase orders, BOM approval flows and recipe versioning (recipes are currently edited in place).
- Low-stock warnings per item.
- A public origin page for finished products that works without logging in.
- Reports and CSV export, barcode-printer label templates, and a mobile app.
- Refresh tokens in httpOnly cookies, rate limiting on login, and an audit of user changes.
- Redis or queues if production volume grows.

## Tools and AI assistance

Built with Claude Code (Anthropic) in VS Code, working from the project brief. The assistant's output was checked by automated tests (65), ESLint, a production build and an end-to-end API run against a seeded database. [AI_USAGE.md](AI_USAGE.md) records the prompts, what the assistant produced, what was changed or rejected, and the bugs that were caught.
