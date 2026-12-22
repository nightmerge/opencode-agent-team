# Switching models and choosing agents

Quick reference. The table shows example defaults. To see what is set right now:

```bash
grep '^model:' ~/.config/opencode/agents/*.md
```

## Which agent does what, and what to use instead

| Activity | Agent | Default model | If it stops, try | Where to change it |
|---|---|---|---|---|
| Plan, delegate, Git, PR | `orchestrator` | `openai/gpt-6.3-astra` | `claude-agent/opus`, then `ollama/muse-glimmer-1.5:latest` | `/models` in the app |
| Design, architecture | `team-architect` | `claude-agent/opus` | `openai/gpt-6.3-astra`, then Muse | `team-architect.md` |
| Write app code and tests | `team-builder` | `claude-agent/sonnet` | `openai/gpt-6.2-sol`, then `ollama/qwen4:35b-a3b` | `team-builder.md` |
| Review code, security, tests | `team-reviewer` | `claude-agent/opus` | `openai/gpt-6.3-astra`, then Muse | `team-reviewer.md` |
| Web research | `team-researcher` | `openai/gpt-6.3-astra` | `claude-agent/opus`, then Muse | `team-researcher.md` |
| Database work | `team-database` | `ollama/qwen4:35b-a3b` | Muse. **Keep it local** | `team-database.md` |
| Private analysis, database review | `team-local` | `ollama/muse-glimmer-1.5:latest` | Qwen4. **Keep it local** | `team-local.md` |
| Work without the team | Plan, Build | `ollama/muse-glimmer-1.5:latest` | Any model | `/models` in the app |

The agent files are in `~/.config/opencode/agents/`.

If database work and its review would both use the same model, the review is
less independent. Check that change more carefully yourself.

## Change a specialist's model

1. Run `opencode models` and copy the exact ID.
2. Open the agent's file, for example `~/.config/opencode/agents/team-builder.md`.
3. Change the marked line near the top, then save:

   ```yaml
   model: openai/gpt-6.2-sol
   ```

4. Run `node ~/.config/opencode/team/check-global.mjs` (setup guide installs) or
   `node scripts/check-global.mjs` (from the repository root). It lists the
   models in use.

It applies to every project until you change it back. The agent's permissions
stay the same. The [profile generator](../scripts/build-profiles.py) writes to the repository by default; reinstalling Appendix A
of the setup guide overwrites it.

## When a model fails or hits its limit

**Fallback is manual.** The orchestrator is told to stop, say where it got to
and suggest the next model. Nothing switches by itself.

- **Orchestrator stopped:** pick the next model with `/models`, then say "continue".
- **Specialist stopped:** change its `model:` line, then ask the orchestrator to
  check the partial work and continue.

## Ask for a particular agent

The orchestrator normally chooses. To choose yourself, name the agent in your
prompt: "Use team-reviewer to check this branch" or "Have team-local review the
migration". For private data, pick a local model with `/models` **before** typing.
