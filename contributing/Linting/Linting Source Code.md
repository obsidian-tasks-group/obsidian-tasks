---
publish: true
---

# Linting Source Code

<span class="related-pages">#linting</span>

## Running the tools

```bash
yarn lint
yarn lint:no-fix
```

## Tracking lint output over time

We are gradually fixing issues reported by ESLint. To track progress, we are saving the lint output in [lint.txt](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/lint.txt).

Use [lint-update-results-file.mjs](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/scripts/lint-update-results-file.mjs) to update the current lint issues `lint.txt`:

```bash
./scripts/lint-update-results-file.mjs
```

Use [lint-rule-counts.mjs](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/scripts/lint-rule-counts.mjs) to summarise the remaining issues:

```bash
./scripts/lint-rule-counts.mjs
```

# The tools

- [eslint](https://www.npmjs.com/package/eslint)
- [eslint-plugin-obsidianmd](https://www.npmjs.com/package/eslint-plugin-obsidianmd)
- Search for other `eslint` mentions in [package.json](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/package.json)

## Configuring the tools

- [eslint.config.mjs](https://github.com/obsidian-tasks-group/obsidian-tasks/blob/main/eslint.config.mjs)

## Related

- See also the Scorecard tab on this plugin's [Obsidian Community directory page](https://community.obsidian.md/plugins/obsidian-tasks-plugin).
