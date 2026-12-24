# OpenCode Agent Team · Setup guide

How to set up an OpenCode agent team on a Mac: one **orchestrator** that plans,
hands work to 6 specialists, reviews what comes back and opens a pull request,
next to OpenCode's own **Build** and **Plan** agents. It works for a brand-new
empty project and for an existing codebase.

The profiles use OpenCode V2 permissions. Model IDs are examples; check
availability, pricing and local capacity first. Why it is designed this way:
[OpenCode Agent Team Standard](OpenCode-Agent-Team-Standard.md). What is and is
not enforced: [Release safeguards](Release-Safeguards.md).

## What you get

```mermaid
flowchart TD
    lead("Orchestrator<br/>Leads · GPT-6.3 Astra")
    subgraph cloud["Cloud specialists"]
        architect("Architect<br/>Designs · Claude Opus")
        builder("Builder<br/>Codes · Claude Sonnet")
        reviewer("Reviewer<br/>Checks · Claude Opus")
        researcher("Researcher<br/>Web · GPT-6.3 Astra")
    end
    subgraph mac["Local specialists"]
        database("Database<br/>SQL, schemas · Qwen4")
        private("Local<br/>Private review · Muse")
    end
    lead --> cloud
    lead --> mac
    solo("Plan and Build<br/>Separate, no team rules · Muse")
    classDef local fill:#dcf5ee,stroke:#258574,color:#113e36
    classDef remote fill:#eeedfe,stroke:#534ab7,color:#26215c
    class lead,architect,builder,reviewer,researcher remote
    class database,private,solo local
```

Purple: cloud model by default. Green: runs on your Mac by default. You can
[switch models](#switching-models); each agent keeps its permissions.

| In the agent dropdown | Default model | What it does |
|---|---|---|
| **orchestrator** (default) | GPT-6.3 Astra (`openai/gpt-6.3-astra`) | Plans, delegates, reviews results, keeps `HANDOFF.md`, opens the pull request |
| **build** | Muse Glimmer 1.5 (`ollama/muse-glimmer-1.5:latest`) | OpenCode's own Build agent, no extra rules |
| **plan** | Muse Glimmer 1.5 | OpenCode's own Plan agent, no extra rules |

The orchestrator calls these specialists (they don't appear in the dropdown):

| Specialist | Standard model | Assignment | File edits | Intended commands |
|---|---|---|---|---|
| `team-architect` | Claude Opus (`claude-agent/opus`) | Architecture, data model, infrastructure, UX, release plans | No | Local, read-only use |
| `team-builder` | Claude Sonnet (`claude-agent/sonnet`) | Frontend, backend, config, tests, docs | Application files; database exclusions below | Builds and tests |
| `team-reviewer` | Claude Opus | Code, security and QA review | No | Tests, linters, `git diff` |
| `team-researcher` | GPT-6.3 Astra | Public web research | No | No |
| `team-database` | Qwen4 (`ollama/qwen4:35b-a3b`) | Schemas, migrations, SQL, seeds and data files | Yes | Local or disposable databases |
| `team-local` | Muse Glimmer 1.5 (`ollama/muse-glimmer-1.5:latest`) | Private analysis and independent database review | No | Local analysis |

All six specialists can read and search project files. Only the orchestrator
delegates, manages Git and requests approval for hosting operations. The
table describes assigned duties. Shell commands can exceed file-tool limits.

**Database routing applies to tasks, not entire projects.** A database file
does not switch the session to Ollama. The orchestrator should delegate database
implementation to `team-database` and review to `team-local`. Reports return to the parent session,
which may be in the cloud. Use synthetic fixtures and sanitized summaries.

The orchestrator and four non-local roles deny direct `read` and `edit` access to matched
data paths (including `.sqlite`, `.db`, `.csv`, `.xlsx`, `seeds/` and `backups/`).
This includes SQL Server `.bak`, `.bacpac`, `.mdf`, `.ldf` and `.ndf` files.
Reserve `tests/fixtures/` CSVs for synthetic data: cloud roles can read them
and authorized editors can change them. For setup, check `ls -la .env` and
use `cp -n .env.example .env` only when absent.
The builder's `edit` rules deny recognized database code such as `.sql` and
`.prisma`; the orchestrator asks unless a data rule denies the edit.
`dump.sql` is covered, but arbitrary SQL filenames may contain records.
Search, shell output, diffs, tests and Git uploads can expose records.
Review filenames first, then inspect only safe application diffs.

For local databases use `psql -h localhost`, `sqlcmd -S localhost` or
`docker exec db psql -h localhost` with a verified local Docker context.
The orchestrator and database specialist can also run `supabase start`
and `supabase stop`. Send remote or uncertain targets to the orchestrator
for approval. These patterns cannot verify tunnels, inherited settings,
custom scripts or the effective destination of EF Core and Prisma migrations.
For those, confirm the target separately or ask before proceeding.
`team-database` also supports `createdb`, `dropdb`, `pg_dump` and `pg_restore`
with `-h localhost` first, local `bcp` and `sqlpackage` import/export,
`sqlcmd -C -S localhost`, `npx supabase start` and `supabase status`.
Use preconfigured client credentials. Keep passwords and Supabase status
output out of reports. Common copies from `.env` are blocked. EF Core
`database drop` requires approval. A small Prisma/EF Core migration wrapper
is **proposed, not built**. See [client shortcuts](Release-Safeguards.md#client-shortcuts).
**For private data**, start with the isolation steps in rule 6.

## Optional skills

The [shared skills](../skills/README.md) give planning, implementation and
review a common standard for readable code, interface design and architecture.
Install any of them separately for one project or globally. Appendix A leaves
your skills unchanged.

## Switching models

Every agent, its default and its backup models on one page:
[Switching models and choosing agents](Switching-Models.md).

- **Orchestrator, Build, Plan:** use the `/models` picker.
- **Specialists:** open the agent file in `~/.config/opencode/agents/` (for
  example `team-builder.md`). Near the top is a marked `model:` line; change
  it and save. Use a plain `provider/model` ID from `opencode models`.
  For example, set `model: openai/gpt-6.2-sol` for the builder. Verify the
  loaded IDs with the check in step 4 before starting a new task.
  Reinstalling Appendix A overwrites installed model choices. Record them first.
- Keep `team-database` and `team-local` on an `ollama/` model; the check
  checks the provider, not where inference runs. Verify the model is installed
  locally and does not forward requests. Switching a model leaves that role's
  permissions unchanged. The table shows defaults; Appendix A installs the
  [profiles from this repository](../templates/agents/).

## How a task runs

```mermaid
flowchart TD
    prompt("You write a prompt<br/>Private data? Pick a local model first") --> assess("Orchestrator assesses the task<br/>Size · Type of work · Data used")
    assess --> small("Small task<br/>Orchestrator does it")
    assess --> app("App work<br/>Cloud specialists build")
    assess --> db("Database work<br/>Qwen4 builds locally")
    app --> opus("Claude Opus reviews<br/>Code, security, tests")
    db --> muse("Muse reviews locally<br/>Data loss, privacy")
    small --> check("Orchestrator checks the result<br/>Problems go back for fixing")
    opus --> check
    muse --> check
    check -->|No files changed| answer("Output: an answer")
    check -->|Code changed| approve("You approve the push,<br/>then the pull request")
    approve --> pr("Output: a pull request<br/>Changes, tests and risks explained")
    pr --> merge("You review and merge<br/>Deploying needs separate approval")
    classDef you fill:#dcf5ee,stroke:#258574,color:#113e36
    classDef agent fill:#eeedfe,stroke:#534ab7,color:#26215c
    classDef output fill:#f3f3f3,stroke:#727272,color:#2c2c2c
    class prompt,approve,merge you
    class assess,small,app,db,opus,muse,check agent
    class answer,pr output
```

Green: you decide. Purple: agents work. Grey: what you get.

This is the intended flow. The orchestrator follows it as instructions, so check
its work. Plan and Build skip it.

1. You give the orchestrator a brief, for example "Add a subscription page with
   tests", or "Start a new Expo app for tracking workouts".
2. It reads `AGENTS.md` and `HANDOFF.md`, plans, and delegates: design to the
   architect, application code to the builder, database work to the database
   specialist and general review to the reviewer.
3. `team-local` reviews database changes before they are committed or built on.
   The orchestrator checks all results, has findings fixed, and runs the tests.
   Look for the database review result in the PR.
4. It works on a new branch named after the change (for example
   `feat/subscription-page`, never with tool or model names) in the open project
   folder, without extra worktrees or copies unless you ask. It commits, pushes
   and opens a pull request with a detailed description.
5. You review the pull request on GitHub and merge it yourself.

A new empty folder gets `git init` first. The orchestrator asks before creating
a GitHub repository for it.

## Project documentation

Follow the existing project's conventions. For new projects, keep `README.md`,
`AGENTS.md` and `HANDOFF.md` at the root. Link only relevant guides from
the README. The [documentation standard](OpenCode-Agent-Team-Standard.md#project-documentation)
and global `AGENTS.md` in Appendix A describe the `docs/` layout.

The architect drafts major decisions. The builder and database specialist
update affected docs with their code. The reviewer checks application docs;
`team-local` checks database docs. The orchestrator checks for gaps before
finishing or opening the PR. These are instructions, with no extra approvals.

## The rules

1. **Routine local work** usually proceeds without prompts. The orchestrator
   can edit CI files and fetch Git refs without a prompt. Fetch and pull may
   contact the remote. External directories and OpenCode config can prompt.
2. **Require separate approvals** for pushing a branch, opening a PR, hosting
   calls (including reads), live databases, publishing, deploying and retries.
   The orchestrator can run `gh pr view`, `gh pr checks` and `gh run list`
   directly. Creating or commenting on a PR still requires approval.
   Choose **Allow once**. Deployment is allowed only after you approve that
   exact action. Destructive resets require separate approval. The orchestrator also asks before editing database schemas,
   migrations or SQL itself; normally it delegates them to `team-database`.
3. **Never.** Merging or approving PRs, auto-merge, pushing to `main` or
   `master`, force-pushing, reading or editing secrets, editing the team's own
   agent files and plugin.
4. **Models are defaults.** Pick any model for the orchestrator, Build or Plan
   with `/models`. A specialist's model is set in its file in
   `~/.config/opencode/agents/`.
5. **No automatic fallback.** When a model hits its limit, the orchestrator
   stops, says where it got to and suggests one: Astra, then Opus, then Muse.
   You switch with `/models`. For specialists: Opus, then Astra, then Muse;
   Sonnet, then Sol, then Qwen4. Change those in the agent file.
6. **Sensitive work.** Before the first prompt, isolate the workspace from
   external networks and live credentials. Select local Qwen4 or Muse and
   use only `team-database` and `team-local`. Keep records out of Git and
   reports. No automatic folder gate or network sandbox is included.
7. **Local model queue.** OpenCode sessions using the plugin share an Ollama
   slot. The watchdog attempts a macOS alert after five idle minutes.
   While a known child runs, it monitors that child and suppresses duplicate
   parent alerts. Reloading the plugin can lose existing parent links.
8. **Check costs.** Provider plans, quotas and model availability vary.
   The profiles do not enforce billing limits.

## Before you start

- **macOS:** choose local models that fit available memory at your context size.
- **OpenCode 2.6.6 or newer**, including the command line:
  [install it and connect your providers](#install-opencode-and-connect-providers).
- **Node.js 20 or newer** (`node --version`). Python 3 is only needed to
  regenerate profiles or the guide from the repository sources.
- **Git** with a public-safe commit identity, such as a GitHub noreply address.
- **GitHub CLI** for pull requests: `brew install gh`, then sign in yourself
  with `gh auth login` and check with `gh auth status`. Agents never sign in for
  you. Check the remote, default branch and push access. Without `gh` or
  access, request a local PR draft instead.
- **Ollama 0.40.25 or newer:** [install and check both local models](#set-up-ollama-for-muse-and-qwen4).
- **Providers:** [connect the ones you intend to use](#install-opencode-and-connect-providers). For the example
  OpenAI and Claude Agent profiles, check the models exist:

  ```bash
  opencode models | grep -E "gpt-6.3-astra|claude-agent/(opus|sonnet)"
  ```

  If one is missing on your account, put an equivalent in the `model:` line of
  the agent files.
- **At work:** check which AI providers and accounts your organisation allows
  for work code before using cloud models on it.

## Install OpenCode and connect providers

Already have OpenCode and your providers working? Skip to
[Ollama](#set-up-ollama-for-muse-and-qwen4).

1. **Install OpenCode.** With [Node.js](https://nodejs.org/) installed:

   ```bash
   npm install -g @opencode/cli
   opencode --version
   ```

   The [OpenCode docs](https://opencode.ai/docs/) list other install methods
   and the desktop app.
2. **Connect Claude.** Claude Agent runs Claude Code on your Mac and can use
   your Claude plan. Use 2.1.354 or newer for Opus 5.6 and Sonnet 5.6:

   ```bash
   npm install -g @anthropic-ai/claude-code@latest
   claude auth login
   ```

   Start `opencode`, run `/connect` and select **Claude Agent**.
3. **Connect OpenAI.** Run `/connect` again and select **OpenAI**. Sign in with
   a ChatGPT Plus or Pro plan, or use an API key, which is billed separately.
4. **Check each provider.** In a project without private data, pick one of its
   models with `/models` and send `Hello`.

Using something else? `/connect` lists other providers; see the
[provider docs](https://opencode.ai/docs/providers/). Then
[change the model](#switching-models) in the profiles that need it.

**Cloud providers are optional.** To run only on Ollama, change the `model:`
line in all five profiles that use cloud models: `orchestrator`,
`team-architect`, `team-builder`, `team-reviewer` and `team-researcher`.

Enter API keys only when OpenCode asks for them. Keep them out of chats,
project files and Git.

**New Claude model missing?** Update Claude Code, send a short message in a new
chat using a Claude model, then reopen `/models`. Sending the message can
refresh OpenCode's saved list.

## Set up Ollama for Muse and Qwen4

Muse Glimmer 1.5 is the default for Build, Plan and `team-local`. Qwen4
handles `team-database`. These downloads use roughly 54 GB of disk space
combined. Allow extra space for updates. Memory needs depend on context size.

### 1. Install and start Ollama

[Download Ollama for macOS](https://ollama.com/download/mac), drag it into
Applications and open it. Accept the prompt to install the command-line tool
if offered. Open a new Terminal window and check the local server:

```bash
ollama --version
curl -fsS http://127.0.0.1:11434/api/version
```

The second command should return a version in JSON. If the connection fails,
open Ollama. For a CLI-only installation, leave `ollama serve` running in a
separate terminal instead. Use one server at a time. The bundled plugin
expects the local server on port 11434. No cloud API key is needed for these
local models.

### 2. Download and test one model at a time

```bash
ollama pull muse-glimmer-1.5:latest
ollama pull qwen4:35b-a3b
ollama list
```

Confirm both tags appear. For an optional smoke test, ask each model a
short question. `ollama stop` frees memory and keeps the download on disk.
Only stop a model when no other session is using it.

```bash
ollama run muse-glimmer-1.5:latest "What is 2 + 2?"
ollama stop muse-glimmer-1.5:latest
ollama run qwen4:35b-a3b "What is 2 + 2?"
ollama stop qwen4:35b-a3b
```

If a tag cannot be found, check the spelling and update Ollama. Check
model availability before continuing with the example profiles.

### 3. Match the context size

The example config uses 65,536 tokens. If memory permits, set the Ollama
app's context length to 64K in Settings. Alternatively, quit the Mac app,
run `launchctl setenv OLLAMA_CONTEXT_LENGTH 65536` and reopen it. For a
CLI-only server, start it with `OLLAMA_CONTEXT_LENGTH=65536 ollama serve`.
Check `ollama ps` while a model is loaded. If memory is tight, use a smaller
context and match both `limit.context` values under `providers.ollama.models`
in `opencode.json` after installation. Keep `limit.output` below the context.

### 4. Verify OpenCode access

Follow the [installation steps](#steps) below, then run:

```bash
opencode models | grep -E '^ollama/(muse-glimmer-1[.]5:latest|qwen4:35b-a3b)$'
```

Expect **both** `ollama/muse-glimmer-1.5:latest` and `ollama/qwen4:35b-a3b`.
If either is missing, compare `ollama list` with the tags in the installed
config, check the server URL above and use `/reload` in OpenCode. Try Plan
with `/models` and a non-sensitive question. Switching the parent model
leaves specialist choices unchanged; see [Switching models](Switching-Models.md).

## Steps

1. **Back up** your current OpenCode settings, if you have any:

   ```bash
   [ -d ~/.config/opencode ] && cp -Rp ~/.config/opencode ~/.config/opencode-backup-$(date +%Y%m%d-%H%M%S)
   ```

2. **Upgrading?** Follow [Upgrading from an older version](#upgrading-from-an-older-version)
   before installing. **Install the files** after checking for conflicting agent names, existing
   permission policies and JSONC configuration. Preserve workplace restrictions.
   From the root of your downloaded repository, run the blocks in
   [Appendix A](#appendix-a--install-the-files) in order: config, global
   instructions, 7 agents, 3 plugin files and the check script.
3. **Reload.** OpenCode picks up config changes by itself; use `/reload` in an
   open session if the new agents don't appear.
4. **Run the check** from any folder. It makes no model calls:

   ```bash
   node ~/.config/opencode/team/check-global.mjs
   ```

   You should see the models in use and `Global: ... 6 specialists, ...
   permission checks ... passed`. A failure names the agent and rule that is
   wrong.
5. **Try it** in a test repository: ask the orchestrator for a small change.
   It should create a branch, delegate, run tests, ask to push, ask to open the
   PR, and stop for you to merge.

## Upgrading from an older version

After step 1, verify your backup. Record custom `model:` lines before reinstalling:
Appendix A overwrites agent files. This block lists the models and moves only
the ten retired profiles to a new folder outside the active config.

```bash
(
  cd ~/.config/opencode/agents || exit 1
  grep -H '^model:' ./*.md
  archive=$(mktemp -d "$HOME/.config/opencode-retired.XXXXXXXX") || exit 1
  echo "Retired profiles: $archive"
  for role in analysis architecture backend design devops frontend qa research review security; do
    file="team-$role.md"
    if [ -f "$file" ]; then mv "$file" "$archive/" || exit 1; fi
  done
)
```

The config merge preserves old rules. Show the user these sections locally
before editing. For JSONC, inspect them in an editor and merge by hand.

```bash
node -e 'const c = require(process.env.HOME + "/.config/opencode/opencode.json")
for (const key of ["agents", "permissions", "policies"])
  if (key in c) console.log(key, JSON.stringify(c[key], null, 2))'
```

- Ask which old team entries to remove from `agents`. Only after agreement,
  remove those entries by hand. Check reused names such as `team-local` and
  `team-database` too. Keep unrelated agents.
- The checker expects no global `permissions` or `policies`. Ask separately
  before changing either. Keep required workplace rules even if the check fails.
- Continue with Appendix A. Merge existing `AGENTS.md` by hand, reapply your
  custom models, run `/reload`, then run `node ~/.config/opencode/team/check-global.mjs`.

## Day to day

- **Starting work:** open the project, stay on **orchestrator**, describe the
  task. For a new idea, open an empty folder and describe the app.
- **Approvals:** check the target and scope of every request. Choose
  **Allow once**; **Allow always** would let later pushes or deploys through
  without asking.
- **A model hits its limit:** pick another with `/models` and say "continue".
- **Without the team:** switch the dropdown to **build** or **plan**; they work
  like plain OpenCode with any model and none of these rules.
- **Local requests seem to hang:** check `ollama ps`. The plugin waits up to
  10 minutes for the slot and compatible model, allows 5 minutes for response
  headers and cancels a response stream after 15 minutes.

## Database questions and changes

- **Questions or SQL queries:** choose **Plan** with local **Muse** or **Qwen4**.
  Ask it to draft or explain the SQL without executing it. Review the query
  and run it yourself. **Plan has none of the team's database rules.**
- **File changes:** choose **orchestrator** for schemas, migrations and code.
  For a private project, select a local model before the first prompt and
  restrict delegation to `team-database` and `team-local`.

### Local logins

Use throwaway local passwords only. Set them up yourself outside chat.

**PostgreSQL:** On the machine running `psql`, run `touch ~/.pgpass` and
`chmod 600 ~/.pgpass`. In a local editor, add a line matching your connection,
for example `localhost:5432:demo:demo_user:REPLACE_ME`. Replace the last field
with the disposable password. Test with `psql -h localhost -U demo_user -d demo`.
For `docker exec`, the client uses the container user's home directory.

**SQL Server in Docker:** In a local terminal on the Mac, run
`read -s SQLCMDPASSWORD` and enter the disposable login password. Then run
`export SQLCMDPASSWORD` and pass it to the client for one execution:

```bash
docker exec -e SQLCMDPASSWORD db /opt/mssql-tools18/bin/sqlcmd -C -S 127.0.0.1 -U sa -Q 'SELECT 1'
unset SQLCMDPASSWORD
```

Replace `db` and `sa` with your local container and login. This supplies the
client password for that command only. It does not set the server password.

**For `team-database`:** When creating a new disposable local SQL Server
container, set both variables in the container. In your own terminal, enter a
unique throwaway password at the hidden prompt. Never put it in chat or Git.
Use this Developer image only if you accept Microsoft's license terms.

```bash
(
  printf 'Throwaway SQL Server password: '
  read -rs MSSQL_SA_PASSWORD || exit 1
  echo
  export MSSQL_SA_PASSWORD
  export SQLCMDPASSWORD="$MSSQL_SA_PASSWORD"
  docker run -d --rm --name db --platform linux/amd64 --network none -e ACCEPT_EULA=Y -e MSSQL_PID=Developer -e MSSQL_SA_PASSWORD -e SQLCMDPASSWORD mcr.microsoft.com/mssql/server:2022-latest
)
```

Once SQL Server is ready, `team-database` can run this without a password argument:

```bash
docker exec db /opt/mssql-tools18/bin/sqlcmd -C -S 127.0.0.1 -U sa -Q 'SELECT 1'
```

The subshell clears the terminal variables on exit. The container retains
them for `docker exec`; anyone with Docker access can inspect them. This
example has no external network or persistent storage. `docker stop db`
removes the container and its data.

## Undo

Restore your backup:

```bash
mv ~/.config/opencode ~/.config/opencode-team-removed
cp -Rp ~/.config/opencode-backup-YYYYMMDD-HHMMSS ~/.config/opencode
```

For selective rollback compare with the backup. Restore only overwritten files
and config entries (including both Ollama entries). Remove only files introduced
by this installation. Preserve unrelated agents, instructions and later changes.

## Limits

- **Not a sandbox.** The rules are OpenCode permissions plus one plugin. A
  script an agent writes and runs can still reach the network. Keep production
  credentials out of your development shell.
- **The real merge gate is GitHub.** Turn on branch protection with required
  review on the default branch (see the [example ruleset](../examples/github/default-branch.ruleset.json)) and keep
  automatic deployments off on your hosting platforms.
- **Platform:** the notification example uses macOS. Validate other platforms separately.

## Appendix A · Install the files

Review the templates first. Run the blocks from the repository root in
one terminal session. Choose one config option. The profile and plugin
copies replace files of the same name.

### Folders

```bash
team_source="$PWD"
mkdir -p ~/.config/opencode/agents ~/.config/opencode/plugins/team-guard ~/.config/opencode/team
```

### Global config: `~/.config/opencode/opencode.json`

If you **have no** `opencode.json` yet, write this one:

```bash
cat > ~/.config/opencode/opencode.json <<'OPENCODE_TEAM_EOF'
{
  "$schema": "https://opencode.ai/config.json",
  "default_agent": "orchestrator",
  "model": "ollama/muse-glimmer-1.5:latest",
  "providers": {
    "ollama": {
      "models": {
        "qwen4:35b-a3b": {
          "name": "Qwen4 35B",
          "limit": {
            "context": 65536,
            "output": 16384
          }
        },
        "muse-glimmer-1.5:latest": {
          "name": "Muse Glimmer 1.5",
          "limit": {
            "context": 65536,
            "output": 16384
          }
        }
      }
    }
  }
}
OPENCODE_TEAM_EOF
```

If you **already have** one, merge instead. This keeps your settings and adds or replaces only `default_agent`, `model` and the two local model entries:

```bash
cd ~/.config/opencode && cp -p opencode.json opencode.json.bak-$(date +%Y%m%d-%H%M%S) && node -e '
const fs = require("fs")
const c = JSON.parse(fs.readFileSync("opencode.json", "utf8"))
const m = {"qwen4:35b-a3b": {"name": "Qwen4 35B", "limit": {"context": 65536, "output": 16384}}, "muse-glimmer-1.5:latest": {"name": "Muse Glimmer 1.5", "limit": {"context": 65536, "output": 16384}}}
c.default_agent = "orchestrator"
c.model = "ollama/muse-glimmer-1.5:latest"
c.providers ??= {}
c.providers.ollama ??= {}
c.providers.ollama.models = { ...(c.providers.ollama.models ?? {}), ...m }
fs.writeFileSync("opencode.json", JSON.stringify(c, null, 2) + "\n")
console.log("merged")'
```

### Global instructions: `~/.config/opencode/AGENTS.md`

General working habits for every agent (read `AGENTS.md` and `HANDOFF.md` first, ask before deleting, check once, leave a short handoff). This block only writes the file if you don't have one; otherwise merge it by hand.

```bash
[ -e ~/.config/opencode/AGENTS.md ] || cat > ~/.config/opencode/AGENTS.md <<'OPENCODE_TEAM_EOF'
# Project working agreements

Follow the project's own instructions and the user's task. Check `AGENTS.md`
and `HANDOFF.md` if present. Read only what the task needs.

## Work and verification

- Keep changes focused. Ask before expanding scope or taking irreversible actions.
- Verify changed behavior with a focused test. Inspect rendered results for UI work.
- Keep secrets and private records out of code, prompts, reports and Git.

## Documentation

Respect the existing layout. For new projects keep `README.md`, `AGENTS.md`
and `HANDOFF.md` at the root. Link relevant guides from the README.
Create topics under `docs/` only when useful: `architecture.md`, `database.md`,
`api.md`, `development.md`, `deployment.md`, `security.md`, `troubleshooting.md`
and `decisions/` for major choices and their rationale.

Update affected documentation in the same branch and PR as the code. Document
public interfaces and explain non-obvious choices near the code. Check examples
and links. Prefer links to repeated explanations.

## Finish

After code changes the orchestrator creates a short `AGENTS.md` if missing
(file map, run and test commands) and replaces `HANDOFF.md` with fewer than
30 lines covering completed work, next steps and unverified items. For
questions alone, leave files unchanged. Report changes and verification gaps.
OPENCODE_TEAM_EOF
```

### Agents: `~/.config/opencode/agents/`

The permission lists are generated by [the profile generator](../scripts/build-profiles.py); edit that script rather than the lists by hand.

```bash
cp "$team_source/templates/agents/orchestrator.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-architect.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-builder.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-database.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-local.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-researcher.md" ~/.config/opencode/agents/
cp "$team_source/templates/agents/team-reviewer.md" ~/.config/opencode/agents/
```

### Plugin: `~/.config/opencode/plugins/team-guard/`

OpenCode loads every folder in `plugins/` by itself; there is nothing to register.

```bash
cp "$team_source/templates/plugins/team-guard/index.ts" ~/.config/opencode/plugins/team-guard/
cp "$team_source/templates/plugins/team-guard/queue.mjs" ~/.config/opencode/plugins/team-guard/
cp "$team_source/templates/plugins/team-guard/watch.mjs" ~/.config/opencode/plugins/team-guard/
```

### Check script

```bash
cp "$team_source/scripts/check-global.mjs" ~/.config/opencode/team/
```

Return to [steps 3 and 4](#steps) to reload and verify the installation.
