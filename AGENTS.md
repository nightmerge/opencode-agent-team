# Contributing to OpenCode Agent Team

- `scripts/build-profiles.py` generates `templates/agents/`. `scripts/build-guide.py` generates `docs/OpenCode-Agent-Team-Setup.md`.
- Read `README.md` and `docs/Release-Safeguards.md` for usage and limits. Keep documentation current with changes.
- Run `node --test tests/guard.test.mjs` for the bundled plugin. Run both generators from the repository root and inspect `git diff`.
- `node scripts/check-global.mjs` checks an installed team. Live tests use real models and `--auto`; obtain permission first.
- Use synthetic examples. Never publish a home directory, machine-specific backups, live configuration, credentials or session output.
