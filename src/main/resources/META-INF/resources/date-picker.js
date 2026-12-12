const pickerDayLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const pickerMonthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const pickerWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const pickerFullWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

function dateLabelFormatter(options) {
    const short = new Intl.DateTimeFormat(undefined, options);
    const withYear = new Intl.DateTimeFormat(undefined, { ...options, year: 'numeric' });
    return (date, includeYear = false) => (includeYear || date.getFullYear() !== new Date().getFullYear()
        ? withYear : short).format(date);
}

function pickerDateValue(date) {
    return [
        String(date.getFullYear()).padStart(4, '0'),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
    ].join('-');
}

function parsePickerDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return null;
    const date = new Date(value + 'T00:00:00');
    return Number.isNaN(date.getTime()) || pickerDateValue(date) !== value ? null : date;
}

function movePickerDay(day, count) {
    const next = new Date(day);
    next.setDate(next.getDate() + count);
    return next;
}

function movePickerMonth(day, count) {
    const next = new Date(day);
    next.setDate(1);
    next.setMonth(next.getMonth() + count + 1, 0);
    next.setDate(Math.min(next.getDate(), day.getDate()));
    return next;
}

class DatePicker extends HTMLElement {
    connectedCallback() {
        if (this.panel) return;
        this.field = this.querySelector('input');
        const label = this.field.labels[0]?.textContent.trim() || 'Date';
        this.trigger = this.button('Open calendar for ' + label.toLowerCase(), '', 'date-picker-trigger');
        this.trigger.classList.add('quiet');
        this.trigger.setAttribute('aria-haspopup', 'dialog');
        this.trigger.setAttribute('aria-expanded', 'false');
        this.trigger.append(createIcon('calendar'));
        this.panel = document.createElement('div');
        this.panel.id = this.field.id + '-picker';
        this.panel.className = 'date-picker-panel';
        this.panel.setAttribute('popover', 'auto');
        this.panel.setAttribute('role', 'dialog');
        this.panel.setAttribute('aria-label', label + ' calendar');
        this.trigger.setAttribute('aria-controls', this.panel.id);

        const header = document.createElement('div');
        header.className = 'date-picker-heading';
        this.previous = this.button('Previous month', '');
        this.previous.append(createIcon('chevron-left'));
        this.heading = document.createElement('strong');
        this.heading.setAttribute('aria-live', 'polite');
        this.next = this.button('Next month', '');
        this.next.append(createIcon('chevron-right'));
        header.append(this.previous, this.heading, this.next);

        const weekdays = document.createElement('div');
        weekdays.className = 'date-picker-weekdays';
        for (let index = 0; index < 7; index++) {
            const day = new Date(2024, 0, index + 1);
            const name = document.createElement('abbr');
            name.title = pickerFullWeekday.format(day);
            name.textContent = pickerWeekday.format(day);
            weekdays.append(name);
        }
        this.days = document.createElement('div');
        this.days.className = 'date-picker-days';
        this.days.setAttribute('role', 'group');
        this.days.setAttribute('aria-label', 'Days of the month');
        const footer = document.createElement('div');
        footer.className = 'date-picker-footer';
        const today = this.button('Choose today', 'Today');
        const close = this.button('Close date picker', 'Close');
        footer.append(today, close);
        this.panel.append(header, weekdays, this.days, footer);
        this.append(this.trigger, this.panel);

        this.reposition = () => {
            if (this.open) positionPickerPanel(this, this.panel, { minWidth: 302, maxHeight: 386 });
        };
        this.trigger.addEventListener('click', () => this.open ? this.close(true) : this.show());
        this.previous.addEventListener('click', () => this.setDay(movePickerMonth(this.day, -1)));
        this.next.addEventListener('click', () => this.setDay(movePickerMonth(this.day, 1)));
        today.addEventListener('click', () => this.choose(pickerDateValue(new Date())));
        close.addEventListener('click', () => this.close(true));
        this.days.addEventListener('click', event => {
            const date = event.target.closest('[data-date]')?.dataset.date;
            if (date) this.choose(date);
        });
        this.panel.addEventListener('keydown', event => this.handleKey(event));
        this.panel.addEventListener('focusout', event => {
            if (event.relatedTarget && !this.contains(event.relatedTarget)) this.close();
        });
        this.panel.addEventListener('beforetoggle', event => {
            this.trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
            if (event.newState === 'closed') this.removeViewportListeners();
        });
    }

    disconnectedCallback() { this.removeViewportListeners(); }

    get open() { return this.panel?.matches(':popover-open') ?? false; }
    set disabled(value) {
        this.field.disabled = this.trigger.disabled = value;
        if (value) this.close();
    }

    button(name, text, className = 'quiet') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.setAttribute('aria-label', name);
        button.textContent = text;
        return button;
    }

    removeViewportListeners() {
        window.removeEventListener('resize', this.reposition);
        window.removeEventListener('scroll', this.reposition, true);
        window.visualViewport?.removeEventListener('resize', this.reposition);
        window.visualViewport?.removeEventListener('scroll', this.reposition);
    }

    show() {
        this.setDay(parsePickerDate(this.field.value) ?? parsePickerDate(pickerDateValue(new Date())));
        this.panel.showPopover({ source: this.trigger });
        this.reposition();
        this.days.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
        window.addEventListener('resize', this.reposition);
        window.addEventListener('scroll', this.reposition, true);
        window.visualViewport?.addEventListener('resize', this.reposition);
        window.visualViewport?.addEventListener('scroll', this.reposition);
    }

    close(restoreFocus = false) {
        if (this.open) this.panel.hidePopover();
        if (restoreFocus) this.trigger.focus({ preventScroll: true });
    }

    choose(value) {
        this.close(true);
        if (this.field.value === value) return;
        this.field.value = value;
        this.field.dispatchEvent(new Event('input', { bubbles: true }));
        this.field.dispatchEvent(new Event('change', { bubbles: true }));
    }

    setDay(day, focus = false) {
        if (day.getFullYear() < 1 || day.getFullYear() > 9999) return;
        this.day = day;
        const month = new Date(day);
        month.setDate(1);
        const title = pickerMonthLabel.format(month);
        if (this.heading.textContent !== title) this.heading.textContent = title;
        const first = movePickerDay(month, -((month.getDay() + 6) % 7));
        const active = pickerDateValue(day);
        const today = pickerDateValue(new Date());
        const buttons = Array.from({ length: 42 }, (_, index) => {
            const date = movePickerDay(first, index);
            const value = pickerDateValue(date);
            const button = this.button(pickerDayLabel.format(date), String(date.getDate()));
            button.dataset.date = value;
            button.tabIndex = value === active ? 0 : -1;
            button.classList.toggle('outside-month', date.getMonth() !== month.getMonth());
            button.setAttribute('aria-pressed', String(value === this.field.value));
            if (value === today) button.setAttribute('aria-current', 'date');
            button.disabled = date.getFullYear() < 1 || date.getFullYear() > 9999;
            return button;
        });
        this.days.replaceChildren(...buttons);
        if (focus) this.days.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
        this.reposition();
    }

    handleKey(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.close(true);
            return;
        }
        if (!event.target.dataset.date) return;
        const offset = (this.day.getDay() + 6) % 7;
        const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -offset, End: 6 - offset };
        let next;
        if (Object.hasOwn(steps, event.key)) next = movePickerDay(this.day, steps[event.key]);
        else if (event.key === 'PageUp' || event.key === 'PageDown') {
            next = movePickerMonth(this.day, (event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1));
        }
        if (!next) return;
        event.preventDefault();
        event.stopPropagation();
        this.setDay(next, true);
    }
}

customElements.define('date-picker', DatePicker);
