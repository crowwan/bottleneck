import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, cardOf, clusterHeadOf, emptyFloorPoint, enterButtonOf, innerAreaOf, insideOf, nameButtonOf, noticeOf, opened, openFromMenu, openGraph, type Box } from './docPage'

// SPEC-017 들어가고 나오기(#335) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 캔버스의 자리와 배율, 밀기 · 확대 · 전체 보기,
// 그림이 커져도 튀지 않음, 들어가고 나오는 움직임, 포커스. 길과 키 · 이어지는 계산은 src/AppInside.test.tsx

type Point = { x: number; y: number }

// 그림은 하나로 읽혀 안의 것에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외)
const plateOf = (page: Page, node: number): Locator => insideOf(page).locator(`[data-node="${node}"]`)
const podsOf = (page: Page): Locator => insideOf(page).locator('[data-pod]')
const tethersOf = (page: Page): Locator => insideOf(page).locator('.inside-tether')
const pieceOf = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true })

// 시계를 멈춰 두고 손으로 넘긴다
async function visit(page: Page, { name = '자동 확장하는 API', width = 1280, height = 720 } = {}): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, name)
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
  await page.clock.runFor(5000)
  await expect(noticeOf(page)).toBeEmpty()
}

const moving = (page: Page): Promise<number> => page.evaluate(() => document.getAnimations().filter(({ effect }) => effect instanceof KeyframeEffect && effect.target?.classList.contains('inside-stage')).length)

async function enter(page: Page): Promise<void> {
  await enterButtonOf(page).click()
  await expect(insideOf(page)).toBeFocused()
  await expect.poll(() => moving(page)).toBe(0)
}

async function leave(page: Page): Promise<void> {
  await page.getByRole('button', { name: '흐름으로' }).click()
  await expect(page.locator('.inside-stage')).toHaveCount(0)
}

async function drag(page: Page, from: Point, by: Point): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 5 })
  await page.mouse.up()
}

// 자리 없는 파드가 다섯까지 떠 있고 노드 둘이 뜨는 중인 때(1:30 쯤). 정확한 시각에 기대지 않게 그 모습이 될 때까지 조금씩 넘긴다
async function runUntilPending(page: Page): Promise<void> {
  await page.getByRole('radio', { name: '16배' }).check()
  await expect(async () => {
    await page.clock.runFor(200)
    expect(await tethersOf(page).count()).toBeGreaterThanOrEqual(5)
  }).toPass({ intervals: [0] })
}

function expectWithin(outer: Box, inner: Box, what: string): void {
  expect(inner.x, what).toBeGreaterThanOrEqual(outer.x)
  expect(inner.y, what).toBeGreaterThanOrEqual(outer.y)
  expect(inner.x + inner.width, what).toBeLessThanOrEqual(outer.x + outer.width)
  expect(inner.y + inner.height, what).toBeLessThanOrEqual(outer.y + outer.height)
}

async function expectAllWithin(page: Page, area: Box): Promise<void> {
  const parts = await insideOf(page).locator('[data-node], [data-pod], .inside-tether, text').all()
  expect(parts.length).toBeGreaterThan(5)
  for (const [index, part] of parts.entries()) expectWithin(area, await boxOf(part), `${index}번째`)
}

test.describe('SPEC-017 들어가고 나오기 — 바깥의 자리', () => {
  test('AC-3 밀고 확대한 캔버스에서 들어갔다 나오면 자리와 배율, 고른 것이 그대로다. 안에서 밀고 창을 돌려도 같다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, 'DB').click()
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await page.mouse.wheel(0, 200)
    await drag(page, floor, { x: 60, y: 90 })
    await page.clock.runFor(100) // 끈 바로 뒤의 누르기를 버리는 것(d3)이 풀리게
    const before = [await boxOf(blockNamed(page, 'DB')), await boxOf(blockNamed(page, 'API 서버'))]

    await enter(page)
    await expect(cardOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
    await drag(page, { x: 700, y: 560 }, { x: -120, y: -40 })
    await page.mouse.wheel(0, -300)
    await leave(page)

    expect([await boxOf(blockNamed(page, 'DB')), await boxOf(blockNamed(page, 'API 서버'))]).toEqual(before)
    await expect(blockNamed(page, 'DB')).toHaveAccessibleName(/, 고름$/)
  })

  test('안에 있는 동안 바깥의 블록은 눌리지도 Tab 으로 닿지도 않는다', async ({ page }) => {
    await visit(page)
    const api = await boxOf(blockNamed(page, 'API 서버'))
    await enter(page)
    await page.mouse.click(api.x + 20, api.y + 20)
    await expect(cardOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()

    await insideOf(page).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: '흐름으로' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: '전체 보기' })).toBeFocused()
  })
})

test.describe('SPEC-017 들어가고 나오기 — 밀기와 확대', () => {
  test('AC-17 끌면 그만큼 밀리고, 휠을 굴리면 포인터 아래의 것을 그 자리에 두고 커진다. 조각 위에서는 움직이지 않는다', async ({ page }) => {
    await visit(page)
    await enter(page)
    const before = await boxOf(plateOf(page, 1))
    await drag(page, { x: 700, y: 560 }, { x: -80, y: 50 })
    const moved = await boxOf(plateOf(page, 1))
    expect(moved.x - before.x).toBeCloseTo(-80, 0)
    expect(moved.y - before.y).toBeCloseTo(50, 0)
    expect(moved.width).toBeCloseTo(before.width, 1)

    // 판의 왼쪽 위 모서리에 포인터를 두면 그 모서리는 그대로다
    await page.mouse.move(Math.round(moved.x), Math.round(moved.y))
    await page.mouse.wheel(0, -200)
    await expect.poll(async () => (await boxOf(plateOf(page, 1))).width).toBeGreaterThan(moved.width * 1.2)
    const grown = await boxOf(plateOf(page, 1))
    expect(Math.abs(grown.x - moved.x)).toBeLessThan(1)
    expect(Math.abs(grown.y - moved.y)).toBeLessThan(1)

    const controls = await boxOf(pieceOf(page, '조작'))
    await drag(page, { x: controls.x + 4, y: controls.y + 4 }, { x: 50, y: -50 })
    await page.mouse.move(controls.x + 4, controls.y + 4)
    await page.mouse.wheel(0, 300)
    expect(await boxOf(plateOf(page, 1))).toEqual(grown)
  })

  test('AC-17 떠 있는 파드가 생겨 그림이 커져도 이미 있던 것은 그 자리다. "전체 보기"와 F 는 노드와 떠 있는 파드를 모두 안쪽 영역에 맞춘다', async ({ page }) => {
    await visit(page)
    await enter(page)
    const plate = await boxOf(plateOf(page, 1))
    await expectAllWithin(page, innerAreaOf(page, { card: true }))

    await runUntilPending(page)
    const kept = await boxOf(plateOf(page, 1))
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(kept[side], side).toBeCloseTo(plate[side], 1)

    await page.getByRole('button', { name: '전체 보기' }).click()
    await expectAllWithin(page, innerAreaOf(page, { card: true }))

    await drag(page, { x: 700, y: 560 }, { x: 300, y: 200 })
    await openGraph(page)
    await page.keyboard.press('f')
    await expectAllWithin(page, innerAreaOf(page, { card: true, graph: true }))
  })

  for (const width of [1024, 760]) {
    test(`창 폭 ${width} 에서도 들어가면 모두 안쪽 영역에 들고, 나오는 단추와 범례는 조각 · 카드와 겹치지 않는다`, async ({ page }) => {
      await visit(page, { width })
      await enter(page)
      await expectAllWithin(page, innerAreaOf(page, { card: true }))
      const tools = [await boxOf(page.getByText('CPU', { exact: true })), await boxOf(page.getByRole('button', { name: '흐름으로' })), await boxOf(page.getByRole('button', { name: '전체 보기' }))]
      const card = await boxOf(cardOf(page))
      for (const tool of tools) expectWithin({ ...innerAreaOf(page), x: card.x + card.width, width: innerAreaOf(page).width - card.width }, tool, `폭 ${width}`)
    })
  }

  test('AC-17 터치: 한 손가락으로 밀고 두 손가락으로 벌려 확대한다', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ hasTouch: true, baseURL })
    const page = await context.newPage()
    await visit(page)
    await enter(page)
    const client = await context.newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) })
    const before = await boxOf(plateOf(page, 1))

    await touch('touchStart', [{ x: 700, y: 500 }])
    await touch('touchMove', [{ x: 660, y: 530 }])
    await touch('touchEnd', [])
    await expect.poll(async () => Math.round((await boxOf(plateOf(page, 1))).x - before.x)).toBe(-40)

    await touch('touchStart', [{ x: 650, y: 300 }, { x: 750, y: 300 }])
    await touch('touchMove', [{ x: 625, y: 300 }, { x: 775, y: 300 }])
    await touch('touchEnd', [])
    await expect.poll(async () => (await boxOf(plateOf(page, 1))).width / before.width).toBeCloseTo(1.5, 1)
    await context.close()
  })
})

test.describe('SPEC-017 들어가고 나오기 — 바뀜과 포커스', () => {
  test('들어가면 클러스터 틀의 네모에서 창 전체로 커지고, 나오면 줄어든 뒤 없어진다', async ({ page }) => {
    await visit(page)
    // 움직임이 시작한 그 프레임에서 보도록 누르기와 읽기를 한 번에 한다
    const clip = await enterButtonOf(page).evaluate((button: HTMLElement) => {
      const frame = button.closest('.cluster-frame')?.getBoundingClientRect()
      button.click()
      const [animation] = document.querySelector('.inside-stage')?.getAnimations() ?? []
      const from = animation?.effect instanceof KeyframeEffect ? String(animation.effect.getKeyframes()[0].clipPath) : ''
      return { from: from.match(/[\d.]+(?=px)/g)?.map(Number) ?? [], frame: frame && [frame.top, innerWidth - frame.right, innerHeight - frame.bottom, frame.left] }
    })
    expect(clip.from).toHaveLength(4)
    for (const [index, side] of (clip.frame ?? []).entries()) expect(clip.from[index]).toBeCloseTo(side, 0)
    await expect.poll(() => moving(page)).toBe(0)
    await leave(page)
  })

  test('AC-6 동작 줄이기를 켜면 움직임 없이 바로 들어가고 나온다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await visit(page)
    const layers = await enterButtonOf(page).evaluate((button: HTMLElement) => {
      const stages = (): number => document.querySelectorAll('.inside-stage').length
      button.click()
      const entered = [stages(), document.querySelector('.inside-stage')?.getAnimations().length]
      Array.from(document.querySelectorAll('button')).find(({ textContent }) => textContent === '흐름으로')?.click()
      return [...entered, stages()]
    })
    expect(layers).toEqual([1, 0, 0])
  })

  test('AC-1 AC-7 키보드만으로: 블록을 고르고 E 로 들어가면 그림에, Esc 로 나오면 그 블록에 포커스가 있다. 한 번 더 Esc 는 고른 것을 푼다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, 'API 서버').focus()
    await page.keyboard.press('Enter')
    await expect(cardOf(page)).toBeVisible()
    await page.keyboard.press('e')
    await expect(insideOf(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(blockNamed(page, 'API 서버')).toBeFocused()
    await expect(cardOf(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
  })

  test('AC-7 틀의 머리에서 Tab 다음이 들어가기 단추다. Enter 로 들어갔다 나오면 그 단추에 포커스가 있다', async ({ page }) => {
    await visit(page)
    await clusterHeadOf(page).focus()
    await page.keyboard.press('Tab')
    await expect(enterButtonOf(page)).toBeFocused()
    await expect(enterButtonOf(page)).toHaveCSS('outline-style', 'solid') // 포커스 링
    await page.keyboard.press('Enter')
    await expect(insideOf(page)).toBeFocused()
    await page.keyboard.press('e')
    await expect(enterButtonOf(page)).toBeFocused()
  })
})

test.describe('SPEC-017 들어가고 나오기 — 조각', () => {
  test('AC-2 AC-19 들어가고 나와도 요약 · 놓기 · 조작 조각의 자리와 크기가 그대로이고, 경로의 문서 이름이 잘리지 않는다', async ({ page }) => {
    await visit(page)
    const boxes = () => Promise.all(['요약', '놓기', '조작'].map(async (name) => boxOf(pieceOf(page, name))))
    const before = await boxes()
    await enter(page)
    expect(await boxes()).toEqual(before)
    const path = page.getByRole('navigation', { name: '지금 있는 곳' })
    await expect(path.getByText('EKS 클러스터')).toBeVisible()
    expect(await path.getByText('자동 확장하는 API').evaluate((text) => text.scrollWidth <= text.clientWidth)).toBe(true)
    expect((await boxOf(pieceOf(page, '문서'))).width).toBeLessThanOrEqual(360)
  })

  test('글자가 다 붙은 머리("노드 최대")에서도 들어가기 단추가 틀 안에 있다', async ({ page }) => {
    await visit(page)
    await clusterHeadOf(page).click()
    await cardOf(page).getByRole('button', { name: '노드 확장' }).click()
    const max = cardOf(page).getByRole('textbox', { name: '노드 최대' })
    await max.fill('2')
    await max.press('Enter')
    await page.getByRole('radio', { name: '16배' }).check()
    await page.clock.runFor(5200)
    await expect(clusterHeadOf(page)).toHaveAccessibleName(/뜨는 중 1, 노드 최대/)
    expectWithin(await boxOf(canvasOf(page).getByTestId('cluster-frame')), await boxOf(enterButtonOf(page)), '들어가기')
  })

  test('기다리던 파드가 노드가 뜨면 그 위에 놓인다: 안에서도 계산이 이어진다', async ({ page }) => {
    await visit(page)
    await enter(page)
    await runUntilPending(page)
    const pods = await podsOf(page).count()
    await page.clock.runFor(6000)
    await expect(tethersOf(page)).toHaveCount(0)
    await expect(plateOf(page, 3)).toHaveAttribute('data-ready', 'true')
    expect(await podsOf(page).count()).toBeGreaterThanOrEqual(pods)
  })
})
