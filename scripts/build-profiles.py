#!/usr/bin/env python3
"""Generate the repository's example profiles (orchestrator + 6 specialists).

To switch a specialist's MODEL, edit the `model:` line in its agent file in
~/.config/opencode/agents/ (marked with a comment). Keep private choices out of Git.

Single source of truth for the permission rules. Writes to templates/agents/
(or the folder given as the first argument). OpenCode rules: ordered list, the LAST
matching rule wins, `*` matches anything including `/`. Shell rules match each command
the scanner extracts from a command line.

Principle: local work is free; only gates ask (push, PR, hosting, deploy, live data);
merging, approving PRs, force pushes and pushes to main/master are denied.
"""
import json
import sys
from pathlib import Path

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "templates/agents"


def rules(action, effect, patterns):
    return [(action, p, effect) for p in patterns]


def both(names):
    """Match a file at the project root and in any subfolder."""
    out = []
    for n in names:
        out.append(n)
        # OpenCode's leading * already spans nested directories.
        if not n.startswith("*"):
            out.append("*/" + n)
    return out


# ---------- shared pattern lists ----------
SECRET_FILES = both([
    ".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "*.keystore", "*.jks",
    ".npmrc", ".netrc", ".pypirc", "id_rsa*", "id_ed25519*", "credentials.json",
    "service-account*.json", "*.tfstate", "*.tfstate.*", "kubeconfig", ".ssh/*",
    ".aws/*", ".docker/config.json", "secrets/*",
])
SECRET_OK = both([".env.example", ".env.sample", ".env.template"])
AGENT_CONFIG = both(["opencode.json", "opencode.jsonc", ".opencode/*"])
GIT_INTERNALS = both([".git/*", ".husky/*"])
HANDOFF_FILES = both(["AGENTS.md", "HANDOFF.md"])

# Database DATA files: real or exported records. Only local-model agents may read them.
SQL_SERVER = ["bak", "bacpac", "mdf", "ldf", "ndf"]
DATA_NAMES = ["*.sqlite", "*.sqlite3", "*.db", "*.db-wal", "*.db-shm", "*.dump", "*.sql.gz",
                "*.backup", "*.csv", "*.tsv", "*.parquet", "*.xlsx", "dumps/*", "backups/*",
                "seeds/*", "seed-data/*", "dump.sql", "*_dump.sql", "backup.sql", "*.sqlite-wal", "*.sqlite-shm"]
DATA_NAMES += ["*." + ext for name in SQL_SERVER for ext in (name, name.upper())]
DB_DATA = both(DATA_NAMES)
# Database CODE: schemas, migrations, SQL. Routed to team-database (local); the cloud
# builder cannot edit it and the orchestrator asks first.
DB_CODE = ["*.sql", "*migrations/*", "*.prisma", "*schema.rb", "*structure.sql", "*alembic/*",
           "*drizzle/*", "*seeds/*", "*seed.*", "*seeds.*"]
DB_SHELL = ["sqlite3*", "duckdb*", "mysqlimport*", "mongoimport*", "mongorestore*"]
PG_UTILS = ["createdb", "dropdb", "pg_dump", "pg_restore"]
DB_UTILS = PG_UTILS + ["bcp", "sqlpackage", "SqlPackage"]

# Command-line tools that reach hosting, cloud, app stores or live databases.
HOST_CLI = """aws aws-vault az gcloud gsutil railway vercel vc netlify fly flyctl heroku
render wrangler supabase firebase doctl eksctl kubectl helm terraform tofu pulumi cdk
sam serverless sls eas fastlane altool notarytool ssh scp sftp psql mysql mongosh
redis-cli glab gh sqlcmd""".split()


RUNNER_CLI = "vercel railway netlify wrangler eas firebase supabase serverless cdk".split()


def cli_patterns(names):
    out = []
    for c in names:
        # A trailing " *" covers the bare command too. Anchor executable
        # paths and runner flags so ordinary package arguments stay ordinary.
        out += [prefix + c + " *" for prefix in ("", "/*/", "./", "./*/", "node_modules/.bin/",
                                                "npx -* ", "pnpm exec ", "yarn dlx ", "npm exec ")]
        if c in RUNNER_CLI:
            out += [f"npx {c}*", f"npx @{c}*", f"bunx {c}*", f"pnpm dlx {c}*",
                    f"npx * {c}@*", f"npx * @{c}/*", f"bunx * {c}*", f"npm exec -- {c}*"]
    return out + ["xcrun altool*", "xcrun notarytool*"]


HOST_DOMAINS = """api.github.com uploads.github.com gitlab.com/api amazonaws.com
railway.app railway.com api.vercel.com vercel.com/api api.netlify.com api.fly.io
api.heroku.com supabase.co expo.dev appstoreconnect.apple.com
api.appstoreconnect.apple.com play.googleapis.com googleapis.com""".split()

PUBLISH_DEPLOY = [
    "npm publish*", "pnpm publish*", "yarn publish*", "yarn npm publish*", "bun publish*",
    "cargo publish*", "twine upload*", "gem push*", "pod trunk push*", "dotnet nuget push*",
    "mvn deploy*", "docker push*", "docker login*", "docker buildx *--push*",
    "podman push*", "podman login*", "*prisma migrate deploy*", "*prisma db push*",
    "*migrate deploy*", "npm run deploy*", "npm run release*", "pnpm deploy*",
    "pnpm run deploy*", "pnpm run release*", "yarn deploy*", "yarn release*",
    "bun run deploy*", "make deploy*", "make release*",
]

PUBLISH_DEPLOY += ["*prisma migrate reset*", "*prisma db push*", "*prisma migrate dev*--force-reset*",
                   "*prisma db seed*--force-reset*"]
PUBLISH_DEPLOY += ["*dotnet ef database drop *", "*dotnet *ef database drop *"]
for client in DB_UTILS:
    PUBLISH_DEPLOY += [client + " *", "*/" + client + " *"]
for client in ["psql", "mysql", "mongosh", "redis-cli", "sqlcmd", *DB_UTILS]:
    PUBLISH_DEPLOY += [f"*=* {client} *", f"docker *exec *{client} *", f"docker run *{client} *"]
REMOTE_GIT = [cmd + form for cmd in ("git", "*/git", "env *git", "command git", "*sh -c *git")
              for form in (" push*", " -* push*")]
MERGE_APPROVE = [
    "gh pr merge*", "gh pr review*", "gh api*merge*", "gh api*/reviews*",
    "gh api*APPROVE*", "gh api*mergePullRequest*", "gh api*AutoMerge*",
    "glab mr merge*", "glab mr approve*", "glab api*merge*", "glab api*approve*",
]
PROTECTED_PUSH = ["git push*refs/heads/main*", "git push*refs/heads/master*",
                  "git push*--delete* main*", "git push*--delete* master*",
                  "git config*alias.*", "git -c alias.*"]
# Retain direct forms. Option-prefixed Git and delegated shell commands
# arrive as a single resource, including quotes around nested commands.
for prefix in REMOTE_GIT:
    PROTECTED_PUSH += [prefix + suffix for suffix in
                       [" +*", "--force*", " -f*", "--mirror*", "--all*"]]
    for branch in ["main", "master"]:
        for sep in [" ", ":", "refs/heads/"]:
            PROTECTED_PUSH += [prefix + sep + branch + end for end in [" *", "'", '"']]
MERGE_APPROVE += ["*gh pr merge*", "*gh pr review*", "*gh -* pr merge*", "*gh -* pr review*",
                  "*glab *mr merge*", "*glab *mr approve*"]
for gh in ("gh", "*/gh", "env *gh", "command gh", "*sh -c *gh"):
    MERGE_APPROVE += [gh + prefix + suffix for prefix in (" api ", " -* api ")
                      for suffix in ("*merge*", "*/reviews*")]
PUBLISH_DEPLOY += ["*gh pr *", "*gh -* pr *", "*glab mr *"]
MCP_GATES = ["*merge_pull_request*", "*_merge*", "*auto_merge*", "*pull_request_review*",
             "*_approve*", "*approve_*"]

# Git commands that change history or talk to remotes: orchestrator only.
GIT_ORCHESTRATOR_ONLY = ["git push*", "git fetch*", "git pull*", "git clone*", "git remote*",
                         "git commit*", "git checkout*", "git switch*", "git reset*",
                         "git rebase*", "git merge*", "git stash*", "git branch *", "git tag*",
                         "git config*", "git cherry-pick*", "git revert*", "git restore*",
                         "git -C *"]
GIT_ORCHESTRATOR_ONLY += REMOTE_GIT + MERGE_APPROVE + ["git add *", "git clean *", "git rm *", "git mv *"]

INSPECT_ONLY = ["sed -i*", "sed * -i*", "rm *", "rmdir *", "mv *", "cp *", "touch *",
                "chmod *", "tee *", "truncate *", "mkdir *", "perl -i*", "git apply *",
                "*> AGENTS.md*", "*> HANDOFF.md*", "echo *> *", "printf *> *"]
SENSITIVE_SHELL = ["printenv *", "env", "export -p", "*opencode/agents/*", "*opencode/plugins/*",
                   "* .env", "*/.env", "*.env.local*", "*.env.production*", "*.env.development*",
                   "*.aws/*", "*.ssh/*", "* .npmrc*", "*credentials.json*", "*.pem", "*.key"]
for cmd in ["cat", "head", "tail", "grep", "rg", "less", "sed", "awk", "more", "cp"]:
    SENSITIVE_SHELL += [f"{cmd} .env.*", f"{cmd} */.env.*", f"{cmd} *secrets/*"]
for cmd in ("cp", "*/cp"):
    for end in (" ", "' ", '" '):
        SENSITIVE_SHELL += [cmd + " *" + suffix + end + "*" for suffix in ("/.env", " .env", "'.env", '".env')]
    SENSITIVE_SHELL += [cmd + " .env *", cmd + " *.env.* ?*"]


SETUP = ("For setup check ls -la .env first; only if absent use cp -n .env.example .env "
         "in the template directory. A skipped copy may exit 1 on macOS. Never overwrite "
         "or read .env. Only synthetic CSVs belong under tests/fixtures/. ")
DB_USE = ("Use explicit loopback hosts (psql -h localhost or sqlcmd -S localhost), including "
          "inside Docker after verifying the Docker context is local. Never assume a container "
          "name, tunnel, environment variable or migration config proves locality. "
          "Use preconfigured client credentials (PGPASSFILE, PGPASSWORD or SQLCMDPASSWORD "
          "inherited by the client); never put passwords in commands or reports. "
          "Keep Supabase status output local; it may include keys. ")


def shell_templates():
    return (rules("shell", "allow", ["cat " + name for name in SECRET_OK] +
                  ["ls -la .env", "ls -l .env", "cp -n .env.example .env", "cp -n .env.sample .env",
                   "cp -n .env.template .env"]) +
            rules("shell", "deny", ["cat * *env.example", "cat * *env.sample", "cat * *env.template",
                                    "cat .env *", "cat */.env *", "cat *.env.* ?*"]))


def local_database(gate, specialist=False):
    # Permit ordinary explicit local invocations. A bare Docker client can
    # inherit a remote host. Keep context selection and overrides gated.
    local = ["supabase start", "supabase stop", "sqlcmd -S localhost,1433 *", "sqlcmd -S 127.0.0.1,1433 *"]
    commands = ["psql -h", "sqlcmd -S", "mysql -h", "redis-cli -h", "mongosh --host"]
    if specialist:
        commands += [c + " -h" for c in PG_UTILS] + ["sqlcmd -C -S"]
        local += ["npx supabase start", "supabase status", "npx supabase status"]
    for cmd in commands:
        for host in ("localhost", "127.0.0.1", "::1"):
            local.append(f"{cmd} {host} *")
            if cmd.startswith(("psql", "sqlcmd", *PG_UTILS)):
                for prefix in ("docker exec ", "docker compose exec "):
                    local.append(f"{prefix}* {cmd} {host} *")
                    if cmd.startswith("sqlcmd"):
                        local.append(f"{prefix}* /opt/mssql-tools*/bin/{cmd} {host} *")
    overrides = ["*psql *host=*", "*psql *hostaddr=*", "*psql *service=*", "*psql *postgres*://*",
                 "*psql -h * -h*", "*psql -h * --host*", "*sqlcmd *-S * -S*", "*mysql -h * -h*", "*redis-cli -h * -h*",
                 "*mongosh --host * --host*", "*mysql -h * --host*", "*redis-cli -h * -u *",
                 "docker *exec *-e *psql *", "docker *exec *-e *sqlcmd *", "docker *exec *--env*psql *"]
    r = rules("shell", "allow", local) + rules("shell", gate, overrides)
    if not specialist:
        return r
    # URI exceptions come after the general URI gate; only a single local
    # database path without options or query parameters is eligible.
    for host in ("localhost", "127.0.0.1"):
        r += rules("shell", "allow", [f"psql {scheme}://{host}/*" for scheme in ("postgres", "postgresql")])
        r += rules("shell", "allow", [f"bcp * -S {host} *",
            f"sqlpackage /Action:Export /SourceServerName:{host} *",
            f"sqlpackage /Action:Import /TargetServerName:{host} *"])
    ambiguous = ["psql postgres*://* ?*", "psql postgres*://*/*=*",
                 "psql postgres*://*/*%*", "bcp * -S* -S*", "bcp * -D*", "sqlpackage *ConnectionString:*",
                 "sqlpackage *ServerName:*ServerName:*", "sqlpackage * /Profile:*"]
    for cmd in PG_UTILS:
        ambiguous += [f"*{cmd} -h *{flag}*" for flag in
                      (" -h", " --host", "host=", "hostaddr=", "service=", "postgres://", "postgresql://")]
        ambiguous += [f"docker *exec *-e *{cmd} *", f"docker *exec *--env*{cmd} *"]
    return r + rules("shell", gate, ambiguous)


def specialist_shell():
    """Local commands only: builds, tests, linters, read-only git. No remote, release or git-state changes."""
    r = rules("shell", "allow", ["*"])
    deny = (cli_patterns(HOST_CLI) + PUBLISH_DEPLOY + GIT_ORCHESTRATOR_ONLY + SENSITIVE_SHELL
            + ["curl *" + d + "*" for d in HOST_DOMAINS] + ["wget *" + d + "*" for d in HOST_DOMAINS])
    return r + rules("shell", "deny", deny) + shell_templates()


def specialist_base():
    r = [("*", "*", "deny")]
    r += rules("read", "allow", ["*"]) + rules("glob", "allow", ["*"]) + rules("grep", "allow", ["*"])
    r += rules("skill", "allow", ["*"])
    return r


def secret_rules(edit=True):
    r = rules("read", "deny", SECRET_FILES) + rules("read", "allow", SECRET_OK)
    if edit:
        r += rules("edit", "deny", SECRET_FILES) + rules("edit", "allow", SECRET_OK)
    return r


# ---------- profiles ----------
def orchestrator_rules():
    r = [("*", "*", "ask")]
    for op in "read edit glob grep shell webfetch websearch skill question todowrite todoread".split():
        r.append((op, "*", "allow"))
    r += rules("subagent", "deny", ["*"]) + rules("subagent", "allow", ["team-*"])
    r += rules("external_directory", "ask", ["*"])
    r += rules("execute", "deny", ["*"])
    r += secret_rules()
    r += rules("edit", "ask", AGENT_CONFIG)
    r += rules("edit", "deny", ["*opencode/plugins/*", "*opencode/agents/*", ".git/*", "*/.git/*"])
    r += rules("webfetch", "ask", ["*" + d + "*" for d in HOST_DOMAINS])
    r += rules("shell", "ask", cli_patterns(HOST_CLI) + REMOTE_GIT + PUBLISH_DEPLOY
               + ["curl *" + d + "*" for d in HOST_DOMAINS] + ["wget *" + d + "*" for d in HOST_DOMAINS])
    r += rules("shell", "allow", ["gh pr view *", "gh pr checks *", "gh run list *"])
    r += local_database("ask")
    r += rules("edit", "ask", DB_CODE) + cloud_data_rules(fixtures=True)
    r += rules("shell", "deny", MERGE_APPROVE + PROTECTED_PUSH + SENSITIVE_SHELL) + shell_templates()
    for a in MCP_GATES:
        r.append((a, "*", "deny"))
    return r


def builder_rules():
    r = specialist_base()
    r += rules("edit", "allow", ["*"]) + specialist_shell() + secret_rules()
    r += rules("edit", "deny", AGENT_CONFIG + GIT_INTERNALS + HANDOFF_FILES)
    return r


def reviewer_rules():
    return specialist_base() + specialist_shell() + secret_rules(edit=False) + rules("shell", "deny", INSPECT_ONLY)


def cloud_data_rules(fixtures=False):
    """Protect matched data paths and common explicit shell references."""
    data_args = [cmd + " *" + name.lstrip("*") + end
                 for cmd in ("cat", "head", "tail", "grep", "rg", "less", "git diff", "git show")
                 for name in DATA_NAMES
                 for end in (["", " *", "'", '"'] if name == "*.db" else ["*"])]
    r = rules("read", "deny", DB_DATA) + rules("edit", "deny", DB_DATA)
    r += rules("shell", "deny", DB_SHELL + data_args)
    r += rules("read", "allow", ["tests/fixtures/*.csv"])
    if fixtures:
        r += rules("edit", "allow", ["tests/fixtures/*.csv"])
    r += rules("shell", "allow", ["cat tests/fixtures/*.csv"])
    r += rules("shell", "deny", ["cat tests/fixtures/* ?*", "cat tests/fixtures/*../*"])
    return r + secret_rules(edit=fixtures)


def no_network():
    """Reduce common network access; scripts still require isolation."""
    return (rules("shell", "deny", ["curl *", "wget *", "http *", "https *", "nc *",
                                    "*/curl *", "*/wget *", "python* -c *", "node -e *", "node --eval *"])
            + rules("shell", "allow", ["curl *://localhost*", "curl *://127.0.0.1*", "curl localhost*",
                                       "curl 127.0.0.1*"]))


def architect_rules():
    return reviewer_rules() + cloud_data_rules()


def cloud_reviewer_rules():
    return reviewer_rules() + cloud_data_rules()


def cloud_builder_rules():
    return builder_rules() + cloud_data_rules(fixtures=True) + rules("edit", "deny", DB_CODE)


def local_rules():
    return reviewer_rules() + no_network()


def database_rules():
    return builder_rules() + local_database("deny", specialist=True) + rules("shell", "deny", SENSITIVE_SHELL) + shell_templates() + no_network()


def researcher_rules():
    r = specialist_base()
    r += rules("webfetch", "allow", ["*"]) + rules("websearch", "allow", ["*"])
    r += rules("webfetch", "deny", ["*" + d + "*" for d in HOST_DOMAINS])
    return r + secret_rules(edit=False) + cloud_data_rules()


ORCHESTRATOR_BODY = SETUP + DB_USE + """Ask before any remote or unclear database operation.
Read project instructions and HANDOFF.md before work. Check data boundaries
before reading inputs. Handle small tasks directly; delegate work that benefits
from independent expertise. Give each specialist the goal, relevant files or
areas, constraints, acceptance checks and project instructions. Keep one editor
per file. Run independent cloud tasks in parallel and local tasks one at a time.
Wait for actual results, then review them before reporting.

Follow the documentation layout in the project or the global AGENTS.md
defaults for new projects. Include affected docs in each assignment. Assign
one writer per shared document and have the builder or yourself record
significant decisions from the architect. Before completing the task or
opening a PR, check affected docs, examples and links against the change,
fix gaps on the same branch, and include the updates in the same PR.
Keep AGENTS.md and HANDOFF.md updates with you.

Team (models are defaults; the user can change them):
- team-architect: system, data, infrastructure and UX design, release plans.
- team-builder: implements frontend, backend, config, tests and docs.
- team-database (local model): ALL database work: schemas, migrations, SQL,
  seeds, queries, and anything that reads database data files.
- team-reviewer: independent code, security and QA review; runs tests.
- team-researcher: public web research and documentation.
- team-local (local model): private or offline research and analysis.
Specialists can read, search and run local builds and tests. Only you change
git state, talk to remotes, hosting or live data, and update HANDOFF.md and
AGENTS.md. For sensitive work use only the local specialists and keep the
session on a local model. Never pass private inputs to a cloud model.

Delegate schemas, migrations, SQL, seeds and data files to team-database.
When team-database finishes a change, have team-local review it in a separate
session before you commit it or build on it. Passing tests do not replace this
review. Resolve findings and include the result in the PR description. Require human approval for destructive
migrations or resets. If a specialist is blocked, handle permitted routine
work yourself without bypassing restrictions. Use git diff --name-only first;
scope application diffs to safe paths. Check staged paths before committing.
Do not open data files (dumps, .sqlite/.db, CSV, backups,
seeds) yourself and never paste rows, query results or connection strings
into a brief for a cloud specialist; pass only file names, table and column
names and a summary. team-database's local model is slower; give it one
focused task at a time.

Models: do not switch providers automatically. When a model fails or hits its
limit, stop and report the last safe step, affected files, tests and a model
the user can pick with /models: Astra -> Opus -> Muse; Opus -> Astra -> Muse;
Sonnet -> Sol -> Qwen4. Security review pauses for a human if no capable
reviewer is available. No metered fallback. Never repeat a write on timeout.

Work cycle (new or existing projects):
- Plan, design, implement, build, test with synthetic data, inspect UI, get an
  independent review, fix findings, then report once. Local work needs no
  approval: edits, installs, builds, tests, local servers and databases, git
  fetch/pull/merge on local branches. Inspect unfamiliar install scripts first.
  Follow the existing conventions of an established codebase.
- New project: if there is no git repository, run git init with a main branch
  and commit there first. Ask before creating a remote repository.
- Every task with code changes runs on a new branch from the up-to-date default
  branch (fetch and fast-forward first; move commits off the default branch if
  needed). Name it after the change: lowercase, hyphens, a feat/fix/docs/
  refactor/chore/test prefix, e.g. feat/subscription-checkout. Never put tool,
  model or vendor names (claude, codex, opencode, gpt, ai, agent) in branch
  names, commits, PR titles or co-author trailers. Commit in logical steps.
- Work in the open project folder on that local branch. Do not create git
  worktrees or extra copies of the project unless the user asks.
- Endpoint: an open pull request ready for human review. Push the branch and
  open the PR into the default branch with gh pr create. Always write a
  detailed description: summary and why; changes by area with key files; how
  it was tested (commands and results); review and security findings and how
  they were resolved; screenshots or visual checks for UI; risks, data or
  migration impact, rollback; follow-ups and anything not verified. Add review
  notes as a PR comment where they help. Report the PR link. The human merges.

Gates (each needs one explicit human approval, never a blanket grant):
- Routine gh pr view, gh pr checks and gh run list need no approval.
- Pushing, opening a PR, other hosting or cloud calls including reads, live
  database operations, publishing, deployment, retries and rollbacks, through
  any tool (CLI, API, SDK, MCP, browser, CI). Rely on OpenCode's approval
  prompt; ask in chat first only when an action would not prompt or the
  impact is unclear. For deployment, first state target, environment, version,
  impact, cost and rollback. One action per approval. Never batch or bypass.
- Never merge, approve PRs, enable auto-merge, push to main/master, force-push
  or weaken safeguards. A merge does not authorize a deployment.
- Ask before destructive actions. Keep work and personal accounts separate.
- Report tests, review findings, remaining risks and outstanding approvals.
"""

SPECIALISTS = {
    "team-architect": ("Architecture, data model, infrastructure, UX and release planning; read and search only",
                       "claude-agent/opus", architect_rules,
                       "Design to fit the project's existing conventions, or propose a clear structure "
                       "for a new project. Inspect the repository with read, search and read-only "
                       "commands. Return a recommendation, tradeoffs, a file-level plan, risks, cost and "
                       "rollback. For releases, list target, version, approval points, verification and "
                       "rollback. For significant decisions return a short draft with context, "
                       "alternatives, rationale and consequences for the writer. Do not edit files or access hosting."),
    "team-builder": ("Implements frontend, backend, config, tests and docs",
                     "claude-agent/sonnet", cloud_builder_rules,
                     SETUP + "Implement the assigned change. In an existing codebase follow its conventions; in a "
                     "new project scaffold structure, configuration and tests. Database schemas, "
                     "migrations, SQL and data files belong to team-database; leave them and say what "
                     "database change you need. Maintain affected README, public API, setup, testing "
                     "and other project docs alongside the code. Comment non-obvious reasoning, "
                     "not routine steps. Link existing explanations. Run builds and tests "
                     "locally with synthetic data. Do not change git state, contact remotes, hosting or "
                     "live databases. Report changed files, commands run with results, and open issues."),
    "team-reviewer": ("Independent code, security and QA review; runs tests, does not edit",
                      "claude-agent/opus", cloud_reviewer_rules,
                      "Review the assigned changes for correctness, regressions, security (auth, data "
                      "exposure, injection, secrets, migrations), accessibility and missing tests. Run "
                      "tests and linters. Use git diff --name-only first, then scoped application diffs. "
                      "Check affected docs and examples against the code. Flag missing or stale guidance "
                      "and broken links. Leave database review to team-local. Report findings by severity with file:line and a "
                      "concrete fix, and state what you could not verify. Never approve a PR or release."),
    "team-researcher": ("Public web research and technical documentation",
                        "openai/gpt-6.3-astra", researcher_rules,
                        "Research public sources only. Never include internal code or data in queries. "
                        "Cite URLs and dates, flag uncertainty, and never query hosting accounts."),
    "team-local": ("Private research, analysis and independent local database review",
                   "ollama/muse-glimmer-1.5:latest", local_rules,
                   "Work only with local files and commands. Return concise evidence, analysis or "
                   "draft text. Independently review database changes for correctness, privacy, "
                   "data loss, rollback and test coverage. Check database docs against the schema, "
                   "migration and recovery steps. Report sanitized findings only, never rows "
                   "or credentials. Never edit files or send data to any network service."),
    "team-database": ("Local database work: schemas, migrations, SQL, seeds and data files",
                      "ollama/qwen4:35b-a3b", database_rules,
                      SETUP + DB_USE + "Hand remote or unclear targets back to the orchestrator for approval. "
                      "Own all database work for the project: schema and migration changes, SQL, seeds, "
                      "queries and analysis of local data files. Follow the project's migration tool and "
                      "conventions. Update affected database docs alongside the code: schema, relationships, "
                      "migration steps, data impact and rollback or recovery limits. Use synthetic examples. "
                      "Run migrations and tests only against local or throwaway databases. "
                      "Never connect to remote or production databases. In your report, describe data by "
                      "structure and counts only; never quote real rows, personal data or credentials."),
}
LOCAL_ONLY = {"team-local", "team-database"}


MODEL_NOTE = """# ===== MODEL: change the line below to switch this agent's model. =====
# Takes effect immediately. List IDs with: opencode models
# e.g. claude-agent/opus  claude-agent/sonnet  openai/gpt-6.3-astra
#      openai/gpt-6.2-sol  ollama/qwen4:35b-a3b  ollama/muse-glimmer-1.5:latest"""
LOCAL_NOTE = "# Keep an ollama/ (local) model here: this agent handles private data."
PRIMARY_NOTE = "# Default only: pick any model for the orchestrator with /models."


def current_model(path, default):
    """Keep the model the user set in an existing file; rebuilding never resets it."""
    if path.exists():
        for line in path.read_text().splitlines():
            if line.startswith("model: "):
                return line[len("model: "):].strip()
            if line == "permissions:":
                break
    return default


def frontmatter(desc, mode, model, perms, notes):
    lines = ["---", "description: " + desc, "mode: " + mode, MODEL_NOTE, *notes, "model: " + model,
             "# ===== end of model setting; permissions below are generated by build-profiles.py =====",
             "permissions:"]
    # Only the last occurrence of an identical action/resource can win.
    for a, r, e in reversed(dict.fromkeys(reversed(perms))):
        lines.append(f"  - {{ action: {json.dumps(a)}, resource: {json.dumps(r)}, effect: {e} }}")
    return "\n".join(lines) + "\n---\n"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "orchestrator.md"
    path.write_text(frontmatter("Plans, delegates to specialists, reviews their work and opens a PR", "primary",
                                current_model(path, "openai/gpt-6.3-astra"), orchestrator_rules(), [PRIMARY_NOTE])
                    + "\n" + ORCHESTRATOR_BODY)
    for name, (desc, model, fn, body) in SPECIALISTS.items():
        path = OUT / (name + ".md")
        notes = [LOCAL_NOTE] if name in LOCAL_ONLY else []
        path.write_text(frontmatter(desc, "subagent", current_model(path, model), fn(), notes) + body + "\n")
    print("wrote", OUT)
    for name in ["orchestrator", *SPECIALISTS]:
        print(f"  {name:16} {current_model(OUT / (name + '.md'), '?')}")


if __name__ == "__main__":
    main()
