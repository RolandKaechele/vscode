---
agent: agent
description: Fork an upstream microsoft/vscode release branch into this fork under a `_orig` name
tools: ['runCommands', 'search']
---

# Fork an upstream release branch

Mirror an upstream `microsoft/vscode` release branch (e.g. `release/1.146`)
into this fork's `origin` remote under the same name with an `_orig` suffix
(e.g. `release/1.146_orig`), so it can later be merged via the
`release-merge` instructions without ever touching the upstream branch name
directly.

**Ask the user for the upstream release branch name first if not provided**
(e.g. `release/1.146`). Derive the `_orig` branch name by appending `_orig`
to it.

## Usage

Run this from VS Code chat with the `/fork-release-branch` slash command
(optionally passing the branch name, e.g.
`/fork-release-branch release/1.146`), or ask the agent to "fork the
release/1.146 branch into my fork" and point it at this prompt file.

## Steps

1. Confirm remotes: `origin` must point at this fork (e.g.
   `github.com/<user>/vscode`) and `upstream` must point at
   `github.com/microsoft/vscode`. Run `git remote -v` and verify both exist;
   if `upstream` is missing, add it with
   `git remote add upstream https://github.com/microsoft/vscode.git`.
2. Sync the fork's default branch from upstream before mirroring the
   release branch: `git fetch upstream main:refs/remotes/upstream/main`,
   then fast-forward-push it to the fork with
   `git push origin upstream/main:refs/heads/main`. If this isn't a
   fast-forward, stop and ask the user before force-pushing — `main` should
   never diverge from `upstream/main` in this fork.
3. Fetch the exact branch from upstream (do not fetch all of upstream):
   `git fetch upstream release/1.X:refs/remotes/upstream/release/1.X`.
4. Check whether `origin/release/1.X_orig` already exists
   (`git ls-remote --heads origin release/1.X_orig`). If it does, stop and
   confirm with the user before overwriting it (this is a force-push since
   upstream release branches can be amended/rebased).
5. Push the fetched upstream ref straight to the fork under the renamed
   branch, without creating/touching any local branch:
   `git push origin upstream/release/1.X:refs/heads/release/1.X_orig`
   (add `--force` only if step 4 confirmed an intentional overwrite).
6. Verify the push: `git ls-remote --heads origin release/1.X_orig` should
   show the same commit hash as `git rev-parse upstream/release/1.X`.
7. Report the resulting fork URL to the user, e.g.
   `https://github.com/<user>/vscode/tree/release/1.X_orig`.

Do not merge the branch into `development` as part of this prompt — that is
a separate step covered by the `release-merge` instructions
(`.github/instructions/release-merge.instructions.md`), which operates
between two already-mirrored `_orig` branches (e.g.
`release/1.(X-1)_orig..release/1.X_orig`).
