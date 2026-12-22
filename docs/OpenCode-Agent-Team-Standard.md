# OpenCode Agent Team Standard

One orchestrator assigns work to specialists, checks results and reports back. Each project controls where data can go, which tools agents can use and who approves releases.

**Recommended defaults:** `default_agent: orchestrator`, with the orchestrator
on `openai/gpt-6.3-astra` and Build/Plan on Muse. Six specialists cover
architecture, implementation, review, research, database work and local analysis.
Use the marked `model:` line in each specialist file to switch models.

## Adoption checklist

**Reading this standard authorizes no changes.** Use it first for a read-only assessment. Keep environment-specific findings and secrets out of the shared standard.

1. **Inspect** the installed OpenCode version, global and project settings, instructions, model access, hardware limits and organizational policies. Ask before any hosting-provider call.
2. **Compare** existing settings with this standard. Preserve compatible settings and stricter safeguards. Identify conflicts, missing controls and suitable model substitutions.
3. **Propose and stop.** Show the exact files, changes, costs, tests and rollback plan. Wait for explicit approval. Flag unresolved conflicts instead of weakening policy.
4. **After approval**, securely back up affected files and record how to restore them. Apply only the approved changes in one pilot project.
5. **Validate** against the checks below. Report failures and unverified controls. Obtain separate approval before rolling out globally.

## Global OpenCode · From prompt to output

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

Each specialist has a set default model; it is not chosen per task. See
[the agents and their models](OpenCode-Agent-Team-Setup.md#what-you-get) and
[how to switch them](Switching-Models.md).

**Sensitive prompt?** Start locally before entering it. Restrict delegation to local specialists and isolate network access. The model choice alone does not enforce this. Switch manually or pause.

## Working and documentation rules

| Stage | Rule |
|---|---|
| Start | Read the project’s `AGENTS.md` and `HANDOFF.md` if present. Read only files needed for the task. |
| Scope | Ask one question if ambiguity changes the outcome. Keep changes small and consistent with the project. Ask before expanding scope, deleting files or taking irreversible actions. |
| Delegate | Handle simple requests directly. Give each specialist its scope and project rules. Parallelize independent cloud work; assign one editor per file. |
| Check | Run the most direct test once per change. Stop when it passes. Inspect rendered output for visual changes. |
| After project code changes only | The orchestrator creates `AGENTS.md` if missing (file map, run and test instructions). Replace `HANDOFF.md` with **done, next, unverified** in fewer than 30 lines. |
| Finish | Briefly report changes and anything unverified. Questions and explanations alone produce no file edits. |

OpenCode loads `AGENTS.md` as guidance. Reading `HANDOFF.md` is an explicit start step. Specialists report back; only the orchestrator updates the shared handoff.

### Project documentation

Keep established projects in their existing layout. For new projects keep
`README.md` (overview, setup, quick start and links), `AGENTS.md` (working
instructions) and `HANDOFF.md` (current state) at the root. Add only relevant
topics under `docs/`. Skip empty files and folders.

| Path under `docs/` | What belongs there |
|---|---|
| `architecture.md` | Components, boundaries and how data flows |
| `database.md` | Schema, relationships, migrations, data impact and recovery |
| `api.md` | Public interfaces, endpoints, examples and integrations |
| `development.md` | Local setup, builds and tests |
| `deployment.md` | Release steps, verification and rollback |
| `security.md` | Authentication, permissions and safe configuration |
| `troubleshooting.md` | Known symptoms, causes and fixes |
| `decisions/` | One short record per significant decision: context, alternatives, choice and consequences |

Update affected docs on the same branch and in the same PR as the code.
Document public interfaces and explain non-obvious reasoning near the code.
Link to existing explanations, use diagrams where helpful, and keep secrets
and customer data out of examples. Leave accurate docs alone.

The architect drafts decisions for the builder or orchestrator to record.
The builder maintains application docs and the database specialist maintains
database docs. The reviewer and local database reviewer check their respective
areas. The orchestrator resolves gaps and checks examples and links before
completion or PR creation.

## Stuck commands and agents

Use a local watchdog independent of the orchestrator. Watch shell jobs, model calls, specialists and the orchestrator itself. Adjust these starting thresholds to the workload.

| Trigger | Response |
|---|---|
| Task starts | Record the task ID, owner, expected duration and last safe checkpoint locally. Exclude secrets and raw output. |
| No progress for 2 minutes | Check local process activity, model responses and completed steps. Silence alone is inconclusive. Exclude queued work, pending approvals and intentionally running services. |
| Still stalled after 5 minutes | Alert once with the task, elapsed time and last progress. Respect longer declared timeouts for builds, tests and local model loading. |
| Confirmed stall | Stop only a safely cancellable job owned by this task. Confirm it stopped before retrying a read-only local operation once. If uncertain or stalled again, pause and ask. |

Never automatically repeat writes, provider calls, deployments or rollbacks. A timeout grants no permissions. Keep recovery checkpoints separate from `HANDOFF.md`.

## Release workflow

Default endpoint: an open pull request ready for human review. Work on a new
branch named after the change (no tool or model names), in the open project
folder. Create no worktrees or extra copies unless asked. Inspect hooks and
scripts, build in isolation with synthetic data and no live credentials,
verify, fix findings, then push and open a PR with a detailed description
(summary, changes, tests, review findings, risks, rollback, open items).
The builder edits application files, tests, CI and documentation. Assign
database changes to `team-database` and independent review to `team-local`
before the change is committed or built on. State the result in the PR.
Require human approval before destructive migrations or resets. Reserve Git state, hosting,
`AGENTS.md` and `HANDOFF.md` for the orchestrator. Local Git merges differ
from PR merges, which always require a human.

```mermaid
flowchart LR
    build(Build and test) --> review(Human review and merge) --> approve(Manual approval) --> deploy(Deploy) --> monitor(Monitor)
    classDef work fill:#153b50,stroke:#153b50,color:#fff
    classDef release fill:#dcf5ee,stroke:#258574,color:#113e36
    class build,deploy,monitor work
    class review,approve release
```

A completed build, approved PR or merge never authorizes deployment. Monitoring also requires approval for each hosting-provider call.

Use one decision per action, **Allow once**, never a saved grant. Include
browser, MCP, SDK, scripts, CI, live databases and indirect calls. Ask in chat
when a tool cannot prompt. Never bundle actions. Deny direct protected-branch
pushes and inspect automatic triggers before publishing. Command patterns do
not replace isolated builds or provider controls.

| Action | Required approval in every environment |
|---|---|
| Pull request | Agents may prepare changes and draft the PR. Ask before pushing or opening it. A designated human peer reviews and merges manually. Agents cannot approve, merge or enable auto-merge. |
| Routine GitHub inspection | The orchestrator may run `gh pr view`, `gh pr checks` and `gh run list` without approval. |
| Hosting-provider read | Ask before each call, including status, logs and health checks. State the target, purpose and data requested. Use read-only access. |
| Hosting-provider write | Ask separately for each change. Show the account, environment, resource, proposed change, impact, cost and rollback plan. Grant only the required temporary access. |
| Deployment | Obtain explicit manual approval for the exact version, target and deployment action. A retry or rollback requires fresh approval. |

Protect branches and enforce release approvals in CI/CD and on the hosting platform. Disable automatic deployments on push, PR, preview or merge. Apply these rules to every agent, MCP tool, CLI, API and script. If scope changes or approval cannot be enforced, stop.

## Data sovereignty

- **Before the first prompt:** Check where the project allows data to be processed and stored. Work data stays on approved devices and in approved jurisdictions. Keep it off personal accounts and devices.
- **Sensitive work:** Start with a local orchestrator on an approved machine. Use **Qwen4** for routine tasks or **Muse** for deeper analysis. Keep customer records, confidential files, raw logs and session history local. If neither model can handle the task, pause.
- **Database tasks:** Use only local models for database work and review. A
  project containing database files does not switch models automatically.
  Direct file restrictions leave search, shell, Git and reports as possible
  exposure paths. Isolate real data before opening the project. Share synthetic
  examples only. See [release safeguards](Release-Safeguards.md#database-privacy).
  Route ambiguous or remote targets to the orchestrator for approval. Verify
  local Docker contexts and beware of loopback tunnels. Only synthetic CSVs
  belong under `tests/fixtures/`, where cloud agents have access.
  The rules gate EF Core database drops and Prisma resets. Migration commands
  do not check where they connect. The proposed Prisma/EF Core wrapper has
  not been built. See [database guidance](Release-Safeguards.md#client-shortcuts).
- **Cloud boundary:** A local model can still send data through tools. Block remote MCP calls, web searches and telemetry for sensitive sessions. Give cloud agents only approved, sanitized examples or synthetic data in a separate session.

## Implementation boundaries

- **Native OpenCode:** Pilot the orchestrator and specialist profiles in `.opencode/agents/`. Set `default_agent`, model preferences, allowed subagents and tool permissions in project `opencode.json` or `opencode.jsonc`. Record delegation rules in `AGENTS.md`. Promote reusable profiles and defaults to the global configuration directory only after approval.
- **Per project:** Provider skills explain the procedure. The infrastructure folder or repository defines the target and release policy. MCP tools, a CLI or the existing deployment pipeline execute it.
- **Access:** Separate work and personal accounts, permissions and connections. Keep credentials outside the repository and agent instructions.
- **Additional controls:** Use a local runtime such as Ollama and a shared controller for queueing, watchdog checks and recovery. OpenCode supports a model preference per agent. Keep switching manual until ordered fallback has been tested, including failure of the orchestrator.
- **Enforcement:** Restrict network access for local-only work. Use read-only provider credentials by default and enforce release gates in the repository and hosting platform. Agent instructions alone cannot guarantee these limits.

## Recommended model choices

These are starting choices. Verify available IDs, billing and data restrictions.
Switch manually. A parent model change leaves specialist assignments unchanged.

| Task | Preferred → backup → last resort |
|---|---|
| `orchestrator` · coordination, Git and approved releases | GPT-6.3 Astra → Claude Opus → Muse |
| `team-architect` · application, UX, infrastructure and release planning | Claude Opus → GPT Astra → Muse |
| `team-builder` · application code, configuration, tests and docs | Claude Sonnet → GPT Sol → Qwen4 |
| `team-reviewer` · code, QA and security | Claude Opus → GPT Astra → human review |
| `team-researcher` · public sources only | GPT Astra → Claude Opus |
| `team-database` · schema, migrations, SQL, seeds and data | Local Qwen4 → local Muse → pause |
| `team-local` · private analysis and independent database review | Local Muse → local Qwen4 → pause |

## Hard limits

- **Local capacity:** One loaded local model and one active local request per machine across all projects and sessions. Queue the rest. Unload before switching.
- **Model costs:** Use local inference or approved plans with no extra usage charges. No paid overages or metered model APIs.
- **Recovery:** On confirmed quota exhaustion, verify the previous worker stopped and inspect partial work before switching models. Resume only safe steps. Pause if no permitted model remains.
- **Review:** Require independent review for payments, authentication and destructive migrations. Use a qualified local reviewer or a human for sensitive changes. Self-review by the implementer is insufficient.

## Pilot validation

- [ ] A new session selects the approved orchestrator and model. A code change produces one accurate handoff.
- [ ] Sensitive tasks stay local, including tool calls and fallback. Concurrent local requests queue across sessions.
- [ ] Simulated hosting reads, writes, merges and deployments stop at the required approvals. Agents cannot merge.
- [ ] A hung command or stalled orchestrator raises an alert. Quiet builds and pending approvals remain undisturbed.
- [ ] Simulated quota exhaustion preserves progress without repeating writes. Verify the restore procedure on a disposable copy.

OpenCode references: [Agents](https://opencode.ai/docs/agents/) · [Instructions](https://opencode.ai/docs/instructions/) · [Configuration](https://opencode.ai/docs/config/)
