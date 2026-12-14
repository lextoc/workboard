const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { chromium, expect } = require('playwright/test');

const origin = process.env.WORKBOARD_TIMESHEETS_TEST_ORIGIN;
const date = '2026-09-15';

test('calendar selects, moves, resizes and reverts entries against Workboard', {
    skip: !origin && 'Set WORKBOARD_TIMESHEETS_TEST_ORIGIN to a disposable local instance.',
    timeout: 60000
}, async t => {
    const browser = await chromium.launch({
        headless: true,
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ timezoneId: 'Europe/Brussels', viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const headers = { Origin: origin, 'X-Workboard-Request': '1' };
    const credentials = { email: 'calendar-' + randomUUID() + '@example.com', password: 'local-preview-test-password' };
    assert.equal((await page.request.post(origin + '/api/auth/register', { headers, data: credentials })).status(), 201);
    assert.equal((await page.request.post(origin + '/api/auth/login', { headers, data: credentials })).status(), 200);
    const projectResponse = await page.request.post(origin + '/api/projects', { headers, data: { name: 'Calendar test' } });
    assert.equal(projectResponse.status(), 201);

    await page.goto(origin + '/#timesheets-calendar');
    const navigation = page.getByRole('navigation', { name: 'Workspace' });
    const calendarNav = navigation.getByRole('button', { name: 'Calendar', exact: true });
    const timesheetsNav = navigation.getByRole('button', { name: 'Timesheets', exact: true });
    const calendarToolbar = page.getByRole('group', { name: 'Calendar toolbar' });
    const calendarOptions = page.getByRole('button', { name: /^Calendar options/ });
    const calendarPanel = page.getByRole('group', { name: 'Calendar options', exact: true });
    const exportButton = calendarToolbar.getByRole('button', { name: 'Export', exact: true });
    const checkExportDates = async (start, end) => {
        await exportButton.click();
        const dialog = page.getByRole('dialog', { name: 'Export timesheets' });
        await expect(dialog.getByRole('textbox', { name: 'First date' })).toHaveValue(start);
        await expect(dialog.getByRole('textbox', { name: 'Last date' })).toHaveValue(end);
        await dialog.getByRole('button', { name: 'Close timesheet export' }).click();
        await expect(exportButton).toBeFocused();
    };
    const choosePeriod = async period => {
        await calendarOptions.click();
        await calendarPanel.getByRole('button', { name: period, exact: true }).click();
        await expect(calendarPanel).toBeHidden();
    };
    await expect(calendarNav).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();
    await timesheetsNav.click();
    await expect(page).toHaveURL(/#timesheets$/);
    await calendarNav.click();
    await expect(page).toHaveURL(/#calendar$/);
    await expect(calendarToolbar.getByRole('button', { name: 'New entry' })).toBeVisible();
    await expect(calendarPanel).toBeHidden();
    await calendarOptions.click();
    await expect(page.getByRole('button', { name: 'Refresh Calendar' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Go to date', exact: true }).fill(date);
    await page.getByRole('textbox', { name: 'Go to date', exact: true }).press('Tab');
    await calendarOptions.click();
    const weekday = date => page.locator('.calendar-timed-day[data-calendar-date="' + date + '"]');
    const event = () => page.getByRole('button', { name: /^Edit calendar entry: Calendar work/ });
    await expect(weekday(date)).toBeVisible();
    await checkExportDates('2026-09-14', '2026-09-20');
    const calendarRegion = page.getByRole('region', { name: 'Time entry calendar' });
    const checkCalendarEdges = async () => {
        await expect(page.locator('#timesheets-feedback')).toBeEmpty();
        const { width, height } = page.viewportSize();
        await expect.poll(async () => {
            const region = await calendarRegion.boundingBox();
            return Math.abs(region.y + region.height - height);
        }).toBeLessThanOrEqual(1);
        const [toolbar, region] = await Promise.all([calendarToolbar.boundingBox(), calendarRegion.boundingBox()]);
        assert.ok(Math.abs(region.x - toolbar.x) <= 1);
        assert.ok(Math.abs(region.y - toolbar.y - toolbar.height) <= 1);
        assert.ok(Math.abs(region.x + region.width - width) <= 1);
        assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height);
    };
    await checkCalendarEdges();

    async function slot(day, hour, minute = 0) {
        const rect = await weekday(day).boundingBox();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height * (hour * 60 + minute) / 1440 };
    }

    async function drag(from, to) {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 8 });
        await page.mouse.up();
    }

    await drag(await slot(date, 9, 5), await slot(date, 9, 49));
    await expect(page.getByRole('dialog', { name: 'New time entry' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue(date);
    await expect(page.getByLabel('Start time')).toHaveValue('09:00');
    await expect(page.getByRole('textbox', { name: 'End date', exact: true })).toHaveValue(date);
    await expect(page.getByLabel('End time')).toHaveValue('10:00');
    const dateTrigger = page.getByRole('button', { name: 'Open calendar for start date' });
    await dateTrigger.click();
    const picker = page.getByRole('dialog', { name: 'Start date calendar' });
    await expect(picker.locator('[data-date="' + date + '"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'New time entry' })).toBeVisible();
    await expect(dateTrigger).toBeFocused();
    await page.getByLabel('Activity title').fill('Calendar work');
    await page.getByRole('combobox', { name: /^Link to ticket:/ }).click();
    await page.getByRole('option', { name: 'Use ticket number' }).click();
    await page.getByLabel('Ticket number', { exact: true }).fill('CAL-123');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(event()).toBeVisible();

    const next = '2026-09-16';
    const moving = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/api/time-entries/'));
    await drag(await slot(date, 9, 20), await slot(next, 10, 20));
    const movedResponse = await moving;
    assert.equal(movedResponse.status(), 200);
    const moved = await movedResponse.json();
    assert.equal(moved.startTime, next + 'T08:00:00Z');
    assert.equal(moved.endTime, next + 'T09:00:00Z');
    await expect(weekday(next).getByRole('button', { name: /^Edit calendar entry: Calendar work/ })).toBeVisible();

    const wrapper = page.locator('[data-calendar-entry="' + moved.id + '"]');
    const endHandle = await wrapper.locator('[data-calendar-resize="end"]').boundingBox();
    const stretching = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/api/time-entries/'));
    await drag({ x: endHandle.x + endHandle.width / 2, y: endHandle.y + endHandle.height / 2 }, await slot(next, 11, 30));
    const stretchedResponse = await stretching;
    assert.equal(stretchedResponse.status(), 200);
    const stretched = await stretchedResponse.json();
    assert.equal(stretched.endTime, next + 'T09:30:00Z');
    await expect(page.locator('#save-snackbar:popover-open')).toHaveText('Time updated.');

    const startHandle = await wrapper.locator('[data-calendar-resize="start"]').boundingBox();
    const extending = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/api/time-entries/'));
    await drag({ x: startHandle.x + startHandle.width / 2, y: startHandle.y + startHandle.height / 2 }, await slot(next, 9, 45));
    const extendedResponse = await extending;
    assert.equal(extendedResponse.status(), 200);
    assert.equal((await extendedResponse.json()).startTime, next + 'T07:45:00Z');
    await expect(page.locator('#save-snackbar:popover-open')).toHaveText('Time updated.');

    const pattern = '**/api/time-entries/' + moved.id;
    await page.route(pattern, route => route.fulfill({ status: 409, json: { message: 'Entry changed in another tab.' } }));
    await drag(await slot(next, 10, 20), await slot(date, 11, 20));
    await expect(page.locator('#timesheets-feedback')).toContainText('HTTP 409');
    await expect(weekday(next).getByRole('button', { name: /^Edit calendar entry: Calendar work/ })).toBeVisible();
    await expect(weekday(date).getByRole('button', { name: /^Edit calendar entry: Calendar work/ })).toHaveCount(0);
    await page.unroute(pattern);

    await calendarOptions.click();
    await page.getByLabel('Search entries').fill('CAL-123');
    await expect(event()).toBeVisible();
    await page.getByLabel('Search entries').fill('does not match');
    await expect(event()).toHaveCount(0);
    await page.getByLabel('Search entries').clear();
    await expect(event()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(calendarPanel).toBeHidden();
    await expect(calendarOptions).toBeFocused();
    await calendarOptions.click();
    await calendarPanel.getByRole('button', { name: 'Refresh Calendar' }).click();
    await expect(calendarPanel).toBeHidden();
    await expect(page.locator('#timesheets-feedback')).toBeEmpty();
    const screenshots = process.env.WORKBOARD_SCREENSHOT_DIR;
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'calendar-week.png') });

    await choosePeriod('Month');
    await checkExportDates('2026-08-31', '2026-10-11');
    const monthDay = date => page.locator('.calendar-month-day[data-calendar-date="' + date + '"]');
    await expect(monthDay(next).getByRole('button', { name: /^Edit calendar entry: Calendar work/ })).toBeVisible();
    const eventBox = await event().boundingBox();
    const target = await monthDay(date).boundingBox();
    const movingInMonth = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/api/time-entries/'));
    await drag({ x: eventBox.x + eventBox.width / 2, y: eventBox.y + eventBox.height / 2 },
        { x: target.x + target.width / 2, y: target.y + target.height / 2 });
    const movedInMonth = await movingInMonth;
    assert.equal(movedInMonth.status(), 200);
    assert.equal((await movedInMonth.json()).startTime, date + 'T07:45:00Z');
    await expect(monthDay(date).getByRole('button', { name: /^Edit calendar entry: Calendar work/ })).toBeVisible();
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'calendar-month.png') });

    await monthDay(date).locator('.calendar-month-date').click();
    await expect(calendarOptions).toHaveText('Day');
    await expect(page.locator('.calendar-timed-day')).toHaveCount(1);
    await expect(event()).toBeVisible();
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(calendarToolbar).toBeVisible();
    const narrowToolbar = await calendarToolbar.boundingBox();
    assert.ok(narrowToolbar.height < 108);
    await expect(calendarToolbar.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();
    await checkCalendarEdges();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.setViewportSize({ width: 390, height: 850 });
    if (screenshots) {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.screenshot({ path: path.join(screenshots, 'calendar-mobile.png') });
    }
    await choosePeriod('Month');
    await expect(monthDay(date).getByRole('button', { name: /Open .*1 entry/ })).toBeVisible();
    await checkCalendarEdges();
    const monthFillsViewport = await page.locator('#time-calendar-viewport').evaluate(node =>
        node.scrollWidth <= node.clientWidth && node.firstElementChild.offsetHeight >= node.clientHeight);
    assert.equal(monthFillsViewport, true);
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'calendar-mobile-month.png') });
    await monthDay(date).getByRole('button', { name: /Open .*1 entry/ }).click();
    const phoneWeek = page.getByRole('group', { name: 'Days of the week' });
    await expect(phoneWeek.getByRole('button')).toHaveCount(7);
    await expect(phoneWeek.locator('[data-date="' + date + '"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#time-calendar-viewport')).toBeHidden();
    await event().click();
    const editor = page.getByRole('dialog', { name: 'Edit time entry' });
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('heading', { name: 'Edit time entry' })).toBeFocused();
    await expect(page.getByLabel('Activity title')).toHaveValue('Calendar work');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(event()).toBeFocused();

    await phoneWeek.locator('[data-date="' + next + '"]').click();
    await expect(page.getByText('No entries for this day.')).toBeVisible();
    await checkExportDates(next, next);
    await calendarToolbar.getByRole('button', { name: 'New entry' }).click();
    await expect(page.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue(next);
    await expect(page.getByLabel('Activity title')).toBeFocused();
    assert.ok(await page.getByLabel('Activity title').evaluate(input => parseFloat(getComputedStyle(input).fontSize) >= 16));
    await page.getByLabel('Activity title').fill('Late mobile entry');
    await page.getByLabel('Start time').fill('23:45');
    await page.getByRole('button', { name: '30m', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'End date', exact: true })).toHaveValue('2026-09-17');
    await expect(page.getByLabel('End time')).toHaveValue('00:15');
    await expect(page.getByRole('button', { name: '30m', exact: true })).toHaveAttribute('aria-pressed', 'true');
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'calendar-mobile-editor.png') });
    await page.setViewportSize({ width: 320, height: 480 });
    const save = page.getByRole('button', { name: 'Save entry' });
    await expect(save).toBeInViewport();
    await save.click();
    await expect(page.getByRole('button', { name: /^Edit calendar entry: Late mobile entry/ })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 850 });
    await phoneWeek.locator('[data-date="' + date + '"]').click();
    await expect(event()).toBeVisible();

    await expect(page.getByLabel('Search entries')).toBeHidden();
    await calendarOptions.click();
    await expect(page.getByLabel('Search entries')).toBeVisible();
    await calendarPanel.getByRole('button', { name: 'Timeline', exact: true }).click();
    await expect(calendarPanel).toBeHidden();
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'calendar-mobile-timeline.png') });
    await page.locator('#time-calendar-viewport').scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    const touchStart = await slot(date, 8, 35);
    const touchEnd = await slot(date, 9, 5);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchStart] });
    await new Promise(resolve => setTimeout(resolve, 400));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touchEnd] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByRole('dialog', { name: 'New time entry' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue(date);
    await expect(page.getByLabel('Start time')).toHaveValue('08:30');
    await expect(page.getByRole('textbox', { name: 'End date', exact: true })).toHaveValue(date);
    await expect(page.getByLabel('End time')).toHaveValue('09:15');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    const anotherProject = await page.request.post(origin + '/api/projects', { headers, data: { name: 'Another project' } });
    assert.equal(anotherProject.status(), 201);
    await page.reload();
    await expect(page.locator('#show-calendar')).toHaveAttribute('aria-pressed', 'true');
    await expect(calendarOptions).toHaveText('Day');
    await expect(event()).toBeVisible();
    await calendarOptions.click();
    await expect(page.getByRole('textbox', { name: 'Go to date', exact: true })).toHaveValue(date);
    await page.getByRole('combobox', { name: 'Project: All projects' }).click();
    await page.getByRole('option', { name: 'Calendar test', exact: true }).click();
    await page.getByLabel('Search entries').fill('does not match');
    await expect(event()).toBeHidden();
    await expect(calendarOptions).toHaveAccessibleName('Calendar options, filters active');
    await calendarOptions.click();
    await expect(calendarPanel).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await timesheetsNav.click();
    await expect(page.getByRole('heading', { name: 'Timesheets', exact: true })).toBeFocused();
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await expect(page.getByRole('combobox', { name: 'Project: Calendar test' })).toBeVisible();
    await expect(page.getByLabel('Search entries')).toHaveValue('does not match');
    await expect(page.getByRole('button', { name: 'Edit time entry: Calendar work' })).toBeHidden();
    await page.getByRole('button', { name: 'Clear entry search' }).click();
    await expect(page.getByRole('button', { name: 'Edit time entry: Calendar work' })).toBeVisible();
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await expect(page.getByLabel('From', { exact: true })).toHaveValue(date);
    await expect(page.getByLabel('Through', { exact: true })).toHaveValue(date);
    await page.goBack();
    await expect(page).toHaveURL(/#calendar$/);
    await calendarOptions.click();
    await expect(page.getByRole('textbox', { name: 'Go to date', exact: true })).toHaveValue(date);
    await page.goForward();
    await expect(page).toHaveURL(/#timesheets$/);
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await page.getByRole('combobox', { name: 'Project: Calendar test', exact: true }).click();
    await page.getByRole('option', { name: 'All projects', exact: true }).click();
    await page.getByRole('button', { name: /^Timesheets options/ }).click();
    await page.getByRole('button', { name: 'New entry', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'New time entry' })
        .getByRole('combobox', { name: 'Project: Calendar test', exact: true })).toBeVisible();
    await page.getByLabel('Activity title').fill('Clock change check');
    await page.getByRole('textbox', { name: 'Start date', exact: true }).fill('2026-10-25');
    await page.getByLabel('Start time').fill('02:45');
    await page.getByRole('button', { name: '30m', exact: true }).click();
    await expect(page.getByLabel('End time')).toHaveValue('02:15');
    const clockSave = page.waitForResponse(response => response.request().method() === 'POST'
        && response.url() === origin + '/api/time-entries');
    await page.getByRole('button', { name: 'Save entry' }).click();
    const savedClockEntry = await clockSave;
    assert.equal(savedClockEntry.status(), 201);
    const clockEntry = await savedClockEntry.json();
    assert.equal(Date.parse(clockEntry.endTime) - Date.parse(clockEntry.startTime), 30 * 60000);
    assert.deepEqual(errors, []);
});
