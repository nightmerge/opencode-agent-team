# OpenCode Agent Team

A reusable set of [OpenCode](https://opencode.ai/) profiles for taking a change from a brief to a pull request. One orchestrator coordinates six specialists. You choose the models, approve publication and merge the PR yourself.

**[Setup guide](OpenCode-Agent-Team-Setup.md)** · [Choose models](Switching-Models.md) · [Release safeguards](Release-Safeguards.md) · [Team standard](OpenCode-Agent-Team-Standard.md)

## Try it

Start in a disposable repository with synthetic data. For example:

> Add an optional phone field to the contacts form. Include a migration and tests. Have the local reviewer check the migration before wiring up the form. Keep the work local and show me the diff.

The orchestrator works on a branch in the open folder. It assigns the database change to a local model, requests independent local review, then coordinates application code, tests and documentation. For a publishing task it asks before pushing and again before opening the PR.

| Profile | Responsibility | Example model |
|---|---|---|
| `orchestrator` | Plan, delegate, check results, manage Git and prepare PRs | GPT Astra |
| `team-architect` | Design, tradeoffs, UX and release planning | Claude Opus |
| `team-builder` | Application code, tests and documentation | Claude Sonnet |
| `team-reviewer` | Independent code, security and QA review | Claude Opus |
| `team-researcher` | Public technical research | GPT Astra |
| `team-database` | Schema, queries, migrations and local data | Qwen4 via Ollama |
| `team-local` | Private analysis and independent database review | Muse via Ollama |

## Get started

1. Download the repository or clone it with Git. Review the [profiles](templates/agents/), [plugin](templates/plugins/team-guard/) and [permissions](Release-Safeguards.md) before installing.
2. Check the [prerequisites](OpenCode-Agent-Team-Setup.md#before-you-start) and [set up Ollama for Muse and Qwen4](OpenCode-Agent-Team-Setup.md#set-up-ollama-for-muse-and-qwen4). The examples target macOS, OpenCode V2, Node.js 20+ and Git. Keep the two local roles on locally served models.
3. Follow the [installation steps](OpenCode-Agent-Team-Setup.md#steps). Installation affects **all projects** using your global OpenCode config. Back it up first and preserve workplace policies.
4. Reload OpenCode and run `node check-global.mjs` from this directory. The checker evaluates the installed configuration, including the example Build/Plan default. A different global policy or model can change the results.

### Privacy and approvals

**A local database agent does not make the whole session private.** Results can reach a cloud parent. Search, shell output, diffs and scripts can expose data. For sensitive projects, select a local parent before typing, use only local specialists, isolate the environment and keep production credentials out of reach.

The rules cover common command forms. They cannot guarantee isolation or stop arbitrary scripts. Build and Plan have separate permissions. Enforce branch protection and deployment controls at the provider. The [offline examples](offline/) are inert unless installed separately.

## Develop and test

From the repository root, these commands need no model calls or global installation:

```sh
node --test guard.test.mjs
python3 build-profiles.py
python3 build-guide.py
git diff
```

Edit `build-profiles.py` for role and permission changes, `build-guide.py` for setup prose, and `templates/plugins/team-guard/` for the Ollama queue and idle watchdog. The generators write repository files by default. Review generated changes before committing. Keep personal model overrides and credentials outside this repository.

The optional `live-team-test.mjs` uses **real model calls and automatic approvals**. It creates disposable repositories with a local remote and a fake GitHub CLI. Run it only in an isolated environment without production credentials. See [checks and limitations](Release-Safeguards.md#checks).

For removal or recovery, follow [Undo](OpenCode-Agent-Team-Setup.md#undo).
