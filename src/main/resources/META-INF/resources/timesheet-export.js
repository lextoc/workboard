function createTimesheetExport({ searchApi, getProjects, getRange, getProjectFilter }) {
    const trigger = document.querySelector('#open-time-export');
    const dialog = document.querySelector('#time-export');
    const page = document.querySelector('#export-content');
    const workbench = document.querySelector('#export-workbench');
    const options = workbench.querySelector('.export-options');
    const onPage = () => workbench.parentElement === page;
    const isActive = () => onPage() || dialog.open;
    const form = document.querySelector('#time-export-form');
    const from = document.querySelector('#time-export-from');
    const through = document.querySelector('#time-export-through');
    const status = document.querySelector('#time-export-status');
    const projectOptions = document.querySelector('#time-export-projects');
    const columnOptions = document.querySelector('#time-export-columns');
    const format = document.querySelector('#time-export-format');
    const preview = workbench.querySelector('.export-preview');
    const headers = document.querySelector('#time-export-headers');
    const rows = document.querySelector('#time-export-rows');
    const raw = workbench.querySelector('.export-raw');
    const text = document.querySelector('#time-export-text');
    const copyTable = document.querySelector('#time-export-copy-table');
    const copyCsv = document.querySelector('#time-export-copy-csv');
    const download = document.querySelector('#time-export-download');

    const columnNames = new Map([
        ['date', 'Date'], ['start', 'Start time'], ['end', 'End time'], ['minutes', 'Total minutes'],
        ['project', 'Project'], ['ticket', 'Ticket number'], ['title', 'Title'], ['description', 'Description']
    ]);
    const formats = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'];
    const previewLimit = 50;
    const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    const make = (tag, content = '') => {
        const node = document.createElement(tag);
        node.textContent = content;
        return node;
    };

    let preferenceKey;
    let order;
    let selectedColumns;
    let selectedProjects;
    let allProjects;
    let projects;
    let entries;
    let bounds;
    let csv;
    let table;
    let entryRequest;
    let outputVersion = 0;

    function report(message, error = false) {
        status.textContent = message;
        status.classList.toggle('error', error);
    }

    function setOutput(enabled) {
        copyCsv.disabled = copyTable.disabled = download.disabled = !enabled;
        preview.hidden = raw.hidden = !enabled;
        if (enabled) return;
        outputVersion++;
        csv = table = text.value = '';
        headers.replaceChildren();
        rows.replaceChildren();
        raw.open = false;
    }

    function cancel() {
        entryRequest?.abort();
        entryRequest = null;
    }

    function reset() {
        cancel();
        entries = bounds = null;
        projects = [];
        selectedProjects = new Set();
        projectOptions.replaceChildren();
        columnOptions.replaceChildren();
        setOutput(false);
    }

    function openAccount(accountId) {
        preferenceKey = accountId == null ? null : 'workboard.timesheets.export.v1.' + accountId;
        let saved;
        try {
            if (preferenceKey) saved = JSON.parse(localStorage.getItem(preferenceKey));
        } catch {}
        order = [...new Set([...(Array.isArray(saved?.order) ? saved.order : []), ...columnNames.keys()])]
            .filter(key => columnNames.has(key));
        selectedColumns = new Set((Array.isArray(saved?.columns) ? saved.columns : order.filter(key => key !== 'description'))
            .filter(key => columnNames.has(key)));
        if (!selectedColumns.size) selectedColumns.add('date');
        format.setOptions(formats.map(value => ({ value, textContent: value })));
        format.value = formats.includes(saved?.format) ? saved.format : formats[0];
    }

    function savePreferences() {
        try {
            if (preferenceKey) localStorage.setItem(preferenceKey, JSON.stringify({
                order, columns: [...selectedColumns], format: format.value
            }));
        } catch {}
    }

    function toggle(label, pressed, action) {
        const button = make('button', label);
        button.type = 'button';
        button.className = 'quiet export-toggle';
        button.setAttribute('aria-pressed', String(pressed));
        button.addEventListener('click', action);
        return button;
    }

    function refreshProjectButtons() {
        projectOptions.replaceChildren(...projects.map(project => {
            const button = toggle(project.name, selectedProjects.has(project.id), () => {
                if (selectedProjects.has(project.id)) selectedProjects.delete(project.id);
                else selectedProjects.add(project.id);
                button.setAttribute('aria-pressed', String(selectedProjects.has(project.id)));
                allProjects = selectedProjects.size === projects.length;
                refreshPreview();
            });
            return button;
        }));
    }

    function renderColumnOptions() {
        columnOptions.replaceChildren(...order.map((key, index) => {
            const row = make('div');
            row.className = 'export-column';
            const name = columnNames.get(key);
            const option = toggle(name, selectedColumns.has(key), () => {
                if (selectedColumns.has(key) && selectedColumns.size === 1) {
                    report('Keep at least one column selected.');
                    return;
                }
                if (selectedColumns.has(key)) selectedColumns.delete(key);
                else selectedColumns.add(key);
                option.setAttribute('aria-pressed', String(selectedColumns.has(key)));
                savePreferences();
                refreshPreview();
            });
            row.append(option);
            for (const [step, arrow, direction] of [[-1, 'up', 'earlier'], [1, 'down', 'later']]) {
                const move = make('button');
                move.append(createIcon(arrow));
                move.className = 'quiet export-order';
                move.type = 'button';
                move.dataset.move = key + direction;
                move.setAttribute('aria-label', 'Move ' + name + ' ' + direction);
                const target = index + step;
                move.disabled = target < 0 || target >= order.length;
                move.addEventListener('click', () => {
                    [order[index], order[target]] = [order[target], order[index]];
                    renderColumnOptions();
                    const next = columnOptions.querySelector('[data-move="' + move.dataset.move + '"]:not(:disabled)')
                        ?? columnOptions.children[target].querySelector('.export-toggle');
                    next.focus();
                    savePreferences();
                    refreshPreview();
                });
                row.append(move);
            }
            return row;
        }));
    }

    function dateText(date) {
        const [year, month, day] = pickerDateValue(date).split('-');
        if (format.value === formats[1]) return [year, month, day].join('-');
        return (format.value === formats[2] ? [month, day, year] : [day, month, year]).join('/');
    }

    function clock(date) {
        return [date.getHours(), date.getMinutes()].map(value => String(value).padStart(2, '0')).join(':');
    }

    function delimited(data, separator) {
        return data.map(row => row.map(value => {
            let field = String(value ?? '');
            if (typeof value === 'string' && (/^\s*[=+\-@]/.test(field) || /^[\t\r\n]/.test(field))) field = "'" + field;
            return /[",\r\n\t]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field;
        }).join(separator)).join('\r\n');
    }

    function refreshPreview() {
        setOutput(false);
        if (!entries) return;
        const matching = entries.filter(entry => selectedProjects.has(entry.projectId));
        if (!matching.length) {
            report(entries.length ? 'No entries match the selected projects.' : 'No entries in this date range.');
            return;
        }
        const columns = order.filter(key => selectedColumns.has(key));
        const names = new Map(projects.map(project => [project.id, project.name]));
        let total = 0;
        const values = matching.map(item => {
            const start = new Date(Math.max(bounds.start.getTime(), Date.parse(item.startTime)));
            const end = new Date(Math.min(bounds.end.getTime(), Date.parse(item.endTime)));
            const elapsed = (end - start) / 60000;
            total += elapsed;
            const fields = {
                date: dateText(start), start: clock(start),
                end: (pickerDateValue(start) === pickerDateValue(end) ? '' : dateText(end) + ' ') + clock(end),
                minutes: Number(elapsed.toFixed(6)), project: names.get(item.projectId) ?? '',
                ticket: item.externalTicketNumber ?? '', title: item.activityTitle, description: item.description ?? ''
            };
            return columns.map(key => fields[key]);
        });
        const labels = columns.map(key => columnNames.get(key));
        headers.replaceChildren(...labels.map(label => {
            const cell = make('th', label);
            cell.scope = 'col';
            return cell;
        }));
        rows.replaceChildren(...values.slice(0, previewLimit).map(row => {
            const tr = make('tr');
            tr.append(...row.map((value, index) => {
                const cell = make('td', value);
                cell.dataset.exportField = columns[index];
                return cell;
            }));
            return tr;
        }));
        csv = delimited([labels, ...values], ',');
        table = delimited(values, '\t');
        text.value = csv;
        setOutput(true);
        report(values.length + (values.length === 1 ? ' entry' : ' entries') + ' · '
            + Number(total.toFixed(6)) + ' minutes · ' + timeZone
            + (values.length > previewLimit ? ' · Preview shows the first ' + previewLimit : ''));
    }

    async function load() {
        cancel();
        setOutput(false);
        entries = bounds = null;
        const start = parsePickerDate(from.value);
        const last = parsePickerDate(through.value);
        if (!start || !last || last < start) {
            const field = start ? through : from;
            field.setAttribute('aria-invalid', 'true');
            field.focus();
            report('Enter valid dates in YYYY-MM-DD format with the last date on or after the first.', true);
            return;
        }
        const end = movePickerDay(last, 1);
        const request = new AbortController();
        entryRequest = request;
        report('Loading entries…');
        try {
            const params = { start: start.toISOString(), end: end.toISOString() };
            const [result, catalog] = await Promise.all([
                searchApi('time-entries', params, { signal: request.signal }).then(result => result.items),
                searchApi('projects', {}, { signal: request.signal }).then(result => result.items)
            ]);
            if (request.signal.aborted || !isActive()) return;
            if (!Array.isArray(result) || !Array.isArray(catalog)) throw new Error('Could not read entries or projects.');
            projects = [...catalog].sort((a, b) => a.name.localeCompare(b.name));
            selectedProjects = new Set(projects.filter(project => allProjects || selectedProjects.has(project.id)).map(project => project.id));
            refreshProjectButtons();
            entries = result;
            bounds = { start, end };
            refreshPreview();
        } catch (error) {
            if (!request.signal.aborted && isActive()) report(error.message || 'Could not load entries. Select Show entries to retry.', true);
        }
    }

    async function copy(value, label) {
        const version = outputVersion;
        try {
            await navigator.clipboard.writeText(value);
            if (isActive() && version === outputVersion) report(label + ' copied.');
        } catch {
            if (!isActive() || version !== outputVersion) return;
            raw.querySelector('summary span').textContent = 'Show ' + (label === 'CSV' ? 'CSV' : 'table') + ' text';
            raw.open = true;
            text.value = value;
            text.focus();
            text.select();
            report('Clipboard unavailable. The ' + label + ' text is selected for manual copying.');
        }
    }

    function prepare(range, showOptions) {
        reset();
        projects = getProjects();
        const project = getProjectFilter();
        allProjects = !project;
        from.removeAttribute('aria-invalid');
        through.removeAttribute('aria-invalid');
        selectedProjects = new Set(projects.filter(item => !project || item.id === project).map(item => item.id));
        from.value = pickerDateValue(range.start);
        through.value = pickerDateValue(movePickerDay(range.end, -1));
        options.open = showOptions;
        report('');
        refreshProjectButtons();
        renderColumnOptions();
    }

    function showPage(show) {
        if (show === onPage()) return;
        workbench.querySelectorAll('date-picker, project-picker').forEach(picker => picker.close());
        if (!show) {
            reset();
            dialog.append(workbench);
            return;
        }

        if (dialog.open) dialog.close();
        page.append(workbench);
        page.scrollTop = 0;
        prepare(getRange(), matchMedia('(min-width: 1001px)').matches);
        void load();
    }

    trigger.addEventListener('click', () => {
        const range = getRange();
        if (isActive() || !range) return;
        prepare(range, false);
        dialog.showModal();
        void load();
    });
    document.querySelector('#close-time-export').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!isActive()) reset(); });
    form.addEventListener('submit', event => { event.preventDefault(); void load(); });
    for (const field of [from, through]) {
        field.addEventListener('input', () => {
            field.removeAttribute('aria-invalid');
            cancel();
            entries = bounds = null;
            setOutput(false);
            report('Select Show entries to apply the dates.');
        });
    }
    document.querySelector('#time-export-today').addEventListener('click', () => {
        from.removeAttribute('aria-invalid');
        through.removeAttribute('aria-invalid');
        from.value = through.value = pickerDateValue(new Date());
        void load();
    });
    for (const [id, all] of [['time-export-all', true], ['time-export-none', false]]) {
        document.querySelector('#' + id).addEventListener('click', () => {
            allProjects = all;
            selectedProjects = new Set(all ? projects.map(project => project.id) : []);
            refreshProjectButtons();
            refreshPreview();
        });
    }
    format.addEventListener('change', () => { savePreferences(); refreshPreview(); });
    raw.addEventListener('toggle', () => {
        if (raw.open) return;
        raw.querySelector('summary span').textContent = 'Show CSV text';
        text.value = csv;
    });
    copyTable.addEventListener('click', () => void copy(table, 'Table'));
    copyCsv.addEventListener('click', () => void copy(csv, 'CSV'));
    download.addEventListener('click', () => {
        const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
        const link = make('a');
        link.href = url;
        link.download = 'workboard-timesheets-' + from.value + '_to_' + through.value + '.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    openAccount(null);
    return { openAccount, reset, showPage, reload: load };
}
