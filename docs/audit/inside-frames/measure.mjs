// 안쪽 그림의 프레임을 잰다(SPEC-017 AC-27, #333 과 같은 법): 그림 하나만 빌드해 띄우고 프레임 300개의 간격과 메인 스레드가 쓴 시간을 적는다.
// node docs/audit/inside-frames/measure.mjs [포트]   (기본 7841. 창 1280×720, 2배 화면)
import { chromium } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, preview } from 'vite'

const FRAMES = 300
const SCENES = ['still', 'fill', 'settleFew', 'settleAll', 'both']
const port = Number(process.argv[2] ?? 7841)
const outDir = await mkdtemp(join(tmpdir(), 'inside-frames-'))
const config = { root: import.meta.dirname, configFile: false, logLevel: 'error', plugins: [react()], build: { outDir, emptyOutDir: true }, preview: { port, strictPort: true } }

await build(config)
const server = await preview(config)
const browser = await chromium.launch()
try {
  const rows = []
  for (const slowdown of [1, 4]) for (const scene of SCENES) rows.push(await measure(scene, slowdown))
  console.table(rows)
} finally {
  await browser.close()
  await server.close()
  await rm(outDir, { recursive: true })
}

async function measure(scene, slowdown) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
  await page.goto(`http://localhost:${port}/?scene=${scene}`)
  await page.locator('.inside').waitFor()
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  await client.send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  const busy = async () => (await client.send('Performance.getMetrics')).metrics.find(({ name }) => name === 'TaskDuration').value * 1000
  await gapsOf(page, 60) // 처음 그리기가 끝난 뒤부터
  const before = await busy()
  const gaps = (await gapsOf(page, FRAMES)).sort((a, b) => a - b)
  const spent = (await busy()) - before
  await page.close()
  const round = (value) => Number(value.toFixed(1))
  return {
    장면: scene,
    'CPU 배': slowdown,
    평균: Number((gaps.reduce((sum, gap) => sum + gap, 0) / FRAMES).toFixed(2)),
    p95: round(gaps[Math.floor(FRAMES * 0.95)]),
    최대: round(gaps[FRAMES - 1]),
    '20ms 넘음': gaps.filter((gap) => gap > 20).length,
    '메인 스레드 / 프레임': round(spent / FRAMES),
  }
}

function gapsOf(page, count) {
  return page.evaluate(
    (frames) =>
      new Promise((resolve) => {
        const gaps = []
        let last = null
        requestAnimationFrame(function tick(now) {
          if (last !== null) gaps.push(now - last)
          last = now
          if (gaps.length === frames) resolve(gaps)
          else requestAnimationFrame(tick)
        })
      }),
    count,
  )
}
