// Reads the JSON a hook gets, and settles calls that ended without an event.
import { readFileSync, statSync } from "node:fs";
import { closeDraft, keepWaiting, waiting } from "./drafts.mjs";

const PEOPLE = new Set(["cli", "claude-vscode", "claude-desktop", "orca"]);
// True only when a person surely sits in front of the session. Anything unknown counts as nobody.
export const attended = (env = process.env) => PEOPLE.has(env.CLAUDE_CODE_ENTRYPOINT) && env.CLAUDE_CODE_SESSION_ATTENDED !== "0";

export async function readInput() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/, ""));
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("the hook input is no object");
  return input;
}
const MAX_TRANSCRIPT = 128 << 20;
// How a call ended, from the session's transcript: "declined", "open" (no result yet) or "unclear". The "no" of a person
// and the automatic refusal in a session without a person have the same toolDenialKind. Only the entry point and the
// source of the decision tell them apart. A "no" where nobody sat (call.attended is false) is never a person's. This file's form is internal to Claude Code, so every doubt is "unclear".
export function howItEnded(call) {
  try {
    if (statSync(call.transcript).size > MAX_TRANSCRIPT) return "unclear";
    for (const text of readFileSync(call.transcript, "utf8").split("\n")) {
      if (!text.includes(call.id) || !text.includes("tool_result")) continue;
      let row;
      try { row = JSON.parse(text); } catch { continue; }
      if (!Array.isArray(row.message?.content) || !row.message.content.some((x) => x?.type === "tool_result" && x.tool_use_id === call.id)) continue;
      return row.toolDenialKind === "user-rejected" && call.attended !== false && PEOPLE.has(row.entrypoint) && row.permissionDecision?.source !== "config" ? "declined" : "unclear";
    }
    return "open";
  } catch { return "unclear"; }
}
// With a session, only the calls of that one.
export function settle(now = Date.now(), session = null) {
  for (const draft of waiting()) if (draft.call && (!session || draft.session === session)) {
    const end = howItEnded(draft.call);
    if (end === "declined") closeDraft(draft, "declined");
    // An open question may still be on the screen of another session. After ten minutes the draft is offered again.
    else if (end === "unclear" || now - draft.call.at > 600_000) keepWaiting(draft);
  }
}
