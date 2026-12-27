import { expect, test, type Locator, type Page } from '@playwright/test'
import { serializeArchitecture } from '../src/sim/format'
import type { Architecture } from '../src/sim/architecture'
import { routedRegions, twentyInTwoRegions, twoRegions } from '../src/test/architectures'
import { blocksOf, boxOf, canvasOf, cardOf, elapsedSeconds, importFile, innerAreaOf, nameButtonOf, noticeOf, opened, openGraph, paletteButton, type Box } from './docPage'
import { expectSmooth, measureDragging, measureFrames } from './frameMeter'
import { countText, FRAMES } from './typeCount'

// SPEC-018 리전마다 그리기(#360) 가운데 실제 배치와 포인터가 있어야 확인되는 것: 리전마다의 틀이 제 블록을 감싸고 겹치지 않음, 처음 자리와 전체 보기,
// 리전을 건너는 연결에 올리고 누르기, 끌어서 리전을 넘기기 · 맞는 자리 · 정리(#362)와 프레임, 각 클러스터로 들어가고 나오기, 비용 내역. 고르기 · 카드 · 좁은 화면의 칸은 src/AppRegions.test.tsx

const NAME = '두 리전'
const REGIONS = [
  { name: '서울', label: '리전 ap-northeast-2 · 서울', index: 0 },
  { name: '버지니아', label: '리전 us-east-1 · 버지니아', index: 1 },
] as const

// 틀은 역할이 없는 그림이라 이름표에서 찾는다: 이름표를 감싼 네모가 틀이다
const frameOf = (page: Page, label: string, index = 0): Locator => canvasOf(page).getByText(label, { exact: true }).nth(index).locator('..')
// 두 리전에 같은 이름의 블록이 있다. 아키텍처의 차례(서울, 버지니아)다
const blockAt = (page: Page, name: string, index: number): Locator => canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) }).nth(index)
const clusterFrameAt = (page: Page, index: number): Locator => canvasOf(page).getByTestId('cluster-frame').nth(index)
const enterOf = (page: Page, name: string): Locator => canvasOf(page).getByRole('button', { name: `${name} 클러스터 안으로 들어가기` })
const insideOf = (page: Page, name: string): Locator => page.locator('.inside-stage:not([inert])').getByRole('img', { name: new RegExp(`^${name} · EKS 클러스터\\. `) })
const placeOf = (page: Page): Locator => page.getByRole('navigation', { name: '지금 있는 곳' })

function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

async function openTwoRegions(page: Page, { width = 1280, height = 720, architecture = twoRegions() }: { width?: number; height?: number; architecture?: Architecture } = {}): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: 'two.json', text: serializeArchitecture(architecture, NAME) })
  await expect(nameButtonOf(page)).toHaveAccessibleName(NAME)
  await expect(blockAt(page, 'DB', 1)).toBeVisible()
}

// 버지니아의 API 서버 → 서울의 DB. 두 끝의 이름이 서울 안의 것과 같아, 아키텍처의 차례에서 마지막인 것으로 찾는다. 선의 한가운데
async function crossingPoint(page: Page): Promise<{ x: number; y: number }> {
  const line = canvasOf(page).getByRole('img', { name: /^호출: API 서버에서 DB까지/ }).last().getByTestId('connection')
  const { x, y, width, height } = await boxOf(line)
  return { x: x + width / 2, y: y + height / 2 }
}

test.describe('SPEC-018 리전마다 그리기', () => {
  test('AC-16 리전마다의 틀이 제 블록과 클러스터 틀을 감싸고 서로 겹치지 않으며, 처음 자리에 두 리전이 다 보인다', async ({ page }) => {
    await openTwoRegions(page)
    const area = innerAreaOf(page)
    await expect(async () => {
      const outers = await Promise.all(REGIONS.map(({ label }) => boxOf(frameOf(page, label))))
      expect(outers[0].y + outers[0].height).toBeLessThan(outers[1].y)
      for (const { index, name } of REGIONS) {
        expect(contains(area, outers[index]), `${name} 이 보이는 곳 안`).toBe(true)
        const homes = [['ALB', '퍼블릭 서브넷'], ['API 서버', '프라이빗 서브넷'], ['DB', '데이터 서브넷']] as const
        for (const [block, subnet] of homes) {
          const frame = await boxOf(frameOf(page, subnet, index))
          expect(contains(frame, await boxOf(blockAt(page, block, index))), `${name} 의 ${block}`).toBe(true)
          expect(contains(outers[index], frame), `${name} 의 ${subnet}`).toBe(true)
        }
        const cluster = await boxOf(clusterFrameAt(page, index))
        expect(contains(cluster, await boxOf(blockAt(page, 'API 서버', index)))).toBe(true)
        expect(contains(await boxOf(frameOf(page, '프라이빗 서브넷', index)), cluster)).toBe(true)
      }
    }).toPass({ timeout: 5000 })
  })

  test('AC-16 끌어 놓아 화면을 벗어난 뒤에도 "전체 보기"가 두 리전의 틀을 다 담는다. 좁은 화면도 같다', async ({ page }) => {
    await openTwoRegions(page)
    const both = async (area: Box): Promise<boolean> => (await Promise.all(REGIONS.map(({ label }) => boxOf(frameOf(page, label))))).every((frame) => contains(area, frame))
    await page.mouse.move(1000, 640)
    await page.mouse.down()
    await page.mouse.move(700, 300, { steps: 5 })
    await page.mouse.up()
    expect(await both(innerAreaOf(page))).toBe(false)
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect.poll(() => both(innerAreaOf(page))).toBe(true)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect.poll(async () => both(await boxOf(canvasOf(page)))).toBe(true)
  })

  test('AC-16 버지니아의 DB 를 끄는 동안 버지니아의 데이터 서브넷만 파랗다', async ({ page }) => {
    await openTwoRegions(page)
    const db = await boxOf(blockAt(page, 'DB', 1))
    await page.mouse.move(db.x + db.width / 2, db.y + db.height / 2)
    await page.mouse.down()
    await page.mouse.move(db.x + db.width / 2 + 20, db.y + db.height / 2, { steps: 4 })
    await expect(frameOf(page, '데이터 서브넷', 1)).toHaveAttribute('data-home')
    await expect(canvasOf(page).locator('.diagram-frame[data-home]')).toHaveCount(1)
    await page.mouse.up()
  })

  test('AC-17 리전을 건너는 연결에 올리면 "리전 사이 177ms"가 뜨고, 누르면 카드에 있다. 떠 있지 않을 때는 화면에 없다', async ({ page }) => {
    await openTwoRegions(page)
    const latency = page.getByText('리전 사이 177ms')
    await expect(latency).toHaveCount(0)
    const at = await crossingPoint(page)
    await page.mouse.move(at.x, at.y)
    await expect(page.getByRole('tooltip').getByText('리전 사이 177ms')).toBeVisible()

    await page.mouse.click(at.x, at.y)
    await expect(cardOf(page).getByRole('heading', { name: 'API 서버에서 DB까지' })).toBeVisible()
    await expect(cardOf(page).getByText('리전 사이 177ms')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.mouse.move(640, 640)
    await expect(latency).toHaveCount(0)
  })

  for (const { name, index } of REGIONS) {
    test(`AC-18 ${name} 클러스터 안으로 들어가면 경로에 리전이 적히고, 나오면 캔버스가 앞 그대로다`, async ({ page }) => {
      await openTwoRegions(page)
      const before = await boxOf(clusterFrameAt(page, index))
      await enterOf(page, name).click() // 버지니아의 머리 위로는 서울로 가는 길이 지난다
      await expect(insideOf(page, name)).toBeFocused()
      await expect(placeOf(page)).toHaveText(`${NAME}›${name} · EKS 클러스터`)
      // 문서 이름과 자리가 잘리지 않고 조각 안에 다 든다
      const place = placeOf(page).getByText(`${name} · EKS 클러스터`)
      expect(await place.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      expect(contains(await boxOf(page.getByRole('region', { name: '문서' })), await boxOf(place))).toBe(true)

      await page.keyboard.press('e')
      await expect(page.locator('.inside-stage')).toHaveCount(0)
      await expect(enterOf(page, name)).toBeFocused()
      expect(await boxOf(clusterFrameAt(page, index))).toEqual(before)
    })
  }

  test('AC-18 좁은 화면의 그래프 띠에 두 리전의 클러스터 칸이 있고, 띠 안에서 스크롤해 둘째를 다 본다. 캔버스는 남는다', async ({ page }) => {
    await openTwoRegions(page, { width: 390, height: 844 })
    await openGraph(page)
    const cells = page.getByRole('img', { name: /· EKS 클러스터\. / })
    await expect(cells).toHaveCount(2)
    const [seoul, virginia] = [await boxOf(cells.nth(0)), await boxOf(cells.nth(1))]
    expect(seoul.y + seoul.height).toBeLessThanOrEqual(virginia.y)
    await cells.nth(1).scrollIntoViewIfNeeded()
    await expect(cells.nth(1)).toBeInViewport({ ratio: 1 })
    expect(contains(await boxOf(page.getByRole('region', { name: '그래프' })), await boxOf(cells.nth(1)))).toBe(true)
    expect((await boxOf(canvasOf(page))).height).toBeGreaterThan(60)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test('AC-19 비용 내역이 리전마다 묶이고, 1280×720 에서 창 안에 들며 합이 보인다', async ({ page }) => {
    await openTwoRegions(page)
    await page.getByRole('button', { name: /^비용 시간당/ }).click()
    const breakdown = page.getByRole('group', { name: '비용 내역' })
    for (const { name } of REGIONS) await expect(breakdown.getByRole('list', { name: `${name} 요소마다의 비용` }).getByRole('listitem')).toHaveCount(3)
    await expect(breakdown.getByRole('list', { name: '요소마다의 비용', exact: true })).toBeFocused()
    const box = await boxOf(breakdown)
    expect(contains({ x: 0, y: 0, width: 1280, height: 720 }, box)).toBe(true)
    await expect(breakdown.getByText(/^시간당 \$/)).toBeInViewport()
  })

  // 리전이 하나인 문서의 상한은 e2e/type-count.spec.ts. 둘인 화면의 상한은 정하지 않았고, 틀의 글자가 리전마다 아홉뿐인지만 본다
  test('AC-20 리전이 둘이면 틀의 글자는 리전마다 아홉이고, 다른 글자가 섞이지 않는다', async ({ page }) => {
    await openTwoRegions(page)
    await page.mouse.move(640, 650)
    const { pieces } = await countText(page)
    const frames = pieces.filter(({ region }) => region === FRAMES)
    expect(frames).toHaveLength(18)
    expect(frames.filter(({ bold }) => bold)).toEqual([])
  })
})

const centerOf = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 })
const undoOf = (page: Page): Locator => page.getByRole('button', { name: '되돌리기' })
const tidyOf = (page: Page): Locator => page.locator('.canvas-buttons').getByRole('button', { name: '정리' })
// 역할도 이름도 없는 그림이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
const landingOf = (page: Page): Locator => canvasOf(page).getByTestId('landing-spot')
const homesOf = (page: Page): Locator => canvasOf(page).locator('.diagram-frame[data-home]')

// 잡아서 가운데가 to 에 오게 끈다. 아직 놓지 않는다
async function grab(page: Page, target: Locator, to: { x: number; y: number }): Promise<void> {
  const from = centerOf(await boxOf(target))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

async function expectStacked(page: Page): Promise<void> {
  await expect(async () => {
    const [seoul, virginia] = await Promise.all(REGIONS.map(({ label }) => boxOf(frameOf(page, label))))
    expect(seoul.y + seoul.height).toBeLessThanOrEqual(virginia.y + 0.5)
  }).toPass({ timeout: 5000 })
}

test.describe('SPEC-018 놓기와 옮기기', () => {
  test('AC-13 버지니아의 DB 를 서울의 틀 안으로 끌면 서울의 데이터 서브넷이 파랗고, 놓으면 서울의 것이 된다. 연결은 그대로이고 되돌리기 한 번에 돌아온다', async ({ page }) => {
    await openTwoRegions(page)
    const connections = canvasOf(page).getByRole('img', { name: /^호출: / })
    const count = await connections.count()
    const seoulDb = centerOf(await boxOf(blockAt(page, 'DB', 0)))
    await grab(page, blockAt(page, 'DB', 1), { x: seoulDb.x, y: seoulDb.y + 40 })
    await expect(homesOf(page)).toHaveCount(1)
    await expect(homesOf(page)).toContainText('데이터 서브넷')
    // 버지니아에 남은 데이터 서브넷이 없어 하나뿐이고, 두 DB 를 품는다
    await expect(frameOf(page, '데이터 서브넷')).toHaveAttribute('data-home')
    await page.mouse.up()

    await expect(homesOf(page)).toHaveCount(0)
    await expect(canvasOf(page).getByText('데이터 서브넷', { exact: true })).toHaveCount(1)
    await expect(async () => {
      const subnet = await boxOf(frameOf(page, '데이터 서브넷'))
      for (const index of [0, 1]) expect(contains(subnet, await boxOf(blockAt(page, 'DB', index)))).toBe(true)
      expect(contains(await boxOf(frameOf(page, REGIONS[0].label)), subnet)).toBe(true)
    }).toPass({ timeout: 5000 })
    await expectStacked(page)
    await expect(connections).toHaveCount(count)

    await undoOf(page).click()
    await expect(canvasOf(page).getByText('데이터 서브넷', { exact: true })).toHaveCount(2)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-13 Route 53 이 두 리전에 이어져 있으면 버지니아의 ALB 는 서울로 옮겨지지 않는다: 제자리로 돌아가고 까닭을 알린다', async ({ page }) => {
    await openTwoRegions(page, { architecture: routedRegions() })
    const start = await boxOf(blockAt(page, 'ALB', 1))
    await grab(page, blockAt(page, 'ALB', 1), centerOf(await boxOf(blockAt(page, 'ALB', 0))))
    await expect(frameOf(page, '퍼블릭 서브넷', 1)).toHaveAttribute('data-home')
    await page.mouse.up()
    await expect(noticeOf(page)).toHaveText('Route 53 이 그 리전에 이미 이어져 있어 제자리로 돌아갔습니다')
    await expect.poll(async () => (await boxOf(blockAt(page, 'ALB', 1))).y).toBeCloseTo(start.y, 0)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-13 화살표 키로는 리전을 넘지 않는다: 서울의 틀에 닿으면 멈추고 알린다', async ({ page }) => {
    await openTwoRegions(page)
    await blockAt(page, 'DB', 1).click()
    await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('DB')
    await expect(async () => {
      await page.keyboard.press('ArrowUp')
      await expect(noticeOf(page)).toHaveText('그쪽 가까이에는 맞는 자리가 없습니다', { timeout: 100 })
    }).toPass({ timeout: 10_000 })
    await expect(canvasOf(page).getByText('데이터 서브넷', { exact: true })).toHaveCount(2)
    await expectStacked(page)
  })

  test('AC-14 두 리전의 틀이 겹치게 놓으려 하면 맞는 자리가 점선 네모로 보이고, 놓으면 거기로 간다', async ({ page }) => {
    await openTwoRegions(page)
    const seoul = await boxOf(frameOf(page, REGIONS[0].label))
    const db = centerOf(await boxOf(blockAt(page, 'DB', 1)))
    await grab(page, blockAt(page, 'DB', 1), { x: db.x, y: seoul.y + seoul.height + 8 })
    await expect(landingOf(page)).toHaveCount(1)
    await expect(frameOf(page, '데이터 서브넷', 1)).toHaveAttribute('data-home')
    const landing = await boxOf(landingOf(page))
    await page.mouse.up()
    await expect.poll(async () => Math.round((await boxOf(blockAt(page, 'DB', 1))).y)).toBe(Math.round(landing.y))
    await expectStacked(page)
  })

  test('AC-12 놓기 조각에서 끌어 놓으면 놓은 곳의 리전에, 고른 채 누르면 고른 요소의 리전에 든다', async ({ page }) => {
    await openTwoRegions(page)
    const virginia = await boxOf(frameOf(page, REGIONS[1].label))
    const db = centerOf(await boxOf(blockAt(page, 'DB', 1)))
    await grab(page, paletteButton(page, '캐시'), { x: db.x, y: db.y + 20 })
    await expect(homesOf(page)).toHaveCount(1)
    await expect(frameOf(page, '데이터 서브넷', 1)).toHaveAttribute('data-home')
    await page.mouse.up()
    const cache = blockAt(page, 'ElastiCache', 0)
    await expect(cache).toHaveAccessibleName(/, 고름$/)
    await expect.poll(async () => contains(await boxOf(frameOf(page, '데이터 서브넷', 1)), await boxOf(cache))).toBe(true)
    expect((await boxOf(cache)).y).toBeGreaterThan(virginia.y)

    await paletteButton(page, '큐').click() // 고른 것은 버지니아의 캐시다
    await expect(blockAt(page, 'SQS', 0)).toHaveAccessibleName(/, 고름$/)
    await expect.poll(async () => contains(await boxOf(frameOf(page, REGIONS[1].label)), await boxOf(blockAt(page, 'SQS', 0)))).toBe(true)
  })

  test('AC-15 "정리"를 누르면 두 리전이 위아래로 쌓이고 모두 안쪽 영역에 보인다. 다시 누르면 아무것도 바뀌지 않는다', async ({ page }) => {
    await openTwenty(page)
    await tidyOf(page).click()
    await expectStacked(page)
    await expect.poll(async () => (await Promise.all(REGIONS.map(({ label }) => boxOf(frameOf(page, label))))).every((frame) => contains(innerAreaOf(page), frame))).toBe(true)
    await tidyOf(page).click()
    await undoOf(page).click()
    await expect(undoOf(page)).toBeDisabled()
  })
})

async function openTwenty(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: 'twenty.json', text: serializeArchitecture(twentyInTwoRegions(), '요소 스물') })
  await expect(blocksOf(page)).toHaveCount(20)
}

test.describe('SPEC-018 전체 — 프레임', () => {
  test('AC-21 리전 둘 · 요소 스물의 구성에서 블록을 두 리전 사이로 끄는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await openTwenty(page)
    await tidyOf(page).click()
    await expectStacked(page)
    const [seoul, virginia] = [centerOf(await boxOf(blockAt(page, 'API 서버', 0))), centerOf(await boxOf(blockAt(page, 'API 서버', 1)))]
    await grab(page, blockAt(page, 'DB', 1), virginia)
    await expect(landingOf(page)).toHaveCount(1)
    expectSmooth(await measureDragging(page, virginia, seoul), '두 리전 사이')
    // 외부 API 의 오른쪽 끝에서 왼쪽 끝의 사용자 쪽으로 가면 맞는 자리가 가까이에 없다: 찾는 거리를 모두 본다
    const user = centerOf(await boxOf(blockAt(page, '미국 사용자', 0)))
    await page.mouse.move(user.x, user.y)
    expectSmooth(await measureDragging(page, user, { x: user.x, y: user.y + 80 }), '맞는 자리가 먼 곳')
    await page.mouse.up()
  })

  test('AC-21 리전 둘 · 요소 스물의 구성을 16배로 돌리는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await openTwenty(page)
    await tidyOf(page).click()
    await expectStacked(page)
    await page.getByRole('radio', { name: '16배' }).check()
    expectSmooth(await measureFrames(page), '16배')
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
  })
})
