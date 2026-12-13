# TraceFlow Architecture

This document explains how the main parts of TraceFlow work and how different components are connected. It also explains why we have used certain approaches while building the application.

## 1. How a request flows

Whenever a user sends a request to the application, it passes through different parts of the backend before a response is returned.

```text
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

Each part has a specific responsibility:

- **Middleware:** Checks who is making the request, what they are allowed to do and whether the input is valid.
- **Routes:** Connect API endpoints to their respective controllers.
- **Controllers:** Handle incoming requests and call the required service.
- **Services:** Handle the main business logic and database operations.
- **Response:** Sends the result back to the client in a consistent format.

We use Express 5, which automatically forwards errors from asynchronous handlers to the error handler. Because of this, we don't need separate `try/catch` blocks in every controller.

## 2. How JWT authentication works

We use JWT (JSON Web Token) for user authentication and access control.

### Step 1: Login

When a user sends a request to `POST /auth/login`:

- The application searches for the user using their email address.
- It compares the entered password with the stored password hash using `bcrypt.compare`.
- If the email does not exist, the application still compares the password against a dummy hash. This helps prevent someone from identifying whether an email is registered by checking how long the response takes.
- If the login details are correct, the application generates a JWT containing only `{ sub: userId, role }`.

The token is signed using `JWT_SECRET`.

### Step 2: Checking the token

For every request after login, the client sends the token in the following format:

```text
Authorization: Bearer <token>
```

The `authenticate` middleware then performs these checks:

1. It checks whether the authorization header uses the `Bearer` format.
2. It verifies the token using `jwt.verify`.
3. If the token has an invalid signature, it returns a 401 error with the message `Invalid token`.
4. If the token has expired, it returns a 401 error with the message `Session expired`.
5. It loads the user from the database and checks whether the user still exists and is active.

We load the user from the database on every authenticated request. This means that if an admin deactivates a user or changes their role, the change takes effect immediately instead of waiting for the token to expire.

### Step 3: Role checking

We use `requireRole('admin')` to check whether a user has permission to access a particular feature.

All role checks happen on the backend. The frontend only hides menu options that the user is not allowed to access. Hiding a menu item is not treated as a security check.

The password hash is protected using `select: false` in the user schema. It is also removed when user data is converted to JSON, so it is never included in API responses.

## 3. How lot codes are generated

Every lot in TraceFlow gets a unique code.

The format is:

`PREFIX-YYYYMMDD-NNNN`

For example:

- `RAW-20261213-0001`
- `SEMI-20261213-0001`
- `FIN-20261213-0001`

Here:

- `RAW` represents raw materials.
- `SEMI` represents semi-finished materials.
- `FIN` represents finished products.
- The date shows when the lot was created.
- The last four digits represent its sequence number.

We use the `counters` collection to maintain a separate counter for each prefix and date.

```js
Counter.findOneAndUpdate(
  { _id: 'RAW-20261213' },
  { $inc: { seq: 1 } },
  { upsert: true, returnDocument: 'after', session },
);
```

This works in the following way:

- `$inc` increases the counter by one.
- `upsert` creates the counter document if it does not already exist.
- The increment is atomic, so two operators creating lots at the same time get different sequence numbers. They will never receive the same number.
- The counter update runs inside the caller's transaction. If production fails, the counter increment is also rolled back, so there are no gaps.

We also have a test that creates five raw lots at the same time and checks that their sequence numbers are 1 to 5.

## 4. How the production transaction works

**File:** `services/productionService.js`

Production is one of the most important parts of TraceFlow. It handles material allocation, stock deduction and the creation of new lots.

When an operator wants to produce a semi-finished or finished product, the system first checks which materials are required and whether enough stock is available.

We divide this process into two parts: Preview and Commit.

### Preview

The operator sends a request to:

`POST /production/preview`

This request calls `buildPlan` to calculate the required materials. It only checks the available stock and does not make any changes to the database.

The process works like this:

1. The system loads the output item. It must exist, be active and be either semi-finished or finished.
2. It loads the recipe for that item.
3. For each input material, it calculates the required quantity:

   `required = qtyPerUnit × quantity`

   The result is rounded to 6 decimal places.

4. It searches for active lots of that material that still have available stock.
5. It sorts the lots by creation date, starting with the oldest lot.
6. The `allocateFifo` function takes the required quantity from the oldest lot first. If one lot does not have enough stock, it takes the remaining quantity from the next available lot.

This means that the required quantity can be collected from multiple lots if needed.

If enough material is not available, the system returns a `shortages` list containing:

- Item name
- Required quantity
- Available quantity
- Missing quantity

It also sets `canProduce: false`.

### Commit

When the operator confirms production, the client sends a request to:

`POST /production`

The actual production process runs inside a MongoDB transaction using `session.withTransaction`.

The following steps take place:

1. **Check requestId:** The system first checks whether a lot with the same `requestId` already exists. If it does, the existing lot is returned with `replayed: true`. This prevents duplicate production when a user clicks Confirm twice or retries the same request.

2. **Build the plan again:** The system calls `buildPlan` again inside the transaction. It does not depend on the earlier preview because another operator may have used some of the stock in the meantime.

3. **Check stock:** If the latest plan shows a shortage, the system returns a 409 error with the shortage details. No production changes are saved.

4. **Deduct stock:** For every allocation, the system calls `deductFromLot`.

   ```js
   Lot.findOneAndUpdate(
     { _id, status: 'active', remainingQty: { $gte: qty } },
     { $inc: { remainingQty: -qty } }, { session })
   ```

   This update only happens if the lot is still active and has enough available stock.

   If no document matches, it means the stock has changed in the meantime, so the system throws a 409 error.

   If the remaining quantity becomes zero, the lot status is changed to `consumed`.

5. **Create the output lot:** The system generates a new lot code and creates the output lot. It also stores the parent lots and the quantity taken from each one.

   ```js
   parents = [{ lot, qtyUsed }]
   ```

6. **Save movement records:** The system creates one `consumed` movement for each input lot, with `relatedLot` pointing to the newly created output lot. It also creates one `produced` movement for the output lot.

7. **Commit:** If all the steps succeed, the transaction is committed.

If any step fails, the transaction is rolled back. This prevents the database from being left with partially deducted stock or missing production records.

### Why do we need a transaction?

Production updates multiple database documents at the same time.

For example, when producing a finished product, the system needs to:

- Deduct stock from the input lots.
- Create a new output lot.
- Save the movement records.

Imagine that the system deducts the stock but crashes before creating the output lot. The inventory would show less stock, but there would be no record of the product that was created.

MongoDB transactions prevent this kind of problem. Either all the changes are saved, or none of them are.

### What happens when two operators produce at the same time?

Suppose two operators try to use the same material lot, which has only 40 kg available. Both operators try to produce something that requires 24 kg.

Here is what happens:

- Both transactions initially read the same stock.
- The first transaction updates the lot.
- The second transaction tries to update the same document and encounters a write conflict.
- MongoDB aborts the second transaction, and `withTransaction` retries it from the beginning.
- On retry, the second transaction reads the updated stock of 16 kg.
- Since 24 kg is no longer available, it returns a 409 shortage error.

This prevents the system from using more material than is actually available.

We have a test called `two simultaneous requests cannot overdraw the same stock` that checks this behaviour.

### How duplicate requests are handled

Sometimes a user may click Confirm twice, or the browser may retry a request because of a network issue.

To handle this, we use a `requestId`.

If the same `requestId` is sent again:

- The system checks whether a production result already exists for that ID.
- If it finds an existing lot, it returns that lot instead of creating another one.
- If two identical requests arrive at the same time, the second request either finds the first request's result after a retry or hits the unique `requestId` index. In the second case, the service handles the duplicate-key error (11000) and returns the existing lot.

This makes production requests safe to retry without creating duplicate output lots.

## 5. How traceability works

Every lot stores information about the lots used to create it.

```js
parents: [{ lot, qtyUsed }]
```

This single field allows us to trace materials in both directions.

### Backward trace

**Function:** `traceService.backward`

Backward trace answers the question:

**"What materials were used to create this lot?"**

The process works like this:

1. Start with the selected lot.
2. Find the parent lot IDs stored in it.
3. Fetch all those parent lots together using a single `$in` query for each level.
4. Repeat the process until there are no more parent lots.

This allows us to go back through the production stages until we reach the original raw materials.

The system then builds a tree in memory. Each node represents a lot, and its children represent the parent lots used to create it. The `qtyUsed` value shows how much material was taken from each parent lot.

### Forward trace

**Function:** `traceService.forward`

Forward trace answers the question:

**"What products were made using this lot?"**

The process works like this:

1. Start with the selected lot.
2. Find lots where `parents.lot` matches the current lot IDs.
3. Record which parent lot each child came from.
4. Repeat the search using the newly found child lots until there are no more results.

The `parents.lot` index helps make these searches faster.

The system builds a trace tree and also creates a flat, de-duplicated list called `affected`.

For example, a finished lot may be connected to the same raw material through two different semi-finished lots. In this case, the finished lot should appear only once in the `affected` list.

This list is also used when an admin wants to block a lot and check which products may be affected.

Since TraceFlow has three main production stages, each trace operation usually needs only three or four queries.

## 6. Why we use these database indexes

Indexes help MongoDB find records faster instead of searching through every document in a collection.

We use the following indexes in TraceFlow:

| Collection | Index | Used for |
|---|---|---|
| lots | `lotCode` unique | Finding a lot using its scanned code and preventing duplicate lot codes. |
| lots | `{ item, status, createdAt }` | Finding active lots of a particular item in FIFO order and calculating stock totals. |
| lots | `parents.lot` | Finding products created from a particular lot during forward trace. |
| lots | `requestId` unique, partial | Preventing the same production request from creating multiple output lots. It is partial because raw lots do not have a `requestId`. |
| movements | `{ lot, createdAt }` | Showing the movement history of a lot on the Lot Detail page. |
| movements | `{ item, action }` | Calculating reconciliation totals for each item. |
| movements | `createdAt` | Finding the latest movements for the dashboard. |
| users | `email` unique | Finding users during login and preventing duplicate email accounts. |
| items | `code` unique, `{ type, isActive }` | Preventing duplicate item codes and filtering items by type and active status. |
| recipes | `outputItem` unique | Finding the recipe for an output item quickly and ensuring one BOM per item. |
| counters | `_id` | Identifying the counter for each prefix and date. |

## 7. Data integrity rules and where they are checked

Data integrity means making sure that the information stored in the database stays correct and follows the application's rules.

We enforce these rules in different parts of the backend.

| Rule | Where it is checked |
|---|---|
| Recipe inputs must belong to exactly one production stage before the output item. | `recipeService.assertValidRecipe`, checked again in `buildPlan`. |
| Item code and type cannot be changed after creation. | `updateItemSchema` does not accept these fields because of `.strict()`. |
| Only active lots with enough available stock can be used. | Checked in `buildPlan` and again during the conditional update in `deductFromLot`. |
| Stock changes must either all succeed or all fail. | Handled through `runInTransaction`. |
| Movement records cannot be edited or deleted. | Mongoose `pre` hooks block update and delete operations. |
| Stock quantities should match the movement history. | Checked by `reconciliationService.check`, the admin page and tests. |
| Every API input must be validated. | Zod schemas in `validators/`, applied through the `validate()` middleware. |

These checks help prevent incorrect stock updates and keep the production history reliable.

## 8. Frontend structure

The frontend is built using React. We have divided it into different parts so that API calls, authentication and page logic are easier to manage.

### API client – `api/client.js`

We use a single Axios instance for API communication.

It handles:

- Attaching the JWT token to requests.
- Sending API requests to the backend.
- Extracting the response data from the `{ data }` response structure.
- Handling 401 responses so the application logs the user out when their session is no longer valid.

### Authentication context – `context/AuthContext.jsx`

This manages the user's login session.

When the application loads, it calls `GET /auth/me` to check whether the user's existing session is still valid.

### Protected routes – `routes/ProtectedRoute.jsx`

This component protects pages that require authentication.

It checks whether the user is logged in and whether they have the required role to access a page.

For example, admin pages are restricted to admin users.

### Async hook – `hooks/useAsync.js`

We use this hook to manage API calls.

It keeps track of four things:

- `loading` – whether the request is still running.
- `error` – whether something went wrong.
- `data` – the data returned by the API.
- `reload` – a function to run the request again.

Every page uses this hook through `AsyncContent`, which helps display loading, error and empty states in a consistent way.

### Produce page and requestId

The Produce page creates a new `requestId` using:

```js
crypto.randomUUID()
```

The same ID is reused when the operator confirms or retries that production request. Clicking Confirm twice therefore sends the same ID.

The backend uses this ID to recognise an already processed request and return the existing result instead of creating the same production lot again.