---
name: drafts
description: Look at the drafts on this machine and remove them.
disable-model-invocation: true
argument-hint: "[remove <id> | remove all]"
---

# Drafts on this machine

The person wants to see or remove their drafts. They asked: $ARGUMENTS

- **Nothing asked:** call devtwin's `list_drafts`. Show id, kind, project, title and date as a short list. If there are none, say so. Offer to show one in full (`list_drafts` with its `id`), to send one, or to remove one.
- **Remove:** call `drop_draft` for the ids they named. For "all", list the drafts first, then remove each one. Say what you removed.

Drafts leave this machine only through the store's tools, and only after the person's yes. Drafts older than 30 days are removed by themselves.
