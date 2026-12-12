let pickerSequence = 0;

function positionPickerPanel(trigger, panel, { minWidth, maxHeight, blockAnchor = trigger, alignEnd = false }) {
    const rect = trigger.getBoundingClientRect();
    const block = blockAnchor === trigger ? rect : blockAnchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const height = viewport?.height ?? window.innerHeight;
    const width = viewport?.width ?? window.innerWidth;
    const top = viewport?.offsetTop ?? 0;
    const left = viewport?.offsetLeft ?? 0;
    const below = height + top - block.bottom - 18;
    const above = block.top - top - 18;
    const flip = below < maxHeight && above > below;
    const panelWidth = Math.min(Math.max(rect.width, minWidth), width - 24);
    panel.style.width = `${panelWidth}px`;
    panel.style.maxHeight = `${Math.max(44, Math.min(maxHeight, flip ? above : below))}px`;
    const inlineStart = alignEnd ? rect.right - panelWidth : rect.left;
    panel.style.left = `${Math.max(left + 12, Math.min(inlineStart, width + left - panelWidth - 12))}px`;
    panel.style.top = `${flip ? block.top - panel.getBoundingClientRect().height - 6 : block.bottom + 6}px`;
}

function positionContextPanel(panel, { x, y }) {
    const viewport = window.visualViewport;
    const left = (viewport?.offsetLeft ?? 0) + 8;
    const top = (viewport?.offsetTop ?? 0) + 8;
    const width = (viewport?.width ?? window.innerWidth) - 16;
    const height = (viewport?.height ?? window.innerHeight) - 16;
    panel.style.width = Math.min(240, width) + 'px';
    panel.style.maxHeight = height + 'px';
    const bounds = panel.getBoundingClientRect();
    panel.style.left = Math.max(left, Math.min(x, left + width - bounds.width)) + 'px';
    panel.style.top = Math.max(top, Math.min(y, top + height - bounds.height)) + 'px';
}

function bindItemContext(target, anchor, open) {
    const ignored = 'a, input, textarea, project-picker, [contenteditable]';
    target.addEventListener('contextmenu', event => {
        if (event.defaultPrevented || event.pointerType === 'touch' || event.target.closest(ignored)) return;
        const bounds = anchor.getBoundingClientRect();
        const point = event.clientX || event.clientY
            ? { x: event.clientX, y: event.clientY }
            : { x: bounds.left, y: bounds.bottom };
        if (open(point)) event.preventDefault();
    });
    target.addEventListener('keydown', event => {
        if ((event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))
            || event.target.closest(ignored)) return;
        const bounds = anchor.getBoundingClientRect();
        if (open({ x: bounds.left, y: bounds.bottom })) event.preventDefault();
    });
}

function createItemContextMenu() {
    const panel = document.createElement('div');
    panel.className = 'item-context-menu';
    panel.setAttribute('popover', 'manual');
    panel.setAttribute('role', 'menu');
    let anchor;

    function close(restoreFocus = false) {
        if (!panel.matches(':popover-open')) return;
        panel.hidePopover();
        if (restoreFocus) anchor?.focus({ preventScroll: true });
    }

    document.addEventListener('pointerdown', event => {
        if (!panel.contains(event.target)) close();
    }, true);
    document.addEventListener('scroll', event => {
        if (!panel.contains(event.target)) close(true);
    }, true);
    window.addEventListener('resize', () => close(true));

    panel.addEventListener('keydown', event => {
        const items = [...panel.querySelectorAll('button')];
        const index = items.indexOf(document.activeElement);
        const next = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1
        }[event.key];
        if (next !== undefined) {
            event.preventDefault();
            items[next].focus();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close(true);
        } else if (event.key === 'Tab') {
            close(true);
        }
    });

    return {
        open(source, point, label, actions) {
            close();
            anchor = source;
            (source.closest('dialog') ?? document.body).append(panel);
            panel.setAttribute('aria-label', label);
            panel.replaceChildren(...actions.map(({ label, icon, run, danger }) => {
                const item = document.createElement('button');
                item.type = 'button';
                item.className = danger ? 'quiet danger' : 'quiet';
                item.setAttribute('role', 'menuitem');
                item.append(createIcon(icon), document.createTextNode(label));
                item.addEventListener('click', () => {
                    close(true);
                    run();
                });
                return item;
            }));
            panel.showPopover({ source });
            positionContextPanel(panel, point);
            panel.firstElementChild.focus({ preventScroll: true });
            return true;
        },
        close
    };
}

class ProjectPicker extends HTMLElement {
    static observedAttributes = ['required', 'aria-describedby', 'aria-invalid', 'disabled'];

    constructor() {
        super();
        this.items = [];
        this.currentValue = '';
        this.activeIndex = 0;
        this.typeahead = '';
        this.lastTyped = 0;
        this.reposition = () => this.positionList();
    }

    connectedCallback() {
        if (this.trigger) return;
        const key = `picker-${++pickerSequence}`;
        this.trigger = document.createElement('button');
        this.trigger.type = 'button';
        this.trigger.className = 'picker-trigger';
        this.trigger.setAttribute('role', 'combobox');
        this.trigger.setAttribute('aria-haspopup', 'listbox');
        this.trigger.setAttribute('aria-expanded', 'false');
        this.trigger.setAttribute('aria-controls', `${key}-list`);
        this.caption = document.createElement('span');
        this.caption.className = 'picker-caption';
        this.trigger.append(this.caption, createIcon('chevron-down', 'picker-chevron'));
        this.list = document.createElement('div');
        this.list.id = `${key}-list`;
        this.list.className = 'picker-list';
        this.list.setAttribute('role', 'listbox');
        this.list.setAttribute('popover', 'auto');
        this.append(this.trigger, this.list);
        this.trigger.addEventListener('click', () => this.isOpen ? this.close() : this.open());
        this.trigger.addEventListener('keydown', event => this.onKey(event));
        this.list.addEventListener('mousedown', event => event.preventDefault());
        this.list.addEventListener('click', event => {
            const option = event.target.closest('[data-option-index]');
            if (option) this.choose(Number(option.dataset.optionIndex));
        });
        this.list.addEventListener('toggle', () => {
            this.trigger.setAttribute('aria-expanded', String(this.isOpen));
            if (!this.isOpen) {
                this.trigger.removeAttribute('aria-activedescendant');
                window.removeEventListener('resize', this.reposition);
                window.removeEventListener('scroll', this.reposition, true);
            }
        });
        this.render();
    }

    disconnectedCallback() {
        this.close();
        window.removeEventListener('resize', this.reposition);
        window.removeEventListener('scroll', this.reposition, true);
    }

    get value() { return this.currentValue; }
    set value(value) {
        this.currentValue = this.items.some(item => item.value === String(value)) ? String(value) : '';
        this.render();
    }
    get options() { return this.items; }
    get selectedOptions() { return this.items.filter(item => item.value === this.value); }
    get selectedIndex() { return this.items.findIndex(item => item.value === this.value); }
    get disabled() { return this.hasAttribute('disabled'); }
    set disabled(value) {
        this.toggleAttribute('disabled', Boolean(value));
        if (this.trigger) this.trigger.disabled = Boolean(value);
        if (value) this.close();
    }
    get isOpen() { return this.list?.matches(':popover-open') ?? false; }

    attributeChangedCallback(name, previous, value) {
        if (!this.trigger) return;
        if (name === 'disabled') {
            this.trigger.disabled = this.disabled;
            if (this.disabled) this.close();
            return;
        }
        const attribute = name === 'required' ? 'aria-required' : name;
        if (value === null) this.trigger.removeAttribute(attribute);
        else this.trigger.setAttribute(attribute, name === 'required' ? 'true' : value);
    }

    setOptions(items) {
        this.items = items.map(item => ({ value: String(item.value), textContent: item.textContent, disabled: Boolean(item.disabled) }));
        if (!this.items.some(item => item.value === this.value && !item.disabled)) {
            this.currentValue = this.items.find(item => !item.disabled)?.value ?? '';
        }
        this.render();
    }

    focus(options) { this.trigger?.focus(options); }

    render() {
        if (!this.trigger) return;
        const label = this.id ? document.querySelector(`label[for="${CSS.escape(this.id)}"]`)?.textContent : '';
        const caption = this.selectedOptions[0]?.textContent ?? 'No options';
        this.caption.textContent = caption;
        this.trigger.setAttribute('aria-label', `${label || 'Project'}: ${caption}`);
        this.list.setAttribute('aria-label', label || 'Project');
        this.trigger.title = caption;
        this.trigger.disabled = this.disabled;
        for (const name of ['required', 'aria-describedby', 'aria-invalid']) {
            this.attributeChangedCallback(name, null, this.getAttribute(name));
        }
        this.list.replaceChildren(...this.items.map((item, index) => {
            const option = document.createElement('div');
            option.id = `${this.list.id}-${index}`;
            option.className = 'picker-option';
            option.dataset.optionIndex = index;
            option.dataset.value = item.value;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', String(item.value === this.value));
            if (item.disabled) option.setAttribute('aria-disabled', 'true');
            option.textContent = item.textContent;
            if (item.value === this.value) option.append(createIcon('check', 'picker-check'));
            return option;
        }));
        if (this.isOpen) {
            this.positionList();
            this.setActive(Math.max(0, this.selectedIndex));
        }
    }

    open() {
        if (this.disabled || !this.items.length) return;
        this.list.showPopover();
        this.trigger.setAttribute('aria-expanded', 'true');
        this.positionList();
        this.setActive(Math.max(0, this.selectedIndex));
        window.addEventListener('resize', this.reposition);
        window.addEventListener('scroll', this.reposition, true);
    }

    close() {
        if (this.isOpen) this.list.hidePopover();
        this.trigger?.setAttribute('aria-expanded', 'false');
        this.trigger?.removeAttribute('aria-activedescendant');
    }

    positionList() {
        if (!this.isOpen) return;
        positionPickerPanel(this.trigger, this.list, { minWidth: 220, maxHeight: 280 });
    }

    setActive(index) {
        if (!this.items[index] || this.items[index].disabled) return;
        this.activeIndex = Math.max(0, Math.min(index, this.items.length - 1));
        [...this.list.children].forEach((option, position) => option.classList.toggle('active', position === this.activeIndex));
        const active = this.list.children[this.activeIndex];
        if (active) {
            this.trigger.setAttribute('aria-activedescendant', active.id);
            const option = active.getBoundingClientRect();
            const menu = this.list.getBoundingClientRect();
            if (option.top < menu.top) this.list.scrollTop -= menu.top - option.top;
            if (option.bottom > menu.bottom) this.list.scrollTop += option.bottom - menu.bottom;
        }
    }

    choose(index) {
        const item = this.items[index];
        if (!item || item.disabled || this.disabled) return;
        const changed = item.value !== this.value;
        this.close();
        this.value = item.value;
        this.focus();
        if (changed) this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    onKey(event) {
        if (event.isComposing) return;
        const key = event.key;
        if (key === 'Tab') { this.close(); return; }
        if (key === 'Escape' && this.isOpen) {
            event.preventDefault();
            event.stopPropagation();
            this.close();
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
            event.preventDefault();
            event.stopPropagation();
            const wasOpen = this.isOpen;
            if (!wasOpen) this.open();
            if (key === 'Home') this.setActive(this.items.findIndex(item => !item.disabled));
            else if (key === 'End') this.setActive(this.items.findLastIndex(item => !item.disabled));
            else if (wasOpen) {
                const step = key === 'ArrowDown' ? 1 : -1;
                let index = this.activeIndex + step;
                while (this.items[index]?.disabled) index += step;
                this.setActive(index);
            }
        } else if (key === 'Enter' || key === ' ') {
            event.preventDefault();
            if (this.isOpen) this.choose(this.activeIndex);
            else this.open();
        } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            event.stopPropagation();
            const now = Date.now();
            this.typeahead = (now - this.lastTyped > 700 ? '' : this.typeahead) + key.toLocaleLowerCase();
            this.lastTyped = now;
            if (!this.isOpen) this.open();
            const match = this.items.findIndex(item => !item.disabled && item.textContent.toLocaleLowerCase().startsWith(this.typeahead));
            if (match >= 0) this.setActive(match);
        }
    }
}

customElements.define('project-picker', ProjectPicker);

document.addEventListener('click', event => {
    const label = event.target.closest('label[for]');
    const picker = label && document.getElementById(label.htmlFor);
    if (picker instanceof ProjectPicker) picker.focus();
});
