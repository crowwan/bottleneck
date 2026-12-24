import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, enterButtonOf, openFromMenu, opened, type Box } from './docPage'

// SPEC-010 캔버스의 틀(#230) 가운데 실제 배치·포인터·키보드가 있어야 확인되는 것: 틀이 블록과 이름표를 감싸는지, 끌기를 따라오는지,
// 안쪽에서 밀기와 네모 고르기, Tab 의 차례, 전체 보기와 좁은 화면. 머리의 글자와 막힌 키는 src/AppClusterFrame.test.tsx

type Point = { x: number; y: number }

// Deployment 가 둘인 예시(API 서버 · 워커)
const TWO_DEPLOYMENTS = '쉬다가 깨어나는 워커'

// 틀은 역할도 이름도 없는 그림이다(PLAYBOOK "요소 찾기"의 예외)
function frameOf(page: Page): Locator {
  return canvasOf(page).getByTestId('cluster-frame')
}

function headOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: /^EKS 클러스터/ })
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function contains(outer: Box, inner: Box, slack = 0): boolean {
  return (
    inner.x >= outer.x - slack &&
    inner.y >= outer.y - slack &&
    inner.x + inner.width <= outer.x + outer.width + slack &&
    inner.y + inner.height <= outer.y + outer.height + slack
  )
}

// Deployment 의 블록과 이름표가 모두 틀 안에 있고, 머리와 겹치지 않는다
async function expectWrapped(page: Page, names: readonly string[]): Promise<void> {
  await expect(async () => {
    const frame = await boxOf(frameOf(page))
    const head = await boxOf(headOf(page))
    for (const name of names) {
      const block = await boxOf(blockNamed(page, name))
      expect(contains(frame, block), name).toBe(true)
      expect(contains(frame, await boxOf(blockNamed(page, name).getByText(name, { exact: true }))), `${name} 이름표`).toBe(true)
      expect(head.y + head.height, name).toBeLessThanOrEqual(block.y)
    }
    expect(contains(frame, head), '머리').toBe(true)
  }).toPass({ timeout: 5000 })
}

async function drag(page: Page, from: Point, by: Point): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
}

// 틀 안의 빈 점: 선 바로 안쪽, 머리 아래
async function emptyInside(page: Page): Promise<Point> {
  const frame = await boxOf(frameOf(page))
  return { x: frame.x + 6, y: frame.y + frame.height - 6 }
}

async function openTwo(page: Page): Promise<void> {
  await openFromMenu(page, TWO_DEPLOYMENTS)
  await expect(blockNamed(page, '워커')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-010 캔버스의 틀', () => {
  test('AC-14 틀이 Deployment 블록 둘을 이름표까지 감싸고, 블록 뒤에 있어 블록이 그대로 눌린다', async ({ page }) => {
    await openTwo(page)
    await expectWrapped(page, ['API 서버', '워커'])

    // 같은 층(뷰포트)의 블록·연결 선은 z-index 가 0 이상이다
    expect(await frameOf(page).evaluate((frame) => Number(getComputedStyle(frame).zIndex))).toBeLessThan(0)
    await blockNamed(page, '워커').click()
    await expect(panelOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('워커')
  })

  test('AC-14 이름을 아주 길게 바꿔도 이름표가 틀 안에 있다', async ({ page }) => {
    for (const name of ['주문과 결제와 배송을 모두 맡는 아주 긴 이름의 서버', 'WMWM ORDER AND PAYMENT GATEWAY SERVICE']) {
      await blockNamed(page, 'API 서버').or(blockNamed(page, '주문과 결제와 배송을 모두 맡는 아주 긴 이름의 서버')).click()
      const field = panelOf(page).getByRole('textbox', { name: '이름' })
      await field.fill(name)
      await field.press('Enter')
      await expectWrapped(page, [name])
    }
  })

  test('AC-15 블록을 끄는 동안 틀이 따라 커지고, 안으로 되돌리면 줄어든다', async ({ page }) => {
    await openTwo(page)
    await expectWrapped(page, ['API 서버', '워커'])
    const before = await boxOf(frameOf(page))
    const block = await boxOf(blockNamed(page, '워커'))
    const at = { x: block.x + block.width / 2, y: block.y + block.height / 2 }

    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await page.mouse.move(at.x, at.y + 80, { steps: 8 })
    // 놓기 전에 이미 따라온다
    await expect.poll(async () => (await boxOf(frameOf(page))).height).toBeGreaterThan(before.height + 40)
    await expectWrapped(page, ['API 서버', '워커'])
    const grown = await boxOf(frameOf(page))
    await page.mouse.move(at.x, at.y + 20, { steps: 8 }) // 한 칸은 남겨 되돌릴 것이 생긴다
    await page.mouse.up()

    await expect.poll(async () => (await boxOf(frameOf(page))).height).toBeLessThan(grown.height - 40)
    // 틀은 저장하지 않고 블록에서 구한다: 되돌리면 처음 크기 그대로다
    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect.poll(async () => await boxOf(frameOf(page))).toEqual(before)
  })

  test('AC-17 Tab 으로 블록들보다 먼저 머리에 닿고, Enter·Space 로 고르고 Esc·빈 곳 누르기로 풀린다', async ({ page }) => {
    // 머리 다음은 들어가기 단추(SPEC-017)와 영역 띠(SPEC-016), 그다음이 블록들이다
    await headOf(page).focus()
    await page.keyboard.press('Tab')
    await expect(enterButtonOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(canvasOf(page).getByRole('button', { name: /^가용 영역마다의 노드/ })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(blockNamed(page, '사용자')).toBeFocused()
    for (let back = 0; back < 3; back += 1) await page.keyboard.press('Shift+Tab')
    await expect(headOf(page)).toBeFocused()

    const time = page.getByRole('button', { name: '멈춤' })
    for (const key of ['Enter', 'Space']) {
      await page.keyboard.press(key)
      await expect(headOf(page)).toHaveAccessibleName(/, 고름$/)
      await expect(panelOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(headOf(page)).not.toHaveAccessibleName(/고름/)
    }
    // 머리에서 누른 Space 는 멈춤이 아니다
    await expect(time).toBeVisible()

    await headOf(page).click()
    await expect(headOf(page)).toHaveAccessibleName(/, 고름$/)
    const inside = await emptyInside(page)
    await page.mouse.click(inside.x, inside.y)
    await expect(headOf(page)).not.toHaveAccessibleName(/고름/)
  })

  test('AC-18 틀의 안쪽 빈 곳을 끌면 화면이 밀리고 틀도 같이 움직인다. 머리에서 끌면 밀리지 않는다', async ({ page }) => {
    await openTwo(page)
    const before = await boxOf(blockNamed(page, 'API 서버'))
    const frame = await boxOf(frameOf(page))

    await drag(page, await emptyInside(page), { x: 60, y: -40 })

    await expect(async () => {
      const after = await boxOf(blockNamed(page, 'API 서버'))
      expect([after.x - before.x, after.y - before.y].map(Math.round)).toEqual([60, -40])
      const moved = await boxOf(frameOf(page))
      expect([moved.x - frame.x, moved.y - frame.y].map(Math.round)).toEqual([60, -40])
    }).toPass()

    const still = await boxOf(blockNamed(page, 'API 서버'))
    const head = await boxOf(headOf(page))
    await drag(page, { x: head.x + 20, y: head.y + head.height / 2 }, { x: 50, y: 50 })
    expect(await boxOf(blockNamed(page, 'API 서버'))).toEqual(still)
  })

  test('AC-18 틀의 안쪽에서 Shift 를 누른 채 끌면 네모로 고른다', async ({ page }) => {
    await openTwo(page)
    const start = await emptyInside(page)
    const worker = await boxOf(blockNamed(page, '워커'))

    await page.keyboard.down('Shift')
    await drag(page, start, { x: worker.x + worker.width / 2 - start.x, y: worker.y + worker.height / 2 - start.y })
    await page.keyboard.up('Shift')

    await expect(blockNamed(page, '워커')).toHaveAccessibleName(/, 고름$/)
    await expect(headOf(page)).not.toHaveAccessibleName(/고름/)
  })

  test('AC-19 머리로 고른 뒤 Delete·화살표·숫자 키를 눌러도 요소가 그대로고 되돌릴 것이 없다', async ({ page }) => {
    await headOf(page).click()
    const before = await boxOf(blockNamed(page, 'API 서버'))

    for (const key of ['Delete', 'Backspace', 'ArrowRight', '3', 'ControlOrMeta+d']) await page.keyboard.press(key)

    await expect(headOf(page)).toHaveAccessibleName(/, 고름$/)
    await expect(blocksOf(page)).toHaveCount(8)
    expect(await boxOf(blockNamed(page, 'API 서버'))).toEqual(before)
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled()
  })

  test('AC-20 "전체 보기"와 처음 자리가 요소가 아니라 가장 바깥의 틀(클러스터 틀을 감싼 리전, SPEC-016)을 여백 안에 맞춘다', async ({ page }) => {
    const region = canvasOf(page).getByText('리전 ap-northeast-2').locator('..')
    // 워커를 아래로 옮겨, 틀의 위아래가 맞추는 배율을 정하게 한다. 높이 600 은 옮긴 틀이 읽히는 배율(0.88) 위에서 맞춰지는 화면이다
    await page.setViewportSize({ width: 1280, height: 600 })
    await openTwo(page)
    const worker = await boxOf(blockNamed(page, '워커'))
    await drag(page, { x: worker.x + worker.width / 2, y: worker.y + worker.height / 2 }, { x: 0, y: 100 })
    // 틀이 캔버스의 끝에서 여백(48)만큼 떨어져 있다. 요소만 맞추면 틀의 위아래가 여백을 먹는다
    const fitted = async () => {
      const canvas = await boxOf(canvasOf(page))
      return contains({ x: canvas.x + 46, y: canvas.y + 46, width: canvas.width - 92, height: canvas.height - 92 }, await boxOf(region)) && contains(await boxOf(region), await boxOf(frameOf(page)))
    }
    expect(await fitted()).toBe(false)

    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect.poll(fitted).toBe(true)

    // 저절로 저장된 것을 다시 연 처음 자리
    await page.waitForFunction(() => Object.values(localStorage).some((text) => text.includes('워커')))
    await page.reload()
    await expect(blockNamed(page, '워커')).toBeVisible()
    await expect.poll(fitted).toBe(true)
  })
})

test.describe('SPEC-010 캔버스의 틀 — 좁은 화면', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('AC-20 좁은 화면에도 틀과 머리가 보이고, 머리는 누르는 것이 아니라 끌면 화면이 밀린다', async ({ page }) => {
    await expect(frameOf(page)).toBeVisible()
    const name = canvasOf(page).getByText('EKS 클러스터')
    await expect(name).toBeVisible()
    await expect(headOf(page)).toHaveCount(0)

    // 틀은 처음 자리에서 오른쪽에 걸쳐 있다. 왼쪽 빈 곳을 끌어 머리를 가운데로 데려온다
    const canvas = await boxOf(canvasOf(page))
    await drag(page, { x: canvas.x + 200, y: canvas.y + 20 }, { x: -180, y: 0 })
    await expect.poll(async () => contains(canvas, await boxOf(name))).toBe(true)

    const before = await boxOf(name)
    await drag(page, { x: before.x + 10, y: before.y + before.height / 2 }, { x: 40, y: 0 })
    await expect.poll(async () => Math.round((await boxOf(name)).x - before.x)).toBe(40)
  })
})
