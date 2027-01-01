// Drafts on this machine: one JSON file for each, in the plugin's data folder. The states are waiting, saved and
// declined. A saved or declined draft keeps its id and its dates, not its text.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { slug } from "./text.mjs";

const DAY = 86_400_000;
export const KEEP_DAYS = 30;
const ID = /^d_[a-f0-9]{8}$/;
const SESSION = /^[A-Za-z0-9_-]{1,100}$/;

// The Git repository around a folder, without a call to Git: every hook comes through here.
function repositoryAround(folder) {
  for (let at = realpathSync(folder); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}
// The folder itself may not exist yet, so links are followed from the nearest parent that does.
function realPath(path) { return existsSync(path) || dirname(path) === path ? realpathSync(path) : join(realPath(dirname(path)), basename(path)); }
function isInside(path, parent) {
  const way = relative(parent, path);
  return way !== ".." && !way.startsWith(".." + sep) && !isAbsolute(way);
}
// Never a relative path, never a placeholder that nobody filled in, never a folder in the person's repository: a draft
// there could be committed.
function dataFolder(name) {
  const root = process.env.CLAUDE_PLUGIN_DATA;
  if (!root || !isAbsolute(root) || root.includes("${")) throw new Error("devtwin has no data folder: CLAUDE_PLUGIN_DATA is missing or is not an absolute path. Nothing was written.");
  const start = process.env.CLAUDE_PROJECT_DIR, project = repositoryAround(start && isAbsolute(start) && existsSync(start) ? start : process.cwd());
  if (project && isInside(realPath(root), project)) throw new Error("devtwin's data folder is inside this repository, so a draft could be committed. Nothing was written.");
  const folder = join(root, name);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  return folder;
}
// Written beside the target and renamed, so that a reader never sees half a file.
function writeJson(path, value) {
  const part = path + "." + randomBytes(4).toString("hex") + ".part", text = JSON.stringify(value, null, 2) + "\n";
  writeFileSync(part, text, { mode: 0o600 });
  try { renameSync(part, path); } catch {
    // Windows refuses the rename while another program reads the file.
    try { writeFileSync(path, text, { mode: 0o600 }); } finally { rmSync(part, { force: true }); }
  }
}
function readJson(path) { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } }

const fileOf = (id) => join(dataFolder("drafts"), id + ".json");
export function allDrafts() {
  return readdirSync(dataFolder("drafts")).filter((name) => name.endsWith(".json")).map((name) => readJson(fileOf(name.slice(0, -5))))
    .filter((x) => x && ID.test(x.id) && typeof x.state === "string").sort((a, b) => a.created < b.created ? -1 : 1);
}
export const waiting = () => allDrafts().filter((x) => x.state === "waiting" && x.fields && typeof x.fields === "object");
export const getDraft = (id) => ID.test(id) ? readJson(fileOf(id)) : null;
export const removeDraft = (id) => { if (ID.test(id)) rmSync(fileOf(id), { force: true }); };
export const titleOf = (kind, fields) => String((kind === "handoff" ? fields.task : fields.title) ?? "");

// A second draft of the same lesson or task in the same project replaces the text of the first. A draft whose question is
// open keeps its text, because that save can still fail. A draft without a project was written outside a repository. The
// same session means the same draft, also after it moved to another project.
export function putDraft({ kind, fields, project, session, call }) {
  const key = slug(titleOf(kind, fields)), now = new Date().toISOString();
  const belongs = (x) => !x.project || x.project === project || (session && x.session === session);
  const old = waiting().find((x) => x.kind === kind && !x.call && belongs(x) && slug(titleOf(kind, x.fields)) === key);
  const draft = {
    id: old?.id ?? "d_" + randomBytes(4).toString("hex"), kind, state: "waiting", project: project ?? old?.project ?? null,
    created: old?.created ?? now, updated: now, session: session ?? old?.session ?? null, call: call ?? null, fields
  };
  writeJson(fileOf(draft.id), draft);
  return draft;
}
export function closeDraft(draft, state, storeId = null) {
  writeJson(fileOf(draft.id), { id: draft.id, kind: draft.kind, state, project: draft.project, created: draft.created, updated: new Date().toISOString(), storeId });
}
// The call ended without a yes and without a no. The draft waits and may be offered again.
export const keepWaiting = (draft) => writeJson(fileOf(draft.id), { ...draft, call: null });
export const draftOfCall = (toolUseId) => toolUseId ? waiting().find((x) => x.call?.id === toolUseId) ?? null : null;

// What one session did, as small files. A flag file is created once, so two hooks at the same time cannot lose it.
function sessionFile(session, name) {
  if (!SESSION.test(session ?? "")) throw new Error("no session id");
  return join(dataFolder("sessions"), session + "." + name + ".json");
}
export function flagOnce(session, name, value = {}) {
  try { writeFileSync(sessionFile(session, name), JSON.stringify(value), { flag: "wx", mode: 0o600 }); return true; }
  catch (error) { if (error.code === "EEXIST") return false; throw error; }
}
export const readFlag = (session, name) => readJson(sessionFile(session, name));
export const removeFlag = (session, name) => rmSync(sessionFile(session, name), { force: true });
export const writeFlag = (session, name, value) => writeJson(sessionFile(session, name), value);
// The newest session in this folder that left changes behind.
export function lastWork(root, exceptSession) {
  const folder = dataFolder("sessions");
  return readdirSync(folder).filter((name) => name.endsWith(".work.json") && name !== exceptSession + ".work.json").map((name) => readJson(join(folder, name)))
    .filter((x) => x?.root === root).sort((a, b) => b.at - a.at)[0] ?? null;
}
export function cleanUp(now = Date.now()) {
  for (const kind of ["drafts", "sessions"]) {
    const folder = dataFolder(kind);
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      try {
        const created = kind === "drafts" ? Date.parse(readJson(path)?.created) : NaN;
        if (now - (Number.isNaN(created) ? statSync(path).mtimeMs : created) > KEEP_DAYS * DAY) rmSync(path, { force: true });
      } catch { /* Another session removed it. */ }
    }
  }
}
