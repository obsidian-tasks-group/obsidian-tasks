import moment from 'moment';

import { DateRange } from 'DateTime/DateRange';
import { momentWithFormat } from 'DateTime/DateTools';
import { DueDateField } from 'Query/Filter/DueDateField';
import { ScheduledDateField } from 'Query/Filter/ScheduledDateField';
import { SearchInfo } from 'Query/SearchInfo';
import { Task } from 'Task/Task';
import { TaskRegularExpressions } from 'Task/TaskRegularExpressions';
import { TaskBuilder } from '../../TestingTools/TaskBuilder';

window.moment = moment;

class TestDueDateField extends DueDateField {
    public buildFilterFunctionForTest(fieldKeyword: string, fieldDates: DateRange) {
        return this.buildFilterFunction(fieldKeyword, fieldDates);
    }
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2023-06-11 20:00'));
});

afterEach(() => {
    vi.useRealTimers();
});

describe('DateField', () => {
    it('should reject date search containing unexpanded template text', () => {
        // Thorough checks are done in TemplatingPluginTools tests.

        // Arrange
        const instruction = 'scheduled before <%+ tp.date.now("YYYY-MM-DD", 0, tp.file.title , "YYYY-MM-DD") %>';

        // Act
        const filter = new ScheduledDateField().createFilterOrErrorMessage(instruction);

        // Assert
        expect(filter).not.toBeValid();
        expect(filter.error).toContain('Instruction contains unexpanded template text');
    });

    it('should honour original case, when explaining simple filters', () => {
        const filter = new ScheduledDateField().createFilterOrErrorMessage('HAS SCHEDULED DATE');
        expect(filter).toHaveExplanation('HAS SCHEDULED DATE');
    });

    describe('buildFilterFunction compares by day even when DateRange boundaries have non-midnight times', () => {
        function createTaskWithTimedDueDate(dueDateAndTime: string): Task {
            const dueDate = momentWithFormat(window.moment(dueDateAndTime), TaskRegularExpressions.dateTimeFormat);
            return new Task({ ...new TaskBuilder().build(), dueDate });
        }

        function createNonMidnightDateRange(startAndTime: string, endAndTime: string): DateRange {
            const range = new DateRange(window.moment(startAndTime), window.moment(endAndTime));
            // DateRange's constructor normalizes start/end to 00:00, so overwrite them to verify
            // that every branch in buildFilterFunction() compares at 'day' granularity on its own:
            range.start = momentWithFormat(window.moment(startAndTime), TaskRegularExpressions.dateTimeFormat);
            range.end = momentWithFormat(window.moment(endAndTime), TaskRegularExpressions.dateTimeFormat);
            return range;
        }

        it.each([
            ['before', '2026-10-23 09:00', false],
            ['after', '2026-10-23 18:00', false],
            ['on or before', '2026-10-23 18:00', true],
            ['in or before', '2026-10-23 18:00', true],
            ['on or after', '2026-10-23 09:00', true],
            ['in or after', '2026-10-23 09:00', true],
            ['on', '2026-10-23 09:00', true],
            ['on', '2026-10-23 18:00', true],
            ['in', '2026-10-23 09:00', true],
            ['in', '2026-10-23 18:00', true],
        ])(
            'keyword "%s" with boundary 2026-10-23 14:30 and task due %s should be %s',
            (keyword: string, taskDue: string, expected: boolean) => {
                const fieldDates = createNonMidnightDateRange('2026-10-23 14:30', '2026-10-23 14:30');
                const filterFn = new TestDueDateField().buildFilterFunctionForTest(keyword, fieldDates);
                const task = createTaskWithTimedDueDate(taskDue);

                expect(filterFn(task, SearchInfo.fromAllTasks([task]))).toBe(expected);
            },
        );
    });
});
