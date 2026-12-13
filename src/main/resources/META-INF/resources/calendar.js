function createTimeCalendar(viewport, { localDate, shiftDay, duration, entryTicketLink, onEdit, onContext, onCreate, onDrill, onMove, onInvalid, draftMode = false }) {
    const minuteMs = 60000;
    const dayMinutes = 1440;
    const snap = 15;
    const hourHeight = 56;
    const dateLabel = dateLabelFormatter({ weekday: 'long', month: 'short', day: 'numeric' });
    const shortWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    const timeLabel = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    let mode;
    let lastMode;
    let entriesById = new Map();
    let canCreate = false;
    let busy = false;
    let drag;
    let scrollFrame;
    let ignoreClickUntil = 0;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function button(className, text, label, action) {
        const node = element('button', className, text);
        node.type = 'button';
        node.setAttribute('aria-label', label);
        if (action) node.addEventListener('click', action);
        return node;
    }

    function slotDate(day, minutes) {
        const base = new Date(day);
        const first = shiftDay(base, Math.floor(minutes / dayMinutes));
        const minute = (minutes % dayMinutes + dayMinutes) % dayMinutes;
        first.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
        return wallMinute(first) === minute ? first : null;
    }

    function wallMinute(date) {
        return date.getHours() * 60 + date.getMinutes();
    }

    function dayIndex(day) {
        return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000;
    }

    function eventColor(entry) {
        const text = entry.ticketId || entry.projectId + ':' + entry.activityTitle.toLowerCase();
        let hash = 0;
        for (const char of text) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
        return hash % 7;
    }

    function eventSegment(item, day, next) {
        const start = new Date(item.startTime);
        const end = new Date(item.endTime);
        if (start >= next || end <= day) return null;
        const top = start <= day ? 0 : wallMinute(start);
        const bottom = end >= next ? dayMinutes : wallMinute(end);
        const visibleMinutes = Math.max(snap, bottom > top ? bottom - top : (end - start) / minuteMs);
        return {
            item, start, end, top,
            bottom: Math.min(dayMinutes, top + visibleMinutes),
            startsHere: start >= day,
            endsHere: end <= next
        };
    }

    function arrange(segments) {
        segments.sort((a, b) => a.top - b.top || b.bottom - a.bottom);
        let cluster = [];
        let clusterEnd = 0;
        let lanes = [];
        const close = () => {
            for (const segment of cluster) segment.columns = lanes.length;
            cluster = [];
            lanes = [];
        };
        for (const segment of segments) {
            if (segment.top >= clusterEnd) close();
            let lane = lanes.findIndex(end => end <= segment.top);
            if (lane < 0) lane = lanes.length;
            lanes[lane] = segment.bottom;
            segment.lane = lane;
            cluster.push(segment);
            clusterEnd = Math.max(...lanes);
        }
        close();
        return segments;
    }

    function eventNode(segment, timed) {
        const { item, start, end, top, bottom } = segment;
        const wrapper = element('article', timed && bottom - top <= 30 ? 'calendar-event compact' : 'calendar-event');
        wrapper.dataset.calendarEntry = item.id;
        wrapper.dataset.calendarColor = eventColor(item);
        const time = timeLabel.format(start) + '–' + timeLabel.format(end);
        const crossesYear = start.getFullYear() !== end.getFullYear();
        const eventTime = crossesYear
            ? dateLabel(start, true) + ', ' + timeLabel.format(start) + ' – ' + dateLabel(end, true) + ', ' + timeLabel.format(end)
            : dateLabel(start) + ', ' + time;
        const edit = draftMode
            ? element('div', 'calendar-event-button')
            : button('calendar-event-button', '', 'Edit calendar entry: ' + item.activityTitle + ', ' + eventTime);
        if (draftMode) wrapper.toggleAttribute('data-calendar-draft', Boolean(item.draft));
        else bindItemContext(wrapper, edit, point => !busy && !drag?.active && onContext(item, edit, point));
        edit.title = item.activityTitle + ' · ' + eventTime;
        edit.append(element('span', 'calendar-event-title', item.activityTitle),
            element('span', 'calendar-event-time', timed ? time : timeLabel.format(start)));
        const content = element('div', 'calendar-event-content');
        content.append(edit);
        const link = draftMode ? null : entryTicketLink(item, { withIcon: true });
        if (link) content.append(link);
        wrapper.append(content);
        if (timed) {
            if (bottom - top >= 60) wrapper.classList.add('calendar-ticket-caption');
            if (bottom - top >= 90) wrapper.classList.add('calendar-wrap-title');
            wrapper.style.setProperty('--time-top', top / dayMinutes * 100 + '%');
            wrapper.style.setProperty('--time-height', (bottom - top) / dayMinutes * 100 + '%');
            wrapper.style.setProperty('--time-left', segment.lane / segment.columns * 100 + '%');
            wrapper.style.setProperty('--time-width', 100 / segment.columns + '%');
            if (segment.startsHere && (!draftMode || item.draft)) {
                const handle = element('span', 'calendar-resize calendar-resize-start');
                handle.dataset.calendarResize = 'start';
                handle.title = 'Drag to change start';
                handle.setAttribute('aria-hidden', 'true');
                wrapper.append(handle);
            }
            if (segment.endsHere && (!draftMode || item.draft)) {
                const handle = element('span', 'calendar-resize calendar-resize-end');
                handle.dataset.calendarResize = 'end';
                handle.title = 'Drag to change end';
                handle.setAttribute('aria-hidden', 'true');
                wrapper.append(handle);
            }
        }
        return wrapper;
    }

    function timedView(days, entries, projectReady) {
        const grid = element('div', 'calendar-timed-grid');
        grid.style.setProperty('--calendar-days', days.length);
        const hourHeading = element('div', 'calendar-hour-heading', 'Time');
        grid.append(hourHeading);
        const hours = element('div', 'calendar-hours');
        hours.setAttribute('aria-hidden', 'true');
        for (let hour = 0; hour < 24; hour++) {
            const label = element('span', 'calendar-hour-label', String(hour).padStart(2, '0') + ':00');
            hours.append(label);
        }

        const crossesYear = days[0]?.getFullYear() !== days.at(-1)?.getFullYear();
        const currentYear = new Date().getFullYear();
        for (const day of days) {
            const next = shiftDay(day, 1);
            const label = dateLabel(day, crossesYear);
            const total = entries.reduce((sum, item) => item.draft ? sum : sum + Math.max(0,
                Math.min(Date.parse(item.endTime), next.getTime()) - Math.max(Date.parse(item.startTime), day.getTime())), 0);
            const header = element('div', 'calendar-day-heading');
            const caption = element('div', 'calendar-day-label');
            caption.append(element('strong', '', shortWeekday.format(day) + ' ' + day.getDate()));
            if (crossesYear || (days.length === 1 && day.getFullYear() !== currentYear)) {
                caption.append(element('span', 'calendar-day-year', day.getFullYear()));
            }
            caption.append(element('span', 'calendar-day-total', duration(total)));
            const add = button('calendar-day-add', '', 'Log time on ' + label, () => {
                if (!busy) createAt(day, 9 * 60);
            });
            setLogTimeIcon(add, 'Log time on ' + label);
            add.disabled = !projectReady;
            header.append(caption);
            if (!draftMode) header.append(add);
            grid.append(header);
        }

        grid.append(hours);

        for (const day of days) {
            const next = shiftDay(day, 1);
            const column = element('div', 'calendar-timed-day');
            column.dataset.calendarDate = localDate(day);
            column.setAttribute('aria-label', dateLabel(day, crossesYear));
            const segments = entries.map(item => eventSegment(item, day, next)).filter(Boolean);
            column.append(...arrange(segments).map(segment => eventNode(segment, true)));
            grid.append(column);
        }
        return grid;
    }

    function monthView(days, entries, anchor, projectReady) {
        const grid = element('div', 'calendar-month-grid');
        for (const date of days.slice(0, 7)) grid.append(element('div', 'calendar-month-weekday', shortWeekday.format(date)));

        for (const [index, day] of days.entries()) {
            const next = shiftDay(day, 1);
            const adjacentYear = day.getFullYear() !== anchor.getFullYear();
            const label = dateLabel(day, adjacentYear);
            const cell = element('div', 'calendar-month-day');
            cell.dataset.calendarDate = localDate(day);
            cell.classList.toggle('outside-month', day.getMonth() !== anchor.getMonth());
            cell.classList.toggle('calendar-today', localDate(day) === localDate(new Date()));
            const header = element('div', 'calendar-month-heading');
            const openDay = button('calendar-month-date', day.getDate(), 'Open ' + label, () => { if (!busy) onDrill(day); });
            openDay.title = label;
            if (adjacentYear && (index === 0 || day.getDate() === 1)) {
                openDay.append(element('small', 'calendar-month-year', day.getFullYear()));
            }
            const add = button('calendar-day-add', '', 'Log time on ' + label, () => { if (!busy) createAt(day, 9 * 60); });
            setLogTimeIcon(add, 'Log time on ' + label);
            add.disabled = !projectReady;
            header.append(openDay, add);
            cell.append(header);

            const segments = entries.map(item => eventSegment(item, day, next)).filter(Boolean)
                .sort((first, second) => first.start - second.start || first.item.id.localeCompare(second.item.id));
            if (segments.length) {
                const count = segments.length;
                openDay.setAttribute('aria-label', 'Open ' + label + ', ' + count + (count === 1 ? ' entry' : ' entries'));
                const marker = element('span', 'calendar-month-count', count);
                marker.setAttribute('aria-hidden', 'true');
                openDay.append(marker);
            }
            cell.append(...segments.slice(0, 3).map(segment => eventNode(segment, false)));
            if (segments.length > 3) {
                cell.append(button('calendar-month-more', '+' + (segments.length - 3) + ' more', 'See all entries on ' + label,
                    () => { if (!busy) onDrill(day); }));
            }
            grid.append(cell);
        }
        return grid;
    }

    function render({ view, range, items, anchor, projectReady }) {
        clearGesture();
        mode = view;
        canCreate = projectReady;
        entriesById = new Map(items.map(item => [item.id, item]));
        const days = [];
        for (let date = range.start; date < range.end; date = shiftDay(date, 1)) days.push(date);
        const timed = mode !== 'month';
        const scroll = mode === lastMode ? viewport.scrollTop : timed ? 8 * hourHeight : 0;
        const horizontal = mode === lastMode ? viewport.scrollLeft : 0;
        lastMode = mode;
        viewport.replaceChildren(timed ? timedView(days, items, projectReady) : monthView(days, items, anchor, projectReady));
        updateNowMarker();
        viewport.scrollTop = scroll;
        viewport.scrollLeft = horizontal;
    }

    function updateNowMarker() {
        viewport.querySelector('.calendar-now')?.remove();
        const now = new Date();
        const column = viewport.querySelector('.calendar-timed-day[data-calendar-date="' + localDate(now) + '"]');
        if (!column) return;
        const marker = element('span', 'calendar-now');
        marker.style.top = wallMinute(now) / dayMinutes * 100 + '%';
        marker.setAttribute('aria-hidden', 'true');
        column.append(marker);
    }

    setInterval(() => {
        if (!document.hidden && viewport.getClientRects().length) updateNowMarker();
    }, 60000);

    function createAt(day, minute, length = 60) {
        const start = slotDate(day, minute);
        if (!start) {
            onInvalid('This local time does not exist due to a clock change.');
            return;
        }
        onCreate(start, new Date(start.getTime() + length * minuteMs));
    }

    function hit(x, y, round = Math.floor) {
        const cell = document.elementFromPoint(x, y)?.closest('[data-calendar-date]');
        if (!cell || !viewport.contains(cell)) return null;
        const day = new Date(cell.dataset.calendarDate + 'T00:00:00');
        if (mode === 'month') return { day, minute: 0 };
        const rect = cell.getBoundingClientRect();
        const minute = Math.max(0, Math.min(dayMinutes - (round === Math.floor ? snap : 0),
            round((y - rect.top) / rect.height * dayMinutes / snap) * snap));
        return { day, minute };
    }

    function startGesture(target, x, y, touch) {
        if (busy || target.closest('a')) return;
        const wrapper = target.closest(draftMode ? '[data-calendar-draft]' : '[data-calendar-entry]');
        const item = wrapper && entriesById.get(wrapper.dataset.calendarEntry);
        if (!item && (!canCreate || mode === 'month' || target.closest('button'))) return;
        const origin = hit(x, y);
        if (!origin) return;
        drag = {
            wrapper, item, origin, x, y, touch,
            kind: target.dataset.calendarResize || (item ? 'move' : 'select')
        };
        if (touch) {
            drag.timer = setTimeout(() => {
                if (drag?.touch) activate(x, y);
            }, 320);
        }
    }

    function activate(x, y) {
        drag.active = true;
        drag.wrapper?.classList.add('calendar-source');
        viewport.classList.add('calendar-dragging');
        updateGhost(x, y);
        scrollFrame = requestAnimationFrame(autoScroll);
    }

    function datesFor(target) {
        if (!target || !drag) return null;
        const { item, origin, kind } = drag;
        if (kind === 'select') {
            const a = slotDate(origin.day, origin.minute);
            const b = slotDate(target.day, target.minute);
            if (!a || !b) return null;
            return [new Date(Math.min(a, b)), new Date(Math.max(a, b) + snap * minuteMs)];
        }

        const start = new Date(item.startTime);
        const end = new Date(item.endTime);
        if (kind === 'start' || kind === 'end') {
            const edge = slotDate(target.day, target.minute);
            if (!edge) return null;
            const dates = kind === 'start' ? [edge, end] : [start, edge];
            return dates[1] > dates[0] ? dates : null;
        }

        const deltaDay = dayIndex(target.day) - dayIndex(origin.day);
        const moved = shiftDay(start, deltaDay);
        if (mode === 'month' && (wallMinute(moved) !== wallMinute(start))) return null;
        const newStart = mode === 'month' ? moved
            : slotDate(new Date(localDate(moved) + 'T00:00:00'),
                Math.round(wallMinute(start) / snap) * snap + target.minute - origin.minute);
        return newStart ? [newStart, new Date(newStart.getTime() + (end - start))] : null;
    }

    function removeGhosts() {
        viewport.querySelectorAll('.calendar-ghost').forEach(node => node.remove());
        viewport.querySelectorAll('.calendar-month-target').forEach(node => node.classList.remove('calendar-month-target'));
    }

    function updateGhost(x, y) {
        removeGhosts();
        const target = hit(x, y, drag.kind === 'start' || drag.kind === 'end' ? Math.round : Math.floor);
        const dates = datesFor(target);
        if (!dates) return;
        if (mode === 'month') {
            viewport.querySelector('[data-calendar-date="' + localDate(target.day) + '"]')?.classList.add('calendar-month-target');
            return;
        }

        const [start, end] = dates;
        const ghostEntry = { startTime: start, endTime: end };
        for (const cell of viewport.querySelectorAll('.calendar-timed-day')) {
            const day = new Date(cell.dataset.calendarDate + 'T00:00:00');
            const segment = eventSegment(ghostEntry, day, shiftDay(day, 1));
            if (!segment) continue;
            const ghost = element('div', 'calendar-ghost', timeLabel.format(start) + '–' + timeLabel.format(end));
            ghost.style.top = segment.top / dayMinutes * 100 + '%';
            ghost.style.height = (segment.bottom - segment.top) / dayMinutes * 100 + '%';
            cell.append(ghost);
        }
    }

    function autoScroll() {
        if (!drag?.active) return;
        const rect = viewport.getBoundingClientRect();
        const { lastX: x, lastY: y } = drag;
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
            const dx = x > rect.right - 28 ? 10 : x < rect.left + 28 ? -10 : 0;
            const dy = y > rect.bottom - 34 ? 10 : y < rect.top + 68 ? -10 : 0;
            if (dx || dy) {
                viewport.scrollBy(dx, dy);
                updateGhost(x, y);
            }
        }
        scrollFrame = requestAnimationFrame(autoScroll);
    }

    function clearGesture() {
        if (!drag) return;
        clearTimeout(drag.timer);
        cancelAnimationFrame(scrollFrame);
        drag.wrapper?.classList.remove('calendar-source');
        viewport.classList.remove('calendar-dragging');
        drag = null;
        removeGhosts();
    }

    function moveGesture(x, y) {
        if (!drag) return;
        if (!drag.active && Math.hypot(x - drag.x, y - drag.y) >= 5) {
            if (drag.touch) clearGesture();
            else activate(x, y);
        }
        if (drag?.active) {
            drag.lastX = x;
            drag.lastY = y;
            updateGhost(x, y);
        }
    }

    function endGesture(x, y) {
        if (!drag?.active) {
            clearGesture();
            return;
        }
        const { item, origin, kind } = drag;
        const target = hit(x, y, kind === 'start' || kind === 'end' ? Math.round : Math.floor);
        const dates = datesFor(target);
        clearGesture();
        ignoreClickUntil = performance.now() + 400;
        if (!target) return;
        if (!dates) {
            onInvalid('Choose a valid time range. End must be after start.');
            return;
        }
        if (!item) onCreate(...dates);
        else if (target.day.getTime() !== origin.day.getTime() || target.minute !== origin.minute
            || kind === 'start' || kind === 'end') {
            if (dates[0].getTime() !== Date.parse(item.startTime) || dates[1].getTime() !== Date.parse(item.endTime)) {
                onMove(item, ...dates);
            }
        }
    }

    viewport.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return;
        startGesture(event.target, event.clientX, event.clientY, false);
    });
    window.addEventListener('pointermove', event => {
        if (drag && !drag.touch) moveGesture(event.clientX, event.clientY);
    });
    window.addEventListener('pointerup', event => {
        if (drag && !drag.touch) endGesture(event.clientX, event.clientY);
    });
    window.addEventListener('pointercancel', () => { if (!drag?.touch) clearGesture(); });
    window.addEventListener('blur', clearGesture);
    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !drag?.active) return;
        event.preventDefault();
        clearGesture();
        ignoreClickUntil = performance.now() + 400;
    });

    viewport.addEventListener('touchstart', event => {
        if (event.touches.length !== 1) {
            clearGesture();
            return;
        }
        const touch = event.touches[0];
        startGesture(event.target, touch.clientX, touch.clientY, true);
    }, { passive: true });
    viewport.addEventListener('touchmove', event => {
        if (!drag?.touch) return;
        const touch = event.touches[0];
        if (drag.active) event.preventDefault();
        if (touch) moveGesture(touch.clientX, touch.clientY);
    }, { passive: false });
    viewport.addEventListener('touchend', event => {
        if (!drag?.touch) return;
        if (drag.active) event.preventDefault();
        const touch = event.changedTouches[0];
        if (touch) endGesture(touch.clientX, touch.clientY);
    });
    viewport.addEventListener('touchcancel', clearGesture);
    viewport.addEventListener('contextmenu', event => { if (drag?.active) event.preventDefault(); });

    viewport.addEventListener('click', event => {
        if (busy || event.target.closest('a') || (event.detail > 0 && performance.now() < ignoreClickUntil)) return;
        const entry = event.target.closest(draftMode ? '[data-calendar-draft]' : '[data-calendar-entry]');
        if (entry) {
            const item = entriesById.get(entry.dataset.calendarEntry);
            if (!draftMode && item && !event.target.closest('[data-calendar-resize]')) onEdit(item);
        } else if (canCreate && !event.target.closest('button')) {
            const cell = hit(event.clientX, event.clientY);
            if (cell) createAt(cell.day, mode === 'month' ? 9 * 60 : cell.minute, mode === 'month' ? 60 : 30);
        }
    });

    return {
        render,
        reveal(position) {
            if (viewport.clientHeight) viewport.scrollTop = position ?? (viewport.scrollTop || 8 * hourHeight);
        },
        revealTime(date) {
            const column = viewport.querySelector('.calendar-timed-day');
            if (!column || !viewport.clientHeight) return;
            viewport.scrollTop = column.offsetHeight * wallMinute(date) / dayMinutes - viewport.clientHeight / 4;
        },
        clear() {
            clearGesture();
            viewport.replaceChildren();
            lastMode = null;
        },
        setBusy(value) {
            busy = value;
            viewport.setAttribute('aria-busy', String(value));
            if (busy) clearGesture();
        }
    };
}
