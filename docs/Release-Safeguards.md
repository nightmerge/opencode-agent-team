# Release safeguards

**Require a separate approval for each push, PR, hosting call, live database
operation and deployment.** A human reviews and merges each PR. The table
describes the intended workflow and common permission matches. It cannot
guarantee a prompt for every equivalent action.

## What happens when

| Action | Who | Approval |
|---|---|---|
| Edit ordinary application files, install packages, build and test | Orchestrator, builder | Usually none |
| Git commit, branch, fetch, pull, local merge or rebase | Orchestrator | Normally none; fetch and pull can contact remotes |
| Read and search files | All specialists | Subject to file rules below |
| Run tests and `git diff` | Builder and reviewer; database specialist for local database tests | Usually none; researcher has no shell |
| Push a feature branch | Orchestrator | **Ask** (Allow once) |
| Open a PR or comment on it (`gh`) | Orchestrator | **Ask** |
| `gh pr view`, `gh pr checks`, `gh run list` | Orchestrator | None |
| Create a GitHub repository for a new project | Orchestrator | **Ask** |
| Hosting or cloud CLIs and APIs, including reads (AWS, Railway, Vercel, Netlify, Fly, Supabase, Firebase, Terraform, kubectl, EAS, fastlane) | Orchestrator | **Ask** |
| Explicit loopback database clients, local Supabase start/stop | Orchestrator and database specialist | None for recognized forms |
| Remote or unclear database target, `prisma migrate deploy`, Supabase `db push` | Orchestrator | **Ask** |
| Publish or deploy (`npm publish`, `docker push`, `vercel --prod`, `eas update`, `npm run deploy`) | Orchestrator | **Ask**, after it states target, version, impact and rollback |
| Merge or approve a PR, auto-merge | Nobody but you | **Denied** |
| Explicit pushes to `main`/`master`, force-push, `--all`, `--mirror`, alias definitions | Orchestrator | **Denied** for recognized forms; a bare `git push` asks |
| Direct `read` or `edit` of matched secrets (`.env.example` is fine) | Nobody on the team | **Denied**; common explicit shell reads also blocked |
| Prisma migration reset | Orchestrator | **Ask**; specialists denied |
| Direct `read` of matching data paths (`.dump`, `.sqlite`, `.db`, `.csv`, `backups/`, `seeds/`) | `team-database` and `team-local` | **Denied** for other profiles except synthetic fixture CSVs |
| Direct `edit` of matched SQL, migrations, Prisma schemas and seed files | `team-database` | Orchestrator **asks**; builder **denied** |
| Edit global agent files or plugin | Orchestrator | **Denied** through edit tools; `opencode.json` asks |

## Everyday setup

Use `ls -la .env` to check existence. If missing, use `cp -n .env.example .env`
from the template directory. On macOS the copy can exit 1 when skipped.
Never retry without `-n`. The rules block common `cp` commands that overwrite
the file or copy a real `.env` to a different name.

## Database privacy

Only store synthetic CSVs in the project's `tests/fixtures/` tree. They are
visible to cloud roles and editable by the builder and orchestrator.
SQL Server files (`.bak`, `.bacpac`, `.mdf`, `.ldf`, `.ndf`, lower or upper
case) receive the same direct file restrictions as dumps.

Use `psql -h localhost` or `sqlcmd -S localhost` with the host first.
Check Docker is local before `docker exec db psql -h localhost` or
`docker compose exec db psql -h localhost`. A container name alone cannot
establish where a client connects. Ambiguous clients go to the orchestrator.
Loopback can forward to another server. Rules match command text only:
Docker contexts, configuration, connection strings, tunnels, arbitrary scripts
and effective migration destinations are not validated. For `prisma migrate dev`
and `dotnet ef database update`, verify the destination separately and request
approval for uncertainty. Neither command guarantees an automatic prompt.

### Client shortcuts

- `team-database` can use `createdb`, `dropdb`, `pg_dump` and `pg_restore`
  with `-h localhost` first, including inside local Docker. Only drop an
  explicitly disposable database without further confirmation. The rule
  checks the host text; it cannot tell a test database from a development one.
- Other supported forms include `psql postgres://localhost/app`,
  `sqlcmd -C -S localhost`, `bcp … -S localhost`, and `sqlpackage`
  export with `/SourceServerName:localhost` or import with
  `/TargetServerName:localhost` immediately after the action.
- The specialist can use `npx supabase start` and `supabase status`.
  Status can print credentials. Do not include its raw output in reports.
- Use a preconfigured password file or client environment. Never paste a
  password into a shell call, URI or prompt. Inline `PGPASSWORD=… psql`
  remains gated. Docker environment variables are visible to Docker admins.
- Remote or ambiguous forms go to the orchestrator for approval. EF Core
  `dotnet ef database drop` asks even for a local target, like Prisma reset.

### Migration wrapper — proposed, not built

Revisit after one or two weeks of normal work. Only wrap Prisma and EF Core
migrations. Maintain a per-project list of approved local PostgreSQL and SQL
Server endpoints and database names. Resolve the effective connections
including Prisma direct and shadow URLs; pass the same approved settings
to the tool. Omit credentials from commands, reports, errors and logs.
If any target is unknown, remote or cannot be pinned, stop and let the
orchestrator request approval. Keep destructive operations separately gated.
No privileged service or tunnel detection. Direct commands and custom
scripts can bypass a wrapper. Keep production connection strings off the Mac.

`team-database` uses Qwen4 for schemas, migrations, SQL, seeds and local tests.
`team-local` uses Muse for independent review. Both should report only sanitized
structure or counts. Their parent receives their reports. Permissions follow
the profile even after a model change. The check validates the `ollama`
provider for both roles; it does not prevent a misconfigured agent from running.

The orchestrator and four cloud specialist profiles deny direct reads and edits
of matched paths including `customers.csv` and `dump.sql`. Grep authorizes a
search expression, so it can return protected content. Terminal output and Git
diffs can expose records. Committing a seed file can publish every row even
when the PR text is clean. Neither a database file nor a local child switches
the whole project offline.

Keep real data out of the checkout. For sensitive work, isolate the environment
from external networks and credentials before starting a local session. Use
only local models throughout. Check staged changes and branch history before
any permitted push. Use synthetic fixtures for shared work.

## Approving

- Choose **Allow once**. **Allow always** saves a rule for the project that
  lets later pushes or deploys through without asking.
- One approval covers one action. A retry or rollback is a new action.
- Before a deployment the orchestrator states target, environment, version,
  impact, cost and rollback. If that is missing, reject and ask for it.

## What OpenCode cannot enforce

These rules match command names, file paths and URLs. They are a gate for
normal work, not a sandbox:

- A script an agent writes and runs (for example `node deploy.mjs` with a
  token) is not recognised as a deployment.
- Unknown MCP actions generally ask on the orchestrator. Shell defaults to
  allow for most roles. Unknown commands, wrappers and scripts can run without
  approval, even on roles described as read-only or offline.
- Build and Plan have none of these rules.

So the backstops live outside OpenCode:

1. **Branch protection on GitHub:** require a pull request and one human
   review for `main`, no bypass, no auto-merge. Example:
   [default branch ruleset](../examples/github/default-branch.ruleset.json).
2. **No automatic deployments:** turn off deploy-on-push and preview
   deployments you don't want on Railway, Vercel and similar. Deploy from a
   manual step, for example
   [manual release checkpoint](../examples/github/manual-release.yml.example)
   (it only prints the reviewed commit; it deploys nothing).
3. **Credentials:** keep production tokens out of your development shell and
   project folders. Use separate work and personal accounts.

The files in [examples/github/](../examples/github/) are optional. Installation
does not apply the ruleset or enable a GitHub Actions workflow.

## Checks

From the repository root:

- `node scripts/check-global.mjs`: no model calls. Tests loaded
  rules including package runners, wrapped Git commands and routine development.
- `node --test tests/guard.test.mjs`: the plugin's Ollama queue
  and watchdog.
- `node tests/live-team-test.mjs existing`: substitute `new` or
  `database` for the other scenarios. These use real model calls, fake `gh`
  and `--auto`. Use only synthetic data in an isolated environment. The checks
  cannot establish actual approvals, network isolation or absence of data
  from model requests.

## Rollback

Use the [restore instructions](OpenCode-Agent-Team-Setup.md#undo) with your
own pre-install backup. Preserve later edits and workplace policies. Restore
profiles and plugin files together, reload OpenCode, and check the active
agents. Restoring these files does not undo any external actions.
