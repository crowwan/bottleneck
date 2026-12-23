import { expect, test, type Locator, type Page } from '@playwright/test'

// SPEC-003 되돌리기 가운데 실제 끌기·배치가 있어야 확인되는 것: 끌기 한 번이 한 단계(블록·놓기 줄·슬라이더),
// 슬라이더 밖에서 놓아도 끌기가 끝나는지, 손동작(끄는 중·잇는 중) 동안의 ⌘Z, 트래픽 슬라이더를 끌어 넣은 값(AC-30).
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·toHaveCount·expect.poll 류만 쓴다

const ELEMENT_COUNT = 8
const UNDO = 'ControlOrMeta+z'
const REDO = 'ControlOrMeta+Shift+z'

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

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
  return page.getByRole('complementary', { name: '설정' })
}

function undoButton(page: Page): Locator {
  return page.getByRole('button', { name: '되돌리기' })
}

function redoButton(page: Page): Locator {
  return page.getByRole('button', { name: '다시 하기' })
}

function trafficSlider(page: Page): Locator {
  return page.getByRole('slider', { name: '사용자 트래픽' })
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// 블록의 화면 자리(왼쪽 위)
async function spotOf(page: Page, name: string): Promise<Point> {
  const box = await boxOf(blockNamed(page, name))
  return { x: box.x, y: box.y }
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(canvasOf(page).getByRole('group')).toHaveCount(ELEMENT_COUNT)
  await expect(blockNamed(page, '외부 AI API')).toBeVisible()
  let previous = await boxOf(blockNamed(page, 'DB'))
  await expect(async () => {
    const now = await boxOf(blockNamed(page, 'DB'))
    const same = now.x === previous.x && now.y === previous.y && now.width === previous.width
    previous = now
    expect(same).toBe(true)
  }).toPass()
}

// 그래프 띠를 접어 캔버스를 높인다. 눌러 놓은 요소는 겹침을 피해 아래로 비켜 가서, 펼친 채로는 높이 720 에서 보이는 곳 끝에 걸린다
async function foldGraph(page: Page): Promise<void> {
  await page.getByRole('button', { name: '그래프' }).click()
  await expect(page.getByRole('button', { name: '그래프' })).toHaveAttribute('aria-expanded', 'false')
}

// 블록이 없는 바닥의 한 점(캔버스 아래쪽 왼쪽 가까이, 기준 예시의 블록은 위쪽 두 줄에 있다)
async function floorPoint(page: Page): Promise<Point> {
  const canvas = await boxOf(canvasOf(page))
  return { x: canvas.x + canvas.width * 0.2, y: canvas.y + canvas.height - 100 }
}

// 블록을 눌러 by 만큼 끌기 시작한다(아직 놓지 않음)
async function startBlockDrag(page: Page, name: string, by: Point): Promise<Point> {
  const from = centerOf(await boxOf(blockNamed(page, name)))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  return { x: from.x + by.x, y: from.y + by.y }
}

// 블록에 올려 붙는 자리를 보이게 한 뒤 오른쪽 붙는 자리를 눌러 끌기 시작한다(아직 놓지 않음)
async function startConnecting(page: Page, from: string): Promise<void> {
  const box = await boxOf(blockNamed(page, from))
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.move(box.x + box.width, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width + 30, box.y + box.height / 2 + 30, { steps: 4 })
}

// 슬라이더를 at(0~1) 자리에서 눌러 끌고, 슬라이더 밖(위로 200px)에서 놓는다
async function dragSliderAndReleaseOutside(page: Page, slider: Locator, from: number, to: number): Promise<void> {
  const box = await boxOf(slider)
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * from, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * to, y, { steps: 6 })
  await page.mouse.move(box.x + box.width * to, y - 200, { steps: 4 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await settled(page)
})

test.describe('SPEC-003 놓고 잇기 — 되돌리기', () => {
  test('AC-26 AC-24 처음에는 두 단추가 꺼져 있고, 놓기 줄에서 끌어다 놓은 것은 ⌘Z 로 사라지고 ⇧⌘Z 로 돌아온다(고르지는 않는다)', async ({
    page,
  }) => {
    await expect(undoButton(page)).toBeDisabled()
    await expect(redoButton(page)).toBeDisabled()
    const from = centerOf(await boxOf(paletteButton(page, '컴퓨트')))
    const to = await floorPoint(page)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 10 })
    await page.mouse.up()
    await expect(blockNamed(page, 'EKS')).toHaveCount(1)
    await expect(undoButton(page)).toBeEnabled()

    await page.keyboard.press(UNDO)

    await expect(blockNamed(page, 'EKS')).toHaveCount(0)
    await expect(panelOf(page)).toContainText('요소나 연결 선을 고르면 설정이 여기에 나옵니다')
    await expect(undoButton(page)).toBeDisabled()
    await expect(redoButton(page)).toBeEnabled()

    await page.keyboard.press(REDO)

    await expect(blockNamed(page, 'EKS')).toHaveCount(1)
    await expect(canvasOf(page).getByRole('group', { name: /, 고름$/ })).toHaveCount(0)
  })

  test('AC-25 블록 끌기 한 번은 한 단계다: 되돌리면 끌기 전 자리로, 다시 하면 놓은 자리로', async ({ page }) => {
    const before = await spotOf(page, 'API 서버')
    await startBlockDrag(page, 'API 서버', { x: 120, y: 80 })
    await page.mouse.up()
    const after = await spotOf(page, 'API 서버')
    expect(after).not.toEqual(before)

    await undoButton(page).click()
    await expect.poll(() => spotOf(page, 'API 서버')).toEqual(before)

    await redoButton(page).click()
    await expect.poll(() => spotOf(page, 'API 서버')).toEqual(after)
  })

  test('AC-24 붙는 자리에서 끌어 이은 연결을 ⌘Z 로 되돌리면 그 연결만 사라진다', async ({ page }) => {
    await startConnecting(page, 'API 서버')
    await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, 'DB')))), { steps: 8 })
    await page.mouse.up()
    await expect(connectionNamed(page, '호출: API 서버에서 DB까지, 고름')).toHaveCount(1)

    await page.keyboard.press(UNDO)

    await expect(connectionNamed(page, '호출: API 서버에서 DB까지')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: API 서버에서 캐시까지')).toHaveCount(1)
  })

  test('블록을 끄는 중의 ⌘Z 는 받지 않는다: 끌기는 이어지고, 놓은 뒤 ⌘Z 한 번에 끌기 전 자리로 돌아간다', async ({ page }) => {
    // 펼친 채로는 화면이 새 DB 를 따라가 API 서버가 위 끝에 걸리고, 끝에서 끌면 캔버스가 저절로 밀린다
    await foldGraph(page)
    await paletteButton(page, 'DB').click()
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
    const before = await spotOf(page, 'API 서버')

    const at = await startBlockDrag(page, 'API 서버', { x: 60, y: 40 })
    await page.keyboard.press(UNDO)
    // 받았다면 끄던 묶음이 닫혀 되돌려지고 다시 할 것이 생긴다
    await expect(redoButton(page)).toBeDisabled()
    await page.mouse.move(at.x + 60, at.y + 40, { steps: 4 })
    await page.mouse.up()

    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
    expect(await spotOf(page, 'API 서버')).not.toEqual(before)
    await page.keyboard.press(UNDO)
    await expect.poll(() => spotOf(page, 'API 서버')).toEqual(before)
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
  })

  test('붙는 자리에서 잇는 중의 ⌘Z 는 받지 않는다: 놓으면 그대로 이어진다', async ({ page }) => {
    await foldGraph(page)
    await paletteButton(page, 'DB').click()
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)

    await startConnecting(page, 'API 서버')
    await page.keyboard.press(UNDO)
    await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, 'RDS 작게')))), { steps: 8 })
    await page.mouse.up()

    await expect(connectionNamed(page, '호출: API 서버에서 RDS 작게까지, 고름')).toHaveCount(1)
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
  })

  test('놓기 줄에서 끄는 중의 ⌘Z 는 받지 않는다: 놓으면 그대로 놓인다', async ({ page }) => {
    await paletteButton(page, 'DB').click()
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
    const from = centerOf(await boxOf(paletteButton(page, '큐')))
    const to = await floorPoint(page)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 10 })

    await page.keyboard.press(UNDO)
    await page.mouse.up()

    await expect(blockNamed(page, 'SQS')).toHaveCount(1)
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
  })

  test('AC-30 AC-25 트래픽 슬라이더를 끌어 넣은 값은 10 단위이고, 슬라이더 밖에서 놓아도 끌기 한 번이 한 단계로 닫힌다', async ({ page }) => {
    await dragSliderAndReleaseOutside(page, trafficSlider(page), 0.25, 0.61)
    const dragged = Number(await trafficSlider(page).inputValue())
    expect(dragged % 10).toBe(0)
    expect(dragged).not.toBe(500)
    await expect(trafficSlider(page)).toBeFocused()

    // 같은 슬라이더에서 화살표 키: 끌기와 따로 한 단계(끌기의 묶음이 열린 채였다면 둘이 한 단계로 되돌려진다)
    await page.keyboard.press('ArrowRight')
    await expect(trafficSlider(page)).toHaveValue(String(dragged + 10))
    await page.keyboard.press(UNDO)

    await expect(trafficSlider(page)).toHaveValue(String(dragged))
    await page.keyboard.press(UNDO)
    await expect(trafficSlider(page)).toHaveValue('500')
  })

  test('AC-30 숫자 칸으로 넣은 1505 는 되돌리기·다시 하기를 지나도 그대로다', async ({ page }) => {
    const field = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
    await field.fill('1505')
    await field.press('Enter')
    await expect(trafficSlider(page)).toHaveValue('1505')

    await undoButton(page).click()
    await expect(trafficSlider(page)).toHaveValue('500')
    await redoButton(page).click()

    await expect(trafficSlider(page)).toHaveValue('1505')
    await expect(field).toHaveValue('1505')
  })

  test('AC-25 설정 패널의 슬라이더도 밖에서 놓아도 끌기 한 번이 한 단계로 닫힌다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    const count = panelOf(page).getByRole('slider', { name: 'replicas' })
    await dragSliderAndReleaseOutside(page, count, 0.25, 0.7)
    const dragged = Number(await count.inputValue())
    expect(dragged).not.toBe(16)

    await page.keyboard.press('ArrowRight')
    await expect(count).toHaveValue(String(dragged + 1))
    await page.keyboard.press(UNDO)

    await expect(count).toHaveValue(String(dragged))
  })

  test('글자 칸에서 치는 ⌘Z 는 칸의 것이다(브라우저의 글자 되돌리기), 앱의 기록은 그대로다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    const name = panelOf(page).getByRole('textbox', { name: '이름' })
    await name.fill('주 DB')
    await name.press('Enter')
    await expect(blockNamed(page, '주 DB')).toHaveCount(1)
    await name.press('End')
    await name.pressSequentially('2')
    await expect(name).toHaveValue('주 DB2')

    await name.press(UNDO)

    await expect(name).toHaveValue('주 DB')
    await expect(blockNamed(page, '주 DB')).toHaveCount(1)
  })

  test('포커스가 있는 블록의 요소를 ⌘Z 로 없애도 페이지 오류가 없고 계산이 이어진다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await paletteButton(page, '캐시').click()
    await blockNamed(page, 'ElastiCache').focus()
    await expect(blockNamed(page, 'ElastiCache')).toBeFocused()

    await page.keyboard.press(UNDO)

    await expect(blockNamed(page, 'ElastiCache')).toHaveCount(0)
    const timer = page.getByRole('timer', { name: '지난 시간' })
    const before = await timer.textContent()
    await expect(timer).not.toHaveText(before ?? '')
    expect(errors).toEqual([])
  })
})

function xy(point: Point): [number, number] {
  return [point.x, point.y]
}
