# Fitness Tracker API — Specification

REST API for logging gym workouts. Express 5 + Prisma 7 + SQLite + TypeScript.

---

## Data Models

### User

App user. `username` and `email` are unique. Owns sessions and an exercise library.

<!-- prettier-ignore -->
| Field | Type | Notes |
|---|---|---|
| id | Int | primary key |
| name | String | |
| email | String | unique |
| password | String | bcrypt hash |
| username | String | unique |
| createdAt | DateTime | defaults to now |

### Exercise

An exercise in a user's personal library.

<!-- prettier-ignore -->
| Field | Type | Notes |
|---|---|---|
| id | Int | primary key |
| name | String | uppercased before saving |
| muscleGroup | String | |
| userId | Int | foreign key → User |

Same exercise name can exist across different users, but not twice for the same user (`@@unique([name, userId])`).

### Session

A single gym visit.

<!-- prettier-ignore -->
| Field | Type | Notes |
|---|---|---|
| id | Int | primary key |
| sessionType | String | `"PUSH"`, `"PULL"`, or `"LEGS"` by convention — uppercased before saving, but any text is accepted |
| note | String? | optional |
| date | DateTime | defaults to now; when the session started |
| endedAt | DateTime? | `null` while the session is active. Equal to `date` when it ended before this field existed, so its duration is unknown |
| userId | Int | foreign key → User |

### WorkoutExercise

Joins a `Session` and an `Exercise` — one record per exercise performed in a session.

<!-- prettier-ignore -->
| Field | Type | Notes |
|---|---|---|
| id | Int | primary key |
| sessionId | Int | foreign key → Session, **cascades on delete** |
| exerciseId | Int | foreign key → Exercise |

### Set

One set within a `WorkoutExercise`.

<!-- prettier-ignore -->
| Field | Type | Notes |
|---|---|---|
| id | Int | primary key |
| setNumber | Int | |
| reps | Int | |
| weight | Float | may be fractional — 7.5, 22.5 |
| workoutExerciseId | Int | foreign key → WorkoutExercise, **cascades on delete** |

---

## Relationships

- `User` → `Session` — one user has many sessions
- `User` → `Exercise` — one user has many exercises
- `Exercise` → `WorkoutExercise` — one exercise can appear in many workout exercises
- `Session` → `WorkoutExercise` — one session has many workout exercises (deleting the session deletes these)
- `WorkoutExercise` → `Set` — one workout exercise has many sets (deleting the workout exercise deletes these)

Only `Session → WorkoutExercise` and `WorkoutExercise → Set` cascade. `Exercise → WorkoutExercise` does **not** — see the Exercise delete route below for why that matters.

---

## Auth

JWT-based. `POST /login` and `POST /users` both return a token, so registering also signs you in. Protected routes require:

```
Authorization: Bearer <token>
```

Tokens are signed in one place, `lib/token.ts`, and expire **30 days** after issue. The `auth` middleware also verifies with `maxAge: "30d"`, which checks the token's issue time rather than its `exp` claim — so tokens issued before expiry was added, which carry no `exp`, are bounded by the same 30 days instead of staying valid forever. A missing, invalid or expired token gets `401`. There is no revocation: a token stays valid until it expires, even after the client discards it.

The `auth` middleware verifies the token and attaches the payload to `res.locals.user`. Every route that needs to know "who's asking" reads `res.locals.user.id` — this value is never trusted from the request body or URL.

---

## API Reference

### Users

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/users` | No | `name, username, email, password` | Registers a user and signs them in. Password hashed with bcrypt before saving. `201 { safeUser, token }` — the same shape as `/login`. `400` if a field is missing or breaks a rule in *What counts as a valid account*, `400 "username already taken"` or `400 "email already in use"` for whichever unique column collided. The field is read from the database's own constraint error, so there's no separate lookup that could race with the insert. |

### Login

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/login` | No | `username, password` | `{ safeUser, token }` on success. A wrong password and an unknown username both get the same `401 "invalid username or password"`, so the response doesn't reveal which usernames exist. `429` with `Retry-After` after 10 attempts on one username — see *Login attempts are limited*. |
| GET | `/verify` | Yes | — | Returns the logged-in user's own record. `401` if the token is valid but its user no longer exists — a token outlives a deleted account, and answering `200` with `null` would look like a signed-in user with no name. |

### Exercises

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/exercises` | Yes | — | Returns the logged-in user's exercises only. |
| POST | `/exercises` | Yes | `name, muscleGroup` | Both fields required (`400` if missing). `name` is uppercased before saving. `400 "you already have an exercise with that name"` if this user already has one by that name (`P2002` on `@@unique([name, userId])`) — the same answer the rename route gives. |
| PATCH | `/exercises/:id` | Yes | `name?, muscleGroup?` | Ownership-checked. Updates only the fields sent; `name` is uppercased. `400` if neither field is sent, or if the new name is already used by another of this user's exercises (`P2002` on `@@unique([name, userId])`). Renaming works even when the exercise has workout history — only deleting is blocked. |
| DELETE | `/exercises/:id` | Yes | — | Ownership-checked. If the exercise has already been used in a `WorkoutExercise`, deletion is blocked with `400` ("cannot delete an exercise with workout history") instead of letting the database throw a foreign-key error. |

### Sessions

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/sessions` | Yes | — | Logged-in user's sessions, newest first. Each carries `_count.workoutExercises`, so a list can show how many exercises a session has without a request per session. Optional `?limit=N` returns only the newest `N` — so a page showing five recent sessions doesn't download the whole history. `N` must be a whole number of 1 or more (`400` otherwise, including `0`, decimals, text, an empty value, or `limit` given twice). Without it, every session is returned. |
| GET | `/sessions/:id` | Yes | — | One session with its `workoutExercises`, each carrying its `exercise` and its `sets`, so a session detail view needs a single request. Workout exercises come in the order they were added and sets in `setNumber` order — both are sorted explicitly, since SQL returns rows in no guaranteed order otherwise. `404` if it doesn't exist or isn't the requester's. |
| POST | `/sessions` | Yes | `sessionType, note?` | `sessionType` required (`400` if missing), uppercased before saving. `409` if the user already has an active session. |
| PATCH | `/sessions/:id` | Yes | `sessionType?, note?` | Ownership-checked. Updates only the fields sent; `sessionType` is uppercased. `note: null` clears the note. `400` if neither field is sent. |
| POST | `/sessions/:id/end` | Yes | — | Ownership-checked. Sets `endedAt` to now. Ending an already ended session changes nothing and returns it. `409` if it has no sets. |
| POST | `/sessions/:id/reopen` | Yes | — | Ownership-checked. Clears `endedAt`. Reopening an active session changes nothing and returns it. `409` if the user has another active session. |
| DELETE | `/sessions/:id` | Yes | — | Ownership-checked, then deleted. Cascades to its `WorkoutExercise` and `Set` records. |

### Workout Exercises

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/workoutExercises/:workoutExerciseId/previous` | Yes | — | `{ previous }`: the most recent earlier entry for the same exercise — in a session dated before this entry's session, with at least one set — carrying its `session` (`id`, `date`, `sessionType`) and its sets in order. `previous` is `null` the first time an exercise is done, which is a normal answer, not a `404`. `404` if the entry isn't the requester's. Keyed by the entry, not the exercise, so "previous" is relative to the session being viewed: opening an old session shows what came before *it*. |
| POST | `/sessions/:sessionId/workoutExercises` | Yes | `exerciseId` | Checks the session belongs to the requester, then that `exerciseId` is a valid integer (`400`) naming an exercise in the requester's own library (`404`). Creates the `WorkoutExercise` and nothing else — sets are added afterwards through `POST /workoutExercises/:id/sets`. Responds with the new record. |
| PATCH | `/sessions/:sessionId/workoutExercises/:weId` | Yes | `exerciseId` | Swaps which exercise this entry points at, keeping the sets already logged. Three checks: the session is the requester's, the workout exercise is in that session, and the new `exerciseId` is in the requester's own library. `exerciseId` is the only editable field. |
| DELETE | `/sessions/:sessionId/workoutExercises/:weId` | Yes | — | Two-step check: session belongs to requester, **and** the workout exercise belongs to that specific session. `404` if either fails. Cascades to its `Set` records. |

### Sets

<!-- prettier-ignore -->
| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/workoutExercises/:workoutExerciseId/sets` | Yes | — | Ownership checked through `workoutExercise.session.userId`. Returns the array of sets for that workout exercise. |
| POST | `/workoutExercises/:workoutExerciseId/sets` | Yes | `reps, weight` | The **only** way to create a set. Logs one set against an existing workout exercise. Ownership checked through `workoutExercise.session.userId` (`404`). `setNumber` is **not** accepted from the client; the server assigns it. |
| PATCH | `/workoutExercises/:workoutExerciseId/sets/:setId` | Yes | `reps?, weight?` | Fixes a mistyped set. Same three-part ownership check as the delete below. Updates only the fields sent; `400` if neither is. `setNumber` is not editable. |
| DELETE | `/workoutExercises/:workoutExerciseId/sets/:setId` | Yes | — | Checks all three at once: the set's `id`, that its `workoutExerciseId` matches the one in the URL, and that the owning session belongs to the requester. Later sets of the same workout exercise move down one, in the same transaction, so the numbers stay `1, 2, 3…`. |

---

## Key Patterns

**Ownership check before touching anything.** Every read, update, or delete on a user-owned resource starts with a `findFirst` that filters by the resource's `id` _and_ a path back to `userId` — either directly, or by nesting through relations:

```typescript
// direct
prisma.session.findFirst({ where: { id, userId } })

// nested one relation deep
prisma.workoutExercise.findFirst({
    where: { id, session: { userId } },
})

// nested two relations deep
prisma.set.findFirst({
    where: { id, workoutExercise: { session: { userId } } },
})
```

Prisma compiles each of these into a single query with the necessary joins — no separate round-trip needed to check ownership before acting.

**Filter on the direct foreign key when you can, nest only when you must.** The `Set` delete route checks `workoutExerciseId` (its own foreign-key column) directly, and only nests through `workoutExercise: { session: { userId } }` for the ownership check, since `Set` has no direct column back to `userId`:

```typescript
prisma.set.findFirst({
    where: {
        id,
        workoutExerciseId, // direct column — no join needed
        workoutExercise: { session: { userId } }, // no shortcut — must go through the chain
    },
})
```

**`userId` always comes from the JWT**, never from the request body — this is what stops a user from creating or touching data under someone else's account.

**An ended session is locked.** Adding, changing or deleting its workout exercises and sets answers `409 "this session has ended"`; reopen it first. Its type and note can still be edited, and it can still be deleted. The check runs after the ownership check, so someone else's session stays a `404`.

**One active session per user.** Starting or reopening a session answers `409` while another has `endedAt: null`.

**What counts as a valid account.** `username` is 3 to 30 letters, numbers, dots, dashes or underscores; `email` has to look like an address; `password` is at least 8 characters and at most 72 bytes, because bcrypt silently ignores anything past that. Usernames and emails are trimmed and lowercased by `normalize` in `lib/credentials.ts`, both when registering and when logging in, so `Sam`, `sam` and `sam ` are one account. Passwords are never altered. Login doesn't apply the password rules, so accounts from before them still work.

**Login attempts are limited.** `lib/login-limit.ts` allows 10 attempts per username in 15 minutes, then answers `429`, even to the right password. A successful login clears the count. Attempts are counted *before* bcrypt runs, so many guesses sent at once can't slip through together. Unknown usernames are counted too, so a `429` doesn't reveal which exist. The key is the username, not the IP, because every request reaches the API from the web server; Nginx limits by IP (see the deployment guide). The cost is that someone can lock a username out of *logging in* for up to 15 minutes; devices already signed in aren't affected. Counts live in memory, for at most 10,000 usernames, so a restart clears them, and running more than one API process would need a shared store.

**What counts as a valid set.** `reps` must be an integer greater than 0 — a set with no reps isn't a set. `weight` is a `Float` and only has to be a finite number **greater than or equal to 0**. Both ends of that matter: 0 is a real value, since a bodyweight pull-up carries no added load, and fractions are real too — 2.5 kg plates and 1.25 kg microplates make 7.5 and 22.5 ordinary working weights. `reps` stays an integer; half a repetition isn't a thing. Neither is truth-checked, since `if (!weight)` would reject that legitimate 0.

**One way to create a set.** A set is only ever created by `POST /workoutExercises/:id/sets`, one at a time. This mirrors how a workout actually happens — you pick an exercise, then record each set as you finish it — and it means there is a single place where a set is validated and numbered, rather than two paths that have to be kept in agreement.

**`setNumber` belongs to the server.** The client never sends it. The route reads the highest `setNumber` already logged for that workout exercise and adds 1, so a client can log set after set without tracking how many it has already sent, and two sets can't collide on a number. Deleting a set in the middle renumbers the ones after it — `1, 2, 3, 4` minus set 2 becomes `1, 2, 3`, not `1, 3, 4` — because lifters count sets by position, and a gap reads like a missing set. The order stays the order they were performed in. The delete and the renumbering run in one `$transaction`, so a failure between them can't leave a gap.

**Updates are partial.** Every `PATCH` builds its `data` object from the fields actually present in the body, so a client can change a note without resending the session type it isn't touching. A field is considered sent when it is not `undefined` — which lets `note: null` mean "clear this" rather than "leave it alone", since `note` is the one nullable column. If no editable field is sent at all, the route returns `400 "nothing to update"` rather than issuing a write that changes nothing.

**One error handler, at the end of `index.ts`.** Express recognises an error handler by its arity — four parameters (`err, req, res, next`) rather than three. Express 5 forwards a rejected promise from an `async` route handler to it automatically, which is why routes can let a failed query bubble instead of wrapping every call in `try/catch`. It logs the error server-side, maps `express.json()`'s `SyntaxError` to `400 "invalid JSON body"` (that one throws before any route runs, so no route-level `catch` could ever see it), and answers everything else with `500 "something went wrong"`. Without it, Express falls back to its built-in handler, which renders **HTML** — including a stack trace with absolute file paths outside production. A `404` catch-all sits just before it so an unmatched URL also returns JSON.

**`try/catch` only where it maps a known error to a known status.** The three that remain — `P2002` on `POST /users`, `POST /exercises` and `PATCH /exercises/:id`, recognised by `isUniqueViolation` in `lib/prisma-errors.ts` — translate a specific constraint violation into a specific `400`, then `throw e` so anything else reaches the global handler. A `catch` that turns every failure into a generic `400` is worse than none: it reports a server fault as a client one and hides the cause.

**Body fields are type-checked, not truth-checked.** `if (!name)` passes for `123`, which then fails inside Prisma or bcrypt and surfaces as a `500` for what is really a bad request. Every string field is checked with `isNonEmptyString`, so a wrong type is a `400` — and whitespace-only input, which a truthy check also lets through, is rejected with it.

**Ids are parsed before they reach Prisma.** Every route that takes an `:id` runs it through `parseId` in `lib/validate.ts`, which returns `null` for anything that isn't a positive integer; the route then answers `404`. This is not cosmetic: `Number("abc")` is `NaN`, and Prisma throws a validation error on `NaN` rather than matching no rows, which would surface as a `500` for what is really a missing row. Routes with two ids in the path parse both, since a valid first id doesn't make the second one safe. `404` rather than `400` keeps the answer identical to "this row exists but isn't yours", so the API never reveals which ids are real.

**Uppercasing for uniqueness.** `Exercise.name` and `Session.sessionType` are uppercased before saving, so `"bench press"` and `"Bench Press"` don't become two different rows.

**Validate before transforming.** A field's presence is checked before calling a method on it (e.g. `.toUpperCase()`), so a missing field returns a clean `400` instead of crashing the request.

**`return` after every response inside a conditional.** Without it, execution falls through past the `if` block and a second response gets attempted on the same request, which throws.

**Delete = check, then act.** Every `DELETE` route follows the same shape: confirm ownership with a `findFirst`, answer `404` if nothing matched, then delete and return the deleted record. There is no `try/catch`: an unexpected failure goes to the global error handler.

**Blocking deletes that would break references.** `Exercise → WorkoutExercise` isn't a cascading relation, so the `Exercise` delete route checks for existing `WorkoutExercise` rows first and returns a friendly `400` instead of letting the database reject the delete with a raw foreign-key error.

---

## Setup

```bash
npm install
cp .env.example .env   # then set JWT_SECRET in .env
npx prisma migrate dev
npx prisma generate    # writes generated/prisma, not in the repo
npm run seed   # optional, adds sample data
npm run dev    # starts on port 8800
```

**Production.** A server runs the same code with three scripts instead of `npm run dev`:

```bash
npm ci
npm run build     # prisma generate
npm run migrate   # prisma migrate deploy: applies only migrations not yet applied, never resets
npm start         # tsx index.ts, no file watching
```

Two optional variables control where it listens: `PORT` (default `8800`) and `HOST` (default: every interface). On a server, `HOST=127.0.0.1` keeps the API off the network entirely; only the web app on the same machine reaches it, which is all the architecture needs. `prisma` and `tsx` are dev dependencies but are needed at run time, so install with plain `npm ci`, not with `NODE_ENV=production` or `--omit=dev`.

---

## Built So Far

- Sessions — create, read (list + by id), update, end, reopen, delete
- Exercises — create, read (list), update, delete
- WorkoutExercises — create (always empty), update (swap the exercise), delete, and the previous entry for the same exercise. No plain read route; they come back nested inside `GET /sessions/:id`
- Sets — create (one at a time), update, delete, read (list). `weight`
  stores fractions; `reps` stays whole
- No update route for `User` yet
- JWT auth + registration
- Ownership enforcement on every protected route, including multi-level relation chains

## Not Yet Built

- Account editing — changing a user's own name, email, username or password
- Streak / attendance tracking
- Password reset flow (the `email` field exists in the schema for this)

The frontend is a separate repo, [fitness-app-web](https://github.com/Turean/fitness-app-web).
