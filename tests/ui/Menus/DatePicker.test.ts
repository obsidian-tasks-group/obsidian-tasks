import { getByRole, waitFor } from '@testing-library/svelte';
import { getSettings, updateSettings } from 'Config/Settings';
import { Logger } from 'lib/logging';
import moment from 'moment/moment';
import { Platform } from 'obsidian';
import { promptForDate } from 'ui/Menus/DatePicker';
import type { TaskSaver } from 'ui/Menus/TaskEditingMenu';
import { withTimezone } from '../../TestingTools/DateTestHelpers';
import { fromLine } from '../../TestingTools/TestHelpers';
import { TestableTaskSaver } from './MenuTestingHelpers';

window.moment = moment;

const initialDate = '2026-11-16';
const initialLine = `- [ ] Test task 📅 ${initialDate}`;
const originalShowPicker = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'showPicker');

function openDatePicker(line = initialLine, taskSaver: TaskSaver = TestableTaskSaver.testableTaskSaver) {
    const task = fromLine({ line });
    promptForDate(document.body.createSpan(), task, 'dueDate', taskSaver);
    return document.querySelector<HTMLInputElement>('input[type="date"]')!;
}

function openTabletDatePicker() {
    vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);
    vi.spyOn(Platform, 'isTablet', 'get').mockReturnValue(true);
    return openDatePicker();
}

beforeEach(() => {
    TestableTaskSaver.reset();
    Object.defineProperty(HTMLInputElement.prototype, 'showPicker', { configurable: true, value: vi.fn() });
});

afterEach(() => {
    vi.restoreAllMocks();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.body.replaceChildren();
    if (originalShowPicker) {
        Object.defineProperty(HTMLInputElement.prototype, 'showPicker', originalShowPicker);
    } else {
        Reflect.deleteProperty(HTMLInputElement.prototype, 'showPicker');
    }
});

describe('native date picker', () => {
    it('should anchor the calendar to the clicked date line', () => {
        const rect = DOMRect.fromRect({ x: 50, y: 100, height: 20 });
        const gap = 4;
        vi.spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect').mockReturnValue(rect);

        const input = openDatePicker();

        expect(input.style.top).toBe(`${rect.top - gap}px`);
        expect(input.style.height).toBe(`${rect.height + 2 * gap}px`);
    });

    it.each(['America/Los_Angeles', 'Pacific/Auckland'])(
        'should save the selected calendar date in %s',
        async (timezone) => {
            const selectedDate = '2026-11-17';
            let input: HTMLInputElement;
            withTimezone(timezone, () => {
                input = openDatePicker();
                expect(input.value).toBe(initialDate);
                expect(input.showPicker).toHaveBeenCalledOnce();
                expect(document.activeElement).not.toBe(input);

                input.value = selectedDate;
                input.dispatchEvent(new Event('change'));
            });

            await waitFor(() => {
                withTimezone(timezone, () => {
                    expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toEqualMoment(moment(selectedDate));
                    expect(input.isConnected).toBe(false);
                });
            });
        },
    );

    it('should remove a cleared date', async () => {
        const input = openDatePicker();

        input.value = '';
        input.dispatchEvent(new Event('change'));

        await waitFor(() => {
            expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toBeNull();
            expect(input.isConnected).toBe(false);
        });
    });

    it('should wait for native Done before saving the final iPhone date', async () => {
        vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);

        const input = openDatePicker();

        expect(input.showPicker).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
        expect(input.classList.contains('tasks-date-picker-fallback')).toBe(false);
        expect(document.querySelectorAll('button')).toHaveLength(0);

        input.value = '2026-12-16';
        input.dispatchEvent(new Event('change'));
        input.value = '2026-12-17';
        input.dispatchEvent(new Event('change'));
        expect(input.isConnected).toBe(true);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();

        input.blur();

        await waitFor(() => {
            expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toEqualMoment(moment('2026-12-17'));
            expect(input.isConnected).toBe(false);
        });
    });

    it('should remove a reset iPhone date on native Done', async () => {
        vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);

        const input = openDatePicker();
        input.value = '';
        input.dispatchEvent(new Event('change'));
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();

        input.blur();

        await waitFor(() => expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toBeNull());
        expect(input.isConnected).toBe(false);
    });

    it('should keep an invalid source date on native Done and allow it to be corrected', async () => {
        vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);
        const line = '- [ ] Test task 📅 2026-02-30';
        const untouched = openDatePicker(line);
        expect(untouched.value).toBe('');
        untouched.blur();
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();

        const corrected = openDatePicker(line);
        corrected.value = '2026-02-28';
        corrected.blur();
        await waitFor(() =>
            expect(TestableTaskSaver.tasksBeingSaved?.[0].toFileLineString()).toBe('- [ ] Test task 📅 2026-02-28'),
        );
    });

    it.each([
        { taskFormat: 'tasksPluginEmoji', line: `- [ ] Test task 🛫 2026-11-15 📅 ${initialDate}` },
        { taskFormat: 'dataview', line: `- [ ] Test task  [start:: 2026-11-15]  [due:: ${initialDate}]` },
    ] as const)(
        'should load and save $taskFormat dates when Moment uses Arabic digits',
        async ({ taskFormat, line }) => {
            vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);
            const originalLocale = moment.locale();
            const originalFormat = getSettings().taskFormat;
            try {
                moment.locale('ar');
                updateSettings({ taskFormat });
                const input = openDatePicker(line);
                expect(input.value).toBe(initialDate);
                const selectedDate = '2026-12-17';
                input.value = selectedDate;
                input.blur();
                await waitFor(() => expect(TestableTaskSaver.tasksBeingSaved).toBeDefined());
                const savedLine = TestableTaskSaver.tasksBeingSaved![0].toFileLineString();
                expect(savedLine).toBe(line.replace(initialDate, selectedDate));
                expect(fromLine({ line: savedLine }).dueDate).toEqualMoment(moment(selectedDate));
            } finally {
                updateSettings({ taskFormat: originalFormat });
                moment.locale(originalLocale);
            }
        },
    );

    it('should discard a draft when cancelling the iPhone picker with Escape', () => {
        vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);

        const input = openDatePicker();
        input.value = '2026-12-16';
        input.dispatchEvent(new Event('change'));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        input.dispatchEvent(new FocusEvent('blur'));

        expect(input.isConnected).toBe(false);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
    });

    it.each(['iPad', 'MacIntel'])('should keep Apply available in a narrow iPad window reporting %s', (platform) => {
        vi.spyOn(Platform, 'isIosApp', 'get').mockReturnValue(true);
        vi.spyOn(Platform, 'isTablet', 'get').mockReturnValue(false);
        vi.spyOn(window, 'navigator', 'get').mockReturnValue({
            ...window.navigator,
            platform,
            maxTouchPoints: 5,
        });

        const input = openDatePicker();
        input.value = '2026-12-17';
        input.blur();

        expect(input.isConnected).toBe(true);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
        expect(getByRole(document.body, 'button', { name: 'Apply' })).toBeDefined();
    });

    it('should save the final native iPad date only on Apply', async () => {
        const input = openTabletDatePicker();
        expect(input.showPicker).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
        expect(input.classList.contains('tasks-date-picker-fallback')).toBe(true);

        input.value = '2026-12-16';
        input.dispatchEvent(new Event('change'));
        const selectedDate = '2026-12-17';
        input.value = selectedDate;
        input.dispatchEvent(new Event('change'));
        input.blur();
        expect(input.isConnected).toBe(true);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();

        const apply = getByRole(document.body, 'button', { name: 'Apply' });
        apply.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(input.isConnected).toBe(true);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
        apply.click();

        await waitFor(() => {
            expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toEqualMoment(moment(selectedDate));
            expect(input.isConnected).toBe(false);
        });
    });

    it('should remove an iPad date when a native Reset is applied', async () => {
        const input = openTabletDatePicker();
        input.value = '';
        input.dispatchEvent(new Event('change'));
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
        getByRole(document.body, 'button', { name: 'Apply' }).click();

        await waitFor(() => expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toBeNull());
        expect(input.isConnected).toBe(false);
    });

    it('should follow the date when an iPad window resizes without losing the draft', () => {
        const anchorRect = vi
            .spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect')
            .mockReturnValue(DOMRect.fromRect({ x: 650, y: 70, height: 20 }));
        const input = openTabletDatePicker();
        const editor = input.parentElement!;
        expect(editor.style.left).toBe('650px');
        input.value = '2026-12-17';

        anchorRect.mockReturnValue(DOMRect.fromRect({ x: 300, y: 120, height: 20 }));
        window.dispatchEvent(new Event('resize'));
        expect(editor.style.left).toBe('300px');
        expect(editor.style.top).toBe('140px');
        expect(input.value).toBe('2026-12-17');
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();

        getByRole(editor, 'button', { name: 'Cancel' }).click();
        anchorRect.mockClear();
        window.dispatchEvent(new Event('resize'));
        expect(anchorRect).not.toHaveBeenCalled();
    });

    it.each(['Cancel', 'an outside tap'])('should discard an iPad draft on %s', (dismissal) => {
        const input = openTabletDatePicker();
        input.value = '2026-12-16';
        input.dispatchEvent(new Event('change'));
        if (dismissal === 'Cancel') {
            getByRole(document.body, 'button', { name: 'Cancel' }).click();
        } else {
            document.body.dispatchEvent(new Event('pointerdown'));
        }

        expect(input.isConnected).toBe(false);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
    });

    it.each(['missing', 'restricted'])('should allow date editing when showPicker is %s', async (support) => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
        const error = new DOMException('Not allowed', 'NotAllowedError');
        Object.defineProperty(HTMLInputElement.prototype, 'showPicker', {
            value:
                support === 'missing'
                    ? undefined
                    : vi.fn(() => {
                          throw error;
                      }),
        });
        const input = openDatePicker();

        expect(input.classList.contains('tasks-date-picker-fallback')).toBe(true);
        expect(input.style.height).toBe('');
        expect(document.activeElement).toBe(input);
        expect(input.tabIndex).toBe(0);
        if (support === 'missing') {
            expect(warn).not.toHaveBeenCalled();
        } else {
            expect(warn).toHaveBeenCalledExactlyOnceWith('Could not open the native date picker.', error);
        }
        input.value = '';
        input.dispatchEvent(new Event('change'));
        await waitFor(() => expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toBeNull());
        expect(input.isConnected).toBe(false);
    });

    it('should close before saving asynchronously', async () => {
        const input = openDatePicker(initialLine, async (task, newTasks) => {
            await Promise.resolve();
            await TestableTaskSaver.testableTaskSaver(task, newTasks);
        });
        input.value = '';
        input.dispatchEvent(new Event('change'));

        expect(input.isConnected).toBe(false);
        await waitFor(() => expect(TestableTaskSaver.tasksBeingSaved?.[0].dueDate).toBeNull());
    });

    it.each([
        { name: 'Escape', event: new KeyboardEvent('keydown', { key: 'Escape' }) },
        { name: 'outside click', event: new Event('pointerdown') },
    ])('should dismiss on $name without saving', ({ event }) => {
        const input = openDatePicker();
        document.body.dispatchEvent(event);

        expect(input.isConnected).toBe(false);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
    });

    it('should replace a reopened picker without saving', () => {
        const reopenedInput = openDatePicker();
        reopenedInput.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(reopenedInput.isConnected).toBe(true);

        const replacementInput = openDatePicker();
        expect(reopenedInput.isConnected).toBe(false);
        expect(replacementInput.value).toBe(initialDate);
        expect(document.querySelectorAll('input[type="date"]')).toHaveLength(1);
        expect(TestableTaskSaver.tasksBeingSaved).toBeUndefined();
    });
});
