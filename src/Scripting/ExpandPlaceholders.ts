import Mustache from 'mustache';
import proxyData from 'mustache-validator';
import { EnableJsInTasksQueries } from 'Config/EnableJsInTasksQueries';
import { type ExpressionParameter, evaluateExpression, parseExpression } from 'Scripting/Expression';
import type { QueryContext } from 'Scripting/QueryContext';
import { resolveKnownPlaceholder } from 'Scripting/KnownPlaceholderResolver';
import { JsInTasksQueriesDisabledError } from 'Scripting/JsInTasksQueriesDisabledError';

// https://github.com/janl/mustache.js

type MustacheView = string | Record<string, unknown> | QueryContext;

/**
 * Expand any placeholder strings - {{....}} - in the given template, and return the result.
 *
 * The template implementation is currently provided by: [mustache.js](https://github.com/janl/mustache.js).
 * This is augmented by also allowing the templates to contain function calls.
 *
 * @param template - A template string, typically with placeholders such as {{query.task.folder}} or
 *                  {{query.file.property('task_instruction')}}
 * @param view - The property values
 *
 * @throws Error
 *
 *      By using mustache-validator's proxyData, we ensure that any accesses of property names that are
 *      not in the view, we ensure that errors are detected immediately.
 *      The first unknown placeholder is included in Error.message.
 */
export function expandPlaceholders(template: string, view: MustacheView): string {
    // Turn off HTML escaping of things like '/' in file paths:
    // https://github.com/janl/mustache.js#variables
    Mustache.escape = (text: string) => text;

    try {
        // Preprocess the template to evaluate any placeholders that involve function calls
        const evaluatedTemplate = evaluateAnyFunctionCalls(template, view);

        // Render the preprocessed template
        return Mustache.render(evaluatedTemplate, proxyData(view));
    } catch (error) {
        let message = '';
        if (error instanceof Error) {
            message = `There was an error expanding one or more placeholders.

The error message was:
    ${error.message.replace(/ > /g, '.').replace('Missing Mustache data property', 'Unknown property')}`;
        } else {
            message = 'Unknown error expanding placeholders.';
        }
        message += `

The problem is in:
    ${template}`;
        throw new Error(message);
    }
}

// Regex to detect placeholders
const PLACEHOLDER_REGEX = new RegExp(
    [
        // Match the opening double braces `{{`
        '\\{\\{',

        // Lazily capture everything inside (.*?), ensuring it stops at the first `}}`
        '(.*?)',

        // Match the closing double braces `}}`
        '\\}\\}',
    ].join(''), // Combine the parts into a single string
    'g', // Global flag to find all matches
);

function evaluateAnyFunctionCalls(template: string, view: MustacheView) {
    return template.replace(PLACEHOLDER_REGEX, (_match, reconstructed: string) => {
        if (isQueryContext(view)) {
            const knownPlaceholder = resolveKnownPlaceholder(reconstructed, view);
            if (knownPlaceholder.resolved) {
                const result = knownPlaceholder.value;
                if (result === null) {
                    throwInvalidPlaceholderError(reconstructed);
                }
                if (result !== undefined) {
                    return stringifyPlaceholderResult(result);
                }
            }
        }

        if (!EnableJsInTasksQueries.getInstance().get()) {
            if (isPlainMustachePlaceholder(reconstructed)) {
                return _match;
            }

            throw new JsInTasksQueriesDisabledError();
        }

        const paramsArgs: ExpressionParameter[] = createExpressionParameters(view);
        const functionOrError = parseExpression(paramsArgs, reconstructed);
        if (functionOrError.isValid()) {
            const result = evaluateExpression(functionOrError.queryComponent!, paramsArgs);
            if (result === null) {
                throwInvalidPlaceholderError(reconstructed);
            }
            if (result !== undefined) {
                return stringifyPlaceholderResult(result);
            }
        }

        // Fall back on returning the raw string, including {{ and }} - and get Mustache to report the error.
        return _match;
    });
}

function stringifyPlaceholderResult(result: unknown): string {
    if (typeof result === 'object') {
        return JSON.stringify(result);
    }

    return String(result);
}

function isQueryContext(view: unknown): view is QueryContext {
    if (typeof view !== 'object' || view === null) {
        return false;
    }

    if (!('query' in view)) {
        return false;
    }

    const query = view.query;
    if (typeof query !== 'object' || query === null) {
        return false;
    }

    return 'file' in query && query.file !== undefined;
}

function throwInvalidPlaceholderError(reconstructed: string): void {
    throw new Error(
        `Invalid placeholder result 'null'.
    Check for missing file property in this expression:
        {{${reconstructed}}}`,
    );
}

function isPlainMustachePlaceholder(reconstructed: string): boolean {
    // This recognises placeholders that Mustache can resolve as ordinary dotted
    // property lookups, without evaluating JavaScript, such as:
    //   query.file.path
    //   preset.this_file
    //
    // This is only a conservative subset of the documented placeholder API.
    // Some documented query.file placeholders, such as
    //   query.file.property('task_instruction')
    //   query.file.hasProperty('task_instruction')
    // are also safe in principle, but need explicit handling because their syntax
    // looks like JavaScript function calls.
    return /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(reconstructed.trim());
}

function createExpressionParameters(view: MustacheView): ExpressionParameter[] {
    return Object.entries(view);
}
