function createProjectTickets({ api, getProjects, projectsAvailable, getTicketUrlPrefix, statusLabels, openHistory, onProjectChange, onDeleted, onBusy }) {
    const view = document.querySelector('#project-tickets-view');
    const project = view.querySelector('#ticket-list-project');
    const search = view.querySelector('#ticket-list-search');
    const statusChoices = view.querySelector('#ticket-list-status');
    const summary = view.querySelector('#ticket-list-summary');
    const table = view.querySelector('#ticket-list-table');
    const rows = view.querySelector('#ticket-list-rows');
    const selectPage = view.querySelector('#select-ticket-page');
    const selectionCount = view.querySelector('#ticket-list-selected');
    const clearSelection = view.querySelector('#clear-ticket-selection');
    const deleteSelection = view.querySelector('#delete-ticket-selection');
    const pagination = view.querySelector('#ticket-list-pages');
    const previous = view.querySelector('#ticket-page-previous');
    const next = view.querySelector('#ticket-page-next');
    const pageNumber = view.querySelector('#ticket-page-number');
    const progress = view.querySelector('#ticket-delete-progress');
    const progressLabel = view.querySelector('#ticket-delete-progress-label');
    const meter = view.querySelector('#ticket-delete-meter');
    const batchStatus = view.querySelector('#ticket-batch-status');
    const failures = view.querySelector('#ticket-delete-failures');
    const dialog = document.querySelector('#delete-selected-tickets-dialog');

    const selected = new Map();
    const pageSize = 25;
    const concurrency = 4;
    let items = [];
    let page = 1;
    let total = 0;
    let request = 0;
    let timer;
    let loading = false;
    let batch;

    function updateSelection() {
        const onPage = items.filter(ticket => selected.has(ticket.id)).length;
        selectPage.checked = onPage > 0 && onPage === items.length;
        selectPage.indeterminate = onPage > 0 && onPage < items.length;
        selectPage.disabled = loading || Boolean(batch) || !items.length;
        for (const control of rows.querySelectorAll('input, button')) {
            control.disabled = loading || Boolean(batch);
            if (control.type === 'checkbox') {
                control.checked = selected.has(control.value);
                control.closest('tr').classList.toggle('selected', control.checked);
            }
        }
        selectionCount.textContent = selected.size ? selected.size + ' selected' : '';
        clearSelection.hidden = !selected.size;
        clearSelection.disabled = Boolean(batch);
        deleteSelection.disabled = loading || Boolean(batch) || !selected.size;
    }

    function render() {
        const pages = Math.ceil(total / pageSize);
        table.hidden = !items.length;
        pagination.hidden = pages <= 1;
        previous.disabled = loading || Boolean(batch) || page <= 1;
        next.disabled = loading || Boolean(batch) || page >= pages;
        pageNumber.textContent = 'Page ' + page + ' of ' + pages;
        rows.replaceChildren(...items.map(ticket => {
            const row = document.createElement('tr');
            const selectionCell = row.insertCell();
            const check = document.createElement('input');
            check.type = 'checkbox';
            check.value = ticket.id;
            check.setAttribute('aria-label', 'Select ' + (ticket.externalTicketNumber ? ticket.externalTicketNumber + ' · ' : '') + ticket.title);
            check.addEventListener('change', () => {
                if (check.checked) selected.set(ticket.id, ticket);
                else selected.delete(ticket.id);
                updateSelection();
            });
            selectionCell.append(check);

            const details = row.insertCell();
            const title = document.createElement('button');
            title.type = 'button';
            title.className = 'quiet project-ticket-title';
            title.textContent = ticket.title;
            title.addEventListener('click', () => openHistory(ticket, title));
            details.append(title);
            if (ticket.externalTicketNumber) {
                const reference = document.createElement('span');
                reference.className = 'project-ticket-reference';
                reference.append(createExternalTicketLink(getTicketUrlPrefix(ticket.projectId), ticket.externalTicketNumber)
                    ?? ticket.externalTicketNumber);
                details.append(reference);
            }

            const state = document.createElement('span');
            state.className = 'ticket-history-status';
            state.dataset.status = ticket.status;
            state.textContent = statusLabels[ticket.status];
            const stateCell = row.insertCell();
            stateCell.append(state);
            if (ticket.blocked) {
                const blocked = document.createElement('span');
                blocked.className = 'project-ticket-blocked';
                blocked.textContent = 'Blocked';
                stateCell.append(blocked);
            }
            return row;
        }));
        updateSelection();
    }

    async function load(nextPage = page) {
        clearTimeout(timer);
        const id = ++request;
        const projectId = project.value;
        const query = search.value.trim();
        const status = statusChoices.querySelector(':checked')?.value;
        const wasPaging = !pagination.hidden && pagination.contains(document.activeElement);
        summary.classList.remove('error');
        if (!projectId) {
            items = [];
            total = 0;
            page = 1;
            loading = false;
            table.removeAttribute('aria-busy');
            summary.textContent = getProjects().length ? 'Choose a project to see its tickets.'
                : projectsAvailable() ? 'Create a project to see its tickets.' : 'Projects could not be loaded. Refresh tickets to retry.';
            render();
            return;
        }

        loading = true;
        summary.textContent = 'Loading tickets…';
        table.setAttribute('aria-busy', 'true');
        previous.disabled = next.disabled = true;
        updateSelection();
        try {
            const params = new URLSearchParams({ projectId, includeOlderDone: 'true', page: nextPage, pageSize });
            if (query) params.set('q', query);
            if (status) params.set('status', status);
            const { data, headers } = await api('?' + params, { includeHeaders: true });
            if (id !== request) return;
            items = data;
            page = Number(headers.get('X-Page'));
            total = Number(headers.get('X-Total-Count'));
            if (!total) summary.textContent = query || status ? 'No tickets match your filters.' : 'No tickets in this project.';
            else if (!items.length) summary.textContent = 'The ticket list changed. Refresh tickets to see the latest results.';
            else {
                const first = (page - 1) * pageSize + 1;
                const last = first + items.length - 1;
                summary.textContent = `${first === last ? first : first + '–' + last} of ${total} ${total === 1 ? 'ticket' : 'tickets'}`;
            }
        } catch (error) {
            if (id !== request) return;
            items = [];
            total = 0;
            summary.textContent = error.message;
            summary.classList.add('error');
        } finally {
            if (id === request) {
                loading = false;
                table.removeAttribute('aria-busy');
                render();
                table.scrollTop = 0;
                if (wasPaging && document.activeElement === document.body) {
                    const target = !pagination.hidden ? pageNumber : search;
                    target.focus({ preventScroll: true });
                }
            }
        }
    }

    function clearBatchFeedback() {
        batchStatus.textContent = '';
        failures.replaceChildren();
        failures.hidden = true;
        progress.hidden = true;
    }

    function changeFilters({ debounce = false } = {}) {
        request++;
        clearTimeout(timer);
        selected.clear();
        items = [];
        total = 0;
        page = 1;
        render();
        clearBatchFeedback();
        if (debounce) {
            summary.textContent = 'Searching tickets…';
            timer = setTimeout(() => void load(), 200);
        } else void load();
    }

    function open(projectId = '') {
        const prior = project.value;
        const projects = getProjects();
        const preferred = projectId || prior || (projects.length === 1 ? projects[0].id : '');
        project.setOptions([{ value: '', textContent: 'Choose a project' }, ...projects.map(item => ({
            value: item.id, textContent: item.name
        }))]);
        project.value = projects.some(item => item.id === preferred) ? preferred : '';
        if (project.value !== prior) {
            search.value = '';
            statusChoices.querySelector('input[value=""]').checked = true;
            changeFilters();
        } else void load();
    }

    project.addEventListener('change', () => {
        onProjectChange(project.value);
        changeFilters();
    });
    search.addEventListener('input', () => changeFilters({ debounce: true }));
    statusChoices.addEventListener('change', () => changeFilters());
    previous.addEventListener('click', () => void load(page - 1));
    next.addEventListener('click', () => void load(page + 1));
    selectPage.addEventListener('change', () => {
        for (const ticket of items) {
            if (selectPage.checked) selected.set(ticket.id, ticket);
            else selected.delete(ticket.id);
        }
        updateSelection();
    });
    clearSelection.addEventListener('click', () => {
        selected.clear();
        updateSelection();
        (items.length ? selectPage : search).focus();
    });

    deleteSelection.addEventListener('click', () => {
        if (!selected.size || batch || loading) return;
        const action = 'Delete ' + selected.size + (selected.size === 1 ? ' ticket' : ' tickets');
        dialog.querySelector('#delete-selected-tickets-title').textContent = action + '?';
        dialog.querySelector('#confirm-delete-selected-tickets').textContent = action;
        const projectName = getProjects().find(item => item.id === project.value)?.name;
        dialog.querySelector('#delete-selected-tickets-description').textContent =
            'Selected tickets in ' + projectName + ' will be permanently deleted. Tickets with logged time will be kept.';
        dialog.returnValue = '';
        dialog.showModal();
    });

    dialog.addEventListener('close', () => {
        if (dialog.returnValue === 'delete' && selected.size && !loading && !batch) void deleteSelected();
    });

    async function deleteSelected() {
        const targets = [...selected.values()];
        const operation = { completed: 0, deleted: [], failures: [] };
        batch = operation;
        let cursor = 0;
        clearBatchFeedback();
        project.disabled = search.disabled = previous.disabled = next.disabled = true;
        statusChoices.querySelectorAll('input').forEach(input => { input.disabled = true; });
        updateSelection();
        onBusy();
        progress.hidden = false;
        meter.max = targets.length;
        meter.value = 0;
        progressLabel.textContent = 'Processed 0 of ' + targets.length;
        batchStatus.textContent = 'Deleting ' + targets.length + (targets.length === 1 ? ' ticket…' : ' tickets…');
        batchStatus.tabIndex = -1;
        batchStatus.focus({ preventScroll: true });

        async function worker() {
            while (batch === operation && cursor < targets.length) {
                const ticket = targets[cursor++];
                try {
                    await api('/' + encodeURIComponent(ticket.id), { method: 'DELETE' });
                    if (batch !== operation) return;
                    operation.deleted.push(ticket.id);
                    selected.delete(ticket.id);
                } catch (error) {
                    if (batch !== operation) return;
                    operation.failures.push({ ticket, error });
                }
                meter.value = ++operation.completed;
                progressLabel.textContent = 'Processed ' + operation.completed + ' of ' + targets.length;
            }
        }

        await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
        if (batch !== operation) return;
        batchStatus.textContent = operation.deleted.length + ' deleted'
            + (operation.failures.length ? ' · ' + operation.failures.length + ' could not be deleted' : '');
        failures.replaceChildren(...operation.failures.map(({ ticket, error }) => {
            const item = document.createElement('li');
            const name = document.createElement('strong');
            name.textContent = [ticket.externalTicketNumber, ticket.title].filter(Boolean).join(' · ');
            item.append(name, ' — ' + error.message);
            return item;
        }));
        failures.hidden = !operation.failures.length;
        if (operation.deleted.length) onDeleted(operation.deleted);
        await load();
        if (batch !== operation) return;
        batch = null;
        progress.hidden = true;
        project.disabled = search.disabled = false;
        statusChoices.querySelectorAll('input').forEach(input => { input.disabled = false; });
        render();
        onBusy();
    }

    function reset() {
        request++;
        clearTimeout(timer);
        batch = null;
        loading = false;
        selected.clear();
        items = [];
        total = 0;
        page = 1;
        project.setOptions([]);
        search.value = '';
        project.disabled = search.disabled = false;
        statusChoices.querySelectorAll('input').forEach(input => { input.disabled = false; });
        statusChoices.querySelector('input[value=""]').checked = true;
        clearBatchFeedback();
        table.removeAttribute('aria-busy');
        summary.textContent = '';
        render();
    }

    return { open, load, reset, get busy() { return Boolean(batch); } };
}
