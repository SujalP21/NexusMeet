const { test, expect } = require('@playwright/test');

test('profile is accessible and join controls line up across dashboard sizes', async ({ page }) => {
    let account = { name: 'Alex Reed', username: 'alex1' };
    await page.addInitScript(() => localStorage.setItem('token', 'test-session'));
    await page.route('**/api/v1/users/profile', route => {
        if (route.request().method() === 'PATCH') account = { ...account, ...route.request().postDataJSON() };
        return route.fulfill({ json: account });
    });
    await page.route('**/api/v1/users/get_all_activity', route => route.fulfill({ json: [
        { meetingCode: 'a'.repeat(110), date: '2026-01-01' }
    ] }));
    await page.goto('/home');
    for (const [width, height] of [[390, 844], [768, 1024], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await expect(page.getByRole('button', { name: 'Account: Alex Reed' })).toBeVisible();
        const field = await page.getByLabel('Meeting code', { exact: true }).boundingBox();
        const button = await page.getByRole('button', { name: 'Join room' }).boundingBox();
        if (width > 720) {
            expect(Math.abs(field.y - button.y)).toBeLessThan(2);
            expect(Math.abs(field.height - button.height)).toBeLessThan(2);
        } else {
            expect(button.y).toBeGreaterThan(field.y + field.height);
            expect(Math.abs(button.width - field.width)).toBeLessThan(2);
        }
        if (width > 980) {
            const join = await page.getByRole('region', { name: 'Join a meeting' }).boundingBox();
            const recent = await page.getByRole('region', { name: 'Recent rooms' }).boundingBox();
            expect(Math.abs(join.y - recent.y)).toBeLessThan(2);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.getByRole('button', { name: 'Account: Alex Reed' }).click();
    await page.getByRole('link', { name: 'Edit profile' }).click();
    await expect(page).toHaveURL(/\/account\/profile$/);
    for (const width of [390, 768, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.getByRole('heading', { name: 'Your profile' })).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.getByLabel('Display name').fill('Not saved');
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByLabel('Display name')).toHaveValue('Alex Reed');
    await page.getByLabel('Display name').fill('Alex Morgan');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Changes saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Alex Morgan')).toBeVisible();
    await expect(page.getByText('@alex1')).toBeVisible();
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.getByRole('button', { name: 'Account: Alex Morgan' })).toBeVisible();
    await page.goto('/example-room');
    await expect(page.getByLabel('Display name')).toHaveValue('Alex Morgan');
    await page.getByLabel('Display name').fill('Call nickname');
    await page.goto('/home#profile');
    await expect(page).toHaveURL(/\/account\/profile$/);
    await expect(page.getByLabel('Display name')).toHaveValue('Alex Morgan');
});

test('late profile response does not replace a meeting nickname', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('token', 'test-session'));
    let reply;
    await page.route('**/api/v1/users/profile', route => {
        reply = () => route.fulfill({ json: { name: 'Account name', username: 'alex1' } });
    });
    await page.goto('/example-room');
    await page.getByLabel('Display name').fill('Nickname');
    await expect.poll(() => Boolean(reply)).toBe(true);
    await reply();
    await expect(page.getByLabel('Display name')).toHaveValue('Nickname');
});

test('guest calls do not request a profile and account settings require sign-in', async ({ page }) => {
    let requests = 0;
    await page.route('**/api/v1/users/profile', route => { requests++; return route.abort(); });
    await page.goto('/guest-room');
    await expect(page.getByLabel('Display name')).toHaveValue('');
    await page.goto('/account/profile');
    await expect(page).toHaveURL(/\/auth$/);
    expect(requests).toBe(0);
});
