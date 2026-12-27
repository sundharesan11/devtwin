// Runs before every call that writes to the team's store. It refuses a text that must not leave, or lets Claude Code ask
// the person. Claude Code shows the fields of the call itself, so the question adds warnings only and never repeats the
// text. If this script fails, the save must not go through: every error ends with exit code 2, and "onFailure": "block"
// in hooks.json covers the case that the script cannot start.
import { checkFields, refusal } from "./lib/checks.mjs";
import { flagOnce, putDraft } from "./lib/drafts.mjs";
import { cleanRepo, fullCommit, isPushed, repoOf } from "./lib/git.mjs";
import { readInput } from "./lib/session.mjs";
import { oneLine } from "./lib/text.mjs";

const EVERYONE = "Everyone in your team can read this.", LONG_ROWS = 15;
// About how many lines the fields need in a window of normal width.
const rowsOf = (fields) => Object.values(fields).reduce((sum, value) => sum + (typeof value === "string" ? value : JSON.stringify(value) ?? "").split("\n").reduce((n, text) => n + Math.max(1, Math.ceil(text.length / 100)), 0), 0);
function answer(decision, reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision, permissionDecisionReason: reason } }));
}

// Compares commit and pushed with Git on this machine, so that the question shows the truth.
function pushProblem(fields, cwd) {
  if (fields.commit === undefined) return fields.pushed === undefined ? null : { field: "pushed", reason: "there is no commit to go with it", fix: "Add the commit, or leave out pushed." };
  const commit = String(fields.commit), named = cleanRepo(fields.repo, () => null) ?? String(fields.repo ?? "").toLowerCase();
  if (!/^[0-9a-f]{7,40}$/i.test(commit)) return { field: "commit", reason: "not a commit", fix: "Give 7 to 40 hexadecimal characters." };
  if (repoOf(cwd) !== named) return { field: "commit", reason: "the present folder is not a clone of this repository, so nobody can check it", fix: "Go to the project's folder, or leave out commit and pushed." };
  const full = fullCommit(cwd, commit), pushed = full ? isPushed(cwd, full) : null;
  if (pushed === null) return { field: "commit", reason: "Git does not know it on this machine", fix: "Take the commit from git rev-parse HEAD, or leave out commit and pushed." };
  if (fields.pushed !== pushed) return { field: "pushed", reason: "Git says that this commit is " + (pushed ? "" : "not ") + "pushed", fix: "Send pushed: " + pushed + (pushed ? "." : ", or push first with the person's yes.") };
  return null;
}

function decide(input) {
  const tool = /__(log_learning|supersede_learning|register_project|save_handoff|delete_handoff|take_handoff)$/.exec(String(input.tool_name))?.[1], fields = input.tool_input;
  if (!tool || !fields || typeof fields !== "object") throw new Error("the call has no known tool or no fields");
  if (tool === "take_handoff") {
    if (fields.from_holder) answer("ask", oneLine(fields.from_holder, 100) + " still holds this task.\nWith your yes it is yours, and the store records that you took it.");
    return;
  }
  const kind = tool.endsWith("handoff") ? "handoff" : "lesson";
  const { problems, warnings } = checkFields(kind, fields);
  if (tool === "save_handoff" && !problems.length) { const problem = pushProblem(fields, input.cwd); if (problem) problems.push(problem); }
  if (problems.length) return answer("deny", refusal(problems));

  // The private copy. A problem with it is no reason to stop the save: the person still sees and approves the text.
  try {
    flagOnce(input.session_id, "noted");
    if (tool === "log_learning" || tool === "save_handoff") putDraft({ kind, fields, project: repoOf(input.cwd), session: input.session_id, call: { id: input.tool_use_id, transcript: input.transcript_path, at: Date.now() } });
  } catch { /* No copy this time. */ }

  const lines = {
    log_learning: [EVERYONE + " Project: " + (fields.repo ? oneLine(fields.repo, 100) : "none named")],
    supersede_learning: ["This hides a lesson for everyone in your team.", "The call has only an id. If Claude did not name the lesson's title above, say no."],
    register_project: ["This adds a project to your team's store.", EVERYONE],
    // A store can mark these two, and then Claude Code asks by itself and shows no text of a hook. Both together still
    // give one question. Without the mark, this answer is the question.
    save_handoff: [EVERYONE, fields.pushed === false && "This commit is not pushed, so a colleague cannot get it yet."],
    delete_handoff: ["This deletes the handoff with all its versions, for everyone.", "The call has only an id. If Claude did not name the task above, say no."]
  }[tool];
  // In a session without a person, Claude reads this text as the reason why the call was refused.
  if (/^sdk-/.test(process.env.CLAUDE_CODE_ENTRYPOINT ?? "")) lines.push("If nobody can answer here, nothing is saved. A lesson or handoff then waits as a draft on this machine.");
  const rows = rowsOf(fields);
  if (rows > LONG_ROWS) lines.push("Long text, about " + rows + " lines. Page Up or the mouse wheel shows the beginning.");
  // Five lines at most, because Claude Code cuts a longer text.
  const all = [...lines, ...warnings].filter(Boolean);
  answer("ask", [...all.slice(0, 4), all.slice(4).join(" ")].filter(Boolean).join("\n"));
}

try { decide(await readInput()); }
catch (error) {
  process.stderr.write("devtwin could not check this text, so nothing was sent: " + oneLine(error?.message, 200) + "\n");
  process.exitCode = 2;
}
