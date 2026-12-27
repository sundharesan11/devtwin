// The checks on a call before it may leave this machine. These are patterns: they cannot know that a word is a person's
// name. A problem names the field and the fix, never the text that failed.
import { lessonWarnings, refusals } from "./patterns.mjs";
import { oneLine } from "./text.mjs";

export const FIELD_LIMIT = 6000;

// Every text in the call with the name of its field. Names of fields are texts too: they are sent.
function texts(value, field = "") {
  if (typeof value === "string") return [[field, value]];
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((child) => texts(child, field));
  return Object.entries(value).flatMap(([key, child]) => {
    const name = field ? field + "." + key : key;
    return [[name, key], ...texts(child, name)];
  });
}
// Ids and addresses: only a secret can be wrong in them.
const NOT_PROSE = new Set(["id", "commit", "repo", "source_repo", "from_holder", "source_artifact.sha256"]);
const limitOf = (kind, field) => kind !== "handoff" ? FIELD_LIMIT : field === "task" ? 120 : 500;

// { problems: [{ field, reason, fix }], warnings: [text] }. A problem refuses the call. A warning is shown in the question.
export function checkFields(kind, fields) {
  const problems = [], warnings = new Map();
  for (const [path, text] of texts(fields)) {
    const field = oneLine(path, 40), prose = !NOT_PROSE.has(path), limit = limitOf(kind, path);
    // The length first, as in the store: a text that is too long is not searched.
    if (text.length > limit) { problems.push({ field, reason: "too-long", fix: "Shorten it to at most " + limit + " characters." }); continue; }
    for (const { reason, fix } of refusals(prose ? kind : "lesson", text)) problems.push({ field, reason, fix });
    if (/^(?:source_)?repo$/.test(path) && text.includes("@")) problems.push({ field, reason: "login", fix: "Send only owner/repo." });
    if (kind !== "handoff" && prose) for (const reason of lessonWarnings(text)) warnings.set(reason, new Set([...(warnings.get(reason) ?? []), field]));
  }
  // The store refuses an empty optional field that is sent as null.
  if (kind === "handoff") for (const [field, value] of Object.entries(fields)) if (value === null) problems.push({ field: oneLine(field, 40), reason: "wrong-form", fix: "Leave the field out." });
  const seen = new Set();
  return {
    problems: problems.filter((x) => !seen.has(x.field + x.reason) && seen.add(x.field + x.reason)),
    warnings: [...warnings].map(([reason, names]) => "Look again: " + reason + " in " + oneLine([...names].join(", "), 80) + ".")
  };
}
export const refusal = (problems) => "Refused by devtwin, nothing was sent. " + problems.slice(0, 8).map((x) => x.field + " (" + x.reason + "): " + x.fix).join(" ") + " Then call the tool again.";
