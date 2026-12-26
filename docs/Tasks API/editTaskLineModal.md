---
publish: true
---

# editTaskLineModal

<span class="related-pages">#feature/api</span>

## `editTaskLineModal(taskLine: string): Promise<string>;`

> [!released]
> This method was introduced in Tasks 7.21.0.

This method opens the Tasks [[Create or edit Task|Create or edit task UI]] with the provided task line pre-filled for editing.
If data entry is cancelled, an empty string is returned.

```javascript
const tasksApi = this.app.plugins.plugins['obsidian-tasks-plugin'].apiV1;
let editedTaskLine = await tasksApi.editTaskLineModal('- [ ] My existing task');

// Do whatever you want with the returned value.
// It's just a string containing the Markdown for the edited task.
console.log(editedTaskLine);
```

> [!warning]
> This function returns a `Promise` - always `await` the result!
