import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, type Box, boxOf, canvasOf, emptyFloorPoint, opened } from './docPage'

// SPEC-009 여럿 고르기(#186) 가운데 실제 배치·포인터가 있어야 확인되는 것: Shift + 끌기의 네모, Shift 없는 끌기의 화면 밀기,
// 빈 곳 누르기, 이름 칸의 ⌘A. 고르고 빼는 규칙과 그동안의 패널·그래프는 src/AppMultiSelect.test.tsx

type Point = { x: number; y: number }

// 고르는 네모. React Flow 가 그리는 장식이라 역할도 이름도 없다(PLAYBOOK "요소 찾기"의 예외)
function selectBoxOf(page: Page): Locator {
  return canvasOf(page).locator('.react-flow__selection')
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function lineNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

// 고른 블록·연결의 이름(이름 끝이 ", 고름"). 고른 것이 바뀐 직후 React Flow 가 블록을 잠깐 숨겨 expect.poll 로 본다
async function selectedNames(page: Page): Promise<string[]> {
  const items = canvasOf(page).getByRole('group', { name: /, 고름$/ }).or(canvasOf(page).getByRole('img', { name: /, 고름$/ }))
  const labels = await items.evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-label') ?? ''))
  return labels.map((label) => label.split(',')[0]).sort()
}

async function expectSelected(page: Page, names: readonly string[]): Promise<void> {
  await expect.poll(() => selectedNames(page)).toEqual([...names].sort())
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// 빈 곳에서 윗줄의 오른쪽 두 블록(캐시 · DB)에 걸치고 API 서버에는 닿지 않는 데까지. 왼쪽 블록들은 고르면 뜨는 카드에 가려진다(SPEC-014)
async function boxOverLastTwo(page: Page): Promise<{ from: Point; to: Point }> {
  const cache = await boxOf(blockNamed(page, '캐시'))
  const db = await boxOf(blockNamed(page, 'DB'))
  // 블록의 가운데까지만 덮는다(조금이라도 걸치면 고른다)
  return { from: { x: cache.x - 10, y: cache.y - 40 }, to: centerOf(db) }
}

async function dragOver(page: Page, { from, to }: { from: Point; to: Point }, steps = 8): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps })
}

async function clickFloor(page: Page): Promise<void> {
  const floor = await emptyFloorPoint(page)
  await page.mouse.click(floor.x, floor.y)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-009 여럿 고르기 — 네모', () => {
  test('AC-9 빈 곳에서 Shift 를 누른 채 끌면 네모가 포인터까지 그려지고, 놓으면 걸친 요소만 고른 것에 더해진다. 연결은 고르지 않는다', async ({ page }) => {
    await blockNamed(page, '큐').click()
    const before = await boxOf(blockNamed(page, '캐시'))
    const drag = await boxOverLastTwo(page)

    await page.keyboard.down('Shift')
    await dragOver(page, drag)
    const box = await boxOf(selectBoxOf(page))
    expect(Math.abs(box.x - drag.from.x)).toBeLessThan(2)
    expect(Math.abs(box.y - drag.from.y)).toBeLessThan(2)
    expect(Math.abs(box.x + box.width - drag.to.x)).toBeLessThan(2)
    expect(Math.abs(box.y + box.height - drag.to.y)).toBeLessThan(2)
    // 놓기 전에는 블록에만 보이고 고른 것(패널)은 그대로다
    await expectSelected(page, ['DB', '큐', '캐시'])
    await expect(panelOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('큐')

    await page.mouse.up()
    await page.keyboard.up('Shift')

    await expect(selectBoxOf(page)).toHaveCount(0)
    await expectSelected(page, ['DB', '큐', '캐시'])
    await expect(panelOf(page).getByRole('heading', { name: '요소 3개' })).toBeVisible()
    // 화면은 밀리지 않았고, 글자가 골라지지도 않았다
    expect(await boxOf(blockNamed(page, '캐시'))).toEqual(before)
    expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
  })

  test('AC-9 네모에서 벗어난 요소는 빠지고, 이미 고른 요소는 네모가 지나가도 고른 채다', async ({ page }) => {
    await blockNamed(page, '캐시').click()
    const drag = await boxOverLastTwo(page)
    await page.keyboard.down('Shift')
    await dragOver(page, drag)
    await expectSelected(page, ['DB', '캐시'])
    await page.mouse.move(drag.from.x + 4, drag.from.y + 4, { steps: 4 })
    await expectSelected(page, ['캐시'])

    await page.mouse.up()
    await page.keyboard.up('Shift')
    await expectSelected(page, ['캐시'])
  })

  test('네모를 그리다 Esc 를 누르면 네모가 사라지고 고른 것은 그대로다. 놓아도 그대로고, 같은 네모를 다시 그릴 수 있다', async ({ page }) => {
    await blockNamed(page, '큐').click()
    const drag = await boxOverLastTwo(page)
    await page.keyboard.down('Shift')
    await dragOver(page, drag, 1)
    await expectSelected(page, ['DB', '큐', '캐시'])

    await page.keyboard.press('Escape')
    await expect(selectBoxOf(page)).toHaveCount(0)
    await expectSelected(page, ['큐'])
    await page.mouse.move(drag.to.x + 20, drag.to.y + 20)
    await page.mouse.up()
    await expect(selectBoxOf(page)).toHaveCount(0)
    await expectSelected(page, ['큐'])

    await dragOver(page, drag, 1)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await expectSelected(page, ['DB', '큐', '캐시'])
  })

  test('끌기 전에 Shift 를 먼저 떼도, 다음에 Shift 만 누르고 움직일 때 네모가 그려지지 않는다', async ({ page }) => {
    const { from, to } = await boxOverLastTwo(page)
    await page.mouse.move(from.x, from.y)
    await page.keyboard.down('Shift')
    await page.mouse.down()
    await page.keyboard.up('Shift')
    await page.mouse.up()

    await page.keyboard.down('Shift')
    await page.mouse.move(to.x, to.y, { steps: 4 })
    await expect(selectBoxOf(page)).toHaveCount(0)
    await page.keyboard.up('Shift')
    await expectSelected(page, [])
  })

  test('Shift 를 누른 채 블록 위에서 끌면 네모가 아니다. 살짝 흔들린 누르기도 더하고 빼는 누르기 한 번이다', async ({ page }) => {
    await blockNamed(page, '큐').click()
    const at = centerOf(await boxOf(blockNamed(page, '캐시')))
    const shake = { from: at, to: { x: at.x + 3, y: at.y } }

    await page.keyboard.down('Shift')
    await dragOver(page, shake, 3)
    await expect(selectBoxOf(page)).toHaveCount(0)
    await page.mouse.up()
    await expectSelected(page, ['큐', '캐시'])
    await dragOver(page, shake, 3)
    await page.mouse.up()
    await expectSelected(page, ['큐'])
    await page.keyboard.up('Shift')
  })

  test('AC-10 Shift 없이 빈 곳을 끌면 화면이 밀리고 고른 것이 바뀌지 않는다', async ({ page }) => {
    await blockNamed(page, '큐').click()
    await blockNamed(page, 'DB').click({ modifiers: ['Shift'] })
    const before = await boxOf(blockNamed(page, '캐시'))
    const from = { x: before.x - 10, y: before.y - 40 }

    await dragOver(page, { from, to: { x: from.x + 60, y: from.y + 30 } })
    await expect(selectBoxOf(page)).toHaveCount(0)
    await page.mouse.up()

    // 밀기를 시작한 걸음만큼은 덜 갈 수 있어 넉넉히 본다
    await expect.poll(async () => (await boxOf(blockNamed(page, '캐시'))).x - before.x).toBeGreaterThan(40)
    await expectSelected(page, ['DB', '큐'])
  })
})

test.describe('SPEC-009 여럿 고르기 — 누르기와 키', () => {
  test('AC-8 Shift 를 누른 채 누르면 더하고 빼고, Shift 없이 누르면 그 하나다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await blockNamed(page, 'API 서버').click({ modifiers: ['Shift'] })
    await blockNamed(page, '캐시').click({ modifiers: ['Shift'] })
    await expectSelected(page, ['API 서버', 'DB', '캐시'])
    await blockNamed(page, 'API 서버').click({ modifiers: ['Shift'] })
    await expectSelected(page, ['DB', '캐시'])
    await blockNamed(page, 'DB').click()
    await expectSelected(page, ['DB'])
  })

  test('AC-11 모두 고르기로 모두 골라지고, 빈 곳 누르기와 Esc 로 모두 풀린다', async ({ page }) => {
    const count = await blocksOf(page).count()
    for (const release of [() => clickFloor(page), () => page.keyboard.press('Escape')]) {
      await page.keyboard.press('ControlOrMeta+a')
      await expect.poll(async () => (await selectedNames(page)).length).toBe(count)
      await expect(panelOf(page).getByRole('heading', { name: `요소 ${count}개` })).toBeVisible()
      await release()
      await expectSelected(page, [])
    }
    expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
  })

  test('AC-11 이름 칸에 포커스가 있으면 모두 고르기가 칸의 글자를 고른다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    const name = panelOf(page).getByRole('textbox', { name: '이름' })
    await name.focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('주문 DB')

    await expect(name).toHaveValue('주문 DB')
    await expectSelected(page, ['DB'])
  })

  test('AC-12·AC-13 포커스를 둔 블록에서 Enter 로 고르고 Shift + Enter 로 더하고 뺀다. 여럿이면 ＋ 가 없고 하나로 줄면 다시 있다', async ({ page }) => {
    await blockNamed(page, 'API 서버').focus()
    await page.keyboard.press('Enter')
    await expect(canvasOf(page).getByRole('button', { name: '이어 놓기' })).toBeVisible()
    await blockNamed(page, 'DB').focus()
    await page.keyboard.press('Shift+Enter')
    await expectSelected(page, ['API 서버', 'DB'])
    await expect(canvasOf(page).getByRole('button', { name: '이어 놓기' })).toHaveCount(0)

    await page.keyboard.press('Shift+Enter')
    await expectSelected(page, ['API 서버'])
    await expect(canvasOf(page).getByRole('button', { name: '이어 놓기' })).toBeVisible()
  })

  test('연결 선은 Shift 를 누른 채 눌러도 그 연결 하나만 고른다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await blockNamed(page, 'API 서버').click({ modifiers: ['Shift'] })
    const line = centerOf(await boxOf(lineNamed(page, '호출: 사용자에서 ALB까지').getByTestId('connection')))

    await page.keyboard.down('Shift')
    await page.mouse.click(line.x, line.y)
    await page.keyboard.up('Shift')

    await expectSelected(page, ['호출: 사용자에서 ALB까지'])
  })
})
