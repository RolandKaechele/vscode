---
description: Guidelines for creating git commits — respecting signing configuration, verification hooks, and referencing GitHub issues.
applyTo: '**'
---

# Committing

Follow these rules when creating git commits unless explicitely requested otherwise by the user:

- Always respect the user's commit signing configuration. Do not disable, override, or work around signing (for example, do not pass `--no-gpg-sign` when the user has signing enabled).
- Never commit with `--no-verify`. Always let the pre-commit and commit-msg hooks run.
- `git commit` can take a very long time because the pre-commit hygiene hook (`npm run -s precommit`) scans every changed file, especially after a large merge. If a follow-up command (even a trivial one like `git status`) returns no output, do not assume the terminal is stuck and do not keep polling it. Ask the user to check their terminal and report back whether the commit finished (and with what result) before sending further commands to that terminal. Do not work around this by opening a new hidden/background terminal to check or re-run the commit.
