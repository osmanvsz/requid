# Requid

Requid is a web application for capturing, structuring, evaluating, and evolving software requirements with AI support. It combines a requirements engineering workspace, initial project generation from context/PDF input, quality analysis, traceability, and an assistant that proposes reviewable changes before they are applied.

This repository was created as a project for university and published as portfolio demonstration. It was built as an individual project covering product definition, UX, frontend, backend, data modeling, AI integration, persistence, tests, and technical documentation.

## Screenshots

![Login](docs/screenshots/requid-login.png)

![Projects list](docs/screenshots/requid-projects.png)

![Requirements workspace](docs/screenshots/requid-workspace.png)

![Business requirements](docs/screenshots/requid-business-requirements.png)

![Project roles](docs/screenshots/requid-roles.png)

![Glossary](docs/screenshots/requid-glossary.png)

![AI assistant proposal](docs/screenshots/requid-assistant.png)

![Reviewable change set](docs/screenshots/requid-change-review.png)

## Stack

- React 19 and TanStack Start
- TanStack Router and TanStack Query
- TypeScript
- Tailwind CSS v4 and shadcn/ui-style components
- Better Auth with Google OAuth
- Prisma 7 and PostgreSQL
- Vercel AI SDK / AI Gateway for LLM features
- Google Cloud Storage for imports and file storage
- Vitest for unit tests

## Current State

The current codebase includes the main product flow:

- Google authentication, protected routes, and user menu.
- Project list with search, open, rename, and delete confirmation.
- Project creation wizard with catalogs, context, roles, stakeholders, scope, assumptions, dependencies, restrictions, and PDF import.
- Project persistence and redirect into the workspace.
- Desktop workspace for overview, modules/submodules, glossary, roles, business requirements, and system requirements.
- CRUD for glossary terms, roles, modules, requirements, acceptance criteria, justifications, and relations.
- AI-assisted initial generation, clarification questions, PDF reading, and initial workspace preparation.
- Quality analysis per requirement and per requirement set.
- Project-scoped conversational assistant with structured proposals, clarifications, apply/reject/undo actions, and action logs.
- Change history and audit trails for primary entities.
- PDF/CSV export with an option to include quality results.

## External Services

The full application requires:

- PostgreSQL: primary database.
- Google OAuth: the only authentication provider.
- AI Gateway or a Vercel AI SDK-compatible provider: initial generation, assistant actions, and quality evaluations.
- Google Cloud Storage: private storage for imported PDFs and associated files.

The included GitHub Actions workflow targets deployment to AWS Lightsail with PM2, but it is not required for local development.

## Installation

Prerequisites:

- Bun
- Node.js compatible with the project toolchain
- An available PostgreSQL database
- Google OAuth credentials

Create your local environment file:

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Edit `.env.local` with real values. Do not commit that file.

Install dependencies and prepare the database:

```bash
bun install
bun --bun run db:generate
bun --bun run db:migrate
bun --bun run db:seed
```

Start the app:

```bash
bun --bun run dev
```

The app runs at `http://localhost:3000`.

## Scripts

```bash
bun --bun run dev
bun --bun run build
bun --bun run test
bun --bun run lint
bun --bun run format
bun --bun run check
bun --bun run db:generate
bun --bun run db:migrate
bun --bun run db:studio
bun --bun run db:seed
```

## Architecture

```mermaid
flowchart TD
  Browser["Browser / React UI"]
  Router["TanStack Router"]
  Query["TanStack Query"]
  ServerFn["TanStack Start Server Functions"]
  ApiRoutes["HTTP API Routes"]
  Schemas["Zod Schemas"]
  Services["Domain Services"]
  Repos["Repositories"]
  Prisma["Prisma + PostgreSQL"]
  Auth["Better Auth + Google OAuth"]
  AI["AI Gateway / Vercel AI SDK"]
  GCS["Google Cloud Storage"]

  Browser --> Router
  Browser --> Query
  Query --> ServerFn
  Browser --> ApiRoutes
  ServerFn --> Schemas
  ApiRoutes --> Schemas
  ServerFn --> Services
  ApiRoutes --> Services
  Services --> Repos
  Repos --> Prisma
  Services --> Auth
  Services --> AI
  Services --> GCS
```

Main layers:

- `src/routes`: TanStack Router routes, pages, and HTTP endpoints.
- `src/components`: reusable UI, project creation wizard, and workspace.
- `src/hooks/project-workspace`: workspace loading, synchronization, and optimistic persistence.
- `src/server/fn`: typed server functions used by the UI.
- `src/server/schemas`: Zod input contracts.
- `src/server/services`: domain, AI, PDF, storage, and assistant use cases.
- `src/server/repositories`: Prisma access and persistence details.
- `prisma`: schema, migrations, and base catalog seed.

## License

This code is published for portfolio and demonstration purposes only. It is not open source licensed. See [LICENSE](LICENSE).
