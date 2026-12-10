---
agent: agent
description: Merge the bugfixes and enhancements between two upstream-mirrored release branches into this fork, excluding extensions/copilot, and publish split changelog chapters
tools: ['edit', 'search', 'runCommands', 'runTasks', 'todos']
---

# Merge an upstream release range into this fork

Merge everything new between an OLD and a NEW upstream-mirrored release
branch (e.g. `release/1.119_orig` → `release/1.120_orig`) into this fork,
excluding `extensions/copilot` and this fork's "no vibe coding" defaults, then
publish the result as split changelog chapters.

**Ask the user for the OLD and NEW `_orig` branch names first if not
provided** (e.g. `release/1.119_orig` and `release/1.120_orig`). Verify both
exist on `origin` with `git ls-remote --heads origin release/1.X_orig`. Both
are expected to already be there (mirrored earlier via
`.github/prompts/fork-release-branch.prompt.md`) — if one is missing, stop
and tell the user rather than mirroring it yourself as a side effect of this
prompt.

Derive from the branch names:
- `{OLD}` — the OLD branch's version without `_orig` (e.g. `1.119`)
- `{NEW}` — the NEW branch's version without `_orig` (e.g. `1.120`)

The merge always happens on `development` — this fork's one ongoing working
branch — not on `release/{OLD}`. `release/{OLD}` (no `_orig`) is just a
historical snapshot branched off `development`'s tip right after the
previous merge finished; it's never checked out again. Sanity-check that
`origin/release/{OLD}` is an ancestor of `origin/development`
(`git merge-base --is-ancestor origin/release/{OLD} origin/development`) —
if not, stop and ask the user before proceeding.

Read `.github/instructions/release-merge.instructions.md` in full before
starting — it has the authoritative detail for conflict resolution, the
`extensions/copilot` exclusion list, the "no vibe coding" settings revert, and
the changelog chapter generation. This prompt only sequences the workflow;
follow that file for the how.

## Usage

Run this from VS Code chat with the `/merge-release-branch` slash command
(optionally passing both branch names, e.g.
`/merge-release-branch release/1.119_orig release/1.120_orig`), or ask the
agent to "merge release/1.120_orig into the fork" and point it at this prompt
file.

## Steps

1. `git fetch origin`, then `git checkout development` and
   `git reset --hard origin/development` so the local branch exactly
   matches the fork's current tip.
2. Ensure the working tree is clean: `git status --short`, review
   `git clean -ndd`, then `git clean -fd` to remove stray untracked/scratch
   files before merging.
3. Merge the newer upstream mirror: `git merge origin/release/{NEW}_orig`.
   Do not merge `origin/release/{NEW}_orig` into `main` or any other branch.
4. Resolve conflicts (and check even cleanly-auto-merged files) per
   `.github/instructions/release-merge.instructions.md`:
   - remove any reintroduced `extensions/copilot/**` and every file that
     references it (build scripts, CI workflows, `eslint.config.js`,
     `package.json` scripts/deps)
   - keep `chat.defaultToCopilotHarness` and `chat.editor.preferCopilotHarness`
     (and any equivalently-named "default to external harness" setting)
     defaulted to `false`, even if upstream flipped them to `true`
   - grep `eslint.config.js` for `pluginCopilotLocal|copilot-local|.eslintplugin`
     and `// copilot extension -` afterwards and strip anything reintroduced
5. Have the user run `pnpm install`, then `pnpm run typecheck-client`,
   then `pnpm run compile` themselves in a plain PowerShell terminal, rather
   than running them yourself, to confirm no dangling references remain from
   the upstream refactor or the exclusion cleanup:
   - First give them the environment setup from
     `.github/instructions/init-environment.instructions.md`
     (`fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression`
     then `fnm use`, then `corepack enable` and
     `corepack prepare pnpm@12.16.0 --activate` if `pnpm` isn't on `PATH` yet)
     to run once in that terminal.
   - These commands can run for minutes, and VS Code's terminal integration
     has been seen to lose track of whether a long command actually
     finished (sometimes needing a full VS Code restart to recover) — so
     don't run them through the terminal tool and don't trust its own
     completion detection for them.
   - After telling the user which command to run, ask them to run it and
     report back with `vscode_askQuestions`: offer a "Successful" option
     plus a free-text field for pasting the actual output/error if it
     wasn't. Wait for their answer before moving to the next command.
6. Commit the merge once it compiles cleanly. This triggers the husky
   `pre-commit` hook, which runs the full hygiene check (gulp hygiene/ESLint)
   across every changed file — with hundreds of files touched by a release
   merge, this can take several minutes with no intermediate output, and the
   terminal tool's own completion detection cannot be trusted for it any
   more than for the compile commands in step 5. Run it with a long or no
   timeout and be prepared to wait; if it's unclear whether it's still
   running, check with `vscode_askQuestions` for the user to confirm
   completion rather than guessing or re-running `git commit` concurrently.
7. Generate the `{NEW}` changelog chapter pair under
   `documents/Changelog/chapters/` (`v{NEW}-changelog-with-copilot-extension.adoc`
   and `v{NEW}-changelog-without-copilot-extension.adoc`) using
   `tools/generate-changelog-chapter.mjs {OLD} {NEW}` per the instructions
   file, which also links both from `documents/Changelog/index.adoc` (new
   version section goes first,
   above `{OLD}`'s). Commit this separately.
8. Confirm with the user, then push `development` (now containing the
   `{NEW}` merge and changelog commits) to `origin`. Only after that succeeds,
   create and push the new version's snapshot branch from the same tip:
   `git branch release/{NEW}` followed by `git push origin release/{NEW}`.

Stop and ask the user if the merge has conflicts you can't confidently
classify as copilot-exclusion-only, if the working tree wasn't clean to begin
with, or if compile errors remain after conflict resolution — do not force a
push to recover from any of these.
