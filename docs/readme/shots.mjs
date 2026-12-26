// README 에 넣을 화면 그림을 배포본에서 찍는다. 레포 맨 위에서: node docs/readme/shots.mjs
import { chromium } from 'playwright'
const URL = 'https://bottleneck-red.vercel.app/'
const browser = await chromium.launch()
const open = async (example) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'ko-KR' })
  const page = await context.newPage()
  await page.goto(URL); await page.waitForSelector('.react-flow__node'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(800)
  if (example) {
    await page.locator('.app-top button[aria-expanded]').first().click()
    await page.getByRole('menuitem', { name: example }).or(page.getByRole('button', { name: example })).first().click(); await page.waitForTimeout(600)
  }
  return page
}
const stopAt = async (page, seconds) => {  // 16배로 돌려 그 시각쯤에서 멈춘다
  await page.getByRole('radio', { name: '16배', exact: true }).check()
  await page.waitForTimeout(seconds / 16 * 1000)
  await page.getByRole('button', { name: '멈춤' }).click(); await page.waitForTimeout(300)
}
{ // 1. 대표 그림: 트래픽이 뛰어 api 가 못 따라가는 순간
  const page = await open(/자동 확장하는 API/)
  await stopAt(page, 100)
  await page.locator('.react-flow__node').filter({ hasText: /api/i }).first().click(); await page.mouse.move(640, 705); await page.waitForTimeout(900)
  await page.screenshot({ path: 'docs/readme/hero.png' })
  // 2. 비용 내역
  await page.getByRole('button', { name: /비용/ }).first().click(); await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/readme/cost.png' })
  await page.keyboard.press('Escape')
  await page.close()
}
{ // 3. 노드를 나눠 쓰는 클러스터
  const page = await open(/노드를 나눠 쓰는/)
  await stopAt(page, 105)
  await page.locator('.react-flow__node').filter({ hasText: /api/i }).first().click(); await page.mouse.move(640, 705); await page.waitForTimeout(900)
  await page.screenshot({ path: 'docs/readme/cluster.png' })
  await page.close()
}
{ // 4. 알아보기 창
  const page = await open()
  await page.getByRole('button', { name: '멈춤' }).click()
  await page.keyboard.press('i'); await page.waitForTimeout(700)
  await page.screenshot({ path: 'docs/readme/learn.png' })
  await page.close()
}
await browser.close()
