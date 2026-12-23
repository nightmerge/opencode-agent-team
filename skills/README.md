# Shared skills

Write down what good work looks like once. A planner can use those principles
to define a feature, a developer can apply them and a reviewer can check the
same details. The files work across languages and models.

## What changes in practice?

Imagine a customer moving a booking. These examples show how each skill can
make a general request more specific.

| Skill | Starting point | More useful result |
|---|---|---|
| [Clean code](clean-code/SKILL.md) | Check whether the move is allowed. | Give the cutoff a clear name, include time units and test the exact deadline. |
| [Premium design](premium-design/SKILL.md) | Show an error when a slot fills up. | Keep the chosen date, confirm the original booking is safe and offer available times. |
| [Software architecture](software-architecture/SKILL.md) | Save the new booking time. | Explain what happens if two people claim the last slot or a customer retries after losing connection. |

## Install one or more

Copy the folders you want from `skills/`, keeping each `SKILL.md` inside
its named folder. Choose one destination:

- **One project:** `.opencode/skills/` in the project root.
- **All projects:** `~/.config/opencode/skills/`.

For example, from the downloaded repository root, install just clean code
globally without overwriting an existing file:

```sh
dest="$HOME/.config/opencode/skills/clean-code"
if [ -e "$dest/SKILL.md" ]; then
  echo "Already installed. Review the existing file before updating."
else
  mkdir -p "$dest" && cp -n skills/clean-code/SKILL.md "$dest/SKILL.md"
fi
```

Repeat with `premium-design` or `software-architecture` as needed. Review
any existing file before merging updates. The [team setup](../docs/OpenCode-Agent-Team-Setup.md)
leaves these optional skills separate. They require no plugin or specific model.

## Use them

In a new chat, try: “Use clean-code to review the booking cutoff. Which
boundary would you test?” Check that OpenCode loads the skill. If it is
missing, check the folder name, run `/reload` and see [OpenCode skills](https://opencode.ai/docs/skills/).

With the team, you can give the orchestrator a reusable instruction in
your project's `AGENTS.md`. Include only the skills you installed:

> For UI changes, ask the architect and builder to use premium-design.
> For application logic, ask the builder to use clean-code. For system
> decisions, ask the architect to use software-architecture. Ask the
> reviewer to check the same principles that guided the change.

Models decide when to load skills. Name the skill when it matters.
Skills provide guidance and grant no additional permissions.

## Adapt a skill or add your own

Edit the principles below the second `---` in the installed file. Keep
the name stable so existing instructions still work. Change `description`
if you want to adjust when the skill is relevant.

- **Shared preference:** For a quieter interface, add “Use spacing and
  typography to group content. Reserve the accent color for the main action.”
- **Project preference:** Put “Write new backend code in C#” in that
  project's `AGENTS.md` so it applies only there.

To add a skill, create a folder such as `plain-language/` in the chosen
skills directory. Give it a `SKILL.md` like this:

```markdown
---
name: plain-language
description: Use when writing customer-facing help or error messages.
---

Explain what happened, what the person can do next and whether their work is safe.
```

Try it on a familiar task. Keep the instructions that change the result
in a useful way. Check version-specific details against current official
documentation so the shared principles stay useful as tools change.
