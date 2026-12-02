const { test, expect } = require('@playwright/test');

test('new guest rooms are distinct and device-free guests appear in the roster', async ({ page, context }) => {
    await context.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('Devices unavailable'));
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start a meeting', exact: true }).click();
    const room = page.url();
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    const second = await context.newPage();
    await second.goto('/');
    await second.getByRole('button', { name: 'Start a meeting', exact: true }).click();
    expect(second.url()).not.toBe(room);
    await second.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(second.getByText('1 participant', { exact: true })).toBeVisible();
    await second.goto(room);
    await second.getByLabel('Display name').fill('Audio-free guest');
    await second.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('2 participants', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Participants', exact: true }).click();
    await expect(page.locator('aside').getByText('Audio-free guest')).toBeVisible();
});
