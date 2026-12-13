# TraceFlow

A small MERN app for tracing materials in a factory, from raw material to semi-finished to finished product. Every lot gets a QR code, and scanning it shows what went into it and what was made from it.

Built as a practical challenge for the Frigga Cloud Software Developer Intern evaluation.

## The problem

Small manufacturers often track materials on paper or spreadsheets. When a defect shows up, finding which raw lots went into which products is slow and error-prone. TraceFlow records every link between lots as production happens, so the answer is one scan away.

## Features

**Admin**
- Create users (admin or operator)
- Define items: raw, semi-finished, finished
- Define recipes (BOM): which inputs, and how much, make one unit of an item
- Block a lot (for example after a quality issue) and see which lots were made from it
- Dashboard and a stock reconciliation check

**Operator**
- Receive raw material, which creates a lot with a QR code
- Produce semi-finished and finished items: choose the item and quantity, and the app picks the lots (oldest first), shows a preview, then deducts stock and creates the new lot
- Scan a QR code (or type the lot code) to see its details and history
- Trace a lot backward (what went into it) or forward (what was made from it)

**Under the hood**
- JWT login with role checks on the server
- Production commit runs in one MongoDB transaction, so stock is never half-deducted
- A `requestId` stops a double click from producing twice
- Zod validation on every request and one central error handler
- Append-only movement history

## Tech stack

| Part | Tools |
| --- | --- |
| Database | MongoDB, Mongoose |
| Backend | Node.js, Express, Zod, JWT, bcryptjs, qrcode |
| Frontend | React, Vite, React Router, Tailwind CSS, axios, html5-qrcode |
| Testing | Jest, Supertest, mongodb-memory-server |
| Quality | ESLint, Prettier |

## Architecture

```mermaid
flowchart LR
  A[Admin] -->|creates| I[Items and recipes]
  O[Operator] -->|receives| R[Raw lot + QR]
  R --> P[Preview: oldest lots first]
  I --> P
  P -->|confirm: one transaction| S[Semi-finished lot + QR]
  S --> F[Finished lot + QR]
  F -->|scan| T[Trace: backward and forward]
```

Request flow on the server:

```
route -> authenticate -> requireRole -> validate (Zod) -> controller -> service -> model
                                                  any error -> central error handler
```

Controllers stay thin, and the business rules live in the services (`productionService`, `traceService`, and so on). All three lot stages live in one `lots` collection, and each lot stores its `parents`, so both trace directions use the same simple queries.

```
traceflow/
├── server/   src/ (models, routes, controllers, services, validators, middleware, utils, seed)  tests/
└── client/   src/ (api, context, hooks, components, pages)
```

## Setup

You need Node.js 20 or later.

```bash
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>
cd server && npm install
cd ../client && npm install
```

## Run

### Quick start (no database needed)

This starts the API on a temporary in-memory MongoDB with demo data. The data is lost when you stop it.

```bash
# terminal 1
cd server
npm run dev:memory     # API on http://localhost:5000/api

# terminal 2
cd client
npm run dev            # app on http://localhost:5173
```

### With MongoDB Atlas

Transactions need a replica set, and Atlas provides one.

1. Copy `server/.env.example` to `server/.env` and fill in the values below.
2. Copy `client/.env.example` to `client/.env`.
3. Load the demo data and start the API:

```bash
cd server
npm run seed
npm run dev
```

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default 5000) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Signing secret, at least 32 characters |
| `JWT_EXPIRES_IN` | Token lifetime, for example `8h` |
| `CLIENT_ORIGIN` | Allowed frontend origin, `http://localhost:5173` |
| `VITE_API_URL` | (client) API base URL, `/api` in development |

### Demo logins

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@traceflow.local` | `Admin@12345` |
| Operator | `operator@traceflow.local` | `Operator@12345` |

The seed creates a small demo: raw items (steel sheet, paint, screws), semi-finished items, a finished item, their recipes, some raw lots and a few production runs. Open a finished lot and choose **Backward** to see the trace.

## Screenshots and demo

[FILL IN: add 4 to 6 screenshots to `docs/screenshots/` and link them here, for example the Produce preview, Lot Detail with trace, Dashboard and Reconciliation.]

![Produce preview](docs/screenshots/produce-preview.png)
![Lot trace](docs/screenshots/lot-trace.png)

Demo video: [FILL IN: link]

## API overview

Base path `/api`. Responses look like `{ success: true, data }` or `{ success: false, message, errors? }`.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/login`, `GET /auth/me` |
| Users (admin) | `POST /users`, `GET /users`, `PATCH /users/:id` |
| Items | `POST /items`, `GET /items`, `PATCH /items/:id` |
| Recipes | `POST /recipes`, `GET /recipes`, `GET /recipes/:outputItemId`, `PUT /recipes/:id` |
| Lots | `POST /lots/receive`, `GET /lots`, `GET /lots/code/:lotCode`, `GET /lots/:id/qr`, `PATCH /lots/:id/block`, `PATCH /lots/:id/unblock` |
| Production | `POST /production/preview`, `POST /production` |
| Trace | `GET /trace/:lotCode/backward`, `GET /trace/:lotCode/forward` |
| Reports | `GET /dashboard/summary`, `GET /reconciliation` (admin) |

## Testing

```bash
cd server
npm test        
npm run lint
```


## AI development experience

I used **CodeZero** inside VS Code as an assistant for understanding, testing, debugging and refactoring. It proposes a plan first and changes nothing until I approve, so my workflow was: ask for a plan, read it, change or reject parts, approve, review the diff, run the tests and the app myself, then commit.

An earlier prototype of this project was generated with a different AI tool. I reviewed it, cleaned it up and extended it using CodeZero, and I can explain how the main parts work.



### Tasks where I used CodeZero

[FILL IN: 3 to 5 real tasks. Only list what you actually did. Example layout:]

| # | Task | How CodeZero helped | What I verified myself | Outcome |
| - | ---- | ------------------- | ---------------------- | ------- |
| 1 | Understanding the production service | Analyzed `productionService.js` and explained FIFO stock allocation, MongoDB transactions, concurrency handling and requestId retry logic. | Checked stock deduction logic, transaction handling and existing concurrency tests. | Identified a requestId validation issue and confirmed that stock deduction and transaction handling were working correctly. |
| 2 | Improving requestId validation | Proposed a fix to compare the original item, quantity and user when the same requestId is reused. | Reviewed both replay paths and checked the six-decimal quantity comparison requirement. | Prepared a solution to prevent conflicting requestId reuse while preserving identical retries. |
| 3 | Reviewing production and traceability tests | Analyzed existing Jest and Supertest tests to identify missing test scenarios and edge cases. | Checked existing test coverage to avoid duplicate test cases and verified which scenarios were already covered. | Identified six additional test scenarios to improve production and traceability test coverage. |
| 4 | Backend security and code quality review | Reviewed logging, error handling, NoSQL injection protection, authentication, authorization and input validation. | Checked Zod validation, JWT verification, bcrypt hashing, role-based middleware and regex handling. | Identified two medium-level security risks and additional operational improvements. |

## Known limitations

- One organisation only, with no multi-tenancy
- No password reset, email or refresh tokens
- The login token is kept in `localStorage`, which is simple but readable by scripts on the page
- No rate limiting on login
- Camera scanning needs HTTPS or localhost; typing the lot code always works
- Transactions need a MongoDB replica set (Atlas provides one)
- No exports or reports

## Future improvements

- Low-stock warnings
- A public page showing the origin of a finished product
- Recipe versioning and purchase orders
- Refresh tokens in httpOnly cookies and login rate limiting