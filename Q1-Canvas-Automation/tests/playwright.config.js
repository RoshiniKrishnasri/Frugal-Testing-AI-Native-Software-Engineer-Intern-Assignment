import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const hasLocalEdge =
  process.platform === 'win32' &&
  fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');

const hasLocalChrome =
  process.platform === 'win32' &&
  fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');

const resolvedChannel =
  process.env.PW_CHANNEL || (hasLocalChrome ? 'chrome' : hasLocalEdge ? 'msedge' : undefined);

const port = Number(process.env.PORT || 4100);
const baseURL = process.env.BASE_URL || `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './specs',
  timeout: 30_000,
  expect: {
    timeout: 8_000
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }]
  ],
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    channel: resolvedChannel,
    headless: process.env.HEADED !== '1',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node ../backend/src/server.js',
    url: `${baseURL}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000
  }
});
