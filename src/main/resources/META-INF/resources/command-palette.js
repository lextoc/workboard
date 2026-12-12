function createCommandPalette({ api, getTicketUrlPrefix, getProjects, getUnassignedTickets, getCommands,
    openProject, openHistory, logTime, editEntry, closeNavigation }) {
    const trigger = document.querySelector('#open-command-palette');
    const dialog = document.querySelector('#command-palette');
    const form = document.querySelector('#command-palette-form');
    const query = document.querySelector('#command-palette-query');
    const feedback = document.querySelector('#command-palette-feedback');
    const body = dialog.querySelector('.palette-body');
    const groups = new Map([...body.querySelectorAll('[data-palette-group]')].map(section =>
        [section.dataset.paletteGroup, section]));
    const statuses = { TODO: 'To do', DOING: 'In progress', DONE: 'Done' };
    const entryDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
    const entryRange = new URLSearchParams({ start: '0001-01-01T00:00:00Z', end: '9999-12-31T23:59:59Z' });
    const appleKeyboard = /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform);
    trigger.querySelector('kbd').textContent = appleKeyboard ? '⌘ K' : 'Ctrl K';
    trigger.setAttribute('aria-keyshortcuts', appleKeyboard ? 'Meta+K' : 'Control+K');

    let generation = 0;
    let ticketRequest;
    let entryRequest;
    let entryIndex;
    let timer;
    let openingTicket = false;

    function announce(text, error = false, visuallyHidden = false) {
        feedback.textContent = text;
        feedback.classList.toggle('error', error);
        feedback.classList.toggle('sr-only', visuallyHidden);
    }

    function cancelSearch() {
        generation++;
        ticketRequest?.abort();
        clearTimeout(timer);
    }

    function clearEntryIndex() {
        entryRequest?.abort();
        entryRequest = entryIndex = undefined;
    }

    function afterClose(action) {
        dialog.close();
        action();
    }

    function makeResult({ title, meta, icon, activate }) {
        const row = document.createElement('li');
        row.className = 'palette-row';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet palette-result';
        button.dataset.paletteResult = '';
        const detail = document.createElement('span');
        detail.className = 'palette-result-detail';
        const name = document.createElement('strong');
        name.textContent = title;
        detail.append(name);
        if (meta) {
            const description = document.createElement('span');
            description.className = 'palette-result-meta';
            description.textContent = meta;
            detail.append(description);
        }
        button.append(createIcon(icon), detail);
        button.addEventListener('click', activate);
        row.append(button);
        return row;
    }

    function ticketResult(ticket) {
        const status = document.createElement('span');
        status.className = 'palette-ticket-status';
        status.dataset.status = ticket.status;
        status.textContent = statuses[ticket.status] ?? ticket.status;
        const row = document.createElement('li');
        row.className = 'palette-row palette-ticket-row';
        const detail = document.createElement('div');
        detail.className = 'palette-result-detail';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet palette-ticket-open';
        button.dataset.paletteResult = '';
        button.textContent = ticket.title;
        button.setAttribute('aria-label', [ticket.title, ticket.externalTicketNumber, status.textContent, 'Time history']
            .filter(Boolean).join(', '));
        button.addEventListener('click', () => void openTicket(false));

        const meta = document.createElement('span');
        meta.className = 'palette-result-meta palette-ticket-meta';
        if (ticket.externalTicketNumber) {
            const externalLink = createExternalTicketLink(getTicketUrlPrefix(ticket.projectId), ticket.externalTicketNumber);
            meta.append(externalLink ?? ticket.externalTicketNumber, ' · ');
        }
        meta.append(ticket.projectName || 'Unassigned');
        detail.append(button, meta);
        row.append(createIcon('history'), detail, status);

        const log = document.createElement('button');
        log.type = 'button';
        log.className = 'quiet icon-button palette-log';
        setLogTimeIcon(log, 'Log time for ' + (ticket.externalTicketNumber || ticket.title));
        log.addEventListener('click', () => void openTicket(true));
        if (ticket.projectId) row.append(log);

        async function openTicket(forTimeEntry) {
            if (openingTicket) return;
            openingTicket = true;
            const started = generation;
            announce('Opening ticket…');
            try {
                const current = await api('/' + encodeURIComponent(ticket.id));
                if (!dialog.open || started !== generation) return;
                announce('');
                if (forTimeEntry) {
                    if (!getProjects().some(item => item.id === current.projectId)) {
                        announce('Assign this ticket to a project before logging time.', true);
                        return;
                    }
                    log.focus();
                    logTime(current);
                } else {
                    afterClose(() => openHistory(current, trigger, () => {
                        dialog.showModal();
                        button.focus();
                    }));
                }
            } catch (error) {
                if (dialog.open && started === generation) announce(error.message, true);
            } finally {
                openingTicket = false;
            }
        }

        return row;
    }

    function renderGroup(name, rows) {
        const group = groups.get(name);
        group.querySelector('ul').replaceChildren(...rows);
        group.hidden = !rows.length;
    }

    function matching(text, ...fields) {
        const searchable = fields.join(' ').toLowerCase();
        return text.split(/\s+/).every(word => searchable.includes(word));
    }

    function loadEntries(names) {
        if (!entryIndex) {
            entryRequest = new AbortController();
            entryIndex = api('?' + entryRange, { signal: entryRequest.signal }, 'time-entries')
                .then(entries => entries.reverse().map(entry => {
                    const start = new Date(entry.startTime);
                    const project = names.get(entry.projectId);
                    const date = entryDate.format(start);
                    return {
                        entry,
                        meta: [date, project].filter(Boolean).join(' · '),
                        search: [entry.activityTitle, entry.description, project, date, pickerDateValue(start)]
                            .join(' ').toLowerCase()
                    };
                }));
        }
        return entryIndex;
    }

    function renderSearch(text) {
        const commands = getCommands();
        const matches = command => matching(text, command.title, command.keywords);
        for (const group of ['pages', 'actions']) {
            renderGroup(group, commands.filter(command => command.group === group && matches(command)).map(command =>
                makeResult({ ...command, activate: () => afterClose(command.activate) })));
        }
        renderGroup('projects', text ? getProjects().filter(project => matching(text, project.name)).slice(0, 8)
            .map(project => makeResult({ title: project.name, icon: 'folder', activate: () =>
                afterClose(() => openProject(project.id)) })) : []);
        renderGroup('tickets', []);
        renderGroup('entries', []);
    }

    async function searchRecords(search, text) {
        if (!dialog.open) return;
        const started = generation;
        const projects = getProjects();
        const names = new Map(projects.map(project => [project.id, project.name]));
        const current = () => dialog.open && started === generation;
        const unassigned = getUnassignedTickets().filter(ticket => matching(text, ticket.title, ticket.externalTicketNumber));
        ticketRequest = new AbortController();
        const { signal } = ticketRequest;
        announce('Searching tickets and time entries…');

        const findTickets = async () => {
            const responses = await Promise.allSettled(projects.map(async project => {
                const params = new URLSearchParams({ projectId: project.id, q: search });
                const tickets = await api('/lookup?' + params, { signal });
                return tickets.map(ticket => ({ ...ticket, projectId: project.id, projectName: project.name }));
            }));
            if (!current()) return false;
            const tickets = [...unassigned, ...responses.flatMap(result => result.status === 'fulfilled' ? result.value : [])];
            const number = search.toUpperCase();
            tickets.sort((first, second) =>
                Number(second.externalTicketNumber === number) - Number(first.externalTicketNumber === number));
            renderGroup('tickets', tickets.slice(0, 12).map(ticketResult));
            return responses.some(result => result.status === 'rejected');
        };

        const findEntries = async () => {
            const entries = await loadEntries(names);
            if (!current()) return;
            const terms = text.split(/\s+/);
            const matched = entries.filter(item => terms.every(term => item.search.includes(term)));
            renderGroup('entries', matched.slice(0, 12).map(({ entry, meta }) => makeResult({
                title: entry.activityTitle,
                meta,
                icon: 'time',
                activate: () => afterClose(() => editEntry(entry))
            })));
        };

        const [tickets, entries] = await Promise.allSettled([findTickets(), findEntries()]);
        if (!current()) return;
        const failed = [];
        if (tickets.status === 'rejected' || tickets.value) failed.push('tickets in some projects');
        if (entries.status === 'rejected') {
            failed.push('time entries');
            clearEntryIndex();
        }
        if (failed.length) announce('Could not search ' + failed.join(' or ') + '.', true);
        else {
            const count = dialog.querySelectorAll('[data-palette-result]').length;
            if (count) announce(count + (count === 1 ? ' result shown.' : ' results shown.'), false, true);
            else announce('No results. Try a different search.');
        }
    }

    function updateResults() {
        cancelSearch();
        const search = query.value.trim();
        const text = search.toLowerCase();
        renderSearch(text);
        body.scrollTop = 0;
        announce('');
        if (text) timer = setTimeout(() => void searchRecords(search, text), 200);
    }

    function show() {
        if (trigger.disabled || trigger.hidden || dialog.open
            || document.querySelector('dialog[open]:not(#workspace-drawer)')) return;
        closeNavigation();
        form.reset();
        dialog.showModal();
        query.focus();
        updateResults();
    }

    trigger.addEventListener('click', show);
    document.querySelector('#close-command-palette').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right
            || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        cancelSearch();
        clearEntryIndex();
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        dialog.querySelector('[data-palette-result]')?.click();
    });
    query.addEventListener('input', updateResults);
    dialog.addEventListener('keydown', event => {
        if (event.isComposing || event.defaultPrevented) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            dialog.close();
            return;
        }
        if (!['ArrowDown', 'ArrowUp'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey
            || event.shiftKey) return;
        const buttons = [...dialog.querySelectorAll('[data-palette-result]')];
        if (!buttons.length) return;
        const index = buttons.indexOf(document.activeElement);
        if (event.target !== query && index < 0) return;
        event.preventDefault();
        if (event.key === 'ArrowDown') (buttons[index + 1] ?? buttons[0]).focus();
        else (event.target === query ? buttons.at(-1) : buttons[index - 1] ?? query).focus();
    });
    document.addEventListener('keydown', event => {
        const modifier = appleKeyboard ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
        if (!modifier || event.key.toLowerCase() !== 'k' || event.altKey || event.shiftKey
            || event.isComposing || event.defaultPrevented || trigger.disabled || trigger.hidden
            || document.querySelector('dialog[open]:not(#command-palette, #workspace-drawer)')) return;
        event.preventDefault();
        if (event.repeat) return;
        document.querySelectorAll('project-picker').forEach(picker => picker.close());
        if (dialog.open) {
            query.focus();
            query.select();
        } else show();
    });

    return {
        reset() {
            cancelSearch();
            clearEntryIndex();
            form.reset();
            for (const name of groups.keys()) renderGroup(name, []);
            announce('');
        }
    };
}
