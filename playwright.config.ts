import { defineConfig, devices } from '@playwright/test'

const previewPort = Number(process.env.BOTTLENECK_PREVIEW_PORT ?? 7841)

// 브라우저는 처음 한 번 `npx playwright install --only-shell chromium`
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${previewPort}`,
    locale: 'ko-KR',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // 개발 서버가 아니라 실제 빌드 결과를 본다. 이전 빌드를 잘못 보지 않게 켜 둔 서버를 쓰지 않는다
  webServer: {
    command: 'npm run build && npm run preview',
    url: `http://localhost:${previewPort}`,
    reuseExistingServer: false,
  },
})
