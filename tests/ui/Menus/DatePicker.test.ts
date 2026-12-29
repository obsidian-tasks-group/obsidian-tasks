import type flatpickr from 'flatpickr';
import moment from 'moment';

import { promptForDate } from 'ui/Menus/DatePicker';
import { withLocale } from '../../TestingTools/DateTestHelpers';
import { TaskBuilder } from '../../TestingTools/TaskBuilder';

window.moment = moment;

interface ElementWithFlatpickr extends HTMLElement {
    _flatpickr?: flatpickr.Instance;
}

describe('DatePicker', () => {
    it.fails('should select the existing task date when opened in Arabic locale', () => {
        const parentElement = document.createElement('span') as ElementWithFlatpickr;
        document.body.appendChild(parentElement);

        try {
            withLocale('ar', () => {
                const task = new TaskBuilder().dueDate('2026-11-29').build();
                promptForDate(parentElement, task, 'dueDate', vi.fn());

                const fp = parentElement._flatpickr;
                expect(fp).toBeDefined();
                expect(fp!.selectedDates).toHaveLength(1);
                expect(fp!.selectedDates[0].getFullYear()).toBe(2026);
                expect(fp!.selectedDates[0].getMonth()).toBe(10); // November (0-indexed)
                expect(fp!.selectedDates[0].getDate()).toBe(29);
            });
        } finally {
            parentElement._flatpickr?.destroy();
            parentElement.remove();
        }
    });
});
