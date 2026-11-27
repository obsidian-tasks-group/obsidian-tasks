import { TaskRegularExpressions } from 'Task/TaskRegularExpressions';

export function renderTabletDatePicker(
    container: HTMLElement,
    initialDate: string,
    save: (value: string) => Promise<void>,
): void {
    const dateFormat = TaskRegularExpressions.dateFormat;
    const today = window.moment();
    const initial = window.moment(initialDate, dateFormat, true);
    let draft = initial.isValid() ? initial.clone().locale('en').format(dateFormat) : '';
    const visibleMonth = (draft ? initial : today.clone()).startOf('month');

    const header = container.createDiv({ cls: 'tasks-tablet-date-picker-header' });
    const previous = createButton(header, 'Previous month', '‹');
    const month = header.createEl('select');
    month.setAttribute('aria-label', 'Month');
    for (let index = 0; index < 12; index++) {
        const option = month.createEl('option');
        option.value = String(index);
        option.textContent = visibleMonth.clone().month(index).format('MMMM');
    }
    const year = header.createEl('input');
    year.type = 'number';
    year.inputMode = 'numeric';
    year.enterKeyHint = 'done';
    year.min = '1';
    year.max = '9999';
    year.setAttribute('aria-label', 'Year');
    const next = createButton(header, 'Next month', '›');

    const weekdays = container.createDiv({ cls: 'tasks-tablet-date-picker-weekdays' });
    weekdays.setAttribute('aria-hidden', 'true');
    const startOfWeek = visibleMonth.clone().startOf('week');
    for (let index = 0; index < 7; index++) {
        const name = weekdays.createDiv();
        name.textContent = startOfWeek.clone().add(index, 'days').format('dd');
    }
    const days = container.createDiv({ cls: 'tasks-tablet-date-picker-days' });
    days.setAttribute('role', 'group');

    const actions = container.createDiv({ cls: 'tasks-tablet-date-picker-actions' });
    const clear = createButton(actions, 'Clear');
    const done = createButton(actions, 'Done');
    done.classList.add('mod-cta');

    function updateDraft(value: string, button?: HTMLButtonElement) {
        days.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        draft = value;
        button?.setAttribute('aria-pressed', 'true');
        clear.disabled = !draft;
    }

    function renderMonth() {
        const monthIndex = visibleMonth.month();
        const yearNumber = visibleMonth.year();
        month.value = String(monthIndex);
        year.value = String(yearNumber);
        previous.disabled = yearNumber === 1 && monthIndex === 0;
        next.disabled = yearNumber === 9999 && monthIndex === 11;

        days.setAttribute('aria-label', visibleMonth.format('MMMM YYYY'));
        days.replaceChildren();
        for (let day = 1; day <= visibleMonth.daysInMonth(); day++) {
            const date = visibleMonth.clone().date(day);
            // Localize the labels while keeping the Markdown date in ASCII digits.
            const value = date.clone().locale('en').format(dateFormat);
            const button = createButton(days, date.format('dddd, LL'), date.format('D'));
            if (day === 1) {
                button.style.gridColumnStart = String(visibleMonth.weekday() + 1);
            }
            button.setAttribute('aria-pressed', String(value === draft));
            if (date.isSame(today, 'day')) {
                button.setAttribute('aria-current', 'date');
            }
            button.addEventListener('click', () => updateDraft(value, button));
        }
    }

    previous.addEventListener('click', () => {
        visibleMonth.subtract(1, 'month');
        renderMonth();
    });
    next.addEventListener('click', () => {
        visibleMonth.add(1, 'month');
        renderMonth();
    });
    month.addEventListener('change', () => {
        visibleMonth.month(Number(month.value));
        renderMonth();
    });
    year.addEventListener('change', () => {
        const value = year.valueAsNumber;
        if (Number.isInteger(value) && value >= 1 && value <= 9999) {
            visibleMonth.year(value);
        }
        renderMonth();
    });
    year.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            year.blur();
        }
    });
    clear.addEventListener('click', () => updateDraft(''));
    done.addEventListener('click', async () => await save(draft));
    clear.disabled = !draft;
    renderMonth();
}

function createButton(parent: HTMLElement, label: string, text = label): HTMLButtonElement {
    const button = parent.createEl('button');
    button.type = 'button';
    button.textContent = text;
    if (label !== text) {
        button.setAttribute('aria-label', label);
    }
    return button;
}
