import { Platform } from 'obsidian';
import type { Task } from 'Task/Task';
import { TaskRegularExpressions } from 'Task/TaskRegularExpressions';
import { RemoveTaskDate, SetTaskDate } from 'ui/EditInstructions/DateInstructions';
import type { AllTaskDateFields } from 'DateTime/DateFieldTypes';
import { splitDateText } from 'DateTime/Postponer';
import type { TaskSaver } from 'ui/Menus/TaskEditingMenu';
import { logging } from 'lib/logging';
import { renderTabletDatePicker } from 'ui/Menus/TabletDatePicker';

let closeDatePicker: (() => boolean) | undefined;

/**
 * A calendar date picker which edits a date value in a {@link Task} object.
 * @param parentElement
 * @param task
 * @param dateFieldToEdit
 * @param taskSaver
 */
export function promptForDate(
    parentElement: HTMLElement,
    task: Task,
    dateFieldToEdit: AllTaskDateFields,
    taskSaver: TaskSaver,
) {
    showDatePicker(
        parentElement,
        task[dateFieldToEdit]?.format(TaskRegularExpressions.dateFormat) ?? '',
        splitDateText(dateFieldToEdit),
        async (value) => {
            const newTask = value
                ? new SetTaskDate(
                      dateFieldToEdit,
                      window.moment(value, TaskRegularExpressions.dateFormat).toDate(),
                  ).apply(task)
                : new RemoveTaskDate(dateFieldToEdit, task).apply(task);
            await taskSaver(task, newTask);
        },
    );
}

function showDatePicker(
    parentElement: HTMLElement,
    initialDate: string,
    label: string,
    onChange: (value: string) => Promise<void>,
) {
    const doc = parentElement.ownerDocument;
    const rect = parentElement.getBoundingClientRect();
    const view = doc.defaultView ?? window;
    const isIosApp = Platform.isIosApp;

    // WebKit retains focus on iPad when its native calendar closes.
    if (isIosApp && Platform.isTablet) {
        const calendar = doc.body.createDiv({ cls: 'tasks-tablet-date-picker' });
        calendar.setAttribute('role', 'dialog');
        calendar.setAttribute('aria-label', label);
        const close = closeOnDismiss(calendar);
        renderTabletDatePicker(calendar, initialDate, async (value) => {
            if (close() && value !== initialDate) {
                await onChange(value);
            }
        });
        positionBesideDate(calendar, rect, view);
        calendar.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
        return;
    }

    // Keep the input outside rendered Markdown and Live Preview editor content.
    const input = doc.body.createEl('input', {
        type: 'date',
        cls: 'tasks-date-picker-popover',
        attr: { 'aria-label': label, tabindex: '-1' },
    });
    input.value = initialDate;
    const close = closeOnDismiss(input);
    const save = async () => {
        const value = input.value;
        if (close() && (!isIosApp || value !== initialDate)) {
            await onChange(value);
        }
    };

    const gap = 4;
    input.style.height = `${rect.height + 2 * gap}px`;
    input.style.left = `${Math.max(0, Math.min(rect.left, view.innerWidth - input.offsetWidth))}px`;
    input.style.top = `${rect.top - gap}px`;

    if (isIosApp) {
        // iPhone blurs the field on native dismissal. Wheel changes are draft values until then.
        input.addEventListener('blur', save);
        input.focus();
        input.click();
        if (doc.activeElement === input) {
            return;
        }
    } else {
        input.addEventListener('change', save);
        if (typeof input.showPicker === 'function') {
            try {
                // Chromium snapshots the anchor position without updating layout.
                input.getBoundingClientRect();
                input.showPicker();
                return;
            } catch (error) {
                logging.getLogger('tasks.DatePicker').warn('Could not open the native date picker.', error);
            }
        }
    }

    // Keep the native input tappable if the picker could not be opened.
    input.classList.add('tasks-date-picker-fallback');
    input.style.removeProperty('height');
    positionBesideDate(input, rect, view);
    input.tabIndex = 0;
    input.focus();
    input.click();
}

function positionBesideDate(picker: HTMLElement, rect: DOMRect, view: Window) {
    picker.style.left = `${Math.max(0, Math.min(rect.left, view.innerWidth - picker.offsetWidth))}px`;
    picker.style.top = `${
        rect.bottom + picker.offsetHeight > view.innerHeight ? Math.max(0, rect.top - picker.offsetHeight) : rect.bottom
    }px`;
}

function closeOnDismiss(picker: HTMLElement) {
    closeDatePicker?.();
    const doc = picker.ownerDocument;
    const close = () => {
        if (closeDatePicker !== close) {
            return false;
        }
        closeDatePicker = undefined;
        doc.removeEventListener('pointerdown', onPointerDown, true);
        doc.removeEventListener('keydown', onKeyDown, true);
        picker.remove();
        return true;
    };
    const onPointerDown = (event: PointerEvent) => {
        if (!picker.contains(event.target as Node)) {
            close();
        }
    };
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            close();
        }
    };
    closeDatePicker = close;
    doc.addEventListener('pointerdown', onPointerDown, true);
    doc.addEventListener('keydown', onKeyDown, true);
    return close;
}
