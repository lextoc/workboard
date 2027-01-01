const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, expect } = require('playwright/test');

const assets = path.resolve(__dirname, '../../main/resources/META-INF/resources');
const projectId = '00000000-0000-0000-0000-000000000001';
const otherProjectId = '00000000-0000-0000-0000-000000000002';
const assignedId = '00000000-0000-0000-0000-000000000011';
const unassignedId = '00000000-0000-0000-0000-000000000012';
const legalPages = {
    'privacy.html': 'Privacy notice',
    'terms.html': 'Terms of use',
    'cookies.html': 'Cookie policy'
};
let server;
let browser;
let origin;

before(async () => {
    server = http.createServer(async (request, response) => {
        const files = { '/': 'index.html', '/app.js': 'app.js', '/timer.js': 'timer.js', '/styles.css': 'styles.css',
            '/icons.js': 'icons.js', '/icons.svg': 'icons.svg', '/picker.js': 'picker.js', '/date-picker.js': 'date-picker.js', '/timesheets.js': 'timesheets.js', '/timesheet-export.js': 'timesheet-export.js', '/calendar.js': 'calendar.js',
            '/calendar.css': 'calendar.css', '/statistics.css': 'statistics.css', '/statistics.js': 'statistics.js', '/ticket-links.js': 'ticket-links.js', '/command-palette.js': 'command-palette.js', '/favicon.svg': 'favicon.svg', '/project-tickets.js': 'project-tickets.js',
            '/landing.css': 'landing.css', '/landing.js': 'landing.js', '/meadow.webp': 'meadow.webp', '/meadow-portrait.webp': 'meadow-portrait.webp',
            '/manrope-latin-wght.woff2': 'manrope-latin-wght.woff2', '/legal.css': 'legal.css',
            '/privacy.html': 'privacy.html', '/terms.html': 'terms.html', '/cookies.html': 'cookies.html' };
        const file = files[new URL(request.url, 'http://localhost').pathname];
        if (!file) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript'
            : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml'
                : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.woff2') ? 'font/woff2' : 'text/html');
        response.end(await fs.readFile(path.join(assets, file)));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
});

after(async () => {
    await browser?.close();
    await new Promise(resolve => server ? server.close(resolve) : resolve());
});

async function workspace(t, options = {}) {
    const context = await browser.newContext(options.context);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    if (options.now) await page.clock.setFixedTime(new Date(options.now));
    if (options.platform) {
        await page.addInitScript(platform => {
            Object.defineProperty(navigator, 'platform', { get: () => platform });
        }, options.platform);
    }
    if (options.storageUnavailable) {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('Storage unavailable', 'SecurityError'); }
            });
        });
    }
    t.after(() => context.close());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const state = {
        projects: [
            { id: projectId, name: 'Workboard' },
            { id: otherProjectId, name: 'Another project' }
        ],
        tickets: [
            { id: assignedId, title: 'Assigned task', status: 'TODO', blocked: false, blockedNote: null, completedAt: null, projectId },
            { id: unassignedId, title: 'Unassigned task', status: 'DOING', blocked: false, blockedNote: null, completedAt: null, projectId: null }
        ],
        writes: [],
        authWrites: [],
        requests: [],
        authenticated: true,
        user: { id: 'user-1', email: 'alex@example.com' },
        ...options.state
    };
    const ticketResponse = ticket => ({
        ...ticket,
        projectName: state.projects.find(project => project.id === ticket.projectId)?.name ?? null
    });
    const boardOrders = new Map();
    await page.route('**/api/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        const [, , resource, id, action] = url.pathname.split('/');
        const method = request.method();
        const data = request.postDataJSON();
        state.requests.push({ resource, id, method, data, headers: request.headers() });
        if (method !== 'GET' && resource !== 'auth') {
            assert.equal(request.headers()['x-workboard-request'], '1');
            if (id !== "search") state.writes.push({ resource, id, method, data });
        }
        const reply = (body, status = 200) => route.fulfill({ status, json: body });
        if (resource === 'timers') {
            if (method === 'GET') return state.timer ? reply(state.timer) : route.fulfill({ status: 204 });
            if (!id) {
                if (state.timer) return reply({ message: 'A timer is already running.' }, 409);
                state.timer = { ...data, id: 'timer-one', startedAt: '2026-01-02T10:00:00Z', serverTime: '2026-01-02T11:02:03Z' };
                return reply(state.timer, 201);
            }
            if (id !== state.timer?.id) return reply({ message: 'Timer not found.' }, 404);
            state.timer = null;
            return action === 'stop' ? reply({ id: 'entry-one' }) : route.fulfill({ status: 204 });
        }
        if (resource === 'auth') {
            if (method !== 'GET') {
                assert.equal(request.headers()['x-workboard-request'], '1');
                state.authWrites.push({ id, method, data, headers: request.headers() });
            }
            if (id === 'me') {
                if (state.sessionUnavailable) return reply({ message: 'Session service unavailable.' }, 503);
                if (!state.authenticated) return reply({ message: 'Authentication required.' }, 401);
                if (method === 'DELETE') {
                    if (state.deleteAccountFailure) return reply({ message: 'Deletion unavailable.' }, 503);
                    state.authenticated = false;
                    return route.fulfill({ status: 204 });
                }
                return reply(state.user);
            }
            if (id === 'register') {
                if (state.registrationFailure) return reply({ message: state.registrationFailure }, 409);
                return reply(state.user, 201);
            }
            if (id === 'login') {
                if (state.loginFailure) return reply({ message: state.loginFailure }, 401);
                state.authenticated = true;
                return reply(state.user);
            }
            if (id === 'logout') {
                if (state.logoutFailure) return reply({ message: 'Logout unavailable.' }, 503);
                state.authenticated = false;
                return route.fulfill({ status: 204 });
            }
        }
        if (!state.authenticated) return route.fulfill({ status: 401 });
        if (resource === 'projects') {
            if (options.projectsUnavailable || state.projectsUnavailable) return reply({ message: 'Not found' }, 404);
            if (id === 'search' && method === 'POST') return reply({ items: state.projects, total: state.projects.length });
            if (method === 'POST' || method === 'PUT') {
                if (!data.name.trim()) return reply({ message: 'Project name cannot be blank.' }, 400);
                if (data.name.length > 200) return reply({
                    violations: [{ field: 'request.name', message: 'Project name cannot exceed 200 characters.' }]
                }, 400);
            }
            if (method === 'POST') {
                const project = { id: '00000000-0000-0000-0000-000000000003', name: data.name };
                state.projects.push(project);
                return reply(project, 201);
            }
            const project = state.projects.find(item => item.id === id);
            if (method === 'PUT') {
                if (!project) return reply({ message: 'Project not found.' }, 404);
                project.name = data.name;
                return reply(project);
            }
            if (method === 'DELETE') {
                if (!project) return reply({ message: 'Project not found.' }, 404);
                if (state.projectDeleteFailure || state.tickets.some(ticket => ticket.projectId === id)) {
                    if (state.projectDeleteFailure === 500) return route.fulfill({ status: 500, body: '' });
                    return reply({ message: 'Project has assigned tickets.' }, state.projectDeleteFailure || 409);
                }
                state.projects = state.projects.filter(project => project.id !== id);
                return route.fulfill({ status: 204 });
            }
        }
        if (resource === 'time-entries' && id === 'search' && method === 'POST') {
            const items = (state.timeEntries ?? []).filter(entry =>
                (!data.ticketIds || data.ticketIds.includes(entry.ticketId))
                && (!data.start || Date.parse(entry.endTime) > Date.parse(data.start))
                && (!data.end || Date.parse(entry.startTime) < Date.parse(data.end)));
            if (data.newestFirst) items.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
            const durationMilliseconds = items.reduce((sum, entry) =>
                sum + Date.parse(entry.endTime) - Date.parse(entry.startTime), 0);
            return reply({ items, total: items.length, durationMilliseconds });
        }
        if (resource === 'time-entries' && method === 'POST') {
            const entry = { ...data, id: 'new-editor-entry', version: 0 };
            (state.timeEntries ??= []).push(entry);
            return reply(entry, 201);
        }
        if (resource === 'time-entries' && method === 'DELETE') {
            const entry = (state.timeEntries ?? []).find(item => item.id === id);
            if (String(entry?.version) !== url.searchParams.get('version')) return reply({ message: 'Stale entry.' }, 409);
            state.timeEntries = state.timeEntries.filter(item => item.id !== id);
            return route.fulfill({ status: 204 });
        }
        if (resource === 'tickets') {
            const boardOrder = boardOrders.get(state.user.id) ?? {};
            const lookupTickets = [...state.tickets, ...(state.historicalTickets ?? [])];
            if (id === 'search' && method === 'POST') {
                const query = (data.q ?? '').toLowerCase();
                const source = data.includeOlderDone ? lookupTickets : state.tickets;
                const matching = source.filter(ticket =>
                    (!data.ids || data.ids.includes(ticket.id))
                    && (!data.projectId || ticket.projectId === data.projectId)
                    && (!data.status || ticket.status === data.status)
                    && [ticket.title, ticket.externalTicketNumber].some(value => value?.toLowerCase().includes(query)));
                const size = data.pageSize ?? Math.max(1, matching.length);
                const page = Math.min(data.page ?? 1, Math.max(1, Math.ceil(matching.length / size)));
                const items = matching.slice((page - 1) * size, page * size).map(ticketResponse);
                return reply({ items, page, total: matching.length, timeTotals: [], boardOrder: data.includeBoardOrder ? boardOrder : {} });
            }
            if (method === 'POST') {
                const ticket = {
                    ...data, id: '00000000-0000-0000-0000-000000000013',
                    blocked: false, blockedNote: null, completedAt: null
                };
                if (options.ignoreAssignment) ticket.projectId = null;
                state.tickets.push(ticket);
                return reply({ ...ticket, project: state.projects.find(project => project.id === ticket.projectId) ?? null }, 201);
            }
            if (method === 'PUT' && id === 'board-order') {
                if (!boardOrders.has(state.user.id)) boardOrders.set(state.user.id, data.lanes);
                return reply(boardOrders.get(state.user.id));
            }
            const ticket = lookupTickets.find(item => item.id === id);
            if (method === 'PUT' && action === 'board-position') {
                if (!ticket) return reply({ message: 'Ticket not found.' }, 404);
                const candidates = lookupTickets.filter(item => item.id !== id && item.status === data.status)
                    .map(item => item.id).sort();
                const order = [...new Set([...(boardOrder[data.status] ?? []), ...candidates])]
                    .filter(item => candidates.includes(item));
                const index = data.beforeId === null ? order.length : order.indexOf(data.beforeId);
                if (index < 0) return reply({ message: 'Drop target is no longer available.' }, 409);
                order.splice(index, 0, id);
                boardOrder[data.status] = order;
                boardOrders.set(state.user.id, boardOrder);
                ticket.status = data.status;
                return reply({ ticket: ticketResponse(ticket), boardOrder });
            }
            if (method === 'PUT') {
                if (options.rejectUpdate) return reply({ message: 'Assignment rejected.' }, 400);
                if (!ticket) return reply({ message: 'Ticket not found.' }, 404);
                const previousProject = ticket.projectId;
                Object.assign(ticket, data);
                if (options.ignoreAssignment) ticket.projectId = previousProject;
                return reply({ ...ticket, project: state.projects.find(project => project.id === ticket.projectId) ?? null });
            }
            if (method === 'DELETE') {
                if (state.ticketDeleteGate) await state.ticketDeleteGate;
                if ((state.timeEntries ?? []).some(entry => entry.ticketId === id)) {
                    return reply({ message: 'A ticket with logged time cannot be deleted.' }, 409);
                }
                state.tickets = state.tickets.filter(item => item.id !== id);
                if (state.historicalTickets) state.historicalTickets = state.historicalTickets.filter(item => item.id !== id);
                return route.fulfill({ status: 204 });
            }
        }
        return reply({ message: 'Unexpected request' }, 500);
    });
    await page.goto(origin + (options.hash ?? ''));
    if (state.sessionUnavailable) {
        await expect(page.locator('#retry-session')).toBeVisible();
    } else if (state.authenticated) {
        await expect(page.locator('#feedback')).toHaveText('Tickets refreshed.');
    } else {
        await expect(page.locator('#landing')).toBeVisible();
        await expect(page.locator('#auth-panel')).toBeHidden();
    }
    t.after(() => assert.deepEqual(errors, []));
    return { page, state };
}

test('live timer searches historical tickets by number, scopes by project and keeps edited activity', async t => {
    const { page, state } = await workspace(t, { state: { historicalTickets: [
        { id: 'old', title: 'Closed task', externalTicketNumber: 'WB-99', status: 'DONE', projectId },
        { id: 'other', title: 'Other work', externalTicketNumber: 'WB-99', status: 'TODO', projectId: otherProjectId }
    ] } });
    await page.locator('#timer-trigger').click();
    const search = page.locator('#timer-search');
    await expect(search).toBeDisabled();
    await choose(page.locator('#timer-project'), projectId);
    await search.fill('WB-99');
    await expect(page.locator('#timer-results button')).toHaveCount(1);
    await expect(page.locator('#timer-results')).toContainText('Closed task');
    await search.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#timer-title')).toHaveValue('Closed task');
    await choose(page.locator('#timer-project'), otherProjectId);
    await expect(page.locator('#timer-title')).toHaveValue('');
    await expect(page.locator('#timer-selection')).toBeHidden();
    await search.fill('Other work');
    await page.locator('#timer-results button', { hasText: 'Other work' }).click();
    await page.locator('#timer-title').fill('Review notes');
    await page.locator('#timer-unlink').click();
    await expect(page.locator('#timer-title')).toHaveValue('Review notes');
    await page.locator('#timer-results button', { hasText: 'Other work' }).click();
    await page.locator('#timer-form button[type=submit]').click();
    await expect(page.locator('#timer-trigger')).toHaveClass(/running/);
    assert.equal(state.timer.ticketId, 'other');
    assert.equal(state.timer.projectId, otherProjectId);
    assert.equal(state.timer.activityTitle, 'Review notes');
});

test('live timer warns only when deleting its linked ticket on the board or in bulk', async t => {
    const { page, state } = await workspace(t);
    await page.locator('.ticket-timer').click();
    await page.locator('#timer-form button[type=submit]').click();
    await expect(page.locator('#timer-trigger')).toHaveClass(/running/);
    for (const id of [assignedId, unassignedId]) {
        const card = page.locator('.ticket[data-ticket-id="' + id + '"]');
        await card.locator('.ticket-menu-trigger').click();
        await card.getByRole('button', { name: /Delete ticket/ }).click();
        await expect(page.locator('#cancel-delete')).toBeFocused();
        const warning = page.locator('#ticket-timer-warning');
        if (id === assignedId) await expect(warning).toContainText('no linked ticket');
        else await expect(warning).toBeHidden();
        await page.locator('#cancel-delete').click();
    }
    state.historicalTickets = [{ id: 'old', title: 'Archived', projectId, status: 'DONE' }];
    await chooseWorkspace(page, '#manage-projects');
    await chooseManagedProject(page, projectId);
    await page.getByRole('link', { name: 'View tickets' }).click();
    await page.locator('#select-ticket-page').check();
    await page.getByRole('button', { name: 'Delete selected' }).click();
    await expect(page.locator('#bulk-timer-warning')).toContainText('“Assigned task” will leave its timer running');
    await page.keyboard.press('Escape');
    assert.equal(state.writes.filter(write => write.method === 'DELETE').length, 0);
});

test('live timer starts from a ticket, restores server elapsed time and saves once', async t => {
    const { page, state } = await workspace(t);
    await page.locator('.ticket-timer').click();
    await expect(page.locator('#timer-title')).toHaveValue('Assigned task');
    await expect(page.locator('#timer-project .picker-trigger')).toBeDisabled();
    await page.locator('#timer-notes').fill('Review notes');
    await page.locator('#timer-form button[type=submit]').click();
    await expect(page.locator('#timer-caption')).toHaveText('01:02:03');
    assert.deepEqual(state.writes[0].data, { projectId, ticketId: assignedId, activityTitle: 'Assigned task', description: 'Review notes' });
    await expect(page.locator('#timer-caption')).toHaveText(/01:02:0[45]/);
    await page.reload();
    await expect(page.locator('#timer-caption')).toHaveText('01:02:03');
    await page.locator('#timer-trigger').click();
    await expect(page.locator('#timer-description')).toHaveText('Review notes');
    await page.locator('#timer-stop').click();
    await expect(page.locator('#timer-caption')).toHaveText('Start timer');
    assert.equal(state.writes.length, 2);
    assert.equal(state.writes[1].method, 'POST');
    assert.equal(state.timer, null);
});

test('live timer on phones supports unticketed work and confirms discard', async t => {
    const { page, state } = await workspace(t, { context: { viewport: { width: 320, height: 680 }, hasTouch: true } });
    await page.locator('#timer-trigger').click();
    await choose(page.locator('#timer-project'), projectId);
    await page.locator('#timer-title').fill('On call');
    await page.locator('#timer-form button[type=submit]').click();
    await expect(page.locator('#timer-caption')).toHaveText('01:02:03');
    assert.equal(state.timer.ticketId, null);
    for (const width of [320, 375, 390, 391, 560, 561, 640, 768, 800, 801, 820, 1000, 1001, 1024, 1440]) {
        await page.setViewportSize({ width, height: 680 });
        const header = page.locator('#workspace-header');
        assert.ok(await header.evaluate(el => el.scrollWidth <= el.clientWidth), 'header overflow at ' + width);
        const search = await page.locator('#open-command-palette').boundingBox();
        const trigger = await page.locator('#timer-trigger').boundingBox();
        const brand = await page.locator('.workspace-header .brand').boundingBox();
        assert.ok(brand.x + brand.width <= search.x, 'brand overlap at ' + width);
        assert.ok(search.x + search.width <= trigger.x, 'search overlap at ' + width);
    }
    // Allow for wider timer digits across operating systems and font fallbacks.
    await page.setViewportSize({ width: 768, height: 680 });
    const widerDigits = await page.addStyleTag({ content: '#timer-caption { letter-spacing: 2px; }' });
    const gap = await page.locator('#workspace-header').evaluate(header =>
        header.querySelector('#timer-trigger').getBoundingClientRect().left
        - header.querySelector('#open-command-palette').getBoundingClientRect().right);
    assert.ok(gap > 0, 'search needs space beside a wider timer at 768px');
    await widerDigits.evaluate(style => style.remove());
    await page.setViewportSize({ width: 320, height: 680 });
    await page.locator('#timer-trigger').click();
    await page.locator('#timer-discard').click();
    await page.locator('#timer-keep').click();
    assert.equal(state.writes.length, 1);
    await page.locator('#timer-discard').click();
    await page.locator('#timer-confirm').click();
    await expect(page.locator('#timer-caption')).toHaveText('Start timer');
    assert.equal(state.writes[1].method, 'DELETE');
});

test('live timer reconciles a stale stop with the replacement timer', async t => {
    const { page, state } = await workspace(t);
    await page.locator('.ticket-timer').click();
    await page.locator('#timer-form button[type=submit]').click();
    await expect(page.locator('#timer-caption')).toHaveText('01:02:03');
    await page.locator('#timer-trigger').click();
    state.timer = { ...state.timer, id: 'replacement', activityTitle: 'New work' };
    await page.locator('#timer-stop').click();
    await expect(page.locator('#timer-dialog')).toBeHidden();
    await expect(page.locator('#timer-trigger')).toHaveAttribute('title', /New work/);
    assert.equal(state.writes[1].id, 'timer-one');
});

async function checkRadioGroup(group) {
    const radios = group.getByRole('radio');
    const original = await group.locator('input:checked').getAttribute('value');
    const options = await radios.all();
    assert.ok(options.length > 1);
    for (const radio of options) {
        await expect(radio).toHaveCSS('appearance', 'auto');
        await expect(radio).toHaveCSS('opacity', '1');
        await radio.check();
        await expect(radio).toBeChecked();
        await expect(group.locator('input:checked')).toHaveCount(1);
    }
    const last = options.at(-1);
    const selected = await last.screenshot();
    await last.press('ArrowLeft');
    await expect(options.at(-2)).toBeChecked();
    assert.ok(!selected.equals(await last.screenshot()), 'Selected and empty radios must look different');
    await group.locator('input[value="' + original + '"]').check();
}

async function choose(picker, value) {
    const mobileBoardFilters = await picker.getAttribute('id') === 'project-filter' && !await picker.isVisible();
    const filterButton = picker.page().locator('#board-filters-button');
    if (mobileBoardFilters) await filterButton.click();
    await picker.locator('.picker-trigger').click();
    await picker.locator(`.picker-option[data-value="${value}"]`).click();
    if (mobileBoardFilters) await filterButton.click();
}

async function openLaneCreation(page, status) {
    await page.locator(`[data-status="${status}"] .lane-create`).click();
    await expect(page.getByRole('dialog', { name: 'New ticket' })).toBeVisible();
    await expect(page.locator('#new-ticket-status input:checked')).toHaveValue(status);
}

async function expectLaneProject(page, status, project) {
    await openLaneCreation(page, status);
    await expect(page.locator('#new-ticket-project')).toHaveJSProperty('value', project);
    await page.locator('#cancel-new-ticket').click();
}

async function chooseWorkspace(page, selector) {
    const menu = page.getByRole('button', { name: 'Open navigation' });
    if (await menu.isVisible() && await menu.getAttribute('aria-expanded') === 'false') await menu.click();
    await page.locator(selector).click();
}

function projectRow(page, id) {
    return page.locator('#project-directory [data-project-id="' + id + '"]');
}

async function chooseManagedProject(page, id) {
    const target = id ? projectRow(page, id) : page.locator('#start-new-project');
    if (!await target.isVisible() && await page.locator('#back-to-projects').isVisible()) {
        await page.locator('#back-to-projects').click();
    }
    await target.click();
}

async function capture(page, name) {
    const directory = process.env.WORKBOARD_SCREENSHOT_DIR;
    if (!directory) return;
    await fs.mkdir(directory, { recursive: true });
    await page.screenshot({ path: path.join(directory, `${name}.png`), fullPage: !await page.locator('dialog[open]').count() });
}

test('filters assigned and unassigned tickets and updates visible counts', async t => {
    const { page } = await workspace(t);
    await capture(page, 'desktop');
    await expect(page.locator(`[data-ticket-id="${assignedId}"] .project-badge`)).toHaveText('Workboard');
    await choose(page.locator('#project-filter'), projectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await expect(page.locator('[data-status="DOING"] .count')).toHaveText('0');
    await expectLaneProject(page, 'TODO', projectId);
    await choose(page.locator('#project-filter'), 'unassigned');
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await expect(page.locator(`[data-ticket-id="${unassignedId}"]`)).toBeVisible();
    await choose(page.locator('#project-filter'), otherProjectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(0);
    await expect(page.locator('.empty:visible')).toHaveCount(3);
    const empty = page.locator('#todo-column .empty');
    const add = page.getByRole('button', { name: 'Add a ticket to To do' });
    await expect(empty).toHaveCSS('background-color', 'rgb(233, 239, 255)');
    await expect(add).toHaveCSS('background-color', 'rgb(249, 251, 254)');
    const [emptyBox, addBox] = await Promise.all([empty.boundingBox(), add.boundingBox()]);
    assert.equal(addBox.x, emptyBox.x);
    assert.equal(addBox.width, emptyBox.width);
    await capture(page, 'board-lane-controls');
});

test('combines search, project and blocked filters and resets the view', async t => {
    const { page, state } = await workspace(t);
    state.tickets[0].blocked = true;
    state.tickets[0].blockedNote = 'Waiting for design';
    await page.locator('#refresh').click();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#board-filter-controls #clear-filters')).toBeHidden();
    await expect(page.getByText('2 tickets', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Shortcuts', { exact: true })).toHaveCount(0);
    await page.keyboard.press('/');
    await expect(page.locator('#ticket-search')).toBeFocused();
    await page.locator('#ticket-search').fill('DESIGN');
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await expect(page.locator('[data-status="TODO"] .count')).toHaveText('1');
    await expect(page.locator('[data-status="DOING"] .count')).toHaveText('0');
    await page.locator('#blocked-filter').click();
    await expect(page.locator('#blocked-filter')).toHaveAttribute('aria-pressed', 'true');
    await choose(page.locator('#project-filter'), otherProjectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(0);
    await expect(page.locator('.empty strong').first()).toHaveText('No matching tickets');
    await page.locator('#clear-filters').click();
    await expect(page.locator('.ticket:visible')).toHaveCount(2);
    await expect(page.locator('#ticket-search')).toBeFocused();
    await expect(page.locator('#blocked-filter')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#clear-filters')).toBeHidden();
    await expectLaneProject(page, 'TODO', '');
    await page.locator('#ticket-search').fill('workboard');
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await page.locator('#ticket-search').press('Escape');
    await expect(page.locator('.ticket:visible')).toHaveCount(2);
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    await card.locator('.ticket-title').click();
    await expect(page.locator('#ticket-search')).toBeDisabled();
    await expect(page.locator('#blocked-filter')).toBeDisabled();
    await card.locator('textarea').press('/');
    await expect(card.locator('textarea')).toBeFocused();
    await card.locator('textarea').press('Escape');
    await expect(page.locator('#ticket-search')).toBeEnabled();
});

test('creates a ticket in the selected project and preserves assignment during title edits and moves', async t => {
    const { page, state } = await workspace(t);
    await choose(page.locator('#project-filter'), projectId);
    const columnAdd = page.getByRole('button', { name: 'Add a ticket to In progress' });
    await columnAdd.press('Enter');
    await expect(page.locator('#new-ticket-status input:checked')).toHaveValue('DOING');
    await expect(page.locator('#new-ticket-title')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#new-ticket-dialog')).toBeHidden();
    await expect(columnAdd).toBeFocused();
    await openLaneCreation(page, 'TODO');
    await expect(page.locator('#new-ticket-title')).toBeFocused();
    await page.locator('#new-ticket-title').fill('New project task');
    await page.getByRole('button', { name: 'Create ticket', exact: true }).click();
    await expect(page.locator('#new-ticket-dialog')).toBeHidden();
    const card = page.locator('[data-ticket-id="00000000-0000-0000-0000-000000000013"]');
    await expect(card.locator('.project-badge')).toHaveText('Workboard');
    await card.locator('.ticket-title').click();
    await expect(page.locator('#project-filter').locator('.picker-trigger')).toBeDisabled();
    await card.locator('textarea').fill('Renamed task');
    await card.locator('textarea').press('Control+Enter');
    await expect(card.locator('.ticket-title')).toHaveText('Renamed task');
    await card.getByRole('button', { name: /Start ticket/ }).click();
    await expect(page.locator('[data-status="DOING"] .ticket-title', { hasText: 'Renamed task' })).toBeVisible();
    assert.equal(state.writes.length, 3);
    assert.ok(state.writes.every(write => write.data.projectId === projectId));
});

test('assigns and unassigns existing tickets and removes them from an incompatible filter', async t => {
    const { page } = await workspace(t);
    let card = page.locator(`[data-ticket-id="${unassignedId}"]`);
    await card.locator('.ticket-menu-trigger').click();
    await choose(card.locator('.ticket-project-select'), projectId);
    await expect(card.locator('.project-badge')).toHaveText('Workboard');
    await choose(page.locator('#project-filter'), projectId);
    await card.locator('.ticket-menu-trigger').click();
    await choose(card.locator('.ticket-project-select'), '');
    await expect(card).toBeHidden();
    await expect(page.locator('#save-snackbar:popover-open')).toContainText('outside the selected project view');
    await expect(page.locator('#project-filter').locator('.picker-trigger')).toBeFocused();
});

test('creates and renames projects and keeps the saved project selected', async t => {
    const { page } = await workspace(t);
    await chooseWorkspace(page, '#manage-projects');
    await expect(page.locator('#project-form')).toBeHidden();
    await chooseManagedProject(page, '');
    await page.locator('#project-name').fill('');
    await page.locator('#save-project').click();
    await expect(page.locator('#project-name')).toHaveAccessibleDescription('Project name cannot be blank.');
    await expect(page.locator('#project-name')).toBeFocused();
    await page.locator('#project-name').fill('New project');
    await page.locator('#save-project').click();
    await expect(page.locator('#save-snackbar')).toHaveText('Project created.');
    await expect(projectRow(page, '00000000-0000-0000-0000-000000000003')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#project-name')).toHaveValue('New project');
    await expect(page.locator('#save-project')).toHaveText('Save name');
    await expect(page.locator('#project-filter .picker-option', { hasText: 'New project' })).toHaveCount(1);
    await chooseManagedProject(page, projectId);
    await page.locator('#project-name').fill('Renamed project');
    await page.locator('#save-project').click();
    await expect(page.locator('#save-snackbar')).toHaveText('Project renamed.');
    await expect(page.locator(`[data-ticket-id="${assignedId}"] .project-badge`)).toHaveText('Renamed project');
    await expect(page.locator('#delete-project')).toBeDisabled();
    await chooseWorkspace(page, '#show-board');
    await expect(page.locator('#projects-view')).not.toBeVisible();
});

test('opens Projects as a page and restores it from the workspace history', async t => {
    const { page } = await workspace(t, { context: { viewport: { width: 1440, height: 900 } } });
    const projects = page.getByRole('link', { name: 'Projects', exact: true });
    await expect(projects).toHaveAttribute('href', '#projects');
    await expect(page.getByRole('link', { name: 'Board', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(projects).toBeVisible();
    await expect(page.locator('#workspace-rail #refresh')).toHaveCount(0);
    await projects.click();
    const projectsPage = page.getByRole('region', { name: 'Projects', exact: true });
    await expect(page).toHaveURL(/#projects$/);
    await expect(projects).toHaveAttribute('aria-current', 'page');
    await expect(projectsPage.getByRole('heading', { name: 'Projects', exact: true })).toBeFocused();
    await expect(projectsPage.getByRole('button', { name: 'Refresh projects' })).toBeVisible();
    await chooseManagedProject(page, projectId);
    await expect(projectsPage.getByText('1 ticket on the board')).toBeVisible();
    const [pageTitle, sectionTitle, field, label, help] = await page.evaluate(() =>
        ['#project-detail-heading', '#project-ticket-links h3', '#project-name', 'label[for=project-name]', '#project-ticket-url-hint']
            .map(selector => {
                const style = getComputedStyle(document.querySelector(selector));
                return { size: parseFloat(style.fontSize), weight: Number(style.fontWeight) };
            }));
    assert.ok(pageTitle.size > sectionTitle.size && sectionTitle.size === field.size && field.size > label.size);
    assert.ok(sectionTitle.weight > field.weight);
    assert.ok(label.weight > help.weight);
    await capture(page, 'workboard-projects-page');
    await projectsPage.getByRole('button', { name: 'Open board' }).click();
    await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeFocused();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);
    await page.goBack();
    await expect(projectsPage).toBeVisible();
    await expect(projectRow(page, projectId)).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(projectsPage.getByRole('heading', { name: 'Workboard', exact: true })).toBeVisible();
    await projectsPage.getByRole('button', { name: 'View timesheets' }).click();
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await expect(page.getByRole('button', { name: 'Refresh Timesheets' })).toBeVisible();
    await expect(page.locator('#time-project-filter')).toHaveJSProperty('value', projectId);
});

test('opens a project ticket directory, filters historical tickets and reports partial bulk deletion', async t => {
    let finishDeletes;
    const ticketDeleteGate = new Promise(resolve => { finishDeletes = resolve; });
    t.after(finishDeletes);
    const archived = Array.from({ length: 25 }, (_, index) => ({
        id: '00000000-0000-0000-0000-' + String(index + 300).padStart(12, '0'),
        title: 'Archived task ' + (index + 1), status: 'DONE', blocked: false, projectId,
        externalTicketNumber: 'ARCH-' + (index + 1)
    }));
    const { page, state } = await workspace(t, {
        state: { historicalTickets: archived, ticketDeleteGate,
            timeEntries: [{ id: 'protected-log', ticketId: archived[24].id, projectId, activityTitle: 'Protected',
                startTime: '2026-02-04T09:00:00Z', endTime: '2026-02-04T10:00:00Z' }] }
    });
    await chooseWorkspace(page, '#manage-projects');
    await chooseManagedProject(page, projectId);
    await page.getByRole('link', { name: 'View tickets' }).click();
    await expect(page).toHaveURL(new RegExp('#tickets\\?project=' + projectId));
    const view = page.getByRole('region', { name: 'Tickets', exact: true });
    await expect(view.getByRole('heading', { name: 'Tickets' })).toBeFocused();
    await expect(view.getByText('1–25 of 26 tickets')).toBeVisible();
    await checkRadioGroup(page.locator('#ticket-list-status'));
    await expect(view.getByText('1–25 of 26 tickets')).toBeVisible();
    const all = page.locator('#select-ticket-page');
    const rows = view.locator('tbody input[type=checkbox]');
    await expect(all).toHaveCSS('appearance', 'auto');
    await expect(rows.first()).toHaveCSS('appearance', 'auto');
    const empty = await all.screenshot();
    await rows.first().press('Space');
    await expect(all).toHaveJSProperty('indeterminate', true);
    const mixed = await all.screenshot();
    await all.check();
    await expect(view.locator('tbody input:checked')).toHaveCount(25);
    await expect(all).toHaveJSProperty('indeterminate', false);
    const checked = await all.screenshot();
    assert.ok(!empty.equals(mixed) && !checked.equals(mixed) && !checked.equals(empty));
    await all.uncheck();
    await expect(view.locator('tbody input:checked')).toHaveCount(0);
    await view.getByRole('checkbox', { name: 'Select Assigned task', exact: true }).check();
    await view.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(view.getByText('26 of 26 tickets')).toBeVisible();
    await view.getByRole('checkbox', { name: /Select ARCH-25/ }).check();
    await expect(view.getByText('2 selected')).toBeVisible();
    await view.getByRole('button', { name: 'Delete selected' }).click();
    const confirmation = page.getByRole('dialog', { name: 'Delete 2 tickets?' });
    await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused();
    assert.equal(state.writes.length, 0);
    await confirmation.getByRole('button', { name: 'Delete 2 tickets', exact: true }).click();
    await expect(view.getByRole('progressbar')).toHaveAttribute('max', '2');
    await expect(view.getByRole('button', { name: 'Delete selected' })).toBeDisabled();
    await expect.poll(() => state.writes.length).toBe(2);
    finishDeletes();
    await expect(view.getByText('1 deleted · 1 could not be deleted')).toBeVisible();
    await expect(view.getByText(/A ticket with logged time cannot be deleted/)).toBeVisible();
    await expect(view.getByText('1 selected')).toBeVisible();
    await expect(view.getByText('1–25 of 25 tickets')).toBeVisible();
    assert.deepEqual(state.writes.map(write => [write.id, write.method]).sort(),
        [[assignedId, 'DELETE'], [archived[24].id, 'DELETE']].sort());

    await view.getByRole('radio', { name: 'Done', exact: true }).check();
    await view.getByRole('searchbox', { name: 'Search tickets' }).fill('ARCH-25');
    await expect(view.getByText('1 of 1 ticket')).toBeVisible();
    await view.getByRole('button', { name: 'Archived task 25', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Time history' }).getByRole('heading', { name: 'Archived task 25' })).toBeVisible();
});

test('shows project validation and missing-project errors and preserves input for retry', async t => {
    const { page, state } = await workspace(t);
    await chooseWorkspace(page, '#manage-projects');
    for (const id of ['', otherProjectId]) {
        await chooseManagedProject(page, id);
        for (const name of ['   ', 'x'.repeat(201)]) {
            await page.locator('#project-name').fill(name);
            await page.locator('#save-project').click();
            await expect(page.locator('#project-name')).toHaveAccessibleDescription(/Project name cannot/);
            assert.equal(state.writes.length, 0);
            await expect(page.locator('#project-name')).toHaveValue(name);
            await expect(page.locator('#save-project')).toBeEnabled();
        }
    }
    state.projects = state.projects.filter(project => project.id !== otherProjectId);
    await page.locator('#project-name').fill('Missing project');
    await page.locator('#save-project').click();
    await expect(page.locator('#project-feedback')).toContainText('HTTP 404: Project not found.');
    await expect(page.locator('#project-name')).toHaveValue('Missing project');
    await expect(page.locator('#show-board')).toBeEnabled();
    await page.getByRole('button', { name: 'Refresh projects' }).click();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(projectRow(page, otherProjectId)).toHaveCount(0);
});

test('keeps tickets usable when the project API is unavailable', async t => {
    const { page, state } = await workspace(t, { projectsUnavailable: true });
    await expect(page.locator('#project-notice')).toBeVisible();
    await openLaneCreation(page, 'TODO');
    await expect(page.locator('#new-ticket-project .picker-trigger')).toBeDisabled();
    await page.locator('#cancel-new-ticket').click();
    await choose(page.locator('#project-filter'), projectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    await card.locator('.ticket-title').click();
    await card.locator('textarea').fill('Still editable');
    await card.locator('textarea').press('Control+Enter');
    await expect(card.locator('.ticket-title')).toHaveText('Still editable');
    assert.equal(state.writes[0].data.projectId, projectId);
    await chooseWorkspace(page, '#manage-projects');
    await expect(page.locator('#save-project')).toBeDisabled();
    await expect(page.locator('#show-board')).toBeEnabled();
});

test('reports ignored assignments rather than claiming success', async t => {
    const { page } = await workspace(t, { ignoreAssignment: true });
    const card = page.locator(`[data-ticket-id="${unassignedId}"]`);
    await card.locator('.ticket-menu-trigger').click();
    await choose(card.locator('.ticket-project-select'), projectId);
    await expect(card.locator('.ticket-feedback')).toContainText('project assignment was not applied');
    await expect(card.locator('.project-badge')).toHaveText('Unassigned');
    await openLaneCreation(page, 'TODO');
    await choose(page.locator('#new-ticket-project'), projectId);
    await page.locator('#new-ticket-title').fill('Created without expected project');
    await page.getByRole('button', { name: 'Create ticket', exact: true }).click();
    await expect(page.locator('#new-ticket-feedback')).toContainText('project assignment was not applied');
    await expect(page.locator('#new-ticket-title')).toHaveValue('');
});

test('shows assignment errors and restores controls for retry', async t => {
    const { page } = await workspace(t, { rejectUpdate: true });
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    await card.locator('.ticket-menu-trigger').click();
    await choose(card.locator('.ticket-project-select'), otherProjectId);
    await expect(card.locator('.ticket-feedback')).toContainText('Assignment rejected.');
    await expect(card.locator('.ticket-project-select').locator('.picker-trigger')).toBeEnabled();
    await expect(card.locator('.ticket-project-select')).toHaveJSProperty('value', projectId);
    await expect(card.locator('.project-badge')).toHaveText('Workboard');
});

test('styles internal scrollbars while keeping the page scrollbar native', async t => {
    const { page } = await workspace(t);
    const getScrollbars = () => page.evaluate(() => {
        const components = ['.workspace-rail', '.calendar-viewport', '.entry-form-body', '.picker-list', '.export-preview'];
        const elements = [document.scrollingElement, document.body, ...components.map(selector => document.querySelector(selector))];
        return elements.map(element => {
            const style = getComputedStyle(element);
            return [style.scrollbarWidth, style.scrollbarColor];
        });
    });

    const [viewport, body, ...internal] = await getScrollbars();
    assert.deepEqual(viewport, ['auto', 'auto']);
    assert.deepEqual(body, ['auto', 'auto']);
    for (const style of internal) assert.deepEqual(style, ['thin', 'rgb(113, 131, 157) rgb(234, 240, 248)']);

    await page.emulateMedia({ forcedColors: 'active' });
    for (const style of await getScrollbars()) assert.deepEqual(style, ['auto', 'auto']);
});

test('keeps both navigation appearances across desktop, mobile, and reloads', async t => {
    const { page } = await workspace(t, { context: { viewport: { width: 390, height: 844 } } });
    const menu = page.getByRole('button', { name: 'Open navigation' });
    const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
    await expect(drawer).toBeHidden();
    await menu.press('Enter');
    await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await expect(drawer.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    await expect(drawer).toHaveCSS('background-color', 'rgb(232, 237, 245)');
    await capture(page, 'workboard-mobile-drawer');
    await expect(drawer.getByRole('button', { name: 'Search Workboard', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('banner').getByRole('button', { name: 'Search Workboard' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.keyboard.press('Escape');
    await menu.click();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    const header = page.getByRole('banner');
    await expect(header).toHaveCSS('background-color', 'rgb(232, 237, 245)');
    await expect(header.getByRole('link', { name: 'Workboard home' })).toBeVisible();
    const account = header.getByRole('button', { name: 'Account menu' });
    await account.click();
    const logout = header.getByRole('button', { name: 'Log out' });
    await expect(logout).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(logout).toBeHidden();
    await expect(account).toBeFocused();
    await account.click();
    const theme = header.getByRole('button', { name: 'Dark navigation' });
    await expect(theme).toHaveAttribute('aria-pressed', 'false');
    await theme.click();
    await expect(theme).toHaveAttribute('aria-pressed', 'true');
    async function expectContinuousBackground() {
        await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(23, 36, 59)');
        await expect(page.locator('body')).toHaveCSS('background-image', /linear-gradient/);
        for (const surface of [header, page.locator('main')]) {
            await expect(surface).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
            await expect(surface).toHaveCSS('background-image', 'none');
        }
    }
    await expectContinuousBackground();
    await expect(page.locator('#board-view')).toHaveCSS('background-color', 'rgb(242, 245, 250)');
    await page.keyboard.press('Escape');
    await menu.click();
    await expect(drawer.locator('.workspace-rail')).toHaveCSS('background-color', 'rgb(32, 54, 87)');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(drawer).toBeHidden();
    await expect(menu).toBeHidden();
    await expect(account).toBeVisible();
    await page.reload();
    await expectContinuousBackground();
    await account.click();
    await expect(theme).toHaveAttribute('aria-pressed', 'true');
    await theme.click();
    await expect(header).toHaveCSS('background-color', 'rgb(232, 237, 245)');
    await page.keyboard.press('Escape');
    const shortcuts = page.locator('#rail-projects-label');
    await shortcuts.click();
    await expect(page.locator('#project-shortcuts').getByRole('button', { name: 'Workboard' })).toBeHidden();
    await shortcuts.click();
    await expect(page.locator('#project-shortcuts').getByRole('button', { name: 'Workboard' })).toBeVisible();
    await capture(page, 'workboard-light-navigation');
});

test('stays light and within the mobile viewport regardless of system appearance', async t => {
    for (const colorScheme of ['light', 'dark']) {
        const { page } = await workspace(t, { context: { viewport: { width: 390, height: 844 }, colorScheme } });
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light');
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(247, 248, 250)');
        await chooseWorkspace(page, '#manage-projects');
        await expect(page.locator('#projects-view')).toBeVisible();
        await chooseManagedProject(page, projectId);
        await page.evaluate(() => window.scrollTo(0, 0));
        await capture(page, `workboard-projects-mobile-${colorScheme}`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
        await chooseWorkspace(page, '#show-board');
        await expect(page.locator('#project-filter')).toBeHidden();
        await choose(page.locator('#project-filter'), projectId);
        await expect(page.getByRole('button', { name: 'Filters, active' })).toBeVisible();
        await expect(page.locator('.ticket:visible')).toHaveCount(1);
        const column = page.locator('.column:visible');
        await expect(column).toHaveCSS('background-color', 'rgb(242, 245, 250)');
        const [card, lane, heading] = await Promise.all([
            page.locator('.ticket:visible').boundingBox(), column.boundingBox(),
            page.getByRole('heading', { name: 'Board', exact: true }).boundingBox()
        ]);
        assert.ok(Math.abs(lane.x + 10 - heading.x) <= 1);
        assert.equal(card.x - lane.x, 10);
        await capture(page, `mobile-board-${colorScheme}`);
        await page.getByRole('button', { name: 'Filters, active' }).click();
        await page.getByRole('button', { name: 'Reset filters' }).click();
        await expect(page.locator('#board-filters')).toBeHidden();
        await expect(page.locator('#project-filter')).toHaveJSProperty('value', 'all');
        await expect(page.getByRole('searchbox', { name: 'Search tickets' })).toBeFocused();
    }
});

test('handles crowded boards, long names and ticket menus on tablet and small mobile', async t => {
    for (const width of [960, 320]) {
        const { page, state } = await workspace(t, { context: { viewport: { width, height: 900 }, colorScheme: 'dark' } });
        state.projects[0].name = 'A'.repeat(200);
        state.tickets = Array.from({ length: 9 }, (_, index) => ({
            id: `00000000-0000-0000-0000-${String(index + 21).padStart(12, '0')}`,
            title: index === 0 ? 'A'.repeat(200) : ['Review the release checklist', 'Refine project validation', 'Ship the project API'][index % 3],
            status: ['TODO', 'DOING', 'DONE'][index % 3],
            blocked: index === 0,
            blockedNote: index === 0 ? 'Waiting for the API contract review' : null,
            projectId: index % 2 ? null : projectId,
            completedAt: null
        }));
        await page.locator('#refresh').click();
    await expect(page.locator('#refresh')).toBeEnabled();
        await expect(page.locator('.ticket')).toHaveCount(9);
        const card = page.locator('.ticket').first();
        await card.locator('.ticket-menu-trigger').focus();
        await page.keyboard.press('ArrowDown');
        await expect(card.locator('.ticket-project-select').locator('.picker-trigger')).toBeFocused();
        const bounds = await card.locator('.ticket-menu-items').boundingBox();
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
        await capture(page, `crowded-${width}-dark`);
        await page.keyboard.press('Escape');
        await expect(card.locator('.ticket-menu-trigger')).toBeFocused();
        await expect(card.locator('.ticket-menu-items')).toBeHidden();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    }
});

test('custom project pickers support keyboard selection, typeahead and dismissal', async t => {
    const { page } = await workspace(t);
    const picker = page.locator('#project-filter');
    const trigger = picker.locator('.picker-trigger');
    await expect(page.locator('select:visible')).toHaveCount(0);
    await trigger.focus();
    await trigger.press('End');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await capture(page, 'custom-project-picker');
    await trigger.press('Enter');
    await expect(picker).toHaveJSProperty('value', projectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await trigger.press('Home');
    await trigger.press('Escape');
    await expect(picker).toHaveJSProperty('value', projectId);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.press('a');
    await trigger.press('n');
    await trigger.press('Enter');
    await expect(picker).toHaveJSProperty('value', otherProjectId);
    await expect(page.locator('.ticket:visible')).toHaveCount(0);
    await trigger.click();
    await page.locator('#ticket-search').click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'New ticket', exact: true }).click();
    const pickerInDialog = page.locator('#new-ticket-project .picker-trigger');
    await pickerInDialog.click();
    await pickerInDialog.press('Escape');
    await expect(page.getByRole('dialog', { name: 'New ticket' })).toBeVisible();
    await expect(pickerInDialog).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'New ticket' })).not.toBeVisible();
});

test('moves tickets with visible arrows and uses a custom deletion confirmation', async t => {
    const { page, state } = await workspace(t);
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    await expect(card.locator('.move-action')).toHaveCount(1);
    await card.getByRole('button', { name: /Start ticket/ }).click();
    await expect(page.locator('[data-status="DOING"] .ticket')).toHaveCount(2);
    await expect(card.locator('.move-action')).toHaveCount(2);
    await card.getByRole('button', { name: /Complete ticket/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-status="DONE"] .ticket')).toHaveCount(1);
    await expect(card.locator('.move-action')).toHaveCount(1);
    await card.locator('.ticket-menu-trigger').click();
    await card.getByRole('button', { name: /Delete ticket/ }).click();
    await expect(page.locator('#delete-dialog')).toBeVisible();
    await expect(page.locator('#cancel-delete')).toBeFocused();
    await capture(page, 'delete-confirmation');
    await page.locator('#cancel-delete').click();
    await expect(card).toBeVisible();
    assert.equal(state.writes.filter(write => write.method === 'DELETE').length, 0);
    await card.locator('.ticket-menu-trigger').click();
    await card.getByRole('button', { name: /Delete ticket/ }).click();
    await page.locator('#confirm-delete').click();
    await expect(card).toHaveCount(0);
    assert.equal(state.writes.filter(write => write.method === 'DELETE').length, 1);
});

test('drags tickets across columns, clears cancelled drops, and leaves rejected moves in place', async t => {
    const { page, state } = await workspace(t, { context: { viewport: { width: 1440, height: 900 } } });
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    const handle = card.getByTitle('Drag to move ticket', { exact: true });
    const todo = page.locator('#todo-column');
    const doing = page.locator('#doing-column');
    const done = page.locator('#done-column');
    await expect(handle).toBeVisible();
    await handle.click();
    await expect(card.locator('.inline-editor')).toHaveCount(0);

    await handle.dragTo(todo.locator('h2'));
    await expect(page.locator('.is-dragging, .is-drop-target')).toHaveCount(0);
    assert.equal(state.writes.length, 0);

    const grip = await handle.boundingBox();
    const target = await done.locator('h2').boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2 + 1);
    await expect(done).toHaveClass(/is-drop-target/);
    await expect(card).toHaveClass(/is-dragging/);
    await capture(page, 'workboard-ticket-drag');
    await page.mouse.up();

    await expect(done.locator(`[data-ticket-id="${assignedId}"]`)).toBeVisible();
    await expect(page.locator('.is-dragging, .is-drop-target')).toHaveCount(0);
    assert.equal(state.writes.length, 1);
    assert.deepEqual(state.writes[0].data, { status: 'DONE', beforeId: null });

    await page.route('**/api/tickets/' + assignedId + '/board-position', route => route.request().method() === 'PUT'
        ? route.fulfill({ status: 409, json: { message: 'Ticket could not be moved.' } })
        : route.fallback());
    await handle.dragTo(doing.locator('h2'));
    await expect(card.getByRole('status')).toContainText('Ticket could not be moved.');
    await expect(done.locator(`[data-ticket-id="${assignedId}"]`)).toBeVisible();
    await expect(page.locator('.is-dragging, .is-drop-target')).toHaveCount(0);
    await expect(card.locator('.move-action')).toBeEnabled();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-lane="DONE"]').click();
    await expect(card).toBeVisible();
    await expect(handle).toBeHidden();
    await expect(card.locator('.move-action')).toBeVisible();
});

test('saves ticket order through the API and imports an existing browser order once', async t => {
    const second = '00000000-0000-0000-0000-000000000021';
    const third = '00000000-0000-0000-0000-000000000022';
    const { page, state } = await workspace(t, {
        context: { viewport: { width: 1440, height: 900 } },
        state: { tickets: [
            { id: assignedId, title: 'First task', status: 'TODO', projectId },
            { id: second, title: 'Second task', status: 'TODO', projectId },
            { id: third, title: 'Third task', status: 'TODO', projectId },
            { id: unassignedId, title: 'In progress task', status: 'DOING', projectId }
        ] }
    });
    const card = id => page.locator('[data-ticket-id="' + id + '"]');
    const order = () => page.locator('#todo-column .ticket').evaluateAll(cards => cards.map(item => item.dataset.ticketId));
    const dropBefore = (id, target) => card(id).locator('.ticket-drag-handle')
        .dragTo(card(target), { targetPosition: { x: 12, y: 6 } });

    await dropBefore(third, assignedId);
    await expect.poll(order).toEqual([third, assignedId, second]);
    assert.deepEqual(state.writes[0].data, { status: 'TODO', beforeId: assignedId });
    await expect(page.locator('.is-dragging, .is-drop-before, .is-drop-after')).toHaveCount(0);

    await dropBefore(unassignedId, assignedId);
    await expect.poll(order).toEqual([third, unassignedId, assignedId, second]);
    assert.equal(state.writes.length, 2);
    assert.deepEqual(state.writes[1].data, { status: 'TODO', beforeId: assignedId });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-lane="TODO"]').click();
    await card(second).locator('.ticket-menu-trigger').click();
    await card(second).getByRole('button', { name: 'Move up', exact: true }).click();
    await expect.poll(order).toEqual([third, unassignedId, second, assignedId]);
    await expect(card(second).locator('.ticket-menu-trigger')).toBeFocused();
    assert.equal(state.writes.length, 3);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect.poll(order).toEqual([third, unassignedId, second, assignedId]);
    state.user = { id: 'user-2', email: 'another@example.com' };
    await page.reload();
    await expect.poll(order).toEqual([assignedId, unassignedId, second, third]);

    await page.evaluate(ids => localStorage.setItem('workboard.dropdowns.v1.user-2',
        JSON.stringify({ boardOrder: { TODO: ids } })), [second, third, assignedId, unassignedId]);
    await page.reload();
    await expect.poll(order).toEqual([second, third, assignedId, unassignedId]);
    await expect.poll(() => page.evaluate(() =>
        JSON.parse(localStorage.getItem('workboard.dropdowns.v1.user-2')).boardOrder)).toBeUndefined();
    await page.evaluate(ids => localStorage.setItem('workboard.dropdowns.v1.user-2',
        JSON.stringify({ boardOrder: { TODO: ids } })), [third, second, assignedId, unassignedId]);
    await page.reload();
    await expect.poll(order).toEqual([second, third, assignedId, unassignedId]);
});

test('search supports multiple words, literal punctuation, highlights and keyboard navigation', async t => {
    const { page, state } = await workspace(t);
    state.tickets[0].title = 'Review [draft] API <img src=x>';
    await page.locator('#refresh').click();
    await expect(page.locator('#refresh')).toBeEnabled();
    const search = page.locator('#ticket-search');
    const card = page.locator(`[data-ticket-id="${assignedId}"]`);
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await search.fill('  API   workboard  ');
    await expect(page.locator('.ticket:visible')).toHaveCount(1);
    await expect(page.locator('#search-count')).toHaveText('1 / 2');
    await expect(card.locator('.ticket-title mark')).toHaveText('API');
    await expect(card.locator('.project-badge mark')).toHaveText('Workboard');
    await capture(page, 'search-results');
    await search.press('Enter');
    await expect(card.locator('.ticket-title')).toBeFocused();
    await expect(card.locator('textarea')).toHaveCount(0);
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await search.fill('[draft]');
    await expect(card.locator('.ticket-title mark')).toHaveText('[draft]');
    await search.fill('<img src=x>');
    await expect(card).toBeVisible();
    await expect(card.locator('.ticket-title img')).toHaveCount(0);
    await page.locator('#clear-search').click();
    await expect(search).toBeFocused();
    await expect(card.locator('mark')).toHaveCount(0);
    await choose(page.locator('#project-filter'), projectId);
    await search.fill('000000000011');
    await expect(card).toBeVisible();
    await page.locator('#clear-search').click();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);
    await search.fill('no such ticket');
    await expect(page.locator('#search-count')).toHaveText('0 / 1');
    await search.press('Enter');
    await expect(search).toBeFocused();
    await capture(page, 'search-empty');
    await search.press('Escape');
    await expect(card).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await search.fill('API workboard');
    await expect(page.locator('#search-count')).toHaveText('1 / 1');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await capture(page, 'search-mobile');
});

test('deletes empty projects with confirmation, handles failures, and protects assigned projects', async t => {
    const { page, state } = await workspace(t);
    await choose(page.locator('#project-filter'), otherProjectId);
    await chooseWorkspace(page, '#manage-projects');
    await expect(page.locator('#delete-project')).toBeHidden();
    await chooseManagedProject(page, projectId);
    await expect(page.locator('#delete-project')).toBeDisabled();
    await expect(page.locator('#project-delete-note')).toBeVisible();
    await chooseManagedProject(page, otherProjectId);
    await expect(page.locator('#delete-project')).toBeEnabled();
    await page.locator('#delete-project').click();
    await expect(page.locator('#delete-title')).toHaveText('Delete project?');
    await expect(page.locator('#delete-description')).toContainText('Another project');
    await capture(page, 'delete-project');
    await page.locator('#cancel-delete').click();
    assert.equal(state.writes.length, 0);
    state.projectDeleteFailure = 409;
    await page.locator('#delete-project').click();
    await page.locator('#confirm-delete').click();
    await expect(page.locator('#project-feedback')).toHaveText('HTTP 409: Project has assigned tickets.');
    await expect(projectRow(page, otherProjectId)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#project-name')).toHaveValue('Another project');
    await expect(page.locator('#delete-project')).toBeEnabled();
    state.projectDeleteFailure = 500;
    await page.locator('#delete-project').click();
    await page.locator('#confirm-delete').click();
    await expect(page.locator('#project-feedback')).toContainText('HTTP 500:');
    await expect(projectRow(page, otherProjectId)).toHaveAttribute('aria-pressed', 'true');
    state.projects = state.projects.filter(project => project.id !== otherProjectId);
    await page.locator('#delete-project').click();
    await page.locator('#confirm-delete').click();
    await expect(page.locator('#project-feedback')).toHaveText('HTTP 404: Project not found.');
    state.projects.push({ id: otherProjectId, name: 'Another project' });
    state.projectDeleteFailure = null;
    await page.locator('#delete-project').click();
    await page.locator('#confirm-delete').click();
    await expect(page.locator('#save-snackbar:popover-open')).toHaveText('Project deleted.');
    await expect(page.locator('#project-directory [aria-pressed=true]')).toHaveCount(0);
    await expect(page.locator('#delete-project')).toBeHidden();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', 'all');
    await expect(page.locator('#project-filter .picker-option[data-value="' + otherProjectId + '"]')).toHaveCount(0);
    assert.equal(state.projects.some(project => project.id === otherProjectId), false);
});

test('remembers dropdown selections independently across reloads and resets them deliberately', async t => {
    const { page } = await workspace(t);
    await choose(page.locator('#project-filter'), projectId);
    await openLaneCreation(page, 'TODO');
    await choose(page.locator('#new-ticket-project'), otherProjectId);
    await page.locator('#cancel-new-ticket').click();
    await openLaneCreation(page, 'DOING');
    await choose(page.locator('#new-ticket-project'), '');
    await page.locator('#cancel-new-ticket').click();
    await chooseWorkspace(page, '#manage-projects');
    await chooseManagedProject(page, otherProjectId);
    await chooseWorkspace(page, '#show-board');
    await page.reload();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);
    await expectLaneProject(page, 'TODO', otherProjectId);
    await expectLaneProject(page, 'DOING', '');
    await expectLaneProject(page, 'DONE', projectId);
    await chooseWorkspace(page, '#manage-projects');
    await expect(projectRow(page, otherProjectId)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#project-name')).toHaveValue('Another project');
    await chooseWorkspace(page, '#show-board');
    await page.locator('#clear-filters').click();
    await page.reload();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', 'all');
    for (const status of ['TODO', 'DOING', 'DONE']) {
        await expectLaneProject(page, status, '');
    }
});

test('drops deleted project preferences and keeps ticket assignments authoritative', async t => {
    const { page, state } = await workspace(t);
    await page.evaluate(({ project, other, ticket }) => {
        localStorage.setItem('workboard.dropdowns.v1.user-1', JSON.stringify({
            filter: other, managed: other,
            create: { TODO: other, DOING: project, DONE: '' },
            tickets: { [ticket]: other }
        }));
    }, { project: projectId, other: otherProjectId, ticket: assignedId });
    state.projects = state.projects.filter(project => project.id !== otherProjectId);
    await page.reload();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', 'all');
    await expect(page.locator('#project-directory [aria-pressed=true]')).toHaveCount(0);
    await expectLaneProject(page, 'TODO', '');
    await expectLaneProject(page, 'DOING', projectId);
    await expect(page.locator(`[data-ticket-id="${assignedId}"] .ticket-project-select`)).toHaveJSProperty('value', projectId);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('workboard.dropdowns.v1.user-1')));
    assert.equal(stored.filter, 'all');
    assert.equal(stored.managed, '');
    assert.equal(stored.create.TODO, '');
});

test('preserves dropdown preferences through a temporary project catalog failure', async t => {
    const { page, state } = await workspace(t);
    await choose(page.locator('#project-filter'), otherProjectId);
    await openLaneCreation(page, 'DOING');
    await choose(page.locator('#new-ticket-project'), projectId);
    await page.locator('#cancel-new-ticket').click();
    const before = await page.evaluate(() => localStorage.getItem('workboard.dropdowns.v1.user-1'));
    state.projectsUnavailable = true;
    await page.reload();
    await expect(page.locator('#project-notice')).toBeVisible();
    assert.equal(await page.evaluate(() => localStorage.getItem('workboard.dropdowns.v1.user-1')), before);
    state.projectsUnavailable = false;
    await page.locator('#refresh').click();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', otherProjectId);
    await expectLaneProject(page, 'DOING', projectId);
});

test('recovers from malformed dropdown preferences and works when storage is blocked', async t => {
    const { page } = await workspace(t);
    await page.evaluate(() => localStorage.setItem('workboard.dropdowns.v1.user-1', '{invalid'));
    await page.reload();
    await expect(page.locator('#refresh')).toBeEnabled();
    await choose(page.locator('#project-filter'), projectId);
    await page.reload();
    await expect(page.locator('#refresh')).toBeEnabled();
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);
    const unavailable = await workspace(t, { storageUnavailable: true });
    await choose(unavailable.page.locator('#project-filter'), projectId);
    await expect(unavailable.page.locator('.ticket:visible')).toHaveCount(1);
    await openLaneCreation(unavailable.page, 'TODO');
    await choose(unavailable.page.locator('#new-ticket-project'), otherProjectId);
    await expect(unavailable.page.locator('#new-ticket-project')).toHaveJSProperty('value', otherProjectId);
});


test('links to all legal pages from the landing footer, signup form and account menu', async t => {
    const { page } = await workspace(t, { state: { authenticated: false } });
    for (const href of Object.keys(legalPages)) {
        await expect(page.locator(`#landing footer a[href="${href}"]`)).toBeVisible();
    }
    await page.locator('#landing-start').click();
    for (const href of Object.keys(legalPages)) {
        const link = page.locator(`#auth-form a[href="${href}"]`);
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
    }

    const { page: signedIn } = await workspace(t);
    await signedIn.getByRole('button', { name: 'Account menu' }).click();
    for (const href of Object.keys(legalPages)) {
        await expect(signedIn.locator(`#account-menu a[href="${href}"]`)).toBeVisible();
    }
});

test('legal pages fit a phone and work without JavaScript or API requests', async t => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
    t.after(() => context.close());
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => {
        if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
    });
    for (const [href, title] of Object.entries(legalPages)) {
        await page.goto(origin + '/' + href);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(page.locator('nav a[aria-current="page"]')).toHaveAttribute('href', href);
        await expect(page.locator('a[href="./"]').first()).toBeVisible();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, href);
    }
    assert.deepEqual(requests, []);
});

test('moves, times and resets demo tickets without accessing private resources', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false } });
    await page.locator('#landing .demo-link').click();
    const demo = page.locator('#demo-content');
    const card = demo.locator('.demo-card').filter({ hasText: 'Design onboarding flow' });
    const move = card.getByRole('button', { name: 'Move Design onboarding flow to In progress' });
    await move.click();
    await expect(card).toBeVisible();
    await expect(move).toHaveCount(0);

    const title = 'Review the release notes';
    await page.locator('#demo-add').click();
    await checkRadioGroup(page.locator('#demo-projects'));
    await checkRadioGroup(page.locator('#demo-status'));
    await page.locator('#demo-title').fill(title);
    await page.locator('#demo-minutes').fill('75');
    await page.locator('#demo-editor').getByRole('button', { name: 'Save ticket' }).click();
    await expect(demo).toContainText(title);
    await page.locator('[data-preview="timesheets"]').click();
    await expect(demo).toContainText('1h 15m');
    await page.locator('[data-preview="statistics"]').click();
    await expect(demo).toContainText('Time by project');
    await expect(demo).toContainText('7h logged');

    await page.locator('#demo-reset').click();
    await expect(page.locator('[data-preview="board"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(move).toBeVisible();
    await expect(demo).not.toContainText(title);
    assert.deepEqual(state.requests.map(({ method, resource, id }) => [method, resource, id]), [['GET', 'auth', 'me']]);
});

test('follows a moved sample ticket on a phone and keeps demo changes out of storage', async t => {
    const { page, state } = await workspace(t, {
        context: { viewport: { width: 320, height: 740 }, reducedMotion: 'reduce' },
        state: { authenticated: false }
    });
    const demo = page.locator('#demo');
    const ticket = demo.getByRole('button', { name: 'Design onboarding flow', exact: true });
    const progress = demo.locator('.demo-stages').getByRole('button', { name: /In progress/ });
    await demo.getByRole('button', { name: 'Move Design onboarding flow to In progress' }).click();
    await expect(progress).toHaveAttribute('aria-pressed', 'true');
    await expect(ticket).toBeVisible();
    await demo.locator('.demo-stages').getByRole('button', { name: /To do/ }).click();
    await expect(ticket).toBeHidden();
    await page.reload();
    await expect(ticket).toBeVisible();
    await expect(progress).toHaveAttribute('aria-pressed', 'false');
    assert.equal(state.requests.every(request => request.resource === 'auth' && request.id === 'me'), true);
});

test('dismisses the authentication dialog and restores focus without loading private data', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false } });
    const login = page.locator('#landing-login');
    const start = page.locator('#landing-start');
    const dialog = page.locator('#auth-panel');
    await start.click();
    await expect(page.getByRole('dialog', { name: 'Create your account' })).toBeVisible();
    await page.locator('#auth-password').fill('unsaved password');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(start).toBeFocused();
    await expect(page.locator('#auth-password')).toHaveValue('');

    await login.click();
    await expect(page.getByRole('dialog', { name: 'Log in to Workboard' })).toBeVisible();
    await expect(page.locator('#auth-password')).toHaveAttribute('autocomplete', 'current-password');
    await page.locator('#auth-close').click();
    await expect(dialog).toBeHidden();
    await expect(login).toBeFocused();
    assert.deepEqual(state.requests.map(({ resource, id }) => [resource, id]), [['auth', 'me']]);
});

test('checks the session before loading private resources and logs in with CSRF headers', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false } });
    await expect(page.locator('#workspace')).toBeHidden();
    await expect(page.locator('#workspace-rail')).toBeHidden();
    assert.deepEqual(state.requests.map(request => request.resource), ['auth']);
    await page.evaluate(async () => {
        const image = new Image();
        image.src = 'meadow.webp';
        await image.decode();
    });
    await capture(page, 'landing-desktop');
    await page.locator('#landing-login').click();
    await expect(page.locator('#auth-email')).toBeFocused();
    await capture(page, 'auth-desktop-login');
    await page.locator('#auth-email').fill('alex@example.com');
    await page.locator('#auth-password').fill('my example password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#workspace')).toBeVisible();
    await expect(page.locator('#feedback')).toHaveText('Tickets refreshed.');
    await expect(page.locator('#account-email')).toHaveText('alex@example.com');
    await expect(page.locator('#landing')).toBeHidden();
    await expect(page.getByRole('main')).toHaveCSS('background-color', 'rgb(232, 237, 245)');
    assert.equal(state.authWrites[0].id, 'login');
    assert.equal(state.authWrites[0].headers.origin, origin);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => /token|session|password/i.test(key))), false);
});

test('registers from the landing page, applies password requirements and opens the requested view after login', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false }, hash: '#projects' });
    await page.locator('#landing-start').click();
    await expect(page.locator('#auth-title')).toHaveText('Create your account');
    await expect(page.locator('#auth-password')).toHaveAttribute('autocomplete', 'new-password');
    await page.locator('#auth-email').fill('new@example.com');
    await page.locator('#auth-password').fill('short');
    await page.locator('#auth-submit').click();
    assert.equal(state.authWrites.length, 0);
    await page.locator('#auth-password').fill('my new example password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#projects-view')).toBeVisible();
    await expect(page).toHaveURL(/#projects$/);
    assert.deepEqual(state.authWrites.map(write => write.id), ['register', 'login']);
});

test('keeps failed login and duplicate registration on the authentication form', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false, loginFailure: 'Invalid email or password.' } });
    await page.locator('#landing-login').click();
    await page.locator('#auth-email').fill('alex@example.com');
    await page.locator('#auth-password').fill('incorrect password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-feedback')).toContainText('Invalid email or password.');
    await expect(page.locator('#workspace')).toBeHidden();
    await expect(page.locator('#auth-password')).toHaveValue('');
    await expect(page.locator('#auth-submit')).toBeEnabled();
    await page.locator('#auth-switch').click();
    state.registrationFailure = 'Email is already registered.';
    await page.locator('#auth-password').fill('my example password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-feedback')).toContainText('Email is already registered.');
    assert.deepEqual(state.authWrites.map(write => write.id), ['login', 'register']);
});

test('does not repeat registration when the subsequent login fails', async t => {
    const { page, state } = await workspace(t, { state: { authenticated: false, loginFailure: 'Login temporarily unavailable.' } });
    await page.locator('#landing-start').click();
    await page.locator('#auth-email').fill('new@example.com');
    await page.locator('#auth-password').fill('my example password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-feedback')).toContainText('Your account was created. Log in to continue.');
    await expect(page.locator('#auth-submit')).toHaveText('Log in');
    state.loginFailure = null;
    await page.locator('#auth-password').fill('my example password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#workspace')).toBeVisible();
    assert.deepEqual(state.authWrites.map(write => write.id), ['register', 'login', 'login']);
});

test('clears private data and closes dialogs when a board request returns 401', async t => {
    const { page, state } = await workspace(t);
    await chooseWorkspace(page, '#manage-projects');
    await expect(page.locator('#projects-view')).toBeVisible();
    await chooseManagedProject(page, '');
    state.authenticated = false;
    await page.locator('#project-name').fill('Expired session');
    await page.locator('#save-project').click();
    await expect(page.locator('#auth-feedback')).toHaveText('Your session has expired. Log in again to continue.');
    await expect(page.locator('#workspace')).toBeHidden();
    await expect(page.locator('#projects-view')).not.toBeVisible();
    await expect(page.locator('.ticket')).toHaveCount(0);
    await expect(page.locator('#account-email')).toHaveText('');
    await expect(page.locator('#auth-email')).toBeFocused();
});

test('logs out and preserves the board when logout fails', async t => {
    const { page, state } = await workspace(t, { state: { logoutFailure: true } });
    await expect(page.getByRole('button', { name: 'Log out' })).toBeHidden();
    const account = page.getByRole('button', { name: 'Account menu' });
    await account.press('Enter');
    const logout = page.getByRole('button', { name: 'Log out' });
    await expect(logout).toBeFocused();
    await expect(page.locator('#account-email')).toHaveText('alex@example.com');
    await capture(page, 'workboard-account-menu');
    await page.keyboard.press('Escape');
    await expect(logout).toBeHidden();
    await expect(account).toBeFocused();
    await account.click();
    await logout.click();
    await expect(page.locator('#account-feedback')).toContainText('Could not log out.');
    await expect(page.locator('#workspace')).toBeVisible();
    await expect(page.locator('#logout')).toBeEnabled();
    state.logoutFailure = false;
    await page.locator('#logout').click();
    await expect(page.locator('#landing')).toBeVisible();
    await expect(page.locator('#auth-panel')).toBeHidden();
    await expect(page.locator('#workspace')).toBeHidden();
    assert.equal(state.authenticated, false);
    assert.equal(state.authWrites.at(-1).id, 'logout');
});

test('account deletion requires confirmation and supports cancellation on a phone', async t => {
    const { page, state } = await workspace(t, { context: { viewport: { width: 320, height: 640 } } });
    const account = page.getByRole('button', { name: 'Account menu' });
    const dialog = page.getByRole('dialog', { name: 'Delete account?' });
    for (const key of ['Enter', 'Escape']) {
        await account.click();
        await page.locator('#delete-account').click();
        await expect(dialog).toContainText(state.user.email);
        await expect(dialog).toContainText('projects, tickets and time entries');
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
        await expect(dialog.getByRole('button', { name: 'Delete account' })).toBeInViewport({ ratio: 1 });
        await capture(page, 'workboard-delete-account-phone');
        await page.keyboard.press(key);
        await expect(dialog).toBeHidden();
        await expect(account).toBeFocused();
    }
    assert.deepEqual(state.authWrites, []);
    await expect(page.locator('#workspace')).toBeVisible();
});

test('account deletion allows retry and clears only the deleted account after success', async t => {
    const { page, state } = await workspace(t, { state: { deleteAccountFailure: true } });
    await page.evaluate(() => {
        localStorage.setItem('workboard.ticket-url.v1.user-1.project', 'https://example.com/');
        localStorage.setItem('workboard.ticket-url.v1.user-10.project', 'https://other.example.com/');
    });
    await page.locator('#account-trigger').click();
    await page.locator('#delete-account').click();
    await capture(page, 'workboard-delete-account');
    const confirm = page.locator('#confirm-delete-account');
    await confirm.click();
    await expect(page.locator('#delete-account-feedback')).toContainText('Deletion unavailable.');
    await expect(page.locator('#cancel-delete-account')).toBeFocused();
    await expect(page.locator('#workspace')).toBeVisible();
    assert.equal(await page.evaluate(() => localStorage.getItem('workboard.ticket-url.v1.user-1.project')), 'https://example.com/');
    state.deleteAccountFailure = false;
    await confirm.click();
    await expect(page.locator('#landing')).toBeVisible();
    await expect(page.locator('#workspace')).toBeHidden();
    await expect(page.locator('#delete-account-dialog')).toBeHidden();
    await expect(page.locator('#save-snackbar')).toHaveText('Your account has been deleted.');
    assert.equal(await page.evaluate(() => localStorage.getItem('workboard.ticket-url.v1.user-1.project')), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('workboard.ticket-url.v1.user-10.project')), 'https://other.example.com/');
    assert.deepEqual(state.authWrites.map(write => [write.method, write.id]), [['DELETE', 'me'], ['DELETE', 'me']]);
});

test('account deletion stops if the session changed during confirmation', async t => {
    const { page, state } = await workspace(t);
    await page.locator('#account-trigger').click();
    await page.locator('#delete-account').click();
    state.user = { id: 'user-2', email: 'other@example.com' };
    await page.locator('#confirm-delete-account').click();
    await expect(page.locator('#session-message')).toContainText('Nothing was deleted.');
    await expect(page.locator('#workspace')).toBeHidden();
    await page.locator('#retry-session').click();
    await expect(page.locator('#account-email')).toHaveText(state.user.email);
    assert.deepEqual(state.authWrites, []);
});

test('account deletion prevents repeat submissions and handles expiry during the request', async t => {
    const { page, state } = await workspace(t);
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    await page.route('**/api/auth/me', async route => {
        if (route.request().method() === 'DELETE') {
            await pending;
            state.authenticated = false;
        }
        await route.fallback();
    });
    await page.locator('#account-trigger').click();
    await page.locator('#delete-account').click();
    await page.locator('#confirm-delete-account').click();
    await expect(page.locator('#confirm-delete-account')).toBeDisabled();
    await expect(page.locator('#cancel-delete-account')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('#delete-account-dialog')).toBeVisible();
    finish();
    await expect(page.locator('#auth-feedback')).toContainText('Your session has ended.');
    await expect(page.locator('#workspace')).toBeHidden();
    assert.equal(state.authWrites.length, 1);
});

test('retries session restoration without exposing the board on server failure', async t => {
    const { page, state } = await workspace(t, { state: { sessionUnavailable: true } });
    await expect(page.locator('#workspace')).toBeHidden();
    await expect(page.locator('#auth-form')).toBeHidden();
    assert.equal(state.requests.some(request => request.resource !== 'auth'), false);
    state.sessionUnavailable = false;
    await page.locator('#retry-session').click();
    await expect(page.locator('#workspace')).toBeVisible();
    await expect(page.locator('#feedback')).toHaveText('Tickets refreshed.');
});

test('keeps saved dropdown choices separate between accounts', async t => {
    const { page, state } = await workspace(t);
    await choose(page.locator('#project-filter'), projectId);
    state.user = { id: 'user-2', email: 'other@example.com' };
    await page.reload();
    await expect(page.locator('#feedback')).toHaveText('Tickets refreshed.');
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', 'all');
    state.user = { id: 'user-1', email: 'alex@example.com' };
    await page.reload();
    await expect(page.locator('#feedback')).toHaveText('Tickets refreshed.');
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);
});

test('authentication forms fit a narrow screen and ignore board keyboard shortcuts', async t => {
    const { page } = await workspace(t, {
        context: { viewport: { width: 320, height: 740 } },
        state: { authenticated: false }
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await capture(page, 'landing-mobile');
    await page.locator('#landing-login').click();
    await page.keyboard.press('Control+k');
    await page.keyboard.press('Meta+k');
    await expect(page.locator('#auth-email')).toBeFocused();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.locator('#auth-password')).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(page.locator('#auth-password')).toHaveAttribute('type', 'password');
    await capture(page, 'auth-mobile-login');
    await page.locator('#auth-switch').click();
    await expect(page.getByRole('dialog', { name: 'Create your account' })).toBeInViewport();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await capture(page, 'auth-mobile-register');
});

test('creates a ticket from the board toolbar with the active project and chosen status', async t => {
    const { page, state } = await workspace(t, { context: { viewport: { width: 1280, height: 900 } } });
    const shortcut = page.getByRole('group', { name: 'Projects', exact: true })
        .getByRole('button', { name: 'Workboard', exact: true });
    await shortcut.click();
    await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#project-filter')).toHaveJSProperty('value', projectId);

    await page.getByRole('button', { name: 'New ticket', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New ticket', exact: true });
    const title = dialog.getByLabel('Ticket title');
    await expect(title).toBeFocused();
    await expect(dialog.locator('#new-ticket-project')).toHaveJSProperty('value', projectId);
    await dialog.getByRole('button', { name: 'Create ticket' }).click();
    await expect(title).toHaveAccessibleDescription('Ticket title cannot be blank.');
    await expect(title).toBeFocused();
    assert.equal(state.writes.length, 0);
    await title.fill('Follow up on the release');
    await expect(title).not.toHaveAttribute('aria-invalid', 'true');
    await checkRadioGroup(page.locator('#new-ticket-status'));
    await dialog.getByRole('radio', { name: 'In progress' }).check();
    await capture(page, 'quick-ticket-composer');
    await dialog.getByRole('button', { name: 'Create ticket' }).click();
    await expect(dialog).toBeHidden();
    const card = page.locator('[data-status="DOING"] .ticket').filter({ hasText: 'Follow up on the release' });
    await expect(card).toBeVisible();
    await expect(card.locator('.ticket-title')).toBeFocused();
    assert.deepEqual(state.writes.find(write => write.resource === 'tickets' && write.method === 'POST').data,
        { title: 'Follow up on the release', status: 'DOING', projectId });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('group', { name: 'Board status' }).getByRole('button', { name: /^Done,/ }).click();
    await page.getByRole('button', { name: 'New ticket in Done' }).click();
    await expect(dialog.locator('#new-ticket-status input:checked')).toHaveValue('DONE');
    await expect(dialog.locator('#new-ticket-project')).toHaveJSProperty('value', projectId);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
});

test('switches mobile lanes, reveals matching tickets, and follows a moved ticket', async t => {
    const example = [
        ['Review invoice export', 'TODO'],
        ['Check project permissions', 'TODO'],
        ['Triage missing time entries', 'TODO'],
        ['Invoice review', 'DOING'],
        ['Resolve import warnings', 'DOING'],
        ['Month-end reconciliation', 'DONE'],
        ['Fix duplicate activity names', 'DONE']
    ];
    const { page, state } = await workspace(t, {
        context: { viewport: { width: 390, height: 844 } },
        state: {
            projects: [{ id: projectId, name: 'Operations' }, { id: otherProjectId, name: 'Platform' }],
            tickets: example.map(([title, status], index) => ({
                id: '00000000-0000-0000-0000-' + String(index + 11).padStart(12, '0'),
                title, status, projectId: index % 2 ? otherProjectId : projectId,
                blocked: index === 4, blockedNote: index === 4 ? 'Waiting for the sample file' : null, completedAt: null
            }))
        }
    });
    const switcher = page.getByRole('group', { name: 'Board status' });
    await expect(switcher.getByRole('button', { name: 'To do, 3 tickets' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.column:visible')).toHaveCount(1);
    const doing = switcher.getByRole('button', { name: 'In progress, 2 tickets' });
    await doing.click();
    await expect(page.getByRole('button', { name: 'New ticket in In progress' })).toBeVisible();
    await expect(doing).toHaveCSS('background-color', 'rgb(231, 238, 255)');
    await expect.poll(() => page.evaluate(() => {
        const icons = document.querySelectorAll('#open-workspace-drawer .ui-icon, #new-mobile-ticket .ui-icon, #doing-column .move-action .ui-icon');
        return icons.length > 2 && [...icons].every(icon =>
            icon.getAttribute('aria-hidden') === 'true' && icon.querySelector('use').getBBox().width > 0);
    })).toBe(true);
    await capture(page, 'workboard-mobile-status');

    await switcher.getByRole('button', { name: 'In progress, 2 tickets' }).press('ArrowRight');
    await expect(switcher.getByRole('button', { name: 'Done, 2 tickets' })).toBeFocused();
    await expect(switcher.getByRole('button', { name: 'Done, 2 tickets' })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(switcher.getByRole('button', { name: 'Done, 2 tickets' })).toHaveAttribute('aria-pressed', 'true');

    const search = page.getByRole('searchbox', { name: 'Search tickets' });
    await search.fill('invoice');
    await expect(switcher.getByRole('button', { name: 'To do, 1 ticket' })).toHaveAttribute('aria-pressed', 'true');
    await expect(switcher.getByRole('button', { name: 'In progress, 1 ticket' })).toBeVisible();
    await search.press('Enter');
    const ticket = page.locator('.ticket', { hasText: 'Review invoice export' });
    await expect(ticket.locator('.ticket-title')).toBeFocused();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(switcher.getByRole('button', { name: 'Done, 2 tickets' })).toHaveAttribute('aria-pressed', 'true');
    await switcher.getByRole('button', { name: 'To do, 3 tickets' }).click();

    await ticket.getByRole('button', { name: /^Start ticket/ }).click();
    await expect(switcher.getByRole('button', { name: 'In progress, 3 tickets' })).toHaveAttribute('aria-pressed', 'true');
    await expect(ticket.locator('.ticket-menu-trigger')).toBeFocused();
    assert.equal(state.writes.at(-1).data.status, 'DOING');

    for (let index = 0; index < 8; index++) {
        state.tickets.push({
            id: '00000000-0000-0000-0000-' + String(index + 40).padStart(12, '0'),
            title: 'Check imported batch ' + (index + 1), status: 'DOING', projectId
        });
    }
    await page.locator('#refresh').click();
    await expect(switcher.getByRole('button', { name: 'In progress, 11 tickets' })).toBeVisible();
    const activeLane = page.getByRole('region', { name: 'In progress tickets' });
    await activeLane.evaluate(node => { node.scrollTop = node.scrollHeight; });
    assert.ok(await activeLane.evaluate(node => node.scrollTop > 0));
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    const navigation = await page.locator('#board-status-nav').boundingBox();
    const contextBar = await page.locator('.board-context').boundingBox();
    assert.ok(Math.abs(navigation.y - contextBar.y - contextBar.height) <= 1);

    await page.setViewportSize({ width: 1440, height: 900 });
    const todoLane = page.getByRole('region', { name: 'To do tickets' });
    await activeLane.evaluate(node => { node.scrollTop = node.scrollHeight; });
    assert.ok(await activeLane.evaluate(node => node.scrollTop > 0));
    assert.equal(await todoLane.evaluate(node => node.scrollTop), 0);
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    const lastTicket = activeLane.locator('.ticket-menu-trigger').last();
    await lastTicket.click();
    const lastMenu = activeLane.locator('.ticket-menu-items:popover-open');
    await expect(lastMenu.getByRole('button', { name: 'Log time', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lastMenu).toHaveCount(0);

    state.tickets = state.tickets.slice(0, example.length);
    await page.locator('#refresh').click();
    await expect(page.locator('.ticket')).toHaveCount(example.length);
    await expect(page.locator('.column:visible')).toHaveCount(3);
    await expect(page.locator('#board')).toHaveCSS('column-gap', 'normal');
    for (const column of await page.locator('.column:visible').all()) {
        await expect(column).toHaveCSS('padding', '14px');
        await expect(column.locator('.cards')).toHaveCSS('gap', '14px');
        await expect(column.getByRole('heading', { level: 2 })).toHaveCSS('padding', '14px');
        await expect(column).toHaveCSS('background-color', 'rgb(242, 245, 250)');
        await expect(column).toHaveCSS('background-image', 'none');
        await expect(column).toHaveCSS('border-top-width', '0px');
        await expect(column.getByRole('heading', { level: 2 })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
        const heading = column.getByRole('heading', { level: 2 });
        await expect(heading.locator('svg')).toHaveCount(0);
        await expect(heading.locator('.lane-indicator')).toBeVisible();
    }
    await expect(switcher).toBeHidden();
    await capture(page, 'workboard-desktop-board');
});

test('uses brief workspace motion and respects reduced motion', async t => {
    const { page } = await workspace(t, {
        context: { viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' }
    });
    const board = page.locator('#board');
    const ticket = board.locator('.ticket').first();
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    const search = page.getByRole('button', { name: 'Search Workboard', exact: true });
    const paletteField = palette.locator('.palette-search-field');

    await expect(board).toHaveCSS('animation-name', 'workspace-reveal');
    await ticket.hover();
    await expect(ticket).toHaveCSS('translate', '0px -1px');
    await search.hover();
    assert.equal(await search.evaluate(node => getComputedStyle(node, '::after').animationName), 'palette-border-sweep');
    await search.click();
    await expect(palette).toBeVisible();
    await expect(palette).toHaveCSS('animation-name', 'workspace-reveal');
    await paletteField.hover();
    assert.equal(await paletteField.evaluate(node => getComputedStyle(node, '::after').animationName), 'palette-border-sweep');
    await page.keyboard.press('Escape');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(board).toHaveCSS('animation-name', 'none');
    await ticket.hover();
    await expect(ticket).toHaveCSS('translate', 'none');
    await search.hover();
    await expect(search).toHaveCSS('border-top-color', 'rgb(255, 165, 92)');
    assert.equal(await search.evaluate(node => getComputedStyle(node, '::after').animationName), 'none');
    await capture(page, 'navbar-search-hover');
    await search.click();
    await expect(palette).toBeVisible();
    await expect(palette).toHaveCSS('animation-name', 'none');
    await paletteField.hover();
    await expect(paletteField).toHaveCSS('border-top-color', 'rgb(164, 76, 31)');
    assert.equal(await paletteField.evaluate(node => getComputedStyle(node, '::after').animationName), 'none');
    await capture(page, 'palette-input-hover');
});

test('uses the full desktop workspace and opens older tickets through the command palette', async t => {
    const historicalId = '00000000-0000-0000-0000-000000000033';
    const { page } = await workspace(t, {
        context: { viewport: { width: 1920, height: 1080 } },
        platform: 'MacIntel',
        state: { historicalTickets: [{ id: historicalId, title: 'Archived migration', status: 'DONE',
            externalTicketNumber: 'ARCH-123', projectId }] }
    });
    const main = await page.locator('main').boundingBox();
    const board = await page.locator('#board').boundingBox();
    assert.ok(main.width >= 1900);
    assert.ok(board.x + board.width >= 1875);
    await expect(page.locator('[data-ticket-id="' + historicalId + '"]')).toHaveCount(0);

    await expect(page.getByRole('button', { name: 'Search Workboard', exact: true })).toHaveAttribute('aria-keyshortcuts', 'Meta+K');
    await page.keyboard.press('Meta+k');
    const finder = page.getByRole('dialog', { name: 'Command palette' });
    await expect(finder.getByLabel('Search Workboard')).toBeFocused();
    await finder.getByLabel('Search Workboard').fill('arch-123');
    const result = finder.getByRole('button', { name: 'Archived migration, ARCH-123, Done, Time history' });
    await expect(result).toBeVisible();
    await capture(page, 'command-palette-ticket');
    const logTime = finder.getByRole('button', { name: 'Log time for ARCH-123' });
    await expect(logTime.locator('use[href$="#log-time"]')).toHaveCount(1);
    await expect(logTime).toHaveAttribute('title', 'Log time for ARCH-123');
    await logTime.click();
    await expect(page.getByRole('dialog', { name: 'New time entry' })).toBeVisible();
    await page.keyboard.press('Meta+k');
    await expect(page.getByRole('textbox', { name: 'Activity title' })).toBeFocused();
    await expect(page.locator('#entry-selected-ticket-title')).toHaveText('ARCH-123 · Archived migration · Done');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(logTime).toBeFocused();
    await result.click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await expect(history.getByRole('heading', { name: 'Archived migration' })).toBeVisible();
    await expect(history.getByText('ARCH-123', { exact: true })).toBeVisible();
    await history.getByRole('button', { name: 'Back to results' }).click();
    await expect(result).toBeFocused();
    await finder.getByRole('button', { name: 'Close command palette' }).click();

    await chooseWorkspace(page, '#manage-projects');
    await chooseManagedProject(page, projectId);
    await page.getByRole('button', { name: 'View timesheets' }).click();
    await expect(page.locator('#time-project-filter')).toHaveJSProperty('value', projectId);
    await expect(page.getByRole('heading', { name: 'Timesheets', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await expect(page.locator('select, input[type=date], input[type=time], input[type=datetime-local]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Choose date range' }).click();
    const from = page.getByLabel('From', { exact: true });
    const dateTrigger = page.getByRole('button', { name: 'Open calendar for from' });
    await from.fill('2026-09-15');
    await dateTrigger.click();
    const datePicker = page.getByRole('dialog', { name: 'From calendar' });
    const selected = datePicker.locator('[data-date="2026-09-15"]');
    await expect(selected).toBeFocused();
    const popup = await datePicker.boundingBox();
    assert.ok(popup.x >= 0 && popup.x + popup.width <= 320);
    await capture(page, 'custom-date-picker-mobile');
    await selected.press('ArrowRight');
    await expect(datePicker.locator('[data-date="2026-09-16"]')).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect(datePicker.locator('[data-date="2026-10-16"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(from).toHaveValue('2026-10-16');
    await expect(dateTrigger).toBeFocused();
});

test('renames an older Done ticket from Timesheets without changing its activity or project', async t => {
    const historicalId = '00000000-0000-0000-0000-000000000033';
    const { page, state } = await workspace(t, {
        now: '2026-02-04T12:00:00Z',
        context: { timezoneId: 'UTC' },
        state: {
            historicalTickets: [{ id: historicalId, title: 'Archived migration', status: 'DONE',
                blocked: false, blockedNote: null, externalTicketNumber: 'ARCH-123', projectId }],
            timeEntries: [{ id: 'migration-log', projectId, ticketId: historicalId,
                activityTitle: 'Investigated the migration', startTime: '2026-02-03T09:00:00Z', endTime: '2026-02-03T10:00:00Z' }]
        }
    });
    await chooseWorkspace(page, '#show-timesheets');
    const openHistory = page.getByRole('button', { name: 'Ticket history for entry: Investigated the migration' });
    await openHistory.click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await history.getByRole('button', { name: 'Edit ticket', exact: true }).click();
    const title = history.getByRole('textbox', { name: 'Ticket title', exact: true });
    await expect(title).toBeFocused();
    await title.fill('Historical migration review');
    await title.press('Control+Enter');
    await expect(history.getByRole('heading', { name: 'Historical migration review' })).toBeVisible();
    await expect(page.locator('#save-snackbar:popover-open')).toHaveText('Ticket saved.');
    assert.deepEqual(state.writes, [{ resource: 'tickets', id: historicalId, method: 'PUT',
        data: { title: 'Historical migration review', status: 'DONE', blocked: false, blockedNote: null, projectId } }]);
    await expect(history.getByText('Investigated the migration', { exact: true })).toBeVisible();
    await history.getByRole('button', { name: 'Close time history' }).click();
    await expect(openHistory).toBeFocused();
    await page.getByRole('button', { name: 'Search Workboard', exact: true }).click();
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await palette.getByLabel('Search Workboard').fill('ARCH-123');
    await expect(palette.getByRole('button', { name: 'Historical migration review, ARCH-123, Done, Time history' })).toBeVisible();
});

test('edits ticket status and blocking from a mobile calendar entry, then returns to the unsaved draft', async t => {
    const { page, state } = await workspace(t, {
        now: '2026-02-04T12:00:00Z',
        context: { timezoneId: 'UTC', viewport: { width: 390, height: 844 } },
        state: {
            timeEntries: [{ id: 'calendar-log', projectId, ticketId: assignedId, version: 0,
                activityTitle: 'Investigate report', startTime: '2026-02-04T09:00:00Z', endTime: '2026-02-04T10:00:00Z' }]
        }
    });
    await chooseWorkspace(page, '#show-calendar');
    await page.getByRole('button', { name: /Edit calendar entry: Investigate report/ }).click();
    const editor = page.getByRole('dialog', { name: 'Edit time entry' });
    await editor.getByRole('textbox', { name: 'Activity title' }).fill('Unsaved activity draft');
    const editTicket = editor.getByRole('button', { name: 'Edit ticket', exact: true });
    await editTicket.click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await checkRadioGroup(page.locator('#history-ticket-status'));
    await history.getByRole('radio', { name: 'In progress' }).check();
    await history.getByRole('button', { name: 'Blocked', exact: true }).click();
    await history.getByRole('button', { name: 'Save ticket', exact: true }).click();
    await expect(history.getByText('Enter a blocking reason.')).toBeVisible();
    assert.equal(state.writes.length, 0);
    await history.getByRole('textbox', { name: 'Blocking reason' }).fill('Waiting on approval');
    await history.getByRole('button', { name: 'Save ticket', exact: true }).click();
    await expect(history.getByText('Blocked · Waiting on approval')).toBeVisible();
    await expect(history.locator('#ticket-time-status')).toHaveText('In progress');
    await history.getByRole('button', { name: 'Close time history' }).click();
    await expect(editTicket).toBeFocused();
    await expect(editor.getByRole('textbox', { name: 'Activity title' })).toHaveValue('Unsaved activity draft');
    await expect(editor.locator('#entry-selected-ticket-title')).toContainText('In progress');
    assert.equal(state.writes.length, 1);
    assert.equal(state.writes[0].resource, 'tickets');
});

test('opens Calendar and Timesheets actions by right click or keyboard and confirms deletion', async t => {
    const { page, state } = await workspace(t, {
        now: '2026-02-04T12:00:00Z',
        context: { timezoneId: 'UTC', viewport: { width: 1440, height: 900 } },
        state: {
            timeEntries: [{ id: 'report-log', projectId, ticketId: assignedId, version: 3,
                activityTitle: 'Investigate report', startTime: '2026-02-04T09:00:00Z', endTime: '2026-02-04T10:00:00Z' }]
        }
    });
    await chooseWorkspace(page, '#show-calendar');
    const event = page.getByRole('button', { name: /Edit calendar entry: Investigate report/ });
    await event.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: 'Actions for Investigate report' });
    await expect(menu.getByRole('menuitem', { name: 'Edit entry' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Duplicate entry' })).toBeFocused();
    await page.keyboard.press('Enter');
    const copy = page.getByRole('dialog', { name: 'Duplicate time entry' });
    await expect(copy.getByRole('textbox', { name: 'Activity title' })).toHaveValue('Investigate report');
    await copy.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
    await expect(copy).toBeHidden();
    assert.equal(state.writes.length, 0);

    await event.press('Shift+F10');
    await menu.getByRole('menuitem', { name: 'Ticket history' }).click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await expect(history.getByRole('heading', { name: 'Assigned task' })).toBeVisible();
    await history.getByRole('button', { name: 'Close time history' }).click();
    await expect(event).toBeFocused();

    await chooseWorkspace(page, '#show-timesheets');
    const rowEdit = page.getByRole('button', { name: 'Edit time entry: Investigate report' });
    await rowEdit.press('Shift+F10');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(rowEdit).toBeFocused();
    await page.locator('#time-entries [data-entry-id=report-log] .time-entry-title').click({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Delete entry' }).click();
    const confirm = page.getByRole('dialog', { name: 'Delete time entry?' });
    await expect(confirm).toBeVisible();
    assert.equal(state.writes.length, 0);
    await confirm.getByRole('button', { name: 'Delete time entry', exact: true }).click();
    await expect(rowEdit).toBeHidden();
    assert.equal(state.timeEntries.length, 0);
    assert.deepEqual(state.writes.map(({ resource, id, method }) => ({ resource, id, method })),
        [{ resource: 'time-entries', id: 'report-log', method: 'DELETE' }]);
});

test('right-clicks a board ticket to rename it using the existing actions panel', async t => {
    const { page, state } = await workspace(t);
    const card = page.locator('[data-ticket-id="' + assignedId + '"]');
    await card.getByRole('button', { name: /Edit title of ticket/ }).click({ button: 'right' });
    const rename = card.getByRole('button', { name: 'Rename ticket', exact: true });
    await expect(rename).toBeFocused();
    await rename.click();
    const editor = card.locator('textarea[name="title"]');
    await editor.fill('');
    await card.getByRole('button', { name: /Save title for ticket/ }).click();
    await expect(editor).toHaveAccessibleDescription(/Ticket title cannot be blank/);
    await expect(editor).toBeFocused();
    await editor.fill('Renamed from context menu');
    await card.getByRole('button', { name: /Save title for ticket/ }).click();
    await expect(card).toContainText('Renamed from context menu');
    assert.equal(state.tickets.find(ticket => ticket.id === assignedId).title, 'Renamed from context menu');
});

test('picks a day, previews logged time, and saves an entry using a dragged slot', async t => {
    const { page, state } = await workspace(t, {
        now: '2026-02-04T09:00:00Z',
        context: { timezoneId: 'UTC', viewport: { width: 1440, height: 900 } },
        state: { timeEntries: [
            { id: 'first-day', projectId, activityTitle: 'First day meeting',
                startTime: '2026-02-04T09:00:00Z', endTime: '2026-02-04T10:00:00Z' },
            { id: 'second-day', projectId: otherProjectId, activityTitle: 'Other project meeting',
                startTime: '2026-02-05T09:00:00Z', endTime: '2026-02-05T10:00:00Z' }
        ] }
    });
    await chooseWorkspace(page, '#show-timesheets');
    await page.getByRole('button', { name: 'New entry', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'New time entry' });
    const timeline = editor.getByRole('region', { name: 'Visible time entries for the selected day' });
    await expect(timeline.getByText('First day meeting')).toBeVisible();
    const exactTimes = editor.locator('#entry-exact-times');
    await expect(exactTimes).not.toHaveAttribute('open', '');
    await editor.getByRole('button', { name: 'Next day' }).click();
    await expect(editor.getByRole('textbox', { name: 'Choose day', exact: true })).toHaveValue('2026-02-05');
    await expect(timeline.getByText('Other project meeting')).toBeVisible();
    await expect(timeline.getByText('First day meeting')).toHaveCount(0);
    await expect(timeline).toHaveAttribute('aria-busy', 'false');
    await capture(page, 'entry-planner-desktop');

    const column = await timeline.locator('.calendar-timed-day').boundingBox();
    const x = column.x + column.width / 2;
    await page.mouse.move(x, column.y + (10.5 + 0.1) / 24 * column.height);
    await page.mouse.down();
    await page.mouse.move(x, column.y + (11 + 0.1) / 24 * column.height, { steps: 6 });
    await page.mouse.up();
    await editor.getByText('Exact dates and times', { exact: true }).click();
    await expect(editor.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue('2026-02-05');
    await expect(editor.getByRole('textbox', { name: 'Start time', exact: true })).toHaveValue('10:30');
    await expect(editor.getByRole('textbox', { name: 'End time', exact: true })).toHaveValue('11:15');
    assert.equal(state.writes.length, 0);

    await editor.getByRole('textbox', { name: 'Activity title' }).fill('Planned work');
    await choose(editor.locator('#entry-project'), projectId);
    await editor.getByRole('button', { name: 'Save entry' }).click();
    await expect(editor).toBeHidden();
    const snackbar = page.locator('#save-snackbar:popover-open');
    await expect(snackbar).toHaveText('Time entry saved.');
    await expect(snackbar).toHaveCSS('position', 'fixed');
    await expect(page.locator('#timesheets-feedback')).toBeEmpty();
    assert.deepEqual(state.writes[0].data, { projectId, activityTitle: 'Planned work', description: null,
        startTime: '2026-02-05T10:30:00.000Z', endTime: '2026-02-05T11:15:00.000Z' });
});

test('clears only the Timesheets project filter and associates entry errors with their fields', async t => {
    const { page, state } = await workspace(t, {
        now: '2026-02-04T12:00:00Z',
        context: { timezoneId: 'UTC', viewport: { width: 1440, height: 900 } },
        state: { timeEntries: [{ id: 'report-log', projectId, ticketId: null,
            activityTitle: 'Investigate report', startTime: '2026-02-04T09:00:00Z', endTime: '2026-02-04T10:00:00Z' }] }
    });
    await chooseWorkspace(page, '#show-timesheets');
    const options = page.getByRole('button', { name: /^Timesheets options/ });
    await options.click();
    const search = page.locator('#time-calendar-search');
    await search.fill('Investigate');
    await choose(page.locator('#time-project-filter'), otherProjectId);
    await options.click();
    await page.getByRole('button', { name: 'Clear project filter', exact: true }).click();
    await expect(search).toHaveValue('Investigate');
    await expect(page.locator('#time-project-filter')).toHaveJSProperty('value', '');
    await expect(page.getByText('Investigate report', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'New entry', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'New time entry' });
    const title = editor.getByRole('textbox', { name: 'Activity title' });
    const start = editor.getByRole('textbox', { name: 'Start date', exact: true });
    await editor.getByText('Exact dates and times', { exact: true }).click();
    await start.fill('invalid');
    await editor.getByRole('button', { name: 'Save entry' }).click();
    await expect(title).toBeFocused();
    await expect(title).toHaveAccessibleDescription('Activity title cannot be blank.');
    await expect(start).toHaveAccessibleDescription(/Enter a start date in YYYY-MM-DD format/);
    assert.equal(state.writes.length, 0);
    await title.fill('A new activity');
    await expect(title).not.toHaveAttribute('aria-invalid', 'true');
    await expect(start).toHaveAttribute('aria-invalid', 'true');
});

test('opens the command palette with Ctrl+K from Timesheets and restores the previous focus on close', async t => {
    const { page } = await workspace(t, { platform: 'Win32' });
    const trigger = page.getByRole('button', { name: 'Search Workboard', exact: true });
    await expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    await expect(trigger.locator('kbd')).toHaveText('Ctrl K');
    await chooseWorkspace(page, '#show-timesheets');
    const search = page.getByRole('button', { name: 'Timesheets options' });
    await search.focus();
    await search.press('Control+k');
    const query = page.getByRole('dialog', { name: 'Command palette' }).getByLabel('Search Workboard');
    await expect(query).toBeFocused();
    await query.fill('calendar');
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
});

test('centers Workboard search and opens pages, projects, actions, and historical time entries', async t => {
    const { page, state } = await workspace(t, {
        context: { viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Brussels' },
        state: { timeEntries: [{
            id: 'old-entry', projectId, ticketId: null, activityTitle: 'Historical planning',
            description: 'Budget handover', startTime: '2024-01-03T08:00:00Z', endTime: '2024-01-03T09:00:00Z'
        }] }
    });
    const trigger = page.getByRole('banner').getByRole('button', { name: 'Search Workboard' });
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    const query = palette.getByLabel('Search Workboard');
    const expectCentered = async () => {
        const [header, button] = await Promise.all([page.getByRole('banner').boundingBox(), trigger.boundingBox()]);
        assert.ok(Math.abs((header.x + header.width / 2) - (button.x + button.width / 2)) <= 1);
    };

    await expectCentered();
    await capture(page, 'command-palette-trigger');
    const entryReads = () => state.requests.filter(request => request.resource === 'time-entries' && request.id === 'search').length;
    await trigger.click();
    assert.equal(entryReads(), 0);
    await capture(page, 'command-palette-desktop');
    await query.fill('calendar');
    await query.press('ArrowDown');
    await expect(palette.getByRole('button', { name: 'Calendar', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();

    await trigger.click();
    await query.fill('another project');
    await palette.getByRole('button', { name: 'Another project', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Another project', exact: true })).toBeFocused();

    await page.setViewportSize({ width: 320, height: 800 });
    await expectCentered();
    await trigger.click();
    await query.fill('budget 2024-01-03');
    const historical = palette.getByRole('button', { name: /Historical planning/ });
    await expect(historical).toBeVisible();
    const count = entryReads();
    await query.fill('historical');
    await expect(historical).toBeVisible();
    assert.equal(entryReads(), count);
    await capture(page, 'command-palette-mobile');
    await query.press('Enter');
    const editor = page.getByRole('dialog', { name: 'Edit time entry' });
    await expect(editor.getByRole('textbox', { name: 'Activity title' })).toHaveValue('Historical planning');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();

    await trigger.click();
    await query.fill('create task');
    await query.press('Enter');
    const composer = page.getByRole('dialog', { name: 'New ticket' });
    await expect(composer).toBeVisible();
    await composer.getByRole('button', { name: 'Cancel', exact: true }).click();

    await trigger.click();
    await query.fill('export');
    await palette.getByRole('button', { name: 'Export timesheets', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Export timesheets' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Timesheets', exact: true })).toBeVisible();
});

test('opens the Export page with Calendar defaults and shares preferences with the quick dialog', async t => {
    const { page } = await workspace(t, {
        now: '2026-09-15T12:00:00Z',
        context: { viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Brussels' },
        state: { timeEntries: [
            { id: 'export-page-entry', projectId, ticketId: assignedId, externalTicketNumber: null, activityTitle: 'Release notes',
                startTime: '2026-09-15T08:00:00Z', endTime: '2026-09-15T09:00:00Z' },
            { id: 'export-page-other', projectId: otherProjectId, activityTitle: 'Other project work',
                startTime: '2026-09-15T10:00:00Z', endTime: '2026-09-15T11:00:00Z' }
        ] }
    });

    await chooseWorkspace(page, '#show-calendar');
    await page.getByRole('button', { name: /^Calendar options/ }).click();
    await choose(page.locator('#time-project-filter'), projectId);
    await page.keyboard.press('Escape');
    await chooseWorkspace(page, '#show-export');
    await expect(page).toHaveURL(/#export$/);
    const exportPage = page.getByRole('region', { name: 'Export timesheets', exact: true });
    await expect(exportPage.getByRole('heading', { name: 'Export timesheets', exact: true })).toBeFocused();
    const first = exportPage.getByRole('textbox', { name: 'First date' });
    const last = exportPage.getByRole('textbox', { name: 'Last date' });
    await expect(first).toHaveValue('2026-09-14');
    await expect(last).toHaveValue('2026-09-20');
    const preview = exportPage.getByRole('region', { name: 'Export preview' });
    await expect(preview.getByRole('cell', { name: 'Release notes' })).toBeVisible();
    await expect(preview.getByRole('cell', { name: 'Other project work' })).toHaveCount(0);
    await choose(exportPage.locator('#time-export-format'), 'YYYY-MM-DD');
    await expect(preview.getByRole('cell', { name: '2026-09-15', exact: true })).toBeVisible();
    await capture(page, 'export-page-desktop');

    const downloading = page.waitForEvent('download');
    await exportPage.getByRole('button', { name: 'Download CSV' }).click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(), 'workboard-timesheets-2026-09-14_to_2026-09-20.csv');
    const csv = await fs.readFile(await download.path(), 'utf8');
    assert.match(csv, /2026-09-15,10:00,11:00,60,Workboard,,Release notes/);
    assert.doesNotMatch(csv, /Other project work/);

    await page.setViewportSize({ width: 320, height: 800 });
    await exportPage.getByText('Projects, columns, and date format', { exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await capture(page, 'export-page-mobile');
    await page.goBack();
    await expect(page).toHaveURL(/#calendar$/);
    await page.getByRole('group', { name: 'Calendar toolbar' }).getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export timesheets' });
    await expect(dialog.getByRole('cell', { name: '2026-09-15', exact: true })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('2026-09-14');
    await dialog.getByRole('button', { name: 'Close timesheet export' }).click();

    await page.getByRole('button', { name: 'Search Workboard' }).click();
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await palette.getByRole('searchbox').fill('export');
    await palette.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(exportPage).toBeVisible();
    await expect(exportPage.getByRole('cell', { name: '2026-09-15', exact: true })).toBeVisible();
});

test('exports a filtered period with clipped intervals, a preview, and complete copy and download output', async t => {
    const historicalId = '00000000-0000-0000-0000-000000000033';
    const { page, state } = await workspace(t, {
        context: { timezoneId: 'Europe/Brussels', viewport: { width: 375, height: 812 } },
        state: {
            historicalTickets: [{ id: historicalId, projectId, title: 'Archived work', externalTicketNumber: 'ARCH-123', status: 'DONE' }],
            timeEntries: [{
                id: 'entry-start', projectId, ticketId: historicalId, externalTicketNumber: 'ARCH-123', activityTitle: 'Investigate, "recheck"',
                description: '=1+2', startTime: '2026-09-14T20:30:00Z', endTime: '2026-09-14T22:30:00Z'
            }, ...Array.from({ length: 51 }, (_, index) => ({
                id: 'other-' + index, projectId: otherProjectId, activityTitle: 'Other work ' + index,
                startTime: '2026-09-15T15:00:00Z', endTime: '2026-09-15T15:15:00Z'
            })), {
                id: 'entry-end', projectId, ticketId: historicalId, externalTicketNumber: 'ARCH-123', activityTitle: 'Overnight, follow up',
                startTime: '2026-09-15T21:15:00Z', endTime: '2026-09-16T00:00:00Z'
            }]
        }
    });
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: async value => { window.copiedExport = value; } }
        });
    });
    await chooseWorkspace(page, '#show-timesheets');
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await choose(page.locator('#time-project-filter'), projectId);
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByRole('textbox', { name: 'From', exact: true }).fill('2026-09-15');
    await page.getByRole('textbox', { name: 'Through', exact: true }).fill('2026-09-15');
    await page.getByRole('button', { name: 'Apply dates' }).click();
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export timesheets' });
    await expect(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue('2026-09-15');
    await expect(dialog.getByRole('textbox', { name: 'Last date' })).toHaveValue('2026-09-15');
    await expect(dialog.getByRole('status')).toContainText('2 entries · 75 minutes');
    await expect(dialog.getByRole('cell', { name: 'ARCH-123', exact: true })).toHaveCount(2);
    assert.equal(state.requests.filter(item => item.resource === 'tickets' && item.id === 'search' && item.data.ids?.includes(historicalId)).length, 0);
    await capture(page, 'timesheets-export-mobile');

    await dialog.getByText('Projects, columns, and date format').click();
    await dialog.getByRole('button', { name: 'Description', exact: true }).click();
    await dialog.getByRole('button', { name: 'Move Description earlier' }).click();
    await choose(dialog.locator('#time-export-format'), 'YYYY-MM-DD');
    await expect(dialog.getByRole('columnheader')).toHaveText([
        'Date', 'Start time', 'End time', 'Total minutes', 'Project', 'Ticket number', 'Description', 'Title'
    ]);
    const copied = page.waitForFunction(() => window.copiedExport?.includes('ARCH-123'));
    await dialog.getByRole('button', { name: 'Copy table', exact: true }).click();
    await copied;
    const table = await page.evaluate(() => window.copiedExport);
    assert.match(table, /^2026-09-15\t00:00\t00:30\t30\tWorkboard\tARCH-123\t'=1\+2\t"Investigate, ""recheck"""/);
    await dialog.getByRole('button', { name: 'Copy CSV', exact: true }).click();
    await expect(dialog.getByRole('status')).toHaveText('CSV copied.');
    const csv = await page.evaluate(() => window.copiedExport);
    assert.match(csv, /2026-09-15,23:15,2026-09-16 00:00,45,Workboard,ARCH-123,,"Overnight, follow up"$/);

    await dialog.getByRole('button', { name: 'All projects', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('53 entries');
    await expect(dialog.locator('#time-export-rows tr')).toHaveCount(50);
    const downloading = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download CSV', exact: true }).click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(), 'workboard-timesheets-2026-09-15_to_2026-09-15.csv');
    const file = await fs.readFile(await download.path(), 'utf8');
    assert.equal(file.split('\r\n').length, 54);
    assert.match(file, /Workboard,ARCH-123/);
    assert.match(file, /Other work 50/);

    await dialog.getByRole('button', { name: 'Clear selection' }).click();
    await expect(dialog.getByRole('status')).toContainText('No entries match the selected projects.');
    await expect(dialog.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Close timesheet export' }).click();
    await page.reload();
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(dialog.getByRole('columnheader')).toHaveText([
        'Date', 'Start time', 'End time', 'Total minutes', 'Project', 'Ticket number', 'Description', 'Title'
    ]);
    await expect(dialog.getByRole('cell', { name: '2026-09-15', exact: true }).first()).toBeVisible();
});

test('shows the year on historical dates and on both sides of New Year', async t => {
    const { page } = await workspace(t, {
        now: '2026-02-01T12:00:00Z',
        context: { timezoneId: 'UTC', viewport: { width: 1440, height: 900 } },
        state: { timeEntries: [
            { id: 'previous-year', projectId, ticketId: assignedId, activityTitle: 'December review',
                startTime: '2025-12-30T09:00:00Z', endTime: '2025-12-30T10:00:00Z' },
            { id: 'year-end', projectId, ticketId: assignedId, activityTitle: 'Year-end handover',
                startTime: '2025-12-31T23:00:00Z', endTime: '2026-01-01T01:00:00Z' },
            { id: 'current-year', projectId, ticketId: assignedId, activityTitle: 'January review',
                startTime: '2026-01-02T09:00:00Z', endTime: '2026-01-02T10:00:00Z' }
        ] }
    });

    await chooseWorkspace(page, '#show-timesheets');
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByRole('textbox', { name: 'From', exact: true }).fill('2025-12-29');
    await page.getByRole('textbox', { name: 'Through', exact: true }).fill('2026-01-02');
    await page.getByRole('button', { name: 'Apply dates' }).click();
    await expect(page.locator('#time-range-heading')).toHaveText(/2025.*2026/);
    const heading = title => page.locator('.time-day').filter({ hasText: title }).locator('h3');
    await expect(heading('December review')).toContainText('2025');
    await expect(heading('January review')).not.toContainText('2026');
    await page.setViewportSize({ width: 1920, height: 900 });
    const days = page.locator('#time-entries');
    await expect(days).toHaveCSS('gap', '14px');
    await expect(days.locator('.time-day-heading').first()).toHaveCSS('padding', '14px');
    await expect(days.locator('.time-entry').first()).toHaveCSS('padding', '14px');
    const [first, second] = await Promise.all([days.locator('.time-day').nth(0).boundingBox(),
        days.locator('.time-day').nth(1).boundingBox()]);
    assert.ok(Math.abs(second.x - first.x - first.width - 14) <= 1);
    await capture(page, 'timesheets-matched-gutters');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await expect(page.locator('#time-days-overview [data-date="2025-12-31"]')).toContainText('2025');
    await expect(page.locator('#time-days-overview [data-date="2026-01-01"]')).toContainText('2026');
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByRole('button', { name: 'Ticket history for entry: Year-end handover' }).click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await expect(history.locator('[data-entry-id=previous-year] .time-entry-meta')).toContainText('2025');
    await expect(history.locator('[data-entry-id=year-end] .time-entry-meta')).toHaveText(/2025.*2026/);
    await expect(history.locator('[data-entry-id=current-year] .time-entry-meta')).not.toContainText('2026');
    await history.getByRole('button', { name: 'Close time history' }).click();

    await chooseWorkspace(page, '#show-calendar');
    await expect(page.locator('.calendar-day-year')).toHaveText(['2025', '2025', '2025', '2026', '2026', '2026', '2026']);
    await expect(page.getByRole('button', { name: /Edit calendar entry: Year-end handover.*2025.*2026/ }).first()).toBeVisible();
    const calendarOptions = page.getByRole('button', { name: 'Calendar options', exact: true });
    await expect(page.locator('#calendar-period-label')).toHaveText(/2025.*2026/);
    await calendarOptions.click();
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await expect(page.locator('.calendar-month-day[data-calendar-date="2026-01-01"] .calendar-month-year')).toHaveText('2026');
    await calendarOptions.click();
    await page.getByRole('button', { name: 'Day', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    const phoneWeek = page.getByRole('group', { name: 'Days of the week' });
    await expect(phoneWeek.locator('[data-date="2025-12-31"]')).toContainText('2025');
    await expect(phoneWeek.locator('[data-date="2026-01-01"]')).toContainText('2026');
});

test('configures project ticket links and opens numbered tickets from the board and timesheets', async t => {
    const historicalId = '00000000-0000-0000-0000-000000000033';
    const number = 'EPROC2022-16480/ARCH?';
    const prefix = 'https://jira.example/browse/';
    const destination = prefix + 'EPROC2022-16480%2FARCH%3F';
    const { page, state } = await workspace(t, {
        now: '2026-09-15T12:00:00Z',
        context: { viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' },
        state: {
            tickets: [
                { id: assignedId, title: 'Board ticket', externalTicketNumber: 'TEAM-12', status: 'TODO', projectId },
                { id: unassignedId, title: 'Other project ticket', externalTicketNumber: 'TEAM-13', status: 'TODO', projectId: otherProjectId }
            ],
            historicalTickets: [{ id: historicalId, title: 'Archived migration', externalTicketNumber: number, status: 'DONE', projectId }],
            timeEntries: [
                { id: 'logged-migration', projectId, ticketId: historicalId, activityTitle: 'Search & dashboards migration',
                    startTime: '2026-09-15T09:00:00Z', endTime: '2026-09-15T12:00:00Z' },
                { id: 'quick-review', projectId, ticketId: assignedId, activityTitle: 'Review dashboard',
                    startTime: '2026-09-15T13:00:00Z', endTime: '2026-09-15T13:15:00Z' }
            ]
        }
    });
    await page.context().route('https://jira.example/**', route => route.fulfill({ body: 'Jira ticket' }));
    await expect(page.getByRole('link', { name: 'TEAM-12' })).toHaveCount(0);
    await chooseWorkspace(page, '#manage-projects');
    await projectRow(page, projectId).click();
    const prefixField = page.getByLabel('Ticket URL prefix');
    const save = page.getByRole('button', { name: 'Save ticket links' });
    for (const invalid of ['javascript:alert(1)', 'https://user@jira.example/browse/', 'https://jira.example']) {
        await prefixField.fill(invalid);
        await save.click();
        await expect(prefixField).toHaveAttribute('aria-invalid', 'true');
    }
    await prefixField.fill(prefix);
    await save.click();
    await expect(page.getByText('Ticket links saved.')).toBeVisible();
    assert.deepEqual(state.writes, []);
    await page.reload();
    await expect(prefixField).toHaveValue(prefix);
    await page.getByRole('button', { name: 'Open board' }).click();
    const boardLink = page.getByRole('link', { name: 'TEAM-12', exact: true });
    await expect(boardLink).toHaveAttribute('href', prefix + 'TEAM-12');
    const openedFromBoard = page.waitForEvent('popup');
    await boardLink.click();
    const boardPopup = await openedFromBoard;
    await expect(boardPopup).toHaveURL(prefix + 'TEAM-12');
    await boardPopup.close();
    const boardCard = page.locator(`[data-ticket-id="${assignedId}"]`);
    const menuTrigger = boardCard.locator('.ticket-menu-trigger');
    await menuTrigger.click();
    const logTime = boardCard.getByRole('button', { name: 'Log time', exact: true });
    await expect(logTime).toHaveText('Log time');
    await expect(logTime.locator('use[href$="#log-time"]')).toHaveCount(1);
    await logTime.click();
    const newEntry = page.getByRole('dialog', { name: 'New time entry' });
    await expect(newEntry.locator('#entry-selected-ticket-title')).toContainText('TEAM-12');
    await newEntry.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(menuTrigger).toBeFocused();
    await expect(page.getByRole('link', { name: 'TEAM-13', exact: true })).toHaveCount(0);
    await page.locator('#open-command-palette').click();
    const finder = page.getByRole('dialog', { name: 'Command palette' });
    await finder.getByLabel('Search Workboard').fill('Archived migration');
    const result = finder.locator('.palette-ticket-row');
    const ticketLink = result.locator('.palette-ticket-meta').getByRole('link', { name: number });
    await expect(ticketLink).toHaveAttribute('href', destination);
    await expect(result.locator('.palette-ticket-meta')).toContainText('Workboard');
    await ticketLink.hover();
    await expect(result).toHaveCSS('background-color', 'rgb(241, 243, 247)');
    await capture(page, 'command-palette-ticket-row');
    const openedFromPalette = page.waitForEvent('popup');
    await ticketLink.click();
    const palettePopup = await openedFromPalette;
    await expect(palettePopup).toHaveURL(destination);
    await palettePopup.close();
    await expect(finder).toBeVisible();
    await finder.locator('#close-command-palette').click();

    await chooseWorkspace(page, '#show-timesheets');
    const listLink = page.getByRole('link', { name: number, exact: true });
    await expect(listLink).toHaveAttribute('href', destination);
    await expect(listLink).toHaveAttribute('rel', 'noopener noreferrer');
    const opened = page.waitForEvent('popup');
    await listLink.click();
    const popup = await opened;
    await expect(popup).toHaveURL(destination);
    await popup.close();
    await page.getByRole('button', { name: 'Edit time entry: Search & dashboards migration' }).click();
    const editor = page.getByRole('dialog', { name: 'Edit time entry' });
    await expect(editor.getByRole('link', { name: number })).toHaveAttribute('href', destination);
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();

    await chooseWorkspace(page, '#show-calendar');
    const calendar = page.getByRole('region', { name: 'Time entry calendar' });
    const calendarLink = calendar.getByRole('link', { name: number, exact: true });
    await expect(calendarLink).toHaveAttribute('href', destination);
    const entry = calendar.locator('[data-calendar-entry="logged-migration"]');
    const activity = await entry.locator('.calendar-event-title').boundingBox();
    const card = await entry.boundingBox();
    const time = await entry.locator('.calendar-event-time').boundingBox();
    const ticket = await calendarLink.boundingBox();
    assert.ok(activity.width >= card.width - 16);
    assert.ok(activity.height > 20);
    assert.ok(ticket.y >= time.y + time.height);
    await expect(calendarLink.locator('.external-ticket-number')).toBeVisible();
    const shortLink = calendar.locator('[data-calendar-entry="quick-review"]').getByRole('link', { name: 'TEAM-12' });
    await expect(shortLink.locator('.external-ticket-number')).toBeHidden();
    assert.ok((await shortLink.boundingBox()).width <= 20);
    await capture(page, 'calendar-ticket-labels');
    const openedFromCalendar = page.waitForEvent('popup');
    await calendarLink.click();
    const calendarPopup = await openedFromCalendar;
    await expect(calendarPopup).toHaveURL(destination);
    await calendarPopup.close();
    await expect(editor).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'New time entry' })).toBeHidden();
    await entry.click({ position: { x: 30, y: card.height - 20 } });
    await expect(editor).toBeVisible();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.setViewportSize({ width: 1000, height: 900 });
    await expect(calendarLink.locator('.external-ticket-number')).toBeHidden();
    await expect.poll(async () => (await calendarLink.boundingBox())?.width ?? Infinity).toBeLessThanOrEqual(20);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Calendar options' }).click();
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await expect(calendarLink).toBeVisible();
    await expect(calendarLink.locator('.external-ticket-number')).toBeHidden();
    await page.getByRole('button', { name: 'Calendar options' }).click();
    await page.getByRole('button', { name: 'Day', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 850 });
    await expect(calendarLink).toBeVisible();
    assert.equal((await calendarLink.boundingBox()).width, 44);
    await expect(calendarLink.locator('.external-ticket-number')).toBeHidden();
    await capture(page, 'calendar-ticket-icons-mobile');
    await page.setViewportSize({ width: 1440, height: 900 });

    await chooseWorkspace(page, '#manage-projects');
    await projectRow(page, otherProjectId).click();
    await expect(prefixField).toHaveValue('');
    await projectRow(page, projectId).click();
    await expect(prefixField).toHaveValue(prefix);
    state.user = { id: 'user-2', email: 'another@example.com' };
    await page.reload();
    await projectRow(page, projectId).click();
    await expect(prefixField).toHaveValue('');
    state.user = { id: 'user-1', email: 'alex@example.com' };
    await page.reload();
    await projectRow(page, projectId).click();
    await prefixField.clear();
    await save.click();
    await expect(page.getByText('Ticket links cleared.')).toBeVisible();
    await chooseWorkspace(page, '#show-timesheets');
    await expect(page.getByText('Search & dashboards migration', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: number })).toHaveCount(0);
});

test('shows Statistics charts with local-day totals, project filtering and prior-period comparisons', async t => {
    const { page, state } = await workspace(t, {
        now: '2026-03-30T12:00:00Z',
        context: { viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Brussels', locale: 'en-GB' },
        state: { timeEntries: [
            { id: 'prior', projectId, activityTitle: 'Prior work', startTime: '2026-03-20T09:00:00Z', endTime: '2026-03-20T11:00:00Z' },
            { id: 'range-boundary', projectId, ticketId: assignedId, activityTitle: 'Across periods',
                startTime: '2026-03-23T22:30:00Z', endTime: '2026-03-24T00:30:00Z' },
            { id: 'clock-change', projectId, ticketId: assignedId, activityTitle: 'Across midnight and DST',
                startTime: '2026-03-28T22:30:00Z', endTime: '2026-03-29T02:30:00Z' },
            { id: 'unticketed', projectId: otherProjectId, activityTitle: 'Planning',
                startTime: '2026-03-29T12:00:00Z', endTime: '2026-03-29T14:00:00Z' },
            { id: 'today', projectId, ticketId: assignedId, activityTitle: 'Release notes',
                startTime: '2026-03-30T10:00:00Z', endTime: '2026-03-30T11:00:00Z' }
        ] }
    });
    await page.getByRole('button', { name: 'Search Workboard' }).click();
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await palette.getByRole('searchbox').fill('dashboard');
    await palette.getByRole('button', { name: 'Statistics', exact: true }).click();
    await expect(page).toHaveURL(/#statistics$/);
    const metric = label => page.locator('.statistics-metric').filter({ has: page.getByText(label, { exact: true }) });
    await expect(metric('Logged time')).toContainText('11h');

    await choose(page.locator('#statistics-period'), '7');
    await expect(metric('Logged time')).toContainText('8h 30m');
    await expect(metric('Logged time')).toContainText('+240% vs prior period');
    await expect(metric('Entries')).toContainText('4');
    await expect(metric('Active days')).toContainText('4');
    await expect(metric('Average per active day')).toContainText('2h 7m');
    const chart = page.locator('#statistics-trend');
    const peak = chart.getByRole('button', { name: /29 Mar.*5h 30m/ });
    await expect(peak).toHaveAttribute('aria-pressed', 'true');
    await peak.focus();
    await peak.press('ArrowLeft');
    await expect(page.locator('#statistics-point-detail')).toContainText('30m');
    await expect(page.locator('#statistics-projects')).toContainText('Workboard6h 30m');
    await expect(page.locator('#statistics-coverage')).toContainText('76.5% of logged time linked');
    await expect(page.locator('#statistics-board')).toContainText('To do1');
    await capture(page, 'statistics-desktop');

    await choose(page.locator('#statistics-project'), projectId);
    await expect(metric('Logged time')).toContainText('6h 30m');
    await expect(page.locator('#statistics-coverage')).toContainText('100% of logged time linked');
    await expect(page.locator('#statistics-projects')).not.toContainText('Another project');
    await expect(page.locator('#statistics-board')).toContainText('In progress0');
    state.timeEntries = state.timeEntries.filter(entry => entry.id !== 'today');
    await page.getByRole('button', { name: 'Refresh Statistics' }).click();
    await expect(metric('Logged time')).toContainText('5h 30m');

    await page.setViewportSize({ width: 320, height: 780 });
    await expect(page.getByRole('heading', { name: 'Statistics', exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBe(780);
    await capture(page, 'statistics-mobile');
    await page.locator('#statistics-content').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(page.getByRole('heading', { name: 'Board snapshot' })).toBeInViewport();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Statistics', exact: true })).toBeVisible();
    await expect(metric('Logged time')).toContainText('10h');
    await choose(page.locator('#statistics-period'), '90');
    await expect(chart.getByRole('button')).toHaveCount(13);
    await expect(metric('Logged time')).toContainText('10h');
    assert.deepEqual(state.writes, []);
});

test('keeps every Timesheets day and entry readable in a year-long range', async t => {
    const { page } = await workspace(t, {
        now: '2026-12-11T12:00:00Z',
        context: { viewport: { width: 1920, height: 900 }, timezoneId: 'UTC' },
        state: { timeEntries: Array.from({ length: 839 }, (_, index) => {
            const day = new Date(Date.UTC(2025, 11, 7 + Math.floor(index * 371 / 838)));
            const date = day.toISOString().slice(0, 10);
            return {
                id: 'year-entry-' + index,
                projectId,
                activityTitle: 'Historical activity ' + index,
                startTime: date + 'T09:00:00Z',
                endTime: date + 'T10:00:00Z'
            };
        }) }
    });
    await chooseWorkspace(page, '#show-timesheets');
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByRole('textbox', { name: 'From', exact: true }).fill('2025-12-07');
    await page.getByRole('textbox', { name: 'Through', exact: true }).fill('2026-12-13');
    await page.getByRole('button', { name: 'Apply dates' }).click();
    const entries = page.locator('#time-entries');
    await expect(entries.locator('.time-entry')).toHaveCount(839);
    const [first, second, third] = await entries.locator('.time-day').evaluateAll(days =>
        days.slice(0, 3).map(day => {
            const { x, top, bottom } = day.getBoundingClientRect();
            const lastEntry = day.querySelector('.time-entry:last-child').getBoundingClientRect();
            return { x, top, bottom, lastEntryBottom: lastEntry.bottom };
        }));
    assert.equal(first.top, second.top);
    assert.ok(second.x > first.x);
    assert.equal(third.top, second.top);
    assert.ok(third.x > second.x);
    for (const day of [first, second, third]) assert.ok(day.bottom >= day.lastEntryBottom);
    await entries.locator('.time-day').first().hover();
    const scrollLeft = () => entries.evaluate(node => node.scrollLeft);
    await page.mouse.wheel(0, 360);
    await expect.poll(scrollLeft).toBeGreaterThan(0);
    const afterWheelDown = await scrollLeft();
    await page.mouse.wheel(0, -180);
    await expect.poll(scrollLeft).toBeLessThan(afterWheelDown);
    const afterWheelUp = await scrollLeft();
    await page.mouse.wheel(180, 0);
    await expect.poll(scrollLeft).toBeGreaterThan(afterWheelUp);

    await capture(page, 'timesheets-year-range');
    const lastEdit = entries.getByRole('button', { name: 'Edit time entry: Historical activity 838', exact: true });
    for (const width of [1920, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const scroll = await entries.evaluate(node => {
            node.scrollLeft = node.scrollWidth;
            return { left: node.scrollLeft, top: node.scrollTop };
        });
        assert.ok(scroll.left > 0);
        assert.equal(scroll.top, 0);
        await expect(lastEdit).toBeInViewport();
        assert.equal(await page.evaluate(() => window.scrollX), 0);
    }
    await expect(lastEdit).toBeInViewport();
    await lastEdit.click();
    await expect(page.getByRole('dialog', { name: 'Edit time entry' }).getByLabel('Activity title'))
        .toHaveValue('Historical activity 838');
    assert.equal(await page.evaluate(() => window.scrollY), 0);
});

test('uses the shared five-size type scale in the workspace and sign-in dialog', async t => {
    const sizes = ['12px', '14px', '16px', '22px', '28px'];
    const renderedSizes = page => page.evaluate(() => [...new Set(
        [...document.querySelectorAll('body *:not(#landing, #landing *)')].filter(node => {
            const box = node.getBoundingClientRect();
            if (box.width <= 1 || box.height <= 1 || getComputedStyle(node).visibility !== 'visible') return false;
            return node.matches('input, textarea') || [...node.childNodes]
                .some(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
        }).map(node => getComputedStyle(node).fontSize)
    )]);
    const assertScale = async (page, screen) => {
        const unexpected = (await renderedSizes(page)).filter(size => !sizes.includes(size));
        assert.deepEqual(unexpected, [], screen);
    };
    const { page: login } = await workspace(t, { state: { authenticated: false } });
    await login.locator('#landing-login').click();
    await expect(login.locator('#auth-form')).toBeVisible();
    await assertScale(login, 'Sign in');

    const { page } = await workspace(t);
    for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 850 });
        for (const view of ['board', 'timesheets', 'calendar', 'projects', 'statistics', 'export']) {
            await page.goto(view === 'board' ? origin : origin + '/#' + view);
            await expect(page.locator(`#workspace[data-view="${view}"]`)).toBeVisible();
            await expect(page.locator('#refresh')).toBeEnabled();
            await assertScale(page, view + ' at ' + width + 'px');
        }
        await page.getByRole('button', { name: 'Search Workboard', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
        await assertScale(page, 'Command palette');
        await page.keyboard.press('Escape');
    }
});

test('frames each context bar and keeps dense content scrolling inside the frame', async t => {
    const { page } = await workspace(t, {
        now: '2026-09-15T12:00:00Z',
        context: { viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' },
        state: {
            projects: [{ id: projectId, name: 'Workboard' }, ...Array.from({ length: 28 }, (_, index) =>
                ({ id: 'project-' + index, name: 'Extra project ' + index }))],
            timeEntries: Array.from({ length: 24 }, (_, index) => ({
                id: 'workspace-entry-' + index, projectId, activityTitle: 'Entry ' + index,
                startTime: '2026-09-15T09:00:00Z', endTime: '2026-09-15T10:00:00Z'
            }))
        }
    });
    const pages = [
        ['#show-board', 'Board', '.board-context', 'Refresh board'],
        ['#show-timesheets', 'Timesheets', '.timesheets-toolbar', 'New entry'],
        ['#show-calendar', 'Calendar', '#calendar-toolbar', 'New entry'],
        ['#manage-projects', 'Projects', '.projects-context', 'New project']
    ];
    for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 850 });
        const workspaceInsets = [];
        for (const [destination, label, content, action] of pages) {
            await chooseWorkspace(page, destination);
            const heading = page.getByRole('heading', { name: label, level: 1, exact: true });
            await expect(heading).toBeVisible();
            const section = page.locator(content);
            await expect(section).toHaveCSS('background-color', 'rgb(255, 255, 255)');
            await expect(section).toHaveCSS('box-shadow', 'none');
            await expect(heading).toHaveCSS('color', 'rgb(22, 35, 60)');
            await expect(heading).toHaveCSS('font-size', '16px');
            const { x, y, width: sectionWidth } = await section.boundingBox();
            const frame = page.locator(label === 'Board' ? '#board-view' : label === 'Projects'
                ? '#projects-view' : '#timesheets-view');
            await expect(frame).toHaveCSS('border-radius', width === 320 ? '14px' : '17px');
            await expect(frame).toHaveCSS('overflow', 'hidden');
            const frameBox = await frame.boundingBox();
            assert.ok(Math.abs(x - frameBox.x - 1) <= 1);
            assert.ok(Math.abs(y - frameBox.y - 1) <= 1);
            assert.ok(Math.abs(sectionWidth - frameBox.width + 2) <= 1);
            const title = await heading.boundingBox();
            const button = section.getByRole('button', { name: action, exact: true });
            await expect(button).toBeVisible();
            await expect(button).toHaveCSS('border-top-width', '1px');
            await expect(section.locator('.create-action:visible')).toHaveCSS('background-color', 'rgb(255, 165, 92)');
            if (label === 'Board') {
                await expect(section.locator('.search-input')).toHaveCSS('border-top-width', '1px');
                if (width === 1440) {
                    await expect(section.locator('#project-filter .picker-trigger')).toHaveCSS('border-top-width', '1px');
                }
            }
            if (label === 'Calendar' || label === 'Timesheets') {
                await expect(section.locator('.period-controls')).toHaveCSS('border-top-width', '1px');
                await expect(section.locator('.period-controls > button:first-child')).toHaveCSS('border-right-width', '1px');
            }
            const actionBox = await button.boundingBox();
            assert.ok(actionBox.height >= (width === 320 ? 44 : 34));
            if (width === 1440) {
                const toolbar = await section.boundingBox();
                assert.ok(toolbar.height <= 55, `${label} toolbar is ${toolbar.height}px`);
            }
            assert.ok(title.x < actionBox.x);
            assert.ok(Math.abs((title.y + title.height / 2) - (actionBox.y + actionBox.height / 2)) <= 2);
            const workspaceContent = page.locator(label === 'Board' ? '#board' : label === 'Projects' ? '.projects-layout' :
                label === 'Calendar' ? '#time-calendar' : '#time-entries');
            await expect(workspaceContent).toBeVisible();
            if (label === 'Calendar' || label === 'Timesheets') {
                await expect(page.locator('#timesheets-feedback')).toBeEmpty();
            }
            const contentBox = await workspaceContent.evaluate(node => {
                const { x, y, width, height } = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                const left = parseFloat(style.paddingLeft);
                const right = parseFloat(style.paddingRight);
                const top = parseFloat(style.paddingTop);
                const bottom = parseFloat(style.paddingBottom);
                return { x: x + left, y: y + top, width: width - left - right, height: height - top - bottom };
            });
            if (label === 'Board') {
                const alternateAdd = width === 320 ? '#new-board-ticket' : '#new-mobile-ticket';
                await expect(section.locator(alternateAdd)).toBeHidden();
                const aboveBoard = width === 320 ? page.locator('#board-status-nav') : section;
                const aboveBox = await aboveBoard.boundingBox();
                assert.ok(Math.abs(contentBox.y - aboveBox.y - aboveBox.height) <= 1);
                assert.ok(Math.abs(contentBox.y + contentBox.height - (frameBox.y + frameBox.height - 1)) <= 1);
                const columns = await workspaceContent.locator('.column:visible').all();
                assert.equal(columns.length, width === 320 ? 1 : 3);
                let edge = x;
                for (const column of columns) {
                    const box = await column.boundingBox();
                    assert.ok(Math.abs(box.x - edge) <= 1);
                    assert.ok(Math.abs(box.y - contentBox.y) <= 1);
                    assert.ok(Math.abs(box.height - contentBox.height) <= 1);
                    edge = box.x + box.width;
                }
                assert.ok(Math.abs(edge - (frameBox.x + frameBox.width - 1)) <= 1);
            }
            assert.ok(Math.abs(contentBox.x - (['Board', 'Calendar'].includes(label) ? x : title.x)) <= 1);
            const sidebar = page.locator('#workspace > aside');
            const rail = await sidebar.isVisible() ? await sidebar.boundingBox() : null;
            assert.equal(frameBox.x - (rail ? rail.x + rail.width : 0), width === 320 ? 8 : 10);
            const header = page.getByRole('banner');
            await expect(header).toHaveCSS('background-color', 'rgb(232, 237, 245)');
            const bar = await header.boundingBox();
            assert.equal(bar.y, 0);
            assert.equal(bar.width, width);
            assert.equal(frameBox.y, width === 320 ? 59 : 62);
            assert.equal(frameBox.y, bar.height);
            for (const selector of ['.brand', '#open-command-palette', '#account-trigger', '#open-workspace-drawer:visible']) {
                const controls = await header.locator(selector).all();
                for (const control of controls) {
                    const box = await control.boundingBox();
                    assert.ok(Math.abs((box.y - bar.y) - (frameBox.y - box.y - box.height)) <= 1, selector);
                }
            }
            assert.equal(width - frameBox.x - frameBox.width, width === 320 ? 8 : 12);
            assert.equal(850 - frameBox.y - frameBox.height, width === 320 ? 8 : 12);
            workspaceInsets.push([x, y]);
            if (label === 'Timesheets') {
                const toolbar = await section.boundingBox();
                assert.ok(toolbar.height <= (width === 320 ? 116 : 65), 'Timesheets toolbar is ' + toolbar.height + 'px');
                await expect(page.getByRole('group', { name: 'Logged time by day' })).toBeHidden();
                await expect(page.getByLabel('From', { exact: true })).toBeHidden();
                await expect(page.getByLabel('Search entries')).toBeHidden();
                assert.ok(contentBox.y < bar.height + (width === 320 ? 130 : 90));
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 850);
            const surface = {
                Board: '#board .column:visible',
                Timesheets: '#time-entries .time-day',
                Calendar: '#time-calendar-viewport',
                Projects: '#project-directory-panel'
            };
            const card = page.locator(surface[label]).first();
            if (['Board', 'Calendar'].includes(label)) await expect(card).toHaveCSS('box-shadow', 'none');
            else await expect(card).toHaveCSS('box-shadow', /rgba/);
            if (width === 1440 && label === 'Board') {
                const ticket = await page.locator('#board .ticket').first().boundingBox();
                assert.ok(ticket.height <= 100);
            }
            if (width === 1440 && label === 'Timesheets') {
                const entry = await page.locator('#time-entries .time-entry').first().boundingBox();
                assert.ok(entry.height <= 70);
            }
            if (label === 'Projects') {
                const row = page.locator('#project-directory .project-directory-item').first();
                await expect(row).toHaveCSS('min-height', width === 1440 ? '34px' : '44px');
            }
            await capture(page, `compact-${label.toLowerCase()}-${width}`);
            if (label === 'Calendar') {
                const toolbar = await section.boundingBox();
                assert.ok(Math.abs(contentBox.y - toolbar.y - toolbar.height) <= 1);
                assert.ok(Math.abs(contentBox.x + contentBox.width - (frameBox.x + frameBox.width - 1)) <= 1);
                assert.ok(Math.abs(contentBox.y + contentBox.height - (frameBox.y + frameBox.height - 1)) <= 1);
            }
            if (label === 'Board') continue;
            const scrollPane = label === 'Calendar' ? page.locator('#time-calendar-viewport')
                : label === 'Projects' && width > 800 ? page.locator('#project-directory-panel')
                    : label === 'Timesheets' ? card : workspaceContent;
            if (label === 'Timesheets') {
                await scrollPane.evaluate(node => { node.scrollTop = 0; });
                await scrollPane.hover();
                await page.mouse.wheel(0, 400);
                await expect.poll(() => scrollPane.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
            } else {
                const moved = await scrollPane.evaluate(node => {
                    const before = node.scrollTop;
                    node.scrollTop = before ? 0 : node.scrollHeight;
                    return node.scrollTop !== before;
                });
                assert.equal(moved, true, `${label} should scroll at ${width}px`);
            }
            assert.equal(await page.evaluate(() => window.scrollY), 0);
            const pinned = await section.boundingBox();
            assert.ok(Math.abs(pinned.y - frameBox.y - 1) <= 1);
            const actionVisible = await button.evaluate(node => {
                const rect = node.getBoundingClientRect();
                return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
            });
            assert.equal(actionVisible, true);
        }
        assert.ok(workspaceInsets.every(([x, y]) =>
            Math.abs(x - workspaceInsets[0][0]) <= 1 && Math.abs(y - workspaceInsets[0][1]) <= 1));
    }
});

test('searches and manages projects from one panel at a time on mobile', async t => {
    const { page, state } = await workspace(t, { context: { viewport: { width: 320, height: 800 } } });
    await chooseWorkspace(page, '#manage-projects');
    const directory = page.getByRole('region', { name: 'All projects' });
    const search = directory.getByRole('searchbox', { name: 'Search projects' });
    await expect(directory).toBeVisible();
    await expect(page.locator('#project-details')).toBeHidden();
    await search.fill('unmatched');
    await expect(directory.getByText('No projects match your search.')).toBeVisible();
    await directory.getByRole('button', { name: 'Clear project search' }).click();
    await expect(search).toBeFocused();
    await search.fill('work');
    await expect(projectRow(page, otherProjectId)).toHaveCount(0);
    await capture(page, 'projects-search-mobile');

    await projectRow(page, projectId).click();
    await expect(directory).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Workboard', exact: true })).toBeFocused();
    const name = page.getByLabel('Project name', { exact: true });
    const prefix = page.getByLabel('Ticket URL prefix');
    await name.fill('Unsaved project name');
    await prefix.fill('https://jira.example/browse/');
    await page.getByRole('button', { name: 'Refresh projects' }).click();
    await expect(page.getByText('Projects refreshed.')).toBeVisible();
    await expect(name).toHaveValue('Unsaved project name');
    await expect(prefix).toHaveValue('https://jira.example/browse/');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capture(page, 'projects-detail-mobile');

    await page.getByRole('button', { name: 'View calendar' }).click();
    await expect(page).toHaveURL(/#calendar$/);
    await page.getByRole('button', { name: /^Calendar options/ }).click();
    await expect(page.getByRole('combobox', { name: 'Project: Workboard' })).toBeVisible();
    await page.getByRole('button', { name: /^Calendar options/ }).click();
    await chooseWorkspace(page, '#manage-projects');
    await page.getByRole('button', { name: 'Back to projects' }).click();
    await expect(projectRow(page, projectId)).toBeFocused();
    await expect(search).toHaveValue('work');
    await page.locator('.projects-context').getByRole('button', { name: 'New project', exact: true }).click();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('');
    await expect(directory).toBeHidden();
    await page.getByRole('button', { name: 'Back to projects' }).click();
    await expect(page.locator('.projects-context').getByRole('button', { name: 'New project', exact: true })).toBeFocused();
    await expect(directory).toBeVisible();
    assert.deepEqual(state.writes, []);
});
