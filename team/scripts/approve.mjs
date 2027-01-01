// Runs before every call that writes to the team's store. It refuses a text that must not leave, or lets Claude Code ask
// the person. Claude Code shows the fields of the call itself, so the question adds warnings only and never repeats the
// text. If this script fails, the save must not go through: every error ends with exit code 2, and "onFailure": "block"
// in hooks.json covers the case that the script cannot start.
import { createHash } from "node:crypto";
import { checkFields, refusal } from "./lib/checks.mjs";
import { flagOnce, putDraft } from "./lib/drafts.mjs";
import { cleanRepo, fullCommit, gitWasSilent, isPushed, originHas, repoOf, whereIs } from "./lib/git.mjs";
import { personThere, readInput, settle } from "./lib/session.mjs";
import { oneLine } from "./lib/text.mjs";

const EVERYONE = "Everyone in your team can read this.", LONG_ROWS = 15;
// About how many lines the fields need in a window of normal width.
const rowsOf = (fields) => Object.values(fields).reduce((sum, value) => sum + (typeof value === "string" ? value : JSON.stringify(value) ?? "").split("\n").reduce((n, text) => n + Math.max(1, Math.ceil(text.length / 100)), 0), 0);
function answer(decision, reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision, permissionDecisionReason: reason } }));
}

// Compares branch, commit and pushed with Git on this machine, so that the question shows the truth. Gives a problem, or a
// line for the question, or nothing. Stops at the first call that Git leaves without an answer: a slow Git refuses nothing.
const UNCHECKED = { line: "Git gave no answer, so the branch was not checked. The same holds for commit and pushed." };
function checkWork(fields, repo, cwd) {
  const problem = (field, reason, fix) => ({ problem: { field, reason, fix } });
  const { branch } = fields, hasBranch = branch !== undefined, hasCommit = fields.commit !== undefined;
  if (!hasCommit && !hasBranch) return fields.pushed === undefined ? {} : problem("pushed", "there is no commit to go with it", "Add the commit, or leave out pushed.");
  const commit = String(fields.commit), named = cleanRepo(fields.repo, () => null) ?? String(fields.repo ?? "").toLowerCase();
  if (hasCommit && !/^[0-9a-f]{7,40}$/i.test(commit)) return problem("commit", "not a commit", "Give 7 to 40 hexadecimal characters.");
  if (gitWasSilent()) return UNCHECKED;
  if (repo !== named) {
    if (hasCommit || fields.pushed !== undefined) return problem(hasCommit ? "commit" : "pushed", "the present folder is not a clone of this repository, so nobody can check it", "Go to the project's folder, or leave out commit and pushed.");
    return { line: "This folder is not a clone of the project, so the branch was not checked." };
  }
  const place = hasBranch ? whereIs(cwd, branch) : null;
  if (gitWasSilent()) return UNCHECKED;
  if (place && !place.local && !place.origin) return problem("branch", "Git knows it neither here nor on origin", "Take the name from git branch --show-current, or run git fetch first. If the branch is gone, leave it out.");
  if (!hasCommit) return problem("commit", "missing for this branch", "Send commit and pushed too, as save_draft gives them.");
  const full = fullCommit(cwd, commit), pushed = full ? isPushed(cwd, full) : null;
  if (gitWasSilent()) return UNCHECKED;
  if (pushed === null) return problem("commit", "Git does not know it on this machine", "Take the commit from git rev-parse HEAD" + (hasBranch ? "." : ", or leave out commit and pushed."));
  if (fields.pushed !== pushed) return problem("pushed", "Git says that this commit is " + (pushed ? "" : "not ") + "pushed", "Send pushed: " + pushed + (pushed ? "." : ", or push first with the person's yes."));
  if (!pushed) return { line: "This commit is not pushed, so a colleague cannot get it yet." };
  // Finished work is often merged, and its branch is gone from origin.
  if (!place || fields.state === "done") return {};
  const there = originHas(cwd, branch, full);
  if (gitWasSilent()) return UNCHECKED;
  return there ? {} : { line: "Branch " + oneLine(branch, 80) + " on origin does not have this commit." };
}

// On a tool with the store's mark, Claude Code asks by itself and the person sees no line of this hook. So Claude hears
// about a finding first, once for the same text in a session. Only a hash of the text is kept. If that is not possible,
// the question comes at once.
function firstTime(session, tool, fields, warnings) {
  // Adding the missing title is not a new text. The findings are part of the key, so that one in the title is still told.
  const rows = Object.entries(fields).filter(([name]) => tool !== "supersede_learning" || name !== "title").sort();
  const text = JSON.stringify([tool, rows, warnings]);
  try { return flagOnce(session, "told-" + createHash("sha256").update(text).digest("hex").slice(0, 16)); } catch { return false; }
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
  // The question shows only the fields, and nobody can tell what an id stands for. The store refuses a task that does not
  // belong to the id. Claude may not have read the skill, so the way on is in the refusal.
  if (tool === "delete_handoff" && !(typeof fields.task === "string" && fields.task.trim())) problems.push({ field: "task", reason: "missing", fix: "Read the handoff with list_handoffs and its id, tell the person in the chat which task you will delete, then call delete_handoff again with id and task." });
  const saves = tool === "log_learning" || tool === "save_handoff", repo = saves ? repoOf(input.cwd) : null;
  const work = tool === "save_handoff" && !problems.length ? checkWork(fields, repo, input.cwd) : {};
  if (work.problem) problems.push(work.problem);
  if (problems.length) return answer("deny", refusal(problems));
  const once = [];
  if (warnings.length) once.push(warnings.join(" ") + " The question may not show this to the person. Take it out and call again. If it must stay, tell the person in one line what is in the text and why, and call again with the same text.");
  // An older store has no field for the title, and a hook does not see the fields that a tool has. So never more than once.
  const untitled = tool === "supersede_learning" && !(typeof fields.title === "string" && fields.title.trim());
  if (untitled) once.push("title (missing): the question would show only an id. Send the exact title of the old lesson as title. If the tool has no such field, tell the person that title in one line, and call again with the same fields.");
  if (once.length && firstTime(input.session_id, tool, fields, warnings)) return answer("deny", "Refused once by devtwin, nothing was sent. " + once.join(" "));

  // The private copy. A problem with it is no reason to stop the save: the person still sees and approves the text.
  try {
    flagOnce(input.session_id, "noted");
    // A refusal without a person gives no event. Without this, the same text would wait twice.
    if (saves) {
      settle(Date.now(), input.session_id);
      putDraft({ kind, fields, project: repo, session: input.session_id, call: { id: input.tool_use_id, transcript: input.transcript_path, at: Date.now(), attended: personThere(input.session_id) } });
    }
  } catch { /* No copy this time. */ }

  // A store should mark all these tools. Then Claude Code asks by itself and shows no text of a hook, and both together
  // still give one question. The mark tells a program that hosts Claude Code that a person must answer. Without it, this
  // answer is the question, and such a program can say yes to it.
  const lines = {
    log_learning: [EVERYONE + " Project: " + (fields.repo ? oneLine(fields.repo, 100) : "none named")],
    supersede_learning: ["This hides a lesson for everyone in your team.", untitled ? "The call has only an id. If Claude did not name the lesson's title above, say no." : "If the title in this call is not the lesson you mean, say no."],
    register_project: ["This adds a project to your team's store.", EVERYONE],
    save_handoff: [EVERYONE, work.line],
    delete_handoff: ["This deletes the handoff with all its versions, for everyone.", "If the task in this call is not the one you mean, say no."]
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
