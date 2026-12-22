# Contributing to PlayWise

Thanks for taking a look. Bug reports, small fixes and ideas are all welcome.

For anything larger than a small fix, please open an issue first so we can agree on the approach before you spend time on it.

## Setup

Follow [Run it locally](README.md#run-it-locally) in the README. You don't need a database or any API keys, because the app runs in demo mode without them.

Never commit a `.env` file or a real key. If you add a setting, put its name in `backend/.env.example` and describe it in `docs/ENVIRONMENT.md`.

## Making a change

1. Branch from `master`. Name the branch `feature/<name>` or `fix/<name>`.
2. Keep each pull request to one piece of work.
3. For logic and bug fixes, add a test that fails without your change.
4. Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org/) style, for example `fix(deals): keep alerts for games outside the catalog`.

If you change `backend/prisma/schema.prisma`, create a migration with `npm --prefix backend run db:migrate:new` against a local database and commit it.

## Checks

CI runs these on every pull request. Run them yourself first:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm --prefix backend test
npm --prefix backend run test:db
npm run test:e2e
```

## Opening the pull request

Say what changed, why, and how you checked it. Add a screenshot if it changes something on screen. Merging to `master` deploys the site, so CI has to pass first. Branches don't get a preview build, because Vercel's free plan limits how many builds a day it accepts.
