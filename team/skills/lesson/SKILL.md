---
name: lesson
description: Share one lesson with the team. Use when the person says "save this lesson", "the team should know this" or "log this learning", or when a problem took real effort and a colleague on another project will meet it too.
---

# Share a lesson

A lesson is one problem and its fix, useful outside this project. No lesson is better than a weak one.

1. Search first, if the store has a search tool. If the lesson is there already, say so and stop.
2. Write it for a colleague who does not know this project. Give `title`, `problem`, `solution`, and `root_cause` if you know it. The title is one line, with the error message if there is one. Leave out names of clients and people, contact details, home folder paths and secrets. Write `<placeholder>` where a value would be.
3. Call devtwin's `save_draft` with `kind: "lesson"`. The text is now safe on this machine. Use the `repo` from the answer.
4. Call the store's `log_learning` with the same title. Claude Code shows the person the text and asks. That question is the only one: do not ask in the chat before it. If you change the title, call `drop_draft` for the old draft.
5. Say in one line what happened.

- **Refused by devtwin or `LEARNING_UNSAFE`:** change or shorten the field that the answer names and call again. Never write a secret in another form to get past the check.
- **Refused once with "Look again":** the text has something personal in it, and the question may not show that to the person. Take it out and call again. If it must stay, tell the person in one line what it is and why, and call again with the same text.
- **The person says no:** accept it. Do not ask again and do not save it elsewhere. The no also removes the draft with the same title, so do not offer to delete it. If you changed the title after `save_draft`, call `drop_draft` for the old draft.
- **No store, not signed in, or an error:** say in one line that the draft waits on this machine and will be offered in the next session. Go on with the work.
- **Replace an old lesson** (`supersede_learning`): name the titles of both lessons in the chat first, because an id tells the person nothing. If the tool has a field `title`, send the exact title of the old lesson too, so that the question shows it. A call without it is refused once. For `LEARNING_NOT_FOUND` with the reason `wrong-title`, read the old lesson again. Never try other titles.
