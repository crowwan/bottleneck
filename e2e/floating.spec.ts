import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, cardOf, clusterHeadOf, emptyFloorPoint, exportFile, importFile, menuOf, nameButtonOf, noticeOf, openGraph, opened, openFromMenu, versionButtonOf, type Box } from './docPage'

// SPEC-014 화면 틀(#304) 가운데 실제 배치가 있어야 확인되는 것: 조각 넷의 자리와 겹침, 고르기 · 그래프 여닫기에 자리가 그대로인 것,
// 조각 위의 끌기와 휠, 펼친 것이 카드 위에 뜨는 것, 폭 760 미만. 무엇이 어느 조각에 있는지는 src/AppFloating.test.tsx

const PIECES = ['문서', '요약', '놓기', '조작'] as const
const EDGE = 16 // --piece-edge
const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치를 모두 담은 아주 긴 이름의 아키텍처'

const pieceOf = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true })
const piecesOf = (page: Page): Promise<Box[]> => Promise.all(PIECES.map((name) => boxOf(pieceOf(page, name))))

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

// 멈춘다: 도는 동안에는 요약의 글자가 바뀌어 조각의 폭이 달라질 수 있다
async function pause(page: Page): Promise<void> {
  await page.getByRole('button', { name: '멈춤' }).click()
  await expect(page.getByRole('button', { name: '이어 가기', exact: true })).toBeVisible()
}

async function expectApart(page: Page, width: number, height: number): Promise<void> {
  const boxes = await piecesOf(page)
  for (const [index, box] of boxes.entries()) {
    expect(box.x, PIECES[index]).toBeGreaterThanOrEqual(EDGE)
    expect(box.y, PIECES[index]).toBeGreaterThanOrEqual(EDGE)
    expect(box.x + box.width, PIECES[index]).toBeLessThanOrEqual(width - EDGE)
    expect(box.y + box.height, PIECES[index]).toBeLessThanOrEqual(height - EDGE)
    for (const [other, next] of boxes.entries()) if (other > index) expect(overlaps(box, next), `${PIECES[index]} · ${PIECES[other]}`).toBe(false)
  }
  const [doc, summary, palette, controls] = boxes
  expect([doc.x, doc.y]).toEqual([EDGE, EDGE])
  expect([summary.x + summary.width, summary.y]).toEqual([width - EDGE, EDGE])
  expect(palette.x + palette.width).toBe(width - EDGE)
  expect(palette.y).toBeGreaterThan(summary.y + summary.height)
  expect(controls.y + controls.height).toBe(height - EDGE)
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, height])
}

test.describe('SPEC-014 화면 틀 — 넓은 화면', () => {
  for (const width of [1280, 1024, 760]) {
    test(`AC-1 AC-2 창 ${width}×720 에서 캔버스가 창 전체이고, 조각 넷이 제자리에서 겹치지 않고 창을 넘지 않는다. 이름이 길어도 그렇다`, async ({ page }) => {
      await visit(page, width, 720)
      expect(await boxOf(canvasOf(page))).toEqual({ x: 0, y: 0, width, height: 720 })
      await expectApart(page, width, 720)

      const file = await exportFile(page)
      await importFile(page, { name: 'long.json', text: JSON.stringify({ ...JSON.parse(file.text), name: LONG_NAME }) })
      await expect(nameButtonOf(page)).toHaveAccessibleName(LONG_NAME)
      await expectApart(page, width, 720)
      expect((await boxOf(pieceOf(page, '문서'))).width).toBeLessThanOrEqual(360) // --piece-doc-w
    })

    test(`"전체 보기" 단추가 창 ${width}×720 에서 조각에 가려지지 않고 눌린다`, async ({ page }) => {
      await visit(page, width, 720)
      const fit = page.getByRole('button', { name: '전체 보기' })
      const box = await boxOf(fit)
      for (const piece of await piecesOf(page)) expect(overlaps(box, piece)).toBe(false)
      await blockNamed(page, 'API 서버').click()
      await fit.click()
      await expect(blockNamed(page, 'API 서버')).toBeInViewport({ ratio: 0.99 })
    })
  }

  test('AC-5 고르거나 풀거나 그래프를 여닫아도 조각 넷의 자리와 캔버스의 크기가 그대로다', async ({ page }) => {
    await visit(page, 1280, 720)
    await pause(page)
    const before = { pieces: await piecesOf(page), canvas: await boxOf(canvasOf(page)) }
    const expectSame = async (when: string): Promise<void> => expect({ pieces: await piecesOf(page), canvas: await boxOf(canvasOf(page)) }, when).toEqual(before)

    await blockNamed(page, 'API 서버').click()
    await expect(cardOf(page)).toBeVisible()
    await expectSame('요소를 고름')
    await clusterHeadOf(page).click()
    await expect(cardOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
    await expectSame('클러스터를 고름')
    await openGraph(page)
    await expectSame('그래프를 펼침')
    await page.keyboard.press('g')
    await expectSame('그래프를 접음')
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await expectSame('풂')
  })

  test('AC-6 조각과 카드 위에서 끌거나 휠을 굴려도 캔버스의 자리와 배율이 그대로고, 빈 바닥에서는 움직인다', async ({ page }) => {
    await visit(page, 1280, 720)
    await blockNamed(page, 'DB').click()
    const before = await boxOf(blockNamed(page, 'DB'))
    // 단추를 누르지 않게 조각의 안쪽 여백에서 끈다
    const boxes = [...(await piecesOf(page)), await boxOf(cardOf(page))]
    for (const box of boxes) {
      const from = { x: box.x + 5, y: box.y + box.height - 3 }
      await page.mouse.move(from.x, from.y)
      await page.mouse.wheel(0, -400)
      await page.mouse.down()
      await page.mouse.move(from.x + 60, from.y - 40, { steps: 6 })
      await page.mouse.up()
    }
    expect(await boxOf(blockNamed(page, 'DB'))).toEqual(before)

    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await page.mouse.wheel(0, 400)
    await expect.poll(async () => (await boxOf(blockNamed(page, 'DB'))).width).toBeLessThan(before.width)
  })

  test('이름 메뉴는 카드 위에, 비용 내역은 놓기 조각 위에 뜨고, 버전 창은 그보다 위다', async ({ page }) => {
    await visit(page, 760, 720)
    await blockNamed(page, 'API 서버').click()
    const card = await boxOf(cardOf(page))
    // 카드와 겹친 네모의 가운데에서 맨 위에 있는 것이 이것인가
    const isAbove = async (layer: Locator): Promise<boolean> => {
      const box = await boxOf(layer)
      expect(overlaps(box, card)).toBe(true)
      const x = (Math.max(box.x, card.x) + Math.min(box.x + box.width, card.x + card.width)) / 2
      const y = (Math.max(box.y, card.y) + Math.min(box.y + box.height, card.y + card.height)) / 2
      return layer.evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x, y })
    }

    await nameButtonOf(page).click()
    expect(await isAbove(menuOf(page))).toBe(true)
    await page.keyboard.press('Escape')

    // 비용 내역은 오른쪽 위에 떠서 가장 좁은 이 폭에서도 카드에 닿지 않는다
    await page.getByRole('button', { name: /^비용 시간당/ }).click()
    const breakdown = page.getByRole('group', { name: '비용 내역' })
    await expect(breakdown).toBeVisible()
    const kind = await boxOf(page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name: '컴퓨트' }))
    expect(await breakdown.evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x: kind.x + 10, y: kind.y + 10 })).toBe(true)
    await page.keyboard.press('Escape')

    await versionButtonOf(page).click()
    expect(await isAbove(page.getByRole('dialog', { name: '새로운 기능' }))).toBe(true)
  })

  for (const width of [1280, 760]) {
    test(`알림 한 줄이 창 폭 ${width} 에서 조작 조각과 그래프 띠의 위에, 어느 것도 가리지 않고 뜬다`, async ({ page }) => {
      await visit(page, width, 720)
      await openGraph(page)
      await openFromMenu(page, 'API 서버 + DB')
      await expect(noticeOf(page)).toHaveText('API 서버 + DB 열림')
      const notice = await boxOf(noticeOf(page))
      const strip = await boxOf(pieceOf(page, '그래프'))
      expect(notice.y + notice.height).toBeLessThanOrEqual(strip.y)
      expect(overlaps(notice, await boxOf(page.getByRole('button', { name: '전체 보기' })))).toBe(false)
    })
  }

  test('카드는 그래프 띠와 조작 조각의 위까지만 자라고, 낮은 창에서는 240 을 지키며 그 위로 겹친다', async ({ page }) => {
    await visit(page, 1280, 720)
    await blockNamed(page, 'API 서버').click()
    const bottomOf = async (locator: Locator): Promise<number> => (await boxOf(locator)).y + (await boxOf(locator)).height
    expect(await bottomOf(cardOf(page))).toBeLessThan((await boxOf(pieceOf(page, '그래프'))).y)
    await openGraph(page)
    expect(await bottomOf(cardOf(page))).toBeLessThan((await boxOf(pieceOf(page, '그래프'))).y)

    await page.setViewportSize({ width: 1280, height: 480 })
    await expect.poll(async () => (await boxOf(cardOf(page))).height).toBe(240)
    const card = await boxOf(cardOf(page))
    const strip = await boxOf(pieceOf(page, '그래프'))
    expect(overlaps(card, strip)).toBe(true)
    // 겹친 곳에서 카드가 위다(띠의 접는 단추도 올라오지 않는다)
    expect(await cardOf(page).evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x: strip.x + 20, y: Math.max(strip.y, card.y) + 12 })).toBe(true)
  })
})

test.describe('SPEC-014 화면 틀 — 좁은 화면', () => {
  test('AC-8 폭 759 에서는 위 줄 · 캔버스 · 그래프 띠 · 조작 줄이 창의 폭 그대로 위에서부터 이어지고 조각이 없다', async ({ page }) => {
    await visit(page, 759, 720)
    for (const name of [...PIECES, '고른 것']) await expect(pieceOf(page, name)).toHaveCount(0)
    const rows = await Promise.all([page.getByRole('banner'), canvasOf(page), pieceOf(page, '그래프'), page.getByRole('contentinfo')].map(boxOf))
    let bottom = 0
    for (const row of rows) {
      expect([row.x, row.width]).toEqual([0, 759])
      expect(row.y).toBeCloseTo(bottom, 0)
      bottom = row.y + row.height
    }
    expect(bottom).toBeCloseTo(720, 0)
  })
})
