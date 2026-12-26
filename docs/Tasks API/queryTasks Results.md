---
publish: true
---

# queryTasks Results

<span class="related-pages">#feature/api</span>

## Return Value

Returns an array of frozen `ReadOnlyTask` objects representing the matching tasks in group-major order. Each object provides read-only properties for all task fields (such as `description`, `status`, `due`, `tags`, `originalMarkdown`, `dependsOn`, etc.) and cannot be mutated.
