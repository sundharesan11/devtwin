// The patterns that find what must not leave this machine. The team's store has the same patterns, so that both refuse the
// same texts. The shared table test/fixtures/team-text-cases.json holds them together: change both sides and the table.
const SECRETS = [
  /-----BEGIN [A-Z ]{0,40}PRIVATE KEY/,
  /\bbearer\s+(?=[a-z._~+/-]*\d)[a-z0-9._~+/-]{20,}/i,
  /\bauthorization\s*:\s*basic\s+[a-z0-9+/]{12,}/i,
  /\beyJ[\w-]{5,4000}\.eyJ[\w-]{5,4000}\.[\w-]{5}/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20}|github_pat_\w{22}|glpat-[\w-]{20})/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\b(?:xox[abeprs]-[A-Za-z0-9-]{8}|xapp-\d-[A-Za-z0-9-]{8})/,
  /\bhooks\.slack\.com\/services\/T\w+\/B\w+\/\w{8}/,
  /\bsk-(?:(?:ant|proj|svcacct|admin|or|lf)-[\w-]{16}|[A-Za-z0-9]{20})/,
  /\b(?:[rs]k_(?:live|test)|whsec)_[A-Za-z0-9]{16}/,
  /\b(?:AIza[\w-]{35}|GOCSPX-[\w-]{20}|ya29\.[\w-]{20})/,
  /\b(?:npm_[A-Za-z0-9]{36}|lin_(?:api|oauth)_[A-Za-z0-9]{20}|hf_[A-Za-z0-9]{30})/,
  /\b(?:npg_[A-Za-z0-9]{10}|sbp_[a-f0-9]{20}|sntrys_[\w+/=-]{20})/,
  /\bdp\.(?:st|pt|ct|sa|scim|audit)\.[\w.-]{20}/,
  /\bSG\.[\w-]{16,64}\.[\w-]{16}/,
];

// A login with a password in an address, but not for a database on this computer.
const URL_LOGIN =
  /:\/\/[^\s/@:]{0,200}:([^\s/@]{1,200})@(?!(?:localhost|127\.0\.0\.1|\[::1\])(?![\w.-]))/gi;
const URL_PLACEHOLDER = /^(?:(?:pass(?:word|wd)?|pwd|postgres|root|secret|token|x+|\*+|\.+)$|[<{[])/i;

// password = value
const ASSIGNMENT =
  /(token|secret|passw(?:or)?d|api[_-]?key|private[_-]?key|access[_-]?key|credential)\\?["'`]?\s{0,5}[=:]\s{0,5}\\?["'`]?([^\s"'`,;<>(){}[\]\\|]{6,200})/gi;
const PLACEHOLDER = /^(?:your|example|xxx|https?:|arn:)/i;
// Values that are the name of a variable.
const NOT_VALUE = [
  /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/, // OPENAI_API_KEY_2
  /^[A-Za-z_]+(?:\??\.[A-Za-z_]\w*)+$/, // session.token_v2
  /^(?=\w*(?:_|[a-z][A-Z]))[A-Za-z_]*(?:token|secret|password|key)[A-Za-z_]*\d{0,2}$/i, // refresh_token_v2
];
// People choose passwords such as ACME_2024, MyPassword12 and asha.rao1990, so after "password" less is a name.
const NOT_CHOSEN = [
  /^(?=\w*(?:KEY|TOKEN|SECRET|PASSWORD))[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/, // DB_PASSWORD_2
  /^(?:app|args|body|config|context|credentials|ctx|data|db|env|form|input|options|opts|params|process|props|req|request|secrets|self|session|settings|state|this|user|values|vars)(?:\??\.[A-Za-z_]\w*)+$/,
  /^(?=\w*_)[A-Za-z_]*(?:token|secret|password|key)[A-Za-z_]*\d{0,2}$/i, // db_password2
];
// A path such as /api/v1/token2, or a name such as k8s-secret-name. Lower-case words and short numbers with / or - between them.
const PATH_OR_WORDS = /^\/?(?:k8s|[a-z_]+\d{0,2}|\d{1,4})(?:[/-](?:k8s|[a-z_]+\d{0,2}|\d{1,4}))+\.?$/;
// The ways people write a password down: **Password:** x, | Password | x |, Password (temp) -> x, Pwd: <x>
const WRITTEN_DOWN =
  /(?:passw(?:or)?d|pwd|passcode)[*_]{0,3}[ \t]{0,3}(?:\([^()\r\n]{0,30}\)[ \t]{0,3})?(?:[:=|]|->|=>|(?<=[ \t])-(?=[ \t]))(?:[*_]{1,3}(?=[ \t]))?[ \t|(<[]{0,6}[*_]{0,2}([^\s"'`,;<>(){}[\]\\|]{6,200})/gi;
// asha@example.com / Asha@1234
const AFTER_EMAIL =
  /(?<=[\w.%+-])@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,4}\.[a-z]{2,24}[ \t]{0,3}[/|,:;][ \t]{0,3}([a-z0-9][^\s"'`,;<>(){}[\]\\|/]{5,200})/gi;
// What follows a $ in the name of a variable. $Asha1234 is none: people choose such passwords.
const VARIABLE = [
  /^[{(]/, // ${TOKEN}, $(cat file)
  /^env:\w+/i, // $env:API_KEY
  /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?!\w)/, // $OPENAI_API_KEY_2
  /^[A-Z]+\d{0,2}(?![\w!#%^*-])/, // $TOKEN2
  /^(?!(?:[A-Za-z_]*\d){3})[a-z_]\w*(?:$|[&/:$?]|\.[A-Za-z_])/, // $token2, $dbPassword, $config.apiKey2
  /^(?:[A-Z][a-z]+)+\d?$/, // $DbPassword2
];

/** A value that starts with $ % * or a dot: often a variable, a format, a mask or a path, but not always. */
function isMarkedPassword(value) {
  if (value.startsWith("$")) {
    const name = value.replace(/^\$+/, "").replace(/[.:]$/, "");
    if (VARIABLE.some((pattern) => pattern.test(name))) return false;
    return /[a-z]/i.test(name) && /[\d!@#%^&]/.test(name) && (value.length >= 8 || /^[a-z]+\W?\d{3}/i.test(name));
  }
  // For the others only a name with a capital and at least three digits: %Asha1234, but not %DB_PASSWORD_2%.
  return /^(?:%|\*{1,2}|\.)[A-Z][A-Za-z]+[^\w\s]?\d{3}/.test(value) && !/^%\w+%/.test(value);
}

/** The words undefined and required after the label are no secrets: a value has a letter, and a digit or special character. */
function isAssignedSecret(label, value) {
  if (/^[$%*.]/.test(value)) return isMarkedPassword(value);
  if (/^(?:token|secret)$/i.test(label) && PATH_OR_WORDS.test(value)) return false;
  const names = /^passw/i.test(label) ? NOT_CHOSEN : NOT_VALUE;
  return (
    value.length >= 8 &&
    /[a-z]/i.test(value) &&
    /[\d!@#%^&]/.test(value) &&
    !PLACEHOLDER.test(value) &&
    !names.some((pattern) => pattern.test(value))
  );
}

/** Six characters or more with a letter, a digit and a sign. */
const looksChosen = (value) =>
  value.length >= 6 && /[a-z]/i.test(value) && /\d/.test(value) && /[@#!&]/.test(value) && !PLACEHOLDER.test(value);

function isWrittenPassword(value) {
  if (value.startsWith("$")) return isMarkedPassword(value);
  if (/^%\w+%/.test(value)) return false;
  return /^\d{6,}[*_.]*$/.test(value) || looksChosen(value.replace(/^[%*.]+/, ""));
}

/** The word after an email address, if it is not the next address. */
const isPasted = (value) => looksChosen(value) && !/@[a-z0-9-]+\.[a-z0-9.-]*[a-z]/i.test(value);

function isUrlSecret(password) {
  if (/^[$%]/.test(password)) return isMarkedPassword(password);
  return !URL_PLACEHOLDER.test(password);
}

const LINE_BREAK = /[\r\n\u2028\u2029]/;
// The two joiners (U+200C, U+200D) belong to emoji and to several scripts.
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}]/u;
// Not the SSH address of a repository, and not a picture in double size (@2x).
const EMAIL = /(?<![\p{L}\p{N}._%+-])(?!git@)[\p{L}\p{N}._%+-]+@(?!\dx\.)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/u;

// A place that exists on one machine only: a home folder, a temporary folder, a mounted disk or a file:// address.
const LOCAL_PLACES = [
  /(?:^|[^\p{L}\p{N}._/-])~(?:[a-z_][a-z0-9_-]*)?[/\\]/iu,
  // With the case, because a route can start with /users. One can start with /home too, so a home folder needs a path below it.
  /(?<![\p{L}\p{N}._-])\/(?:Users|Volumes)\/[^\s/:{<$]/u,
  /(?<![\p{L}\p{N}._-])\/home\/[^\s/:{<$]+\//u,
  /(?<![\p{L}\p{N}._-])(?:\/private)?(?:\/var)?\/tmp(?![\p{L}\p{N}_-])/iu,
  /(?<![\p{L}\p{N}._-])(?:\/private)?\/var\/folders(?![\p{L}\p{N}_-])/iu,
  /(?<![\p{L}\p{N}._-])\/root\//iu,
  /\$\{?(?:env:)?(?:HOME|TMPDIR|TMP|TEMP|USERPROFILE)\b|%(?:USERPROFILE|TEMP|TMP|APPDATA|LOCALAPPDATA)%/i,
  /(?<![\p{L}\p{N}])[a-z]:[\\/]+(?:Users|Temp|Windows)\b/iu,
  /file:\/\//i,
];

// Digits that look like a phone number and are not one.
const NOT_PHONE = [
  /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, // UUID
  /\b(?:19|20)\d{2}([-/.])\d{1,2}\1\d{1,2}(?:[T ]\d{2}[:.]?\d{2}(?:[:.]?\d{2})?(?:\.\d+)?Z?)?\b/g, // 2026-12-27 14:30
  /\b\d{1,2}([-/.])\d{1,2}\1(?:19|20)\d{2}\b/g, // 27.12.2026
  /\b20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[-T]?\d{4}(?:\d{2})?)?\b/g, // 20261227-143015
  /\b1[5-9]\d{8}(?:\d{3}|\.\d+)?\b/g, // Unix time
  /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, // IPv4
  /\b0\.\d+\b/g,
  /\b[0-9a-f]{40}\b/gi,
  /\bcommit\s+[0-9a-f]{7,40}\b/gi,
  /\/actions\/runs\/\d+(?:\/job\/\d+)?/g,
  /\b\d+000\s?-\s?\d+000\b/g, // a range of round numbers
  // Lists of ports or sizes: three groups of 4 or 5 digits, or four of 3 to 5. Not after a + (a country code).
  /(?<!\+[\d\s().-]{0,6})\b(?:[1-9]\d{3,4}(?:[\s/]+\d{4,5}){2,}|[1-9]\d{2,4}(?:[\s/]+\d{3,5}){3,})\b/g,
];
// With separators or a leading +.
const DIGITS = /(?<![\p{L}\p{N}_])[+(]{0,2}\d[\d\s().\/-]{5,}\d(?![\p{L}\p{N}_])/gu;
// Without separators only an Indian mobile number counts: run, order and account numbers look like any other.
const INDIAN_MOBILE =
  /(?<![\p{L}\p{N}_]|\d\.)(?:(?:phone|ph|mobile|mob|no|tel)\.?)?(?:0091|91|0)?[6-9]\d{4}[,_]?\d{5}(?![\p{L}\p{N}_])/iu;

// These would pass as a list of ports or sizes: two mobile numbers, and the number of an identity or bank card.
const NOT_A_LIST = [
  /(?<!\d)[6-9]\d{4}\s\d{5}[\s/]{1,5}[6-9]\d{4}\s\d{5}(?!\d)/,
  /\b(?:aadhaar|card)\b\D{0,15}\d{4}(?:\s\d{4}){2}(?!\d)/i,
];

const MARKDOWN = [
  /^\s*(?:#{1,6}(?:\s|$)|>|[-*+]\s|\d{1,3}[.)]\s|\||```|~~~|-{3,}|\*{3,}|_{3,}|={3,})/,
  /```|\[[^\[\]]{0,200}\]\([^\s()]{0,200}[/#:]|<!--/,
  // A tag, also one that is not closed. Promise<void> is a type, and <branch> stands for a name.
  /(?<![\p{L}\p{N}])<(?![a-z]\w*>)\/?[a-z]/iu,
];

/** The value of a digit in any script. Unicode keeps the ten digits of a script side by side. */
function plainDigit(char) {
  let value = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(char.codePointAt(0) - value - 1))) value += 1;
  return String(value % 10);
}

function hasPhone(text) {
  const plain = text.replace(/[\p{Pd}\u2212]/gu, "-").replace(/(?!\d)\p{Nd}/gu, plainDigit);
  if (NOT_A_LIST.some((pattern) => pattern.test(plain))) return true;
  const rest = NOT_PHONE.reduce((all, pattern) => all.replace(pattern, " x "), plain);
  if (INDIAN_MOBILE.test(rest)) return true;
  // A long number without separators is no phone number, but two of them side by side would look like one.
  for (const [found] of rest.replace(/(?<![+\d])\b\d{11,}\b/g, " x ").matchAll(DIGITS)) {
    const digits = found.replace(/\D/g, "").length;
    if (/^\(?\+/.test(found)) {
      if (digits >= 7) return true;
    } else if (/\d\D+\d/.test(found) && digits >= (/^\(?0\d/.test(found) ? 8 : 10)) return true;
  }
  return false;
}

/** The text as written, with look-alike and hidden characters made plain, and with percent escapes decoded. */
function variants(text) {
  const plain = text.normalize("NFKC").replace(/\p{Cf}/gu, "");
  const decoded = plain.replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
    try {
      return decodeURIComponent(escapes);
    } catch {
      return escapes;
    }
  });
  return [...new Set([text, plain, decoded])];
}

/** The login in the address of a database is not an address of a person. */
const withoutUrlLogin = (text) => text.replace(/:\/\/[^\s/@?#]{0,400}@/g, "://");

const secretIn = (text) =>
  SECRETS.some((pattern) => pattern.test(text)) ||
  [...text.matchAll(ASSIGNMENT)].some(([, label, value]) => isAssignedSecret(label, value)) ||
  [...text.matchAll(WRITTEN_DOWN)].some(([, value]) => isWrittenPassword(value)) ||
  [...withoutUrlLogin(text).matchAll(AFTER_EMAIL)].some(([, value]) => isPasted(value)) ||
  [...text.matchAll(URL_LOGIN)].some(([, password]) => isUrlSecret(password));

const SECRET_CHECK = {
  reason: "secret",
  test: secretIn,
  fix: "Take out the secret. Say where it is kept, not what it is.",
};
const HANDOFF_CHECKS = [
  SECRET_CHECK,
  { reason: "line-break", test: (text) => LINE_BREAK.test(text), fix: "Write one line." },
  {
    reason: "control-character",
    test: (text) => HIDDEN.test(text.replace(/[\r\n]/g, "")),
    fix: "Remove the hidden character. Write plain text.",
  },
  {
    reason: "email",
    test: (text) => EMAIL.test(withoutUrlLogin(text)),
    fix: "Take out the email address. Name the person, or link to the ticket.",
  },
  {
    reason: "phone",
    test: hasPhone,
    fix: "Take out the phone number. If it is another number, shorten it or link to it.",
  },
  {
    reason: "local-path",
    test: (text) => LOCAL_PLACES.some((pattern) => pattern.test(text)),
    fix: "Only your machine has this folder. Commit the file and give its path in the repository.",
  },
  {
    reason: "markdown",
    test: (text) => MARKDOWN.some((pattern) => pattern.test(text)),
    fix: "Write a plain sentence, with no heading, list, code block, link markup or tag.",
  },
];

// A home folder with a name in it says who works on the machine. In a lesson the other places are normal examples.
const NAMED_HOMES = [/(?<![\p{L}\p{N}._-])\/Users\/[^\s/:{<$]/u, /(?<![\p{L}\p{N}._-])\/home\/[^\s/:{<$]+\//u, /(?<![\p{L}\p{N}])[a-z]:[\\/]+Users\b/iu];
const testOf = (reason) => HANDOFF_CHECKS.find((x) => x.reason === reason).test;
const LESSON_WARNINGS = [
  { reason: "hidden characters", test: (text) => HIDDEN.test(text.replace(/\r\n|[\n\t]/g, "")) },
  { reason: "an email address", test: testOf("email") },
  { reason: "a phone number", test: testOf("phone") },
  { reason: "a home folder path", test: (text) => NAMED_HOMES.some((pattern) => pattern.test(text)) }
];
function matching(checks, text) {
  const all = variants(text);
  return checks.filter((x) => all.some(x.test));
}
// A lesson is refused only for a secret. The rest is a warning that the person sees in the question.
export const refusals = (kind, text) => matching(kind === "handoff" ? HANDOFF_CHECKS : [SECRET_CHECK], text);
export const lessonWarnings = (text) => matching(LESSON_WARNINGS, text).map((x) => x.reason);
