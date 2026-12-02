const { test, expect } = require('@playwright/test');

test('media traverses the configured TURN relay', async ({ browser, baseURL }) => {
    test.skip(!process.env.TURN_URLS || !process.env.TURN_SECRET, 'Requires a configured TURN service');
    const clients = [];
    try {
        for (const name of ['Relay guest A', 'Relay guest B']) {
            const context = await browser.newContext({ baseURL, permissions: ['camera', 'microphone'] });
            clients.push(context);
            await context.addInitScript(() => {
                const NativePeer = window.RTCPeerConnection;
                window.auditPeers = [];
                window.RTCPeerConnection = class extends NativePeer {
                    constructor(config) {
                        super({ ...config, iceTransportPolicy: 'relay' });
                        window.auditPeers.push(this);
                    }
                };
            });
            const page = await context.newPage();
            await page.goto('/relay-smoke');
            await page.getByLabel('Display name').fill(name);
            await page.getByRole('button', { name: 'Connect', exact: true }).click();
        }
        for (const client of clients) {
            const page = client.pages()[0];
            await expect.poll(() => page.locator('video[data-socket]').evaluate(el => el.videoWidth), { timeout: 20000 }).toBeGreaterThan(0);
            expect(await page.evaluate(async () => {
                const stats = await window.auditPeers[0].getStats();
                const transport = [...stats.values()].find(entry => entry.selectedCandidatePairId);
                const pair = stats.get(transport?.selectedCandidatePairId);
                return stats.get(pair?.localCandidateId)?.candidateType;
            })).toBe('relay');
        }
    } finally {
        await Promise.all(clients.map(context => context.close()));
    }
});
