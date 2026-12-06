# Choreboard

A local React household chore and routine manager adapted from an earlier sanitized weekly tracker. The expanded workspace uses SQLite and a small Node.js API instead of a remote Firebase project.

## Requirements

- Node.js 22.13 or newer with the built-in `node:sqlite` module.
- npm and access to the packages listed in package.json during installation.
- No Docker, cloud database, API key, real account, external fonts or other network services are required at runtime.

## Run locally

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173. The API runs on http://127.0.0.1:4174 and Vite proxies requests to it. The local database is created and seeded with generic examples automatically.

To use separate terminals, run `npm run server` and `npm run web`.

```sh
npm test
npm run build
npm run loc
```

The test suite uses Node's built-in test runner and temporary or in-memory SQLite databases. The source-line script reports application, test and tooling lines separately and excludes obvious blank and comment lines. Its result is an estimate rather than a language-aware parser.

## Functionality

- Chore templates with descriptions, assignments, priorities, checklist steps, time estimates and rewards.
- Once, daily, weekly and monthly recurrence, including custom intervals and short-month handling.
- Daily, weekly and monthly calendars.
- Checklist completion, submission, approval, rejection, resubmission and local missed/skipped statuses.
- Household profiles, categories and ordered routines.
- Weekly allowances, transaction ledger, reward catalog and redemption requests.
- Local reminders, completion analytics, history and CSV exports.
- JSON backup inspection and transactional replacement.
- The original weekly routine tracker remains available in its own navigation section. It uses an isolated example-week document in the same SQLite database and does not synchronize its old task records with the new workspace.

## Data and security

The default seed uses generic example display names and chore content. No passwords, PINs, API keys, email addresses or account credentials are shipped. The application is a single-machine demonstration, not a production authentication system. Household roles are organizational labels; approvals do not require real user authentication.

SQLite files are created under the ignored `data/` directory. You can override the filename with the `CHORE_DB_PATH` environment variable. Do not commit database files or exports containing real personal information. All local APIs listen on the loopback interface only.

Deleting the local database resets the demo on the next launch. Export a backup first if you need to retain records. A restore replaces current records and requires explicit confirmation.

## Repository

- `src/`: React pages, components, hooks and styles.
- `server/`: Node HTTP API, SQLite migrations, repositories and reporting.
- `tests/`: automated recurrence, database and HTTP checks.
- `scripts/`: local development launcher and source-line reporting.

The original project was provided in sanitized form by the project owner. The expansion was AI-assisted. This is an independent local application and makes no claim about eligibility for any external evaluation program.

MIT licensed. See LICENSE.
