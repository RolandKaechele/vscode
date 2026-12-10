---
description: Read this when merging extensions/copilot from an upstream-mirrored vscode release branch into development-copilot-chat.
---

# Merging extensions/copilot from a vscode release branch

This fork of the Copilot Chat extension mirrors only the `extensions/copilot`
subtree of `microsoft/vscode` release branches — never the rest of the
vscode monorepo (`src/`, `build/`, the editor-level `package.json`, etc.).
This is the mirror image of `microsoft/vscode`'s own fork workflow (which
*excludes* `extensions/copilot`): here, everything outside
`extensions/copilot` is irrelevant and must never be pulled in.

- Before merging, raise git's rename-detection limit:
  `git config merge.renameLimit 999999` — a release can touch hundreds of
  files inside `extensions/copilot` and the default limit silently degrades
  rename detection, which can misclassify a renamed file as an unrelated
  add/delete pair.
- The release branch's `extensions/copilot` layout mirrors this repo's root
  layout almost 1:1 (`package.json`, `src/`, `build/`, `.esbuild.ts`,
  `.eslintplugin/`, etc. all exist at the same relative paths), so most
  files merge cleanly path-for-path rather than needing manual remapping.
- **On the very first merge, expect every overlapping file to show as an
  `add/add` conflict**, even ones that are nearly or completely identical.
  This is because the snapshot commit built by the prompt's scratch-index
  step has no git-recognized common ancestor with `development-copilot-chat`
  (confirmed 2026-12-10, release/1.116_orig: ~260 files, literally 100% of
  the overlap conflicted). Don't attempt to hand-resolve these one by one —
  re-run with `git merge --allow-unrelated-histories -X theirs
  copilot-ext-{VERSION}`, which auto-resolves every overlapping file in
  favor of the release snapshot while leaving files unique to either side
  untouched (nothing to lose on a first merge since there are no fork-local
  customizations yet). `git merge --abort` first if a plain merge already
  left conflict markers in the tree.
  - `-X theirs` is only safe for a **first** merge or while this branch has
    no real local customizations in overlapping files. Once the branch
    diverges with genuine fork-specific changes, `-X theirs` would silently
    discard them on the next merge — switch to resolving conflicts
    file-by-file at that point, and consider chaining each new snapshot
    commit's parent to the *previous* `copilot-ext-{OLD}` branch tip
    (instead of to `origin/release/{NEW}_orig`) so git has real shared
    blob history to compute proper 3-way merges against, instead of
    defaulting to add/add every time.
- After merging (or after resolving real conflicts on a later merge), run
  `npm install` (the merge can bump `package.json`/`package-lock.json`, and
  a stale `node_modules` causes spurious compile errors that look like code
  issues — takes several minutes on a clean install, ~1550 packages), then
  `npm run compile` to confirm the extension still builds (a few seconds,
  esbuild dev bundle). Prefer `npm run compile` over the full `npm run
  typecheck` for a first pass — it's faster and still catches dangling
  references from an upstream refactor.
  - For the strongest standalone-build proof, also run `npm run package`
    (`vsce package`) — confirmed to work with no `vscode:prepublish` hook
    needed (it just zips the already-compiled `dist/` as-is). Produces a
    `copilot-chat-<version>.vsix` in the repo root; expect it to be large
    (~20 MB) since `dist/` bundles are unminified in dev mode.
- There is no `extensions/copilot` exclusion list to maintain here (that's
  the `vscode` fork's concern, see its own
  `.github/instructions/release-merge.instructions.md`) — every file under
  the merged path is wanted.
- Do not pull in anything from the release branch outside
  `extensions/copilot` (e.g. don't
  `git checkout origin/release/{VERSION}_orig -- <path>` for any path
  outside that subtree).
- Verify the result compiles **without** a sibling `vscode` checkout
  present — this repo must remain buildable as a standalone npm package,
  matching how `microsoft/vscode-copilot-chat` ships independently of the
  editor repo.
- This repo's `.nvmrc` may pin a node version (e.g. `22.21.1`) that isn't
  installed via `fnm` on the machine — `cd`-ing into the repo triggers an
  automatic `Can't find an installed Node version matching v22.21.1. Do you
  want to install it? answer [y/N]:` prompt from the `fnm --use-on-cd` hook.
  Answer `N` and either `fnm use <closest installed 22.x>` or just use
  whatever newer major `fnm`'s default resolves to — `package.json`'s
  `engines.node` (`>=22.14.0`) is a floor, not an exact pin, so a newer
  major (e.g. 24.x) satisfies it fine for `npm install`/`compile`/`package`.
- The very first time a given `fnm` multishell's `node.exe` shim runs in a
  session, `node -v`/`npm -v` can appear to hang for 10-20s at 0% CPU — this
  is Windows Defender scanning the new exe path on first execution, not a
  real hang; just wait rather than killing the process.
