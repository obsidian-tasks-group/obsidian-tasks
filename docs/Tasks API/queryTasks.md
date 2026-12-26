---
publish: true
---

# queryTasks

<span class="related-pages">#feature/api</span>

## `queryTasks: (querySource: string, queryPath?: string) => Array<ReadOnlyTask>;`

> [!released]
> This method was introduced in Tasks 8.7.0.

Executes a Tasks query against the vault's in-memory tasks cache synchronously and returns an array of frozen, immutable `ReadOnlyTask` objects.

```typescript
const tasksApi = this.app.plugins.plugins['obsidian-tasks-plugin'].apiV1;

// Execute a synchronous query against all cached vault tasks
const tasks = tasksApi.queryTasks('not done\ndue today');

for (const task of tasks) {
    console.log(task.description, task.due.formatAsDate());
}
```

### Parameters

- `querySource` (`string`): The Tasks query instructions (identical to what you write inside a ````tasks```` code block), such as `"not done\ndue before tomorrow"`. Comments, empty lines, line continuations, sorting, grouping, and limits are all supported.
- `queryPath` (`string`, optional): The vault path of the file containing or executing the query (for example, `dv.current().file.path` in DataviewJS or `tp.file.path(true)` in Templater). When provided, it enables resolving:
  - File placeholders such as `{{query.file.path}}`, `{{query.file.folder}}`, and `{{query.file.root}}`.
  - Custom function expressions accessing `query.file` or note frontmatter properties (e.g. `query.file.property('status')`).
  The path is passed as-is to match query rendering in markdown code blocks.
