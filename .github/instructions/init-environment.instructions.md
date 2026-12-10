---
description: Read this before running npm commands (install, compile, package) in a terminal for this repo.
---

# Node environment setup

This repo pins a Node.js version via `.nvmrc` (e.g. `22.21.1`), but
`package.json`'s `engines.node` (`>=22.14.0`) is a floor, not an exact pin —
a newer installed major (e.g. 24.x) satisfies it fine for
`npm install`/`compile`/`package`.

- `cd`-ing into the repo can trigger an automatic `fnm --use-on-cd` hook
  prompt: `Can't find an installed Node version matching v22.21.1. Do you
  want to install it? answer [y/N]:`. Answer `N` and either `fnm use
  <closest installed 22.x>` or just use whatever newer major `fnm`'s default
  resolves to.
- The very first time a given `fnm` multishell's `node.exe` shim runs in a
  session, `node -v`/`npm -v` can appear to hang for 10-20s at 0% CPU — this
  is Windows Defender scanning the new exe path on first execution, not a
  real hang; just wait rather than killing the process.

## npm command completion must not be polled by the agent

`npm install`, `npm run compile`, and `npm run package` are long-running
(install: several minutes for a clean ~1550-package install; compile/package
can also take a while depending on machine load). The terminal tool's
completion/idle detection for these commands has proven unreliable in this
repo: a sync call can return with empty output while the command is still
running, and the underlying terminal session can then go unresponsive to
further sync commands; async polling likewise returns idle snapshots that
don't reliably reflect whether the real command has finished.

**Do not run these commands yourself and poll for completion.** Instead,
ask the user to run `npm install` / `npm run compile` / `npm run package` in
their own terminal and paste back the final output (or just confirm success/
failure) before you rely on the result or proceed with dependent steps
(e.g. deleting a temp branch, pushing, or declaring a merge validated).
