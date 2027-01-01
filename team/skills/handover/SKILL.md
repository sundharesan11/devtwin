---
name: handover
description: Hand unfinished work to the team, or close a handoff. Use when the person says "hand this over", "I stop here", "somebody else will finish this" or "I am off tomorrow", and when a task that came from a handoff is finished.
---

# Hand over work

A colleague must be able to go on with this note and the repository alone, without a call.

1. Look at the work: the branch, the commits, the changes without a commit, what the tests say. Nobody can take over work that exists only on this machine. If there is such work, say so and offer to commit and push. Do it only with a yes.
2. Look for an open handoff of the same task with the store's `list_handoffs`, if there is one. Then use the same `task` name and its `version` as `base_version`.
3. Call devtwin's `save_draft` with `kind: "handoff"`. Each field is one line of at most 500 characters:
   - `task`: a short name. `next`: the first thing to do, concrete enough to start.
   - `done`, `blocked_by`, `do_not_touch`, `finish_line` (how to see that it is finished), `pull_request`, `ticket`: only if there is something to say. Leave the others out: no `null`, no empty text and no fields of your own.
   - No secrets, email addresses, phone numbers or home folder paths. Name a file by its path in the repository.
4. Call the store's `save_handoff` with these fields and with `repo`, `branch`, `commit` and `pushed` from the answer of `save_draft`. If you committed or pushed after that, take the new values from Git. If some work has no commit or no push yet, say so in one line before the call. Claude Code shows the person the text and asks. That question is the only one: do not ask in the chat before it. If you change the task name, call `drop_draft` for the old draft.
5. Say in one line what happened, and if the branch still needs a push.

**Finished?** Save the same task with `state: "done"` and the right `base_version`. A save replaces the whole note, so give the fields again: `done`, `branch`, `commit`, `pushed`, `pull_request` and what else is still true. The same holds for every later save of an open note.

- **Refused by devtwin, `HANDOFF_UNSAFE` or `PROJECT_UNSAFE`:** change the field that the answer names and call again. Never write a secret in another form to get past the check.
- **`HANDOFF_STALE`:** somebody saved a newer version. Read it, bring both together, then call with the new `base_version`.
- **`HANDOFF_HELD`:** a colleague works on it now. Tell the person who. Use the devtwin:takeover skill only if they want to take it.
- **`HANDOFF_INVALID`:** a field is missing, too long or has the wrong form. Correct it and call again.
- **`PROJECT_REPO_INVALID`:** `repo` is no GitHub address. Send the owner/repo that `save_draft` gave.
- **`PROJECT_UNKNOWN`:** offer to call `register_project`.
- **The person says no:** accept it. Do not ask again and do not save it elsewhere. The no also removes the draft with the same task name, so do not offer to delete it. If you changed the task name after `save_draft`, call `drop_draft` for the old draft.
- **No store, no handoff tools, or another error:** say in one line that the draft waits on this machine and will be offered in the next session. Go on with the work.
- **Delete a handoff** (`delete_handoff`): read it with `list_handoffs` and its `id`, and name its task in the chat first. Then call with `id` and the exact `task`. If two tasks have similar names, ask which one. For `HANDOFF_INVALID` with the reason `wrong-task`, read the handoff again. Never try other names.
