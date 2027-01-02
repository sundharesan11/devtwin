---
title: Team handovers and lessons
description: Install the devtwin plugin for Claude Code, hand unfinished work to a colleague, take work over, and share lessons through your team's knowledge store. You approve each text before it is saved.
sidebar:
  label: Team plugin
---

The devtwin **team plugin** is a Claude Code plugin for teams that share a knowledge store. Claude writes a handover or a lesson, shows you the text and saves it only after your yes. A colleague's Claude reads the handover and goes on from the same point.

It is separate from the `devtwin` command line tool. It needs no account and no config file, and you can use it without the command line tool.

## What you get

| Command | What it does |
| --- | --- |
| `/devtwin:handover` | Writes a note about unfinished work: what is done, what is next and what to leave alone. |
| `/devtwin:takeover` | Reads a colleague's note, compares it with the repository and tells you what is missing. It starts only after your yes. |
| `/devtwin:lesson` | Writes down one problem and its fix for the whole team. |
| `/devtwin:drafts` | Shows the drafts on your machine and removes the ones that you choose. |

You can also use your own words, such as "hand this over" or "what is open here".

After a start or a resume, you get one short message if a draft waits or an earlier session left work that is not pushed. At the end of a session with real changes, you get at most one reminder.

## What you need

- Claude Code 2.1.295 or later.
- Node.js 22 or later, and Git, on your `PATH`.
- A project with a GitHub address as `origin`. Without one, the messages at the start and the end do not appear.
- A store that your team shares. This is an MCP server with the tools below. Any server name works.

| Tool | Used for |
| --- | --- |
| `log_learning`, `supersede_learning` | Lessons |
| `save_handoff`, `list_handoffs`, `take_handoff`, `delete_handoff` | Handovers |
| `register_project` | Projects |

When the store is missing or down, your text waits as a draft on your machine. The next session offers it again.

## Set it up

One person adds the plugin to your team's [plugin marketplace](https://code.claude.com/docs/en/plugins/create-marketplace). The plugin is the `team/` folder of the [devtwin repository](https://github.com/sundharesan11/devtwin/tree/main/team).

Then each person runs one command:

```sh
claude plugin install devtwin@<your-marketplace>
```

To try it first, clone the repository and start Claude Code with the folder:

```sh
git clone https://github.com/sundharesan11/devtwin.git
claude --plugin-dir ./devtwin/team
```

If you run the store, mark each tool that saves or deletes with `anthropic/requiresUserInteraction`. The mark tells a program that hosts Claude Code that a person must answer. Without it, such a program can say yes for you. The [plugin's README](https://github.com/sundharesan11/devtwin/blob/main/team/README.md#for-maintainers) lists the tools and the rules for a store.

## Hand over your work

1. Push your branch, so that your colleague can get your commits.
2. Run `/devtwin:handover`, or say "hand this over".
3. Read the text in the question. The plugin compares the branch, the commit and the push state with Git.
4. Say yes to save it. Say no to change it or to stop.

## Take work over

1. Open the same repository on your machine.
2. Run `/devtwin:takeover`, or ask "what is open here".
3. Claude reads the note, looks at the branch and tells you what is done, what is next and what is missing.
4. Say yes to start. Your team then sees that you work on the task.

When the task is finished, run `/devtwin:handover` again to close it.

## Share a lesson

Run `/devtwin:lesson` after a problem that took real effort and that a colleague can meet too. Claude writes the problem, the cause and the fix. Read the text and say yes to save it.

Write a lesson that helps on another project. Leave out the names of people and clients.

## What leaves your machine

- **The plugin's own scripts make no network request.** They run Git only to read the state and the address of your project.
- **The store gets the text that you approved.** Claude sends exactly the fields in the question.
- **Secrets are refused.** A handover is also refused when it holds an email address, a phone number or a path on your machine. A lesson with one of these is stopped once, so that Claude can take it out or tell you why it must stay.
- **Drafts stay on your machine.** They are in the plugin's data folder and never in your repository. A draft is removed after 30 days.

The checks look for patterns, and patterns miss things. They do not know the names of people or clients. Read the text before you say yes.

## Together with the command line tool

- The command line tool keeps private notes for you. The plugin shares notes with your team.
- Use `/devtwin:handover` when a colleague goes on with the work. Use [`devtwin handoff write`](/docs/concepts/handoffs/) when you go on yourself.
- Lessons of the command line tool go to your own records or to an [organization hub](/docs/guides/organization-hub/). Lessons of the plugin go to the store.

## Remove it

```sh
claude plugin uninstall devtwin@<your-marketplace>
```

Claude Code also deletes your drafts, unless you add `--keep-data`. Text in the store stays there.

## Limits

- Real sessions ran on macOS only. The plugin's tests also run on Windows, but nobody has used it in a session there.
- With `claude -p`, nobody can answer the question, so nothing is saved. The text waits as a draft.

## See also

- [Handoffs](/docs/concepts/handoffs/)
- [Lessons and agent hooks](/docs/guides/lessons-and-hooks/)
- [Organization hub](/docs/guides/organization-hub/)
- [The plugin's README](https://github.com/sundharesan11/devtwin/blob/main/team/README.md), with every limit and what happens when something fails
