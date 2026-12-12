function createStatistics({ api, getProjects, getBoardTickets, duration }) {
    const view = document.querySelector('#statistics-view');
    const period = document.querySelector('#statistics-period');
    const project = document.querySelector('#statistics-project');
    const feedback = document.querySelector('#statistics-status');
    const report = document.querySelector('#statistics-report');
    const dates = document.querySelector('#statistics-dates');
    const metrics = document.querySelector('#statistics-metrics');
    const trend = document.querySelector('#statistics-trend');
    const pointDetail = document.querySelector('#statistics-point-detail');
    const projectsChart = document.querySelector('#statistics-projects');
    const weekdaysChart = document.querySelector('#statistics-weekdays');
    const coverageChart = document.querySelector('#statistics-coverage');
    const boardChart = document.querySelector('#statistics-board');
    const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
    const fullDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
    const signedPercent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
    const hour = 3600000;
    let request;

    period.setOptions([7, 30, 90].map(days => ({ value: days, textContent: 'Last ' + days + ' days' })));
    period.value = '30';
    project.setOptions([{ value: '', textContent: 'All projects' }]);

    function node(tag, className = '', text) {
        const element = document.createElement(tag);
        element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function rangeFor(days) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const end = movePickerDay(today, 1);
        const start = movePickerDay(end, -days);
        const priorStart = movePickerDay(start, -days);
        const daysInRange = Array.from({ length: days }, (_, index) => {
            const date = movePickerDay(start, index);
            return { date, start: date.getTime(), end: movePickerDay(date, 1).getTime(), total: 0 };
        });
        return { start, end, priorStart, daysInRange };
    }

    function overlap(start, end, from, until) {
        return Math.max(0, Math.min(end, until) - Math.max(start, from));
    }

    function summarize(entries, range, projectId) {
        const from = range.start.getTime();
        const until = range.end.getTime();
        const prior = range.priorStart.getTime();
        let total = 0;
        let priorTotal = 0;
        let linked = 0;
        let count = 0;
        const byProject = new Map();

        for (const entry of entries) {
            if (projectId && entry.projectId !== projectId) continue;
            const start = Date.parse(entry.startTime);
            const end = Date.parse(entry.endTime);
            if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

            priorTotal += overlap(start, end, prior, from);
            const elapsed = overlap(start, end, from, until);
            if (!elapsed) continue;
            total += elapsed;
            count++;
            if (entry.ticketId) linked += elapsed;
            byProject.set(entry.projectId, (byProject.get(entry.projectId) ?? 0) + elapsed);
            for (const day of range.daysInRange) {
                if (day.start >= end) break;
                day.total += overlap(start, end, day.start, day.end);
            }
        }

        return { total, priorTotal, linked, count, byProject, activeDays: range.daysInRange.filter(day => day.total > 0).length };
    }

    function renderSummary(range, summary) {
        const { total, priorTotal, count, activeDays } = summary;
        const comparison = priorTotal ? signedPercent.format((total - priorTotal) / priorTotal) + ' vs prior period'
            : total ? 'No time in the prior period' : '';
        dates.textContent = fullDate.formatRange(range.start, movePickerDay(range.end, -1));
        const values = [
            ['Logged time', duration(total), comparison],
            ['Entries', String(count)],
            ['Active days', String(activeDays), 'of ' + range.daysInRange.length + ' days'],
            ['Average per active day', duration(activeDays ? total / activeDays : 0)]
        ];
        metrics.replaceChildren(...values.map(([label, value, note]) => {
            const item = node('div', 'statistics-metric');
            const detail = node('dd', '', value);
            if (note) detail.append(node('small', '', note));
            item.append(node('dt', '', label), detail);
            return item;
        }));
    }

    function renderTrend(days) {
        const size = days.length > 31 ? 7 : 1;
        const points = [];
        for (let index = 0; index < days.length; index += size) {
            const group = days.slice(index, index + size);
            points.push({
                first: group[0].date, last: group.at(-1).date,
                total: group.reduce((sum, day) => sum + day.total, 0)
            });
        }

        const peak = Math.max(...points.map(point => point.total));
        const unit = peak > 4 * hour ? hour : hour / 4;
        const axisMax = Math.max(1, Math.ceil(peak / (4 * unit))) * 4 * unit;
        const axis = node('div', 'statistics-axis');
        axis.setAttribute('aria-hidden', 'true');
        for (let tick = 4; tick >= 0; tick--) {
            axis.append(node('span', '', duration(axisMax * tick / 4)));
        }
        const plot = node('div', 'statistics-plot');
        plot.style.setProperty('--points', points.length);
        const chart = node('div', 'statistics-trend');
        const labels = node('div', 'statistics-x-labels');
        labels.setAttribute('aria-hidden', 'true');

        let active = peak ? points.findIndex(point => point.total === peak) : points.length - 1;
        const columns = points.map((point, index) => {
            const label = fullDate.formatRange(point.first, point.last);
            const description = label + ' · ' + duration(point.total);
            const column = node('button', 'statistics-column');
            column.type = 'button';
            column.title = description;
            column.setAttribute('aria-label', description);
            const bar = node('span', 'statistics-column-fill');
            bar.style.setProperty('--height', point.total / axisMax * 100 + '%');
            bar.setAttribute('aria-hidden', 'true');
            column.append(bar);

            const labelStep = Math.ceil(points.length / 6);
            const showLabel = index === 0 || index === points.length - 1
                || (index % labelStep === 0 && index < points.length - labelStep);
            const tick = node('span', '', showLabel ? dayFormat.format(point.first) : '');
            labels.append(tick);
            column.addEventListener('pointerenter', () => { pointDetail.textContent = description; });
            column.addEventListener('focus', () => select(index));
            column.addEventListener('click', () => select(index));
            column.addEventListener('keydown', event => {
                const offsets = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length };
                if (!Object.hasOwn(offsets, event.key)) return;
                event.preventDefault();
                columns[Math.max(0, Math.min(points.length - 1, index + offsets[event.key]))].focus();
            });
            return column;
        });

        function select(index) {
            active = index;
            columns.forEach((column, i) => {
                column.tabIndex = i === active ? 0 : -1;
                column.setAttribute('aria-pressed', String(i === active));
            });
            pointDetail.textContent = columns[active].title;
        }

        chart.addEventListener('pointerleave', () => { pointDetail.textContent = columns[active].title; });
        chart.append(...columns);
        plot.append(chart, labels);
        trend.replaceChildren(axis, plot);
        select(active);
    }

    function bars(target, values, format, max = Math.max(...values.map(item => item.value), 0)) {
        const list = node('ul', 'statistics-bars');
        values.forEach(item => {
            const row = node('li');
            const label = node('span', 'statistics-bar-label', item.label);
            const value = node('strong', 'statistics-bar-value', format(item.value));
            const track = node('div', 'statistics-bar-track');
            track.setAttribute('aria-hidden', 'true');
            const fill = node('span');
            fill.style.setProperty('--width', (max ? item.value / max : 0) * 100 + '%');
            if (item.tone) fill.dataset.tone = item.tone;
            track.append(fill);
            row.append(label, value, track);
            list.append(row);
        });
        target.replaceChildren(list);
    }

    function renderProjects(byProject, projects) {
        if (!byProject.size) {
            projectsChart.replaceChildren(node('p', 'statistics-empty', 'No project time in this period.'));
            return;
        }
        const names = new Map(projects.map(item => [item.id, item.name]));
        const sorted = [...byProject].sort((a, b) => b[1] - a[1]);
        const values = sorted.slice(0, 6).map(([id, value]) => ({ label: names.get(id) ?? 'Project unavailable', value }));
        if (sorted.length > values.length) values.push({
            label: 'Other projects (' + (sorted.length - values.length) + ')',
            value: sorted.slice(values.length).reduce((sum, item) => sum + item[1], 0),
            tone: 'other'
        });
        bars(projectsChart, values, duration);
    }

    function renderWeekdays(days) {
        const weekdays = Array.from({ length: 7 }, (_, index) => ({
            label: weekdayFormat.format(new Date(2026, 0, 5 + index)), total: 0, count: 0
        }));
        days.forEach(day => {
            const weekday = weekdays[(day.date.getDay() + 6) % 7];
            weekday.total += day.total;
            weekday.count++;
        });
        bars(weekdaysChart, weekdays.map(({ label, total, count }) => ({ label, value: count ? total / count : 0 })), duration);
    }

    function renderCoverage(linked, total) {
        const share = total ? linked / total : 0;
        const meter = node('div', 'statistics-donut');
        meter.style.setProperty('--linked', share * 100 + '%');
        meter.setAttribute('aria-hidden', 'true');
        meter.append(node('strong', '', total ? percent.format(share) : '—'));
        const legend = node('dl', 'statistics-coverage-legend');
        for (const [label, value, tone] of [['Linked to tickets', linked, 'linked'], ['Without a ticket', total - linked, 'unlinked']]) {
            const item = node('div');
            const name = node('dt', '', label);
            name.dataset.tone = tone;
            item.append(name, node('dd', '', duration(value)));
            legend.append(item);
        }
        const details = node('div', 'statistics-coverage-details');
        details.append(node('p', 'statistics-note', total ? percent.format(share) + ' of logged time linked' : 'No time logged in this period.'), legend);
        coverageChart.replaceChildren(meter, details);
    }

    function renderBoard(projectId) {
        const tickets = getBoardTickets();
        if (!tickets) {
            boardChart.replaceChildren(node('p', 'statistics-empty', 'Board data is unavailable. Try refreshing.'));
            return;
        }
        const visible = tickets.filter(ticket => !projectId || ticket.projectId === projectId);
        const values = [['TODO', 'To do', 'todo'], ['DOING', 'In progress', 'doing'], ['DONE', 'Done', 'done']]
            .map(([status, label, tone]) => ({ label, tone, value: visible.filter(ticket => ticket.status === status).length }));
        bars(boardChart, values, String);
        const blocked = visible.filter(ticket => ticket.blocked).length;
        boardChart.append(node('p', 'statistics-blocked', blocked + (blocked === 1 ? ' blocked ticket' : ' blocked tickets')));
    }

    async function reload() {
        request?.abort();
        const load = new AbortController();
        request = load;
        const projects = getProjects().sort((first, second) => first.name.localeCompare(second.name));
        project.setOptions([{ value: '', textContent: 'All projects' },
            ...projects.map(item => ({ value: item.id, textContent: item.name }))]);
        const range = rangeFor(Number(period.value));
        const projectId = project.value;
        const query = new URLSearchParams({ start: range.priorStart.toISOString(), end: range.end.toISOString() });
        report.hidden = true;
        feedback.classList.remove('error');
        feedback.textContent = 'Loading statistics…';
        view.setAttribute('aria-busy', 'true');
        try {
            const entries = await api('?' + query, { signal: load.signal }, 'time-entries');
            if (request !== load) return;
            if (!Array.isArray(entries)) throw new Error('Expected a list of time entries.');
            const summary = summarize(entries, range, projectId);
            renderSummary(range, summary);
            renderTrend(range.daysInRange);
            renderProjects(summary.byProject, projects);
            renderWeekdays(range.daysInRange);
            renderCoverage(summary.linked, summary.total);
            renderBoard(projectId);
            feedback.textContent = summary.count ? '' : 'No time entries in this period.';
            report.hidden = false;
        } catch (error) {
            if (request !== load) return;
            feedback.textContent = error.message;
            feedback.classList.add('error');
        } finally {
            if (request === load) view.removeAttribute('aria-busy');
        }
    }

    period.addEventListener('change', reload);
    project.addEventListener('change', reload);

    return {
        reload,
        reset() {
            request?.abort();
            request = null;
            period.value = '30';
            project.setOptions([{ value: '', textContent: 'All projects' }]);
            view.removeAttribute('aria-busy');
            report.hidden = true;
            feedback.textContent = '';
            for (const target of [metrics, trend, projectsChart, weekdaysChart, coverageChart, boardChart]) target.replaceChildren();
        }
    };
}
