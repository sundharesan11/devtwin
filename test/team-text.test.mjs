// The team plugin's text checks and project addresses. Values that look like a login, an address or a secret are joined
// from parts, so that the package audit does not take this file for a leak.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { checkFields, FIELD_LIMIT, refusal } from "../team/scripts/lib/checks.mjs";
import { refusals } from "../team/scripts/lib/patterns.mjs";
import { cleanRepo } from "../team/scripts/lib/git.mjs";
import { oneLine, slug } from "../team/scripts/lib/text.mjs";

const AT = "@", GH = "github.com", D = "acme/demo";
// [remote, what ssh answers for the host (undefined = must not be asked, null = no ssh), expected]
const ADDRESSES = [
  ["https://" + GH + "/acme/demo.git", undefined, D],
  ["https://" + GH + "/Acme/Demo", undefined, D],
  ["https://" + GH + "/acme/demo/", undefined, D],
  ["https://someone" + AT + GH + "/acme/demo.git", undefined, D],
  ["https://someone:not-a-real-value" + AT + GH + "/acme/demo.git", undefined, D],
  ["git" + AT + GH + ":acme/demo.git", undefined, D],
  ["ssh://git" + AT + GH + "/acme/demo.git", undefined, D],
  ["ssh://git" + AT + "ssh." + GH + ":443/acme/demo.git", undefined, D],
  ["git" + AT + "github-work:acme/demo.git", GH, D],
  ["git" + AT + "work:acme/demo.git", "ssh." + GH, D],
  ["git" + AT + "github-work:acme/demo.git", null, D],
  ["git" + AT + "work:acme/demo.git", null, null],
  ["git" + AT + "github-work:acme/demo.git", "git.example.com", null],
  ["git" + AT + GH + ".example.com:acme/demo.git", GH + ".example.com", null],
  ["https://gitlab.com/acme/demo.git", undefined, null],
  ["https://" + GH + "/acme/demo/tree/main", undefined, null],
  ["/tmp/somewhere/demo.git", undefined, null],
  ["C:\\work\\demo.git", undefined, null],
  ["C:/work/demo.git", undefined, null],
  ["", undefined, null],
  ["acme/demo", undefined, null],
  ["git" + AT + "-oProxyCommand=x:acme/demo", undefined, null]
];
test("team plugin gives only owner/repo for every form of a GitHub address", () => {
  for (const [remote, host, expected] of ADDRESSES) {
    const result = cleanRepo(remote, () => { if (host === undefined) assert.fail("ssh asked for " + remote); return host; });
    assert.equal(result, expected, remote);
  }
});

const reasonsFor = (kind, text) => refusals(kind, text).map((x) => x.reason);
const TABLE = JSON.parse(readFileSync(new URL("./fixtures/team-text-cases.json", import.meta.url), "utf8")).cases;
test("team plugin gives the results of the table that it shares with the store", () => {
  assert.ok(TABLE.length >= 265);
  const wrong = [];
  for (const row of TABLE) for (const kind of ["handoff", "lesson"]) {
    const reason = reasonsFor(kind, row.text.replaceAll("¦", ""))[0] ?? null;
    if (reason !== row[kind]) wrong.push(kind + " " + JSON.stringify(row.text) + ": " + reason + ", expected " + row[kind]);
  }
  assert.deepEqual(wrong, []);
});
test("team plugin takes no random id for a phone number", () => {
  for (let i = 0; i < 20_000; i++) { const id = randomUUID(); assert.deepEqual(reasonsFor("handoff", "Id " + id + " and " + id.replaceAll("-", "")), [], id); }
});
test("team plugin lets a lesson show where a value goes", () => {
  for (const text of ["api" + "_key: getKey1(name)", "pass" + "word=$DB_PASS1", "tok" + "en: <your-token-1>", "postgres" + "://app:${PW1}" + AT + "db/x", "The token expired after 1 hour."])
    assert.deepEqual(reasonsFor("lesson", text), [], text);
});
const reasons = (kind, fields) => checkFields(kind, fields).problems.map((x) => x.field + ": " + x.reason);
const SECRET = "ghp" + "_" + "a1B2c3D4e5F6g7H8i9J0k1L2";
test("team plugin finds a secret in every part of a call and never repeats it", () => {
  assert.deepEqual(reasons("lesson", { tags: ["ok", SECRET] }), ["tags: secret"]);
  assert.deepEqual(reasons("lesson", { source_artifact: { path: SECRET } }), ["source_artifact.path: secret"]);
  assert.deepEqual(reasons("handoff", { id: SECRET, commit: SECRET }), ["id: secret", "commit: secret"]);
  assert.ok(!refusal(checkFields("lesson", { problem: SECRET, [SECRET]: "x" }).problems.filter((x) => x.field === "problem")).includes(SECRET));
});
test("team plugin only warns about personal data and hidden characters in a lesson", () => {
  const cases = { "an email address": "Ask sam" + AT + "example.com", "a phone number": "Call +1 (555) 010-9999", "a home folder path": "See C:\\Us" + "ers\\sam\\notes.md", "hidden characters": "a\u001b[2Kb\u202e" };
  for (const [name, text] of Object.entries(cases)) assert.deepEqual(checkFields("lesson", { solution: text, title: text }), { problems: [], warnings: ["Look again: " + name + " in solution, title."] });
  assert.deepEqual(checkFields("lesson", { doc_body: "# Fix\r\n\r\n\t- see ~/.config and /tmp\n" }), { problems: [], warnings: [] });
});
test("team plugin limits the length of every field", () => {
  assert.deepEqual(reasons("lesson", { doc_body: "a ".repeat(FIELD_LIMIT / 2) }), []);
  assert.deepEqual(reasons("lesson", { doc_body: "a".repeat(FIELD_LIMIT + 1) }), ["doc_body: too-long"]);
  assert.deepEqual(reasons("handoff", { done: "a".repeat(501), task: "t".repeat(121), next: "a".repeat(500) }), ["done: too-long", "task: too-long"]);
  assert.deepEqual(reasons("handoff", { done: null }), ["done: wrong-form"]);
});
test("team plugin does not check ids and addresses for personal data", () => {
  assert.deepEqual(reasons("handoff", { id: "9876543210", commit: "9876543210", repo: "acme/demo", from_holder: "sam" + AT + "example.com" }), []);
});
test("team plugin refuses a repository address with a login", () => {
  assert.ok(reasons("lesson", { repo: "https://someone" + AT + GH + "/acme/demo" }).includes("repo: login"));
  assert.deepEqual(reasons("lesson", { repo: "acme/demo", source_repo: "acme/demo" }), []);
});
test("team plugin prints foreign text as one visible line", () => {
  assert.equal(oneLine("a\r\n[plugin:x]\u001b[2K\u202eb"), "a [plugin:x]\\u{1b}[2K\\u{202e}b");
  assert.equal(oneLine("x".repeat(100), 10), "x".repeat(9) + "…");
  assert.equal(slug("  Fix: the Login! "), "fix-the-login");
});
