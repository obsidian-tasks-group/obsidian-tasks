---
publish: true
---

# queryTasks Examples

<span class="related-pages">#feature/api</span>

## Code Examples

### DataviewJS Example

Use `queryTasks` within a `dataviewjs` code block to fetch and display tasks matching a query:

<!-- TODO Figure out how to embed the dataviewjs codeblock from 'DataviewJS - tasks in folder.md'.
          I am currently unable to get mdsnippets to find the snippet, and to nest
          the code block markers correctly
-->

````markdown
```dataviewjs
const tasksApi = app.plugins.plugins['obsidian-tasks-plugin']?.apiV1;
if (!tasksApi) {
    dv.paragraph("Tasks plugin API is not available.");
} else {
    // Pass dv.current().file.path as queryPath to support file placeholders and properties
    const currentPath = dv.current().file.path;
    const tasks = tasksApi.queryTasks(`
        not done
        path includes {{query.file.folder}}
        sort by due
        limit 10
    `, currentPath);

    dv.header(3, `Tasks in folder (${tasks.length})`);
    // queryTasks returns Tasks objects, not Dataview tasks, so display them with dv.list() rather than dv.taskList()
    dv.list(tasks.map(t => `${t.description} (due: ${t.due.formatAsDate('none')})`));
}
```
````

### Templater Example

Use `queryTasks` in a Templater template to insert a list of unfinished high-priority tasks when generating a daily note:

<!-- snippet: daily-notes-insert-high-priority-tasks.md -->
```md
<%*
const tasksApi = app.plugins.plugins['obsidian-tasks-plugin']?.apiV1;
if (tasksApi) {
    const urgentTasks = tasksApi.queryTasks(`
        not done
        priority is high
        due before tomorrow
    `);
    tR += "### Today's Top Tasks\n\n";
    if (urgentTasks.length === 0) {
        tR += "_No high priority tasks for today._\n";
    } else {
        // Write plain list items, not task lines, so that the note gets a snapshot of the tasks,
        // rather than duplicate tasks that would each need to be marked done twice.
        for (const task of urgentTasks) {
            tR += `- ${task.description} (due: ${task.due.formatAsDate()})\n`;
        }
    }
}
%>
```
<!-- endSnippet -->

> [!note]
> This is just an example. It writes plain list items, not task lines, so you get a snapshot of the matching tasks without creating duplicate tasks that would need to be marked done in two places.
>
> The list is a snapshot from the moment the template runs, and is not updated afterwards. If you create daily notes in advance, the list may be incomplete or out of date by the time that day arrives. For a list that stays up to date, use a `tasks` query block instead.
>
> You might use this approach to paste a summary into a daily report, or into files that your [[Global Query]] excludes from your searches.
