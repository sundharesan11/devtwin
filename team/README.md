# devtwin for teams

A Claude Code plugin for teams that share a knowledge store. It helps Claude write a lesson or a handoff, shows you the text once, and sends it only after your yes. It also helps you take over work from a colleague.

It is separate from the devtwin command line tool. You need no account, no setup and no config file.

## What it does

| Part | What you see |
| --- | --- |
| `/devtwin:lesson` | Claude writes down one problem and its fix for the team. |
| `/devtwin:handover` | Claude writes a note about unfinished work: what is done, what is next, and what to leave alone. |
| `/devtwin:takeover` | Claude reads a colleague's note and compares it with the repository. It tells you what is missing, and starts only after your yes. |
| `/devtwin:drafts` | You see the drafts on your machine and can remove them. |
| Approval | Before each save, Claude Code shows the text and asks you. This is one question, also in auto mode and with `--dangerously-skip-permissions`. If another program hosts Claude Code, this needs a store that marks its tools, see [When something fails](#when-something-fails). |
| Your first prompt after a start or a resume | One short message, only if a draft waits or an earlier session here left work that is not pushed. |
| Session end | At most one reminder in a session, and only after real changes. |

The messages at the start and the end are for a person. The plugin sends none to a worker that Orca dispatched, or when it is not sure that somebody is there. An agent that another program started with an ordinary prompt can still get one. The message itself saves nothing. For a save, the same limits hold as in [When something fails](#when-something-fails).

You can also ask in your own words, for example "hand this over".

In default mode, Claude Code can also ask before Claude uses a tool that only reads, such as `list_handoffs` or the search. Choose "don't ask again" once for each of these. Do not choose it for a tool that saves or deletes.

## What you need

- Claude Code 2.1.295 or later. Older versions ignore the setting that refuses a save when the approval hook cannot start.
- Node.js 22 or later, and Git, on your `PATH`.
- A project with a `github.com` address as `origin`. Without one, there are no messages at the start and the end, and the plugin refuses a handoff that names a commit.
- A store: an MCP server with some of the tools below. Any server name works.

| Tool | Used for |
| --- | --- |
| `log_learning`, `supersede_learning` | Lessons |
| `save_handoff`, `list_handoffs`, `take_handoff`, `delete_handoff` | Handoffs |
| `register_project` | Projects |

Without a store, or when it is down, your text waits as a draft. The next session offers it again.

## Install

Your team's plugin marketplace lists this folder. Then one command is enough:

```sh
claude plugin install devtwin@<your-marketplace>
```

To try it from a clone of this repository:

```sh
claude --plugin-dir ./team
```

## What leaves your machine

- **The plugin's scripts send nothing.** They make no network request. They run `git` and `ssh -G` only to read the state and the address of your project.
- **The store gets the fields that you approved.** Claude calls the store's tool with exactly the text in the question.
- **Claude reads the drafts**, as it reads all text in your session.
- **The project is always `owner/repo`.** A login or a token in the address of your repository is never shown or sent.

Before the question, the plugin checks the text. It refuses secrets in every text. In a handoff it also refuses email addresses, phone numbers, paths on your machine, and text of more than one line. A lesson with an email address, a phone number, the path of a home folder or hidden characters is refused once. Claude takes that out, or tells you why it must stay and calls again with the same text. Then you get the question. The plugin compares `branch`, `commit` and `pushed` with Git. If Git does not answer in time, the question says so. An `ssh` that hangs has the same effect: the plugin then compares nothing. It refuses to delete a handoff without the name of its task. It refuses once to replace a lesson without its title.

These checks are patterns, and patterns miss things. They do not know names of people or clients. They miss a password in a plain sentence, such as "password is ...". They also refuse some harmless text. Read the text before you say yes.

## Where drafts are

Drafts are files in the plugin's data folder, `~/.claude/plugins/data/devtwin-<your-marketplace>/`. They never go into your repository. If Claude Code gives no usable folder, or the folder is inside your repository, the plugin writes no draft and says so.

After a save or a no, the draft keeps its dates but not its text. Claude Code runs no hook at the moment of a no. So the text stays in the file until your next prompt or the end of the session. If the session was killed, it stays until a later session cleans up. Every draft goes after 30 days.

## When something fails

- **The approval hook fails or cannot start:** the save is refused.
- **Another hook fails:** nothing happens, and your work goes on.
- **Nobody can answer,** for example with `claude -p`: nothing is saved. The text waits as a draft.
- **You turned hooks off** with `disableAllHooks`: the plugin cannot check or ask. A store can mark its tools with `anthropic/requiresUserInteraction`, and then Claude Code asks by itself.
- **Another program answers for you.** On a tool without the mark, a program that hosts Claude Code can say yes to the plugin's question, and you never see it. This was seen in Orca, in a session that skips permissions: the lesson was saved, and Claude Code's log looked as if a person had said yes. A `PermissionRequest` hook in your settings can do the same. The mark tells the host that a person must answer. Hooks and settings cannot get past it. A host that ignores it still can. Orca was seen to obey it. So a store should set the mark on every tool that saves or deletes. If yours does not, or if you do not know your host, do not rely on the question there.
- **A task can change its holder without a question.** `take_handoff` has no mark, because most tasks are free and need no question. So a host or such a hook can also say yes when Claude takes a task that a colleague still holds.

## Together with the devtwin command line tool

You can use both.

- The command line tool keeps private notes for you. This plugin shares notes with your team.
- Both have a hook at the end of a turn. The one from the command line tool prints nothing, so you see one reminder.
- The instruction block of the command line tool tells Claude to run `devtwin handoff write` when it stops. That note stays private. If you want one note for each stop, ask for `/devtwin:handover` when a colleague goes on, and for the private note when you go on yourself.

## Remove it

```sh
claude plugin uninstall devtwin@<your-marketplace>
```

Claude Code also deletes the plugin's data folder with your drafts, unless you add `--keep-data`. What is in the store stays there.

## Not checked yet

The plugin was run in Claude Code on macOS only. The code is written for Windows and Linux too. CI has a job that runs the plugin's tests on Windows, but nobody has used the plugin in a session there.

## For maintainers

- **Raise `version` in `.claude-plugin/plugin.json` for each commit that a marketplace will point to.** Claude Code compares versions, so without a higher one nobody gets the update.
- `scripts/lib/patterns.mjs` and `test/fixtures/team-text-cases.json` are copies that a store can share. Change the patterns, the table and the store together.
- Keep `.mcp.json` without an `env` block. Claude Code 2.1.352 passes `CLAUDE_PLUGIN_DATA` to the server by itself. An entry that names it again arrives as the literal text `${CLAUDE_PLUGIN_DATA}`.
- A store should set `_meta["anthropic/requiresUserInteraction"]: true` on every tool that saves or deletes: `log_learning`, `supersede_learning`, `register_project`, `save_handoff` and `delete_handoff`. The person then does not see the lines that the plugin adds to the question.
- `supersede_learning` should take an optional `title` of the old lesson, and refuse with `LEARNING_NOT_FOUND` and the reason `wrong-title` when it is not the title of that lesson.
- A store needs `id` and `task` in `delete_handoff`, and refuses with `HANDOFF_INVALID` and the reason `wrong-task` when they do not belong together.
- Set `DEVTWIN_DEBUG=1` to see the errors of the quiet hooks.
- This folder has no dependencies and imports nothing from `src/`. The npm package does not contain it.
- Tests: `node --test test/team-text.test.mjs test/team-hooks.test.mjs`, then `claude plugin validate team`.
