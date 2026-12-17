import { defineConfig } from '@playwright/test'
export default defineConfig({
  webServer: process.env.BASE_URL ? undefined : {
    command: 'npm start',
    url: 'http://127.0.0.1:3100/healthz',
    env: { HOST:'127.0.0.1', PORT:'3100', SAVE_DIR:'.scratch/e2e' },
    reuseExistingServer: false,
    timeout: 20000,
  },
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3100',
    viewport: {width:1366, height:768},
    trace: process.env.CHROMIUM_PATH ? 'off' : 'retain-on-failure',
    launchOptions: { ignoreDefaultArgs:process.env.CHROMIUM_PATH ? ['--disable-dev-shm-usage'] : undefined, executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_PATH ? ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : undefined },
  }
})
