// A small MCP server on standard input and output. It writes, lists and removes drafts on this machine. It has no
// network access and sends nothing: only the store's own tools do that, after the person said yes.
import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { createInterface } from "node:readline";
import { checkFields, refusal } from "./lib/checks.mjs";
import { getDraft, KEEP_DAYS, putDraft, removeDraft, titleOf, waiting } from "./lib/drafts.mjs";
import { here } from "./lib/git.mjs";
import { oneLine } from "./lib/text.mjs";

const { version } = JSON.parse(readFileSync(new URL("../.claude-plugin/plugin.json", import.meta.url), "utf8"));
const FOLDER = { type: "string", description: "Absolute path of the folder you work in, if it is not the folder where the session started" };
const TOOLS = [
  {
    name: "save_draft",
    description: "Write a lesson or a handoff to this machine, before you call the store. Sends nothing. The answer has the project, branch, commit and pushed as Git knows them: use these for the store's tool. A second draft with the same title or task replaces the first.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["lesson", "handoff"] },
        fields: { type: "object", description: "The arguments for the store's tool. Lesson (log_learning): title, problem, solution, and root_cause, tags, repo if known. Handoff (save_handoff): task, next, and done, blocked_by, do_not_touch, finish_line, branch, pull_request, ticket if known." },
        folder: FOLDER
      },
      required: ["kind", "fields"]
    }
  },
  {
    name: "list_drafts",
    description: "List the drafts that wait on this machine. With an id: one draft with its full text. Also says which project the folder belongs to.",
    inputSchema: { type: "object", properties: { id: { type: "string" }, folder: FOLDER } }
  },
  {
    name: "drop_draft",
    description: "Remove one draft from this machine. Only when the person does not want it, or it is already saved.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] }
  }
];
const START = process.env.CLAUDE_PROJECT_DIR;
const folderOf = (args) => [args.folder, START].find((x) => typeof x === "string" && isAbsolute(x)) ?? process.cwd();

const handlers = {
  save_draft(args) {
    const { kind, fields } = args;
    if (!["lesson", "handoff"].includes(kind)) throw new Error("kind must be lesson or handoff.");
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new Error("fields must be an object.");
    const needed = kind === "lesson" ? ["title", "problem", "solution"] : fields.state === "done" ? ["task"] : ["task", "next"];
    const missing = needed.filter((name) => typeof fields[name] !== "string" || !fields[name].trim());
    if (missing.length) throw new Error("Missing: " + missing.join(", ") + ".");
    const { problems, warnings } = checkFields(kind, fields);
    if (problems.length) throw new Error(refusal(problems));
    const place = here(folderOf(args)), draft = putDraft({ kind, fields, project: place.repo, session: process.env.CLAUDE_CODE_SESSION_ID });
    return { id: draft.id, state: draft.state, here: place, warnings, next: "Call the store's tool with the same " + (kind === "lesson" ? "title" : "task") + ". If there is no such tool or it fails, say in one line that the draft waits, and go on." };
  },
  list_drafts(args) {
    if (args.id !== undefined) {
      const draft = getDraft(String(args.id));
      if (!draft) throw new Error("There is no draft with this id.");
      return { draft: { id: draft.id, kind: draft.kind, state: draft.state, project: draft.project, updated: draft.updated, fields: draft.fields ?? null } };
    }
    return { drafts: waiting().map((x) => ({ id: x.id, kind: x.kind, project: x.project, title: oneLine(titleOf(x.kind, x.fields), 120), updated: x.updated })), kept_days: KEEP_DAYS, here: here(folderOf(args)) };
  },
  drop_draft(args) {
    const id = String(args.id), draft = getDraft(id);
    if (!draft) throw new Error("There is no draft with this id.");
    removeDraft(id);
    return { removed: id };
  }
};

function reply(message) {
  const { method, params = {} } = message;
  if (method === "initialize") return { protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "devtwin", version } };
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: TOOLS };
  if (method === "tools/call" && Object.hasOwn(handlers, params.name)) {
    try { return { content: [{ type: "text", text: JSON.stringify(handlers[params.name](params.arguments ?? {}), null, 2) }] }; }
    catch (error) { return { isError: true, content: [{ type: "text", text: String(error?.message ?? error) }] }; }
  }
  return null;
}
for await (const text of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let message;
  try { message = JSON.parse(text); } catch { continue; }
  if (message?.id === undefined || typeof message.method !== "string") continue;
  const result = reply(message);
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: message.id, ...(result ? { result } : { error: { code: -32601, message: "Unknown method or tool" } }) }) + "\n");
}
