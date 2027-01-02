// Checks that the public pages name the version in package.json and that CHANGELOG.md describes it. The suite runs the
// same rules on each pull request. The release workflow also passes --release, so a tag with unfinished notes stops
// before the publish.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { releases, REPO_URL } from "./release-notes.mjs";

const VERSION = /(?<![\d.])\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?(?!\d|\.\d)/g, PRERELEASE = /-/;
// These pages show the current release only, so any other devtwin version in them is old.
export const CURRENT_ONLY = ["README.md", "site/src/content/docs/docs/getting-started/installation.md", "site/src/content/docs/docs/reference/cli.md"];

export function releaseProblems(root, { release = false } = {}) {
  const read = (file) => readFileSync(join(root, file), "utf8"), problems = [];
  const { version } = JSON.parse(read("package.json"));
  const changelog = read("CHANGELOG.md"), all = releases(changelog), newest = all[0];
  // Pages also name versions of Node.js and other tools. A version of devtwin is a prerelease or stands in the changelog.
  const ours = (one) => one === version || PRERELEASE.test(one) || all.some((entry) => entry.version === one);
  for (const file of CURRENT_ONLY) {
    const named = [...new Set(read(file).match(VERSION) ?? [])].filter(ours);
    if (!named.includes(version)) problems.push(`${file} does not name ${version}`);
    for (const old of named) if (old !== version) problems.push(`${file} still names ${old}`);
  }
  if (newest?.version !== version) problems.push(`the newest release in CHANGELOG.md is ${newest?.version ?? "missing"}, not ${version}`);
  else if (!newest.body) problems.push(`CHANGELOG.md says nothing about ${version}`);
  if (!changelog.includes(`[${version}]: ${REPO_URL}/releases/tag/v${version}\n`)) problems.push(`CHANGELOG.md has no link to the release ${version}`);
  if (!changelog.includes(`[Unreleased]: ${REPO_URL}/compare/v${version}...HEAD\n`)) problems.push(`the Unreleased link in CHANGELOG.md does not start at v${version}`);
  if (!read("docs/UPGRADING.md").includes(` to ${version}\n`)) problems.push(`docs/UPGRADING.md has no step to ${version}`);
  if (release && /^## \[Unreleased\][^\n]*\n\s*(?!\s*## \[)\S/m.test(changelog)) problems.push("CHANGELOG.md still has text under Unreleased");
  return problems;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--root");
  const problems = releaseProblems(resolve(at < 0 ? join(import.meta.dirname, "..") : args[at + 1]), { release: args.includes("--release") });
  process.stdout.write(JSON.stringify({ ok: problems.length === 0, problems }) + "\n");
  process.exitCode = problems.length ? 1 : 0;
}
