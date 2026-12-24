![OpenCode Agent Team: describe it once, review one branch](docs/images/repo-banner.png)

# OpenCode Agent Team

**Describe a feature once. Get a branch you can review, with code, tests, documentation and a clear account of what’s still unverified.**

OpenCode Agent Team is a set of profiles and a plugin for [OpenCode](https://opencode.ai/). You work with one lead agent, the **orchestrator**. It brings in specialists for design, implementation, database work and review. You choose which models do the work and decide when to publish.

**[Install the team](docs/OpenCode-Agent-Team-Setup.md#before-you-start)** · [Install OpenCode](docs/OpenCode-Agent-Team-Setup.md#install-opencode-and-connect-providers) · [Set up Ollama](docs/OpenCode-Agent-Team-Setup.md#set-up-ollama-for-muse-and-qwen4) · [Choose your models](docs/Switching-Models.md) · [Review permissions](docs/Release-Safeguards.md)

## What you can hand off

> Customers want to add a phone number to their contact profile. Make it optional. Existing contacts must still load, and saving a blank number should work. Show me the changes before you push.

That small request touches a form, an API and a database. It also raises a question that’s easy to miss: what happens to contacts created before the new field existed?

Here’s how the team is designed to handle it:

1. **Plan the change.** The orchestrator reads your project instructions, finds the relevant code and creates a branch in the folder you already have open.
2. **Check the migration first.** A local model drafts the schema change. A second local model checks existing rows, data loss and rollback before the application work depends on it.
3. **Build and review.** The builder updates the form, API, tests and affected docs. A separate reviewer looks for regressions, including the blank-number case.
4. **Hand it back.** You get a summary of the diff, tests run, review findings, migration risks and anything the team couldn’t verify. You can inspect it locally, request changes or approve a push and then a pull request.

**You review and merge.** Deployment requires a separate decision.

## Why use a team?

| If you find yourself… | What changes |
|---|---|
| Repeating the same context in several chats | The orchestrator briefs each specialist and collects the results in one conversation. |
| Remembering to ask for tests and docs at the end | Both are part of the implementation brief. Reviewers check them alongside the code. |
| Asking the model that wrote the code to catch its own mistakes | Assign the review to a different model. Database changes have their own local review step. |
| Switching between cloud and local tools | Set a model per role. Keep database work on Ollama and use your chosen providers for other tasks. |
| Returning to a project after a week away | A short `HANDOFF.md` records what changed, what’s next and what still needs checking. |

Small tasks can stay with the orchestrator. For a question or quick edit, you can also switch to OpenCode’s built-in Plan or Build. Those modes use their own permissions.

## Optional skills

Give the planner, developer and reviewer the same quality standards without
repeating them in every prompt. Each skill is one Markdown file with five
principles. Use any of them with Build, Plan or the full team.

- [Clean code](skills/clean-code/SKILL.md) helps the next developer understand and safely change a business rule.
- [Premium design](skills/premium-design/SKILL.md) guides attention, interaction and recovery when something goes wrong.
- [Software architecture](skills/software-architecture/SKILL.md) helps teams choose a simple design and check likely failures.

[Install or customize the skills](skills/README.md) independently of the team.

## Get started

The examples target **macOS, OpenCode V2, Node.js 20+, Git and Ollama**. Check model availability, memory requirements and provider costs before installing. Specialist calls can use additional quota.

1. **Download and inspect.** Choose **Code → Download ZIP** on GitHub and unzip it, or clone the repository with Git. Review the [profiles](templates/agents/), [plugin](templates/plugins/team-guard/) and [safeguards](docs/Release-Safeguards.md).
2. **Choose your models.** [Install OpenCode and connect your providers](docs/OpenCode-Agent-Team-Setup.md#install-opencode-and-connect-providers), [install Muse and Qwen4 with Ollama](docs/OpenCode-Agent-Team-Setup.md#set-up-ollama-for-muse-and-qwen4), then [check your provider IDs](docs/Switching-Models.md). Keep both local roles on locally served models.
3. **Back up and install.** Follow the [setup guide](docs/OpenCode-Agent-Team-Setup.md#steps). The installation affects **all projects** using your global OpenCode configuration. Preserve any workplace policies.
4. **Verify.** Reload OpenCode with `/reload` and run `node scripts/check-global.mjs` from the repository root. The checker compares installed settings against the example defaults. [Review differences](docs/Release-Safeguards.md#checks) before changing existing policies.

For a first run, open a disposable project with synthetic data, choose **orchestrator** and try:

> Find one untested edge case. Add a regression test, run it, and explain the result. Keep all changes local.

## Who does what?

| Profile | Responsibility | Example model |
|---|---|---|
| `orchestrator` | Plan, delegate, check results, manage Git and prepare PRs | GPT Astra |
| `team-architect` | Design, tradeoffs, UX and release planning | Claude Opus |
| `team-builder` | Application code, tests and documentation | Claude Sonnet |
| `team-reviewer` | Independent code, security and QA review | Claude Opus |
| `team-researcher` | Public technical research | GPT Astra |
| `team-database` | Schema, queries, migrations and local data | Qwen4 via Ollama |
| `team-local` | Private analysis and independent database review | Muse via Ollama |

The bundled plugin queues local model requests so they run one at a time. Its watchdog can notify you on macOS after five minutes without progress. Model switching is manual. [See the workflow diagram](docs/OpenCode-Agent-Team-Standard.md#global-opencode--from-prompt-to-output).

## What stays under your control

**A local database agent does not make the whole session private.** Results can reach a cloud parent. Search, shell output, diffs and scripts can expose data. For sensitive projects, select a local parent before typing, use only local specialists, isolate the environment and keep production credentials out of reach.

The team requests separate approvals for pushes, PR creation, live database operations and deployments. Choose **Allow once**. The rules match common commands; arbitrary scripts can bypass them. Prisma and EF Core migrations can read a connection string without revealing the destination. Verify the target before running them.

Use branch protection and deployment controls at the provider. The [GitHub examples](examples/github/) are optional. Installing the team leaves your repository settings and workflows untouched.

## Repository map

| Folder | What you’ll find |
|---|---|
| [docs/](docs/) | Installation, model selection, team workflow and safety limits |
| [skills/](skills/) | Optional standards for code, interface design and architecture |
| [templates/](templates/) | Files to install: agent profiles, plugin, example config and shared instructions |
| [scripts/](scripts/) | Profile and guide generators, plus the installed configuration checker |
| [tests/](tests/) | Local plugin tests and optional end-to-end trials |
| [examples/github/](examples/github/) | A sample default-branch ruleset and manual release checkpoint |

## Develop and test

From the repository root, these commands need no model calls or global installation:

```sh
node --test tests/guard.test.mjs
python3 scripts/build-profiles.py
python3 scripts/build-guide.py
git diff
```

Edit `scripts/build-profiles.py` for role and permission changes, `scripts/build-guide.py` for setup prose, and `templates/plugins/team-guard/` for the Ollama queue and idle watchdog. The generators write repository files by default. Review generated changes before committing. Keep personal model overrides and credentials outside this repository.

The optional `tests/live-team-test.mjs` uses **real model calls and automatic approvals**. It creates disposable repositories with a local remote and a fake GitHub CLI. Run it only in an isolated environment without production credentials. See [checks and limitations](docs/Release-Safeguards.md#checks).

For removal or recovery, follow [Undo](docs/OpenCode-Agent-Team-Setup.md#undo).

## License

[MIT](LICENSE)
