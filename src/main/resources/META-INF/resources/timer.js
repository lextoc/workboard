function createLiveTimer({ request, account, projects, defaultProject, populateProjectSelect, showSnackbar, saved, searchApi, statusLabels }) {
    const get = name => document.getElementById('timer-' + name);
    const dialog = get('dialog');
    const form = get('form');
    const project = get('project');
    const title = get('title');
    const trigger = get('trigger');
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('workboard.timers') : null;
    let active = null;
    let linked = null;
    let revision = 0;
    let busy = false;
    let ready = false;
    let timerInterval;
    let baseline;
    let elapsed;
    let pendingSync = false;
    let updateWarning;
    const search = get('search');
    const results = get('results');
    const lookup = get('lookup');
    let debounce;
    let lookupVersion = 0;
    let suggestedTitle = '';

    function clearResults() {
        lookupVersion++;
        clearTimeout(debounce);
        results.replaceChildren();
        results.removeAttribute('aria-busy');
        lookup.textContent = '';
    }

    function selectTicket(ticket) {
        clearResults();
        error();
        linked = ticket;
        search.value = '';
        search.disabled = !project.value || project.disabled;
        if (!project.value) lookup.textContent = 'Choose a project to search tickets.';
        get('find').hidden = Boolean(ticket);
        get('selection').hidden = !ticket;
        get('link').textContent = ticket ? [ticket.externalTicketNumber, ticket.title].filter(Boolean).join(' · ') : '';
        const nextTitle = ticket?.title.slice(0, 200) || '';
        if (!title.value.trim() || title.value === suggestedTitle) title.value = nextTitle;
        suggestedTitle = nextTitle;
    }

    async function findTickets() {
        clearResults();
        if (search.disabled || linked || !dialog.open) return;
        const version = lookupVersion;
        results.setAttribute('aria-busy', 'true');
        lookup.textContent = 'Finding tickets…';
        try {
            const { items, total } = await searchApi('tickets', {
                projectId: project.value, q: search.value.trim(), includeOlderDone: true, pageSize: 50, newestFirst: true
            });
            if (version !== lookupVersion) return;
            lookup.textContent = !items.length ? 'No matching tickets.' : total > items.length
                ? 'Showing 50 tickets. Type to narrow the results.' : items.length + (items.length === 1 ? ' ticket found.' : ' tickets found.');
            for (const ticket of items) {
                const row = document.createElement('li');
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'quiet entry-ticket-result';
                const name = document.createElement('strong');
                name.textContent = ticket.title;
                const detail = document.createElement('span');
                detail.textContent = [ticket.externalTicketNumber, statusLabels[ticket.status]].filter(Boolean).join(' · ');
                button.append(name, detail);
                button.onclick = () => { selectTicket(ticket); title.focus(); };
                row.append(button);
                results.append(row);
            }
        } catch (failure) {
            if (version === lookupVersion) lookup.textContent = failure.message;
        } finally {
            if (version === lookupVersion) results.removeAttribute('aria-busy');
        }
    }

    project.addEventListener('change', () => selectTicket(null));
    get('unlink').onclick = () => {
        project.disabled = false;
        selectTicket(null);
        search.focus();
    };
    search.onfocus = findTickets;
    search.oninput = () => {
        clearResults();
        debounce = setTimeout(findTickets, 200);
    };
    search.onkeydown = event => {
        if (event.isComposing || !['Enter', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const first = results.querySelector('button');
        if (!first) void findTickets();
        else if (event.key === 'Enter' && results.children.length === 1) first.click();
        else first.focus();
    };
    results.onkeydown = event => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const row = event.target.closest('li');
        if (event.key === 'ArrowDown') row.nextElementSibling?.querySelector('button').focus();
        else (row.previousElementSibling?.querySelector('button') || search).focus();
    };
    dialog.addEventListener('focusin', event => {
        if (!get('picker').contains(event.target)) clearResults();
    });
    dialog.addEventListener('close', clearResults);

    function tick() {
        const seconds = Math.max(0, Math.floor((elapsed + performance.now() - baseline) / 1000));
        const value = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map(part => String(part).padStart(2, '0')).join(':');
        get('caption').textContent = value;
        get('duration').textContent = value;
    }

    function updateCard(button) {
        const running = active && active.ticketId === button.dataset.timerTicket;
        button.hidden = Boolean(active && !running);
        button.classList.toggle('running', Boolean(running));
        button.title = running ? 'View running timer' : 'Start timer';
        button.setAttribute('aria-label', button.title + ' for ' + button.dataset.activity);
    }

    function cardButton(ticket) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet icon-button ticket-timer';
        button.dataset.timerTicket = ticket.id;
        button.dataset.activity = ticket.title;
        const mark = document.createElement('span');
        mark.className = 'timer-mark';
        button.append(mark);
        updateCard(button);
        button.addEventListener('click', event => {
            event.stopPropagation();
            open(ticket);
        });
        return button;
    }

    function setTimer(timer) {
        clearInterval(timerInterval);
        active = timer;
        updateWarning?.();
        trigger.classList.toggle('running', Boolean(timer));
        trigger.title = timer ? 'View timer · ' + timer.activityTitle : 'Start timer';
        trigger.setAttribute('aria-label', trigger.title);
        if (timer) {
            baseline = performance.now();
            elapsed = Date.parse(timer.serverTime) - Date.parse(timer.startedAt);
            tick();
            timerInterval = setInterval(tick, 1000);
        } else {
            get('caption').textContent = 'Start timer';
        }
        document.querySelectorAll('.ticket-timer').forEach(updateCard);
    }

    function error(message = '') {
        get('error').textContent = message;
        get('error').hidden = !message;
    }

    function confirmDiscard(confirming) {
        get('warning').hidden = get('keep').hidden = get('confirm').hidden = !confirming;
        get('stop').hidden = get('discard').hidden = confirming;
    }

    function details() {
        const name = projects().find(item => item.id === active.projectId)?.name;
        const started = new Date(active.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        get('activity').textContent = active.activityTitle;
        get('context').textContent = [name, 'Started ' + started].filter(Boolean).join(' · ');
        get('description').textContent = active.description || '';
        get('description').hidden = !active.description;
    }

    function display() {
        error();
        confirmDiscard(false);
        get('retry').hidden = true;
        get('heading').textContent = active ? 'Running timer' : 'Start timer';
        get('running').hidden = !active;
        form.hidden = Boolean(active);
        if (active) {
            details();
            return;
        }
        const items = projects();
        const preferred = defaultProject();
        const selected = linked?.projectId || items.find(item => item.id === preferred)?.id
            || (items.length === 1 ? items[0].id : '');
        populateProjectSelect(project, selected, 'Choose a project');
        const unavailable = project.disabled || !items.length;
        const catalogUnavailable = project.disabled;
        project.disabled = unavailable || Boolean(linked);
        form.querySelector('[type=submit]').disabled = unavailable;
        title.value = '';
        selectTicket(linked);
        if (catalogUnavailable) error('Refresh the workspace to load your projects.');
        else if (!items.length) error('Create a project in Projects before starting a timer.');
        get('notes').value = '';
    }

    async function sync() {
        if (!account()) return;
        if (busy) { pendingSync = true; return; }
        const version = ++revision;
        try {
            const timer = await request('/current');
            if (version !== revision) return;
            const changed = active?.id !== timer?.id;
            const ended = active && changed;
            ready = true;
            setTimer(timer);
            if (dialog.open) {
                if (ended) {
                    dialog.close();
                    showSnackbar('The running timer changed. Open the timer to see its current state.');
                } else if (changed || !get('retry').hidden) display();
                else if (active) details();
            }
            if (ended) saved();
        } catch (failure) {
            if (version !== revision) return;
            ready = false;
            if (dialog.open) {
                error(failure.message);
                get('retry').hidden = false;
            }
        }
    }

    function open(ticket = null) {
        if (busy || dialog.open) return;
        linked = ticket;
        if (ready) display();
        else {
            get('heading').textContent = 'Timer';
            form.hidden = get('running').hidden = true;
            get('retry').hidden = false;
            error('Checking for a running timer…');
            void sync();
        }
        dialog.showModal();
        if (ready && !active) title.focus();
    }

    async function write(action, payload) {
        if (busy) return;
        const version = ++revision;
        busy = true;
        error();
        const start = action === 'start';
        const stop = action === 'stop';
        const path = start ? '' : '/' + active.id + (stop ? '/stop' : '');
        const options = start ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload) } : { method: stop ? 'POST' : 'DELETE' };
        dialog.inert = true;
        try {
            const result = await request(path, options);
            if (version !== revision) return;
            ready = true;
            setTimer(start ? result : null);
            dialog.close();
            channel?.postMessage({ owner: account(), action });
            showSnackbar(start ? 'Timer started.' : stop ? 'Time entry saved.' : 'Timer discarded.');
            if (stop) saved();
        } catch (failure) {
            if (version !== revision) return;
            error(failure.message);
            if (!failure.status || failure.status === 404 || failure.status === 409) pendingSync = true;
        } finally {
            if (version === revision) {
                dialog.inert = false;
                busy = false;
                if (pendingSync) {
                    pendingSync = false;
                    void sync();
                }
            }
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        if (!project.value) return error('Choose a project.');
        if (!linked && search.value.trim()) {
            error('Select a matching ticket or clear the search to start without one.');
            search.focus();
            return;
        }
        if (!title.value.trim()) return error('Enter an activity.');
        void write('start', { projectId: project.value, ticketId: linked?.id || null,
            activityTitle: title.value.trim(), description: get('notes').value.trim() || null });
    });
    trigger.addEventListener('click', () => open());
    get('close').onclick = () => dialog.close();
    get('retry').onclick = sync;
    get('stop').onclick = () => write('stop');
    get('discard').onclick = () => { confirmDiscard(true); get('keep').focus(); };
    get('keep').onclick = () => { confirmDiscard(false); get('discard').focus(); };
    get('confirm').onclick = () => write('discard');
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    window.addEventListener('focus', () => { if (!document.hidden) void sync(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
    if (channel) channel.onmessage = event => {
        if (event.data?.owner === account()) void sync();
    };

    return {
        sync, cardButton,
        warnOnDeletion(confirmation, tickets) {
            const warning = confirmation.querySelector('.timer-warning');
            updateWarning = () => {
                const ticket = tickets.get(active?.ticketId);
                const subject = tickets.size > 1 && ticket ? '“' + ticket.title + '”' : 'this ticket';
                warning.hidden = !ticket;
                warning.textContent = ticket
                    ? 'Deleting ' + subject + ' will leave its timer running. When you stop the timer, the time entry will have no linked ticket.'
                    : '';
            };
            updateWarning();
            confirmation.addEventListener('close', () => {
                updateWarning = null;
                warning.hidden = true;
                warning.textContent = '';
            }, { once: true });
            void sync();
        },
        ticketDeleted(id) {
            if (active?.ticketId === id) void sync();
        },
        reset() {
            revision++;
            linked = null;
            busy = ready = pendingSync = dialog.inert = false;
            dialog.close();
            form.reset();
            project.setOptions([]);
            for (const field of ['activity', 'description', 'context', 'link', 'duration']) get(field).textContent = '';
            setTimer(null);
        }
    };
}
