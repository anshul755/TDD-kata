const { defineConfig, devices } = require('@playwright/test');
const { testEnvironment } = require('./tests/e2e/environment');

Object.assign(process.env, testEnvironment);

const serverEnv = { ...testEnvironment };

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  globalSetup: require.resolve('./tests/e2e/global-setup'),
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testMatch: '**/*.desktop.spec.js',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testMatch: '**/*.mobile.spec.js',
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: [
    {
      command: 'node src/server.js',
      cwd: 'services/identity',
      url: 'http://localhost:4101/health/live',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'node src/server.js',
      cwd: 'services/inventory',
      url: 'http://localhost:4103/health/live',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'node src/server.js',
      cwd: 'services/event-catalog',
      url: 'http://localhost:4102/health/live',
      env: { ...serverEnv, PORT: '4102' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'node src/server.js',
      cwd: 'services/booking',
      url: 'http://localhost:4104/health/live',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'node src/server.js',
      cwd: 'server',
      url: 'http://localhost:4000/health/live',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npm run dev --prefix client -- --host 127.0.0.1 --port 5173 --strictPort',
      url: 'http://localhost:5173',
      env: { ...serverEnv, VITE_API_URL: 'http://localhost:4000' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
