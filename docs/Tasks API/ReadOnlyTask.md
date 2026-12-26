---
publish: true
---

# ReadOnlyTask

<span class="related-pages">#feature/api</span>

## The `ReadOnlyTask` Object

`queryTasks` returns an array of `ReadOnlyTask` objects. These are **frozen snapshots** of tasks at the time the query runs. They are immutable (`Object.isFrozen(task) === true`) and are not live views — subsequent edits in files or in Tasks are not reflected in previously returned objects.

## Key Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `description` | `string` | The task description, including inline tags. |
| `originalMarkdown` | `string` | The raw markdown task line as read from the note. |
| `status` | `ReadOnlyTaskStatus` | Task status object: `status.symbol`, `status.name`, `status.type` (`'TODO'`, `'DONE'`, `'IN_PROGRESS'`, `'CANCELLED'`, `'NON_TASK'`), and `status.nextStatusSymbol`. |
| `path` | `string` | Vault file path of the containing note. |
| `lineNumber` | `number` | Zero-based line number in the note. |
| `sectionStart` | `number` | Line number where the enclosing section begins. |
| `sectionIndex` | `number` | Index of the task within its section. |
| `precedingHeader` | `string \| null` | Nearest preceding heading text in the file. |
| `priority` | `Priority` | Task priority (`'Highest'`, `'High'`, `'Medium'`, `'None'`, `'Low'`, `'Lowest'`). |
| `tags` | `readonly string[]` | List of tags on the task (e.g. `['#project', '#work']`). |
| `id` | `string` | Task identifier (e.g. `dcf64c` from `🆔 dcf64c`), or empty string. |
| `dependsOn` | `readonly string[]` | Array of dependency task IDs (e.g. from `⛔️ dcf64c`). |
| `recurrenceRule` | `string` | Recurrence rule text (e.g. `'every week'`), or empty string. |
| `created` | `TasksDate` | Creation date (`➕ YYYY-MM-DD`). |
| `start` | `TasksDate` | Start date (`🛫 YYYY-MM-DD`). |
| `scheduled` | `TasksDate` | Scheduled date (`⏳ YYYY-MM-DD`). |
| `due` | `TasksDate` | Due date (`📅 YYYY-MM-DD`). |
| `done` | `TasksDate` | Completion date (`✅ YYYY-MM-DD`). |
| `cancelled` | `TasksDate` | Cancellation date (`❌ YYYY-MM-DD`). |

## Working with Task Dates

Date properties on `ReadOnlyTask` are `TasksDate` objects (never raw strings or `undefined`). A `TasksDate` provides helper methods for formatting and accessing dates safely:

```typescript
// Format as YYYY-MM-DD (or '' if no date is set)
console.log(task.due.formatAsDate()); // e.g. "2026-10-24" or ""

// Format with custom fallback text
console.log(task.due.formatAsDate('no due date'));

// Format with a custom moment format string
console.log(task.due.format('ddd, MMM D, YYYY', 'N/A')); // e.g. "Sat, Oct 24, 2026"

// Access the underlying Moment instance (or null)
const momentDate = task.due.moment;
if (momentDate && momentDate.isBefore(window.moment())) {
    console.log('Task is overdue!');
}
```
