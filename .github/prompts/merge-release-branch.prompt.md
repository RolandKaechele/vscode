---
agent: agent
description: Merge only extensions/copilot from an upstream-mirrored vscode release branch into development-copilot-chat, recursively, without pulling in the rest of the vscode tree
tools: ['edit', 'search', 'runCommands', 'runTasks', 'todos']
---

# Merge extensions/copilot from a vscode release branch

This repo (`development-copilot-chat`) tracks the GitHub Copilot Chat
extension as it ships inside VS Code's built-in `extensions/copilot` folder
across `microsoft/vscode` release branches (mirrored to the `vscode` fork's
`origin` as `release/{VERSION}_orig`, e.g. `release/1.116_orig`, and present
on this repo's `origin` too since both live in the same `RolandKaechele`
account). Unlike the `vscode` fork's own `merge-release-branch` workflow
(which *excludes* `extensions/copilot`), this workflow does the opposite: it
merges **only** `extensions/copilot` (recursively) from one
`release/{VERSION}_orig` branch into this branch, leaving the rest of the
vscode tree out entirely.

**Ask the user for the `release/{VERSION}_orig` branch name first if not
provided** (e.g. `release/1.116_orig`). Verify it exists with
`git ls-remote --heads origin release/{VERSION}_orig` (or confirm it's
already available locally via `git rev-parse origin/release/{VERSION}_orig`).

Derive `{VERSION}` from the branch name (strip the `release/` prefix and
`_orig` suffix, e.g. `1.116`).

## Usage

Run this from VS Code chat with the `/merge-release-branch` slash command
(optionally passing the branch name, e.g.
`/merge-release-branch release/1.116_orig`), or ask the agent to "merge
extensions/copilot from release/1.116_orig" and point it at this prompt file.

## Steps

1. `git fetch origin release/{VERSION}_orig` if not already available
   locally (`git rev-parse origin/release/{VERSION}_orig` succeeding means
   it's already fetched).
2. Build a standalone snapshot commit of just `extensions/copilot` as it
   exists at `origin/release/{VERSION}_orig`, without rewriting the whole
   vscode history. `git subtree split` would have to walk vscode's entire
   multi-hundred-thousand-commit history and is impractically slow for
   this — use a scratch index instead:
   ```powershell
   $env:GIT_INDEX_FILE = ".git/tmp-copilot-index"
   git read-tree "origin/release/{VERSION}_orig:extensions/copilot"
   $tree = git write-tree
   Remove-Item Env:\GIT_INDEX_FILE
   Remove-Item .git/tmp-copilot-index
   $commit = git commit-tree $tree -p origin/release/{VERSION}_orig -m "Snapshot of extensions/copilot from release/{VERSION}_orig"
   git branch "copilot-ext-{VERSION}" $commit
   ```
3. `git checkout development-copilot-chat`, ensure the working tree is
   clean (`git status --short`). Also clean up leftover artifacts from
   prior runs that `git status` won't show because they're gitignored:
   stale `*.vsix` packages, `npm-*.log` files, and any `copilot-ext-*`
   snapshot branches left over from an interrupted previous run
   (`git branch --list "copilot-ext-*"`) — delete them before proceeding so
   a failed/aborted merge doesn't silently reuse stale state.
4. `git merge --allow-unrelated-histories "copilot-ext-{VERSION}"`. **On the
   first-ever merge, expect every overlapping file to conflict (`add/add`)
   even when nearly identical** — there's no git-recognized common ancestor
   yet. Don't hand-resolve hundreds of files; `git merge --abort` and redo
   as `git merge --allow-unrelated-histories -X theirs
   "copilot-ext-{VERSION}"` instead (see
   `.github/instructions/copilot-extension-release-merge.instructions.md`
   for when `-X theirs` stops being safe on later merges).
5. Validate the extension compiles **standalone**, independent of any
   sibling full vscode monorepo checkout. **Ask the user to run `npm
   install`, then `npm run compile`, then `npm run package` (`vsce package`)
   themselves** and report back the result — these are long-running and
   their completion can't be reliably polled by the agent (see
   `.github/instructions/init-environment.instructions.md`). `npm run
   package` is the strongest proof: it packages the compiled `dist/` into a
   `.vsix` with no extra build hook required.
6. Delete the temporary branch once merged:
   `git branch -D copilot-ext-{VERSION}`.
7. **Do not push** unless the user explicitly asks for it — leave the merge
   commit local for review.
8. Once the user confirms the merge is good and explicitly asks to publish
   it, push `development-copilot-chat` to `origin`, then create and push a
   `release/copilot-chat-{VERSION}` snapshot branch from the same tip
   (mirrors the `vscode` fork's own `release/{NEW}` snapshot step):
   `git branch release/copilot-chat-{VERSION}` followed by
   `git push origin development-copilot-chat release/copilot-chat-{VERSION}`.
   Never push without an explicit go-ahead for this step, even if step 7
   was already approved — pushing a new branch is a separate, confirmable
   action.

Stop and ask the user if conflicts can't be confidently resolved, if the
working tree wasn't clean to begin with, or if `npm run compile` fails after
conflict resolution.
