const feedback = document.querySelector('#feedback');
const snackbar = document.querySelector('#save-snackbar');
let snackbarTimeout;
const refreshButton = document.querySelector('#refresh');
const projectFilter = document.querySelector('#project-filter');
const boardFilterStatus = document.querySelector('#board-filter-status');
const projectNotice = document.querySelector('#project-notice');
const projectsView = document.querySelector('#projects-view');
const projectsLayout = document.querySelector('.projects-layout');
const projectDirectory = document.querySelector('#project-directory');
const projectDirectoryEmpty = document.querySelector('#project-directory-empty');
const projectDirectorySearch = document.querySelector('#project-directory-search');
const projectSearch = document.querySelector('#search-projects');
const clearProjectSearch = document.querySelector('#clear-project-search');
const projectDetails = document.querySelector('#project-details');
const projectSelectionEmpty = document.querySelector('#project-selection-empty');
const backToProjects = document.querySelector('#back-to-projects');
const projectDeleteSettings = document.querySelector('#project-delete-settings');
const projectCount = document.querySelector('#managed-project-count');
const projectOverview = document.querySelector('#project-overview');
const openProjectTickets = document.querySelector('#open-project-tickets');
const projectDeleteNote = document.querySelector('#project-delete-note');
const projectDetailHeading = document.querySelector('#project-detail-heading');
const openProjectBoard = document.querySelector('#open-project-board');
const openProjectTime = document.querySelector('#open-project-time');
const openProjectCalendar = document.querySelector('#open-project-calendar');
let managedProjectId = '';
let creatingProject = false;
const projectForm = document.querySelector('#project-form');
const projectNameInput = document.querySelector('#project-name');
const projectFeedback = document.querySelector('#project-feedback');
const ticketLinksForm = document.querySelector('#project-ticket-links');
const ticketUrlInput = document.querySelector('#project-ticket-url-prefix');
const ticketUrlFeedback = document.querySelector('#project-ticket-url-feedback');
const saveProjectButton = document.querySelector('#save-project');
const ticketSearch = document.querySelector('#ticket-search');
const clearSearch = document.querySelector('#clear-search');
const searchCount = document.querySelector('#search-count');
const deleteProjectButton = document.querySelector('#delete-project');
const blockedFilter = document.querySelector('#blocked-filter');
const boardFilterButton = document.querySelector('#board-filters-button');
const boardFilterPanel = document.querySelector('#board-filters');
const boardFilterControls = document.querySelector('#board-filter-controls');
const clearFilters = document.querySelector('#clear-filters');
const statuses = ['TODO', 'DOING', 'DONE'];
const savedTickets = new Map();
const pendingTickets = new Set();
const editingTickets = new Set();
const savedProjects = new Map();
const ticketTimeTotals = new Map();
const boardView = document.querySelector('#board-view');
const board = document.querySelector('#board');
const laneCreateButtons = board.querySelectorAll('.lane-create');
const mobileBoard = matchMedia('(max-width: 800px)');
const ticketDragType = 'application/x-workboard-ticket';
let draggedTicket = null;
let dropColumn = null;
let dropMarker = null;
let dropEdge = null;
let boardOrder = {};
let positioningTicket = false;
const boardStatusOptions = document.querySelector('.board-status-options');
const boardStatusButtons = new Map([...boardStatusOptions.querySelectorAll('button')]
    .map(control => [control.dataset.lane, control]));
const newMobileTicket = document.querySelector('#new-mobile-ticket');
const boardStatusLabels = { TODO: 'To do', DOING: 'In progress', DONE: 'Done' };
const timesheetsView = document.querySelector('#timesheets-view');
const projectTicketsView = document.querySelector('#project-tickets-view');
const workspaceLinks = [...document.querySelectorAll('[data-workspace-page]')];
const exportView = document.querySelector('#export-view');
const statisticsView = document.querySelector('#statistics-view');
const paletteTrigger = document.querySelector('#open-command-palette');
const projectShortcuts = document.querySelector('#project-shortcuts');
const newBoardTicket = document.querySelector('#new-board-ticket');
const newTicketDialog = document.querySelector('#new-ticket-dialog');
const newTicketForm = document.querySelector('#new-ticket-form');
const newTicketProject = document.querySelector('#new-ticket-project');
const newTicketFeedback = document.querySelector('#new-ticket-feedback');
let ticketComposerSource = null;
const startNewProject = document.querySelector('#start-new-project');
let boardNeedsRefresh = false;
let boardCatalogReady = false;
let dropdownStorageKey = null;
let dropdownPreferences = {};
let currentAccount = null;
let sessionGeneration = 0;
let authMode = 'login';
let authBusy = false;
const landing = document.querySelector('#landing');
const workspaceHeader = document.querySelector('#workspace-header');
const sessionCheck = document.querySelector('#session-check');
const sessionMessage = document.querySelector('#session-message');
const authPanel = document.querySelector('#auth-panel');
const authClose = document.querySelector('#auth-close');
const authForm = document.querySelector('#auth-form');
const authFeedback = document.querySelector('#auth-feedback');
const authPassword = document.querySelector('#auth-password');
const togglePassword = document.querySelector('#toggle-password');
const authSubmit = document.querySelector('#auth-submit');
const authSwitch = document.querySelector('#auth-switch');
const retrySession = document.querySelector('#retry-session');
const workspace = document.querySelector('#workspace');
const workspaceRail = document.querySelector('#workspace-rail');
const workspaceDrawer = document.querySelector('#workspace-drawer');
const openDrawer = document.querySelector('#open-workspace-drawer');
const closeDrawer = document.querySelector('#close-workspace-drawer');
const logoutButton = document.querySelector('#logout');
const deleteAccountButton = document.querySelector('#delete-account');
const deleteAccountDialog = document.querySelector('#delete-account-dialog');
const deleteAccountEmail = document.querySelector('#delete-account-email');
const deleteAccountFeedback = document.querySelector('#delete-account-feedback');
const cancelDeleteAccount = document.querySelector('#cancel-delete-account');
const confirmDeleteAccount = document.querySelector('#confirm-delete-account');
const workspaceAccount = document.querySelector('#workspace-account');
const accountTrigger = document.querySelector('#account-trigger');
const accountMenu = document.querySelector('#account-menu');
const accountFeedback = document.querySelector('#account-feedback');
let dropdownsRestored = false;
let refreshing = false;
let pendingCreates = 0;
let projectCatalogReady = false;
let pendingProject = false;

function readDropdownPreferences() {
    try {
        const saved = JSON.parse(localStorage.getItem(dropdownStorageKey));
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
        return {
            filter: typeof saved.filter === 'string' ? saved.filter : 'all',
            managed: typeof saved.managed === 'string' ? saved.managed : '',
            boardLane: statuses.includes(saved.boardLane) ? saved.boardLane : statuses[0],
            boardOrder: Object.fromEntries(statuses.flatMap(status => {
                const ids = saved.boardOrder?.[status];
                return Array.isArray(ids) ? [[status, [...new Set(ids.filter(id => typeof id === 'string'))]]] : [];
            })),
            create: Object.fromEntries(statuses.flatMap(status =>
                typeof saved.create?.[status] === 'string' ? [[status, saved.create[status]]] : []))
        };
    } catch {
        return {};
    }
}

function persistDropdownPreferences() {
    if (!dropdownStorageKey || !currentAccount) return;
    dropdownPreferences.filter = projectFilter.value;
    if (projectCatalogReady && dropdownsRestored) {
        dropdownPreferences.managed = managedProjectId;
        for (const [status, projectId] of Object.entries(dropdownPreferences.create ?? {})) {
            if (projectId && !savedProjects.has(projectId)) dropdownPreferences.create[status] = '';
        }
    }
    try {
        localStorage.setItem(dropdownStorageKey, JSON.stringify(dropdownPreferences));
    } catch {}
}

function restoreDropdownPreferences() {
    if (!dropdownsRestored) {
        const filter = dropdownPreferences.filter ?? 'all';
        projectFilter.value = projectFilter.options.some(option => option.value === filter) ? filter : 'all';
        managedProjectId = savedProjects.has(dropdownPreferences.managed) ? dropdownPreferences.managed : '';
        updateProjectForm();
        dropdownsRestored = projectCatalogReady;
        applyProjectFilter(Boolean(filter !== 'all'));
    }
    if (projectCatalogReady) persistDropdownPreferences();
}

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function button(text, className, label) {
    const node = element('button', className, text);
    node.type = 'button';
    if (label) node.setAttribute('aria-label', label);
    return node;
}

function actionButton(text, iconName, className, label) {
    const control = button('', className, label);
    control.append(createIcon(iconName));
    if (text) control.append(element('span', '', text));
    return control;
}

function textFieldError(field, label, maxLength = 200) {
    if (!field.value.trim()) return label + ' cannot be blank.';
    if (field.value.length > maxLength) return label + ' cannot exceed ' + maxLength + ' characters.';
    return '';
}

function setFieldError(field, message) {
    const id = field.id + '-error';
    const descriptions = (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(value => value && value !== id);
    let error = document.getElementById(id);
    if (message) {
        if (!error) {
            error = element('p', 'field-error');
            error.id = id;
            const dateGroup = field.closest('.entry-datetime');
            if (dateGroup) dateGroup.append(error);
            else (field.closest('.project-name-controls') ?? field).after(error);
        }
        error.textContent = message;
        descriptions.push(id);
        field.setAttribute('aria-invalid', 'true');
    } else {
        error?.remove();
        field.removeAttribute('aria-invalid');
    }
    if (descriptions.length) field.setAttribute('aria-describedby', descriptions.join(' '));
    else field.removeAttribute('aria-describedby');
    return Boolean(message);
}

function hideSnackbar() {
    clearTimeout(snackbarTimeout);
    if (snackbar.matches(':popover-open')) snackbar.hidePopover();
    snackbar.textContent = '';
}

function showSnackbar(message) {
    clearTimeout(snackbarTimeout);
    if (!snackbar.matches(':popover-open')) snackbar.showPopover();
    snackbar.textContent = message;
    snackbarTimeout = setTimeout(hideSnackbar, 6000);
}

function showFeedback(message, error = false) {
    feedback.textContent = message;
    feedback.classList.toggle('error', error);
    feedback.classList.toggle('sr-only', message === 'Tickets refreshed.');
}

function apiErrorMessage(response, data, body) {
    const text = value => typeof value === 'string' ? value.trim() : '';
    const labels = {
        title: 'Title',
        status: 'Status',
        blocked: 'Blocked',
        blockedNote: 'Blocking reason',
        projectId: 'Project',
        ticketId: 'Ticket',
        activityTitle: 'Activity title',
        startTime: 'Start',
        endTime: 'End',
        externalTicketNumber: 'Ticket number',
        newTicketTitle: 'New ticket title',
        name: 'Project name',
        email: 'Email',
        password: 'Password'
    };
    const violations = Array.isArray(data?.violations)
        ? data.violations.flatMap(item => {
            const message = text(item?.message);
            if (!message) return [];
            const path = text(item?.field);
            const field = path.split('.').pop();
            return [path ? `${labels[field] || path}: ${message}` : message];
        })
        : [];
    if (violations.length) {
        return `HTTP ${response.status}:\n${[...new Set(violations)].join('\n')}`;
    }

    const detail = text(data?.detail) || text(data?.message) || text(data?.error)
        || text(data?.details).split('\n')[0] || text(data?.title) || text(data);
    const plainText = data === null && !response.headers.get('content-type')?.includes('html')
        && !body.trimStart().startsWith('<') ? body.trim() : '';
    const fallback = response.status >= 500
        ? 'The server could not process the request. Check the server logs for the cause.'
        : response.status === 400 || response.status === 422
            ? 'The server rejected the submitted values without an explanation. The API must return a validation message.'
            : response.status === 404
                ? 'This item could not be found. Refresh the board and try again.'
                : 'The server rejected the request without an explanation.';
    return `HTTP ${response.status}: ${(detail || plainText || fallback).slice(0, 1500)}`;
}

async function api(path = '', options = {}, resource = 'tickets') {
    const generation = sessionGeneration;
    const method = (options.method ?? 'GET').toUpperCase();
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-Workboard-Request', '1');
    let response;
    let body;
    try {
        response = await fetch(`/api/${resource}${path}`, {
            ...options,
            method,
            credentials: 'same-origin',
            headers
        });
        body = await response.text();
    } catch {
        throw new Error('Could not read a response from the API. Check your connection and refresh the board to confirm the saved state.');
    }
    let data;
    try {
        data = body ? JSON.parse(body) : null;
    } catch {
        data = null;
    }
    if (resource !== 'auth' && generation !== sessionGeneration) {
        throw new Error('The session changed. Log in again to continue.');
    }
    if (!response.ok) {
        const error = new Error(apiErrorMessage(response, data, body));
        error.status = response.status;
        if (response.status === 401 && resource !== 'auth') {
            showSignedOut('Your session has expired. Log in again to continue.', true);
        }
        throw error;
    }
    if (body && data === null && response.status !== 204) {
        throw new Error('The server returned an unexpected response. Refresh to check the saved state.');
    }
    return data;
}

function searchApi(resource, filters = {}, { signal } = {}) {
    return api('/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filters),
        signal
    }, resource);
}

async function findTicket(id) {
    const { items } = await searchApi('tickets', { ids: [id], includeOlderDone: true });
    if (items.length) return items[0];
    const error = new Error('This ticket could not be found. Refresh and try again.');
    error.status = 404;
    throw error;
}

function cardFor(id) {
    return document.querySelector(`[data-ticket-id="${id}"]`);
}

function updateRefresh() {
    const busy = refreshing || pendingTickets.size > 0 || pendingCreates > 0 || pendingProject || timesheets.busy || projectTickets.busy;
    logoutButton.disabled = busy || editingTickets.size > 0 || authBusy;
    deleteAccountButton.disabled = logoutButton.disabled;
    refreshButton.disabled = busy;
    projectFilter.disabled = busy || editingTickets.size > 0;
    ticketSearch.disabled = busy || editingTickets.size > 0;
    for (const link of workspaceLinks) {
        if (ticketSearch.disabled) link.setAttribute('aria-disabled', 'true');
        else link.removeAttribute('aria-disabled');
    }
    blockedFilter.disabled = busy || editingTickets.size > 0;
    boardFilterButton.disabled = blockedFilter.disabled;
    clearFilters.disabled = busy || editingTickets.size > 0;
    clearSearch.disabled = busy || editingTickets.size > 0;
    paletteTrigger.disabled = busy || editingTickets.size > 0;
    newBoardTicket.disabled = busy || editingTickets.size > 0;
    newMobileTicket.disabled = newBoardTicket.disabled;
    for (const control of laneCreateButtons) control.disabled = newBoardTicket.disabled;
    for (const control of boardStatusButtons.values()) control.disabled = newBoardTicket.disabled;
    updateProjectAvailability();
    updateProjectShortcuts();
}

function normalizeTicket(ticket) {
    return {
        ...ticket,
        projectId: ticket.projectId ?? ticket.project?.id ?? null,
        projectName: ticket.projectName ?? ticket.project?.name ?? null
    };
}

function knownProjects() {
    const projects = new Map(savedProjects);
    for (const ticket of savedTickets.values()) {
        if (ticket.projectId && !projects.has(String(ticket.projectId))) {
            projects.set(String(ticket.projectId), { id: String(ticket.projectId), name: ticket.projectName ?? 'Unnamed project' });
        }
    }
    return [...projects.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function searchWords() {
    return [...new Set(ticketSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean))];
}

function matchesScope(ticket) {
    return (projectFilter.value === 'all'
        || (projectFilter.value === 'unassigned' ? !ticket.projectId : String(ticket.projectId) === projectFilter.value))
        && (blockedFilter.getAttribute('aria-pressed') !== 'true' || ticket.blocked);
}

function matchesView(ticket) {
    const content = [ticket.title, ticket.externalTicketNumber, ticket.projectName, ticket.blockedNote, ticket.id]
        .filter(Boolean).join(' ').toLocaleLowerCase();
    return matchesScope(ticket) && searchWords().every(word => content.includes(word));
}

function highlightSearch(node, text) {
    if (!node) return;
    const words = searchWords();
    node.replaceChildren();
    if (!words.length) { node.textContent = text; return; }
    const pattern = new RegExp(words.sort((a, b) => b.length - a.length)
        .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
    let offset = 0;
    for (const match of text.matchAll(pattern)) {
        node.append(document.createTextNode(text.slice(offset, match.index)), element('mark', '', match[0]));
        offset = match.index + match[0].length;
    }
    node.append(document.createTextNode(text.slice(offset)));
}

function updateProjectFilter() {
    const selected = projectFilter.value;
    projectFilter.setOptions([{ value: 'all', textContent: 'All projects' }, { value: 'unassigned', textContent: 'Unassigned' },
        ...knownProjects().map(project => ({ value: project.id, textContent: project.name }))]);
    projectFilter.value = [...projectFilter.options].some(option => option.value === selected) ? selected : 'all';
}

function applyProjectFilter(revealMatch = false) {
    closeTicketMenus();
    for (const ticket of savedTickets.values()) {
        const card = cardFor(ticket.id);
        if (card) {
            card.hidden = !matchesView(ticket);
            highlightSearch(card.querySelector('.ticket-title'), ticket.title);
            highlightSearch(card.querySelector('.ticket-number-label'), ticket.externalTicketNumber ?? '');
            highlightSearch(card.querySelector('.project-badge'), ticket.projectId ? ticket.projectName ?? 'Unnamed project' : 'Unassigned');
            highlightSearch(card.querySelector('.blocker-preview'), ticket.blockedNote ?? '');
        }
    }
    const tickets = [...savedTickets.values()];
    const count = tickets.filter(matchesView).length;
    const scopeCount = tickets.filter(matchesScope).length;
    const query = ticketSearch.value.trim();
    const controlsActive = projectFilter.value !== 'all' || blockedFilter.getAttribute('aria-pressed') === 'true';
    const filtered = controlsActive || query;
    clearFilters.hidden = !filtered;
    boardFilterButton.classList.toggle('has-filters', controlsActive);
    boardFilterButton.setAttribute('aria-label', controlsActive ? 'Filters, active' : 'Filters');
    clearSearch.hidden = !ticketSearch.value;
    searchCount.hidden = !query;
    searchCount.textContent = `${count} / ${scopeCount}`;
    document.querySelector('#search-shortcut').hidden = Boolean(ticketSearch.value);
    const countLabel = query ? `${count} of ${scopeCount} ${scopeCount === 1 ? 'ticket' : 'tickets'}` : `${count} ${count === 1 ? 'ticket' : 'tickets'}`;
    boardFilterStatus.textContent = filtered ? `${countLabel}${projectFilter.value !== 'all' ? ` · ${projectFilter.selectedOptions[0].textContent}` : ''}${blockedFilter.getAttribute('aria-pressed') === 'true' ? ' · Blocked' : ''}${query ? ` for “${query}”` : ''}` : '';
    updateColumns();
    if (revealMatch && mobileBoard.matches && filtered) revealMatchingBoardLane();
    updateProjectShortcuts();
}

function renderProjectShortcuts() {
    const projects = [...savedProjects.values()].sort((first, second) => first.name.localeCompare(second.name));
    const shortcuts = [{ id: 'all', name: 'All projects' }, ...projects];
    projectShortcuts.replaceChildren(...shortcuts.map(project => {
        const shortcut = button(project.name, 'quiet project-shortcut');
        shortcut.dataset.projectId = project.id;
        shortcut.title = project.name;
        shortcut.addEventListener('click', () => {
            if (boardView.hidden) {
                timesheets.setProjectFilter(project.id === 'all' ? '' : project.id);
            } else {
                projectFilter.value = project.id;
                projectFilter.dispatchEvent(new Event('change'));
            }
        });
        return shortcut;
    }));
    updateProjectShortcuts();
}

function updateProjectShortcuts() {
    const selected = timesheetsView.hidden ? projectFilter.value : timesheets.projectFilterId || 'all';
    projectShortcuts.querySelectorAll('button').forEach(shortcut => {
        shortcut.setAttribute('aria-pressed', String(shortcut.dataset.projectId === selected));
        shortcut.disabled = ticketSearch.disabled || !projectCatalogReady;
    });
}

function populateProjectSelect(select, selected, emptyLabel = 'Unassigned') {
    select.setOptions([{ value: '', textContent: emptyLabel },
        ...knownProjects().map(project => ({ value: project.id, textContent: project.name }))]);
    select.value = selected ?? '';
    if (select.selectedIndex < 0) select.value = '';
    select.disabled = !projectCatalogReady;
}

function syncProjectControls() {
    document.querySelectorAll('.ticket-project-select').forEach(select => {
        const ticket = savedTickets.get(select.dataset.projectTicketId);
        populateProjectSelect(select, ticket?.projectId);
    });
    if (projectCatalogReady && !savedProjects.has(managedProjectId)) managedProjectId = '';
    populateProjectSelect(newTicketProject, newTicketProject.value);
    updateProjectForm();
}

function renderProjectDirectory() {
    const counts = new Map();
    for (const ticket of savedTickets.values()) {
        if (ticket.projectId) counts.set(ticket.projectId, (counts.get(ticket.projectId) ?? 0) + 1);
    }
    const projects = [...savedProjects.values()].sort((first, second) => first.name.localeCompare(second.name));
    const query = projectSearch.value.trim().toLocaleLowerCase();
    const matches = projects.filter(project => project.name.toLocaleLowerCase().includes(query));
    projectDirectorySearch.hidden = !projects.length;
    clearProjectSearch.hidden = !projectSearch.value;
    projectDirectoryEmpty.hidden = Boolean(matches.length);
    projectDirectoryEmpty.textContent = !projectCatalogReady ? 'Projects could not be loaded.'
        : projects.length ? 'No projects match your search.' : 'No projects yet. Create a project to get started.';
    projectDirectory.replaceChildren(...matches.map(project => {
        const row = element('li');
        const control = button('', 'quiet project-directory-item', project.name);
        control.dataset.projectId = project.id;
        control.setAttribute('aria-pressed', String(project.id === managedProjectId));
        const count = counts.get(project.id) ?? 0;
        control.setAttribute('aria-description', `${count} ${count === 1 ? 'ticket' : 'tickets'} on the board`);
        control.append(createIcon('folder'), element('span', 'project-directory-name', project.name),
            element('span', 'project-directory-count', String(count)));
        control.lastElementChild.setAttribute('aria-hidden', 'true');
        row.append(control);
        return row;
    }));
}

function ticketUrlStorageKey(projectId) {
    return 'workboard.ticket-url.v1.' + currentAccount.id + '.' + projectId;
}

function getTicketUrlPrefix(projectId) {
    if (!projectId || !currentAccount) return '';
    try {
        return localStorage.getItem(ticketUrlStorageKey(projectId)) ?? '';
    } catch {
        return '';
    }
}

function updateProjectForm() {
    const project = savedProjects.get(managedProjectId);
    const showDetails = Boolean(project) || creatingProject;
    projectsView.dataset.panel = showDetails ? 'details' : 'directory';
    projectsView.classList.toggle('creating-project', creatingProject);
    projectDetails.hidden = !showDetails;
    projectSelectionEmpty.hidden = showDetails || !savedProjects.size;
    projectNameInput.value = project?.name ?? '';
    setFieldError(projectNameInput, '');
    ticketLinksForm.hidden = !project;
    ticketUrlInput.value = getTicketUrlPrefix(project?.id);
    ticketUrlInput.removeAttribute('aria-invalid');
    ticketUrlFeedback.textContent = '';
    projectDetailHeading.textContent = project?.name ?? 'New project';
    saveProjectButton.textContent = project ? 'Save name' : 'Create project';
    projectDeleteSettings.hidden = !project;
    deleteProjectButton.hidden = !project;
    const assignedCount = project ? [...savedTickets.values()].filter(ticket => String(ticket.projectId) === managedProjectId).length : 0;
    projectDeleteNote.hidden = !assignedCount;
    projectOverview.hidden = !project;
    openProjectTickets.href = project ? projectTicketsHash(project.id) : '#tickets';
    projectCount.hidden = !project;
    projectCount.textContent = `${assignedCount} ${assignedCount === 1 ? 'ticket' : 'tickets'} on the board`;
    renderProjectDirectory();
    updateProjectAvailability();
}

function updateProjectAvailability() {
    const disabled = pendingProject || refreshing || !projectCatalogReady;
    for (const control of projectsView.querySelectorAll('button:not(#refresh), input')) control.disabled = disabled;
    deleteProjectButton.disabled = disabled || !projectDeleteNote.hidden;
}

async function loadProjects() {
    try {
        const projects = (await searchApi('projects')).items;
        if (!Array.isArray(projects) || projects.some(project => !project?.id || typeof project.name !== 'string')) {
            throw new Error('Expected a project list from the server.');
        }
        savedProjects.clear();
        projects.forEach(project => savedProjects.set(String(project.id), project));
        projectCatalogReady = true;
        projectNotice.hidden = true;
    } catch (error) {
        projectCatalogReady = false;
        projectNotice.textContent = 'Project management and assignment are unavailable. You can still view and filter existing assignments. Refresh the board to retry.';
        projectNotice.hidden = false;
        projectFeedback.textContent = error.message;
        projectFeedback.classList.add('error');
    }
    syncProjectControls();
    timesheets.updateProjects();
    renderProjectShortcuts();
}

function updateColumns() {
    for (const status of statuses) {
        const column = document.querySelector(`[data-status="${status}"]`);
        const cards = column.querySelector('.cards');
        const count = cards.querySelectorAll('.ticket:not([hidden])').length;
        column.querySelector('.count').textContent = count;
        const lane = boardStatusButtons.get(status);
        lane.querySelector('span').textContent = count;
        lane.setAttribute('aria-label', boardStatusLabels[status] + ', ' + count + (count === 1 ? ' ticket' : ' tickets'));
        cards.querySelector('.empty')?.remove();
        if (!count) {
            const filtered = projectFilter.value !== 'all' || ticketSearch.value.trim() || blockedFilter.getAttribute('aria-pressed') === 'true';
            const empty = element('div', 'empty');
            empty.append(element('strong', '', filtered ? 'No matching tickets' : 'No tickets'));
            cards.append(empty);
        }
    }
}

function selectBoardLane(status, remember = false) {
    board.dataset.activeLane = status;
    for (const [lane, control] of boardStatusButtons) control.setAttribute('aria-pressed', String(lane === status));
    newMobileTicket.setAttribute('aria-label', 'New ticket in ' + boardStatusLabels[status]);
    if (remember) {
        dropdownPreferences.boardLane = status;
        persistDropdownPreferences();
    }
}

function revealMatchingBoardLane() {
    const hasMatches = status => boardStatusButtons.get(status).querySelector('span').textContent !== '0';
    if (hasMatches(board.dataset.activeLane)) return;
    const match = statuses.find(hasMatches);
    if (match) selectBoardLane(match);
}

boardStatusOptions.addEventListener('click', event => {
    const control = event.target.closest('button[data-lane]');
    if (!control || control.disabled) return;
    closeTicketMenus();
    selectBoardLane(control.dataset.lane, true);
});

boardStatusOptions.addEventListener('keydown', event => {
    const current = statuses.indexOf(event.target.dataset.lane);
    if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? statuses.length - 1
        : (current + (event.key === 'ArrowLeft' ? -1 : 1) + statuses.length) % statuses.length;
    event.preventDefault();
    const control = boardStatusButtons.get(statuses[next]);
    control.focus();
    control.click();
});

mobileBoard.addEventListener('change', () => {
    if (!mobileBoard.matches) return;
    clearTicketDrag();
    const focused = document.activeElement?.closest('.column');
    if (focused) selectBoardLane(focused.dataset.status);
    else if (ticketSearch.value.trim() || projectFilter.value !== 'all' || blockedFilter.getAttribute('aria-pressed') === 'true') {
        revealMatchingBoardLane();
    }
});

function ticketCards(status) {
    return board.querySelector('[data-status="' + status + '"] .cards');
}

function compareTicketOrder(status) {
    const positions = new Map((boardOrder[status] ?? []).map((id, index) => [id, index]));
    return (left, right) => (positions.get(left) ?? positions.size) - (positions.get(right) ?? positions.size)
        || (left < right ? -1 : Number(left > right));
}

function visibleLaneCards(cards) {
    return [...cards.querySelectorAll('.ticket:not([hidden])')];
}

function reconcileBoardOrder() {
    const focused = document.activeElement;
    for (const status of statuses) {
        const cards = ticketCards(status);
        const compare = compareTicketOrder(status);
        const sorted = [...cards.querySelectorAll('.ticket')]
            .sort((left, right) => compare(left.dataset.ticketId, right.dataset.ticketId));
        sorted.forEach((card, index) => {
            if (cards.children[index] !== card) cards.insertBefore(card, cards.children[index] ?? null);
        });
    }
    if (focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
}

function positionTicket(id, status, beforeId) {
    if (positioningTicket || !canMove(id)) return;
    runCard(id, async () => {
        positioningTicket = true;
        try {
            const result = await api('/' + encodeURIComponent(id) + '/board-position', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status, beforeId })
            });
            boardOrder = result.boardOrder;
            placeTicket(result.ticket);
            reconcileBoardOrder();
            if (mobileBoard.matches && matchesView(savedTickets.get(id))) selectBoardLane(status, true);
            showSnackbar('Ticket order saved.');
        } finally {
            positioningTicket = false;
        }
    }, '.ticket-menu-trigger');
}

function adjustTicketPosition(id, offset) {
    if (!canMove(id)) return;
    const card = cardFor(id);
    const status = savedTickets.get(id).status;
    const visible = visibleLaneCards(card.parentElement);
    const index = visible.indexOf(card);
    if (index < 0 || !visible[index + offset]) return;
    const before = visible[index + (offset < 0 ? -1 : 2)]?.dataset.ticketId ?? null;
    closeTicketMenus();
    positionTicket(id, status, before);
}

function placeTicket(ticket, focusTarget, refreshFilters = true) {
    ticket = normalizeTicket(ticket);
    const id = String(ticket.id);
    savedTickets.set(id, ticket);
    const oldCard = cardFor(id);
    const card = ticketCard(ticket);
    const cards = ticketCards(ticket.status);
    if (oldCard?.parentElement === cards) {
        oldCard.replaceWith(card);
    } else {
        oldCard?.remove();
        const compare = compareTicketOrder(ticket.status);
        const next = [...cards.querySelectorAll(".ticket")].find(item => compare(id, item.dataset.ticketId) < 0);
        cards.insertBefore(card, next ?? null);
    }
    if (refreshFilters) {
        updateProjectFilter();
        applyProjectFilter();
    }
    if (focusTarget) card.querySelector(focusTarget)?.focus();
}

async function runCard(id, action, focusTarget = '.ticket-title') {
    id = String(id);
    if (refreshing || pendingTickets.has(id)) return;
    const card = cardFor(id);
    const focused = document.activeElement;
    const controls = [...card.querySelectorAll('project-picker, button, input, textarea')];
    const disabled = controls.map(control => control.disabled);
    pendingTickets.add(id);
    updateRefresh();
    card.setAttribute('aria-busy', 'true');
    controls.forEach(control => { control.disabled = true; });
    const message = card.querySelector('.ticket-feedback');
    message.classList.remove('error', 'sr-only');
    message.textContent = 'Saving…';
    let saved = false;
    try {
        await action();
        saved = true;
    } catch (error) {
        const currentMessage = cardFor(id)?.querySelector('.ticket-feedback') ?? message;
        currentMessage.textContent = error.message;
        currentMessage.classList.remove('sr-only');
        currentMessage.classList.add('error');
        const projectSelect = cardFor(id)?.querySelector('.ticket-project-select');
        if (projectSelect) projectSelect.value = savedTickets.get(id)?.projectId ?? '';
        if (cardFor(id)?.hidden) showFeedback(error.message, true);
    } finally {
        pendingTickets.delete(id);
        updateRefresh();
        if (card.isConnected) {
            card.removeAttribute('aria-busy');
            controls.forEach((control, index) => { control.disabled = disabled[index]; });
        }
        if (cardFor(id)?.hidden) {
            (mobileBoard.matches ? boardFilterButton : projectFilter).focus();
        } else if (document.activeElement === document.body || card.contains(document.activeElement)) {
            if (saved) cardFor(id)?.querySelector(focusTarget)?.focus();
            else if (focused?.isConnected) {
                const target = focused.closest('[hidden]') ? card.querySelector('.ticket-menu-trigger') : focused;
                target?.focus();
            }
        }
    }
}

async function updateTicket(current, changes) {
    return api('/' + encodeURIComponent(current.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title: current.title,
            status: current.status,
            blocked: current.blocked,
            blockedNote: current.blockedNote,
            projectId: current.projectId,
            ...changes
        })
    });
}

async function saveTicket(id, changes) {
    const current = savedTickets.get(String(id));
    await updateTicket(current, changes);
    const ticket = normalizeTicket(await findTicket(id));
    editingTickets.delete(String(id));
    placeTicket(ticket);
    const expectedProjectId = Object.hasOwn(changes, 'projectId') ? changes.projectId : current.projectId;
    if (ticket.projectId !== expectedProjectId) {
        throw new Error('The ticket was saved, but its project assignment was not applied. Refresh the board before trying again.');
    }
    showSnackbar(matchesView(ticket) ? 'Ticket saved.' : 'Ticket saved. It is now outside the selected project view.');
}

function canMove(id, status = null) {
    const ticket = savedTickets.get(id);
    return ticket && !refreshing && !pendingTickets.has(id) && !editingTickets.has(id)
        && (status === null || ticket.status !== status);
}

function moveTicket(id, status) {
    if (!canMove(id, status)) return;
    runCard(id, async () => {
        await saveTicket(id, { status });
        const saved = savedTickets.get(id);
        if (mobileBoard.matches && saved?.status === status && matchesView(saved)) {
            selectBoardLane(status, true);
            cardFor(id)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
    }, '.ticket-menu-trigger');
}

function highlightDropColumn(column) {
    if (dropColumn === column) return;
    dropColumn?.classList.remove('is-drop-target');
    dropColumn = column;
    dropColumn?.classList.add('is-drop-target');
}

function getDropPosition(event) {
    const column = event.target.closest('.column');
    if (!column || positioningTicket || !canMove(draggedTicket.dataset.ticketId)) return null;
    const status = column.dataset.status;
    const cards = ticketCards(status);
    const candidates = visibleLaneCards(cards).filter(card => card !== draggedTicket);
    const before = candidates.find(card => {
        const { top, height } = card.getBoundingClientRect();
        return event.clientY < top + height / 2;
    });
    return { column, status, before, marker: before ?? candidates.at(-1), edge: before ? 'before' : 'after' };
}

function highlightDropPosition(position) {
    highlightDropColumn(position?.column ?? null);
    const marker = position?.marker ?? null;
    const edge = position?.edge ?? null;
    if (marker === dropMarker && edge === dropEdge) return;
    dropMarker?.classList.remove('is-drop-before', 'is-drop-after');
    dropMarker = marker;
    dropEdge = edge;
    if (dropMarker) dropMarker.classList.add('is-drop-' + dropEdge);
}

function clearTicketDrag() {
    draggedTicket?.classList.remove('is-dragging');
    draggedTicket = null;
    highlightDropPosition(null);
}

board.addEventListener('dragstart', event => {
    const handle = event.target.closest('.ticket-drag-handle');
    if (!handle) return;
    const card = handle.closest('.ticket');
    const id = card.dataset.ticketId;
    if (mobileBoard.matches || positioningTicket || !canMove(id)) {
        event.preventDefault();
        return;
    }

    clearTicketDrag();
    closeTicketMenus();
    draggedTicket = card;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(ticketDragType, id);
    const bounds = card.getBoundingClientRect();
    event.dataTransfer.setDragImage(card, event.clientX - bounds.left, event.clientY - bounds.top);
    card.classList.add('is-dragging');
});

board.addEventListener('dragover', event => {
    if (!draggedTicket) return;
    const position = getDropPosition(event);
    highlightDropPosition(position);
    if (!position) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
});

board.addEventListener('dragleave', event => {
    if (dropColumn?.contains(event.target) && !dropColumn.contains(event.relatedTarget)) {
        highlightDropPosition(null);
    }
});

board.addEventListener('drop', event => {
    if (!draggedTicket) return;
    event.preventDefault();
    const id = draggedTicket.dataset.ticketId;
    const position = getDropPosition(event);
    clearTicketDrag();
    if (!position || event.dataTransfer.getData(ticketDragType) !== id) return;

    const { status, before } = position;
    const beforeId = before?.dataset.ticketId ?? null;
    if (savedTickets.get(id).status !== status) {
        positionTicket(id, status, beforeId);
    } else {
        const visible = visibleLaneCards(ticketCards(status));
        const card = cardFor(id);
        if ((visible[visible.indexOf(card) + 1] ?? null) === (before ?? null)) return;
        positionTicket(id, status, beforeId);
    }
});

board.addEventListener('dragend', clearTicketDrag);

function openInlineEditor(id, mode) {
    if (refreshing || pendingTickets.has(id) || editingTickets.has(id)) return;
    const ticket = savedTickets.get(id);
    const card = cardFor(id);
    editingTickets.add(id);
    updateRefresh();
    card.classList.add('editing');
    closeTicketMenus();
    card.querySelectorAll('button').forEach(control => { control.disabled = true; });
    card.querySelector('.ticket-feedback').textContent = '';
    const original = card.querySelector(mode === 'title' ? '.ticket-heading' : '.blocker-section');
    original.hidden = true;
    const form = element('form', 'inline-editor');
    form.noValidate = true;
    const field = element('textarea');
    field.id = `edit-${mode}-${id}`;
    field.name = mode;
    field.value = mode === 'title' ? ticket.title : ticket.blockedNote ?? '';
    field.rows = mode === 'title' ? 2 : 3;
    field.required = true;
    if (mode === 'title') field.autocomplete = 'off';
    const label = element('label', mode === 'title' ? 'sr-only' : '', mode === 'title' ? 'Ticket title' : 'What is blocking this ticket?');
    label.htmlFor = field.id;
    const hint = element('p', 'hint', 'Ctrl/⌘ + Enter to save · Esc to cancel');
    hint.id = `edit-help-${id}`;
    field.setAttribute('aria-describedby', hint.id);
    const actions = element('div', 'inline-actions');
    const save = button('Save', '', `Save ${mode} for ticket ${id}`);
    save.type = 'submit';
    const cancel = button('Cancel', 'quiet');
    const cancelEdit = () => {
        if (pendingTickets.has(id)) return;
        editingTickets.delete(id);
        updateRefresh();
        placeTicket(savedTickets.get(id), mode === 'title' ? '.ticket-title' : '.ticket-menu-trigger');
    };
    cancel.addEventListener('click', cancelEdit);
    form.addEventListener('keydown', event => {
        if (event.isComposing) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            cancelEdit();
        } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    const fieldLabel = mode === 'title' ? 'Ticket title' : 'Blocking reason';
    const maxLength = mode === 'title' ? 200 : 1000;
    field.addEventListener('input', () => {
        if (field.hasAttribute('aria-invalid')) setFieldError(field, textFieldError(field, fieldLabel, maxLength));
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (setFieldError(field, textFieldError(field, fieldLabel, maxLength))) {
            field.focus();
            return;
        }
        const value = field.value;
        const changes = mode === 'title' ? { title: value } : { blocked: true, blockedNote: value };
        runCard(id, () => saveTicket(id, changes), mode === 'title' ? '.ticket-title' : '.ticket-menu-trigger');
    });
    actions.append(save, cancel);
    form.append(label, field, hint, actions);
    original.after(form);
    field.focus();
    if (mode === 'title') field.select();
}

function closeTicketMenus(except) {
    document.querySelectorAll('.ticket-menu-trigger').forEach(trigger => {
        if (trigger === except) return;
        trigger.dispatchEvent(new Event('close-ticket-menu'));
    });
}

function confirmDeletion(title, kind = 'ticket', ticketId = null) {
    const dialog = document.querySelector('#delete-dialog');
    const returnFocus = document.activeElement.closest('.ticket')?.querySelector('.ticket-menu-trigger') ?? document.activeElement;
    document.querySelector('#delete-title').textContent = `Delete ${kind}?`;
    document.querySelector('#confirm-delete').textContent = `Delete ${kind}`;
    document.querySelector('#delete-description').textContent = `“${title}” will be permanently deleted.`;
    if (ticketId) liveTimer.warnOnDeletion(dialog, new Map([[ticketId, { title }]]));
    dialog.returnValue = '';
    return new Promise(resolve => {
        dialog.addEventListener('close', () => {
            returnFocus?.focus();
            resolve(dialog.returnValue === 'delete');
        }, { once: true });
        dialog.showModal();
    });
}

document.querySelector('#cancel-delete').addEventListener('click', () => document.querySelector('#delete-dialog').close());
document.querySelector('#confirm-delete').addEventListener('click', () => document.querySelector('#delete-dialog').close('delete'));

function ticketCard(ticket) {
    const id = String(ticket.id);
    const card = element('article', `ticket${ticket.blocked ? ' blocked' : ''}`);
    card.dataset.ticketId = id;
    card.addEventListener('click', event => {
        if (event.target.closest('.ticket-drag-handle, .ticket-menu, .inline-editor, .ticket-moves, .blocker-summary, .ticket-logged-time, a')) return;
        if (editingTickets.has(id)) {
            card.querySelector('textarea[name="title"]')?.focus();
            return;
        }
        openInlineEditor(id, 'title');
    });
    const header = element('div', 'ticket-header');
    const dragHandle = element('span', 'ticket-drag-handle');
    dragHandle.draggable = true;
    dragHandle.title = 'Drag to move ticket';
    dragHandle.setAttribute('aria-hidden', 'true');
    dragHandle.append(createIcon('grip'));
    const heading = element('h3', 'ticket-heading');
    const title = button(ticket.title, 'ticket-title', `Edit title of ticket ${id}: ${ticket.title}`);
    title.title = ticket.blocked ? `Blocked: ${ticket.blockedNote}` : 'Click to edit title';
    heading.append(title);
    if (ticket.blocked) {
        const badge = element('span', 'blocked-indicator');
        badge.append(createIcon('block'));
        badge.setAttribute('role', 'img');
        badge.setAttribute('aria-label', 'Blocked');
        badge.title = 'Blocked';
        heading.prepend(badge);
    }
    const menu = element('div', 'ticket-menu');
    const trigger = actionButton('', 'more', 'quiet icon-button ticket-menu-trigger', `Actions for ticket ${id}: ${ticket.title}`);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `ticket-actions-${id}`);
    const panel = element('div', 'ticket-menu-items');
    panel.id = `ticket-actions-${id}`;
    panel.setAttribute('popover', 'manual');
    panel.append(element('p', 'ticket-reference', `#${id.slice(0, 8)}`));
    panel.querySelector('.ticket-reference').title = id;
    const projectField = element('div', 'ticket-project-field');
    const projectLabel = element('label', '', 'Project');
    const projectSelect = element('project-picker', 'ticket-project-select');
    projectSelect.id = `project-${id}`;
    projectSelect.dataset.projectTicketId = id;
    projectLabel.htmlFor = projectSelect.id;
    populateProjectSelect(projectSelect, ticket.projectId);
    projectSelect.addEventListener('change', () => {
        const projectId = projectSelect.value || null;
        runCard(id, () => saveTicket(id, { projectId }), '.ticket-menu-trigger');
    });
    projectField.append(projectLabel, projectSelect);
    panel.append(projectField);
    let hoverTimer;
    let leaveTimer;
    const isMenuOpen = () => panel.matches(':popover-open');
    const closeMenu = () => {
        clearTimeout(hoverTimer);
        clearTimeout(leaveTimer);
        projectSelect.close();
        if (isMenuOpen()) panel.hidePopover();
        trigger.setAttribute('aria-expanded', 'false');
    };
    trigger.addEventListener('close-ticket-menu', closeMenu);
    const orderActions = [-1, 1].map(offset => {
        const label = offset < 0 ? 'Move up' : 'Move down';
        const control = actionButton(label, offset < 0 ? 'up' : 'down', 'quiet ticket-order-action');
        control.addEventListener('click', () => adjustTicketPosition(id, offset));
        return control;
    });
    const openMenu = (point = null) => {
        clearTimeout(hoverTimer);
        clearTimeout(leaveTimer);
        if (!trigger.getClientRects().length || refreshing || pendingTickets.has(id) || editingTickets.has(id)) return false;
        closeTicketMenus(trigger);
        const lane = visibleLaneCards(card.parentElement);
        const index = lane.indexOf(card);
        orderActions[0].hidden = index <= 0;
        orderActions[1].hidden = index < 0 || index === lane.length - 1;
        if (!isMenuOpen()) panel.showPopover();
        if (point) positionContextPanel(panel, point);
        else positionPickerPanel(trigger, panel, { minWidth: 240, maxHeight: 420, alignEnd: true });
        trigger.setAttribute('aria-expanded', 'true');
        return true;
    };
    const rename = actionButton('Rename ticket', 'edit', 'quiet ticket-rename-action');
    rename.addEventListener('click', () => openInlineEditor(id, 'title'));
    panel.append(rename, ...orderActions);
    bindItemContext(card, title, point => {
        if (!openMenu(point)) return false;
        rename.focus({ preventScroll: true });
        return true;
    });
    trigger.addEventListener('click', () => {
        if (isMenuOpen()) closeMenu();
        else openMenu();
    });
    menu.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(leaveTimer);
        hoverTimer = setTimeout(openMenu, 250);
    });
    menu.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(hoverTimer);
        leaveTimer = setTimeout(() => {
            if (!menu.contains(document.activeElement)) closeMenu();
        }, 250);
    });
    menu.addEventListener('focusout', event => {
        if (!menu.contains(event.relatedTarget)) closeMenu();
    });
    menu.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isMenuOpen()) {
            event.preventDefault();
            closeMenu();
            trigger.focus();
        } else if (event.key === 'ArrowDown' && event.target === trigger) {
            event.preventDefault();
            openMenu();
            panel.querySelector('project-picker, button')?.focus();
        }
    });
    const remove = actionButton('Delete ticket', 'trash', 'quiet danger', `Delete ticket ${id}: ${ticket.title}`);
    remove.title = 'Delete ticket';
    remove.addEventListener('click', async () => {
        if (pendingTickets.has(id) || editingTickets.has(id) || refreshing) return;
        if (!await confirmDeletion(ticket.title, 'ticket', id)) return;
        runCard(id, async () => {
            await api(`/${id}`, { method: 'DELETE' });
            liveTimer.ticketDeleted(id);
            savedTickets.delete(id);
            card.remove();
            updateProjectFilter();
            applyProjectFilter();
            showSnackbar('Ticket deleted.');
            if (document.activeElement === document.body) {
                const lane = document.querySelector(`[data-status="${ticket.status}"]`);
                const add = lane.querySelector('.lane-create');
                (mobileBoard.matches ? newMobileTicket : add)?.focus();
            }
        });
    });
    const blocker = element('div', 'blocker-section');
    if (ticket.blocked) {
        const note = button('', 'blocker-summary', `Edit blocking reason for ticket ${id}: ${ticket.blockedNote}`);
        note.append(element('span', 'blocker-label', 'Blocked · edit reason'), element('span', 'blocker-preview', ticket.blockedNote));
        note.addEventListener('click', () => openInlineEditor(id, 'blocker'));
        const unblock = actionButton('Unblock', 'check', 'quiet unblock-action');
        unblock.addEventListener('click', () => runCard(id, () => saveTicket(id, { blocked: false, blockedNote: null }), '.ticket-menu-trigger'));
        blocker.append(note);
        panel.append(unblock);
    } else {
        const block = actionButton('Block ticket', 'block', 'quiet block-action', `Block ticket ${id}`);
        block.addEventListener('click', () => openInlineEditor(id, 'blocker'));
        panel.append(block);
    }
    const moves = element('div', 'ticket-moves');
    moves.setAttribute('role', 'group');
    moves.setAttribute('aria-label', 'Move ticket');
    const statusIndex = statuses.indexOf(ticket.status);
    for (const direction of [-1, 1]) {
        const destination = statuses[statusIndex + direction];
        if (!destination) continue;
        const labels = { TODO: 'Move to To do', DOING: direction > 0 ? 'Start ticket' : 'Reopen ticket', DONE: 'Complete ticket' };
        const move = actionButton('', direction < 0 ? 'left' : 'right', 'quiet icon-button move-action',
            `${labels[destination]}: move ticket ${id} to ${destination}`);
        move.addEventListener('click', () => moveTicket(id, destination));
        move.title = labels[destination];
        moves.append(move);
    }
    const historyAction = actionButton('Time history', 'history', 'quiet ticket-history-action');
    historyAction.addEventListener('click', () => {
        closeTicketMenus();
        timesheets.showHistory(ticket, trigger);
    });
    if (ticket.projectId && projectCatalogReady) {
        const logTime = actionButton('Log time', 'log-time', 'quiet ticket-log-action');
        logTime.addEventListener('click', () => {
            closeTicketMenus();
            trigger.focus();
            timesheets.openEditor(null, ticket);
        });
        panel.append(logTime);
    }
    panel.append(historyAction, remove);
    menu.append(trigger, panel);
    header.append(dragHandle, heading, menu);
    const message = element('p', 'ticket-feedback');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    const projectBadge = element('p', `project-badge${ticket.projectId ? '' : ' unassigned'}`,
        ticket.projectId ? ticket.projectName ?? 'Unnamed project' : 'Unassigned');
    projectBadge.title = ticket.projectName ?? 'No project assigned';
    const footer = element('div', 'ticket-footer');
    const metadata = element('div', 'ticket-activity');
    if (ticket.externalTicketNumber) metadata.append(boardTicketNumber(ticket));
    metadata.append(projectBadge);
    if (ticket.projectId && projectCatalogReady) metadata.append(liveTimer.cardButton(ticket));
    const loggedTime = ticketTimeTotals.get(id);
    if (loggedTime > 0) {
        const label = timesheets.duration(loggedTime) + ' logged';
        const timeButton = button(label, 'quiet ticket-logged-time', `Time history for ${ticket.title}: ${label}`);
        timeButton.addEventListener('click', () => timesheets.showHistory(ticket, timeButton));
        metadata.append(timeButton);
    }
    footer.append(metadata, moves);
    card.append(header, footer, blocker, message);
    return card;
}

function boardTicketNumber(ticket) {
    const number = ticket.externalTicketNumber;
    const label = createExternalTicketLink(getTicketUrlPrefix(ticket.projectId), number)
        ?? element('span', '', number);
    label.classList.add('ticket-number-label');
    return label;
}

function replaceBoardTickets(tickets) {
    const normalized = tickets.map(normalizeTicket);
    if (!editingTickets.size) {
        savedTickets.clear();
        normalized.forEach(ticket => savedTickets.set(String(ticket.id), ticket));
        for (const status of statuses) {
            const compare = compareTicketOrder(status);
            const cards = normalized.filter(ticket => ticket.status === status)
                .sort((left, right) => compare(String(left.id), String(right.id)))
                .map(ticketCard);
            ticketCards(status).replaceChildren(...cards);
        }
        return;
    }

    const incoming = new Set(normalized.map(ticket => String(ticket.id)));
    for (const id of savedTickets.keys()) {
        if (!incoming.has(id) && !editingTickets.has(id)) {
            savedTickets.delete(id);
            cardFor(id)?.remove();
        }
    }
    for (const ticket of normalized) {
        if (editingTickets.has(String(ticket.id))) savedTickets.set(String(ticket.id), ticket);
        else placeTicket(ticket, null, false);
    }
}

async function loadTickets() {
    if (!currentAccount || refreshing || pendingTickets.size || pendingCreates || pendingProject) return;
    clearTicketDrag();
    const focused = document.activeElement;
    refreshing = true;
    updateRefresh();
    try {
        await loadProjects();
        if (!currentAccount) return false;
        const { items: tickets, timeTotals: totals, boardOrder: storedOrder } = await searchApi('tickets', {
            includeTimeTotals: true, includeBoardOrder: true
        });
        if (!currentAccount) return false;
        if (!Array.isArray(tickets)) throw new Error('Expected a ticket list from the server.');
        boardOrder = storedOrder ?? {};
        let orderWarning;
        if (Object.values(dropdownPreferences.boardOrder ?? {}).some(ids => ids.length)) {
            try {
                boardOrder = await api('/board-order', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lanes: dropdownPreferences.boardOrder })
                });
                delete dropdownPreferences.boardOrder;
            } catch (error) {
                if (!currentAccount) return false;
                orderWarning = 'Could not transfer the previous ticket order. Refresh the board to retry.';
            }
        }
        if (Array.isArray(totals)) {
            ticketTimeTotals.clear();
            totals.forEach(total => ticketTimeTotals.set(String(total.ticketId), total.durationMilliseconds));
        }
        replaceBoardTickets(tickets);
        updateProjectFilter();
        applyProjectFilter();
        syncProjectControls();
        restoreDropdownPreferences();
        reconcileBoardOrder();
        boardNeedsRefresh = false;
        boardCatalogReady = true;
        showFeedback(orderWarning ?? 'Tickets refreshed.', Boolean(orderWarning));
        return projectCatalogReady;
    } catch (error) {
        boardCatalogReady = false;
        showFeedback(error.message, true);
        return false;
    } finally {
        refreshing = false;
        updateRefresh();
        if (focused === refreshButton && document.activeElement === document.body) refreshButton.focus();
    }
}

document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.ticket-menu')) closeTicketMenus();
});
board.addEventListener('scroll', event => {
    if (event.target.matches('.cards') && board.querySelector('.ticket-menu-items:popover-open')) closeTicketMenus();
}, true);
window.addEventListener('resize', () => {
    if (board.querySelector('.ticket-menu-items:popover-open')) closeTicketMenus();
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeTicketMenus();
});

async function createTicket(title, status, projectId, onCreated) {
    const created = await api('', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, status, projectId })
    });
    onCreated();
    const ticket = normalizeTicket(await findTicket(created.id));
    placeTicket(ticket);
    if (ticket.projectId !== projectId) {
        throw new Error('The ticket was created, but its project assignment was not applied. Refresh the board before trying again.');
    }
    showSnackbar(`Ticket created.${matchesView(ticket) ? '' : ' It is outside the selected project view.'}`);
    return ticket;
}

refreshButton.addEventListener('click', async () => {
    void liveTimer.sync();
    if (!exportView.hidden) return timesheets.reloadExport();
    if (!projectTicketsView.hidden) {
        await loadProjects();
        if (currentAccount && !projectTicketsView.hidden) projectTickets.open(ticketProjectFromHash());
        return;
    }
    const inTimesheets = !timesheetsView.hidden;
    const inProjects = !projectsView.hidden;
    const inStatistics = !statisticsView.hidden;
    const selected = managedProjectId;
    const draft = inProjects && projectNameInput.value !== (savedProjects.get(selected)?.name ?? '')
        ? projectNameInput.value : null;
    const linkDraft = inProjects && selected && ticketUrlInput.value !== getTicketUrlPrefix(selected)
        ? ticketUrlInput.value : null;
    const refreshed = await loadTickets();
    if (!currentAccount) return;
    if (inTimesheets && !timesheetsView.hidden) await timesheets.reload();
    if (inStatistics && !statisticsView.hidden) await statistics.reload();
    if (inProjects && !projectsView.hidden) {
        if (selected === managedProjectId) {
            if (draft !== null) projectNameInput.value = draft;
            if (linkDraft !== null) ticketUrlInput.value = linkDraft;
        }
        projectFeedback.textContent = refreshed ? 'Projects refreshed.' : feedback.classList.contains('error')
            ? feedback.textContent : 'Projects could not be loaded. Try refreshing again.';
        projectFeedback.classList.toggle('error', !refreshed);
    }
});
function openTicketComposer(status, source = null) {
    ticketComposerSource = source;
    newTicketForm.reset();
    newTicketForm.elements.status.value = status;
    setFieldError(newTicketForm.elements.title, '');
    const defaultProject = ['all', 'unassigned'].includes(projectFilter.value) ? '' : projectFilter.value;
    const project = source ? dropdownPreferences.create?.[status] ?? defaultProject : defaultProject;
    populateProjectSelect(newTicketProject, project);
    newTicketFeedback.textContent = '';
    newTicketFeedback.classList.remove('error');
    source?.focus({ preventScroll: true });
    newTicketDialog.showModal();
}

newBoardTicket.addEventListener('click', () => openTicketComposer('TODO'));
newMobileTicket.addEventListener('click', () => openTicketComposer(board.dataset.activeLane));
for (const button of laneCreateButtons) {
    button.addEventListener('click', () => openTicketComposer(button.closest('.column').dataset.status, button));
}
newTicketProject.addEventListener('change', () => {
    if (!ticketComposerSource || !projectCatalogReady) return;
    const status = ticketComposerSource.closest('.column').dataset.status;
    dropdownPreferences.create ??= {};
    dropdownPreferences.create[status] = newTicketProject.value;
    persistDropdownPreferences();
});

for (const id of ['#close-new-ticket', '#cancel-new-ticket']) {
    document.querySelector(id).addEventListener('click', () => {
        if (!newTicketForm.hasAttribute('aria-busy')) newTicketDialog.close();
    });
}
newTicketDialog.addEventListener('cancel', event => {
    if (newTicketForm.hasAttribute('aria-busy')) event.preventDefault();
});
newTicketForm.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
        event.preventDefault();
        newTicketForm.requestSubmit();
    }
});
const newTicketTitle = newTicketForm.elements.title;
newTicketTitle.addEventListener('input', () => {
    if (newTicketTitle.hasAttribute('aria-invalid')) setFieldError(newTicketTitle, textFieldError(newTicketTitle, 'Ticket title'));
});
newTicketForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (newTicketForm.hasAttribute('aria-busy')) return;
    const { title, status } = newTicketForm.elements;
    if (setFieldError(title, textFieldError(title, 'Ticket title'))) {
        title.focus();
        return;
    }
    const controls = newTicketDialog.querySelectorAll('button, textarea, input, project-picker');
    pendingCreates++;
    newTicketForm.setAttribute('aria-busy', 'true');
    controls.forEach(control => { control.disabled = true; });
    updateRefresh();
    newTicketFeedback.classList.remove('error');
    newTicketFeedback.textContent = 'Saving…';
    let ticket;
    try {
        ticket = await createTicket(title.value, status.value, newTicketProject.value || null, () => { title.value = ''; });
        newTicketDialog.close();
    } catch (error) {
        newTicketFeedback.classList.add('error');
        newTicketFeedback.textContent = error.message;
    } finally {
        pendingCreates--;
        newTicketForm.removeAttribute('aria-busy');
        controls.forEach(control => { control.disabled = false; });
        newTicketProject.disabled = !projectCatalogReady;
        updateRefresh();
        if (ticket && currentAccount) {
            if (matchesView(ticket)) {
                if (mobileBoard.matches) selectBoardLane(ticket.status, true);
                cardFor(ticket.id)?.querySelector('.ticket-title')?.focus();
            } else (mobileBoard.matches ? newMobileTicket : ticketComposerSource ?? newBoardTicket).focus();
        }
    }
});
function positionBoardFilters() {
    if (!boardFilterPanel.matches(':popover-open')) return;
    positionPickerPanel(boardFilterButton, boardFilterPanel, {
        minWidth: 288, maxHeight: 420, blockAnchor: boardFilterButton.closest('.context-bar')
    });
}

function placeBoardFilters() {
    if (boardFilterPanel.matches(':popover-open')) boardFilterPanel.hidePopover();
    if (mobileBoard.matches) boardFilterPanel.append(boardFilterControls);
    else boardFilterButton.after(boardFilterControls);
}

boardFilterPanel.addEventListener('beforetoggle', event => {
    const open = event.newState === 'open';
    boardFilterButton.setAttribute('aria-expanded', String(open));
    if (open) {
        window.addEventListener('resize', positionBoardFilters);
        window.addEventListener('scroll', positionBoardFilters, true);
        requestAnimationFrame(positionBoardFilters);
    } else {
        window.removeEventListener('resize', positionBoardFilters);
        window.removeEventListener('scroll', positionBoardFilters, true);
    }
});
mobileBoard.addEventListener('change', placeBoardFilters);
placeBoardFilters();

function updateBoardSearch() {
    if (mobileBoard.matches && !ticketSearch.value.trim()) selectBoardLane(dropdownPreferences.boardLane ?? statuses[0]);
    applyProjectFilter(true);
}

ticketSearch.addEventListener('input', event => { if (!event.isComposing) updateBoardSearch(); });
ticketSearch.addEventListener('compositionend', updateBoardSearch);
clearSearch.addEventListener('click', () => {
    ticketSearch.value = '';
    updateBoardSearch();
    ticketSearch.focus();
});
ticketSearch.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
        event.preventDefault();
        const first = document.querySelector('.ticket:not([hidden]) .ticket-title');
        if (first && mobileBoard.matches) selectBoardLane(first.closest('.column').dataset.status);
        first?.focus();
        first?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } else if (event.key === 'Escape') {
        event.preventDefault();
        ticketSearch.value = '';
        updateBoardSearch();
    }
});
blockedFilter.addEventListener('click', () => {
    closeTicketMenus();
    blockedFilter.setAttribute('aria-pressed', String(blockedFilter.getAttribute('aria-pressed') !== 'true'));
    applyProjectFilter(true);
});
clearFilters.addEventListener('click', () => {
    ticketSearch.value = '';
    blockedFilter.setAttribute('aria-pressed', 'false');
    projectFilter.value = 'all';
    if (mobileBoard.matches) selectBoardLane(dropdownPreferences.boardLane ?? statuses[0]);
    projectFilter.dispatchEvent(new Event('change'));
    if (boardFilterPanel.matches(':popover-open')) boardFilterPanel.hidePopover();
    ticketSearch.focus();
});
document.addEventListener('keydown', event => {
    const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
        && !event.target.isContentEditable && !event.target.closest('input, textarea, project-picker');
    if (!currentAccount || boardView.hidden || !slash || event.isComposing || event.defaultPrevented
        || document.querySelector('dialog[open]') || ticketSearch.disabled) return;
    event.preventDefault();
    document.querySelectorAll('project-picker').forEach(picker => picker.close());
    closeTicketMenus();
    ticketSearch.focus();
    ticketSearch.select();
});
projectFilter.addEventListener('change', () => {
    closeTicketMenus();
    applyProjectFilter(true);
    dropdownPreferences.create = {};
    persistDropdownPreferences();
});

function selectManagedProject(id, creating = false) {
    managedProjectId = id;
    creatingProject = creating;
    projectFeedback.textContent = '';
    projectFeedback.classList.remove('error');
    updateProjectForm();
    projectsLayout.scrollTop = 0;
    projectDetails.scrollTop = 0;
    persistDropdownPreferences();
}

projectSearch.addEventListener('input', renderProjectDirectory);
clearProjectSearch.addEventListener('click', () => {
    projectSearch.value = '';
    renderProjectDirectory();
    projectSearch.focus();
});

projectDirectory.addEventListener('click', event => {
    const control = event.target.closest('button[data-project-id]');
    if (!control || !savedProjects.has(control.dataset.projectId) || pendingProject || !projectCatalogReady) return;
    if (managedProjectId !== control.dataset.projectId) selectManagedProject(control.dataset.projectId);
    projectDetailHeading.focus({ preventScroll: true });
});

startNewProject.addEventListener('click', () => {
    projectSearch.value = '';
    selectManagedProject('', true);
    projectNameInput.focus({ preventScroll: true });
});

backToProjects.addEventListener('click', () => {
    const previous = managedProjectId;
    selectManagedProject('');
    const row = projectDirectory.querySelector(`[data-project-id="${CSS.escape(previous)}"]`);
    (row ?? startNewProject).focus();
});

openProjectBoard.addEventListener('click', () => {
    if (!savedProjects.has(managedProjectId)) return;
    projectFilter.value = managedProjectId;
    projectFilter.dispatchEvent(new Event('change'));
    setWorkspaceView('board', { navigate: true });
});

openProjectTickets.addEventListener('click', event => {
    if (!shouldHandleWorkspaceLink(event) || !savedProjects.has(managedProjectId)) return;
    event.preventDefault();
    setWorkspaceView('tickets', { navigate: true, projectId: managedProjectId });
});

for (const [control, destination] of [[openProjectTime, 'timesheets'], [openProjectCalendar, 'calendar']]) {
    control.addEventListener('click', () => {
        if (!savedProjects.has(managedProjectId)) return;
        timesheets.setProjectFilter(managedProjectId);
        setWorkspaceView(destination, { navigate: true });
    });
}

async function mutateProject(action, successMessage) {
    if (pendingProject || refreshing || !projectCatalogReady) return;
    const session = sessionGeneration;
    pendingProject = true;
    updateRefresh();
    projectForm.setAttribute('aria-busy', 'true');
    projectFeedback.classList.remove('error');
    projectFeedback.textContent = 'Saving…';
    try {
        const project = await action();
        if (session !== sessionGeneration) return;
        pendingProject = false;
        creatingProject = false;
        const refreshed = await loadTickets();
        if (session !== sessionGeneration) return;
        if (projectCatalogReady && project?.id && savedProjects.has(String(project.id))) {
            managedProjectId = String(project.id);
            updateProjectForm();
            persistDropdownPreferences();
        }
        projectFeedback.textContent = refreshed ? '' : 'Use Refresh projects to retry loading the list.';
        showSnackbar(successMessage);
        projectFeedback.classList.toggle('error', !refreshed);
        if (projectCatalogReady && !projectsView.hidden) {
            const target = projectDetails.hidden ? startNewProject : projectNameInput;
            target.focus({ preventScroll: true });
        }
    } catch (error) {
        if (session !== sessionGeneration) return;
        projectFeedback.textContent = error.message;
        projectFeedback.classList.add('error');
    } finally {
        if (session === sessionGeneration) {
            const draft = projectNameInput.value;
            pendingProject = false;
            projectForm.removeAttribute('aria-busy');
            updateProjectForm();
            projectNameInput.value = draft;
            updateRefresh();
        }
    }
}

projectNameInput.addEventListener('input', () => {
    if (projectNameInput.hasAttribute('aria-invalid')) setFieldError(projectNameInput, textFieldError(projectNameInput, 'Project name'));
});
projectForm.addEventListener('submit', event => {
    event.preventDefault();
    if (setFieldError(projectNameInput, textFieldError(projectNameInput, 'Project name'))) {
        projectNameInput.focus();
        return;
    }
    const id = managedProjectId;
    const name = projectNameInput.value;
    mutateProject(async () => {
        return api(id ? `/${encodeURIComponent(id)}` : '', {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
        }, 'projects');
    }, id ? 'Project renamed.' : 'Project created.');
});

ticketUrlInput.addEventListener('input', () => {
    ticketUrlInput.removeAttribute('aria-invalid');
    ticketUrlFeedback.textContent = '';
});

ticketLinksForm.addEventListener('submit', event => {
    event.preventDefault();
    const id = managedProjectId;
    if (!currentAccount || !projectCatalogReady || !savedProjects.has(id)) return;
    const prefix = ticketUrlInput.value.trim();
    const invalid = prefix && !ticketLinkUrl(prefix, 'ABC-123');
    ticketUrlFeedback.classList.toggle('error', Boolean(invalid));
    if (invalid) {
        ticketUrlFeedback.textContent = 'Enter an HTTP or HTTPS prefix without credentials, such as https://your-team.atlassian.net/browse/.';
        ticketUrlInput.setAttribute('aria-invalid', 'true');
        ticketUrlInput.focus();
        return;
    }
    try {
        const key = ticketUrlStorageKey(id);
        if (prefix) localStorage.setItem(key, prefix);
        else localStorage.removeItem(key);
    } catch {
        ticketUrlFeedback.classList.add('error');
        ticketUrlFeedback.textContent = 'This browser could not save the ticket URL prefix.';
        return;
    }
    ticketUrlInput.value = prefix;
    ticketUrlFeedback.textContent = '';
    showSnackbar(prefix ? 'Ticket links saved.' : 'Ticket links cleared.');
    for (const ticket of savedTickets.values()) {
        if (ticket.projectId !== id || !ticket.externalTicketNumber) continue;
        const label = boardTicketNumber(ticket);
        cardFor(ticket.id)?.querySelector('.ticket-number-label')?.replaceWith(label);
        highlightSearch(label, ticket.externalTicketNumber);
    }
});

deleteProjectButton.addEventListener('click', async () => {
    const id = managedProjectId;
    const project = savedProjects.get(id);
    if (!project || pendingProject || !projectCatalogReady || deleteProjectButton.disabled) return;
    if (!await confirmDeletion(project.name, 'project')) return;
    mutateProject(async () => {
        await api(`/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'projects');
        managedProjectId = '';
    }, 'Project deleted.');
});

projectFilter.setOptions([{ value: 'all', textContent: 'All projects' }, { value: 'unassigned', textContent: 'Unassigned' }]);

function showAuthMessage(message, error = false) {
    authFeedback.textContent = message;
    authFeedback.classList.toggle('error', error);
}

function setAuthMode(mode) {
    authForm.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
    authMode = mode;
    const registering = mode === 'register';
    document.querySelector('#auth-title').textContent = registering ? 'Create your account' : 'Log in to Workboard';
    document.querySelector('#auth-description').textContent = registering
        ? 'Start your private board and timesheets.' : 'Access your board, projects, and timesheets.';
    authSubmit.textContent = registering ? 'Create account' : 'Log in';
    authSwitch.textContent = registering ? 'Already have an account? Log in' : 'Create an account';
    authPassword.autocomplete = registering ? 'new-password' : 'current-password';
    authPassword.minLength = registering ? 15 : 1;
    document.querySelector('#auth-password-help').hidden = !registering;
    authPassword.value = '';
    setPasswordVisibility(false);
}

function setPasswordVisibility(visible) {
    authPassword.type = visible ? 'text' : 'password';
    togglePassword.setAttribute('aria-pressed', String(visible));
    togglePassword.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    togglePassword.textContent = visible ? 'Hide' : 'Show';
}

togglePassword.addEventListener('click', () => setPasswordVisibility(authPassword.type === 'password'));

function openAuth(mode, message = '', error = false) {
    setAuthMode(mode);
    showAuthMessage(message, error);
    authPanel.showModal();
    document.querySelector('#auth-email').focus();
}

landing.querySelectorAll('[data-auth]').forEach(button => {
    button.addEventListener('click', () => openAuth(button.dataset.auth));
});
authClose.addEventListener('click', () => authPanel.close());
authPanel.addEventListener('cancel', event => {
    if (authBusy) event.preventDefault();
});
authPanel.addEventListener('close', () => {
    authForm.reset();
    setPasswordVisibility(false);
});

function showSignedOut(message = '', error = false) {
    liveTimer.reset();
    hideSnackbar();
    sessionGeneration++;
    currentAccount = null;
    dropdownStorageKey = null;
    dropdownPreferences = {};
    boardOrder = {};
    positioningTicket = false;
    dropdownsRestored = false;
    ticketComposerSource = null;
    selectBoardLane(statuses[0]);
    workspace.hidden = true;
    clearTicketDrag();
    workspaceAccount.hidden = true;
    paletteTrigger.hidden = true;
    openDrawer.hidden = true;
    document.querySelector('.skip-link').hidden = true;
    document.querySelector('#account-email').textContent = '';
    document.querySelector('#account-avatar').textContent = '';
    if (accountMenu.matches(':popover-open')) accountMenu.hidePopover();
    accountFeedback.textContent = '';
    accountFeedback.hidden = true;
    managedProjectId = '';
    creatingProject = false;
    projectSearch.value = '';
    pendingProject = false;
    projectForm.removeAttribute('aria-busy');
    projectForm.reset();
    projectDirectory.replaceChildren();
    closeTicketMenus();
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    savedTickets.clear();
    savedProjects.clear();
    projectCatalogReady = false;
    projectFeedback.textContent = '';
    updateProjectForm();
    projectShortcuts.replaceChildren();
    ticketTimeTotals.clear();
    newTicketForm.reset();
    commandPalette.reset();
    timesheets.reset();
    statistics.reset();
    projectTickets.reset();
    boardNeedsRefresh = false;
    boardCatalogReady = false;
    document.querySelectorAll('.cards').forEach(cards => cards.replaceChildren());
    workspaceHeader.hidden = true;
    sessionCheck.hidden = true;
    const firstVisit = landing.hidden;
    landing.hidden = false;
    if (message) openAuth('login', message, error);
    if (firstVisit) window.initLandingDemo?.();
}

async function restoreSession() {
    retrySession.hidden = true;
    sessionMessage.textContent = 'Checking your session…';
    try {
        const user = await api('/me', {}, 'auth');
        if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') {
            throw new Error('The server returned an invalid account response.');
        }
        currentAccount = user;
        void liveTimer.sync();
        dropdownStorageKey = `workboard.dropdowns.v1.${user.id}`;
        dropdownPreferences = readDropdownPreferences();
        selectBoardLane(dropdownPreferences.boardLane ?? statuses[0]);
        document.querySelector('#account-email').textContent = user.email;
        const name = user.email.split('@')[0];
        const words = name.split(/[._+-]+/).filter(Boolean);
        document.querySelector('#account-avatar').textContent =
            (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
        sessionCheck.hidden = true;
        workspaceHeader.hidden = false;
        workspace.hidden = false;
        workspaceAccount.hidden = false;
        paletteTrigger.hidden = false;
        openDrawer.hidden = false;
        document.querySelector('.skip-link').hidden = false;
        const route = workspaceRoute();
        timesheets.openAccount(user.id, route === 'calendar' ? 'calendar' : 'list');
        setWorkspaceView(route);
        await loadTickets();
        if (currentAccount && !timesheetsView.hidden) await timesheets.reload();
        if (currentAccount && !statisticsView.hidden) await statistics.reload();
        if (currentAccount && !projectTicketsView.hidden) projectTickets.open(ticketProjectFromHash());
    } catch (error) {
        if (error.status === 401) {
            showSignedOut();
        } else {
            sessionMessage.textContent = error.message;
            retrySession.hidden = false;
        }
    }
}

authSwitch.addEventListener('click', () => {
    if (authBusy) return;
    setAuthMode(authMode === 'login' ? 'register' : 'login');
    showAuthMessage('');
    document.querySelector('#auth-email').focus();
});

retrySession.addEventListener('click', restoreSession);

authForm.addEventListener('input', event => event.target.removeAttribute('aria-invalid'));
authForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (authBusy) return;
    const emailField = document.querySelector('#auth-email');
    const invalid = [[emailField, 'Enter a valid email address.'],
        [authPassword, authMode === 'register' ? `Use at least ${authPassword.minLength} characters for your password.` : 'Enter your password.']]
        .find(([field]) => !field.validity.valid);
    if (invalid) {
        const [field, error] = invalid;
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        showAuthMessage(error, true);
        return;
    }
    authBusy = true;
    authClose.disabled = true;
    authForm.setAttribute('aria-busy', 'true');
    authForm.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    const email = emailField.value;
    const password = authPassword.value;
    let registered = false;
    const submit = path => api(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
    }, 'auth');
    showAuthMessage(authMode === 'register' ? 'Creating your account…' : 'Logging in…');
    try {
        if (authMode === 'register') {
            await submit('/register');
            registered = true;
        }
        await submit('/login');
        authPassword.value = '';
        window.location.reload();
    } catch (error) {
        if (registered) setAuthMode('login');
        showAuthMessage(registered ? `Your account was created. Log in to continue. ${error.message}` : error.message, true);
        authPassword.value = '';
    } finally {
        authBusy = false;
        authClose.disabled = false;
        authForm.removeAttribute('aria-busy');
        authForm.querySelectorAll('input, button').forEach(control => { control.disabled = false; });
    }
});

function closeWorkspaceDrawer() {
    if (!workspaceDrawer.open) return;
    if (accountMenu.matches(':popover-open')) accountMenu.hidePopover();
    workspaceDrawer.close();
}

function placeWorkspaceNavigation() {
    if (accountMenu.matches(':popover-open')) accountMenu.hidePopover();
    if (mobileBoard.matches) workspaceDrawer.append(workspaceRail);
    else {
        closeWorkspaceDrawer();
        workspaceDrawer.before(workspaceRail);
    }
}

openDrawer.addEventListener('click', () => {
    workspaceDrawer.showModal();
    openDrawer.setAttribute('aria-expanded', 'true');
});
closeDrawer.addEventListener('click', closeWorkspaceDrawer);
workspaceDrawer.addEventListener('click', event => {
    if (event.target === workspaceDrawer) closeWorkspaceDrawer();
});
workspaceDrawer.addEventListener('close', () => openDrawer.setAttribute('aria-expanded', 'false'));
workspaceRail.addEventListener('click', event => {
    const target = event.target.closest('.project-shortcut');
    if (target && !target.disabled) closeWorkspaceDrawer();
}, true);
mobileBoard.addEventListener('change', placeWorkspaceNavigation);
placeWorkspaceNavigation();

const workspaceThemeToggle = document.querySelector('#workspace-theme-toggle');
const workspaceThemeKey = 'workboard.workspace-theme.v1';

function setWorkspaceTheme(theme) {
    document.documentElement.dataset.workspaceTheme = theme;
    workspaceThemeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
}

try {
    setWorkspaceTheme(localStorage.getItem(workspaceThemeKey) === 'dark' ? 'dark' : 'light');
} catch {
    setWorkspaceTheme('light');
}

workspaceThemeToggle.addEventListener('click', () => {
    const theme = document.documentElement.dataset.workspaceTheme === 'dark' ? 'light' : 'dark';
    setWorkspaceTheme(theme);
    try {
        localStorage.setItem(workspaceThemeKey, theme);
    } catch {}
});

function positionAccountMenu() {
    if (accountMenu.matches(':popover-open')) positionPickerPanel(accountTrigger, accountMenu, { minWidth: 250, maxHeight: 320 });
}

accountTrigger.addEventListener('click', () => {
    if (accountMenu.matches(':popover-open')) accountMenu.hidePopover();
    else {
        accountMenu.showPopover({ source: accountTrigger });
        positionAccountMenu();
    }
});
accountMenu.addEventListener('toggle', () => {
    const open = accountMenu.matches(':popover-open');
    accountTrigger.setAttribute('aria-expanded', String(open));
    if (open) window.addEventListener('resize', positionAccountMenu);
    else window.removeEventListener('resize', positionAccountMenu);
});
accountMenu.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    accountMenu.hidePopover();
    accountTrigger.focus({ preventScroll: true });
});

logoutButton.addEventListener('click', async () => {
    if (logoutButton.disabled) return;
    accountFeedback.textContent = '';
    accountFeedback.hidden = true;
    authBusy = true;
    updateRefresh();
    try {
        await api('/logout', { method: 'POST' }, 'auth');
        showSignedOut();
        window.location.reload();
    } catch (error) {
        if (error.status === 401) {
            showSignedOut('Your session has ended. Log in to continue.');
        } else {
            accountFeedback.textContent = `Could not log out. ${error.message}`;
            accountFeedback.hidden = false;
            positionAccountMenu();
        }
    } finally {
        authBusy = false;
        updateRefresh();
        if (accountMenu.matches(':popover-open')) logoutButton.focus();
    }
});

function clearAccountPreferences(id) {
    try {
        localStorage.removeItem(`workboard.dropdowns.v1.${id}`);
        localStorage.removeItem(`workboard.timesheets.view.v1.${id}`);
        localStorage.removeItem(`workboard.timesheets.export.v1.${id}`);
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith(`workboard.ticket-url.v1.${id}.`)) localStorage.removeItem(key);
        }
    } catch {}
}

deleteAccountButton.addEventListener('click', () => {
    if (!currentAccount || deleteAccountButton.disabled) return;
    accountMenu.hidePopover();
    accountTrigger.focus({ preventScroll: true });
    deleteAccountEmail.textContent = currentAccount.email;
    deleteAccountFeedback.textContent = '';
    deleteAccountDialog.showModal();
});

cancelDeleteAccount.addEventListener('click', () => deleteAccountDialog.close());
deleteAccountDialog.addEventListener('cancel', event => {
    if (authBusy) event.preventDefault();
});
deleteAccountDialog.addEventListener('close', () => {
    deleteAccountEmail.textContent = '';
    deleteAccountFeedback.textContent = '';
});

confirmDeleteAccount.addEventListener('click', async () => {
    if (!currentAccount || !deleteAccountDialog.open || authBusy) return;
    const account = currentAccount;
    authBusy = true;
    cancelDeleteAccount.disabled = confirmDeleteAccount.disabled = true;
    deleteAccountFeedback.classList.remove('error');
    deleteAccountFeedback.textContent = 'Deleting account…';
    updateRefresh();
    try {
        // Another tab can change the session cookie while the dialog is open.
        const session = await api('/me', {}, 'auth');
        if (account !== currentAccount) return;
        if (session?.id !== account.id) {
            showSignedOut();
            landing.hidden = true;
            sessionCheck.hidden = false;
            sessionMessage.textContent = 'The signed-in account changed. Nothing was deleted.';
            retrySession.hidden = false;
            retrySession.focus();
            return;
        }
        await api('/me', { method: 'DELETE' }, 'auth');
        clearAccountPreferences(account.id);
        if (account !== currentAccount) return;
        showSignedOut();
        showSnackbar('Your account has been deleted.');
    } catch (error) {
        if (account !== currentAccount) return;
        if (error.status === 401) {
            showSignedOut('Your session has ended. Log in to continue.');
        } else {
            deleteAccountFeedback.classList.add('error');
            deleteAccountFeedback.textContent = `Could not confirm account deletion. ${error.message}`;
        }
    } finally {
        authBusy = false;
        cancelDeleteAccount.disabled = confirmDeleteAccount.disabled = false;
        updateRefresh();
        if (deleteAccountDialog.open) cancelDeleteAccount.focus();
    }
});

const timesheets = createTimesheets({
    showSnackbar, api, searchApi, findTicket, updateTicket, getTicketUrlPrefix, getBoardTicket: id => savedTickets.get(id),
    getProjects: () => [...savedProjects.values()].sort((first, second) => first.name.localeCompare(second.name)),
    projectsAvailable: () => projectCatalogReady,
    onChange: () => {
        boardNeedsRefresh = true;
        if (!boardView.hidden) void loadTickets();
        if (!projectTicketsView.hidden) void projectTickets.load();
    },
    onBusy: updateRefresh,
    onProjectFilter: updateProjectShortcuts,
    confirmDeletion
});

const projectTickets = createProjectTickets({
    api, searchApi, getTicketUrlPrefix, statusLabels: boardStatusLabels,
    getProjects: () => [...savedProjects.values()].sort((first, second) => first.name.localeCompare(second.name)),
    projectsAvailable: () => projectCatalogReady,
    openHistory: timesheets.showHistory,
    onProjectChange: id => history.replaceState(null, '', projectTicketsHash(id)),
    warnOnDeletion: (dialog, selected) => liveTimer.warnOnDeletion(dialog, selected),
    onDeleted: ids => {
        ids.forEach(id => {
            savedTickets.delete(id);
            liveTimer.ticketDeleted(id);
        });
        boardNeedsRefresh = true;
        if (!boardView.hidden) void loadTickets();
    },
    onBusy: updateRefresh
});

const statistics = createStatistics({
    searchApi,
    getProjects: () => [...savedProjects.values()],
    getBoardTickets: () => boardCatalogReady ? [...savedTickets.values()] : null,
    duration: timesheets.duration
});

const commandPalette = createCommandPalette({
    searchApi, findTicket, getTicketUrlPrefix,
    getProjects: () => [...savedProjects.values()].sort((first, second) => first.name.localeCompare(second.name)),
    getUnassignedTickets: () => [...savedTickets.values()].filter(ticket => !ticket.projectId),
    getCommands: workspaceCommands,
    openProject: id => {
        setWorkspaceView('projects', { navigate: true });
        projectSearch.value = '';
        selectManagedProject(id);
        projectDetailHeading.focus({ preventScroll: true });
    },
    openHistory: timesheets.showHistory,
    logTime: ticket => timesheets.openEditor(null, ticket),
    editEntry: entry => timesheets.openEditor(entry),
    closeNavigation: () => {
        closeWorkspaceDrawer();
        closeTicketMenus();
        if (accountMenu.matches(':popover-open')) accountMenu.hidePopover();
        if (boardFilterPanel.matches(':popover-open')) boardFilterPanel.hidePopover();
        timesheets.closeTimePanels();
    }
});

function workspaceCommands() {
    const navigate = name => () => setWorkspaceView(name, { navigate: true });
    const pages = [
        { title: 'Board', icon: 'board', activate: navigate('board') },
        { title: 'Tickets', icon: 'ticket', keywords: 'project browse manage bulk delete', activate: navigate('tickets') },
        { title: 'Timesheets', icon: 'time', activate: navigate('timesheets') },
        { title: 'Calendar', icon: 'calendar', activate: navigate('calendar') },
        { title: 'Statistics', icon: 'chart', keywords: 'dashboard analytics reports graphs', activate: navigate('statistics') },
        { title: 'Export', icon: 'download', keywords: 'csv download copy timesheets', activate: navigate('export') },
        { title: 'Projects', icon: 'folder', activate: navigate('projects') }
    ];
    const actions = [
        { title: 'New ticket', icon: 'add', keywords: 'create task', activate: () => openTicketComposer('TODO') },
        { title: 'Refresh workspace', icon: 'refresh', keywords: 'reload', activate: () => refreshButton.click() },
        { title: 'Export timesheets', icon: 'download', keywords: 'copy csv download', activate: () => {
            if (timesheetsView.hidden) setWorkspaceView('timesheets', { navigate: true });
            document.querySelector('#open-time-export').click();
        } }
    ];
    if (projectCatalogReady) {
        actions.unshift({ title: 'New project', icon: 'folder', keywords: 'create', activate: () => {
            setWorkspaceView('projects', { navigate: true });
            startNewProject.click();
        } });
    }
    if (savedProjects.size) {
        actions.unshift({ title: 'Log time', icon: 'log-time', keywords: 'create add new entry timesheet', activate: () => {
            const day = timesheetsView.hidden ? pickerDateValue(new Date()) : null;
            timesheets.openEditor(null, null, day);
        } });
    }
    return [...pages.map(page => ({ ...page, group: 'pages' })), ...actions.map(action => ({ ...action, group: 'actions' }))];
}

function projectTicketsHash(projectId) {
    return projectId ? '#tickets?' + new URLSearchParams({ project: projectId }) : '#tickets';
}

function ticketProjectFromHash() {
    return new URLSearchParams(location.hash.split('?')[1]).get('project') ?? '';
}

function workspaceRoute() {
    if (location.hash.split('?')[0] === '#tickets') return 'tickets';
    if (location.hash === '#projects') return 'projects';
    if (location.hash === '#statistics') return 'statistics';
    if (location.hash === '#export') return 'export';
    if (['#calendar', '#timesheets-calendar'].includes(location.hash)) return 'calendar';
    if (['#timesheets', '#timesheets-list'].includes(location.hash)) return 'timesheets';
    return 'board';
}

function setWorkspaceView(name, { navigate = false, fromHistory = false, projectId = '' } = {}) {
    const changed = workspace.dataset.view !== name;
    workspace.dataset.view = name;
    if (name !== 'board' && boardFilterPanel.matches(':popover-open')) boardFilterPanel.hidePopover();
    boardView.hidden = name !== 'board';
    if (boardView.hidden) clearTicketDrag();
    const timeView = name === 'timesheets' || name === 'calendar';
    timesheetsView.hidden = !timeView;
    if (!timeView) timesheets.closeTimePanels();
    if (timeView) timesheets.restoreView(name === 'calendar' ? 'calendar' : 'list');
    projectsView.hidden = name !== 'projects';
    projectTicketsView.hidden = name !== 'tickets';
    statisticsView.hidden = name !== 'statistics';
    exportView.hidden = name !== 'export';
    timesheets.showExportPage(!exportView.hidden);
    for (const link of workspaceLinks) {
        if (link.dataset.workspacePage === name) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    const destinations = {
        board: ['board', 'board', 'board-heading'],
        tickets: ['project-tickets-content', 'Tickets', 'project-tickets-heading'],
        timesheets: ['time-entries', 'Timesheets', 'timesheets-heading'],
        calendar: ['time-calendar', 'Calendar', 'timesheets-heading'],
        statistics: ['statistics-content', 'Statistics', 'statistics-heading'],
        export: ['export-content', 'Export', 'export-heading'],
        projects: ['projects-layout', 'projects', 'projects-heading']
    };
    const [target, label, heading] = destinations[name];
    const skip = document.querySelector('.skip-link');
    skip.href = '#' + target;
    skip.textContent = 'Skip to ' + label;
    const refreshSlot = document.querySelector(`[data-refresh-slot="${name}"]`);
    if (refreshButton.parentElement !== refreshSlot) refreshSlot.append(refreshButton);
    refreshButton.setAttribute('aria-label', 'Refresh ' + label);
    refreshButton.title = 'Refresh ' + label;
    updateProjectShortcuts();
    if (!navigate && !fromHistory) return;
    closeWorkspaceDrawer();
    if (navigate) {
        const hash = name === 'board' ? '' : name === 'tickets' ? projectTicketsHash(projectId) : '#' + name;
        if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
    }
    closeTicketMenus();
    if (changed) {
        document.getElementById(heading).focus({ preventScroll: true });
    }
    if (timeView) void timesheets.reload();
    else if (name === 'tickets') projectTickets.open(ticketProjectFromHash());
    else if (name === 'statistics') {
        if (boardNeedsRefresh || !boardCatalogReady) {
            void loadTickets().then(() => {
                if (currentAccount && !statisticsView.hidden) return statistics.reload();
            });
        } else void statistics.reload();
    } else if (boardNeedsRefresh) void loadTickets();
}

function shouldHandleWorkspaceLink(event) {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !event.defaultPrevented;
}

for (const link of workspaceLinks) {
    link.addEventListener('click', event => {
        if (link.hasAttribute('aria-disabled')) {
            event.preventDefault();
            return;
        }
        if (!shouldHandleWorkspaceLink(event)) return;
        event.preventDefault();
        setWorkspaceView(link.dataset.workspacePage, { navigate: true });
    });
}

document.querySelector('.skip-link').addEventListener('click', event => {
    const target = document.querySelector(event.currentTarget.hash);
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
});
window.addEventListener('popstate', () => {
    if (!currentAccount) return;
    setWorkspaceView(workspaceRoute(), { fromHistory: true });
});
const liveTimer = createLiveTimer({
    searchApi, statusLabels: boardStatusLabels,
    request: (path, options) => api(path, options, 'timers'),
    account: () => currentAccount?.id,
    projects: knownProjects,
    defaultProject: () => timesheetsView.hidden ? projectFilter.value : timesheets.projectFilterId,
    populateProjectSelect, showSnackbar,
    saved() {
        boardNeedsRefresh = true;
        if (!boardView.hidden) void loadTickets();
        if (!timesheetsView.hidden) void timesheets.reload();
        if (!exportView.hidden) void timesheets.reloadExport();
        if (!statisticsView.hidden) void statistics.reload();
        if (!projectTicketsView.hidden) void projectTickets.load();
    }
});
restoreSession();
