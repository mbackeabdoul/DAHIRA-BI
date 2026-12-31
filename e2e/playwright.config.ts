import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const systemChromePath = '/usr/bin/google-chrome-stable';
const hasSystemChrome = fs.existsSync(systemChromePath);

export default defineConfig({
  testDir: path.join(__dirname, 'tests'),
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 90_000 : 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4199',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: hasSystemChrome
      ? {
          executablePath: systemChromePath,
          args: ['--no-sandbox', '--disable-dev-shm-usage'],
        }
      : {
          args: ['--no-sandbox', '--disable-dev-shm-usage'],
        },
  },
  webServer: {
    command: 'node ./helpers/e2e-server.mjs',
    cwd: __dirname,
    url: 'http://127.0.0.1:4199/api/v1/health',
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
