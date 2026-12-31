#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { spawn } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');

const configFile = resolve(repoRoot, 'eslint.config.mjs');
const lintFile = resolve(repoRoot, 'lint.txt');
const targetOn = 'const on_or_off = 1;';
const targetOff = 'const on_or_off = 0;';

function readConfig() {
    return readFileSync(configFile, 'utf8');
}

function writeConfig(text) {
    writeFileSync(configFile, text, 'utf8');
}

function ensureConfigContainsExpectedLine(text) {
    if (!/^const on_or_off = [01];$/m.test(text)) {
        throw new Error(
            `Could not find expected 'const on_or_off = 0;' or 'const on_or_off = 1;' line in ${configFile}`,
        );
    }
}

function replaceExactlyOnce(text, from, to) {
    const matches = text.match(new RegExp(`^${escapeRegExp(from)}$`, 'gm')) ?? [];
    if (matches.length !== 1) {
        throw new Error(`Expected exactly one occurrence of '${from}' in ${configFile}, found ${matches.length}`);
    }
    return text.replace(from, to);
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function stripUnstableLines(text) {
    return text
        .split(/\r?\n/)
        .filter((line) => !/^Done in \d+(\.\d+)?s\.$/.test(line))
        .join('\n');
}

function printProblemLines(text) {
    for (const line of text.split(/\r?\n/)) {
        if (line.includes('problems')) {
            console.log(line);
        }
    }
}

function runLint() {
    return new Promise((resolvePromise, rejectPromise) => {
        const child = spawn('yarn', ['lint:no-fix'], {
            cwd: repoRoot,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let output = '';

        child.stdout.on('data', (chunk) => {
            output += chunk.toString();
        });

        child.stderr.on('data', (chunk) => {
            output += chunk.toString();
        });

        child.on('error', (error) => {
            rejectPromise(error);
        });

        child.on('close', (code) => {
            resolvePromise({
                code: code ?? 1,
                output,
            });
        });
    });
}

async function main() {
    const originalConfig = readConfig();
    ensureConfigContainsExpectedLine(originalConfig);

    let lintExitCode = 0;

    try {
        if (originalConfig.includes(targetOff)) {
            writeConfig(replaceExactlyOnce(originalConfig, targetOff, targetOn));
        } else if (!originalConfig.includes(targetOn)) {
            throw new Error(`Unable to switch ${configFile} to lint-tracking mode`);
        }

        const { code, output } = await runLint();
        lintExitCode = code;

        const filteredOutput = stripUnstableLines(output);
        writeFileSync(lintFile, filteredOutput, 'utf8');
        printProblemLines(filteredOutput);
    } finally {
        const currentConfig = readConfig();
        ensureConfigContainsExpectedLine(currentConfig);

        if (currentConfig.includes(targetOn)) {
            writeConfig(replaceExactlyOnce(currentConfig, targetOn, targetOff));
        }
    }

    if (lintExitCode !== 0) {
        process.exit(lintExitCode);
    }
}

try {
    await main();
} catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
}
