function createTimesheets({ showSnackbar, api, searchApi, findTicket, updateTicket, getTicketUrlPrefix, getBoardTicket, getProjects, projectsAvailable, onChange, onBusy, onProjectFilter, confirmDeletion }) {
    const view = document.querySelector('#timesheets-view');
    const from = document.querySelector('#time-from');
    const through = document.querySelector('#time-through');
    const projectFilter = document.querySelector('#time-project-filter');
    const newEntry = document.querySelector('#new-time-entry');
    const list = document.querySelector('#time-entries');
    const feedback = document.querySelector('#timesheets-feedback');
    const editor = document.querySelector('#time-editor');
    const editorHeading = document.querySelector('#time-editor-heading');
    const editorBody = editor.querySelector('.entry-form-body');
    const descriptionDetails = document.querySelector('#entry-description-details');
    const durationOptions = [...editor.querySelectorAll('[data-entry-minutes]')];
    const form = document.querySelector('#time-entry-form');
    const entryTitle = document.querySelector('#entry-title');
    const entryStart = document.querySelector('#entry-start');
    const entryEnd = document.querySelector('#entry-end');
    const exactTimes = document.querySelector('#entry-exact-times');
    const plannerDate = document.querySelector('#entry-planner-date');
    const plannerPrevious = document.querySelector('#entry-planner-previous');
    const plannerNext = document.querySelector('#entry-planner-next');
    const plannerFeedback = document.querySelector('#entry-planner-feedback');
    const plannerRetry = document.querySelector('#entry-planner-retry');
    const slotSummary = document.querySelector('#entry-slot-summary');
    const startClock = document.querySelector('#entry-start-clock');
    const endClock = document.querySelector('#entry-end-clock');
    const entryProject = document.querySelector('#entry-project');
    const linkMode = document.querySelector('#entry-link-mode');
    const ticketSearch = document.querySelector('#entry-ticket-search');
    const ticketResults = document.querySelector('#entry-ticket-results');
    const ticketChooser = document.querySelector('#entry-ticket-chooser');
    const selectedTicketPanel = document.querySelector('#entry-selected-ticket');
    const changeTicket = document.querySelector('#change-entry-ticket');
    const editLinkedTicket = document.querySelector('#edit-entry-ticket');
    let selectedTicket;
    let choosingTicket = false;
    const ticketNumber = document.querySelector('#entry-number');
    const ticketTitle = document.querySelector('#entry-ticket-title');
    const entryFeedback = document.querySelector('#entry-feedback');
    const lookupFeedback = document.querySelector('#entry-lookup-feedback');
    const deleteEntry = document.querySelector('#delete-time-entry');
    const duplicateEntry = document.querySelector('#duplicate-time-entry');
    const copyToday = document.querySelector('#time-copy-today');
    const discardDialog = document.querySelector('#discard-time-entry');
    const reloadEntry = document.querySelector('#reload-time-entry');
    const historyDialog = document.querySelector('#ticket-time-history');
    const historyEntries = document.querySelector('#ticket-time-entries');
    const historyFeedback = document.querySelector('#ticket-time-feedback');
    const historyBack = document.querySelector('#back-to-command-palette');
    const logFromHistory = document.querySelector('#log-from-history');
    const closeHistory = document.querySelector('#close-ticket-time');
    const editHistoryTicket = document.querySelector('#edit-history-ticket');
    const historyTicketForm = document.querySelector('#history-ticket-form');
    const historyTitleInput = document.querySelector('#history-ticket-title');
    const historyStatus = historyTicketForm.elements.status;
    const historyBlockedButton = document.querySelector('#history-ticket-blocked');
    const historyBlockReason = document.querySelector('#history-ticket-block-reason');
    const historyBlockInput = document.querySelector('#history-ticket-block-note');
    const historyEditFeedback = document.querySelector('#history-ticket-feedback');
    setLogTimeIcon(logFromHistory);
    const rangeDuration = document.querySelector('#time-range-duration');
    const rangeCount = document.querySelector('#time-range-count');
    const daysOverview = document.querySelector('#time-days-overview');
    const backToRange = document.querySelector('#back-to-time-range');
    const calendarSection = document.querySelector('#time-calendar');
    const calendarViewport = document.querySelector('#time-calendar-viewport');
    const phone = matchMedia('(max-width: 700px)');
    const compactTimesheets = matchMedia('(max-width: 1000px)');
    const phonePlanner = document.querySelector('#phone-day-planner');
    const phoneWeek = document.querySelector('#phone-calendar-week');
    const phoneEntries = document.querySelector('#phone-day-entries');
    const phoneSchedule = document.querySelector('#phone-show-schedule');
    const phoneTimeline = document.querySelector('#phone-show-timeline');
    const phoneDayLayout = document.querySelector('#phone-day-layout');
    const calendarDate = document.querySelector('#time-calendar-date');
    const entrySearch = document.querySelector('#time-calendar-search');
    const clearSearch = document.querySelector('#clear-time-search');
    const filterFeedback = document.querySelector('#time-filter-feedback');
    const calendarToolbar = document.querySelector('#calendar-toolbar');
    const calendarOptions = document.querySelector('#calendar-options');
    const optionsButton = document.querySelector('#calendar-options-button');
    const modeLabel = document.querySelector('#calendar-mode-label');
    const periodLabel = document.querySelector('#calendar-period-label');
    const listToolbar = view.querySelector('.timesheets-toolbar');
    const listActions = view.querySelector('.timesheets-actions');
    const listPeriod = view.querySelector('.period-controls');
    const rangeButton = document.querySelector('#timesheets-range-button');
    const rangePanel = document.querySelector('#timesheets-range');
    const rangeForm = document.querySelector('#time-range-form');
    const rangeError = document.querySelector('#time-range-error');
    const listOptions = document.querySelector('#timesheets-options');
    const listOptionsButton = document.querySelector('#timesheets-options-button');
    const listMetrics = document.querySelector('#timesheets-metrics');
    const periodMetrics = view.querySelector('.time-period-metrics');
    const exportButton = document.querySelector('#open-time-export');
    const previousPeriod = document.querySelector('#previous-time-range');
    const nextPeriod = document.querySelector('#next-time-range');
    const todayButton = document.querySelector('#current-time-day');
    const weekButton = document.querySelector('#current-time-week');
    const filterFields = [document.querySelector('#time-project-filter-field'), document.querySelector('#time-calendar-search-field')];
    const calendarModes = [...document.querySelectorAll('[data-calendar-mode]')];
    const pageHeading = document.querySelector('#timesheets-heading');

    const dateLabel = dateLabelFormatter({ weekday: 'short', month: 'short', day: 'numeric' });
    const dateWithYear = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
    const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
    const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    const statusLabels = { TODO: 'To do', DOING: 'In progress', DONE: 'Done' };

    let range;
    let entries = [];
    const entryTickets = new Map();
    let entriesReady = false;
    let listRequest = 0;
    let historyRequest = 0;
    let historyEditBase = null;
    let revision = 0;
    let lookupRequest = 0;
    let lookupTimer;
    let entry = null;
    let copySource = null;
    let editorBaseline = null;
    let presetStart = null;
    let presetEnd = null;
    let plannerDay = '';
    let plannerItems = [];
    let plannerRequest = 0;
    let plannerLoading = false;
    let busy = false;
    let historyTicket = null;
    let historyTrigger = null;
    let returnFromHistory = null;
    let activeView = 'list';
    const defaultCalendarMode = () => phone.matches ? 'day' : 'week';
    let calendarMode = defaultCalendarMode();
    let calendarAnchor;
    let phoneLayout = 'schedule';
    let lastTimelineScroll = null;
    let recentProject = '';
    let listRange;
    let overviewRange = null;
    let calendarNavigated = false;
    let storageKey;
    let searchRequest = 0;
    let searchTimer;
    let matchedTickets = new Set();
    let searching = false;
    const ticketLookupLimit = 50;
    let searchNotice = '';

    const make = (tag, className, content) => {
        const node = document.createElement(tag);
        node.className = className;
        if (content !== undefined) node.textContent = content;
        return node;
    };

    const localDate = pickerDateValue;
    const readDate = parsePickerDate;

    const dateAtMidnight = value => new Date(value + 'T00:00:00');
    const shiftDay = (date, days) => {
        const changed = new Date(date);
        changed.setDate(changed.getDate() + days);
        return changed;
    };

    const exporter = createTimesheetExport({
        searchApi, getProjects, getProjectFilter: () => projectFilter.value,
        getRange: () => range
    });

    const entryContextMenu = createItemContextMenu();
    const calendar = createTimeCalendar(calendarViewport, {
        localDate, shiftDay, duration, entryTicketLink,
        onEdit: item => openEditor(item),
        onContext: openEntryContext,
        onCreate: (start, end) => openEditor(null, null, null, { start, end }),
        onDrill: day => navigateCalendar(day, 'day'),
        onMove: moveCalendarEntry,
        onInvalid: error => message(feedback, error, true)
    });
    const entryPlanner = createTimeCalendar(document.querySelector('#entry-day-timeline'), {
        localDate, shiftDay, duration, draftMode: true,
        onCreate: applyEditorSlot,
        onMove: (_item, start, end) => applyEditorSlot(start, end),
        onInvalid: error => message(plannerFeedback, error, true)
    });

    function localDateTime(date) {
        const time = [date.getHours(), date.getMinutes()].map(number => String(number).padStart(2, '0'));
        return localDate(date) + 'T' + time.join(':');
    }

    function duration(milliseconds) {
        const minutes = Math.floor(milliseconds / 60000);
        const hours = Math.floor(minutes / 60);
        if (hours) return hours + 'h' + (minutes % 60 ? ' ' + minutes % 60 + 'm' : '');
        if (minutes) return minutes + 'm';
        return milliseconds > 0 ? '<1m' : '0m';
    }

    function message(node, text, error = false) {
        node.textContent = text;
        node.classList.toggle('error', error);
    }

    function selectOptions(select, options, value = select.value) {
        select.setOptions(options.map(([id, label, disabled]) => ({ value: id, textContent: label, disabled })));
        if (select.options.some(option => option.value === value && !option.disabled)) select.value = value;
    }

    function updateProjects() {
        const projects = getProjects();
        const options = projects.map(project => [String(project.id), project.name]);
        selectOptions(projectFilter, [['', 'All projects'], ...options]);
        newEntry.disabled = !options.length;
        newEntry.title = options.length ? '' : 'Create a project before logging time.';
        if (editor.open) {
            selectOptions(entryProject, [['', 'Choose a project'], ...options]);
            updateLinkMode();
        }
        if (entriesReady && !view.hidden) renderEntries();
    }

    function setRange(start, end, keepOverview = false) {
        if (!keepOverview) overviewRange = null;
        backToRange.hidden = !overviewRange;
        if (overviewRange) {
            backToRange.textContent = 'Back to ' + dateWithYear.formatRange(overviewRange.start, shiftDay(overviewRange.end, -1));
        }
        range = { start, end };
        if (activeView === 'list') listRange = range;
        from.removeAttribute('aria-invalid');
        through.removeAttribute('aria-invalid');
        from.value = localDate(start);
        through.value = localDate(shiftDay(end, -1));
        const label = activeView === 'calendar' && calendarMode === 'month'
            ? monthFormat.format(calendarAnchor) : dateWithYear.formatRange(start, shiftDay(end, -1));
        document.querySelector('#time-range-label').textContent = label;
        message(rangeError, '');
        periodLabel.textContent = label;
        const today = dateAtMidnight(localDate(new Date()));
        const monday = shiftDay(today, -((today.getDay() + 6) % 7));
        document.querySelector('#current-time-day').setAttribute('aria-pressed',
            String(from.value === localDate(today) && through.value === from.value));
        document.querySelector('#current-time-week').setAttribute('aria-pressed',
            String(from.value === localDate(monday) && through.value === localDate(shiftDay(monday, 6))));
        saveViewPreference();
    }

    function saveViewPreference() {
        if (!storageKey || !listRange) return;
        try {
            localStorage.setItem(storageKey, JSON.stringify({
                mode: calendarMode,
                date: calendarAnchor ? localDate(calendarAnchor) : null,
                from: localDate(listRange.start),
                through: localDate(shiftDay(listRange.end, -1)),
                followCalendar: calendarNavigated,
                recentProject
            }));
        } catch {
            return;
        }
    }

    function openAccount(accountId, requestedView) {
        exporter.openAccount(accountId);
        const key = 'workboard.timesheets.view.v1.' + accountId;
        let preference;
        try {
            preference = JSON.parse(localStorage.getItem(key));
        } catch {
            preference = null;
        }
        recentProject = typeof preference?.recentProject === 'string' ? preference.recentProject : '';
        const start = readDate(preference?.from);
        const end = readDate(preference?.through);
        if (start && end && end >= start) setRange(start, shiftDay(end, 1));
        if (['day', 'week', 'month'].includes(preference?.mode)) calendarMode = preference.mode;
        calendarAnchor = readDate(preference?.date);
        calendarNavigated = preference?.followCalendar === true;
        switchView(requestedView, { preserveCalendarNavigation: true });
        storageKey = key;
        saveViewPreference();
    }

    function updatePhoneLayout() {
        const showDay = !calendarSection.hidden && calendarMode === 'day' && phone.matches;
        const showSchedule = showDay && phoneLayout === 'schedule';
        const wasSchedule = calendarSection.classList.contains('phone-schedule-active');
        if (showSchedule && !wasSchedule && calendarViewport.clientHeight
            && calendarViewport.querySelector('.calendar-timed-grid')) {
            lastTimelineScroll = calendarViewport.scrollTop;
        }
        view.classList.toggle('phone-calendar-day-view', showDay);
        phonePlanner.hidden = !showDay;
        phoneDayLayout.hidden = !showDay;
        phoneEntries.hidden = !showSchedule;
        phoneSchedule.setAttribute('aria-pressed', String(phoneLayout === 'schedule'));
        phoneTimeline.setAttribute('aria-pressed', String(phoneLayout === 'timeline'));
        calendarSection.classList.toggle('phone-schedule-active', showSchedule);
        if (!showSchedule && wasSchedule && !calendarSection.hidden) calendar.reveal(lastTimelineScroll);
    }

    function renderPhoneWeek(day) {
        const monday = shiftDay(day, -((day.getDay() + 6) % 7));
        const first = localDate(monday);
        const selected = localDate(day);
        const today = localDate(new Date());
        const focused = phoneWeek.contains(document.activeElement);
        if (phoneWeek.dataset.week !== first) {
            phoneWeek.dataset.week = first;
            const crossesYear = monday.getFullYear() !== shiftDay(monday, 6).getFullYear();
            phoneWeek.replaceChildren(...Array.from({ length: 7 }, (_, index) => {
                const date = shiftDay(monday, index);
                const button = make('button', 'quiet phone-calendar-day');
                button.type = 'button';
                button.dataset.date = localDate(date);
                button.setAttribute('aria-label', dateWithYear.format(date));
                button.append(make('span', '', weekdayFormat.format(date)), make('strong', '', date.getDate()));
                if (crossesYear) button.append(make('span', 'phone-calendar-year', date.getFullYear()));
                button.addEventListener('click', () => {
                    if (button.dataset.date !== localDate(calendarAnchor)) navigateCalendar(date, 'day');
                });
                return button;
            }));
        }
        for (const button of phoneWeek.children) {
            button.setAttribute('aria-pressed', String(button.dataset.date === selected));
            if (button.dataset.date === today) button.setAttribute('aria-current', 'date');
            else button.removeAttribute('aria-current');
        }
        if (focused && !phoneWeek.contains(document.activeElement)) {
            phoneWeek.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
        }
    }

    function entryTicketLink(item, { withIcon = false } = {}) {
        const { ticketId, projectId } = item;
        const prefix = ticketId && getTicketUrlPrefix(projectId);
        if (!prefix) return null;
        const ticket = getBoardTicket(ticketId) ?? entryTickets.get(ticketId);
        if (ticket) return createExternalTicketLink(prefix, ticket.externalTicketNumber, { withIcon });
        const placeholder = make('span', '');
        placeholder.hidden = true;
        placeholder.dataset.ticketReference = ticketId;
        if (withIcon) placeholder.dataset.ticketIcon = '';
        return placeholder;
    }

    async function loadEntryTicketLinks(request) {
        const missing = new Map();
        for (const { ticketId, projectId } of entries) {
            if (ticketId && getTicketUrlPrefix(projectId) && !getBoardTicket(ticketId)) missing.set(ticketId, projectId);
        }
        const tickets = [...missing];
        const concurrentRequests = 6;
        for (let offset = 0; offset < tickets.length && request === listRequest; offset += concurrentRequests) {
            await Promise.all(tickets.slice(offset, offset + concurrentRequests).map(async ([id, projectId]) => {
                const ticket = await findTicket(id).catch(() => null);
                if (request !== listRequest || !ticket) return;
                entryTickets.set(id, ticket);
                for (const placeholder of view.querySelectorAll(`[data-ticket-reference="${CSS.escape(id)}"]`)) {
                    const link = createExternalTicketLink(getTicketUrlPrefix(projectId), ticket.externalTicketNumber, {
                        withIcon: placeholder.hasAttribute('data-ticket-icon')
                    });
                    if (link) placeholder.replaceWith(link);
                    else placeholder.remove();
                }
            }));
        }
    }

    function renderPhoneEntries(items) {
        if (calendarMode !== 'day') return;
        const focusedId = phoneEntries.contains(document.activeElement) ? document.activeElement.dataset.entryId : null;
        const projects = new Map(getProjects().map(project => [project.id, project.name]));
        const rows = [...items].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).map(item => {
            const button = make('button', 'quiet phone-calendar-entry');
            button.type = 'button';
            button.dataset.entryId = item.id;
            const time = timeSpan(item, Date.parse(item.startTime) < range.start.getTime());
            button.setAttribute('aria-label', 'Edit calendar entry: ' + item.activityTitle + ', ' + time);
            const details = make('span', 'phone-entry-details');
            details.append(make('strong', '', item.activityTitle),
                make('span', 'phone-entry-meta', [time, projects.get(item.projectId)].filter(Boolean).join(' · ')));
            button.append(details, make('span', 'time-entry-duration', duration(Date.parse(item.endTime) - Date.parse(item.startTime))));
            button.addEventListener('click', () => openEditor(item));
            bindItemContext(button, button, point => openEntryContext(item, button, point));
            const link = entryTicketLink(item, { withIcon: true });
            if (!link) return button;
            const row = make('div', 'phone-entry-with-ticket');
            row.append(button, link);
            return row;
        });
        phoneEntries.replaceChildren(...(rows.length ? rows : [make('p', 'phone-day-empty',
            entrySearch.value.trim() || projectFilter.value ? 'No entries match the current filters.' : 'No entries for this day.')]));
        if (focusedId) phoneEntries.querySelector(`[data-entry-id="${CSS.escape(focusedId)}"]`)?.focus({ preventScroll: true });
    }

    phoneSchedule.addEventListener('click', () => {
        if (busy) return;
        phoneLayout = 'schedule';
        calendarPanel.close();
        updatePhoneLayout();
    });
    phoneTimeline.addEventListener('click', () => {
        if (busy) return;
        phoneLayout = 'timeline';
        calendarPanel.close();
        updatePhoneLayout();
    });
    phone.addEventListener('change', updatePhoneLayout);
    compactTimesheets.addEventListener('change', () => {
        if (activeView === 'list') placeListMetrics();
    });

    function setCalendarRange(day, mode = calendarMode) {
        calendarAnchor = day;
        calendarMode = mode;
        calendarDate.removeAttribute('aria-invalid');
        calendarDate.value = localDate(day);
        calendarModes.forEach(button => {
            const selected = button.dataset.calendarMode === mode;
            button.setAttribute('aria-pressed', String(selected));
            if (selected) modeLabel.textContent = button.textContent;
        });
        const monthStart = new Date(day);
        monthStart.setDate(1);
        const first = mode === 'month' ? monthStart : day;
        const start = mode === 'day' ? first : shiftDay(first, -((first.getDay() + 6) % 7));
        setRange(start, shiftDay(start, { day: 1, week: 7, month: 42 }[mode]));
        if (mode === 'day') renderPhoneWeek(day);
        updatePhoneLayout();
    }

    function navigateCalendar(day, mode) {
        if (busy) return;
        calendarNavigated = true;
        setCalendarRange(day, mode);
        void reload();
    }

    function calendarAsListRange() {
        if (calendarMode !== 'month') return range;
        const start = new Date(calendarAnchor);
        start.setDate(1);
        const end = new Date(start);
        end.setMonth(start.getMonth() + 1);
        return { start, end };
    }

    function placeCalendarControls(showCalendar) {
        closeTimePanels();
        calendarToolbar.hidden = !showCalendar;
        listToolbar.hidden = showCalendar;
        (showCalendar ? calendarToolbar : listToolbar).prepend(pageHeading);
        if (showCalendar) {
            periodLabel.before(previousPeriod);
            periodLabel.after(nextPeriod);
            document.querySelector('#calendar-date-shortcuts').append(todayButton, weekButton);
            document.querySelector('#calendar-filter-fields').append(...filterFields);
            calendarOptions.prepend(periodMetrics);
            const newEntrySlot = document.querySelector('#calendar-new-entry');
            newEntrySlot.before(exportButton);
            newEntrySlot.append(newEntry);
        } else {
            listPeriod.prepend(previousPeriod);
            listPeriod.append(nextPeriod);
            document.querySelector('#timesheets-date-shortcuts').prepend(todayButton, weekButton);
            document.querySelector('#timesheets-filter-fields').append(...filterFields);
            document.querySelector('#timesheets-utilities').append(exportButton);
            listActions.append(newEntry);
            placeListMetrics();
        }
    }

    function placeListMetrics() {
        if (compactTimesheets.matches) daysOverview.before(periodMetrics);
        else listMetrics.append(periodMetrics);
    }

    function switchView(viewName, { preserveCalendarNavigation = false } = {}) {
        if (activeView === viewName) return;
        const showCalendar = viewName === 'calendar';
        activeView = viewName;
        pageHeading.textContent = showCalendar ? 'Calendar' : 'Timesheets';
        list.hidden = showCalendar;
        calendarSection.hidden = !showCalendar;
        placeCalendarControls(showCalendar);
        view.classList.toggle('calendar-active', showCalendar);
        if (showCalendar) {
            const today = dateAtMidnight(localDate(new Date()));
            if (!preserveCalendarNavigation) calendarNavigated = false;
            setCalendarRange(calendarAnchor ?? (today >= range.start && today < range.end ? today : range.start));
        } else {
            const dates = calendarNavigated ? calendarAsListRange() : listRange;
            calendar.clear();
            updatePhoneLayout();
            setRange(dates.start, dates.end);
        }
    }

    calendarModes.forEach(button => button.addEventListener('click', () => {
        calendarPanel.close();
        navigateCalendar(calendarAnchor, button.dataset.calendarMode);
    }));
    function jumpToEnteredDate() {
        const date = readDate(calendarDate.value);
        if (date) {
            calendarDate.removeAttribute('aria-invalid');
            navigateCalendar(date);
        } else {
            calendarDate.setAttribute('aria-invalid', 'true');
            message(feedback, 'Enter a valid date in YYYY-MM-DD format.', true);
        }
    }

    calendarDate.addEventListener('change', jumpToEnteredDate);
    calendarDate.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            jumpToEnteredDate();
        }
    });

    function bindTimePanel(button, panel, minWidth) {
        const isOpen = () => panel.matches(':popover-open');
        const position = () => {
            if (isOpen()) positionPickerPanel(button, panel, { minWidth, maxHeight: 560, blockAnchor: button.closest('.context-bar') });
        };
        panel.addEventListener('beforetoggle', event => {
            const open = event.newState === 'open';
            button.setAttribute('aria-expanded', String(open));
            if (open) {
                window.addEventListener('resize', position);
                window.addEventListener('scroll', position, true);
                requestAnimationFrame(position);
            } else {
                window.removeEventListener('resize', position);
                window.removeEventListener('scroll', position, true);
            }
        });
        return {
            show() {
                if (!isOpen()) panel.showPopover({ source: button });
                position();
            },
            close({ focus = false } = {}) {
                if (!isOpen()) return;
                panel.hidePopover();
                if (focus) button.focus({ preventScroll: true });
            }
        };
    }

    const calendarPanel = bindTimePanel(optionsButton, calendarOptions, 350);
    const datePanel = bindTimePanel(rangeButton, rangePanel, 554);
    const listPanel = bindTimePanel(listOptionsButton, listOptions, 350);

    function closeTimePanels() {
        calendarPanel.close();
        datePanel.close();
        listPanel.close();
        entryContextMenu.close();
    }

    calendarOptions.addEventListener('click', event => {
        if (event.target.closest('#calendar-actions button')) calendarPanel.close({ focus: true });
    }, true);
    listOptions.addEventListener('click', event => {
        if (event.target.closest('#timesheets-utilities button')) listPanel.close({ focus: true });
    }, true);

    function indicateTimeFilters() {
        const filtered = Boolean(projectFilter.value || entrySearch.value.trim());
        for (const [button, label] of [[optionsButton, 'Calendar options'], [listOptionsButton, 'Timesheets options']]) {
            button.classList.toggle('has-filters', filtered);
            button.setAttribute('aria-label', filtered ? label + ', filters active' : label);
        }
    }

    function currentWeek() {
        const today = dateAtMidnight(localDate(new Date()));
        const start = shiftDay(today, -((today.getDay() + 6) % 7));
        setRange(start, shiftDay(start, 7));
    }

    function timeSpan(item, withFirstDate) {
        const start = new Date(item.startTime);
        const end = new Date(item.endTime);
        const crossesYear = start.getFullYear() !== end.getFullYear();
        const first = (withFirstDate || crossesYear ? dateLabel(start, crossesYear) + ', ' : '') + timeFormat.format(start);
        const last = (localDate(start) !== localDate(end) ? dateLabel(end, crossesYear) + ', ' : '') + timeFormat.format(end);
        return first + ' – ' + last;
    }

    async function openEntryHistory(item, trigger) {
        const expected = revision;
        try {
            const ticket = await findTicket(item.ticketId);
            if (expected === revision && trigger.isConnected && trigger.getClientRects().length && !editor.open) {
                await showHistory(ticket, trigger);
            }
        } catch (error) {
            if (expected === revision && trigger.isConnected) message(feedback, error.message, true);
        }
    }

    function openEntryContext(item, trigger, point) {
        if (busy || editor.open) return false;
        const actions = [
            { label: 'Edit entry', icon: 'edit', run: () => openEditor(item) },
            { label: 'Duplicate entry', icon: 'copy', run: () => {
                openEditor(item);
                if (editor.open && entry === item) startEntryCopy();
            } }
        ];
        if (item.ticketId && !historyDialog.open) {
            actions.push({ label: 'Ticket history', icon: 'history', run: () => openEntryHistory(item, trigger) });
        }
        actions.push({ label: 'Delete entry', icon: 'trash', danger: true, run: () => removeTimeEntry(item) });
        return entryContextMenu.open(trigger, point, 'Actions for ' + item.activityTitle, actions);
    }

    function entryRow(item, inHistory = false, withFirstDate = inHistory) {
        const row = make('article', 'time-entry');
        const details = make('div', 'time-entry-details');
        details.append(make('strong', 'time-entry-title', item.activityTitle));
        const projectName = getProjects().find(project => project.id === item.projectId)?.name;
        const metadata = [timeSpan(item, withFirstDate), projectName, !inHistory && !item.ticketId && 'No ticket']
            .filter(Boolean);
        const meta = make('div', 'time-entry-meta');
        meta.append(make('span', '', metadata.join(' · ')));
        details.append(meta);
        if (!inHistory && item.ticketId) {
            const link = make('button', 'quiet time-entry-ticket', 'Ticket history');
            link.type = 'button';
            link.setAttribute('aria-label', 'Ticket history for entry: ' + item.activityTitle);
            link.addEventListener('click', async () => {
                link.disabled = true;
                try {
                    await openEntryHistory(item, link);
                } finally {
                    link.disabled = false;
                }
            });
            meta.append(link);
        }
        if (!inHistory) {
            const externalLink = entryTicketLink(item);
            if (externalLink) meta.append(externalLink);
        }
        if (item.description) details.append(make('p', 'time-entry-description', item.description));
        const actions = make('div', 'time-entry-actions');
        actions.append(make('span', 'time-entry-duration', duration(new Date(item.endTime) - new Date(item.startTime))));
        const edit = make('button', 'quiet time-edit-action', 'Edit');
        edit.type = 'button';
        edit.setAttribute('aria-label', 'Edit time entry: ' + item.activityTitle);
        edit.addEventListener('click', () => {
            openEditor(item, inHistory && historyTicket?.id === item.ticketId ? historyTicket : null);
        });
        if (!inHistory || !editor.open) {
            actions.append(edit);
            bindItemContext(row, edit, point => openEntryContext(item, edit, point));
        }
        row.dataset.entryId = item.id;
        row.append(details, actions);
        return row;
    }

    function renderEntries() {
        const query = entrySearch.value.trim().toLocaleLowerCase();
        const projectNames = new Map(getProjects().map(project => [project.id, project.name]));
        const visible = entries.filter(item =>
            (!projectFilter.value || item.projectId === projectFilter.value)
            && (!query || [item.activityTitle, item.description, projectNames.get(item.projectId)]
                .some(value => value?.toLocaleLowerCase().includes(query)) || matchedTickets.has(item.ticketId))
        );
        list.replaceChildren();
        const inRange = item => Math.max(0,
            Math.min(Date.parse(item.endTime), range.end.getTime()) - Math.max(Date.parse(item.startTime), range.start.getTime())
        );
        const elapsed = visible.reduce((total, item) => total + inRange(item), 0);
        rangeDuration.textContent = duration(elapsed);
        rangeCount.textContent = visible.length;
        document.querySelector('#time-range-summary').textContent =
            visible.length + (visible.length === 1 ? ' entry' : ' entries') + ' · ' + duration(elapsed) + ' in range';
        const filtered = Boolean(query || projectFilter.value);
        const filterMessage = searching && (activeView === 'calendar' || visible.length) ? 'Searching linked tickets…'
            : searchNotice || (filtered && !visible.length && activeView === 'calendar' ? 'No entries match the current filters.' : '');
        filterFeedback.textContent = filterMessage;
        filterFeedback.hidden = !filterMessage;
        list.hidden = activeView === 'calendar';
        if (activeView === 'calendar') {
            daysOverview.hidden = true;
            calendar.render({ view: calendarMode, range, items: visible, anchor: calendarAnchor, projectReady: getProjects().length > 0 });
            renderPhoneEntries(visible);
            return;
        }
        renderDaysOverview(visible);

        if (!visible.length) {
            let text = 'No time entries in this date range.';
            if (!projectsAvailable()) text = 'Projects are unavailable. Refresh to try again.';
            else if (!getProjects().length) text = 'Create a project to log your first entry.';
            else if (searching) text = 'Searching this date range…';
            else if (filtered) text = 'No entries match the current filters.';
            const empty = make('div', 'time-empty');
            empty.append(make('p', '', text));
            if (filtered && !searching && entries.length) {
                const actions = make('div', 'time-empty-actions');
                if (projectFilter.value) {
                    const clearProject = make('button', 'secondary', 'Clear project filter');
                    clearProject.type = 'button';
                    clearProject.addEventListener('click', () => {
                        listOptionsButton.focus();
                        setProjectFilter('');
                    });
                    actions.append(clearProject);
                }
                if (query) {
                    const resetSearch = make('button', 'secondary', 'Clear search');
                    resetSearch.type = 'button';
                    resetSearch.addEventListener('click', () => {
                        listOptionsButton.focus();
                        clearEntrySearch();
                    });
                    actions.append(resetSearch);
                }
                empty.append(actions);
            } else if (!searching && !query && projectsAvailable() && getProjects().length) {
                const log = make('button', 'secondary');
                setLogTimeIcon(log);
                log.type = 'button';
                log.addEventListener('click', () => openEditor());
                empty.append(log);
            }
            list.append(empty);
            return;
        }

        if (localDate(range.start) === localDate(shiftDay(range.end, -1))) {
            const section = make('section', 'time-day');
            section.append(...visible.map(item => entryRow(item, false, Date.parse(item.startTime) < range.start.getTime())));
            list.append(section);
            return;
        }

        const days = new Map();
        for (const item of visible) {
            const date = new Date(Math.max(Date.parse(item.startTime), range.start.getTime()));
            const day = localDate(date);
            if (!days.has(day)) days.set(day, []);
            days.get(day).push(item);
        }
        for (const [day, items] of days) {
            const dayLabel = dateLabel(dateAtMidnight(day));
            const section = make('section', 'time-day');
            const heading = make('div', 'time-day-heading');
            const label = make('h3', '', dayLabel);
            const total = make('span', 'time-day-duration', duration(items.reduce((sum, item) => sum + inRange(item), 0)));
            const add = make('button', 'quiet time-day-add');
            add.type = 'button';
            add.disabled = !getProjects().length;
            setLogTimeIcon(add, 'Log time on ' + dayLabel);
            add.addEventListener('click', () => openEditor(null, null, day));
            heading.append(label, total, add);
            section.append(heading, ...items.map(item => entryRow(item, false, Date.parse(item.startTime) < range.start.getTime())));
            list.append(section);
        }
    }

    function renderDaysOverview(visible) {
        daysOverview.replaceChildren();
        const size = Math.round((range.end - range.start) / 86400000);
        daysOverview.hidden = size < 2 || size > 7;
        if (daysOverview.hidden) return;

        const days = Array.from({ length: size }, (_, index) => {
            const start = shiftDay(range.start, index);
            const end = shiftDay(start, 1);
            const milliseconds = visible.reduce((sum, item) => sum + Math.max(0,
                Math.min(Date.parse(item.endTime), end.getTime()) - Math.max(Date.parse(item.startTime), start.getTime())
            ), 0);
            return { start, end, milliseconds };
        });
        const max = Math.max(1, ...days.map(day => day.milliseconds));
        const currentDate = new Date();
        const today = localDate(currentDate);
        const crossesYear = range.start.getFullYear() !== shiftDay(range.end, -1).getFullYear();

        for (const day of days) {
            const total = duration(day.milliseconds);
            const button = make('button', 'time-overview-day');
            button.type = 'button';
            button.dataset.date = localDate(day.start);
            button.setAttribute('aria-label', 'View ' + dateLabel(day.start, crossesYear) + ', ' + total + ' logged');
            if (localDate(day.start) === today) button.setAttribute('aria-current', 'date');
            const label = make('span', 'time-overview-date', weekdayFormat.format(day.start) + ' ' + day.start.getDate());
            if (crossesYear || day.start.getFullYear() !== currentDate.getFullYear()) {
                label.append(make('small', 'time-overview-year', day.start.getFullYear()));
            }
            const meter = make('span', 'time-overview-meter');
            meter.style.setProperty('--time-fill', 100 * day.milliseconds / max + '%');
            button.append(label, make('strong', 'time-overview-total', total), meter);
            button.addEventListener('click', () => {
                if (busy) return;
                overviewRange = range;
                setRange(day.start, day.end, true);
                datePanel.close({ focus: true });
                void reload();
            });
            daysOverview.append(button);
        }
    }

    backToRange.addEventListener('click', async () => {
        if (!overviewRange || busy) return;
        const day = localDate(range.start);
        setRange(overviewRange.start, overviewRange.end);
        from.focus({ preventScroll: true });
        await reload();
        if (document.activeElement === from && !view.hidden) {
            daysOverview.querySelector(`[data-date="${day}"]`)?.focus({ preventScroll: true });
        }
    });

    async function reload() {
        entryContextMenu.close();
        const request = ++listRequest;
        entryTickets.clear();
        const params = { start: range.start.toISOString(), end: range.end.toISOString() };
        entriesReady = false;
        filterFeedback.hidden = true;
        daysOverview.hidden = true;
        if (activeView === 'calendar') {
            calendar.setBusy(true);
            phoneEntries.setAttribute('aria-busy', 'true');
            if (phonePlanner.dataset.date !== localDate(calendarAnchor)) {
                phonePlanner.dataset.date = localDate(calendarAnchor);
                phoneEntries.replaceChildren(make('p', 'phone-day-empty', 'Loading entries…'));
            }
        }
        list.setAttribute('aria-busy', 'true');
        list.replaceChildren();
        rangeDuration.textContent = '—';
        rangeCount.textContent = '—';
        document.querySelector('#time-range-summary').textContent = '';
        message(feedback, 'Loading time entries…');
        try {
            const received = (await searchApi('time-entries', params)).items;
            if (request !== listRequest) return;
            if (!Array.isArray(received)) throw new Error('Expected a list of time entries.');
            entries = received;
            entriesReady = true;
            message(feedback, '');
            renderEntries();
            void loadEntryTicketLinks(request);
        } catch (error) {
            if (request !== listRequest) return;
            entries = [];
            if (activeView === 'calendar') {
                calendar.clear();
                phoneEntries.replaceChildren();
            }
            message(feedback, error.message, true);
        } finally {
            if (request === listRequest) {
                list.removeAttribute('aria-busy');
                calendar.setBusy(busy);
                phoneEntries.removeAttribute('aria-busy');
            }
        }
    }

    function stepRange(direction) {
        if (busy) return;
        if (activeView === 'calendar') {
            if (calendarMode === 'month') {
                const next = new Date(calendarAnchor);
                next.setDate(1);
                next.setMonth(next.getMonth() + direction);
                navigateCalendar(next);
            } else {
                navigateCalendar(shiftDay(calendarAnchor, direction * (calendarMode === 'day' ? 1 : 7)));
            }
            return;
        }
        const dayCount = Math.round((range.end - range.start) / 86400000);
        setRange(shiftDay(range.start, direction * dayCount), shiftDay(range.end, direction * dayCount));
        void reload();
    }

    list.addEventListener('wheel', event => {
        if (!event.cancelable || event.ctrlKey || event.shiftKey) return;

        const mode = event.deltaMode;
        if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

        const before = list.scrollLeft;
        const scale = mode === WheelEvent.DOM_DELTA_PAGE ? list.clientWidth
            : mode === WheelEvent.DOM_DELTA_LINE ? parseFloat(getComputedStyle(list).lineHeight) || 16
                : 1;
        list.scrollLeft += event.deltaY * scale;
        if (list.scrollLeft !== before) event.preventDefault();
    }, { passive: false });

    document.querySelector('#previous-time-range').addEventListener('click', () => stepRange(-1));
    document.querySelector('#next-time-range').addEventListener('click', () => stepRange(1));
    document.querySelector('#current-time-day').addEventListener('click', () => {
        if (busy) return;
        const today = dateAtMidnight(localDate(new Date()));
        if (activeView === 'calendar') {
            calendarPanel.close();
            navigateCalendar(today);
            return;
        }
        setRange(today, shiftDay(today, 1));
        datePanel.close({ focus: true });
        void reload();
    });
    document.querySelector('#current-time-week').addEventListener('click', () => {
        if (busy) return;
        if (activeView === 'calendar') {
            calendarPanel.close();
            navigateCalendar(dateAtMidnight(localDate(new Date())), 'week');
            return;
        }
        currentWeek();
        datePanel.close({ focus: true });
        void reload();
    });
    rangeForm.addEventListener('submit', event => {
        event.preventDefault();
        const start = readDate(from.value);
        const end = readDate(through.value);
        if (!start || !end) {
            const field = start ? through : from;
            field.setAttribute('aria-invalid', 'true');
            field.focus();
            message(rangeError, 'Enter a valid From and Through date in YYYY-MM-DD format.', true);
            return;
        }
        if (end < start) {
            through.setAttribute('aria-invalid', 'true');
            through.focus();
            message(rangeError, 'Through must be on or after From.', true);
            return;
        }
        setRange(start, shiftDay(end, 1));
        datePanel.close({ focus: true });
        void reload();
    });
    projectFilter.addEventListener('change', () => {
        onProjectFilter();
        searchEntries();
    });

    function searchEntries() {
        indicateTimeFilters();
        clearSearch.hidden = !entrySearch.value;
        const request = ++searchRequest;
        clearTimeout(searchTimer);
        matchedTickets = new Set();
        searchNotice = '';
        const q = entrySearch.value.trim();
        const projects = getProjects().filter(project => !projectFilter.value || project.id === projectFilter.value);
        searching = Boolean(q && projects.length);
        if (entriesReady) renderEntries();
        if (!searching) return;
        searchTimer = setTimeout(async () => {
            const results = await Promise.allSettled(projects.map(project =>
                searchApi('tickets', { projectId: project.id, q, includeOlderDone: true, pageSize: 50, newestFirst: true }).then(result => result.items)));
            if (request !== searchRequest) return;
            matchedTickets = new Set(results.flatMap(result => result.status === 'fulfilled'
                ? result.value.map(ticket => ticket.id) : []));
            if (results.some(result => result.status === 'rejected')) {
                searchNotice = 'Some linked tickets could not be searched.';
            } else if (results.some(result => result.value.length >= ticketLookupLimit)) {
                searchNotice = 'Narrow your search to see more precise ticket matches.';
            }
            searching = false;
            if (entriesReady) renderEntries();
        }, 230);
    }

    entrySearch.addEventListener('input', searchEntries);
    function clearEntrySearch() {
        entrySearch.focus();
        entrySearch.value = '';
        searchEntries();
    }
    clearSearch.addEventListener('click', clearEntrySearch);
    entrySearch.addEventListener('keydown', event => {
        if (event.key === 'Escape' && entrySearch.value) {
            event.preventDefault();
            clearEntrySearch();
        }
    });

    view.addEventListener('keydown', event => {
        if (busy || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
            || event.target.closest('input, textarea, button, [contenteditable]')) return;
        if (event.key === '/') {
            (activeView === 'calendar' ? calendarPanel : listPanel).show();
            entrySearch.focus();
        } else if (event.key.toLowerCase() === 'n') openEditor();
        else if (activeView !== 'calendar') return;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') stepRange(event.key === 'ArrowLeft' ? -1 : 1);
        else if (event.key.toLowerCase() === 't') navigateCalendar(dateAtMidnight(localDate(new Date())));
        else return;
        event.preventDefault();
    });

    function setProjectFilter(projectId) {
        if (![...projectFilter.options].some(option => option.value === projectId)) return;
        projectFilter.value = projectId;
        projectFilter.dispatchEvent(new Event('change'));
    }

    function ticketLabel(ticket) {
        return [ticket.externalTicketNumber, ticket.title, statusLabels[ticket.status]].filter(Boolean).join(' · ');
    }

    function selectTicket(ticket, label = ticket ? ticketLabel(ticket) : '') {
        selectedTicket = ticket ? { id: ticket.id, number: ticket.externalTicketNumber, label } : null;
        choosingTicket = !ticket;
        ticketSearch.value = '';
        setFieldError(ticketSearch, '');
        updateLinkMode();
    }

    function setLinkOptions(editing) {
        selectOptions(linkMode, [
            ['none', 'No ticket'],
            ['existing', 'Choose existing'],
            ['number', 'Use ticket number', editing]
        ]);
    }

    function updateLinkMode() {
        const existing = linkMode.value === 'existing';
        document.querySelector('#entry-existing').hidden = !existing;
        document.querySelector('#entry-numbered').hidden = linkMode.value !== 'number';
        ticketNumber.required = linkMode.value === 'number';
        ticketSearch.disabled = busy || !entryProject.value;
        selectedTicketPanel.hidden = !selectedTicket;
        editLinkedTicket.hidden = choosingTicket;
        const title = document.querySelector('#entry-selected-ticket-title');
        const prefix = getTicketUrlPrefix(entryProject.value);
        const link = createExternalTicketLink(prefix, selectedTicket?.number);
        const label = selectedTicket?.label ?? '';
        if (link) title.replaceChildren(link, label.slice(selectedTicket.number.length));
        else title.textContent = label;
        updateNumberLink();
        ticketChooser.hidden = !choosingTicket;
        changeTicket.textContent = choosingTicket ? 'Cancel change' : 'Change';
        changeTicket.setAttribute('aria-expanded', String(choosingTicket));
    }

    function updateNumberLink() {
        const preview = document.querySelector('#entry-number-link');
        const link = createExternalTicketLink(getTicketUrlPrefix(entryProject.value), ticketNumber.value.trim());
        preview.hidden = !link || linkMode.value !== 'number';
        preview.replaceChildren(...(link ? ['Open ', link] : []));
    }

    ticketNumber.addEventListener('input', updateNumberLink);

    function cancelLookup() {
        lookupRequest++;
        clearTimeout(lookupTimer);
        ticketResults.replaceChildren();
        ticketResults.removeAttribute('aria-busy');
        message(lookupFeedback, '');
    }

    async function lookupTickets() {
        const request = ++lookupRequest;
        if (!editor.open || linkMode.value !== 'existing' || !choosingTicket) return;
        if (!entryProject.value) {
            message(lookupFeedback, 'Choose a project to search its tickets.');
            return;
        }
        const query = ticketSearch.value.trim();
        const filters = { projectId: entryProject.value, q: query, includeOlderDone: true, pageSize: 50, newestFirst: true };
        ticketResults.setAttribute('aria-busy', 'true');
        message(lookupFeedback, 'Finding tickets…');
        try {
            const { items: tickets } = await searchApi('tickets', filters);
            if (request !== lookupRequest || !editor.open) return;
            ticketResults.replaceChildren(...tickets.map(ticket => {
                const row = make('li', '');
                const result = make('button', 'quiet entry-ticket-result');
                result.type = 'button';
                result.append(make('strong', '', ticket.title), make('span', '',
                    [ticket.externalTicketNumber, statusLabels[ticket.status]].filter(Boolean).join(' · ')));
                result.setAttribute('aria-label', ticketLabel(ticket));
                result.addEventListener('click', () => {
                    cancelLookup();
                    selectTicket(ticket);
                    changeTicket.focus();
                });
                row.append(result);
                return row;
            }));
            message(lookupFeedback, tickets.length >= ticketLookupLimit ? 'Showing up to 50 tickets. Type to narrow the results.'
                : tickets.length ? tickets.length + (tickets.length === 1 ? ' ticket found.' : ' tickets found.')
                    : query ? 'No matching tickets. Try another title or number.' : 'No tickets in this project.');
        } catch (error) {
            if (request === lookupRequest && editor.open) message(lookupFeedback, error.message, true);
        } finally {
            if (request === lookupRequest) ticketResults.removeAttribute('aria-busy');
        }
    }

    changeTicket.addEventListener('click', () => {
        choosingTicket = !choosingTicket;
        cancelLookup();
        updateLinkMode();
        if (choosingTicket) {
            ticketSearch.focus();
            void lookupTickets();
        }
    });
    entryProject.addEventListener('change', () => {
        cancelLookup();
        selectTicket(null);
        void lookupTickets();
    });
    linkMode.addEventListener('change', () => {
        cancelLookup();
        updateLinkMode();
        if (linkMode.value === 'existing' && choosingTicket) {
            if (!ticketSearch.disabled) ticketSearch.focus();
            void lookupTickets();
        }
    });
    ticketSearch.addEventListener('input', () => {
        cancelLookup();
        lookupTimer = setTimeout(lookupTickets, 200);
    });
    ticketSearch.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const first = ticketResults.querySelector('button');
        if (event.key === 'ArrowDown') first?.focus();
        else if (ticketResults.children.length === 1) first.click();
        else if (!first) {
            clearTimeout(lookupTimer);
            void lookupTickets();
        }
    });
    ticketResults.addEventListener('keydown', event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const row = event.target.closest('li');
        if (!row) return;
        event.preventDefault();
        const adjacent = event.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
        if (adjacent) adjacent.querySelector('button').focus();
        else if (event.key === 'ArrowUp') ticketSearch.focus();
    });
    entryTitle.addEventListener('input', () => { ticketTitle.placeholder = entryTitle.value; });

    function clockValue(value) {
        const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim());
        if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return '';
        return match[1].padStart(2, '0') + ':' + match[2];
    }

    function editInstant(field, clock, saved) {
        const time = clockValue(clock.value);
        const value = field.value + 'T' + time;
        if (saved && value === localDateTime(new Date(saved))) return new Date(saved);
        const date = new Date(value);
        if (!readDate(field.value) || !time || Number.isNaN(date.getTime()) || localDateTime(date) !== value) return null;
        return date;
    }

    function fillInstant(field, clock, date) {
        [field.value, clock.value] = localDateTime(date).split('T');
    }

    function readEditorTimes() {
        const original = entry ?? copySource;
        return [editInstant(entryStart, startClock, presetStart ?? original?.startTime),
            editInstant(entryEnd, endClock, presetEnd ?? original?.endTime)];
    }

    function renderEditorPlanner(reveal = false) {
        const day = readDate(plannerDay);
        const [start, end] = readEditorTimes();
        if (!day) return;
        const next = shiftDay(day, 1);
        const currentId = entry?.id;
        const items = plannerItems.filter(item => item.id !== currentId);
        const planned = start && end && end > start;
        slotSummary.textContent = planned ? timeSpan({ startTime: start, endTime: end }) : '';
        if (planned) {
            items.push({
                id: 'editor-draft', draft: true, activityTitle: 'Selected slot',
                startTime: start.toISOString(), endTime: end.toISOString(), projectId: entryProject.value
            });
        }
        entryPlanner.render({ view: 'day', range: { start: day, end: next }, items, anchor: day, projectReady: true });
        if (reveal) entryPlanner.revealTime(start ?? new Date(plannerDay + 'T09:00:00'));
    }

    async function syncEditorPlanner({ reveal = false, reload = false } = {}) {
        if (!editor.open || !readDate(entryStart.value)) return;
        const dayKey = entryStart.value;
        const newDay = dayKey !== plannerDay;
        if (newDay || reload) {
            plannerDay = dayKey;
            plannerDate.value = dayKey;
            plannerDate.removeAttribute('aria-invalid');
            plannerDate.removeAttribute('aria-describedby');
            plannerItems = [];
            plannerLoading = true;
            plannerRetry.hidden = true;
            entryPlanner.setBusy(true);
            message(plannerFeedback, 'Loading this day’s entries…');
        }
        renderEditorPlanner(reveal || newDay);
        if (!newDay && !reload) return;
        const request = ++plannerRequest;
        const day = readDate(dayKey);
        const params = { start: day.toISOString(), end: shiftDay(day, 1).toISOString() };
        try {
            const items = (await searchApi('time-entries', params)).items;
            if (request !== plannerRequest || !editor.open) return;
            plannerItems = items;
            message(plannerFeedback, '');
            renderEditorPlanner();
        } catch {
            if (request === plannerRequest && editor.open) {
                message(plannerFeedback, 'Could not load this day’s entries. You can still pick a slot.', true);
                plannerRetry.hidden = false;
            }
        } finally {
            if (request === plannerRequest) {
                plannerLoading = false;
                entryPlanner.setBusy(busy);
            }
        }
    }

    function applyEditorSlot(start, end, reveal = false) {
        if (busy || !editor.open) return;
        presetStart = start.toISOString();
        presetEnd = end.toISOString();
        fillInstant(entryStart, startClock, start);
        fillInstant(entryEnd, endClock, end);
        plannerDate.value = localDate(start);
        plannerDate.removeAttribute('aria-invalid');
        plannerDate.removeAttribute('aria-describedby');
        if (!plannerLoading && plannerRetry.hidden) message(plannerFeedback, '');
        refreshEntryErrors();
        updateDuration();
        void syncEditorPlanner({ reveal });
    }

    function choosePlannerDay(day) {
        if (!day || busy) return;
        const [start, end] = readEditorTimes();
        const elapsed = start && end && end > start ? end - start : 3600000;
        const clock = clockValue(startClock.value) || '09:00';
        const value = localDate(day) + 'T' + clock;
        const moved = new Date(value);
        const startOnDay = localDateTime(moved) === value ? moved : new Date(localDate(day) + 'T09:00:00');
        applyEditorSlot(startOnDay, new Date(startOnDay.getTime() + elapsed), true);
    }

    function changePlannerDate() {
        const day = readDate(plannerDate.value);
        if (day) {
            if (plannerDate.hasAttribute('aria-invalid')) message(plannerFeedback, '');
            plannerDate.removeAttribute('aria-invalid');
            choosePlannerDay(day);
        } else {
            plannerDate.setAttribute('aria-invalid', 'true');
            plannerDate.setAttribute('aria-describedby', 'entry-planner-feedback');
            message(plannerFeedback, 'Enter a day in YYYY-MM-DD format.', true);
        }
    }

    plannerDate.addEventListener('change', changePlannerDate);
    plannerRetry.addEventListener('click', () => {
        plannerDate.focus({ preventScroll: true });
        void syncEditorPlanner({ reload: true });
    });
    plannerDate.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        changePlannerDate();
    });
    for (const [control, step] of [[plannerPrevious, -1], [plannerNext, 1]]) {
        control.addEventListener('click', () => {
            const day = readDate(plannerDay);
            if (day) choosePlannerDay(shiftDay(day, step));
        });
    }

    function updateDuration() {
        const output = document.querySelector('#entry-duration');
        const [start, end] = readEditorTimes();
        const elapsed = start && end ? end - start : 0;
        output.textContent = elapsed > 0 ? duration(elapsed) : '';
        for (const button of durationOptions) {
            button.setAttribute('aria-pressed', String(elapsed === Number(button.dataset.entryMinutes) * 60000));
        }
    }

    for (const button of durationOptions) {
        button.addEventListener('click', () => {
            const start = editInstant(entryStart, startClock, (entry ?? copySource)?.startTime);
            if (!start) {
                const field = readDate(entryStart.value) ? startClock : entryStart;
                setFieldError(field, 'Enter a valid start date and time to set the duration.');
                field.focus();
                return;
            }
            const end = new Date(start.getTime() + Number(button.dataset.entryMinutes) * 60000);
            presetEnd = end.toISOString();
            fillInstant(entryEnd, endClock, end);
            refreshEntryErrors();
            message(entryFeedback, '');
            updateDuration();
            void syncEditorPlanner();
        });
    }

    for (const field of [entryStart, entryEnd, startClock, endClock]) {
        field.addEventListener('input', () => {
            if (field === entryEnd || field === endClock) presetEnd = null;
            else presetStart = null;
            updateDuration();
            void syncEditorPlanner();
        });
    }
    for (const clock of [startClock, endClock]) {
        clock.addEventListener('change', () => { clock.value = clockValue(clock.value) || clock.value; });
    }
    for (const field of [from, through, calendarDate]) {
        field.addEventListener('input', () => field.removeAttribute('aria-invalid'));
    }
    form.addEventListener('input', refreshEntryErrors);
    form.addEventListener('change', refreshEntryErrors);

    function fillEditor(item, ticket, day, selection) {
        entry = item;
        copySource = null;
        presetStart = selection?.start?.toISOString() ?? null;
        presetEnd = selection?.end?.toISOString() ?? null;
        cancelLookup();
        form.reset();
        const projects = getProjects();
        const preferred = projects.some(project => project.id === recentProject) ? recentProject : '';
        const projectId = item?.projectId || ticket?.projectId || projectFilter.value || preferred;
        selectOptions(entryProject, [['', 'Choose a project'], ...projects.map(project => [project.id, project.name])],
            projectId || (projects.length === 1 ? projects[0].id : ''));
        const now = new Date();
        now.setMinutes(Math.floor(now.getMinutes() / 15) * 15, 0, 0);
        const selectedDay = day ?? (activeView === 'calendar' && calendarAnchor ? localDate(calendarAnchor) : null);
        const defaultStart = selectedDay
            ? selectedDay === localDate(now) ? now : new Date(selectedDay + 'T09:00:00')
            : now >= range.start && now < range.end ? now : new Date(localDate(range.start) + 'T09:00:00');
        fillInstant(entryStart, startClock, item ? new Date(item.startTime) : selection?.start ?? defaultStart);
        fillInstant(entryEnd, endClock, item ? new Date(item.endTime) : selection?.end ?? new Date(defaultStart.getTime() + 3600000));
        entryTitle.value = item?.activityTitle ?? '';
        ticketTitle.placeholder = entryTitle.value;
        form.elements.description.value = item?.description ?? '';
        descriptionDetails.open = Boolean(item?.description);
        exactTimes.open = false;
        const ticketId = item?.ticketId ?? ticket?.id;
        if (ticket && ticket.id === ticketId) selectTicket(ticket);
        else if (ticketId) selectTicket({ id: ticketId }, 'Loading ticket…');
        else selectTicket(null);
        setLinkOptions(Boolean(item));
        for (const [field] of entryFieldErrors()) setFieldError(field, '');
        linkMode.value = ticketId ? 'existing' : 'none';
        editorHeading.textContent = item ? 'Edit time entry' : 'New time entry';
        duplicateEntry.hidden = deleteEntry.hidden = !item;
        copyToday.hidden = true;
        reloadEntry.hidden = true;
        message(entryFeedback, '');
        message(lookupFeedback, '');
        updateLinkMode();
        updateDuration();
        editorBaseline = editorSnapshot();
        return ticketId;
    }

    function openEditor(item = null, ticket = null, day = null, selection = null) {
        if (busy || editor.open || !getProjects().length) return;
        const ticketId = fillEditor(item, ticket, day, selection);
        const focusTarget = phone.matches ? editorHeading : entryTitle;
        focusTarget.setAttribute('autofocus', '');
        positionEditor();
        editor.showModal();
        editorBody.scrollTop = 0;
        focusTarget.removeAttribute('autofocus');
        void syncEditorPlanner({ reveal: true });
        if (item && ticketId && ticket?.id !== ticketId) loadSelectedTicket(item, ticketId);
    }

    function positionEditor() {
        const visual = window.visualViewport;
        if (!visual) return;
        editor.style.setProperty('--editor-viewport-height', visual.height + 'px');
        editor.style.setProperty('--editor-bottom', Math.max(0, window.innerHeight - visual.offsetTop - visual.height) + 'px');
    }

    window.visualViewport?.addEventListener('resize', () => { if (editor.open) positionEditor(); });
    window.visualViewport?.addEventListener('scroll', () => { if (editor.open) positionEditor(); });

    function loadSelectedTicket(item, ticketId) {
        const selected = selectedTicket;
        void findTicket(ticketId).then(found => {
            if (!editor.open || (entry ?? copySource) !== item || selectedTicket !== selected) return;
            selected.number = found.externalTicketNumber;
            selected.label = ticketLabel(found);
            updateLinkMode();
        }).catch(() => {
            if (!editor.open || (entry ?? copySource) !== item || selectedTicket !== selected) return;
            selected.label = 'Previously linked ticket';
            updateLinkMode();
        });
    }

    function setBusy(value) {
        busy = value;
        if (value) entryContextMenu.close();
        form.setAttribute('aria-busy', String(value));
        for (const control of form.elements) {
            if ('disabled' in control && !control.closest('project-picker, .date-picker-panel')) control.disabled = value;
        }
        document.querySelector('#close-time-editor').disabled = value;
        const customControls = form.querySelectorAll('project-picker, date-picker');
        const calendarActions = [...calendarModes, entrySearch, clearSearch, phoneSchedule, phoneTimeline];
        for (const control of [...customControls, ...calendarActions, calendarDate.closest('date-picker'),
            projectFilter]) control.disabled = value;
        calendar.setBusy(value);
        entryPlanner.setBusy(value || plannerLoading);
        updateLinkMode();
        onBusy();
    }

    async function moveCalendarEntry(item, start, end) {
        if (busy || !entriesReady) return;
        const expected = revision;
        const index = entries.findIndex(entry => entry.id === item.id);
        if (index < 0) return;
        const changed = { ...item, startTime: start.toISOString(), endTime: end.toISOString() };
        const { id, ...payload } = changed;
        entries[index] = changed;
        setBusy(true);
        renderEntries();
        message(feedback, 'Saving time change…');
        try {
            const saved = await api('/' + encodeURIComponent(id), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }, 'time-entries');
            if (revision !== expected) return;
            entries[index] = saved;
            renderEntries();
            message(feedback, '');
            showSnackbar('Time updated.');
            onChange();
        } catch (error) {
            if (revision !== expected) return;
            entries[index] = item;
            renderEntries();
            message(feedback, error.message, true);
        } finally {
            if (revision === expected) setBusy(false);
        }
    }

    async function mutate(action, notice) {
        const expected = revision;
        const status = editor.open ? entryFeedback : historyDialog.open ? historyFeedback : feedback;
        setBusy(true);
        message(status, 'Saving…');
        try {
            const saved = await action();
            if (revision !== expected) return;
            if (saved?.projectId) {
                recentProject = saved.projectId;
                saveViewPreference();
            }
            message(status, '');
            if (editor.open) editor.close();
            showSnackbar(notice);
            if (historyDialog.open && historyTicket) {
                void showHistory(historyTicket, historyTrigger, returnFromHistory, saved?.id);
            }
            if (!view.hidden) {
                if (saved && (Date.parse(saved.startTime) >= range.end.getTime() || Date.parse(saved.endTime) <= range.start.getTime())) {
                    const start = dateAtMidnight(localDate(new Date(saved.startTime)));
                    if (activeView === 'calendar') setCalendarRange(start);
                    else setRange(start, shiftDay(start, Math.round((range.end - range.start) / 86400000)));
                }
                if (saved && projectFilter.value && projectFilter.value !== saved.projectId) {
                    setProjectFilter(saved.projectId);
                }
                await reload();
                if (document.activeElement === document.body && !document.querySelector('dialog[open]')) newEntry.focus();
            }
            onChange();
        } catch (error) {
            if (revision !== expected) return;
            message(status, error.message, true);
            reloadEntry.hidden = !(editor.open && entry && (error.status === 409 || error.status === 404));
        } finally {
            if (revision === expected) setBusy(false);
        }
    }

    function entryFieldErrors(start, end) {
        const startDate = readDate(entryStart.value);
        const endDate = readDate(entryEnd.value);
        return [
            [entryTitle, textFieldError(entryTitle, 'Activity title')],
            [entryStart, !startDate ? 'Enter a start date in YYYY-MM-DD format.' : ''],
            [startClock, startDate && !start ? 'Enter a valid local start time (24-hour HH:MM).' : ''],
            [entryEnd, !endDate ? 'Enter an end date in YYYY-MM-DD format.' : ''],
            [endClock, endDate && !end ? 'Enter a valid local end time (24-hour HH:MM).'
                : start && end && end <= start ? 'End must be after start.' : ''],
            [entryProject, !entryProject.value ? 'Choose a project.' : ''],
            [ticketSearch, linkMode.value === 'existing' && !selectedTicket ? 'Choose a ticket.' : ''],
            [ticketNumber, linkMode.value === 'number' && !ticketNumber.value.trim() ? 'Enter a ticket number.' : '']
        ];
    }

    function refreshEntryErrors() {
        for (const [field, error] of entryFieldErrors(...readEditorTimes())) {
            if (field.hasAttribute('aria-invalid')) setFieldError(field, error);
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        if (busy) return;
        if (plannerDay && !readDate(plannerDate.value)) {
            changePlannerDate();
            plannerDate.focus();
            return;
        }
        const [start, end] = readEditorTimes();
        const invalid = entryFieldErrors(start, end).filter(([field, error]) => setFieldError(field, error));
        if (invalid.length) {
            if (invalid.some(([field]) => exactTimes.contains(field))) exactTimes.open = true;
            message(entryFeedback, '');
            invalid[0][0].focus();
            return;
        }

        const payload = {
            projectId: entryProject.value,
            activityTitle: entryTitle.value,
            description: form.elements.description.value || null,
            startTime: start.toISOString(),
            endTime: end.toISOString()
        };
        if (linkMode.value === 'existing') payload.ticketId = selectedTicket.id;
        if (linkMode.value === 'number') {
            payload.externalTicketNumber = ticketNumber.value;
            if (ticketTitle.value.trim()) payload.newTicketTitle = ticketTitle.value;
        }
        if (entry) payload.version = entry.version;
        const path = entry ? '/' + encodeURIComponent(entry.id) : '';
        const method = entry ? 'PUT' : 'POST';
        void mutate(() => api(path, {
            method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        }, 'time-entries'), 'Time entry saved.');
    });
    async function removeTimeEntry(item) {
        const expected = revision;
        if (!item || busy || !await confirmDeletion(item.activityTitle, 'time entry') || busy || expected !== revision) return;
        const path = '/' + encodeURIComponent(item.id) + '?' + new URLSearchParams({ version: item.version });
        void mutate(() => api(path, { method: 'DELETE' }, 'time-entries'), 'Time entry deleted.');
    }
    deleteEntry.addEventListener('click', () => removeTimeEntry(entry));
    reloadEntry.addEventListener('click', async () => {
        if (!entry || busy) return;
        const original = entry;
        const expected = revision;
        setBusy(true);
        try {
            const { items: [current] } = await searchApi('time-entries', { ids: [original.id] });
            if (expected !== revision) return;
            if (!current) {
                editor.close();
                await reload();
                if (!feedback.classList.contains('error')) message(feedback, 'The entry was deleted. Showing the latest list.');
                return;
            }
            const ticketId = fillEditor(current);
            void syncEditorPlanner({ reveal: true, reload: true });
            if (ticketId) loadSelectedTicket(current, ticketId);
            message(entryFeedback, 'Latest saved entry loaded.');
        } catch (error) {
            if (expected === revision) message(entryFeedback, error.message, true);
        } finally {
            if (expected === revision) setBusy(false);
        }
    });

    function editorSnapshot() {
        const [start, end] = readEditorTimes();
        const mode = linkMode.value;
        return JSON.stringify([
            entryTitle.value, entryProject.value, form.elements.description.value, mode,
            start?.getTime() ?? [entryStart.value, startClock.value],
            end?.getTime() ?? [entryEnd.value, endClock.value],
            mode === 'existing' ? selectedTicket?.id : null,
            mode === 'number' ? ticketNumber.value : null,
            mode === 'number' ? ticketTitle.value : null
        ]);
    }

    function startEntryCopy() {
        if (!entry || busy) return;
        copySource = entry;
        entry = null;
        editorBaseline = null;
        setLinkOptions(false);
        duplicateEntry.hidden = deleteEntry.hidden = reloadEntry.hidden = true;
        copyToday.hidden = false;
        editorHeading.textContent = 'Duplicate time entry';
        editorHeading.focus({ preventScroll: true });
        editorBody.scrollTop = 0;
        void syncEditorPlanner();
        message(entryFeedback, 'Review the copy before saving.');
    }
    duplicateEntry.addEventListener('click', startEntryCopy);

    copyToday.addEventListener('click', () => {
        const [start, end] = readEditorTimes();
        if (!start || !end || end <= start) {
            message(entryFeedback, 'Enter a valid start and end time before moving the copy.', true);
            return;
        }
        const today = localDate(new Date());
        if (entryStart.value === today) {
            message(entryFeedback, 'The copy already starts today.');
            return;
        }
        const time = clockValue(startClock.value);
        const moved = new Date(today + 'T' + time);
        if (localDateTime(moved) !== today + 'T' + time) {
            message(entryFeedback, 'This local time does not exist today. Choose a different start time.', true);
            return;
        }
        const movedEnd = new Date(moved.getTime() + (end - start));
        applyEditorSlot(moved, movedEnd, true);
        message(entryFeedback, 'Copy moved to today.');
    });

    function requestEditorClose() {
        if (busy || !editor.open || discardDialog.open) return;
        if (editorBaseline === editorSnapshot()) editor.close();
        else discardDialog.showModal();
    }

    document.querySelector('#keep-time-draft').addEventListener('click', () => discardDialog.close());
    document.querySelector('#confirm-discard-time').addEventListener('click', () => {
        discardDialog.close();
        editor.close();
    });
    document.querySelector('#close-time-editor').addEventListener('click', requestEditorClose);
    document.querySelector('#cancel-time-entry').addEventListener('click', requestEditorClose);
    editor.addEventListener('cancel', event => {
        event.preventDefault();
        requestEditorClose();
    });
    function resetEditorPlanner() {
        plannerRequest++;
        plannerDay = '';
        plannerItems = [];
        plannerLoading = false;
        entryPlanner.clear();
        entryPlanner.setBusy(false);
    }
    editor.addEventListener('close', () => {
        if (editor.open) return;
        cancelLookup();
        resetEditorPlanner();
    });
    newEntry.addEventListener('click', () => openEditor());
    form.addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing && !busy) {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    function renderHistoryTicket(ticket) {
        const reference = document.querySelector('#ticket-time-reference');
        const link = createExternalTicketLink(getTicketUrlPrefix(ticket.projectId), ticket.externalTicketNumber);
        reference.replaceChildren(link ?? ticket.externalTicketNumber ?? '');
        reference.hidden = !ticket.externalTicketNumber;
        document.querySelector('#ticket-time-title').textContent = ticket.title;
        document.querySelector('#ticket-time-project').textContent =
            getProjects().find(project => project.id === ticket.projectId)?.name ?? ticket.projectName ?? 'Unassigned';
        const status = document.querySelector('#ticket-time-status');
        status.textContent = statusLabels[ticket.status];
        status.dataset.status = ticket.status;
        const blocked = document.querySelector('#ticket-time-block');
        blocked.hidden = !ticket.blocked;
        blocked.textContent = ticket.blocked ? 'Blocked · ' + ticket.blockedNote : '';
    }

    function showHistoryEdit(open) {
        historyTicketForm.hidden = !open;
        editHistoryTicket.hidden = open;
        historyBack.hidden = open || !returnFromHistory;
        logFromHistory.hidden = open || editor.open || !getProjects().some(project => project.id === historyTicket?.projectId);
        historyEntries.hidden = open;
        historyFeedback.hidden = open;
        historyEditFeedback.hidden = true;
        message(historyEditFeedback, '');
    }

    function setHistoryBlocked(blocked) {
        historyBlockedButton.setAttribute('aria-pressed', String(blocked));
        historyBlockReason.hidden = !blocked;
    }

    function startHistoryEdit() {
        historyEditBase = historyTicket;
        historyTitleInput.value = historyTicket.title;
        historyStatus.value = historyTicket.status;
        historyBlockInput.value = historyTicket.blockedNote ?? '';
        setHistoryBlocked(historyTicket.blocked);
        for (const [field] of historyFieldErrors()) setFieldError(field, '');
        showHistoryEdit(true);
        historyTitleInput.focus();
        historyTitleInput.select();
    }

    function cancelHistoryEdit() {
        showHistoryEdit(false);
        editHistoryTicket.focus();
    }

    function historyEditMessage(text, error = false) {
        historyEditFeedback.hidden = !text;
        message(historyEditFeedback, text, error);
    }

    editHistoryTicket.addEventListener('click', startHistoryEdit);
    document.querySelector('#cancel-history-ticket').addEventListener('click', cancelHistoryEdit);
    historyBlockedButton.addEventListener('click', () => {
        const blocked = historyBlockedButton.getAttribute('aria-pressed') !== 'true';
        setHistoryBlocked(blocked);
        refreshHistoryErrors();
        if (blocked) historyBlockInput.focus();
    });

    editLinkedTicket.addEventListener('click', async () => {
        const id = selectedTicket?.id;
        if (!id || busy) return;
        editLinkedTicket.disabled = true;
        try {
            const ticket = await findTicket(id);
            if (!editor.open || selectedTicket?.id !== id) return;
            void showHistory(ticket, editLinkedTicket);
            startHistoryEdit();
        } catch (error) {
            if (editor.open && selectedTicket?.id === id) message(entryFeedback, error.message, true);
        } finally {
            editLinkedTicket.disabled = busy;
        }
    });

    function historyFieldErrors() {
        const blocked = historyBlockedButton.getAttribute('aria-pressed') === 'true';
        return [
            [historyTitleInput, textFieldError(historyTitleInput, 'Ticket title')],
            [historyBlockedButton, blocked && historyStatus.value === 'DONE' ? 'Unblock the ticket before marking it Done.' : ''],
            [historyBlockInput, blocked && !historyBlockInput.value.trim() ? 'Enter a blocking reason.' : '']
        ];
    }

    function refreshHistoryErrors() {
        for (const [field, error] of historyFieldErrors()) {
            if (field.hasAttribute('aria-invalid')) setFieldError(field, error);
        }
    }

    historyTicketForm.addEventListener('input', refreshHistoryErrors);
    historyTicketForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (historyTicketForm.hasAttribute('aria-busy')) return;
        const original = historyEditBase;
        const blocked = historyBlockedButton.getAttribute('aria-pressed') === 'true';
        const values = {
            title: historyTitleInput.value.trim(),
            status: historyStatus.value,
            blocked,
            blockedNote: blocked ? historyBlockInput.value.trim() : null
        };
        const invalid = historyFieldErrors().filter(([field, error]) => setFieldError(field, error));
        if (invalid.length) {
            historyEditMessage('');
            invalid[0][0].focus();
            return;
        }
        const changes = Object.fromEntries(Object.entries(values).filter(([field, value]) => value !== original[field]));
        if (!Object.keys(changes).length) {
            cancelHistoryEdit();
            return;
        }
        const controls = [...historyTicketForm.querySelectorAll('button, textarea, input')];
        controls.push(closeHistory);
        historyTicketForm.setAttribute('aria-busy', 'true');
        controls.forEach(control => { control.disabled = true; });
        historyEditMessage('Saving ticket…');
        try {
            const latest = await findTicket(original.id);
            if (!historyDialog.open || historyTicket?.id !== original.id) return;
            if (Object.keys(changes).some(field => latest[field] !== original[field] && latest[field] !== changes[field])) {
                historyTicket = latest;
                renderHistoryTicket(latest);
                throw new Error('This ticket changed while you were editing. Cancel and reopen the editor to review the latest values.');
            }
            const saved = await updateTicket(latest, changes);
            if (!historyDialog.open || historyTicket?.id !== original.id) return;
            historyTicket = saved;
            entryTickets.set(saved.id, saved);
            if (editor.open && selectedTicket?.id === saved.id) {
                selectedTicket = { ...selectedTicket, number: saved.externalTicketNumber, label: ticketLabel(saved) };
                updateLinkMode();
            }
            renderHistoryTicket(saved);
            showHistoryEdit(false);
            historyEditMessage('');
            showSnackbar('Ticket saved.');
            editHistoryTicket.focus();
            onChange();
        } catch (error) {
            if (historyDialog.open && historyTicket?.id === original.id) historyEditMessage(error.message, true);
        } finally {
            historyTicketForm.removeAttribute('aria-busy');
            controls.forEach(control => { control.disabled = false; });
        }
    });

    historyTicketForm.addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
            event.preventDefault();
            historyTicketForm.requestSubmit();
        }
    });
    historyDialog.addEventListener('cancel', event => {
        if (historyTicketForm.hidden) return;
        event.preventDefault();
        if (!historyTicketForm.hasAttribute('aria-busy')) cancelHistoryEdit();
    });

    async function showHistory(ticket, trigger, onBack = null, focusEntryId = null) {
        historyTicket = ticket;
        historyTrigger = trigger;
        returnFromHistory = onBack;
        showHistoryEdit(false);
        const request = ++historyRequest;
        renderHistoryTicket(ticket);
        historyEntries.replaceChildren();
        message(historyFeedback, 'Loading time history…');
        if (!historyDialog.open) historyDialog.showModal();
        else if (!historyDialog.contains(document.activeElement)) document.querySelector('#close-ticket-time').focus();

        try {
            const history = await searchApi('time-entries', {
                ticketIds: [ticket.id], newestFirst: true, includeDuration: true
            });
            if (request !== historyRequest || !historyDialog.open) return;
            if (!history.items.length) {
                message(historyFeedback, 'No time logged for this ticket.');
                return;
            }
            message(historyFeedback, duration(history.durationMilliseconds) + ' logged across ' + history.items.length
                + (history.items.length === 1 ? ' entry' : ' entries'));
            historyEntries.append(...history.items.map(item => entryRow(item, true)));
            if (focusEntryId && document.activeElement === document.querySelector('#close-ticket-time')) {
                historyEntries.querySelector(`[data-entry-id="${CSS.escape(focusEntryId)}"] .time-edit-action`)?.focus();
            }
        } catch (error) {
            if (request === historyRequest && historyDialog.open) message(historyFeedback, error.message, true);
        }
    }

    closeHistory.addEventListener('click', () => historyDialog.close());
    historyBack.addEventListener('click', () => {
        const back = returnFromHistory;
        historyTrigger = null;
        historyDialog.close();
        back?.();
    });
    logFromHistory.addEventListener('click', () => {
        const ticket = historyTicket;
        if (ticket) openEditor(null, ticket);
    });
    historyDialog.addEventListener('close', () => {
        historyRequest++;
        if (editor.open && historyTrigger === editLinkedTicket) {
            editLinkedTicket.focus({ preventScroll: true });
        } else if (!editor.open && historyTicket) {
            if (historyTrigger?.isConnected && !historyTrigger.closest('[hidden]')) historyTrigger.focus();
            else if (!view.hidden) newEntry.focus();
            else document.querySelector('#open-command-palette').focus();
        }
        historyTicket = null;
        historyEditBase = null;
        historyTrigger = null;
        returnFromHistory = null;
    });

    function reset() {
        entryContextMenu.close();
        exporter.showPage(false);
        exporter.reset();
        exporter.openAccount(null);
        revision++;
        listRequest++;
        entryTickets.clear();
        historyRequest++;
        lookupRequest++;
        searchRequest++;
        clearTimeout(searchTimer);
        clearTimeout(lookupTimer);
        entry = copySource = editorBaseline = null;
        presetStart = null;
        presetEnd = null;
        resetEditorPlanner();
        entries = [];
        entriesReady = false;
        historyTicket = null;
        historyEditBase = null;
        historyTrigger = null;
        returnFromHistory = null;
        storageKey = null;
        calendarMode = defaultCalendarMode();
        calendarAnchor = null;
        phoneLayout = 'schedule';
        recentProject = '';
        lastTimelineScroll = null;
        phoneEntries.replaceChildren();
        phoneEntries.removeAttribute('aria-busy');
        delete phonePlanner.dataset.date;
        calendarNavigated = false;
        form.reset();
        projectFilter.setOptions([]);
        entryProject.setOptions([]);
        selectTicket(null);
        cancelLookup();
        list.replaceChildren();
        list.removeAttribute('aria-busy');
        daysOverview.replaceChildren();
        daysOverview.hidden = true;
        calendar.clear();
        entrySearch.value = '';
        matchedTickets.clear();
        searching = false;
        searchNotice = '';
        clearSearch.hidden = true;
        filterFeedback.hidden = true;
        activeView = 'list';
        pageHeading.textContent = 'Timesheets';
        list.hidden = false;
        calendarSection.hidden = true;
        updatePhoneLayout();
        placeCalendarControls(false);
        view.classList.remove('calendar-active');
        indicateTimeFilters();
        historyEntries.replaceChildren();
        document.querySelector('#ticket-time-title').textContent = '';
        document.querySelector('#time-range-summary').textContent = '';
        rangeDuration.textContent = '—';
        rangeCount.textContent = '—';
        message(entryFeedback, '');
        message(lookupFeedback, '');
        message(feedback, '');
        message(historyFeedback, '');
        currentWeek();
        setBusy(false);
    }

    placeListMetrics();
    currentWeek();
    return {
        reload, updateProjects, reset, openAccount, openEditor, showHistory, duration, setProjectFilter,
        restoreView: switchView, closeTimePanels,
        showExportPage: exporter.showPage, reloadExport: exporter.reload,
        get busy() { return busy; },
        get projectFilterId() { return projectFilter.value; }
    };
}
