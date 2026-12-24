import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, cardOf, emptyFloorPoint, innerAreaOf, menuOf, nameButtonOf, opened, openFromMenu, openGraph, openTwoRows, paletteButton, shownBlocksOf, trafficSheetOf, type Box } from './docPage'

// SPEC-014 "가려지지 않게"(#305) 가운데 실제 배치가 있어야 확인되는 것: 처음 자리와 전체 보기가 안쪽 영역에 드는지, 카드에 가려지는 블록을
// 고르면 캔버스가 밀리는지, 놓는 자리, ＋ 의 종류 판과 올리면 뜨는 정보가 조각에 가려지지 않는지. 네모의 계산은 src/canvas/innerArea.test.ts · viewport.test.ts

const FIRST_NAME = '큐로 나눈 비동기 작업' // 처음에 열려 있는 것
const EXAMPLES = [FIRST_NAME, 'API 서버 + DB', '캐시를 둔 API', '자동 확장하는 API', '쉬다가 깨어나는 워커', '노드를 나눠 쓰는 API 와 워커', '메모리가 먼저 차는 워커']
const BLOCK_W = 116 // --block-w
const GRID = 20

type Point = { x: number; y: number }

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function expectWithin(outer: Box, inner: Box, what: string): void {
  expect(inner.x, what).toBeGreaterThanOrEqual(outer.x)
  expect(inner.y, what).toBeGreaterThanOrEqual(outer.y)
  expect(inner.x + inner.width, what).toBeLessThanOrEqual(outer.x + outer.width)
  expect(inner.y + inner.height, what).toBeLessThanOrEqual(outer.y + outer.height)
}

// 블록과 그 아래 이름표
async function partsOf(page: Page, name: string): Promise<Box[]> {
  const block = blockNamed(page, name)
  return [await boxOf(block), await boxOf(block.getByText(name, { exact: true }))]
}

async function expectAllWithin(page: Page, area: Box): Promise<void> {
  await expect(async () => {
    const labels = await (await shownBlocksOf(page)).evaluateAll((blocks) => blocks.map((block) => block.getAttribute('aria-label') ?? ''))
    expect(labels.length).toBeGreaterThan(0)
    for (const label of labels) {
      const name = label.split(',')[0]
      for (const part of await partsOf(page, name)) expectWithin(area, part, name)
    }
  }).toPass({ timeout: 5000 })
}

async function visit(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

async function drag(page: Page, from: Point, by: Point): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
  // 캔버스를 밀고 놓으면 React Flow(d3-drag)가 이어 오는 click 하나를 삼키는 처리기를 타이머 0 까지 둔다. 브라우저는 입력을 타이머보다
  // 먼저 돌려서, 쉬지 않고 이어 누른 Enter 의 click 까지 삼켜진다. 그 타이머가 지난 뒤에 돌아간다
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const plusOf = (page: Page): Locator => canvasOf(page).getByRole('button', { name: '이어 놓기' })
const pickerOf = (page: Page): Locator => page.getByRole('group', { name: '이어 놓을 종류' })

// 종류 판의 단추마다 그 가운데에서 맨 위에 있는 것이 판인가
async function expectPickerOnTop(page: Page): Promise<void> {
  for (const button of await pickerOf(page).getByRole('button').all()) {
    const onTop = await button.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return element.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    })
    expect(onTop, (await button.textContent()) ?? '').toBe(true)
  }
}

test.describe('SPEC-014 가려지지 않게 — 처음 자리와 전체 보기', () => {
  for (const name of EXAMPLES) {
    test(`AC-9 "${name}"를 열면 모든 블록과 이름표가 안쪽 영역에 든다(1280×720)`, async ({ page }) => {
      await visit(page)
      if (name !== FIRST_NAME) await openFromMenu(page, name)
      await expect(nameButtonOf(page)).toHaveAccessibleName(name)
      await expectAllWithin(page, innerAreaOf(page))
    })
  }

  for (const width of [1024, 760]) {
    test(`창 폭 ${width} 의 처음 화면에서도 모든 블록이 안쪽 영역에 든다`, async ({ page }) => {
      await visit(page, width)
      await expectAllWithin(page, innerAreaOf(page))
    })
  }

  test('AC-10 밀고 확대한 뒤 "전체 보기"를 누르거나 F 를 누르면 모든 블록이 안쪽 영역에 든다. 그래프를 펼쳤으면 그 위에 든다', async ({ page }) => {
    await visit(page)
    const away = async (): Promise<void> => {
      const floor = await emptyFloorPoint(page)
      await page.mouse.move(floor.x, floor.y)
      await page.mouse.wheel(0, -300)
      await drag(page, floor, { x: 300, y: 260 })
      await expect.poll(async () => (await boxOf(blockNamed(page, 'DB'))).x).toBeGreaterThan(1188)
    }
    await away()
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expectAllWithin(page, innerAreaOf(page))

    await away()
    await openGraph(page)
    await page.keyboard.press('f')
    const inner = innerAreaOf(page, { graph: true })
    await expectAllWithin(page, inner)
    // 토큰으로 구한 아래 끝이 그려진 판의 바로 위 틈(--piece-gap)과 같다. 접으면 조작 조각의 위다
    const topOf = async (name: string): Promise<number> => (await boxOf(page.getByRole('region', { name, exact: true }))).y
    expect(inner.y + inner.height).toBeCloseTo((await topOf('그래프')) - 12, 0)
    const folded = innerAreaOf(page)
    expect(folded.y + folded.height).toBeCloseTo((await topOf('조작')) - 12, 0)
  })
})

test.describe('SPEC-014 가려지지 않게 — 카드에 가려지는 블록', () => {
  test('AC-11 카드에 가려지는 블록을 고르면 캔버스가 밀려 블록과 이름표가 카드 밖에 다 보인다. 배율은 그대로고 풀어도 되돌아가지 않는다', async ({ page }) => {
    await visit(page)
    const before = await boxOf(blockNamed(page, '사용자'))
    expect(before.x).toBeLessThan(304)

    await blockNamed(page, '사용자').click()

    await expect(async () => {
      for (const part of await partsOf(page, '사용자')) {
        expect(overlaps(part, await boxOf(cardOf(page)))).toBe(false)
        expectWithin(innerAreaOf(page, { card: true }), part, '사용자')
      }
    }).toPass()
    const after = await boxOf(blockNamed(page, '사용자'))
    expect(after.width).toBeCloseTo(before.width, 3)

    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    expect(await boxOf(blockNamed(page, '사용자'))).toEqual(after)
  })

  test('AC-11 키보드로 골라도 밀리고, 포커스는 블록에 남는다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, '사용자').focus()
    await page.keyboard.press('Enter')

    await expect.poll(async () => (await boxOf(blockNamed(page, '사용자'))).x).toBeGreaterThanOrEqual(316)
    await expect(blockNamed(page, '사용자')).toBeFocused()
  })

  test('AC-12 카드에 가려지지 않는 블록을 고르면 캔버스가 밀리지 않는다', async ({ page }) => {
    await visit(page)
    const before = await boxOf(blockNamed(page, '사용자'))
    for (const name of ['ALB', 'API 서버', 'DB']) {
      await blockNamed(page, name).click()
      await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      await expect(cardOf(page)).toBeVisible()
      expect(await boxOf(blockNamed(page, '사용자')), name).toEqual(before)
    }
  })

  test('고르지 않은 블록을 카드 자리에서 끄는 동안에는 캔버스가 가만히 있고, 놓은 뒤에 밀린다', async ({ page }) => {
    await visit(page)
    await openTwoRows(page)
    const user = await boxOf(blockNamed(page, '사용자'))
    const db = await boxOf(blockNamed(page, 'DB'))
    const from = centerOf(user)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 20, from.y + 100, { steps: 5 })
    await expect(cardOf(page)).toBeVisible()
    await expect.poll(async () => (await boxOf(blockNamed(page, '사용자'))).y).toBeGreaterThanOrEqual(user.y + 80)
    expect(await boxOf(blockNamed(page, 'DB'))).toEqual(db)

    await page.mouse.up()
    await expect.poll(async () => (await boxOf(blockNamed(page, '사용자'))).x).toBeGreaterThanOrEqual(316)
  })
})

test.describe('SPEC-014 가려지지 않게 — 놓기', () => {
  for (const graph of [false, true]) {
    test(`AC-13 종류를 누르면 새 요소가 안쪽 영역의 가운데에 놓인다${graph ? '(그래프를 펼쳤으면 그 위의 가운데)' : ''}`, async ({ page }) => {
      await visit(page)
      if (graph) await openGraph(page)
      // 가운데를 빈 바닥으로 둔다(겹치면 비켜 놓인다)
      const floor = await emptyFloorPoint(page)
      const before = await boxOf(blockNamed(page, 'DB'))
      await drag(page, floor, { x: 0, y: 420 })
      await expect.poll(async () => (await boxOf(blockNamed(page, 'DB'))).y).toBeCloseTo(before.y + 420, 0)

      await paletteButton(page, '캐시').click()

      await expect(blockNamed(page, 'ElastiCache')).toHaveAccessibleName(/, 고름$/)
      const placed = await boxOf(blockNamed(page, 'ElastiCache'))
      const middle = centerOf(innerAreaOf(page, { graph }))
      const slack = (GRID / 2) * (placed.width / BLOCK_W) + 1
      expect(Math.abs(centerOf(placed).x - middle.x)).toBeLessThanOrEqual(slack)
      expect(Math.abs(centerOf(placed).y - middle.y)).toBeLessThanOrEqual(slack)
    })
  }

  test('숫자 키로 오른쪽 끝까지 이어 놓아도 새 요소가 놓기 조각이나 카드에 가려지지 않는다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, 'ALB').click()
    for (const name of ['EKS', 'EKS 2', 'EKS 3', 'EKS 4']) {
      await page.keyboard.press('3')
      await expect(blockNamed(page, name)).toBeFocused()
      await expect(async () => {
        for (const part of await partsOf(page, name)) expectWithin(innerAreaOf(page, { card: true }), part, name)
      }).toPass()
    }
  })

  test('카드가 뜰 자리에 끌어다 놓은 요소는 놓은 뒤 카드 밖으로 나온다', async ({ page }) => {
    await visit(page)
    const count = await blocksOf(page).count()
    const button = centerOf(await boxOf(paletteButton(page, '캐시')))
    await drag(page, button, { x: 150 - button.x, y: 480 - button.y })
    await expect(blocksOf(page)).toHaveCount(count + 1)
    await expect.poll(async () => (await boxOf(blockNamed(page, 'ElastiCache'))).x).toBeGreaterThanOrEqual(316)
  })
})

test.describe('SPEC-014 가려지지 않게 — ＋ 의 종류 판과 올리면 뜨는 정보', () => {
  test('오른쪽 끝과 아래 끝에서 ＋ 의 종류 판이 안쪽 영역 안으로 뒤집히고 조각보다 위에 보인다', async ({ page }) => {
    await visit(page)
    await openTwoRows(page)
    const api = await boxOf(blockNamed(page, 'API 서버'))
    // 뒤집지 않은 판이 창에는 들지만 놓기 조각과 조작 조각에는 닿는 자리
    await drag(page, await emptyFloorPoint(page), { x: 1060 - (api.x + api.width), y: 500 - (api.y + api.height) })
    await expect.poll(async () => Math.abs((await boxOf(blockNamed(page, 'API 서버'))).x + api.width - 1060)).toBeLessThan(2)
    await blockNamed(page, 'API 서버').click({ position: { x: 30, y: 30 } })
    await plusOf(page).click()

    const [picker, plus] = [await boxOf(pickerOf(page)), await boxOf(plusOf(page))]
    expect(picker.x + picker.width).toBeLessThanOrEqual(1188)
    expect(picker.y + picker.height).toBeLessThan(plus.y)
    await expectPickerOnTop(page)
    await pickerOf(page).getByRole('button', { name: '큐' }).click()
    await expect(blockNamed(page, 'SQS')).toHaveAccessibleName(/, 고름$/)
  })

  for (const [where, x, y] of [
    ['오른쪽 아래 구석', 1170, 610],
    ['놓기 조각 옆', 1170, 400],
    ['조작 조각 위', 700, 610],
  ] as const) {
    test(`${where}의 블록에서 펼친 종류 판이 그 블록과 이름표를 덮지 않는다`, async ({ page }) => {
      await visit(page)
      const api = await boxOf(blockNamed(page, 'API 서버'))
      await drag(page, await emptyFloorPoint(page), { x: x - (api.x + api.width), y: y - (api.y + api.height) })
      await expect.poll(async () => Math.abs((await boxOf(blockNamed(page, 'API 서버'))).x + api.width - x)).toBeLessThan(2)
      await blockNamed(page, 'API 서버').click({ position: { x: 30, y: 30 } })
      await plusOf(page).click()

      const [picker, block] = [await boxOf(pickerOf(page)), await boxOf(blockNamed(page, 'API 서버'))]
      // ＋ 는 블록의 모서리에 걸쳐 있어 판의 끝이 블록의 안쪽 여백까지는 온다. 안의 그림과 숫자는 덮지 않는다
      expect(overlaps(picker, { x: block.x + 10, y: block.y + 10, width: block.width - 20, height: block.height - 20 })).toBe(false)
      expectWithin(innerAreaOf(page, { card: true }), picker, '종류 판')
      await expectPickerOnTop(page)
    })
  }

  test('＋ 가 조각 밑에 들어가 있어도 키보드로 펼친 판은 조각보다 위에 보이고, 캔버스를 확대하면 판이 ＋ 를 따라간다', async ({ page }) => {
    await visit(page)
    const api = await boxOf(blockNamed(page, 'API 서버'))
    await drag(page, await emptyFloorPoint(page), { x: 1240 - (api.x + api.width), y: 0 })
    await expect.poll(async () => Math.abs((await boxOf(blockNamed(page, 'API 서버'))).x + api.width - 1240)).toBeLessThan(2)
    await blockNamed(page, 'API 서버').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(plusOf(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(pickerOf(page).getByRole('button').first()).toBeFocused()
    await expectPickerOnTop(page)

    const before = await boxOf(pickerOf(page))
    await page.mouse.move(400, 100)
    await page.mouse.wheel(0, 300)
    await expect.poll(async () => (await boxOf(pickerOf(page))).width).toBeLessThan(before.width - 5)
    const zoom = (await boxOf(blockNamed(page, 'API 서버'))).width / BLOCK_W
    expect((await boxOf(pickerOf(page))).width).toBeCloseTo((before.width * zoom * BLOCK_W) / api.width, 0)
  })

  test('Tab 의 차례는 ＋ → 판의 종류 → ＋ 의 다음 블록이고, 판의 첫 종류에서 Shift + Tab 이면 ＋ 로 돌아간다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, '큐').click()
    await plusOf(page).click()
    const kinds = pickerOf(page).getByRole('button')
    await expect(kinds.first()).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(plusOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(kinds.first()).toBeFocused()
    for (let index = 1; index < (await kinds.count()); index += 1) await page.keyboard.press('Tab')
    await expect(kinds.last()).toBeFocused()

    await page.keyboard.press('Tab')
    await expect(pickerOf(page).locator(':focus')).toHaveCount(0)
    await expect(canvasOf(page).locator(':focus')).toHaveCount(1)
    await expect(plusOf(page)).not.toBeFocused()
  })

  test('올리면 뜨는 정보가 놓기 조각과 카드 위로 뜨지 않는다', async ({ page }) => {
    await visit(page)
    const tip = page.getByRole('tooltip')
    // 포인터의 오른쪽에 두면 창에는 들지만 놓기 조각에 닿는 자리: 970 + 16 + 232 = 1218
    const db = centerOf(await boxOf(blockNamed(page, 'DB')))
    await drag(page, await emptyFloorPoint(page), { x: 970 - db.x, y: 0 })
    await expect.poll(async () => Math.abs(centerOf(await boxOf(blockNamed(page, 'DB'))).x - 970)).toBeLessThan(2)
    await page.mouse.move(970, db.y)
    await expect(tip).toContainText('DB · RDS 작게')
    expectWithin(innerAreaOf(page), await boxOf(tip), 'DB 의 정보')

    // 카드가 뜬 뒤에는 카드의 오른쪽에서만
    await blockNamed(page, 'ALB').click()
    await expect(tip).toContainText('로드 밸런서 · ALB')
    await expect(async () => expectWithin(innerAreaOf(page, { card: true }), await boxOf(tip), 'ALB 의 정보')).toPass()
  })
  test('트래픽 판 · 비용 내역 · 이름 메뉴를 연 채 블록에 올리면 뜨는 정보가 그것과 겹치지 않는다', async ({ page }) => {
    await visit(page)
    await openFromMenu(page, '자동 확장하는 API')
    const tip = page.getByRole('tooltip')
    const opened = [
      { button: page.getByRole('button', { name: '모양 · 길이' }), part: trafficSheetOf(page) },
      { button: page.getByRole('button', { name: /^비용 시간당/ }), part: page.getByRole('group', { name: '비용 내역' }) },
      { button: nameButtonOf(page), part: menuOf(page) },
    ]
    for (const { button, part } of opened) {
      await button.click()
      await expect(part).toBeVisible()
      const partBox = await boxOf(part)
      let seen = 0
      for (const name of ['사용자', 'ALB', 'API 서버', 'DB']) {
        const block = await boxOf(blockNamed(page, name))
        const { x, y } = centerOf(block)
        if (overlaps(partBox, { x, y, width: 1, height: 1 })) continue // 판에 가려진 블록에는 올릴 수 없다
        await page.mouse.move(x, y)
        await expect(tip).toContainText(name)
        const box = await boxOf(tip)
        expect(overlaps(box, partBox), name).toBe(false)
        expectWithin({ x: 0, y: 0, width: 1280, height: 720 }, box, name)
        seen += 1
      }
      expect(seen).toBeGreaterThan(0)
      await page.keyboard.press('Escape')
      await expect(part).toHaveCount(0)
    }
  })
})

test.describe('SPEC-014 고른 직후의 키', () => {
  test('블록을 고르는 동안 블록이 한 번도 숨지 않아, 고르자마자 누른 키가 사라지지 않는다', async ({ page }) => {
    await visit(page)
    // 숨은 적이 있는지 적는다: 블록을 감싼 것의 style 이 바뀔 때마다 본다(React Flow 가 visibility 를 여기에 적는다)
    const hiddenCount = await page.evaluateHandle(() => {
      const seen = { count: 0 }
      const watch = new MutationObserver((records) => {
        for (const { target } of records) if (target instanceof HTMLElement && target.matches('.react-flow__node') && target.style.visibility === 'hidden') seen.count += 1
      })
      watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] })
      return seen
    })
    for (const name of ['API 서버', 'ALB', '큐', 'DB']) {
      await blockNamed(page, name).focus()
      // 기다리지 않고 잇달아: 고르기 → 한 칸 옮기기 → 되돌리기
      const before = await boxOf(blockNamed(page, name))
      await page.keyboard.press('Enter')
      await page.keyboard.press('ArrowDown')
      await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      await expect.poll(async () => (await boxOf(blockNamed(page, name))).y).toBeGreaterThan(before.y + 5)
      await expect(blockNamed(page, name)).toBeFocused()
      await page.keyboard.press('Escape')
    }
    expect(await hiddenCount.evaluate(({ count }) => count)).toBe(0)
  })

  test('고르자마자 Tab 을 누르면 ＋ 로 가고 Enter 로 종류 판이 열린다(숨은 ＋ 를 건너뛰지 않는다)', async ({ page }) => {
    await visit(page)
    for (let count = 0; count < 10; count += 1) {
      await blockNamed(page, 'API 서버').focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      await expect(plusOf(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(pickerOf(page).getByRole('button').first()).toBeFocused()
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(cardOf(page)).toHaveCount(0)
    }
  })
})
