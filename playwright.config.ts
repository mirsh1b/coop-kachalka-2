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
    launchOptions: process.env.CHROMIUM_PATH ? {
      executablePath:process.env.CHROMIUM_PATH,
      ignoreDefaultArgs:['--disable-dev-shm-usage'],
      // Keep genuine WebGL rendering; composite the 2-D HUD separately to avoid
      // exhausting the software GPU process at the upper desktop resolution.
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
        '--disable-accelerated-2d-canvas','--disable-gpu-rasterization'],
    } : undefined,
  }
})
