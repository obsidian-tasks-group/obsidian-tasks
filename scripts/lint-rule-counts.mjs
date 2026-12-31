#!/usr/bin/env node

import { readFileSync } from 'node:fs';

const reportPath = new URL('../lint.txt', import.meta.url);
const report = readFileSync(reportPath, 'utf8').replace(/\u001b\[[0-9;]*m/g, '');
const diagnosticStart = /^\s*\d+:\d+\s+(?:warning|error)\s+/;
const linesByRule = new Map();
let diagnosticLine;

function extractRuleAtEnd(line) {
    const trimmedLine = line.trimEnd();
    const ruleAtEnd = / {2,}([@\w][\w@/-]*)$/;
    return trimmedLine.match(ruleAtEnd)?.[1];
}

for (const [index, line] of report.split(/\r?\n/).entries()) {
    if (diagnosticStart.test(line)) {
        diagnosticLine = index + 1;
    } else if (line.trim() === '') {
        diagnosticLine = undefined;
    }

    // ESLint's stylish formatter can put the rule ID on a continuation line.
    const rule = extractRuleAtEnd(line);
    if (diagnosticLine === undefined || rule === undefined) {
        continue;
    }

    const lines = linesByRule.get(rule) ?? [];
    lines.push(diagnosticLine);
    linesByRule.set(rule, lines);
    diagnosticLine = undefined;
}

const sortedRules = [...linesByRule].sort(
    ([firstRule, firstLines], [secondRule, secondLines]) =>
        firstLines.length - secondLines.length || firstRule.localeCompare(secondRule),
);

console.log('Count\tRule\tReport lines');
for (const [rule, lines] of sortedRules) {
    console.log(`${lines.length}\t${rule}\t${lines.join(', ')}`);
}
