# TraceFlow architecture

This file explains how the important parts work and why they are built that way.

## 1. How a request flows

```
HTTP request
  → app.js: helmet, cors, express.json
  → routes/index.js → e.g. routes/lotRoutes.js
      authenticate      (middleware/auth.js)      who is calling?
      requireRole(...)  (middleware/role.js)      are they allowed?
      validate({...})   (middleware/validate.js)  is the input well-formed?
  → controller        (controllers/*.js)          read req.valid, call a service
  → service           (services/*.js)             business rules, database
  → sendSuccess(res, data)                        { success: true, data }

Any thrown error → middleware/errorHandler.js → { success: false, message, errors? }
```

Express 5 passes errors thrown in `async` handlers straight to the error handler, so there are no `try/catch` blocks in controllers.

## 2. How the JWT middleware works

1. **Login.** `POST /auth/login` looks up the user by email and compares the password with `bcrypt.compare`.
   - If the email is unknown, it still compares against a dummy hash, so an attacker cannot tell "no such email" from "wrong password" by timing.
   - On success it signs a token holding only `{ sub: userId, role }` with `JWT_SECRET`.
2. **Every later request.** The request sends `Authorization: Bearer <token>`. `authenticate` then:
   - splits the header and checks that the scheme is `Bearer`;
   - calls `jwt.verify`. A bad signature becomes `JsonWebTokenError` (401 "Invalid token"), and an expired one becomes `TokenExpiredError` (401 "Session expired");
   - **loads the user from the database** and rejects them if they no longer exist or are deactivated. This means deactivating a user or changing their role takes effect at once, not when their token expires.
3. **Role check.** `requireRole('admin')` checks `req.user.role`. Role checks live on the server. The client only hides menu entries.

The password hash has `select: false` on the schema and is also removed in `toJSON`, so it is never sent.

## 3. Lot codes

Format: `PREFIX-YYYYMMDD-NNNN`, for example `RAW-20261213-0001`, `SEMI-…` or `FIN-…`.

The `counters` collection has one document per prefix and day:

```js
Counter.findOneAndUpdate(
  { _id: 'RAW-20261213' },
  { $inc: { seq: 1 } },
  { upsert: true, returnDocument: 'after', session },
);
```

- `$inc` is atomic, so two operators saving at the same instant get 1 and 2, never 1 and 1. A test fires 5 simultaneous receipts and checks the codes are 1–5.
- `upsert` creates the day's counter on first use.
- The increment runs inside the caller's transaction. If production fails, the number is rolled back, so there are no gaps.

## 4. The production transaction (the core of the app)

`services/productionService.js`

**Preview** (`POST /production/preview`) calls `buildPlan` and writes nothing:

1. Load the output item. It must exist, be active, and be semi-finished or finished.
2. Load its recipe.
3. For each recipe input:
   - work out `required = qtyPerUnit × quantity`, rounded to 6 decimals;
   - fetch active lots of that item with stock, **oldest first**;
   - run `allocateFifo`, which takes from each lot in turn until the requirement is met. One requirement can be split across lots.
4. If anything is missing, return a `shortages` list (item, required, available, missing) and set `canProduce: false`.

**Commit** (`POST /production`) does everything below inside `runInTransaction` (`session.withTransaction`):

1. If a lot with this `requestId` already exists, return it (`replayed: true`). This handles a double click or retry.
2. Call `buildPlan` again **inside the transaction**. The client's preview is never trusted, because stock may have changed since.
3. If there is a shortage, throw a 409 with the shortage list. Nothing has been written.
4. For each allocation, call `deductFromLot`:
   ```js
   Lot.findOneAndUpdate(
     { _id, status: 'active', remainingQty: { $gte: qty } },  // only if still enough
     { $inc: { remainingQty: -qty } }, { session })
   ```
   If nothing matched, stock changed in the meantime, so it throws a 409. If the lot reaches 0, its status becomes `consumed`.
5. Generate the output lot code and create the lot, with `parents = [{ lot, qtyUsed }]` and the `requestId`.
6. Insert movements: one `consumed` per input lot (with `relatedLot` = the new lot) and one `produced`.
7. Commit. Any error aborts the whole transaction, so stock is never half-deducted.

**Why a transaction is needed.** Steps 4–6 touch several documents. Without a transaction, a crash after step 4 would leave stock deducted with no output lot and no movements.

**What happens under concurrency.** Two requests both want the last 24 kg of a 40 kg stock:

- Both transactions start and read the same snapshot.
- The first one updates the lot. The second one's update on the same document gets a **write conflict**.
- MongoDB aborts the second transaction, and `withTransaction` retries it from the start.
- On retry it reads the new stock (16 kg), builds a plan with a shortage and returns 409.

The test "two simultaneous requests cannot overdraw the same stock" checks exactly this.

**Idempotency under concurrency.** The same `requestId` sent twice at once is handled in two ways:

- The loser either conflicts and, on retry, finds the winner's lot in step 1;
- or it hits the unique `requestId` index (error 11000), and the service catches that and returns the existing lot.

## 5. Trace queries

Every lot stores `parents: [{ lot, qtyUsed }]`. That one field is enough for both directions.

**Backward** (`traceService.backward`) answers "what went into this?":

- Start from the lot.
- Collect its parent ids and fetch them all with **one `$in` query per level**, not one query per lot.
- Repeat until a level has no parents (raw lots).
- Build a tree in memory: each node's children are its parents, with `qtyUsed` on the link.

**Forward** (`traceService.forward`) answers "what was made from this?":

- Start from the lot.
- Find lots where `parents.lot` is `$in` the current level. This query uses the `parents.lot` index.
- Record which parent each child came from, and repeat with the children.
- Build the tree, plus a flat de-duplicated `affected` list. A finished lot can be reached through two different semi-finished lots, and it should appear only once. Blocking uses this list to warn the admin.

With three stages, each trace needs at most three or four queries.

## 6. Why each index exists

| Collection | Index | Used by |
| --- | --- | --- |
| lots | `lotCode` unique | Lookup by scanned code; guarantees codes never repeat |
| lots | `{ item, status, createdAt }` | FIFO allocation ("active lots of item X, oldest first") and stock totals |
| lots | `parents.lot` | Forward trace ("lots made from X") |
| lots | `requestId` unique, partial (only when set) | Stops a double submit producing twice. Partial, because raw lots have no `requestId` |
| movements | `{ lot, createdAt }` | Movement history on Lot Detail |
| movements | `{ item, action }` | Reconciliation totals per item |
| movements | `createdAt` | "Latest movements" on the dashboard |
| users | `email` unique | Login lookup; no duplicate accounts |
| items | `code` unique, `{ type, isActive }` | No duplicate codes; item lists filtered by type |
| recipes | `outputItem` unique | One BOM per item; fast lookup when producing |
| counters | `_id` | One counter per prefix and day |

## 7. Data integrity rules and where they are enforced

| Rule | Where |
| --- | --- |
| Recipe inputs are exactly one stage earlier | `recipeService.assertValidRecipe`, checked again in `buildPlan` |
| Item code and type cannot change | `updateItemSchema` does not accept them (`.strict()`) |
| Only active lots with enough stock are used | `buildPlan` query, plus the conditional update in `deductFromLot` |
| Stock changes are all-or-nothing | `runInTransaction` |
| Movements are never edited or deleted | Mongoose `pre` hooks on every update and delete operation throw |
| Stock matches history | `reconciliationService.check`, the admin page and the tests |
| Every input is validated | Zod schemas in `validators/`, applied by `validate()` on every route that takes input |

## 8. Client structure

- `api/client.js` is one axios instance. It attaches the token, unwraps `{ data }`, and broadcasts a 401 so the app logs out.
- `context/AuthContext.jsx` restores the session with `GET /auth/me` on load.
- `routes/ProtectedRoute.jsx` guards pages by login and role.
- `hooks/useAsync.js` runs any API call and tracks `loading`, `error`, `data` and `reload`. Every page uses it through `AsyncContent`, which gives each page its loading, error and empty states.
- The Produce page creates a new `requestId` (`crypto.randomUUID()`) for each preview. Clicking Confirm twice therefore sends the same id.
