const { test, expect } = require('@playwright/test');

async function join(page, room, name) {
    await page.goto(room);
    await page.getByLabel('Display name').fill(name);
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
}

async function openNotes(page) {
    await page.getByRole('button', { name: 'Open chat' }).click();
    await page.getByRole('button', { name: 'Notes', exact: true }).click();
}

test('four peers share notes without losing video, room isolation or mobile controls', async ({ browser, baseURL }) => {
    test.setTimeout(120000);
    const peers = [];
    try {
        for (const name of ['Ali', 'Ren', 'Kit', 'Sam']) {
            const ctx = await browser.newContext({ baseURL, permissions: ['camera', 'microphone'] });
            const page = await ctx.newPage();
            peers.push(page);
            await join(page, '/four-person-call', name);
            if (peers.length === 1) {
                await openNotes(page);
                await page.getByLabel('Shared note', { exact: true }).fill('Friday works for everyone');
                await page.getByRole('button', { name: 'Add', exact: true }).click();
            }
        }
        for (const page of peers) {
            await expect(page.getByText('4 participants', { exact: true })).toBeVisible();
            await expect.poll(() => page.locator('video[data-socket]').evaluateAll(v => v.filter(el => el.videoWidth && el.currentTime > 0).length)).toBe(3);
        }
        const [host, guest] = peers;
        // Supply a distinctive presentation frame without a native desktop picker.
        await host.evaluate(() => {
            navigator.mediaDevices.getDisplayMedia = async () => {
                const source = document.createElement('canvas');
                source.width = 640; source.height = 360;
                const stream = source.captureStream(10);
                const paint = () => {
                    const ctx = source.getContext('2d');
                    ctx.fillStyle = '#d300f2'; ctx.fillRect(0, 0, 640, 360);
                    if (stream.getVideoTracks()[0].readyState === 'live') requestAnimationFrame(paint);
                };
                paint();
                return stream;
            };
        });
        const seesPresentation = () => guest.locator('video[data-socket]').evaluateAll(videos => videos.some(video => {
            if (!video.videoWidth) return false;
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, 1, 1);
            const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
            return r > 170 && b > 190 && g < 40;
        }));
        await host.getByLabel('Turn camera off').click();
        const hostAvatar = guest.getByRole('img', { name: 'Camera off for Ali' });
        await expect(hostAvatar).toBeVisible();
        await host.getByLabel('Share screen').click();
        await expect.poll(seesPresentation).toBe(true);
        await expect(hostAvatar).toHaveCount(0);
        await host.getByLabel('Stop screen sharing').click();
        await expect.poll(seesPresentation).toBe(false);
        await expect(hostAvatar).toBeVisible();
        await host.getByLabel('Turn camera on').click();
        await openNotes(guest);
        await guest.getByLabel('Type for Friday works for everyone').selectOption('decision');
        await expect(host.getByLabel('Type for Friday works for everyone')).toHaveValue('decision');
        for (const [width, height] of [[390, 844], [768, 1024], [1280, 800], [390, 475]]) {
            await host.setViewportSize({ width, height });
            const dock = await host.getByLabel('Meeting controls').boundingBox();
            const notes = await host.getByRole('complementary', { name: 'Meeting notes' }).boundingBox();
            expect(await host.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
            expect(dock.y + dock.height).toBeLessThanOrEqual(height);
            if (width <= 900) expect(notes.y + notes.height).toBeLessThanOrEqual(dock.y);
            else expect(notes.x).toBeGreaterThan(width / 2);
            await host.getByLabel('Shared note', { exact: true }).click({ trial: true });
            await host.getByLabel('Leave meeting').click({ trial: true });
        }
        await guest.getByLabel('Leave meeting').click();
        await join(guest, '/different-notes-room', 'Ren');
        await openNotes(guest);
        await expect(guest.getByText(/No notes yet/)).toBeVisible();
        await guest.getByLabel('Leave meeting').click();
        await join(guest, '/four-person-call', 'Ren');
        await openNotes(guest);
        await expect(guest.getByLabel('Type for Friday works for everyone')).toHaveValue('decision');
        for (const page of peers) await page.getByLabel('Leave meeting').click();
        await join(host, '/four-person-call', 'New arrival');
        await openNotes(host);
        await expect(host.getByText(/No notes yet/)).toBeVisible();
    } finally {
        for (const p of peers) await p.context().close();
    }
});
