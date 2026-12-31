// README 에 넣을 화면 그림을 배포본에서 찍는다. 레포 맨 위에서: node docs/readme/shots.mjs [주소] [언어]
// 언어를 주지 않으면 한국어 화면을 docs/readme/ 에, en 이면 영어 화면을 docs/readme/en/ 에 찍는다: node docs/readme/shots.mjs en
// 다른 곳을 찍을 때는 주소를 넘긴다: node docs/readme/shots.mjs http://localhost:7855/ en
// 페이지의 시계를 멈춰 두고 손으로 넘겨서, 컴퓨터의 빠르기와 상관없이 늘 같은 순간을 찍는다(e2e/inside.spec.ts 와 같은 방식)
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

// 언어마다의 여는 법 · 두는 곳 · 화면의 이름
const SCREENS = {
  ko: {
    locale: 'ko-KR',
    search: '',
    folder: 'docs/readme',
    canvas: '캔버스',
    firstBlock: '외부 AI API', // 처음 방문 문서의 요소
    nameMenu: '이름 메뉴',
    fastest: '16배',
    elapsed: '지난 시간',
    pause: '멈춤',
    cost: /^비용 시간당 /,
    enterCluster: '클러스터 안으로 들어가기',
    cluster: /^EKS 클러스터\. /,
    learn: '알아보기',
    examples: { autoscale: '자동 확장하는 API', sharedNodes: '노드를 나눠 쓰는 API 와 워커', outage: '리전 하나가 죽는 서비스', rollout: '배포하는 동안의 서비스' },
    apiServer: 'API 서버',
    card: '고른 것',
    clusterGroup: '클러스터',
  },
  en: {
    locale: 'en-US',
    search: '?lang=en',
    folder: 'docs/readme/en',
    canvas: 'Canvas',
    firstBlock: 'External AI API',
    nameMenu: 'Document menu',
    fastest: '16×',
    elapsed: 'Elapsed time',
    pause: 'Pause',
    cost: /^Cost \$/,
    enterCluster: 'Enter cluster',
    cluster: /^EKS cluster\. /,
    learn: 'Learn',
    examples: { autoscale: 'Autoscaling API', sharedNodes: 'API and worker sharing nodes', outage: 'Service that loses a region', rollout: 'Service during a rollout' },
    apiServer: 'API server',
    card: 'Selection',
    clusterGroup: 'Cluster',
  },
}

const args = process.argv.slice(2)
const isUrl = (arg) => /^https?:/.test(arg)
const language = args.find((arg) => !isUrl(arg)) ?? 'ko'
if (!Object.hasOwn(SCREENS, language)) throw new Error(`모르는 언어: ${language} (${Object.keys(SCREENS).join(' · ')} 가운데 하나)`)
const screen = SCREENS[language]
const appUrl = new URL(screen.search, args.find(isUrl) ?? 'https://bottleneck-red.vercel.app/').href
const EMPTY_FLOOR = { x: 400, y: 90 } // 포인터를 두는 빈 바닥(위 조각들의 아래, 리전 틀의 왼쪽). 두 언어에서 모두 비어 있어 올리면 뜨는 정보가 끼지 않는다

const browser = await chromium.launch()

const canvasOf = (page) => page.getByRole('region', { name: screen.canvas })
const blockNamed = (page, name) => canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })

const open = async (example) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: screen.locale })
  const page = await context.newPage()
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto(appUrl)
  await expect(blockNamed(page, screen.firstBlock)).toBeVisible() // 처음 방문 문서
  await page.evaluate(() => Promise.all(Array.from(document.fonts, (font) => font.load())))
  await page.clock.pauseAt('2026-01-01T00:10:00')
  const nameButton = page.getByRole('banner').getByRole('button').nth(1) // 버전 단추 다음이 이름 단추
  await nameButton.click()
  await page.getByRole('group', { name: screen.nameMenu }).getByRole('button', { name: example, exact: true }).click()
  await expect(nameButton).toHaveAccessibleName(example)
  return page
}

// 16배로 돌려 그 시각(초)에서 멈춘다
const stopAt = async (page, seconds) => {
  await page.getByRole('radio', { name: screen.fastest }).check()
  await expect(async () => {
    await page.clock.runFor(50)
    const [, minutes, rest] = /(\d+):(\d+)/.exec(await page.getByRole('timer', { name: screen.elapsed }).textContent())
    expect(Number(minutes) * 60 + Number(rest)).toBeGreaterThanOrEqual(seconds)
  }).toPass({ intervals: [0], timeout: 60_000 })
  await page.getByRole('button', { name: screen.pause, exact: true }).click()
}

// 포인터를 빈 곳에 두고, 도는 움직임(끝없이 되풀이하는 것은 빼고)이 끝나면 찍는다
const shoot = async (page, name) => {
  await page.mouse.move(EMPTY_FLOOR.x, EMPTY_FLOOR.y)
  await page.clock.runFor(2000)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity).length)).toBe(0)
  await page.screenshot({ path: `${screen.folder}/${name}.png` })
}

{ // 1. 대표 그림: 트래픽이 뛰어 API 서버가 못 따라가고 노드가 뜨는 중인 구성도 전체
  const page = await open(screen.examples.autoscale)
  await stopAt(page, 101)
  await shoot(page, 'hero')
  // 2. 같은 순간의 비용 내역
  await page.getByRole('button', { name: screen.cost }).click()
  await shoot(page, 'cost')
  await page.close()
}
{ // 3. Deployment 둘이 노드를 나눠 쓰는 클러스터의 안
  const page = await open(screen.examples.sharedNodes)
  await stopAt(page, 105)
  await canvasOf(page).getByRole('button', { name: screen.enterCluster }).click()
  await expect(page.locator('.inside-stage:not([inert])').getByRole('img', { name: screen.cluster })).toBeFocused()
  await shoot(page, 'cluster')
  await page.close()
}
{ // 4. 알아보기 창에서 EKS 의 글
  const page = await open(screen.examples.autoscale)
  await stopAt(page, 101)
  await page.keyboard.press('i')
  const dialog = page.getByRole('dialog', { name: screen.learn })
  await dialog.getByRole('button', { name: 'EKS', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'EKS', exact: true })).toBeVisible()
  await shoot(page, 'learn')
  await page.close()
}
{ // 5. 서울에 장애가 나 버지니아로 넘어가는 중인 두 리전(2:30 에 판정, 3:30 에 다 넘어간다)
  const page = await open(screen.examples.outage)
  await stopAt(page, 180)
  await shoot(page, 'regions')
  await page.close()
}
{ // 6. 배포하는 동안(1:00 ~ 2:05) 받는 파드가 줄어 넘치는 API 서버. 못 받아 실패하는 것은 1:36 부터라 그 뒤에 멈춘다(그래프의 "Rollout"이 지금 선에 걸리지 않는 때)
  const page = await open(screen.examples.rollout)
  await stopAt(page, 117)
  await blockNamed(page, screen.apiServer).click()
  // 새 버전의 띠가 있는 파드 칸과 배포의 구간이 깔린 그래프가 한 화면에 들게 묶음 "클러스터"를 펴서 카드의 위로 민다
  const cluster = page.getByRole('region', { name: screen.card }).getByRole('button', { name: screen.clusterGroup, exact: true })
  await cluster.click()
  await cluster.evaluate((head) => head.scrollIntoView({ block: 'start' }))
  await shoot(page, 'rollout')
  await page.close()
}
await browser.close()
