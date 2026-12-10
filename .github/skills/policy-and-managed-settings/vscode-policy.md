# VS Code Configuration Policy

Use only for editor/workbench-owned behavior (editor UI, updates, extension management, etc.).

Policy values reach configuration through `MultiplexPolicyService` from OS policy (`NativePolicyService` on Windows/macOS, `FilePolicyService` on Linux), legacy GitHub account data (`AccountPolicyService`, closed to new fields), and projected Copilot managed settings ([github-managed-settings.md](./github-managed-settings.md)).

## Declaration

Add to the setting's registration (usually a `*.contribution.ts`):

```typescript
policy: {
	name: 'MyPolicyName',
	category: PolicyCategory.InteractiveSession,
	minimumVersion: '1.NNN', // root package.json major.minor
	localization: {
		description: {
			key: 'my.config.key.policy',
			value: nls.localize('my.config.key.policy', "Policy description."),
		},
	},
}
```

- Unique PascalCase `name`; an existing `PolicyCategory` from `vs/base/common/policy` unless a new one (with localization) is truly needed.
- Localize everything; string enums need one `enumDescriptions` entry per value.
- `value(policyData)` returns the restrictive value to lock, `undefined` to fall through. Preserve existing callbacks, including historical `chat_preview_features_enabled === false` checks (compare with `=== false`), but do not add that check to new controls.

### One policy, several settings (`policyReference`)

One setting owns `policy`; others declare `policyReference: { name }`.

- A setting cannot declare both; exactly one owner per name; reference and owner types must match.
- References carry no value, managed settings, localization, or other metadata. `PolicyConfiguration` applies the owner's value to every reference.
- The exported catalog lists `referencedSettings` only for references loaded at export time; **Developer: Policy Diagnostics** lists all registered ones.

## Procedure

1. Add the policy and focused value/projection tests.
2. Add its status to `agentHostPolicySupport` (`src/vs/platform/agentHost/common/agentHostPolicySupport.ts`); export fails without it.
3. Run `pnpm run export-policy-data` from the worktree with the change and commit `build/lib/policies/policyData.jsonc`. It exports both Workbench and the Agents window and detects conflicts; never run one entrypoint's `--export-policy-data` directly. `policyExport.integrationTest.ts` checks the result.

`pnpm run export-policy-data` needs a `GITHUB_TOKEN`: it tries `gh auth token` first and, if that fails, starts an interactive GitHub OAuth device-flow prompt (prints a code and URL and blocks waiting for browser authorization). It then transpiles and spawns the full Electron app twice (Workbench and Agents window) with `--export-policy-data`, which can take several minutes. An agent must not invoke this unattended — ask the user to run it themselves (or confirm `gh auth status` first) rather than risk blocking a terminal on a device-flow prompt the agent cannot complete. It also fetches `mixin/stable/product.json` from the private `microsoft/vscode-distro` repo for the commit in `package.json`'s `distro` field — a `404` from that fetch usually means the authenticated account lacks read access to that repo, not a bad commit, and the export cannot succeed until an account with access runs it. If nobody with access is available, the only remaining option is to hand-edit just the changed `default` value(s) in `policyData.jsonc` to match the setting, noting the `microsoft/vscode-distro` access gap in the commit message as the reason for the manual edit.

Key sources: `src/vs/base/common/policy.ts`, `src/vs/platform/policy/common/policy.ts`, `src/vs/platform/configuration/common/configurationRegistry.ts`, `src/vs/platform/configuration/common/configurations.ts`, `src/vs/workbench/services/policies/common/accountPolicyService.ts`, `build/lib/policies/policyGenerator.ts`.
