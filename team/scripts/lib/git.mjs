// What Git on this machine says. Nothing here uses the network, and nothing here throws: no answer is null.
import { spawnSync } from "node:child_process";

// Tells "Git says no" from "Git did not answer": true after a call that took too long or could not start.
let silent = false;
export const gitWasSilent = () => silent;
function run(command, args, cwd, timeout) {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" };
  const result = spawnSync(command, args, { cwd, timeout, env, encoding: "utf8", windowsHide: true, maxBuffer: 16 << 20, stdio: ["ignore", "pipe", "ignore"] });
  if (result.error && (command === "git" || result.error.code === "ETIMEDOUT")) silent = true;
  return result.error || result.status !== 0 ? null : result.stdout;
}
const git = (cwd, args) => run("git", ["-c", "core.fsmonitor=false", ...args], cwd, 4000);
const line = (text) => text === null ? null : text.trim() || null;

// The real host behind an SSH alias, or null when ssh is missing or gives no answer.
export function sshHost(host) {
  return /^hostname\s+(\S+)/im.exec(run("ssh", ["-G", host], undefined, 2000) ?? "")?.[1].toLowerCase() ?? null;
}
const isGithub = (host) => host === "github.com" || host === "ssh.github.com";

// owner/repo in lower case for a GitHub address, or null. The login in an address is dropped here and goes nowhere.
export function cleanRepo(remote, resolveHost = sshHost) {
  const text = String(remote ?? "").trim();
  let host, path, ssh = true, match;
  if ((match = /^(https?|ssh):\/\/(?:[^@/\s]*@)?([^/:@\s]+)(?::\d+)?\/(\S+)$/i.exec(text))) {
    ssh = match[1].toLowerCase() === "ssh";
    [, , host, path] = match;
  } else if ((match = /^(?:[^@/\\\s]+@)?([A-Za-z0-9][A-Za-z0-9._-]+):(?!\/\/)([^\\\s]+)$/.exec(text))) {
    // At least two characters before the colon: "C:/work" is a folder, not a host.
    [, host, path] = match;
  } else return null;
  host = host.toLowerCase();
  const repo = /^\/?([A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(path)?.[1].toLowerCase();
  if (!repo || /\/\.{1,2}$/.test(repo)) return null;
  if (isGithub(host)) return repo;
  if (!ssh || !/^[a-z0-9][a-z0-9._-]*$/.test(host)) return null;
  const real = resolveHost(host);
  if (real === null) return !host.includes(".") && host.includes("github") ? repo : null;
  return isGithub(real) ? repo : null;
}
export const repoOf = (cwd) => cleanRepo(line(git(cwd, ["config", "--get", "remote.origin.url"])));
export const rootOf = (cwd) => line(git(cwd, ["rev-parse", "--show-toplevel"]));
export const branchOf = (cwd) => line(git(cwd, ["symbolic-ref", "--quiet", "--short", "HEAD"]));
export const fullCommit = (cwd, commit) => line(git(cwd, ["rev-parse", "--verify", "--quiet", commit + "^{commit}"]));

// Where a branch with exactly this name is: here, and on origin as of the last fetch or push.
export function whereIs(cwd, branch) {
  const has = (ref) => git(cwd, ["show-ref", "--verify", "--quiet", ref + branch]) !== null;
  return { local: has("refs/heads/"), origin: has("refs/remotes/origin/") };
}
// Whether origin has this commit, as of the last fetch or push here.
export function isPushed(cwd, commit) {
  const out = git(cwd, ["for-each-ref", "--count=1", "--format=%(refname)", "--contains", commit, "refs/remotes/origin"]);
  return out === null ? null : out.trim() !== "";
}
// Whether this branch on origin has the commit. False also when origin has no such branch.
export const originHas = (cwd, branch, commit) => git(cwd, ["merge-base", "--is-ancestor", commit, "refs/remotes/origin/" + branch]) !== null;
export function unpushedCount(cwd, branch) {
  const out = line(git(cwd, ["rev-list", "--count", branch ? "refs/heads/" + branch : "HEAD", "--not", "--remotes=origin"]));
  return out === null ? null : Number(out);
}
// Paths that are changed and not committed, or null when Git gave no answer.
export function changedFiles(cwd) {
  const out = git(cwd, ["status", "--porcelain=v1", "-z", "--untracked-files=normal", "--ignore-submodules=all", "--no-renames"]);
  return out === null ? null : out.split("\0").filter(Boolean).map((entry) => entry.slice(3));
}
// Commits on this branch that this person made since the start of the session. A pull brings commits of others, and
// another branch has older ones, so neither counts.
export function ownCommitsSince(cwd, ms, head) {
  const email = line(git(cwd, ["config", "--get", "user.email"]));
  if (!email) return 0;
  const out = git(cwd, ["rev-list", "--count", "--fixed-strings", "--since=@" + Math.floor(ms / 1000), "--committer=<" + email + ">", "HEAD", ...(head ? ["^" + head] : [])]);
  return Number(line(out) ?? 0);
}
// Where the work stands: what a handoff needs to fill repo, branch, commit and pushed with the truth.
export function here(cwd) {
  const repo = repoOf(cwd);
  if (!repo) return { repo: null };
  const commit = fullCommit(cwd, "HEAD");
  return { repo, branch: branchOf(cwd), commit, pushed: commit ? isPushed(cwd, commit) : null, uncommitted_files: changedFiles(cwd)?.length ?? null };
}
