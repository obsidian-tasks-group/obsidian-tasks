import type { Task } from 'Task/Task';
import type { GrouperFunction } from 'Query/Group/Grouper';
import { Grouper } from 'Query/Group/Grouper';
import { Explanation } from 'Query/Explain/Explanation';
import { TaskExpression, parseAndEvaluateExpression } from 'Scripting/TaskExpression';
import type { QueryContext } from 'Scripting/QueryContext';
import type { SearchInfo } from 'Query/SearchInfo';
import { Sorter } from 'Query/Sort/Sorter';
import { compareByDate } from 'DateTime/DateTools';
import { getValueType } from 'lib/TypeDetection';
import { EnableJsInTasksQueries } from 'Config/EnableJsInTasksQueries';
import { JsInTasksQueriesDisabledError } from 'Scripting/JsInTasksQueriesDisabledError';
import { Field } from 'Query/Filter/Field';
import { Filter, type FilterFunction } from 'Query/Filter/Filter';
import { FilterOrErrorMessage } from 'Query/Filter/FilterOrErrorMessage';

/**
 * A {@link Field} implement that accepts a JavaScript expression to filter or group tasks.
 *
 * See also {@link parseAndEvaluateExpression}
 */
export class FunctionField extends Field {
    // -----------------------------------------------------------------------------------------------------------------
    // Filtering
    // -----------------------------------------------------------------------------------------------------------------

    createFilterOrErrorMessage(line: string): FilterOrErrorMessage {
        if (!EnableJsInTasksQueries.getInstance().get()) {
            return FilterOrErrorMessage.fromError(line, JsInTasksQueriesDisabledError.helpMessage);
        }

        const match = Field.getMatch(this.filterRegExp(), line);
        if (match === null) {
            return FilterOrErrorMessage.fromError(line, 'Unable to parse line');
        }

        const expression = match[1];
        const taskExpression = new TaskExpression(expression);
        if (!taskExpression.isValid()) {
            return FilterOrErrorMessage.fromError(line, taskExpression.parseError!);
        }

        return FilterOrErrorMessage.fromFilter(
            new Filter(line, createFilterFunctionFromLine(taskExpression), new Explanation(line)),
        );
    }

    fieldName(): string {
        return 'function';
    }

    protected filterRegExp(): RegExp | null {
        return new RegExp(`^filter by ${this.fieldNameSingularEscaped()} (.*)`, 'i');
    }

    // -----------------------------------------------------------------------------------------------------------------
    // Sorting
    // -----------------------------------------------------------------------------------------------------------------

    public supportsSorting(): boolean {
        return true;
    }

    protected sorterRegExp(): RegExp {
        return new RegExp(`^sort by ${this.fieldNameSingularEscaped()}( reverse)? (.*)`, 'i');
    }

    public createSorterFromLine(line: string): Sorter | null {
        const match = Field.getMatch(this.sorterRegExp(), line);
        if (match === null) {
            return null;
        }

        if (!EnableJsInTasksQueries.getInstance().get()) {
            throw new JsInTasksQueriesDisabledError();
        }

        const reverse = !!match[1];
        const expression = match[2];
        const taskExpression = new TaskExpression(expression);
        if (!taskExpression.isValid()) {
            // This does not need to report the line, and that it was parsing, as calling code
            // will add that information.
            throw new Error(taskExpression.parseError);
        }
        const comparator = (a: Task, b: Task, searchInfo: SearchInfo) => {
            try {
                const queryContext = searchInfo.queryContext();
                const valueA = this.validateTaskSortKey(taskExpression.evaluate(a, queryContext));
                const valueB = this.validateTaskSortKey(taskExpression.evaluate(b, queryContext));
                return this.compareTaskSortKeys(valueA, valueB);
            } catch (exception) {
                if (exception instanceof Error) {
                    exception.message += `: while evaluating instruction '${line}'`;
                }
                throw exception;
            }
        };
        return new Sorter(line, this.fieldNameSingular(), comparator, reverse);
    }

    public validateTaskSortKey(sortKey: unknown) {
        function throwSortKeyTypeError(sortKeyType: string) {
            throw new Error(`"${sortKeyType}" is not a valid sort key`);
        }

        if (sortKey === undefined) {
            throwSortKeyTypeError('undefined');
        }
        if (Number.isNaN(sortKey)) {
            throwSortKeyTypeError('NaN (Not a Number)');
        }
        if (Array.isArray(sortKey)) {
            throwSortKeyTypeError('array');
        }
        return sortKey;
    }

    /**
     * A comparator function for sorting two values
     *
     * **IMPORTANT**: Both values must already have been checked by {@link validateTaskSortKey}.
     *
     * - If the result is negative, a is sorted before b.
     * - If the result is positive, b is sorted before a.
     * - If the result is 0, no changes are done with the sort order of the two values.
     *
     * @param valueA - a value that satisfies {@link validateTaskSortKey}.
     * @param valueB - a value that satisfies {@link validateTaskSortKey}.
     */
    public compareTaskSortKeys(valueA: unknown, valueB: unknown) {
        // Precondition: Both parameter values have satisfied constraints in validateTaskSortKey().

        const valueAType = getValueType(valueA);
        const valueBType = getValueType(valueB);

        // Sort Task.dueDate and similar in same order as 'sort by due' etc: null values come after Moment values:
        const resultIfMoment = this.compareTaskSortKeysIfOptionalMoment(valueA, valueB, valueAType, valueBType);
        if (resultIfMoment !== undefined) {
            return resultIfMoment;
        }

        // Otherwise, any null values come after non-null values
        const resultIfNull = this.compareTaskSortKeysIfEitherIsNull(valueA, valueB);
        if (resultIfNull !== undefined) {
            return resultIfNull;
        }

        if (valueAType !== valueBType) {
            throw new Error(`Unable to compare two different sort key types '${valueAType}' and '${valueBType}' order`);
        }

        if (valueAType === 'string') {
            return (valueA as string).localeCompare(valueB as string, undefined, { numeric: true });
        }

        if (valueAType === 'TasksDate') {
            type WithMoment = { moment: Parameters<typeof compareByDate>[0] };
            return compareByDate((valueA as WithMoment).moment, (valueB as WithMoment).moment);
        }

        if (valueAType === 'boolean') {
            // We want true to come before false, as it's been found to give more intuitive behaviour.
            // So this is the opposite way round to the calculation below.
            return Number(valueB) - Number(valueA);
        }

        // We use Number() to prevent implicit type conversion, by making the conversion explicit:
        const result = Number(valueA) - Number(valueB);
        if (isNaN(result)) {
            throw new Error(`Unable to determine sort order for sort key types '${valueAType}' and '${valueBType}'`);
        }
        return result;
    }

    private compareTaskSortKeysIfOptionalMoment(
        valueA: unknown,
        valueB: unknown,
        valueAType: string,
        valueBType: string,
    ) {
        const aIsMoment = valueAType === 'Moment';
        const bIsMoment = valueBType === 'Moment';

        const bothAreMoment = aIsMoment && bIsMoment;
        const aIsMomentBIsNull = aIsMoment && valueB === null;
        const bIsMomentAIsNull = bIsMoment && valueA === null;

        if (bothAreMoment || aIsMomentBIsNull || bIsMomentAIsNull) {
            return compareByDate(valueA as moment.Moment | null, valueB as moment.Moment | null);
        }

        return undefined;
    }

    private compareTaskSortKeysIfEitherIsNull(valueA: unknown, valueB: unknown) {
        if (valueA === null && valueB === null) {
            return 0;
        }

        // Null sorts before anything else.
        // This is consistent with how null headings are handled.
        // However, it differs from how compareByDate() works, so special-case code will be needed
        // for that, later.
        if (valueA === null && valueB !== null) {
            return -1;
        }
        if (valueA !== null && valueB === null) {
            return 1;
        }

        return undefined;
    }

    // -----------------------------------------------------------------------------------------------------------------
    // Grouping
    // -----------------------------------------------------------------------------------------------------------------

    public supportsGrouping(): boolean {
        return true;
    }

    public createGrouperFromLine(line: string): Grouper | null {
        const match = Field.getMatch(this.grouperRegExp(), line);
        if (match === null) {
            return null;
        }

        if (!EnableJsInTasksQueries.getInstance().get()) {
            throw new JsInTasksQueriesDisabledError();
        }

        const reverse = !!match[1];
        const args = match[2];
        return new Grouper(line, 'function', createGrouperFunctionFromLine(args), reverse);
    }

    protected grouperRegExp(): RegExp {
        return new RegExp(`^group by ${this.fieldNameSingularEscaped()}( reverse)? (.*)`, 'i');
    }

    /**
     * This method does not work for 'group by function' as the user's instruction line
     * is required in order to create the {@link GrouperFunction}.
     *
     * So this class overrides {@link createGrouperFromLine} instead.
     * @throws Error
     */
    public grouper(): GrouperFunction {
        throw new Error('grouper() function not valid for FunctionField. Use createGrouperFromLine() instead.');
    }
}

// -----------------------------------------------------------------------------------------------------------------
// Filtering
// -----------------------------------------------------------------------------------------------------------------

function createFilterFunctionFromLine(expression: TaskExpression): FilterFunction {
    return (task: Task, searchInfo: SearchInfo) => {
        const queryContext = searchInfo.queryContext();
        return filterByFunction(expression, task, queryContext);
    };
}

export function filterByFunction(expression: TaskExpression, task: Task, queryContext?: QueryContext): boolean {
    // Allow exceptions to propagate to caller, since this will be called in a tight loop.
    // In searches, it will be caught by Query.applyQueryToTasks().
    const result = expression.evaluate(task, queryContext);

    // We insist that 'filter by function' returns booleans,
    // to avoid users having to understand truthy and falsey values.
    if (typeof result === 'boolean') {
        return result;
    }

    throw new Error(`filtering function must return true or false. This returned "${JSON.stringify(result)}".`);
}

// -----------------------------------------------------------------------------------------------------------------
// Grouping
// -----------------------------------------------------------------------------------------------------------------

type GroupingArg = string;

function createGrouperFunctionFromLine(line: string): GrouperFunction {
    return (task: Task, searchInfo: SearchInfo) => {
        const queryContext = searchInfo.queryContext();
        return groupByFunction(task, line, queryContext);
    };
}

export function groupByFunction(task: Task, arg: GroupingArg, queryContext?: QueryContext): string[] {
    try {
        const result = parseAndEvaluateExpression(task, arg, queryContext);

        if (Array.isArray(result)) {
            return result.map((h: unknown) => (h as { toString(): string }).toString());
        }

        // Task uses null to represent missing information.
        // So we treat null as an empty group or 'not in a heading', for simplicity for users.
        // This can be overridden with 'null || "No value"
        if (result === null) {
            return [];
        }

        if (typeof result === 'number' && !Number.isInteger(result)) {
            // Guard against #3371: order of groups, when grouping by "function task.urgency" without specifying precision, is confusing.
            // Sorting has been found to be unreliable with varying numbers of decimal places.
            // So to ensure consistent sorting, we round the value to a fixed number of decimals and return it as a string.
            // This still sorts consistently even when some of the group's values are integers.
            return [result.toFixed(5)];
        }

        // If there was an error in the expression, like it referred to
        // an unknown task field, result will be undefined, and the call
        // on undefined.toString() will give an exception and a useful error
        // message below. This is a feature: it gives users feedback on the problem
        // instruction line.
        const group = (result as { toString(): string }).toString();
        return [group];
    } catch (e) {
        const errorMessage = `Error: Failed calculating expression "${arg}". The error message was: `;
        if (e instanceof Error) {
            return [errorMessage + e.message];
        } else {
            return [errorMessage + 'Unknown error'];
        }
    }
}
