# Data Exchange Frontend

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-green.svg)](https://nodejs.org/)
[![Issues](https://img.shields.io/github/issues/CivicDataLab/DataSpaceFrontend)](https://github.com/CivicDataLab/DataSpaceFrontend/issues)
[![Contributors](https://img.shields.io/github/contributors/CivicDataLab/DataSpaceFrontend)](https://github.com/CivicDataLab/DataSpaceFrontend/graphs/contributors)

A platform to speed up the development of Open Data Exchange.

Built with Next.js (App Router), React, TypeScript, GraphQL (typed with GraphQL Code Generator), NextAuth with Keycloak for sign-in, next-intl for English and Hindi, Tailwind CSS and [opub-ui](https://www.npmjs.com/package/opub-ui).

## Prerequisites

- **Node.js 24**, the version in [`.nvmrc`](.nvmrc) and the one CI and the Docker image use. If you use nvm, run `nvm use`.
- **npm**. The repo ships a `package-lock.json`, so use npm rather than yarn or pnpm.
- A running **DataSpace backend** and a **Keycloak** realm. The frontend reads data from the backend's GraphQL API, and code generation needs that API to be reachable.

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/CivicDataLab/DataSpaceFrontend.git
cd DataSpaceFrontend
```

2. Install dependencies:

```bash
npm ci
```

3. Create a `.env.local` file from the example and fill in the values for your setup:

```bash
cp .env.local.example .env.local
```

The example file lists every variable with a placeholder. The main groups are:

| Group | Variables |
| --- | --- |
| Auth (Keycloak and NextAuth) | `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`, `AUTH_ISSUER`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `END_SESSION_URL`, `REFRESH_TOKEN_URL` |
| Backend | `NEXT_PUBLIC_BACKEND_URL`, `BACKEND_URL`, `NEXT_PUBLIC_BACKEND_GRAPHQL_URL`, `BACKEND_GRAPHQL_URL` |
| Platform URLs | `NEXT_PUBLIC_PLATFORM_URL`, `NEXT_PUBLIC_PLATFORM_DOMAIN`, `NEXT_PUBLIC_PLATFORM_PROTOCOL`, `NEXT_PUBLIC_PLATFORM_PORT` |
| Features | `NEXT_PUBLIC_ENABLE_ACCESSMODEL`, `FEATURE_SITEMAPS` and the other `FEATURE_SITEMAP_*` variables |
| Media | `STORAGE_PUBLIC_BASE_URL` |
| Analytics and monitoring (optional) | `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_ANALYTICS_URL`, `SENTRY_*`, `NEXT_PUBLIC_SENTRY_DSN_URL` |

Never commit `.env.local`; it is already in `.gitignore`. In development, missing server variables fall back to the defaults in [`env.ts`](env.ts).

4. Generate the GraphQL types and start the development server:

```bash
npm run dev:fresh
```

The app runs at [http://localhost:3000](http://localhost:3000). After the first run, `npm run dev` is enough until the backend schema or your queries change.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Next.js development server. |
| `npm run dev:fresh` | Regenerates GraphQL types, then starts the development server. |
| `npm run generate` | Regenerates GraphQL types into `gql/generated/` from `BACKEND_GRAPHQL_URL`. |
| `npm run generate:watch` | Regenerates GraphQL types whenever a query changes. |
| `npm run build` | Regenerates GraphQL types, then makes a production build. |
| `npm start` | Serves the production build. |
| `npm run lint` | Runs ESLint over the project. |
| `npm run style` | Rebuilds the design tokens and formats the generated style files with Prettier. |
| `npm run clean` | Deletes `node_modules`, `package-lock.json` and `.next`. |

### GraphQL code generation

Queries live next to the pages in `app/`, written with the generated `graphql()` helper. [GraphQL Code Generator](https://the-guild.dev/graphql/codegen) reads the schema from `BACKEND_GRAPHQL_URL` (see [`config/codegen.ts`](config/codegen.ts)) and writes typed documents to `gql/generated/`. That folder is not committed, so run `npm run generate` (or `npm run dev:fresh`) after cloning, after pulling query changes, and whenever the backend schema changes.

### Running with Docker

The [`Dockerfile`](Dockerfile) builds on `node:24-alpine`. With a filled-in `.env.local`, you can build and start the app on port 3000 with:

```bash
docker compose up --build
```

## Testing

This repo has no unit test script yet. Every pull request into `dev` runs lint and a production build in CI (`.github/workflows/pre-merge.yml`). The end-to-end suite lives in [CivicDataLab/CivicDataSpace-test](https://github.com/CivicDataLab/CivicDataSpace-test); it runs against the dev environment after deploys to `dev` and on every pull request into `main` (`.github/workflows/pr-gate.yml`).

Before you open a pull request, run these locally:

```bash
npm run lint
npm run build
```

## Project Structure

```
app/                  Next.js App Router
  [locale]/           Locale-prefixed routes (en, hi)
    (user)/           Public pages: datasets, sectors, use cases, collaboratives and more
    dashboard/        Signed-in dashboard for publishers and organizations
    manage/           Management pages
    login/            Sign-in
  api/                Route handlers (NextAuth, Sentry monitoring)
  sitemap/            Sitemap routes
components/           Shared React components
config/               Site, dashboard, locale, tour and codegen configuration
contexts/             React context providers
gql/                  GraphQL client setup and generated types
hooks/                Shared React hooks
lib/                  API helpers and utilities
locales/              Translation files (en.json, hi.json)
public/               Static assets
styles/               Global styles and design tokens
types/                Shared TypeScript types
docs/                 Developer docs (deploy pipeline, SEO, analytics, tours, rich text editor)
cds_docs_femhealth/   Read the Docs source for the FemHealth Data Collaborative
proxy.ts              Request proxy for auth and locale routing
env.ts                Typed environment variables
```

## Documentation

Data Exchange uses the Next.js App Router (the `app` directory). For more on Next.js, see the [Next.js documentation](https://nextjs.org/docs).

More developer docs are in the [`docs/`](docs) folder, including the [deploy pipeline](docs/DEPLOY_PIPELINE.md), [SEO](docs/SEO.md), [Google Analytics](docs/GOOGLE_ANALYTICS.md) and the [tour guide](docs/TOUR_GUIDE.md).

## Community

We use Github Discussions to discuss ideas, proposals and questions about the project. You can [head over there](https://github.com/CivicDataLab/DataSpaceFrontend/discussions) to interact with the community.

Our [Code of Conduct](CODE_OF_CONDUCT.md) applies to all community channels.

## Contributing

Contributions to the project are welcome! To contribute, fork the repository, make your changes on a new branch, and open a pull request.

- Open pull requests against the **`dev`** branch. Changes reach `main` through release pull requests from `dev`, and pushes to `dev` and `main` deploy automatically.
- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/#summary) style, for example `fix(datasets): ...` or `feat: ...`. A commitlint hook checks this.
- Fill in the [pull request template](.github/pull_request_template.md).

For more information on contributing to the project, refer to the [CONTRIBUTING.md](CONTRIBUTING.md) file.

## License

This project is licensed under the MIT license. For more information, refer to the [LICENSE](LICENSE) file.

## Security

If you believe you have found a security vulnerability in Data Exchange, we encourage you to responsibly disclose this and not open a public issue. We will investigate all legitimate reports. Email `tech@civicdatalab.in` to disclose any security vulnerabilities.
