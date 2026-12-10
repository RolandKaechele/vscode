---
description: Read this when merging an upstream release branch (e.g. release/1.x) into this fork.
---

# Merging upstream release branches

Before merging, ensure the working tree is clean: run `git status --short`
and remove any untracked/scratch files (e.g. temp diff dumps, stray `.ts`/`.css`
copies used for 3-way comparisons) with `git clean -fd` (review the dry run
`git clean -ndd` first) so they don't get accidentally staged into the merge
commit.

This fork excludes the `extensions/copilot` directory (the built-in Copilot
CLI/agent extension and its build/CI integration). When merging an upstream
`release/x.y` branch into this fork:

- Do not bring in `extensions/copilot/**`. If the merge adds this directory,
  remove it (`git rm -r --cached extensions/copilot` + delete the working
  copy) rather than keeping it.
- A plain `git diff --name-only --diff-filter=U` only lists files with an
  actual conflict; upstream commits that *add new files* under
  `extensions/copilot/**` merge in cleanly with no conflict and are easy to
  miss in the middle of a large resolution. After every conflict is
  resolved (and again as part of the final sweep below), re-check with
  `git status --short | Select-String 'extensions/copilot'` — this
  reliably turns up a handful of newly-added files each cycle that need
  the same `git reset --` + delete-from-disk treatment as the conflicted
  ones.
- Check for and revert any other files that reference `extensions/copilot`
  as part of the same upstream change, including:
  - Build scripts: `build/filters.ts`, `build/hygiene.ts`, `build/npm/dirs.ts`,
    `build/lib/extensions.ts`, `build/lib/copilot.ts`, `build/gulpfile*.ts`
  - Editor/test config: `.eslint-ignore`, `.vscode-test.js`, `.vscode/launch.json`
  - CI: `.github/workflows/*`, `build/azure-pipelines/**` (including any new
    `product-copilot*.yml`, `build/azure-pipelines/copilot/**`, and
    `downloadCopilotVsix.ts`-style scripts)
  - `package.json` scripts/dependencies that are copilot-extension-specific
    (e.g. `watch-copilot`, `copilot:setup`)
- Do NOT revert changes unrelated to `extensions/copilot`, such as the
  `@github/copilot`/`@github/copilot-sdk` npm package used by
  `src/vs/platform/agentHost/**`, or the `src/vs/sessions/contrib/copilotChatSessions/**`
  feature area — these are separate from the excluded extension.
- After resolving conflicts, run `pnpm install` first (the merge usually bumps
  `package.json`/`pnpm-lock.yaml` — new/updated dependencies like
  `@types/*` packages won't be on disk yet, causing spurious
  `typecheck-client`/`pnpm run compile` type errors that look like
  code issues but are just a stale `node_modules`), then run
  `pnpm run typecheck-client` to confirm no dangling references remain
  (deleted/renamed exports, missing enum members, etc.) from the upstream
  refactor.
- `pnpm-workspace.yaml`'s `allowBuilds` map pins true/false for every
  dependency with an install/postinstall script (`strictDepBuilds: true`
  rejects anything undecided). If `pnpm install` fails with
  `ERR_PNPM_IGNORED_BUILDS`, pnpm has already appended a
  `<package>: set this to true or false` placeholder line to the file for a
  package that just started shipping a lifecycle script (or a fork-only
  devDependency, such as `yarn`, that had never been classified) — read the
  package's own `scripts.preinstall`/`postinstall` to judge whether it's
  safe, replace the placeholder with `true` or `false` accordingly, and
  re-run `pnpm install`.
- Also run `pnpm run compile` once, since the merge can touch `build/gulpfile*.ts`
  and `build/lib/**` directly — `typecheck-client` only type-checks
  `src/`, it won't catch build-script breakage from the exclusion cleanup.
- `git commit`-ing the merge runs the husky `pre-commit` hook
  (`npm run -s precommit`), which runs the full hygiene check (gulp
  hygiene/ESLint/stylelint) over every changed file. For a release merge
  that touches hundreds of files, this can take several minutes with no
  intermediate output — don't assume a hung terminal or a failed command
  just because nothing is printed for a while, and don't re-run `git commit`
  concurrently on a hunch; wait it out (or confirm with the user) before
  concluding it failed.
- This fork does not adopt "vibe coding" defaults: the settings
  `chat.defaultToCopilotHarness` and `chat.editor.preferCopilotHarness` (or
  any equivalently-named setting that defaults chat to an external Copilot
  harness instead of the built-in experience) must keep a default value of
  `false` whenever they appear, even if an upstream release branch changes
  their default to `true`. If a merge introduces or flips these defaults,
  revert just the default value (not unrelated code in the same file). If the
  setting backs a VS Code configuration `policy:` (e.g.
  `chat.editor.preferCopilotHarness`), `build/lib/policies/policyData.jsonc`
  also embeds that default and needs regenerating to match — do not hand-edit
  it. `pnpm run export-policy-data` requires the user's own GitHub auth and
  spawns the full Electron app for several minutes (see
  [vscode-policy.md](../skills/policy-and-managed-settings/vscode-policy.md)),
  so ask the user to run it rather than invoking it directly. It also needs
  read access to the private `microsoft/vscode-distro` repo; if the user
  doesn't have that access, regeneration isn't possible and a hand-edit of
  just the changed `default` value(s) (noting the access gap in the commit
  message) is the only fallback.
- `eslint.config.js` imports `./extensions/copilot/.eslintplugin/index.ts` and
  has large copilot-only override blocks (search for `// copilot extension -`).
  It often merges cleanly with no conflict markers even after the extension is
  deleted, silently reintroducing the broken import — this only surfaces when
  the hygiene pre-commit hook runs ESLint (`ERR_MODULE_NOT_FOUND` on
  `.eslintplugin/index.ts`), not during `pnpm run compile`. After every merge,
  grep `eslint.config.js` for `pluginCopilotLocal|copilot-local|.eslintplugin`
  and `// copilot extension -` and remove the import line plus all matching
  override blocks. Leftover `extensions/copilot/**` glob entries used only as
  harmless ignore patterns elsewhere can stay.
- Do not use PowerShell (`Set-Content`, `Out-File`, `[System.IO.File]::WriteAllText`,
  etc.) to bulk-edit or regenerate tracked files during a merge — `Set-Content`/
  `Out-File` default to UTF-8-with-BOM on Windows and silently prepend a BOM,
  which fails the hygiene check (`Unexpected unicode character: "ï»¿"`) on the
  next commit; multi-line PowerShell blocks have also repeatedly left the
  terminal stuck or produced corrupted/mangled output (see
  `terminal-tool-quirks` memory). Use `replace_string_in_file`/
  `multi_replace_string_in_file` for conflict resolution and file edits
  instead, even for large repetitive removals (e.g. stripping a whole
  copilot-only config block) — only use a terminal for read-only git/grep
  inspection commands during a merge. For a single large block that's
  identical on both the removal and keep side (e.g. deleting everything
  between the conflict markers), a short one-off Node script in `.tmp/`
  that slices the file by line index is safer than retyping hundreds of
  lines into `oldString`/`newString` by hand.
- Before merging, raise git's rename-detection limit for the merge:
  `git config merge.renameLimit 999999` (and `diff.renameLimit` for the
  follow-up inspection diffs). A release merge can touch thousands of
  files, which makes git silently skip exhaustive rename detection
  (`warning: exhaustive rename detection was skipped due to too many
  files`) and fall back to a cheaper heuristic that sometimes pairs an
  unrelated new upstream file (or a changed existing file) with one of the
  many deleted `extensions/copilot/**` files purely on text similarity
  (short, boilerplate-heavy files like a copyright header plus a few lines
  are especially prone to this). With the limit raised, these show up as
  explicit `rename/delete` / `modify/delete` conflicts instead of being
  silently resolved — look for `CONFLICT (rename/delete): extensions/copilot/...
  renamed to <new path> ..., but deleted in HEAD` in the merge output. The
  fix for each pair is almost always to `git add` the new path (the
  conflict message says its content was "left in tree" already) while
  leaving the old `extensions/copilot/**` path deleted.
- After resolving conflicts (and again after `pnpm run compile` succeeds),
  audit for upstream changes that git applied to neither side: compute the
  set of files upstream added between the merge-base and `{NEW}_orig`
  (`git diff --name-only --diff-filter=A <merge-base> origin/release/{NEW}_orig`)
  and confirm each still exists on disk, then compute the set-difference of
  "files our working tree changed since the merge-base" vs "files upstream
  changed since the merge-base" (`git diff --name-only <merge-base> -- .`
  vs `git diff --name-only <merge-base> origin/release/{NEW}_orig -- .`) —
  anything in the second set but not the first is a file upstream touched
  that our merge left completely untouched, which usually means a missing
  module, a missing type/property, or a stale test expectation that
  `typecheck-client`/`pnpm run compile` will surface one file at a time.
  Restoring these is normally just `git checkout origin/release/{NEW}_orig
  -- <path>` followed by `git add`.
- Before accepting "theirs" for a file on the assumption that it's pure
  upstream passthrough (the `src/vs/platform/agentHost/**`,
  `src/vs/sessions/**`, `src/vs/workbench/contrib/chat/**` files this fork
  never customizes), diff it against the merge-base on `development`'s own
  side too: `git diff origin/release/{OLD}_orig HEAD -- <path>`. A
  non-empty result means `development` added something to that file beyond
  what plain upstream has — almost always introduced while resolving a
  conflict in an *earlier* merge cycle, not a deliberate fork feature — and
  blindly overwriting it with "theirs" silently drops that addition. Where
  this happens, diff the file the other way too
  (`git diff <merge-base> origin/release/{NEW}_orig -- <path>`, if theirs
  also changed it) and reapply the HEAD-only delta on top of the resolved
  content instead of discarding it.

## Changelog chapters

After the merge commit lands, add a changelog chapter pair for the new
version under `documents/Changelog/chapters/` and link it from
`documents/Changelog/index.adoc` (new version section goes first, above the
previous one), committed separately (e.g. `Add VS Code 1.x changelog
(with/without extensions/copilot)`).

Use `tools/generate-changelog-chapter.mjs` to generate both chapters and
update the index automatically — do not hand-roll a throwaway script for
this:

```powershell
node tools/generate-changelog-chapter.mjs <OLD> <NEW>
```

e.g. `node tools/generate-changelog-chapter.mjs 1.121 1.122`. It derives the
`origin/release/<OLD>_orig..origin/release/<NEW>_orig` range, classifies each
non-merge commit as copilot-only if every changed path starts with
`extensions/copilot/` (otherwise core), converts a trailing `(#NNNNN)` in the
subject into `(link:https://github.com/microsoft/vscode/pull/NNNNN[#NNNNN])`,
and sorts each list case-insensitively (`localeCompare` with `sensitivity:
'base'`) without deduplicating (identical subjects like repeated `wip`
commits are kept as repeated bullets, matching prior chapters). The "without
copilot extension" chapter wraps the core entries in a
`// tag::core-entries[]` / `// end::core-entries[]` asciidoc block; the "with
copilot extension" chapter `include::`s that tag and appends a
`== GitHub Copilot Extension Changes` section with the copilot-only entries.
Review the generated chapters and `index.adoc` diff before committing — the
script only appends a new `index.adoc` section if one for that version
doesn't already exist.

After committing the changelog chapters:

1. `git commit` the changelog chapter files (e.g. `Add VS Code 1.x changelog
   (with/without extensions/copilot)`), then `git push origin <branch>` to
   publish the merge commit(s) and the changelog commit.
2. Create the fork's release branch for the new version and push it, e.g.
   for 1.121: `git branch release/1.121` (from the just-pushed branch tip)
   followed by `git push origin release/1.121`. This mirrors the existing
   `release/1.11x` branches already on `origin` and must point at the
   fork's merged/cleaned-up commit — not at `origin/release/1.11x_orig`.

## Re-merging a later point release on the same branch

Upstream sometimes pushes more commits to a `release/1.X` branch after it
was already merged into `development` (e.g. 1.121.0 was merged, then
upstream adds 1.121.1 commits to the same branch before 1.122 branches
off). Re-running `fork-release-branch` force-pushes the refreshed tip to
`origin/release/1.X_orig`; to bring the new commits into `development`:

1. Find the commit merged last time: the second parent of the existing
   `Merge ... release/1.X_orig ... into development` commit on
   `development` (`git log --merges --grep "release/1.X_orig"`, then
   `git rev-parse <merge-commit>^2`).
2. Merge the refreshed branch again: `git merge origin/release/1.X_orig`.
   The old tip is an ancestor of the new one, so this only pulls in the new
   point-release commits - apply the same `extensions/copilot` exclusion
   and validation steps above to just that delta.
3. Changelog: don't rerun `generate-changelog-chapter.mjs <OLD> 1.X` in
   place - it overwrites `v1.X-changelog-*.adoc` from scratch and would
   drop the entries already recorded from the earlier merge. Instead run it
   with the commit from step 1 as `<OLD>` against a scratch copy of the
   chapter files (e.g. a worktree), then manually merge its new bullet(s) -
   re-sorted case-insensitively with the existing entries - into the
   already-committed `v1.X-changelog-*.adoc` chapters instead of
   overwriting them. `index.adoc` needs no change since the `== 1.X`
   section already exists.
