# Fitness Tracker API

A REST API for logging gym workouts — sessions, exercises, and the sets performed in each one. Built as a hands-on backend learning project.

## Tech Stack

- **Express 5** — routing and middleware
- **Prisma 7** + **SQLite** — database and ORM
- **TypeScript**
- **JWT** (`jsonwebtoken`) — authentication
- **bcrypt** — password hashing

## Prerequisites

- Node.js
- npm

## Getting Started

```bash
npm install
cp .env.example .env   # then set JWT_SECRET in .env
npx prisma migrate dev
npx prisma generate    # writes generated/prisma, not in the repo
npm run seed   # optional — adds sample data
npm run dev    # starts the API on port 8800
```

## Project Structure

```
index.ts              # app entry point, mounts all routers
routes/                # one file per resource
  users.ts             # user registration
  login.ts             # login + token verification
  sessions.ts          # gym sessions (PUSH / PULL / LEGS): log, end, reopen
  exercises.ts         # a user's exercise library
  workoutExercises.ts  # links a session to an exercise; the previous entry for it
  sets.ts              # individual sets within a workout exercise
middlewares/
  auth.ts              # verifies JWT, attaches user to res.locals
lib/
  credentials.ts       # sign-up rules, username and email normalising
  login-limit.ts       # limits login attempts per username
  prisma.ts            # shared Prisma client instance
  prisma-errors.ts     # recognises unique-constraint errors
  session.ts           # error bodies shared by the session rules
  token.ts             # signs JWTs
  validate.ts          # body and id checks
prisma/
  schema.prisma         # data model
  migrations/           # migration history
seed/
  main.ts               # sample data script
```

## Documentation

Data model, relationships, design patterns, API reference, and current build status are all in **[SPEC.md](./SPEC.md)**.

## Status

Actively in progress as a developing project. The frontend is a separate repo, [fitness-app-web](https://github.com/Turean/fitness-app-web).
