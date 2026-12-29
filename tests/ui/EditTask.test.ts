import { type RenderResult, fireEvent, render, waitFor } from '@testing-library/svelte';
import moment from 'moment';
import { taskFromLine } from 'Commands/CreateOrEditTaskParser';
import type { EditModalShowSettings } from 'Config/EditModalShowSettings';
import { GlobalFilter } from 'Config/GlobalFilter';
import { getSettings, resetSettings, updateSettings } from 'Config/Settings';
import { DateFallback } from 'DateTime/DateFallback';
import { StatusRegistry } from 'Statuses/StatusRegistry';
import type { Task } from 'Task/Task';
import EditTask from 'ui/EditTask.svelte';
import { HAPPENS_DATE_FIELDS } from 'DateTime/DateFieldTypes';
import { verifyWithFileExtension } from '../TestingTools/ApprovalTestHelpers';
import { verifyAllCombinations3Async } from '../TestingTools/CombinationApprovalsAsync';
import { prettifyHTML } from '../TestingTools/HTMLHelpers';
import { TaskBuilder } from '../TestingTools/TaskBuilder';
import {
    editInputElement,
    getAndCheckApplyButton,
    getAndCheckRenderedDescriptionEditor,
    getAndCheckRenderedElement,
    optionsWithoutARandomField,
} from './RenderingTestHelpers';
import { createPlainCodeMirrorEditor, replaceEditorText } from './PlainCodeMirrorEditor';

window.moment = moment;

type RemoveDateSuffix<T extends string> = T extends `${infer Base}Date` ? Base : never;

function removeDateSuffix<T extends `${string}Date`>(field: T): RemoveDateSuffix<T> {
    return field.slice(0, -4) as RemoveDateSuffix<T>;
}

const HAPPENS_EDIT_MODAL_FIELDS = HAPPENS_DATE_FIELDS.map(removeDateSuffix) satisfies ReadonlyArray<
    keyof EditModalShowSettings
>;

/**
 * Construct an onSubmit function for editing the given task, and when Apply is clicked,
 * returning the edit task(s) converted to a string.
 * @param task
 */
function constructSerialisingOnSubmit(task: Task) {
    let resolvePromise: (input: string) => void;
    const waitForClose = new Promise<string>((resolve, _) => {
        resolvePromise = resolve;
    });

    const onSubmit = (updatedTasks: Task[]): void => {
        const serializedTask = DateFallback.removeInferredStatusIfNeeded(task, updatedTasks)
            .map((task: Task) => task.toFileLineString())
            .join('\n');
        resolvePromise(serializedTask);
    };

    return { waitForClose, onSubmit };
}

function renderAndCheckModal(task: Task, onSubmit: (updatedTasks: Task[]) => void, allTasks = [task]) {
    const result: RenderResult<EditTask> = render(EditTask, {
        task,
        statusOptions: StatusRegistry.getInstance().registeredStatuses,
        onSubmit,
        allTasks,
        createDescriptionEditor: createPlainCodeMirrorEditor,
    });
    const { container } = result;
    expect(() => container).toBeTruthy();
    return { result, container };
}

async function editInputElementAndSubmit(
    inputElement: HTMLInputElement,
    newValue: string,
    submit: HTMLButtonElement,
    waitForClose: Promise<string>,
): Promise<string> {
    await editInputElement(inputElement, newValue);
    submit.click();
    return await waitForClose;
}

function convertDescriptionToTaskLine(taskDescription: string): string {
    return `- [ ] ${taskDescription}`;
}

/**
 * Simulate the behaviour of:
 *   - clicking on a line in Obsidian,
 *   - opening the Edit task modal,
 *   - optionally editing the description,
 *   - and clicking Apply.
 * @param line
 * @param newDescription - the new value for the description field.
 *                         If `undefined`, the description won't be edited, unless text is needed to enable the Apply button.
 * @returns The edited task line.
 *
 * See also {@link editFieldAndSave} which is simpler, and works for more fields
 */
async function editTaskLine(line: string, newDescription: string | undefined) {
    const task = taskFromLine({ line: line, path: '' });
    const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
    const { result, container } = renderAndCheckModal(task, onSubmit);

    const description = getAndCheckRenderedDescriptionEditor(container);
    const submit = getAndCheckApplyButton(result);

    let adjustedNewDescription = newDescription ? newDescription : description.state.doc.toString();
    if (!adjustedNewDescription) {
        adjustedNewDescription = 'simulate user typing text in to empty description field';
    }

    await replaceEditorText(description, adjustedNewDescription);
    submit.click();
    return await waitForClose;
}

/**
 * Simulate the behaviour of:
 *   - clicking on a line in Obsidian,
 *   - opening the Edit task modal,
 *   - editing a field,
 *   - and clicking Apply.
 * @param line
 * @param elementId - specifying the field to edit
 * @param newValue - the new value for the field.
 * @returns The edited task line.
 *
 * See also {@link editTaskLine} which has extra logic for testing the description
 */
async function editFieldAndSave(line: string, elementId: string, newValue: string) {
    const task = taskFromLine({ line: line, path: '' });
    const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
    const { result, container } = renderAndCheckModal(task, onSubmit);

    const description = getAndCheckRenderedElement<HTMLInputElement>(container, elementId);
    const submit = getAndCheckApplyButton(result);

    return await editInputElementAndSubmit(description, newValue, submit, waitForClose);
}

async function renderTaskModalAndChangeStatus(line: string, newStatusSymbol: string) {
    const task = taskFromLine({ line: line, path: '' });
    const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
    const { result, container } = renderAndCheckModal(task, onSubmit);

    const statusSelector = getAndCheckRenderedElement<HTMLSelectElement>(container, 'status-type');
    const submit = getAndCheckApplyButton(result);

    await fireEvent.change(statusSelector, {
        target: { value: newStatusSymbol },
    });
    return { waitForClose, container, submit };
}

/**
 * Simulate the behaviour of:
 *   - clicking on a line in Obsidian,
 *   - opening the Edit task modal,
 *   - editing a field,
 *   - changing the status,
 *   - and clicking Apply.
 * @param line
 * @param elementId - specifying the field to edit
 * @param newValue - the new value for the field
 * @param newStatusSymbol - new Status symbol value
 */
async function renderChangeDateAndStatus(line: string, elementId: string, newValue: string, newStatusSymbol: string) {
    const task = taskFromLine({ line: line, path: '' });
    const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
    const { result, container } = renderAndCheckModal(task, onSubmit);

    const inputElement = getAndCheckRenderedElement<HTMLInputElement>(container, elementId);
    await editInputElement(inputElement, newValue);

    const statusSelector = getAndCheckRenderedElement<HTMLSelectElement>(container, 'status-type');
    await fireEvent.change(statusSelector, {
        target: { value: newStatusSymbol },
    });

    const submit = getAndCheckApplyButton(result);
    return { waitForClose, container, submit };
}

function getElementValue(container: HTMLElement, elementId: string) {
    const element = getAndCheckRenderedElement<HTMLInputElement>(container, elementId);
    return element.value;
}

afterEach(() => {
    resetSettings();
});

describe('Task rendering', () => {
    afterEach(() => {
        GlobalFilter.getInstance().reset();
    });

    function testElementRender(line: string, elementId: string, expectedElementValue: string) {
        const task = taskFromLine({ line, path: '' });

        const onSubmit = (_: Task[]): void => {};
        const { container } = renderAndCheckModal(task, onSubmit);

        const inputElement = getAndCheckRenderedElement<HTMLInputElement>(container, elementId);
        expect(inputElement!.value).toEqual(expectedElementValue);
    }

    function testDescriptionRender(taskDescription: string, expectedDescription: string) {
        const line = convertDescriptionToTaskLine(taskDescription);
        const task = taskFromLine({ line, path: '' });

        const onSubmit = (_: Task[]): void => {};
        const { container } = renderAndCheckModal(task, onSubmit);

        const description = getAndCheckRenderedDescriptionEditor(container);
        expect(description.state.doc.toString()).toEqual(expectedDescription);
    }

    it('should display task description (empty Global Filter)', () => {
        testDescriptionRender('important thing #todo', 'important thing #todo');
    });

    it('should display task description without non-tag Global Filter)', () => {
        GlobalFilter.getInstance().set('filter');
        testDescriptionRender('filter important thing', 'important thing');
    });

    it('should display task description with complex non-tag Global Filter)', () => {
        GlobalFilter.getInstance().set('filter');
        // This behavior is inconsistent with Obsidian's tag definition which includes nested tags
        testDescriptionRender('filter/important thing', 'filter/important thing');
    });

    it('should display task description without tag-like Global Filter', () => {
        GlobalFilter.getInstance().set('#todo');
        testDescriptionRender('#todo another plan', 'another plan');
    });

    it('should display task description with complex tag-like Global Filter', () => {
        GlobalFilter.getInstance().set('#todo');
        // This behavior is inconsistent with Obsidian's tag definition which includes nested tags
        testDescriptionRender('#todo/important another plan', '#todo/important another plan');
    });

    it('should display task description with emoji removed, when global filter is in initial line', () => {
        GlobalFilter.getInstance().set('#todo');
        testDescriptionRender(
            '#todo with global filter and with scheduled date ⏳ 2023-06-13',
            'with global filter and with scheduled date',
        );
    });

    it('should display task description with emoji removed, even if the global filter is missing from initial line (bug 2037)', () => {
        GlobalFilter.getInstance().set('#todo');
        // When written, this was a demonstration of the behaviour logged in
        // https://github.com/obsidian-tasks-group/obsidian-tasks/issues/2037
        testDescriptionRender(
            'without global filter but with scheduled date ⏳ 2023-06-13',
            'without global filter but with scheduled date', // fails, as the absence of the global filter means the line is not parsed, and the emoji stays in the description.
        );
    });

    it('should strip 1 trailing space from description', () => {
        testDescriptionRender(
            // force line break
            'started with 1 trailing space ',
            'started with 1 trailing space',
        );
    });

    it('should strip 2 trailing spaces from description', () => {
        testDescriptionRender(
            // force line break
            'started with 2 trailing spaces  ',
            'started with 2 trailing spaces',
        );
    });

    const fullyPopulatedLine = TaskBuilder.createFullyPopulatedTask().toFileLineString();

    it('should display valid created date', () => {
        testElementRender(fullyPopulatedLine, 'created', '2023-07-01');
    });

    it('should display valid start date', () => {
        testElementRender(fullyPopulatedLine, 'start', '2023-07-02');
    });

    it('should display valid scheduled date', () => {
        testElementRender(fullyPopulatedLine, 'scheduled', '2023-07-03');
    });

    it('should display valid due date', () => {
        testElementRender(fullyPopulatedLine, 'due', '2023-07-04');
    });

    it('should display valid done date', () => {
        testElementRender(fullyPopulatedLine, 'done', '2023-07-05');
    });

    it('should display valid cancelled date', () => {
        testElementRender(fullyPopulatedLine, 'cancelled', '2023-07-06');
    });

    const invalidDateText = 'Invalid date';

    it('should display invalid cancelled date', () => {
        testElementRender('- [ ] ❌ 2024-02-31', 'cancelled', invalidDateText);
    });

    it('should display invalid created date', () => {
        testElementRender('- [ ] ➕ 2024-02-31', 'created', invalidDateText);
    });

    it('should display invalid done date', () => {
        testElementRender('- [ ] ✅ 2024-02-31', 'done', invalidDateText);
    });

    it('should display invalid due date', () => {
        testElementRender('- [ ] 📅 2024-02-31', 'due', invalidDateText);
    });

    it('should display invalid scheduled date', () => {
        testElementRender('- [ ] ⏳ 2024-02-31', 'scheduled', invalidDateText);
    });

    it('should display invalid start date', () => {
        testElementRender('- [ ] 🛫 2024-02-31', 'start', invalidDateText);
    });
});

describe('Task editing', () => {
    afterEach(() => {
        GlobalFilter.getInstance().reset();
    });

    async function testDescriptionEdit(taskDescription: string, newDescription: string, expectedDescription: string) {
        const line = convertDescriptionToTaskLine(taskDescription);
        const editedTask = await editTaskLine(line, newDescription);
        expect(editedTask).toEqual(`- [ ] ${expectedDescription}`);
    }

    it('should keep task description if it was not edited (Empty Global Filter)', async () => {
        const description = 'simple task #remember';
        await testDescriptionEdit(description, description, description);
    });

    it('should change task description if it was edited (Empty Global Filter)', async () => {
        await testDescriptionEdit('simple task #remember', 'another', 'another');
    });

    it('should not change the description if the task was not edited and keep Global Filter', async () => {
        const globalFilter = '#remember';
        const description = 'simple task';
        GlobalFilter.getInstance().set(globalFilter);
        await testDescriptionEdit(`${globalFilter} ${description}`, description, `${globalFilter} ${description}`);
    });

    it('should change the description if the task was edited and keep Global Filter', async () => {
        const globalFilter = '#remember';
        const oldDescription = 'simple task';
        const newDescription = 'new plan';
        GlobalFilter.getInstance().set(globalFilter);
        await testDescriptionEdit(
            `${globalFilter} ${oldDescription}`,
            newDescription,
            `${globalFilter} ${newDescription}`,
        );
    });

    describe('Status editing', () => {
        const today = '2024-02-29';
        beforeAll(() => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date(today));
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        afterEach(() => {
            resetSettings();
        });

        it('should change status to Done and add doneDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] expecting done date to be added',
                'x',
            );
            expect(getElementValue(container, 'done')).toEqual(today);

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot('"- [x] expecting done date to be added ✅ 2024-02-29"');
        });

        it('should change status to Done and keep doneDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] expecting done date to be kept ✅ 2024-09-19',
                'x',
            );
            expect(getElementValue(container, 'done')).toEqual('2024-09-19');

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot('"- [x] expecting done date to be kept ✅ 2024-09-19"');
        });

        it('should change status to Todo and remove doneDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [x] expecting done date to be removed ✅ 2024-02-29',
                ' ',
            );
            expect(getElementValue(container, 'done')).toEqual('');

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot('"- [ ] expecting done date to be removed"');
        });

        it('should change status to Cancelled and add cancelledDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] expecting cancelled date to be added',
                '-',
            );
            expect(getElementValue(container, 'cancelled')).toEqual(today);

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(
                '"- [-] expecting cancelled date to be added ❌ 2024-02-29"',
            );
        });

        it('should change status to Cancelled and keep cancelledDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] expecting cancelled date to be kept ❌ 2024-09-20',
                '-',
            );
            expect(getElementValue(container, 'cancelled')).toEqual('2024-09-20');

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(
                '"- [-] expecting cancelled date to be kept ❌ 2024-09-20"',
            );
        });

        it('should change status to Todo and remove cancelledDate', async () => {
            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [-] expecting cancelled date to be removed ❌ 2024-02-29',
                ' ',
            );
            expect(getElementValue(container, 'cancelled')).toEqual('');

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot('"- [ ] expecting cancelled date to be removed"');
        });

        /**
         * Test opening task modal for a given line, changing a date to a value, changing the status,
         * clicking Apply, verifying the final line.
         *
         * @param line
         * @param dateElementToChange
         * @param dateValue
         * @param newStatusSymbol
         * @param expectedTaskAfterEdits
         */
        async function testDateInputAndStatusChange(
            line: string,
            dateElementToChange: string,
            dateValue: string,
            newStatusSymbol: string,
            expectedTaskAfterEdits: string,
        ) {
            const { waitForClose, container, submit } = await renderChangeDateAndStatus(
                line,
                dateElementToChange,
                dateValue,
                newStatusSymbol,
            );

            expect(getElementValue(container, dateElementToChange)).toEqual(dateValue);

            submit.click();
            expect(await waitForClose).toEqual(expectedTaskAfterEdits);
        }

        it.each([
            [
                '- [ ] input done date, change status to done and expect the date to be kept',
                'done',
                '2024-09-20',
                'x',
                '- [x] input done date, change status to done and expect the date to be kept ✅ 2024-09-20',
            ],
            [
                '- [ ] input cancelled date, change status to cancelled and expect the date to be kept',
                'cancelled',
                '2024-09-21',
                '-',
                // https://github.com/obsidian-tasks-group/obsidian-tasks/issues/3089
                '- [-] input cancelled date, change status to cancelled and expect the date to be kept ❌ 2024-09-21',
            ],
        ])(
            'for "%s" task, change %s date to %s and status to %s',
            async (
                line: string,
                dateElementToChange: string,
                dateValue: string,
                newStatusSymbol: string,
                expectedTaskAfterEdits: string,
            ) => {
                await testDateInputAndStatusChange(
                    line,
                    dateElementToChange,
                    dateValue,
                    newStatusSymbol,
                    expectedTaskAfterEdits,
                );
            },
        );

        it('should create new instance of recurring task, with doneDate set to today', async () => {
            updateSettings({ recurrenceOnNextLine: false });
            const { waitForClose, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] Recurring 🔁 every day 📅 2024-02-17',
                'x',
            );

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(`
                "- [ ] Recurring 🔁 every day 📅 2024-02-18
                - [x] Recurring 🔁 every day 📅 2024-02-17 ✅ 2024-02-29"
            `);
        });

        it('should respect user setting for order of new recurring tasks', async () => {
            updateSettings({ recurrenceOnNextLine: true });
            const { waitForClose, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] Recurring 🔁 every day 📅 2024-02-17',
                'x',
            );

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(`
                "- [x] Recurring 🔁 every day 📅 2024-02-17 ✅ 2024-02-29
                - [ ] Recurring 🔁 every day 📅 2024-02-18"
            `);
        });

        it('should create new instance of "when done" recurring task, with doneDate set to today', async () => {
            updateSettings({ setCreatedDate: true });

            const { waitForClose, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] Recurring 🔁 every day when done 📅 2024-02-17',
                'x',
            );

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(`
                "- [ ] Recurring 🔁 every day when done ➕ 2024-02-29 📅 2024-03-01
                - [x] Recurring 🔁 every day when done 📅 2024-02-17 ✅ 2024-02-29"
            `);
        });

        it('should calculate the next recurrence date based on the actual done date in the field', async () => {
            updateSettings({ setCreatedDate: true });

            const { waitForClose, container, submit } = await renderTaskModalAndChangeStatus(
                '- [ ] Recurring 🔁 every day when done 📅 2024-02-17',
                'x',
            );

            const doneField = getAndCheckRenderedElement<HTMLInputElement>(container, 'done');
            await editInputElement(doneField, '2024-02-23');

            submit.click();
            expect(await waitForClose).toMatchInlineSnapshot(`
                "- [ ] Recurring 🔁 every day when done ➕ 2024-02-29 📅 2024-02-24
                - [x] Recurring 🔁 every day when done 📅 2024-02-17 ✅ 2024-02-23"
            `);
        });
    });

    describe('Date editing', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2024-11-27'));
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        const line = '- [ ] simple';

        it('should edit and save cancelled date', async () => {
            expect(await editFieldAndSave(line, 'cancelled', '2024-01-01')).toEqual('- [ ] simple ❌ 2024-01-01');
        });

        it('should edit and save created date', async () => {
            expect(await editFieldAndSave(line, 'created', '2024-01-01')).toEqual('- [ ] simple ➕ 2024-01-01');
        });

        it('should edit and save done date', async () => {
            expect(await editFieldAndSave(line, 'done', '2024-01-01')).toEqual('- [ ] simple ✅ 2024-01-01');
        });

        it('should edit and save due date', async () => {
            expect(await editFieldAndSave(line, 'due', '2024-01-01')).toEqual('- [ ] simple 📅 2024-01-01');
        });

        async function expectDueDateForLocale(locale: string, input: string, expectedDate: string) {
            const previousLocale = moment.locale();
            try {
                expect(moment.locale(locale)).toBe(locale);

                const task = taskFromLine({ line, path: '' });
                const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
                const { result, container } = renderAndCheckModal(task, onSubmit);
                const due = getAndCheckRenderedElement<HTMLInputElement>(container, 'due');
                await editInputElement(due, input);
                const preview = due.nextElementSibling?.querySelector<HTMLInputElement>('input[type="date"]')?.value;

                const submit = getAndCheckApplyButton(result);
                expect(submit.disabled).toBe(false);
                submit.click();

                expect({ preview, saved: await waitForClose }).toEqual({
                    preview: expectedDate,
                    saved: `${line} 📅 ${expectedDate}`,
                });
            } finally {
                moment.locale(previousLocale);
            }
        }

        it('should preview and save an ambiguous due date in day-month order for UK English', async () => {
            await expectDueDateForLocale('en-gb', '05/11/2026', '2026-11-05');
        });

        it('should preview and save a due date with ASCII digits in Arabic locale', async () => {
            await expectDueDateForLocale('ar', '2026-11-29', '2026-11-29');
        });

        it('should preserve existing task dates when saving unchanged in Arabic locale', async () => {
            const previousLocale = moment.locale();
            try {
                expect(moment.locale('ar')).toBe('ar');

                const originalLine = '- [ ] simple 🛫 2026-11-27 ⏳ 2026-11-28 📅 2026-11-29';
                const task = taskFromLine({ line: originalLine, path: '' });
                const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
                const { result, container } = renderAndCheckModal(task, onSubmit);
                const due = getAndCheckRenderedElement<HTMLInputElement>(container, 'due');
                expect(due.value).toBe('2026-11-29');

                const submit = getAndCheckApplyButton(result);
                expect(submit.disabled).toBe(false);
                submit.click();

                expect(await waitForClose).toEqual(originalLine);
            } finally {
                moment.locale(previousLocale);
            }
        });

        it('should populate and save done date with ASCII digits when changing status to Done in Arabic locale', async () => {
            const previousLocale = moment.locale();
            try {
                expect(moment.locale('ar')).toBe('ar');

                const originalLine = '- [ ] simple 📅 2026-11-29';
                const task = taskFromLine({ line: originalLine, path: '' });
                const { waitForClose, onSubmit } = constructSerialisingOnSubmit(task);
                const { result, container } = renderAndCheckModal(task, onSubmit);

                const statusSelector = getAndCheckRenderedElement<HTMLSelectElement>(container, 'status-type');
                await fireEvent.change(statusSelector, { target: { value: 'x' } });

                const done = getAndCheckRenderedElement<HTMLInputElement>(container, 'done');
                expect(done.value).toBe('2024-11-27');

                const submit = getAndCheckApplyButton(result);
                expect(submit.disabled).toBe(false);
                submit.click();

                expect(await waitForClose).toEqual('- [x] simple 📅 2026-11-29 ✅ 2024-11-27');
            } finally {
                moment.locale(previousLocale);
            }
        });

        it.each([
            ['en', '05/11/2026', '2026-05-11'],
            ['en-gb', '27/11/2026', '2026-11-27'],
            ['en-gb', '11/27/2026', '2026-11-27'],
            ['en-gb', '2026-11-05', '2026-11-05'],
            ['en-gb', '5 Nov 2026', '2026-11-05'],
            ['en-gb', 'tomorrow', '2024-11-28'],
        ])('should preview and save %s due date input %s as %s', expectDueDateForLocale);

        it('should edit and save scheduled date', async () => {
            expect(await editFieldAndSave(line, 'scheduled', '2024-01-01')).toEqual('- [ ] simple ⏳ 2024-01-01');
        });

        it('should edit and save start date', async () => {
            expect(await editFieldAndSave(line, 'start', '2024-01-01')).toEqual('- [ ] simple 🛫 2024-01-01');
        });

        it('should edit and save start date "today"', async () => {
            expect(await editFieldAndSave(line, 'start', 'today')).toEqual('- [ ] simple 🛫 2024-11-27');
        });

        it('should edit and save start date "this week"', async () => {
            // Confirm understanding that today's date is a Wednesday
            expect(moment().format('YYYY-MM-DD dddd')).toEqual('2024-11-27 Wednesday');

            // See https://github.com/obsidian-tasks-group/obsidian-tasks/issues/2588
            // With 'only future dates' being on by default, the selection of a date
            // earlier than today is unexpected.
            // This was written with Tasks using "chrono-node": "2.3.9"
            expect(await editFieldAndSave(line, 'start', 'this week')).toEqual('- [ ] simple 🛫 2024-11-24');
        });
    });

    describe('OnCompletion editing', () => {
        it('should retain any OnCompletion value', async () => {
            // We cannot yet edit the OnCompletion in the modal.
            // So for now, just test to ensure that any initial value is retained.
            expect(await editFieldAndSave('- [ ] description  🏁 delete', 'start', '2024-01-01')).toEqual(
                '- [ ] description 🏁 delete 🛫 2024-01-01',
            );
        });
    });
});

/**
 * @summary This tests behaviour under a wide variety of scenarios, such as multiple different user settings, and input lines.
 *
 * As the number of combinations of settings values increases, it becomes harder and harder
 * to write sufficient tests manually, and to find corner cases in exploratory testing.
 */
describe('Exhaustive editing', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2023-07-18'));
    });

    afterEach(() => {
        GlobalFilter.getInstance().reset();
        resetSettings();
        vi.useRealTimers();
    });

    /**
     * Test outcome of simply editing and saving a task line, under many conditions.
     * Written as our previous test coverage was not good enough to detect the following:
     *   - https://github.com/obsidian-tasks-group/obsidian-tasks/issues/2112
     *   - Since Tasks 4.0.1, using 'Create or edit task' on a line with a checkbox
     *     but no global filter no longer adds the Created date.
     */
    describe('Edit and save', () => {
        const name = 'All inputs';
        const title = 'KEY: (globalFilter, set created date)\n';
        const globalFilterValues = ['', '#task'];
        const setCreatedDateValues = [false, true];
        const initialTaskLineValues = [
            '',
            'plain text, not a list item',
            'plain text, not a list item, had 1 trailing space, should end up with none ',
            'plain text, not a list item, should retain its 2 trailing spaces  ', // TODO does not retain trailing spaces
            '-',
            '- ',
            '- [ ]',
            '- [ ] ',
            '- list item, but no checkbox',
            '- list item, but no checkbox, had 1 trailing space, should end up with none ',
            '- list item, but no checkbox, should retain its 2 trailing spaces  ', // TODO does not retain trailing spaces
            '- [ ] checkbox with initial description',
            '- [ ] checkbox with initial description, had 1 trailing space, should end up with none ',
            '- [ ] checkbox with initial description, should retain its 2 trailing spaces  ',
            '- [ ] checkbox with initial description and created date ➕ 2023-01-01',
            '- [ ] #task checkbox with global filter string and initial description',
            '- [ ] checkbox with initial description ending with task tag at end #task',
        ];

        // For explanation of this call, see:
        // https://publish.obsidian.md/tasks-contributing/Testing/Approval+Tests#Verify+the+results+of+multiple+input+values
        verifyAllCombinations3Async<string, boolean, string>(
            name,
            title,
            async (globalFilter, setCreatedDate, initialTaskLine) => {
                GlobalFilter.getInstance().set(globalFilter as string);

                // @ts-expect-error: TS2322: Type 'T2' is not assignable to type 'boolean | undefined'.
                updateSettings({ setCreatedDate });

                // @ts-expect-error: TS2345: Argument of type 'T3' is not assignable to parameter of type 'string'.
                const editedTaskLine = await editTaskLine(initialTaskLine, undefined);

                return `
('${globalFilter}', ${setCreatedDate})
    '${initialTaskLine}' =>
    '${editedTaskLine}'`;
            },
            globalFilterValues,
            setCreatedDateValues,
            initialTaskLineValues,
        );
    });
});

async function verifyModalHTML() {
    // Populate task a valid and an invalid date. Note that the valid date value
    // is not visible in the HTML output.
    const task = taskFromLine({ line: '- [ ] absolutely to do 🛫 2024-01-01 ⏳ 2024-02-33', path: '' });
    const onSubmit = () => {};
    const allTasks = [task];
    const { container } = renderAndCheckModal(task, onSubmit, allTasks);

    const prettyHTML = await prettifyHTML(container.innerHTML);
    verifyWithFileExtension(prettyHTML, 'html');
}

describe('Edit Modal HTML snapshot tests', () => {
    afterEach(() => {
        resetSettings();
    });

    it('should match snapshot', async () => {
        updateSettings({ provideAccessKeys: true });
        await verifyModalHTML();
    });

    it('should match snapshot - without access keys', async () => {
        updateSettings({ provideAccessKeys: false });
        await verifyModalHTML();
    });
});

describe('Hiding modal fields', () => {
    function testElementRendered(elementId: string) {
        const fullyPopulatedLine = TaskBuilder.createFullyPopulatedTask().toFileLineString();
        const task = taskFromLine({ line: fullyPopulatedLine, path: '' });

        const onSubmit = (_: Task[]): void => {};
        const { container } = renderAndCheckModal(task, onSubmit);

        getAndCheckRenderedElement(container, elementId);
    }

    function testElementNotRendered(elementId: string) {
        const fullyPopulatedLine = TaskBuilder.createFullyPopulatedTask().toFileLineString();
        const task = taskFromLine({ line: fullyPopulatedLine, path: '' });

        const onSubmit = (_: Task[]): void => {};
        const { container } = renderAndCheckModal(task, onSubmit);

        const element = container.ownerDocument.getElementById(elementId) as unknown;
        expect(element).toBeNull();
    }

    const fields = Object.keys(getSettings().isShownInEditModal) as (keyof EditModalShowSettings)[];

    it.each(fields)('should show %s field by default', (field) => {
        testElementRendered(field);
    });

    it.each(fields)('should show %s field even if it is absent in the settings', (field) => {
        updateSettings({ isShownInEditModal: optionsWithoutARandomField() });

        testElementRendered(field);
    });

    function hideFields(...fields: (keyof EditModalShowSettings)[]) {
        const withHiddenField = { ...getSettings().isShownInEditModal };
        for (const field of fields) {
            withHiddenField[field] = false;
        }
        return withHiddenField;
    }

    it.each(fields)('should hide %s field', (field) => {
        updateSettings({ isShownInEditModal: hideFields(field) });

        testElementNotRendered(field);
    });

    it('should hide line after priority', () => {
        updateSettings({ isShownInEditModal: hideFields('priority') });

        testElementNotRendered('line-after-priority');
    });

    it('should hide "Only future dates checkbox" and line after happens dates', () => {
        updateSettings({ isShownInEditModal: hideFields(...HAPPENS_EDIT_MODAL_FIELDS) });
        testElementNotRendered('only-future-dates');
        testElementNotRendered('line-after-happens-dates');
    });

    it('should hide line after dependencies', () => {
        updateSettings({ isShownInEditModal: hideFields('before_this', 'after_this') });

        testElementNotRendered('line-after-dependencies');
    });
});

describe('Ordering modal fields', () => {
    afterEach(() => {
        resetSettings();
    });

    function renderedFieldIds() {
        const fullyPopulatedLine = TaskBuilder.createFullyPopulatedTask().toFileLineString();
        const task = taskFromLine({ line: fullyPopulatedLine, path: '' });
        const { container } = renderAndCheckModal(task, () => {});

        // The order of fields in the DOM is also the Tab order.
        // Include separator lines to check their positions between groups.
        const fields = Object.keys(getSettings().isShownInEditModal);
        return Array.from(container.querySelectorAll('[id], hr'))
            .filter((element) => element.tagName === 'HR' || fields.includes(element.id))
            .map((element) => (element.tagName === 'HR' ? '---' : element.id));
    }

    it('should render fields in the default order and lines between them', () => {
        expect(renderedFieldIds()).toEqual([
            'priority',
            '---',
            'recurrence',
            'due',
            'scheduled',
            'start',
            '---',
            'before_this',
            'after_this',
            '---',
            'status',
            'created',
            'done',
            'cancelled',
        ]);
    });

    it('should render fields in the saved order and lines between them', () => {
        updateSettings({
            editModalFieldOrder: [
                ['cancelled', 'done', 'status', 'created'],
                ['start', 'due', 'recurrence', 'scheduled'],
                ['priority'],
                ['after_this', 'before_this'],
            ],
        });

        expect(renderedFieldIds()).toEqual([
            'cancelled',
            'done',
            'status',
            'created',
            '---',
            'start',
            'due',
            'recurrence',
            'scheduled',
            '---',
            'priority',
            '---',
            'after_this',
            'before_this',
        ]);
    });
});

describe('Buttons in the modal on mobile', () => {
    // Regression test for the Apply button needing two taps on mobile.
    //
    // '.is-mobile .tasks-edit-modal-container:focus-within .modal-content' adds up to
    // 360px of padding while a field has focus, to let the sticky button bar scroll
    // clear of the software keyboard. WebKit does not focus a <button> when it is
    // tapped, but it does blur the focused text field, so that padding is removed
    // part-way through the tap and the button bar moves several hundred pixels. By
    // the time the tap finishes, the button is no longer under the finger and the
    // click is delivered to the <form> instead - so the first tap appears to do
    // nothing.
    //
    // Preventing the default action of 'mousedown' stops the focus change, so the
    // field keeps focus, the padding stays, and nothing moves during the tap.
    //
    // jsdom has no layout and does not move focus on 'mousedown', so this checks the
    // one thing it can: that the default action is cancelled.
    it.each([['Apply'], ['Cancel']])(
        'should cancel the default focus change when %s is pressed',
        async (buttonText) => {
            const task = new TaskBuilder().build();
            const { result } = renderAndCheckModal(task, () => {});

            const button = result.getByText(buttonText) as HTMLButtonElement;

            // fireEvent resolves to false when a listener called preventDefault().
            await expect(fireEvent.mouseDown(button)).resolves.toBe(false);
        },
    );

    it('should cancel the default focus change when a dependency is removed', async () => {
        const blockingTask = new TaskBuilder().id('abcdef').description('Wash the bin').build();
        const task = new TaskBuilder().dependsOn(['abcdef']).description('Take out the trash').build();
        const { container } = renderAndCheckModal(task, () => {}, [task, blockingTask]);

        // The dependency fields are only rendered once the component has mounted.
        const deleteButton = await waitFor(() => {
            const button = container.querySelector<HTMLButtonElement>('.task-dependency-delete');
            expect(button).not.toBeNull();
            return button!;
        });

        await expect(fireEvent.mouseDown(deleteButton)).resolves.toBe(false);
    });
});

describe('Description field', () => {
    function openModal() {
        const task = new TaskBuilder().description('Take out the trash').build();
        const { container } = renderAndCheckModal(task, () => {});
        const description = getAndCheckRenderedElement<HTMLElement>(container, 'description');
        const editableElement = description.querySelector('.cm-content')!;
        return { container, description, editableElement };
    }

    describe('focus', () => {
        afterEach(() => {
            vi.restoreAllMocks();
        });

        it('should put the cursor in the Description field when the modal opens', async () => {
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');

            const { container, editableElement } = openModal();
            // Earlier tests' modals may still be calling focus(), so only look at this modal's elements
            const focusedInThisModal = () =>
                (focus.mock.contexts as HTMLElement[]).filter((element) => container.contains(element));
            await waitFor(() => expect(focusedInThisModal()).not.toEqual([]));

            expect(focusedInThisModal()).toEqual([editableElement]);
            expect(document.activeElement).toBe(editableElement);
        });

        /**
         * Click in the Description field, but not on its text, as in the space below a single line of text.
         * Unlike a browser, jsdom does not move the focus away from the previous field on a click.
         */
        async function clickAwayFromText(description: HTMLElement) {
            await fireEvent.click(description);
        }

        it('should focus the Description when clicking in the field, away from its text', async () => {
            const { container, description, editableElement } = openModal();
            await waitFor(() => expect(document.activeElement).toBe(editableElement));
            const due = getAndCheckRenderedElement<HTMLInputElement>(container, 'due');
            due.focus();

            await clickAwayFromText(description);

            expect(document.activeElement).toBe(editableElement);
        });
    });

    describe('access key', () => {
        function getEditableElement(): Element {
            const { description, editableElement } = openModal();
            expect(description.getAttribute('accesskey')).toEqual(null);
            return editableElement;
        }

        it('should put the access key on the editable element, as the container cannot take the focus', () => {
            updateSettings({ provideAccessKeys: true });

            const editableElement = getEditableElement();
            expect(editableElement.getAttribute('accesskey')).toEqual('t');
        });

        it('should not have an access key, if access keys are turned off', () => {
            updateSettings({ provideAccessKeys: false });

            const editableElement = getEditableElement();
            expect(editableElement.getAttribute('accesskey')).toEqual(null);
        });
    });
});
