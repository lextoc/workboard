function initLandingDemo() {
    const demo = document.querySelector('#demo');
    const content = document.querySelector('#demo-content');
    const feedback = document.querySelector('#demo-feedback');
    const tip = document.querySelector('#demo-tip');
    const editor = document.querySelector('#demo-editor');
    const form = editor.querySelector('form');
    const title = document.querySelector('#demo-title');
    const minutes = document.querySelector('#demo-minutes');
    const views = demo.querySelectorAll('[data-preview]');
    const projects = ['Mobile app', 'Website', 'Marketing'];
    const stages = ['To do', 'In progress', 'Done'];
    const samples = [
        { title: 'Design onboarding flow', project: 0, stage: 0, minutes: 0 },
        { title: 'Write launch email', project: 2, stage: 0, minutes: 0 },
        { title: 'Build pricing page', project: 1, stage: 1, minutes: 150 },
        { title: 'Test push notifications', project: 0, stage: 1, minutes: 45 },
        { title: 'Update brand guidelines', project: 2, stage: 2, minutes: 90 },
        { title: 'Review homepage copy', project: 1, stage: 2, minutes: 60 }
    ];
    let tickets = structuredClone(samples);
    let view = 'board';
    let activeStage = 0;
    let editing;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function duration(total) {
        return [total >= 60 && Math.floor(total / 60) + 'h', total % 60 && total % 60 + 'm']
            .filter(Boolean).join(' ') || '0m';
    }

    function projectTag(ticket) {
        return element('span', 'demo-project project-' + ticket.project, projects[ticket.project]);
    }

    function editButton(ticket, className) {
        const button = element('button', className);
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-label', ticket.title);
        button.setAttribute('aria-description', projects[ticket.project] + ', ' + duration(ticket.minutes) + ' logged');
        button.addEventListener('click', () => openEditor(ticket));
        return button;
    }

    function card(ticket) {
        const item = element('div', 'demo-card');
        const open = editButton(ticket, 'demo-open');
        const tagLine = element('span', 'demo-tags');
        tagLine.append(projectTag(ticket), createIcon('more'));
        const time = element('span', 'demo-duration');
        time.append(createIcon('time'), ticket.minutes ? duration(ticket.minutes) : 'Log time');
        open.append(tagLine, element('strong', '', ticket.title), time);
        item.append(open);
        const moves = element('div', 'demo-moves');
        for (const step of [-1, 1]) {
            const next = ticket.stage + step;
            if (!stages[next]) continue;
            const move = element('button', 'demo-move');
            move.type = 'button';
            move.title = 'Move ' + ticket.title + ' to ' + stages[next];
            move.setAttribute('aria-label', move.title);
            move.append(createIcon(step < 0 ? 'left' : 'right'));
            move.addEventListener('click', () => {
                ticket.stage = next;
                render(ticket);
                feedback.textContent = ticket.title + ' moved to ' + stages[next] + '.';
            });
            moves.append(move);
        }
        item.append(moves);
        return item;
    }

    function boardPreview(focusTicket) {
        const board = element('div', 'demo-board');
        const switcher = element('div', 'demo-stages');
        switcher.setAttribute('role', 'group');
        switcher.setAttribute('aria-label', 'Ticket status');
        board.append(switcher);
        if (focusTicket) activeStage = focusTicket.stage;
        stages.forEach((stage, index) => {
            const lane = element('section', index === activeStage ? 'demo-lane demo-active' : 'demo-lane');
            lane.setAttribute('aria-label', stage);
            const items = tickets.filter(ticket => ticket.stage === index);
            const heading = element('h3', '', stage);
            const count = element('span', '', String(items.length));
            const button = element('button', '', stage);
            button.type = 'button';
            button.append(count.cloneNode(true));
            button.setAttribute('aria-pressed', String(index === activeStage));
            button.addEventListener('click', () => {
                activeStage = index;
                switcher.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', 'false');
                button.setAttribute('aria-pressed', 'true');
                board.querySelector('.demo-active').classList.remove('demo-active');
                lane.classList.add('demo-active');
            });
            switcher.append(button);
            heading.append(count);
            lane.append(heading);
            if (!items.length) lane.append(element('p', 'demo-empty', 'No tickets'));
            for (const ticket of items) {
                const node = card(ticket);
                if (ticket === focusTicket) node.querySelector('.demo-open').dataset.focus = '';
                lane.append(node);
            }
            board.append(lane);
        });
        return board;
    }

    function timePreview() {
        const panel = element('div', 'demo-report');
        const total = tickets.reduce((sum, ticket) => sum + ticket.minutes, 0);
        const stats = view === 'statistics';
        const heading = element('h3', '', stats ? 'Time by project' : 'Time entries');
        heading.append(element('span', '', duration(total) + ' logged'));
        panel.append(heading);
        if (stats) {
            projects.forEach((project, index) => {
                const logged = tickets.filter(ticket => ticket.project === index)
                    .reduce((sum, ticket) => sum + ticket.minutes, 0);
                const row = element('div', 'demo-bar project-' + index);
                const bar = element('meter', '');
                bar.max = total || 1;
                bar.value = logged;
                bar.setAttribute('aria-label', project);
                row.append(project, bar, duration(logged));
                panel.append(row);
            });
        } else {
            for (const ticket of tickets.filter(ticket => ticket.minutes)) {
                const row = editButton(ticket, 'demo-row');
                row.append(projectTag(ticket), element('strong', '', ticket.title), duration(ticket.minutes));
                panel.append(row);
            }
            if (!total) panel.append(element('p', 'demo-empty', 'Open a ticket on the board to log time.'));
        }
        return panel;
    }

    function render(focusTicket) {
        views.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.preview === view)));
        tip.textContent = {
            board: 'Move a ticket with the arrows or open one to log time.',
            timesheets: 'Select an entry to adjust the time on its ticket.',
            statistics: 'Log time on the board to see your totals change.'
        }[view];
        content.replaceChildren(view === 'board' ? boardPreview(focusTicket) : timePreview());
        if (focusTicket) {
            const target = content.querySelector('[data-focus]');
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    }

    function options(id, name, labels) {
        const group = document.getElementById(id);
        labels.forEach((text, index) => {
            const option = element('label', '');
            const radio = element('input', '');
            radio.type = 'radio';
            radio.name = name;
            radio.value = index;
            option.append(radio, text);
            group.append(option);
        });
    }

    function openEditor(ticket) {
        editing = ticket;
        document.querySelector('#demo-heading').textContent = ticket ? 'Edit ticket' : 'New ticket';
        title.value = ticket?.title ?? '';
        minutes.value = ticket?.minutes ?? 0;
        form.elements.project.value = ticket?.project ?? 0;
        form.elements.stage.value = ticket?.stage ?? 0;
        editor.showModal();
    }

    options('demo-projects', 'project', projects);
    options('demo-status', 'stage', stages);
    document.querySelector('#demo-add').addEventListener('click', () => openEditor());
    document.querySelector('#demo-cancel').addEventListener('click', () => editor.close());
    form.addEventListener('submit', event => {
        event.preventDefault();
        const ticket = editing ?? {};
        Object.assign(ticket, {
            title: title.value.trim(),
            project: Number(form.elements.project.value),
            stage: Number(form.elements.stage.value),
            minutes: minutes.valueAsNumber
        });
        if (!editing) tickets.unshift(ticket);
        editor.close();
        view = 'board';
        render(ticket);
        feedback.textContent = ticket.title + ' saved in ' + stages[ticket.stage] + '.';
    });
    views.forEach(button => button.addEventListener('click', () => {
        view = button.dataset.preview;
        render();
    }));
    document.querySelector('#demo-reset').addEventListener('click', () => {
        tickets = structuredClone(samples);
        activeStage = 0;
        view = 'board';
        render();
        feedback.textContent = 'Demo reset.';
    });
    render();
}

document.querySelectorAll('#landing a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const section = document.querySelector(link.hash);
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: 'start' });
    });
});
