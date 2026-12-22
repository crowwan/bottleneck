import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { version } from './package.json'

export default defineConfig({
  plugins: [react()],
  // 앱의 버전 (SPEC-007). 읽는 곳은 src/release/version.ts 하나다
  define: { __APP_VERSION__: JSON.stringify(version) },
  // 3000 은 쓰지 않는다 (ADR 001). 포트가 차 있으면 다른 포트로 넘어가지 않고 실패한다.
  // 워크트리를 여럿 띄울 때만 환경 변수로 바꾼다
  server: { port: Number(process.env.BOTTLENECK_DEV_PORT ?? 7840), strictPort: true },
  preview: { port: Number(process.env.BOTTLENECK_PREVIEW_PORT ?? 7841), strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // 멈춤 감지용. 여기서 한 번만 두고 파일·테스트마다 줄이지 않는다
    testTimeout: 30_000,
  },
})
