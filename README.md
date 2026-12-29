# QubitForge — design your own quantum computer

A full-stack workbench for independent quantum-computing researchers. Pick a qubit modality, lay out and wire a
physical register, budget the hardware, then run real statevector simulations through the noise model you designed.

Built with **Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Drizzle ORM · PostgreSQL**.

---

## Features

| Area | What you can do |
| --- | --- |
| **Auth** | Register / sign in with scrypt-hashed passwords and 30-day httpOnly session cookies. New accounts are provisioned with a five-qubit starter bench, seeded hardware and a pre-run GHZ experiment. |
| **Machines (create / edit / delete)** | Design a quantum computer from six qubit modalities and seven coupler topologies, edit every spec later, publish it to the public gallery or delete it permanently. |
| **Register canvas** | Drag qubits on an SVG lattice, tune per-qubit frequency / T₁ / T₂ / error rates / status, draw or cut couplers, re-wire the whole graph from a topology preset. |
| **Simulator** | 16-gate library (H, X, Y, Z, S, T, RX/RY/RZ, CNOT, CY, CZ, SWAP, Toffoli) plus presets (GHZ, Bell, QFT, Grover, teleportation, Clifford soup). Exact statevector simulation up to 12 qubits with depolarising gate noise, readout error, T₂ decay and SWAP overhead derived from your coupler graph. |
| **Hardware BOM** | Add / edit / delete cryostats, control racks, readout chains, lasers, vacuum systems. Budget vs spend, install progress, cost per logical qubit. |
| **Run log** | Every saved simulation keeps its circuit, histogram, fidelity and engine warnings. Rename, annotate or delete runs. |
| **Gallery** | Public machines, search, filters and starring. |
| **Field notes** | `/physics` documents every formula the app uses. |

## Pages

```
/                            landing page with live database stats
/login  /register            session auth
/dashboard                   your machines (search, filter, sort, publish, delete)
/explore                     public gallery (star, filter)
/physics                     field notes: metrics, noise model, gate + modality reference
/architectures/new           create a machine with live metric preview
/architectures/[id]          workspace: Overview · Register · Hardware · Simulator · Run log
/architectures/[id]/edit     edit specs, regenerate layout, publish, delete
```

## API

```
POST   /api/auth/register | /api/auth/login | /api/auth/logout      GET /api/auth/me
GET    /api/architectures?scope=mine|public|starred                 POST /api/architectures
GET    /api/architectures/[id]      PATCH (edit)    DELETE
PUT    /api/architectures/[id]/graph                (replace qubits + couplers)
POST   /api/architectures/[id]/components           PATCH|DELETE /api/components/[componentId]
GET    /api/architectures/[id]/runs   POST (simulate + save)        PATCH|DELETE /api/runs/[runId]
POST   /api/architectures/[id]/star                 GET /api/health
```

## Data model

`users` → `sessions` → `architectures` → `qubits`, `couplers`, `components`, `runs`, plus `stars` for the gallery.
All children cascade on delete, so removing a machine cleans up everything attached to it.

---

## Local development

```bash
npm install
cp .env.example .env          # points at postgresql://postgres:postgres@127.0.0.1:5432/app_db
npx drizzle-kit push          # create the schema in your local database
npm run dev                   # http://localhost:3000
```

## Production build

```bash
npx next typegen
npm exec tsc -- --noEmit
npm run build
npm run start
```

## Demo data (optional)

`POST /api/dev/seed` provisions two demo researchers with four published machines — generated registers,
coupler graphs, hardware bills of materials and pre-computed simulation runs — so the gallery, landing-page
counters and read-only workspace have something to show. It is **disabled unless `ENABLE_SEED_ROUTE="true"`**
is present in the environment, and it is idempotent (re-running replaces the demo rows only).

```bash
curl -X POST http://localhost:3000/api/dev/seed      # local
curl -X POST https://your-app.vercel.app/api/dev/seed # deployed (set the env var first)
```

Sign in with a demo account to explore the owner experience (edit specs, rewrite the register, delete):

| Email | Password | Machines |
| --- | --- | --- |
| `demo@qubitforge.lab` | `quantum-demo` | Helios-24 Heavy-Hex, Ytterbium Ladder, Rydberg Tessera |
| `kenji@qubitforge.lab` | `quantum-demo` | Interferometer Mk II |

## Deploying to Vercel

1. **Provision a Postgres database** — Vercel Postgres, Neon or Supabase all work. Copy the connection string.
2. **Push this repository to GitHub/GitLab** and import it in Vercel (the framework is auto-detected as Next.js;
   `vercel.json` pins `next build` with `npm ci`).
3. **Set the environment variable** in *Project → Settings → Environment Variables*:

   | Name | Value | Environments |
   | --- | --- | --- |
   | `DATABASE_URL` | your hosted Postgres connection string | Production, Preview, Development |
   | `PGSSL` *(optional)* | `false` to disable TLS, otherwise TLS is applied automatically for non-local hosts | any |
   | `ENABLE_SEED_ROUTE` *(optional)* | `true` to allow `POST /api/dev/seed` to load demo data | any |

4. **Create the tables.** Either run once from your machine:

   ```bash
   DATABASE_URL="postgresql://…" npx drizzle-kit push
   ```

   …or use your provider's SQL editor with the DDL implied by `src/db/schema.ts`.
5. **Deploy.** Every page and route handler is `force-dynamic`, so the build never needs a live database, and
   `/api/health` verifies connectivity after deploy.

### Notes

- TLS is enabled automatically whenever `DATABASE_URL` is not a localhost socket (`src/db/index.ts`).
- Passwords are hashed with `crypto.scrypt` (16-byte salt, 64-byte digest) — no native dependencies, works on
  Vercel's Node runtime.
- Sessions live in the database and are delivered through an `httpOnly`, `sameSite=lax` cookie named `qf_session`.
- Route handlers run on the default Node.js runtime (required by `node-postgres`).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | development server |
| `npm run build` | production build |
| `npm run start` | serve the production build |
| `npm run lint` | ESLint (flat config, `eslint-config-next`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npx drizzle-kit push` | apply `src/db/schema.ts` to the database |
| `npx drizzle-kit studio` | browse the database |
