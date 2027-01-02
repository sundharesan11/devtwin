// Reads the releases from CHANGELOG.md. The release workflow prints one release into the draft GitHub release, and the
// website builds its "What's new" page from the same text (site/src/content.config.ts), so the two never differ.
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_URL = "https://github.com/sundharesan11/devtwin";

// A relative link works only inside the repository. Elsewhere it must name the file at the tag of its release.
const absoluteLinks = (text, version) =>
  text.replace(/\]\((?![a-z][a-z0-9+.-]*:|[#/])([^)\s]+)\)/gi, (_, path) => `](${REPO_URL}/blob/v${version}/${path})`);

// Every `## [version]` section in file order, newest first. Unreleased is not a release, and the link definitions at
// the end of the file are not text.
export function releases(changelog) {
  const parts = changelog.split(/^## \[([^\]\n]+)\][^\n]*\n/m), out = [];
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] === "Unreleased") continue;
    out.push({ version: parts[i], body: absoluteLinks(parts[i + 1].replace(/^\[[^\]\n]+\]: \S+\n?/gm, "").trim(), parts[i]) });
  }
  return out;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const version = process.argv[2];
  const found = releases(readFileSync(join(import.meta.dirname, "../CHANGELOG.md"), "utf8")).find((r) => r.version === version);
  if (found?.body) process.stdout.write(found.body + "\n");
  else {
    process.stderr.write(`CHANGELOG.md has no text for ${version ?? "(no version given)"}\n`);
    process.exitCode = 1;
  }
}
