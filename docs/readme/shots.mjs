// README 에 넣을 화면 그림을 배포본에서 찍는다. 레포 맨 위에서: node docs/readme/shots.mjs
// 다른 곳을 찍을 때는 주소를 넘긴다: node docs/readme/shots.mjs http://localhost:7855/
// 페이지의 시계를 멈춰 두고 손으로 넘겨서, 컴퓨터의 빠르기와 상관없이 늘 같은 순간을 찍는다(e2e/inside.spec.ts 와 같은 방식)
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const APP_URL = process.argv[2] ?? 'https://bottleneck-red.vercel.app/'
const EMPTY_FLOOR = { x: 640, y: 90 } // 포인터를 두는 빈 바닥(위 조각들의 아래). 올리면 뜨는 정보가 끼지 않게

const browser = await chromium.launch()

const canvasOf = (page) => page.getByRole('region', { name: '캔버스' })
const blockNamed = (page, name) => canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })

const open = async (example) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'ko-KR' })
  const page = await context.newPage()
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto(APP_URL)
  await expect(blockNamed(page, '외부 AI API')).toBeVisible() // 처음 방문 문서
  await page.evaluate(() => Promise.all(Array.from(document.fonts, (font) => font.load())))
  await page.clock.pauseAt('2026-01-01T00:10:00')
  const nameButton = page.getByRole('banner').getByRole('button').nth(1) // 버전 단추 다음이 이름 단추
  await nameButton.click()
  await page.getByRole('group', { name: '이름 메뉴' }).getByRole('button', { name: example, exact: true }).click()
  await expect(nameButton).toHaveAccessibleName(example)
  return page
}

// 16배로 돌려 그 시각(초)에서 멈춘다
const stopAt = async (page, seconds) => {
  await page.getByRole('radio', { name: '16배' }).check()
  await expect(async () => {
    await page.clock.runFor(50)
    const [, minutes, rest] = /(\d+):(\d+)/.exec(await page.getByRole('timer', { name: '지난 시간' }).textContent())
    expect(Number(minutes) * 60 + Number(rest)).toBeGreaterThanOrEqual(seconds)
  }).toPass({ intervals: [0], timeout: 60_000 })
  await page.getByRole('button', { name: '멈춤', exact: true }).click()
}

// 포인터를 빈 곳에 두고, 도는 움직임(끝없이 되풀이하는 것은 빼고)이 끝나면 찍는다
const shoot = async (page, name) => {
  await page.mouse.move(EMPTY_FLOOR.x, EMPTY_FLOOR.y)
  await page.clock.runFor(2000)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity).length)).toBe(0)
  await page.screenshot({ path: `docs/readme/${name}.png` })
}

{ // 1. 대표 그림: 트래픽이 뛰어 API 서버가 못 따라가고 노드가 뜨는 중인 구성도 전체
  const page = await open('자동 확장하는 API')
  await stopAt(page, 101)
  await shoot(page, 'hero')
  // 2. 같은 순간의 비용 내역
  await page.getByRole('button', { name: /^비용 시간당 / }).click()
  await shoot(page, 'cost')
  await page.close()
}
{ // 3. Deployment 둘이 노드를 나눠 쓰는 클러스터의 안
  const page = await open('노드를 나눠 쓰는 API 와 워커')
  await stopAt(page, 105)
  await canvasOf(page).getByRole('button', { name: '클러스터 안으로 들어가기' }).click()
  await expect(page.locator('.inside-stage:not([inert])').getByRole('img', { name: /^EKS 클러스터\. / })).toBeFocused()
  await shoot(page, 'cluster')
  await page.close()
}
{ // 4. 알아보기 창에서 EKS 의 글
  const page = await open('자동 확장하는 API')
  await stopAt(page, 101)
  await page.keyboard.press('i')
  const dialog = page.getByRole('dialog', { name: '알아보기' })
  await dialog.getByRole('button', { name: 'EKS', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'EKS', exact: true })).toBeVisible()
  await shoot(page, 'learn')
  await page.close()
}
{ // 5. 서울에 장애가 나 버지니아로 넘어가는 중인 두 리전(2:30 에 판정, 3:30 에 다 넘어간다)
  const page = await open('리전 하나가 죽는 서비스')
  await stopAt(page, 180)
  await shoot(page, 'regions')
  await page.close()
}
await browser.close()
