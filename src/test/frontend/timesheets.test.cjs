const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { chromium, expect } = require('playwright/test');

const origin = process.env.WORKBOARD_TIMESHEETS_TEST_ORIGIN;
const date = '2026-09-15';

test('Timesheets entry lifecycle and board history against Workboard', {
    skip: !origin && 'Set WORKBOARD_TIMESHEETS_TEST_ORIGIN to a disposable local instance.',
    timeout: 60000
}, async t => {
    const browser = await chromium.launch({
        headless: true,
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ timezoneId: 'Europe/Brussels' });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(origin);
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.getByLabel('Email', { exact: true }).fill('timesheets-' + randomUUID() + '@example.com');
    await page.getByLabel('Password', { exact: true }).fill('local-preview-test-password');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await page.getByRole('button', { name: 'New project', exact: true }).click();
    await page.getByLabel('Project name', { exact: true }).fill('Timesheets test');
    await page.getByRole('button', { name: 'Create project', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Project created.' })).toBeVisible();
    await page.getByRole('button', { name: 'Timesheets', exact: true }).click();
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByLabel('From', { exact: true }).fill(date);
    await page.getByLabel('Through', { exact: true }).fill(date);
    await page.getByRole('button', { name: 'Apply dates' }).click();
    await expect(page.getByText('No time entries in this date range.')).toBeVisible();

    async function newEntry(title, start, end) {
        await page.getByRole('button', { name: 'New entry', exact: true }).click();
        await page.getByLabel('Activity title').fill(title);
        await page.getByRole('textbox', { name: 'Start date', exact: true }).fill(date);
        await page.getByLabel('Start time').fill(start);
        await page.getByRole('textbox', { name: 'End date', exact: true }).fill(date);
        await page.getByLabel('End time').fill(end);
    }

    await newEntry('Investigated validation', '09:00', '10:30');
    await page.getByLabel('End time').fill('25:00');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.locator('#entry-feedback')).toHaveText('Enter a valid local end time (24-hour HH:MM).');
    await expect(page.getByLabel('End time')).toBeFocused();
    await page.getByLabel('End time').fill('10:30');
    await page.getByRole('combobox', { name: /^Link to ticket:/ }).click();
    await page.getByRole('option', { name: 'Use ticket number' }).click();
    await page.getByLabel('Ticket number', { exact: true }).fill('abc-123');
    await page.getByLabel('New ticket title').fill('Fix validation');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.getByText('Investigated validation', { exact: true })).toBeVisible();

    await newEntry('Verified the fix', '11:00', '11:30');
    await page.getByRole('combobox', { name: /^Link to ticket:/ }).click();
    await page.getByRole('option', { name: 'Choose existing' }).click();
    const ticketSearch = page.getByLabel('Find a ticket');
    await ticketSearch.fill('ABC-123');
    const ticketResult = page.getByRole('button', { name: 'ABC-123 · Fix validation · To do' });
    await expect(ticketResult).toBeVisible();
    await ticketSearch.press('ArrowDown');
    await expect(ticketResult).toBeFocused();
    await ticketResult.press('Enter');
    await expect(page.locator('#entry-selected-ticket-title')).toHaveText('ABC-123 · Fix validation · To do');
    await page.getByRole('button', { name: 'Change', exact: true }).click();
    await expect(ticketSearch).toBeFocused();
    await page.getByRole('button', { name: 'Cancel change', exact: true }).click();
    await expect(ticketSearch).toBeHidden();
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.locator('#time-range-summary')).toHaveText('2 entries · 2h in range');

    await newEntry('Weekly administration', '12:00', '12:30');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.locator('#time-range-summary')).toHaveText('3 entries · 2h 30m in range');

    const options = page.getByRole('button', { name: /^Timesheets options/ });
    await options.click();
    const entrySearch = page.getByLabel('Search entries');
    await entrySearch.fill('ABC-123');
    await expect(page.locator('#time-range-summary')).toHaveText('2 entries · 2h in range');
    await expect(page.getByText('Weekly administration', { exact: true })).toBeHidden();
    await entrySearch.fill('no matching activity');
    await expect(page.getByRole('button', { name: 'Clear filters', exact: true })).toBeVisible();
    await options.click();
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(entrySearch).toHaveValue('');
    await expect(page.locator('#time-range-summary')).toHaveText('3 entries · 2h 30m in range');

    await page.getByRole('button', { name: 'Board', exact: true }).click();
    const card = page.locator('.ticket').filter({ hasText: 'Fix validation' });
    await expect(card).toHaveCount(1);
    await card.getByRole('button', { name: 'Time history for Fix validation: 2h logged' }).click();
    const history = page.getByRole('dialog', { name: 'Time history' });
    await expect(history.getByText('2h logged across 2 entries')).toBeVisible();
    await expect(history.getByText('Weekly administration')).toHaveCount(0);
    await history.getByRole('button', { name: 'Edit time entry: Verified the fix' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit time entry' })).toBeVisible();
    await expect(page.getByLabel('Activity title')).toHaveValue('Verified the fix');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(history.getByRole('button', { name: 'Edit time entry: Verified the fix' })).toBeFocused();
    await history.getByRole('button', { name: 'Edit time entry: Verified the fix' }).click();
    await page.locator('#entry-description-details summary').click();
    await page.getByLabel('Entry description').fill('Edited from ticket history');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(history.getByText('Edited from ticket history')).toBeVisible();
    await history.getByRole('button', { name: 'Close time history' }).click();
    await card.locator('.ticket-menu-trigger').click();
    await card.getByRole('button', { name: 'Log time', exact: true }).click();
    await expect(page.locator('#entry-selected-ticket-title')).toHaveText('ABC-123 · Fix validation · To do');
    await page.getByRole('button', { name: 'Close time entry editor' }).click();

    await page.getByRole('button', { name: 'Timesheets', exact: true }).click();
    await page.getByRole('button', { name: 'Edit time entry: Verified the fix' }).click();
    const range = new URLSearchParams({ start: date + 'T00:00:00Z', end: date + 'T23:59:59Z' });
    const { items: data } = await (await page.request.post(origin + '/api/time-entries/search', { headers: { Origin: origin, 'X-Workboard-Request': '1' }, data: Object.fromEntries(range) })).json();
    const saved = data.find(item => item.activityTitle === 'Verified the fix');
    const remote = await page.request.put(origin + '/api/time-entries/' + saved.id, {
        headers: { Origin: origin, 'X-Workboard-Request': '1' },
        data: { ...saved, activityTitle: 'Verified in another tab' }
    });
    assert.equal(remote.status(), 200);
    await page.getByLabel('Activity title').fill('My stale draft');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.locator('#entry-feedback')).toContainText('HTTP 409');
    await expect(page.getByLabel('Activity title')).toHaveValue('My stale draft');
    await page.getByRole('button', { name: 'Reload saved entry' }).click();
    await expect(page.getByLabel('Activity title')).toHaveValue('Verified in another tab');
    await page.getByLabel('End time').fill('1200');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.locator('#time-range-summary')).toHaveText('3 entries · 3h in range');

    await page.getByRole('button', { name: 'Edit time entry: Investigated validation' }).click();
    await page.getByRole('button', { name: 'Delete entry', exact: true }).click();
    await page.getByRole('dialog', { name: 'Delete time entry?' })
        .getByRole('button', { name: 'Delete time entry', exact: true }).click();
    await expect(page.locator('#time-range-summary')).toHaveText('2 entries · 1h 30m in range');
    await expect(page.getByRole('button', { name: 'Edit time entry: Investigated validation' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Board', exact: true }).click();
    await expect(card.getByRole('button', { name: 'Time history for Fix validation: 1h logged' })).toBeVisible();

    await page.getByRole('button', { name: 'Timesheets', exact: true }).click();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Timesheets', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByLabel('From', { exact: true }).fill(date);
    await page.getByLabel('Through', { exact: true }).fill(date);
    await page.getByRole('button', { name: 'Apply dates' }).click();
    await expect(page.getByRole('button', { name: 'Edit time entry: Verified in another tab' })).toBeVisible();
    await options.click();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const exportDialog = page.getByRole('dialog', { name: 'Export timesheets' });
    await expect(exportDialog.getByRole('status')).toContainText('2 entries · 90 minutes');
    await expect(exportDialog.getByRole('cell', { name: 'ABC-123', exact: true })).toBeVisible();
    await exportDialog.getByText('Show CSV text', { exact: true }).click();
    await expect(exportDialog.getByRole('textbox', { name: 'Export text' })).toHaveValue(
        /15\/09\/2026,11:00,12:00,60,Timesheets test,ABC-123,Verified in another tab/
    );
    await exportDialog.getByRole('button', { name: 'Close timesheet export' }).click();
    const screenshots = process.env.WORKBOARD_SCREENSHOT_DIR;
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'timesheets-desktop.png') });
    await page.getByRole('button', { name: 'Choose date range' }).click();
    await page.getByLabel('From', { exact: true }).fill('2026-09-14');
    await page.getByLabel('Through', { exact: true }).fill('2026-09-20');
    await page.getByRole('button', { name: 'Apply dates' }).click();
    const rangeButton = page.getByRole('button', { name: 'Choose date range' });
    await rangeButton.click();
    const overview = page.getByRole('group', { name: 'Logged time by day' });
    await expect(overview.getByRole('button')).toHaveCount(7);
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'timesheets-week.png') });
    await overview.getByRole('button', { name: /view .*15.*1h 30m logged/i }).click();
    await expect(page.getByLabel('From', { exact: true })).toHaveValue(date);
    await expect(page.getByLabel('Through', { exact: true })).toHaveValue(date);
    const back = page.getByRole('button', { name: /^Back to / });
    await expect(rangeButton).toBeFocused();
    await rangeButton.click();
    await expect(back).toBeVisible();
    await back.click();
    await expect(page.getByLabel('From', { exact: true })).toHaveValue('2026-09-14');
    await expect(page.getByLabel('Through', { exact: true })).toHaveValue('2026-09-20');
    const overviewDay = overview.getByRole('button', { name: /view .*15.*1h 30m logged/i });
    await expect(overviewDay).toBeFocused();
    await overviewDay.click();
    await expect(page.locator('.time-day-heading')).toHaveCount(0);
    await page.getByRole('button', { name: 'New entry', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue(date);
    await expect(page.getByRole('textbox', { name: 'Start time', exact: true })).toHaveValue('09:00');
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'timesheets-editor.png') });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'timesheets-mobile.png') });

    await page.getByRole('button', { name: 'Edit time entry: Verified in another tab' }).click();
    const title = page.getByRole('textbox', { name: 'Activity title' });
    await title.fill('Draft to keep');
    await page.keyboard.press('Escape');
    const discard = page.getByRole('dialog', { name: 'Discard unsaved changes?' });
    await expect(discard.getByRole('button', { name: 'Keep editing' })).toBeFocused();
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(title).toHaveValue('Draft to keep');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await discard.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page.getByRole('button', { name: 'Edit time entry: Verified in another tab' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit time entry: Verified in another tab' }).click();
    await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
    const duplicate = page.getByRole('dialog', { name: 'Duplicate time entry' });
    await expect(duplicate.getByRole('textbox', { name: 'Entry description' })).toHaveValue('Edited from ticket history');
    await expect(duplicate.locator('#entry-selected-ticket-title')).toContainText('ABC-123');
    await expect(duplicate.getByRole('button', { name: 'Delete entry', exact: true })).toBeHidden();
    const today = await page.evaluate(() => {
        const now = new Date();
        return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(number => String(number).padStart(2, '0')).join('-');
    });
    await duplicate.getByRole('button', { name: 'Move copy to today' }).click();
    await expect(duplicate.getByRole('textbox', { name: 'Start date', exact: true })).toHaveValue(today);
    await expect(duplicate.getByRole('textbox', { name: 'Start time', exact: true })).toHaveValue('11:00');
    await expect(duplicate.getByRole('textbox', { name: 'End time', exact: true })).toHaveValue('12:00');
    await title.fill('Follow-up copy');
    const savingCopy = page.waitForResponse(response => response.request().method() === 'POST'
        && response.url() === origin + '/api/time-entries');
    if (screenshots) await page.screenshot({ path: path.join(screenshots, 'timesheets-copy-mobile.png') });
    await duplicate.getByRole('button', { name: 'Save entry' }).click();
    const savedCopy = await savingCopy;
    assert.equal(savedCopy.status(), 201);
    const copy = await savedCopy.json();
    assert.equal(copy.ticketId, saved.ticketId);
    assert.notEqual(copy.id, saved.id);
    assert.equal(copy.description, 'Edited from ticket history');
    const { items: original } = await (await page.request.post(origin + '/api/time-entries/search', { headers: { Origin: origin, 'X-Workboard-Request': '1' }, data: Object.fromEntries(range) })).json();
    assert.equal(original.find(item => item.id === saved.id).activityTitle, 'Verified in another tab');
    await page.getByRole('banner').getByRole('button', { name: 'Search Workboard' }).click();
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await palette.getByLabel('Search Workboard').fill('Verified in another tab');
    await expect(palette.getByRole('button', { name: /Verified in another tab/ })).toBeVisible();
    await palette.getByLabel('Search Workboard').fill('Statistics');
    await palette.getByRole('button', { name: 'Statistics', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Statistics', exact: true })).toBeVisible();
    await expect(page.locator('#statistics-projects')).toContainText('Timesheets test');
    await expect(page.locator('#statistics-board')).toContainText('To do');
    await page.getByRole('banner').getByRole('button', { name: 'Search Workboard' }).click();
    await palette.getByLabel('Search Workboard').fill('Export');
    await palette.getByRole('button', { name: 'Export', exact: true }).click();
    const exportPage = page.getByRole('region', { name: 'Export timesheets', exact: true });
    await expect(exportPage.getByRole('cell', { name: 'Follow-up copy', exact: true })).toBeVisible();
    await expect(exportPage.getByRole('button', { name: 'Download CSV' })).toBeEnabled();
    assert.deepEqual(errors, []);
});
