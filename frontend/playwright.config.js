const { defineConfig } = require('@playwright/test');
const baseURL = 'http://127.0.0.1:' + (process.env.E2E_PORT || 8000);

module.exports = defineConfig({
    testDir: './e2e',
    workers: 1,
    timeout: 60000,
    use: {
        baseURL,
        launchOptions: {
            channel: process.env.CHROME_CHANNEL || undefined,
            args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
        },
        permissions: ['camera', 'microphone'],
    },
    webServer: {
        command: 'node e2e/server.mjs',
        url: baseURL,
        reuseExistingServer: false,
    },
});
