// Makes text safe to print inside a message: one line, hidden characters written out, and a limit on its length.
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;
export function oneLine(text, limit = 80) {
  const plain = String(text ?? "").replace(/[\r\n\t\u2028\u2029]+/g, " ").replace(HIDDEN, (ch) => "\\u{" + ch.codePointAt(0).toString(16) + "}").replace(/ {2,}/g, " ").trim();
  const chars = [...plain];
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : plain;
}
export const slug = (text) => String(text ?? "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
