#!/usr/bin/env node
/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Generates the `vX.Y-changelog-{with,without}-copilot-extension.adoc` chapter
 * pair for a release-merge (see .github/instructions/release-merge.instructions.md)
 * and links them from documents/Changelog/index.adoc.
 *
 * Usage:
 *   node tools/generate-changelog-chapter.mjs <OLD> <NEW>
 * Example:
 *   node tools/generate-changelog-chapter.mjs 1.121 1.122
 *
 * Derives the git range `origin/release/<OLD>_orig..origin/release/<NEW>_orig`.
 * Both refs must already be fetched locally.
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const [oldVersion, newVersion] = process.argv.slice(2);
if (!oldVersion || !newVersion) {
	console.error('Usage: node tools/generate-changelog-chapter.mjs <OLD> <NEW>');
	console.error('Example: node tools/generate-changelog-chapter.mjs 1.121 1.122');
	process.exit(1);
}

const repoRoot = path.dirname(import.meta.dirname);
const oldRef = `origin/release/${oldVersion}_orig`;
const newRef = `origin/release/${newVersion}_orig`;

const log = execFileSync('git', [
	'log', '--no-merges', '--name-only',
	'--pretty=format:@@COMMIT@@%H@@%s',
	`${oldRef}..${newRef}`,
], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 });

const commits = [];
let current = null;
for (const line of log.split('\n')) {
	if (line.startsWith('@@COMMIT@@')) {
		if (current) {
			commits.push(current);
		}
		const rest = line.slice('@@COMMIT@@'.length);
		const sepIndex = rest.indexOf('@@');
		current = { hash: rest.slice(0, sepIndex), subject: rest.slice(sepIndex + 2), paths: [] };
	} else if (line.trim() !== '' && current) {
		current.paths.push(line.trim());
	}
}
if (current) {
	commits.push(current);
}

function linkifyPullRequest(subject) {
	const match = subject.match(/^(.*)\(#(\d+)\)$/);
	if (!match) {
		return subject;
	}
	const [, text, number] = match;
	return `${text}(link:https://github.com/microsoft/vscode/pull/${number}[#${number}])`;
}

const coreEntries = [];
const copilotEntries = [];
for (const commit of commits) {
	if (commit.paths.length === 0) {
		continue;
	}
	const isCopilotOnly = commit.paths.every(p => p.startsWith('extensions/copilot/'));
	(isCopilotOnly ? copilotEntries : coreEntries).push(linkifyPullRequest(commit.subject));
}

const collator = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });
coreEntries.sort(collator);
copilotEntries.sort(collator);

console.log(`Core entries: ${coreEntries.length}`);
console.log(`Copilot-only entries: ${copilotEntries.length}`);

const withoutCopilotPath = `documents/Changelog/chapters/v${newVersion}-changelog-without-copilot-extension.adoc`;
const withCopilotPath = `documents/Changelog/chapters/v${newVersion}-changelog-with-copilot-extension.adoc`;

const withoutCopilot = `= VS Code ${newVersion} Changelog (Core / Fork - excludes GitHub Copilot extension)
:toc:
:toclevels: 1
:sectnums:

Bug fixes and enhancements merged from upstream \`release/${newVersion}\` into
\`release/${oldVersion}\`, excluding everything under \`extensions/copilot\` (the
built-in GitHub Copilot CLI/agent extension, which this fork does not ship).
Each entry links to the originating pull request on
https://github.com/microsoft/vscode[microsoft/vscode] where one could be
identified from the commit message.

== Core and Workbench Changes

// tag::core-entries[]
${coreEntries.map(entry => `* ${entry}`).join('\n')}
// end::core-entries[]
`;

const withCopilot = `= VS Code ${newVersion} Changelog (Full Upstream - includes GitHub Copilot extension)
:toc:
:toclevels: 1
:sectnums:

Bug fixes and enhancements merged from upstream \`release/${newVersion}\` into
\`release/${oldVersion}\`, covering the complete upstream change set, split into the
core/workbench changes (also applied to this fork) and the changes scoped to
the \`extensions/copilot\` built-in extension (NOT applied to this fork - see
link:v${newVersion}-changelog-without-copilot-extension.adoc[the fork changelog] for
what actually landed here). Each entry links to the originating pull request
on https://github.com/microsoft/vscode[microsoft/vscode] where one could be
identified from the commit message.

== Core and Workbench Changes

include::v${newVersion}-changelog-without-copilot-extension.adoc[tag=core-entries]

== GitHub Copilot Extension Changes (\`extensions/copilot\`, not applied to this fork)

${copilotEntries.map(entry => `* ${entry}`).join('\n')}
`;

fs.writeFileSync(path.join(repoRoot, withoutCopilotPath), withoutCopilot);
fs.writeFileSync(path.join(repoRoot, withCopilotPath), withCopilot);
console.log(`Wrote ${withoutCopilotPath}`);
console.log(`Wrote ${withCopilotPath}`);

const indexPath = path.join(repoRoot, 'documents/Changelog/index.adoc');
const index = fs.readFileSync(indexPath, 'utf8');
const sectionHeading = `== ${newVersion}`;
if (index.includes(sectionHeading)) {
	console.log(`index.adoc already has a "${sectionHeading}" section, leaving it untouched.`);
} else {
	const newSection = `${sectionHeading}\n\ninclude::chapters/v${newVersion}-changelog-without-copilot-extension.adoc[leveloffset=+2]\n\ninclude::chapters/v${newVersion}-changelog-with-copilot-extension.adoc[leveloffset=+2]\n\n`;
	// New version section goes first, right before the first existing "== " heading.
	const firstHeadingIndex = index.indexOf('== ');
	const updatedIndex = firstHeadingIndex === -1
		? `${index.trimEnd()}\n\n${newSection}`
		: index.slice(0, firstHeadingIndex) + newSection + index.slice(firstHeadingIndex);
	fs.writeFileSync(indexPath, updatedIndex);
	console.log('Linked new chapters from index.adoc');
}
