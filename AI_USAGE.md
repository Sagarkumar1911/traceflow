# AI usage log

This file records how AI was used to build TraceFlow: which tool, what it was asked, what it produced, and what was changed, rejected or fixed.

## Tool

- **Claude Code** (Anthropic), model Claude Opus 5.5, running as the VS Code extension with access to the project folder and a terminal.
- It wrote the files, installed packages, ran the tests, linter and build, and ran the API end to end against an in-memory database.

## Workflow

1. Gave the assistant the project brief (PDF) and asked it to read it before anything else.
2. The assistant summarised the brief and asked three questions:
   - Build step by step or all at once?
   - Is there a MongoDB Atlas URI?
   - Tailwind or plain CSS?
3. Answer: build it fully, use Tailwind CSS, and keep this AI_USAGE.md. No Atlas URI was available, so the assistant added an in-memory replica-set mode (`npm run dev:memory`) for development and tests.
4. The assistant built the server, then the tests, then the client, then the docs. It checked each part by running it rather than assuming it worked:
   - `npm test`;
   - `npm run lint`;
   - `vite build`;
   - a scripted end-to-end run of all main API flows against the seeded server.

> The brief recommends one step at a time with a review after each. This build was done in one longer session instead. Section 5 is where that review is recorded.

## Prompts used

| # | Prompt (as given) | What the assistant did |
| - | ----------------- | ---------------------- |
| 1 | "ok so read this pdf first and we need to do this task" | Read all 13 pages. Summarised the scope, roles, the BOM-driven production flow (section 15) and the scoring weights. Proposed the phase plan and asked about pace, database and CSS. |
| 2 | "make the ai_usage.md and do the work fully, tailwind CSS" | Built the full app: API, tests, React and Tailwind client, seed data, README, ARCHITECTURE.md and this file. |
| 3 | "HOW IS THE PROGRESS?" (mid-build) | Gave a status update: server done, tests passing, client in progress. |

## What the assistant produced

- **Server** (Express 5, Mongoose 9, Zod 4):
  - Models: User, Item, Recipe, Lot, Movement and Counter.
  - JWT auth and role middleware, plus a Zod validation middleware.
  - A central error handler with an `AppError` class.
  - Services for receiving, FIFO production preview and commit in one transaction (with `requestId` idempotency), backward and forward trace, the dashboard, and reconciliation.
  - A seed script with a full demo, and `dev:memory` to run without Atlas.
- **Tests:** 65 Jest + Supertest tests on an in-memory replica set. They include the concurrency cases: two requests competing for the same stock, and the same `requestId` sent twice at once.
- **Client:** React 19, Vite 8, Tailwind 4 and React Router 7.
  - Pages: Login, Dashboard, Items, Recipes, Users, Receive, Produce (with preview), Lots (filters and pagination), Lot Detail (QR, trace tree, block with a downstream warning, history), Scan (camera plus typed code) and Reconciliation.
  - Every page has loading, error and empty states.
- **Docs:** README.md, ARCHITECTURE.md and this file.

## Bugs and bad suggestions caught

Each of these was found by running something, not by reading code.

1. **The test suite hung inside Jest.**
   - Every database call timed out under Jest, while the same code worked in plain Node.
   - The assistant isolated it step by step: the in-memory server started fine, the app connected fine outside Jest, but `MongoClient.connect()` inside Jest failed with *"Missing required sub-document 'driver' in the client metadata document"*.
   - Its first guess was wrong. It suspected Jest's separate `Map` global was breaking BSON serialisation, then **tested that guess and disproved it**.
   - Reading the driver source found the real cause: MongoDB driver 7 loads `os` with a dynamic `import()`, which Jest's VM sandbox rejects. The driver swallows the error and sends an empty handshake.
   - Fix: pass `runtimeAdapters: { os }` to the connection, in the test helper only.
2. **Wrong status code for unknown routes.**
   - The assistant's own reports router used `router.use(authenticate)` while mounted at `/api`. So *every* unknown URL answered 401 instead of 404.
   - The 404 test caught it. Fix: attach authentication per route.
3. **A wrong expectation in a test the assistant wrote.**
   - The dashboard test expected 1 consumed lot, but the fixture fully uses 2 lots: one raw and one semi-finished.
   - The assistant traced the fixture by hand and corrected the test, not the code.
4. **A messy workaround in a test.**
   - The first version of the concurrency test patched stock with raw database writes, plus a meaningless "no-op" call.
   - It was replaced with a plain extra receipt before running, so the test only uses real flows.
5. **A Tailwind v4 build failure.**
   - The CSS used `@apply btn` inside `@layer components`, which Tailwind v4 no longer allows.
   - Fix: declare the shared classes with `@utility`.
6. **A misleading label.**
   - The Items page first showed inactive items with the lot status badge "consumed". It was replaced with "Active" / "Inactive" text.
7. **An unclear validation message.**
   - The end-to-end run showed Zod 4's default *"Invalid input: expected string, received undefined"* for a missing field.
   - Fix: a global Zod error map that says "This field is required".
8. **Library version details checked, not assumed:**
   - Mongoose 9 marks `new: true` as deprecated, so `returnDocument: 'after'` is used.
   - Express 5 makes `req.query` read-only, so validated input goes to `req.valid`.
   - Express 5 handles async errors itself, so the brief's `asyncHandler` is not needed.
   - dotenv 17+ prints a log line by default, so it uses `quiet: true`.

## What I changed or rejected after reviewing

> *To fill in while reviewing the code: anything you rewrote, rejected or asked the assistant to change, and why. For example: a function you simplified, a naming change, or a feature you cut. This is the part evaluators look at to see that you steered the tool.*

-
-

## What I checked by hand

> *To fill in after running the app yourself (see the manual checklist in the README).*

- [ ] Full flow as admin and as operator
- [ ] Scanning a printed QR with a phone
- [ ] Read and can explain: the JWT middleware, the production transaction, lot-code generation, both trace queries, and every index (see ARCHITECTURE.md)
