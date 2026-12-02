const { test, expect } = require('@playwright/test');

test('lobby settings, live toggles and camera avatars agree on both sides', async ({ page: host, context }) => {
    await host.goto('/media-status');
    await host.getByLabel('Display name').fill('Alex Reed');
    await host.getByRole('button', { name: 'Mute microphone' }).click();
    await host.getByRole('button', { name: 'Turn camera off' }).click();
    await expect(host.getByRole('img', { name: 'Camera off for Alex Reed' })).toHaveText('AR');
    await host.getByRole('button', { name: 'Connect', exact: true }).click();

    const peer = await context.newPage();
    await peer.goto('/media-status');
    await peer.getByLabel('Display name').fill('Bo');
    await peer.getByRole('button', { name: 'Connect', exact: true }).click();
    const remote = peer.getByLabel('Participant media status', { exact: true });
    const avatar = peer.getByRole('img', { name: 'Camera off for Alex Reed' });
    await expect(remote).toContainText('Mic muted');
    await expect(remote).toContainText('Camera off');
    await expect(avatar).toBeVisible();
    await expect(host.getByRole('img', { name: 'Camera off for Alex Reed' })).toBeVisible();
    await host.getByLabel('Unmute microphone').click();
    await expect(remote).toContainText('Mic on');
    await expect(avatar).toBeVisible();
    await host.getByLabel('Turn camera on').click();
    await expect(remote).toContainText('Camera on');
    await expect(avatar).toHaveCount(0);
    await expect.poll(() => peer.locator('video[data-socket]').evaluate(v => v.videoWidth)).toBeGreaterThan(0);
    await host.getByLabel('Mute microphone').click();
    await expect(remote).toContainText('Mic muted');
    await peer.getByLabel('Participants', { exact: true }).click();
    await expect(peer.getByLabel('Alex Reed controls')).toContainText('Mic muted');
    await peer.getByLabel('Turn camera off').click();
    await expect(host.getByRole('img', { name: 'Camera off for Bo' })).toBeVisible();
    await expect(host.getByLabel('Participant media status', { exact: true })).toContainText('Mic on');
});
