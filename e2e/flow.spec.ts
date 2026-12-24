import { expect, test, type Locator, type Page } from '@playwright/test'
import { opened } from './docPage'

// SPEC-003 놓고 잇기를 한 번에 지나가는 흐름(AC-27·28): 기준 예시에서 설정을 바꿔 큐에 쌓고, 큐·작업 처리·외부 AI API 를 지우고,
// 다시 놓아 잇고(놓기 줄·붙는 자리·＋), 설정을 바꾸는 동안 지난 시간이 계속 오르고 이은 다음 걸음부터 새 요소로 양이 흐르는지 본다.
// 지운 뒤 남은 블록의 보이는 글자가 새 값인지도 본다(#62·#63 캡처에서 그림만 옛 숫자로 찍힌 일이 있었다).
// 기다림은 시간에 기대지 않는다: 값이 바뀔 때까지 다시 해 보는 expect.poll·toHaveText 류만 쓴다

const ELEMENT_COUNT = 8

type Box = { x: number; y: number; width: number; height: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function paletteButton(page: Page, name: string): Locator {
  return page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name })
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function plusOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: '이어 놓기' })
}

function pickerOf(page: Page): Locator {
  return page.getByRole('group', { name: '이어 놓을 종류' })
}

// 붙는 자리는 장식(aria-hidden)이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외). 순서는 위·오른쪽·아래·왼쪽
function connectPointOf(page: Page, name: string, side: 'top' | 'right' | 'bottom' | 'left'): Locator {
  return blockNamed(page, name).locator('xpath=..').locator(`[data-testid="connect-point"][data-side="${side}"]`)
}

// 연결 선 위의 점. 점은 장식이라 역할·이름이 없어 그 선 안의 점 무리를 클래스로 센다("요소 찾기"의 예외)
function dotsOn(page: Page, name: string): Locator {
  return connectionNamed(page, name).locator('.connection-dots circle')
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

function centerOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// 지난 시간(분:초) → 초
async function seconds(page: Page): Promise<number> {
  const [minutes, rest] = (await page.getByRole('timer', { name: '지난 시간' }).innerText()).split(':')
  return Number(minutes) * 60 + Number(rest)
}

// 지난 시간이 앞에 본 것보다 올라갈 때까지 기다리고 새 값을 돌려준다
async function elapsedRises(page: Page, previous: number): Promise<number> {
  await expect.poll(() => seconds(page)).toBeGreaterThan(previous)
  return seconds(page)
}

// 블록 이름에서 읽는 값: "대기 N%" 의 N, "사용률 N%" 의 N
async function readingOf(page: Page, name: string, pattern: RegExp): Promise<number> {
  const label = (await blockNamed(page, name).getAttribute('aria-label')) ?? ''
  const match = pattern.exec(label)
  return match ? Number(match[1].replaceAll(',', '')) : Number.NaN
}

const WAITED = /대기 ([\d,]+)%/
const USAGE = /사용률 ([\d,]+)%/

// 블록의 숫자(보이는 글자). 접근성 이름이 아니라 화면에 그려진 글자를 읽는다
function primaryText(page: Page, name: string): Promise<string> {
  return blockNamed(page, name).locator('.element-block-primary').innerText()
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(canvasOf(page).getByRole('group')).toHaveCount(ELEMENT_COUNT)
  await opened(page)
  let previous = await boxOf(blockNamed(page, 'DB'))
  await expect(async () => {
    const now = await boxOf(blockNamed(page, 'DB'))
    const same = now.x === previous.x && now.y === previous.y && now.width === previous.width
    previous = now
    expect(same).toBe(true)
  }).toPass()
}

// 앞에 고른 것의 카드를 없애고 모두 보이게 맞춘다. 새 요소를 따라 화면이 밀려 있으면 누를 블록이 조각이나 카드 밑에 있을 수 있다
async function uncover(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(panelOf(page)).toHaveCount(0)
  await page.keyboard.press('f')
}

// 블록을 눌러 고르고 Delete 로 지운다
async function removeBlock(page: Page, name: string): Promise<void> {
  await uncover(page)
  await blockNamed(page, name).click()
  await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
  await page.keyboard.press('Delete')
  await expect(blockNamed(page, name)).toHaveCount(0)
}

// 고른 블록의 ＋ 로 kind 를 이어 놓는다
async function plusConnect(page: Page, from: string, kind: string): Promise<void> {
  await uncover(page)
  await blockNamed(page, from).click()
  await expect(blockNamed(page, from)).toHaveAccessibleName(/, 고름$/)
  await plusOf(page).click()
  await pickerOf(page).getByRole('button', { name: kind }).click()
}

// 패널의 숫자 칸에 값을 넣고 Enter
async function setField(page: Page, label: string, value: string): Promise<void> {
  const field = panelOf(page).getByRole('textbox', { name: label })
  await field.fill(value)
  await field.press('Enter')
  await expect(field).toHaveValue(value)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await settled(page)
  // 계산의 4배로 돌려 쌓임·지난 시간을 빨리 본다(기다림은 값으로 한다)
  await page.getByRole('radio', { name: '4배' }).check()
})

test.describe('SPEC-003 놓고 잇기 — 전체 흐름', () => {
  test('AC-27 AC-28 큐·작업 처리·외부 AI API 를 지우고 다시 놓아 잇는 동안 지난 시간이 계속 오르고, 이은 다음 걸음부터 새 요소로 양이 흐르며, 새 큐는 지운 큐의 쌓임을 물려받지 않는다', async ({
    page,
  }) => {
    let elapsed = await seconds(page)

    // 작업 처리를 하나로 줄여 큐에 쌓이게 한다(설정 바꾸기)
    await blockNamed(page, '작업 처리').click()
    await setField(page, '개수', '1')
    await expect.poll(() => readingOf(page, '큐', WAITED)).toBeGreaterThan(20)
    await expect(blockNamed(page, '작업 처리')).toHaveAccessibleName(/사용률 100%/)
    elapsed = await elapsedRises(page, elapsed)

    // 멈춘 채 쌓인 큐를 지우고 새 큐(SQS)를 놓는다(걸음 사이에 지우고 놓기). 새 큐는 지운 큐의 쌓임을 물려받지 않고,
    // 이어 간 뒤 잇기 전에는 걸음이 지나도 0 이다
    await page.getByRole('button', { name: '멈춤' }).click()
    await expect(page.getByRole('button', { name: '이어 가기' })).toBeVisible()
    expect(await readingOf(page, '큐', WAITED)).toBeGreaterThan(20)
    await removeBlock(page, '큐')
    await paletteButton(page, '큐').click()
    await expect(blockNamed(page, 'SQS')).toHaveAccessibleName(/대기 0%, 고름$/)
    await page.getByRole('button', { name: '이어 가기' }).click()
    elapsed = await elapsedRises(page, elapsed)
    await expect(blockNamed(page, 'SQS')).toHaveAccessibleName(/대기 0%, 고름$/)

    // 큐가 없어진 작업 처리는 들어오는 것이 없어 0% — 보이는 글자도 새 값이다
    await expect(blockNamed(page, '작업 처리')).toHaveAccessibleName(/사용률 0%/)
    await expect.poll(() => primaryText(page, '작업 처리')).toBe('0%')
    await removeBlock(page, '작업 처리')
    await removeBlock(page, '외부 AI API')
    elapsed = await elapsedRises(page, elapsed)

    // API 서버의 아래 붙는 자리에서 끌어 SQS 에 놓아 잇는다(넣기). 이은 다음 걸음부터 점이 흐르고 쌓이기 시작한다
    await blockNamed(page, 'API 서버').hover()
    const from = centerOf(await boxOf(connectPointOf(page, 'API 서버', 'bottom')))
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    const to = centerOf(await boxOf(blockNamed(page, 'SQS')))
    await page.mouse.move(to.x, to.y, { steps: 10 })
    await page.mouse.up()
    await expect(connectionNamed(page, '넣기: API 서버에서 SQS까지')).toHaveCount(1)
    await expect.poll(() => dotsOn(page, '넣기: API 서버에서 SQS까지').count()).toBeGreaterThan(0)
    await expect(blockNamed(page, 'SQS')).toHaveAccessibleName(/대기 막힘/) // 아직 꺼내 가는 것이 없다
    elapsed = await elapsedRises(page, elapsed)

    // ＋ 로 꺼내는 컴퓨트(EKS)와 그 뒤의 외부 API 를 이어 놓는다. 이은 다음 걸음부터 게이지가 차고 점이 흐른다
    await plusConnect(page, 'SQS', '컴퓨트')
    await expect(connectionNamed(page, '꺼내기: SQS에서 EKS까지')).toHaveCount(1)
    await plusConnect(page, 'EKS', '외부 API')
    await expect(connectionNamed(page, '호출: EKS에서 외부 AI API까지')).toHaveCount(1)
    await expect.poll(() => readingOf(page, 'EKS', USAGE)).toBeGreaterThan(0)
    await expect.poll(() => readingOf(page, '외부 AI API', USAGE)).toBeGreaterThan(0)
    await expect.poll(() => dotsOn(page, '꺼내기: SQS에서 EKS까지').count()).toBeGreaterThan(0)
    await expect.poll(() => dotsOn(page, '호출: EKS에서 외부 AI API까지').count()).toBeGreaterThan(0)
    elapsed = await elapsedRises(page, elapsed)

    // 새 요소의 설정을 바꾸면 다음 걸음부터 값이 바뀐다. 새 외부 AI API 는 분당 한도(600)를 넘게 받고 있어(쌓인 큐를 꺼내므로),
    // 한도를 열 배로 올리면 사용률이 절반 아래로 내려간다
    await blockNamed(page, '외부 AI API').click()
    await expect.poll(() => readingOf(page, '외부 AI API', USAGE)).toBeGreaterThanOrEqual(100)
    await setField(page, '분당 한도', '6000')
    await expect.poll(() => readingOf(page, '외부 AI API', USAGE)).toBeLessThan(50)
    await elapsedRises(page, elapsed)
    // 고치는 동안 문제 목록 화면은 뜨지 않았다
    await expect(canvasOf(page)).toBeVisible()
  })
})
