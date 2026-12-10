---
description: Read this before running pnpm/node/gulp commands in a terminal for this repo.
---

# Node environment setup

This repo pins an exact Node.js version in `.nvmrc`, enforced by
`build/npm/preinstall.ts`. Before running `pnpm install`, `pnpm run <script>`,
or any `gulp`/`node` build command in a new terminal session, switch to the
pinned version with [fnm](https://github.com/Schniz/fnm):

```powershell
fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
fnm use
```

If `fnm use` reports the pinned version isn't installed, install it first:

```powershell
fnm install
fnm use
```

Verify with `node --version` before proceeding — it must match `.nvmrc`
exactly on the major version (and be `>=` on minor/patch). Skipping this step
causes `build/npm/preinstall.ts` to abort `pnpm install` with a Node version
mismatch error.

This repo uses pnpm (pinned via the `packageManager` field of `package.json`);
never install dependencies with `npm` or `yarn`. If `pnpm` isn't on `PATH`
yet, activate it through [Corepack](https://nodejs.org/api/corepack.html)
(bundled with Node.js):

```powershell
corepack enable
corepack prepare pnpm@12.16.0 --activate
```

Yarn itself is still pinned as a devDependency for a few yarn-specific build
steps (see below); install the matching global CLI with
`pnpm run install-yarn` (runs `npm install --global yarn@1`) before using
`yarn`-based scripts.

Windows signing tools (`signtool.exe`) live under the Windows SDK bin folder,
which isn't on `PATH` by default. In every PowerShell terminal, run this
before any build step that needs it:

```powershell
$env:Path = 'C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64;' + $env:Path
Get-Command signtool.exe
```

## Packaging a Windows build

To produce a win32 x64 desktop package, run these in order (requires `signtool.exe`
on `PATH` and the matching `yarn` CLI installed — see above):

```powershell
pnpm run gulp vscode-win32-x64
yarn gulp vscode-win32-x64-inno-updater
yarn gulp vscode-win32-x64-system-setup
```

`vscode-win32-x64` produces an unminified, bundled build (`out-vscode` →
`VSCodeWin32X64`) — faster to build and easier to debug (readable code,
real stack traces). Use `vscode-win32-x64-min` instead for a minified/mangled
build (`out-vscode-min`) matching what's actually shipped to users; it's
smaller but harder to debug. Same substitution applies to the other
platform/arch targets (e.g. `vscode-darwin-arm64`, `vscode-linux-x64`).

| | `vscode-win32-x64` | `vscode-win32-x64-min` |
|---|---|---|
| Source folder | `out-vscode` | `out-vscode-min` |
| Compile step | `compileBuildWithoutManglingTask` | `compileBuildWithManglingTask` (private-field mangling) |
| Bundle step | `bundleVSCodeTask` (bundled, not minified) | `minifyVSCodeTask` (bundled **and** minified) |
| Output size | Larger | Smaller |
| Readability | Source structure/names mostly intact — easier to debug, better stack traces | Minified/mangled — matches what Microsoft actually ships |

## `pnpm run compile` completion is unreliable to detect automatically

`pnpm run compile` (the full gulp `compile` task, as opposed to the watch
tasks) can take several minutes and its terminal output/exit signal is not
reliably observed by the agent — the tool call can report completion (or
time out and move to background) without the real `Finished 'compile' after
...` line actually having been reached yet, and polling `get_terminal_output`
on it is unreliable for the same reason the watch-task output is (see
`terminal-tool-quirks` memory). Do not assume the compile finished just
because a tool call returned or because a few lines of expected output are
present. After running `pnpm run compile`, ask the user to confirm the command
has actually finished (e.g. by pasting the final `Finished 'compile' after
...` line) before relying on its result or proceeding with dependent steps.

## Learnings
* On Windows, `pnpm install` can fail rebuilding native modules (e.g.
  `@vscode/native-watchdog`) with MSBuild error MSB8040 ("Spectre-mitigated
  libraries are required for this project"). This means the installed Visual
  Studio toolchain is missing the Spectre-mitigated MSVC libraries. Fix via
  the Visual Studio Installer → Modify → Individual components → install the
  Spectre-mitigated libs for the needed architecture(s), then re-run
  `pnpm install`. This is a local toolchain issue, not a problem with the
  repo's dependencies or source changes.


