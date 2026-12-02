const { test, expect } = require('@playwright/test');

async function enter(page, name) {
    await page.getByLabel('Display name').fill(name);
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
}

test('leaving a meeting returns a signed-in user to their dashboard', async ({ page }) => {
    await page.route('**/api/v1/users/get_all_activity', route => route.fulfill({ json: [] }));
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('token', 'test-session'));
    await page.goto('/leave-check');
    await enter(page, 'Member');
    await page.getByRole('button', { name: 'Leave meeting' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole('button', { name: /^Account/ }).click();
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBe('test-session');
});

test('guests meet, exchange a message, and leave an empty room', async ({ page, browser, baseURL }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Start a meeting', exact: true }).click();
    const url = page.url();
    const capture = async (client, name) => {
        if (process.env.CAPTURE_DEMO) await client.screenshot({ path: test.info().outputPath(name + '.png') });
    };
    await capture(page, '01-lobby');
    await enter(page, 'Alex');
    await capture(page, '02-waiting');
    const guest = await browser.newContext({ baseURL, permissions: ['camera', 'microphone'] });
    try {
        const peer = await guest.newPage();
        await peer.goto(url + '?source=resume');
        await enter(peer, 'Sam');
        for (const client of [page, peer]) {
            await expect(client.getByText('2 participants', { exact: true })).toBeVisible();
            await expect.poll(() => client.locator('video[data-socket]').evaluate(el => el.videoWidth)).toBeGreaterThan(0);
        }
        await capture(page, '03-call');
        await page.getByRole('button', { name: 'Open chat' }).click();
        await page.getByLabel('Message', { exact: true }).fill('Meeting smoke test');
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await peer.getByRole('button', { name: 'Open chat' }).click();
        await expect(peer.getByText('Meeting smoke test')).toBeVisible();
        await capture(peer, '04-chat');
        for (const [width, height, min, max] of [[390, 844, .75, .85], [768, 1024, .55, .65]]) {
            await peer.setViewportSize({ width, height });
            const sheet = await peer.getByLabel('Meeting chat').boundingBox();
            const dock = await peer.getByLabel('Meeting controls').boundingBox();
            expect(sheet.y + sheet.height).toBeLessThanOrEqual(dock.y);
            expect(sheet.height / height).toBeGreaterThanOrEqual(min);
            expect(sheet.height / height).toBeLessThanOrEqual(max);
            expect(await peer.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
        await peer.getByRole('button', { name: 'Leave meeting' }).click();
        await expect(peer).toHaveURL(new URL('/', baseURL).href);
        await expect(page.getByText('1 participant', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: 'Close', exact: true }).click();
        await page.getByRole('button', { name: 'Leave meeting' }).click();
        await page.goto(url);
        await enter(page, 'Next guest');
        await page.getByRole('button', { name: 'Open chat' }).click();
        await expect(page.getByText('No messages yet.', { exact: false })).toBeVisible();
    } finally { await guest.close(); }
});
