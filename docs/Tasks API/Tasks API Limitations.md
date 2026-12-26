---
publish: true
---

# Tasks API Limitations

<span class="related-pages">#feature/api</span>

## Limitations of the Tasks API

- Auto Suggest:
  - It is not yet possible for [[Auto-Suggest]] to add [[Task Dependencies|dependencies]] when Auto-Suggest is used in [[Kanban Plugin]] cards - or any other plugins that use the [[Auto-Suggest Integration#Auto-Suggest Integration|Auto-Suggest Integration]]. We are tracking this in [issue #3274](https://github.com/obsidian-tasks-group/obsidian-tasks/issues/3274).
- Ambiguity when `editTaskLineModal()` returns empty string:
  - `editTaskLineModal()` returns an empty string in both these situations:
        1. the user clicked Cancel
        2. the user completed a task like this, which uses  [[On Completion]]'s `delete` facility:
            - `- [ ] Delete me when done 🏁 delete`
  - Fixing this would require introducing `TasksApiV2` .
