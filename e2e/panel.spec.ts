import { expect, test, type Locator, type Page } from '@playwright/test'

// SPEC-003 "설정 패널: 요소" 가운데 실제 브라우저의 포커스·배치가 있어야 확인되는 것: 칸을 떠나는 것(다른 블록 누르기)으로
// 반영되는지, 슬라이더를 끄는 동안 블록이 따라 바뀌는지, 자동 확장을 켠 컴퓨트가 낮은 화면에서 패널만 스크롤되는지.
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·expect.poll 류만 쓴다

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function panelOf(page: Page): Locator {
  return page.getByRole('complementary', { name: '설정' })
}

function fieldOf(page: Page, name: string): Locator {
  return panelOf(page).getByRole('textbox', { name })
}

// 블록 이름에서 "사용률 N%" 의 N
async function utilizationOf(page: Page, name: string): Promise<number> {
  const label = (await blockNamed(page, name).getAttribute('aria-label')) ?? ''
  const match = /사용률 (\d+)%/.exec(label)
  return match ? Number(match[1]) : Number.NaN
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(blockNamed(page, '외부 AI API')).toBeVisible()
})

test.describe('SPEC-003 설정 패널: 요소', () => {
  test('AC-16 숫자 칸에 치다가 다른 블록을 누르면 칸을 떠난 것으로 반영되고, 패널은 새 요소의 것이 된다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await fieldOf(page, '자기 일 시간').fill('120')

    await blockNamed(page, '캐시').click()

    await expect(fieldOf(page, '이름')).toHaveValue('캐시')
    await expect(fieldOf(page, '자기 일 시간')).toHaveValue('2')
    await blockNamed(page, 'API 서버').click()
    await expect(fieldOf(page, '자기 일 시간')).toHaveValue('120')
  })

  test('AC-18 개수 슬라이더를 끄는 동안(놓기 전에도) 블록의 값이 따라 바뀐다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await expect.poll(() => utilizationOf(page, 'API 서버')).toBe(27)
    const slider = panelOf(page).getByRole('slider', { name: '개수' })
    await expect(slider).toHaveAttribute('max', '64')
    const box = await slider.boundingBox()
    if (box === null) throw new Error('슬라이더가 그려지지 않았다')
    // 손잡이(지름 16)의 가운데가 다니는 길: 양 끝에서 8 안쪽
    const at = (value: number) => box.x + 8 + ((box.width - 16) * value) / 64
    const y = box.y + box.height / 2

    await page.mouse.move(at(16), y)
    await page.mouse.down()
    await page.mouse.move(at(8), y, { steps: 6 })

    // 아직 놓지 않았다: 개수가 반쯤으로 줄어 사용률이 오른다
    await expect.poll(() => utilizationOf(page, 'API 서버')).toBeGreaterThan(40)
    await expect(fieldOf(page, '개수')).not.toHaveValue('16')
    await page.mouse.up()
  })

  test('자동 확장을 켠 컴퓨트가 화면 높이 720 을 넘으면 패널만 세로로 스크롤되고 화면은 스크롤되지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await blockNamed(page, 'API 서버').click()
    // 진짜 체크박스는 그린 길 아래에 투명하게 깔려 있어, 사람이 누르듯 줄(레이블)을 누른다
    await panelOf(page).getByText('자동 확장').click()
    await expect(panelOf(page).getByRole('switch', { name: '자동 확장' })).toBeChecked()
    await expect(fieldOf(page, '파드가 뜨는 시간')).toBeAttached()

    const sizes = await panelOf(page).evaluate((panel) => ({
      panel: panel.scrollHeight - panel.clientHeight,
      page: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }))
    expect(sizes.page).toBe(0)
    // 마지막 줄까지 패널 안에서 스크롤해 닿는다
    await fieldOf(page, '파드가 뜨는 시간').scrollIntoViewIfNeeded()
    const [panelBox, lastBox] = await Promise.all([panelOf(page).boundingBox(), fieldOf(page, '파드가 뜨는 시간').boundingBox()])
    if (panelBox === null || lastBox === null) throw new Error('패널이 그려지지 않았다')
    // 소수점 아래 배치(0.3px 등)는 넘친 것으로 보지 않는다
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(panelBox.y + panelBox.height + 1)
    // 720 에서는 넘친다(열 줄 + 노드 묶음 네 줄 + 머리·제품): 패널 안에 스크롤할 길이가 있다
    expect(sizes.panel).toBeGreaterThan(0)
  })
})

test.describe('SPEC-006 설정 패널의 노드 묶음', () => {
  test('높이 720 에서 자동 확장을 켠 EKS 의 패널을 휠로 끝까지 내리면 노드 묶음과 맨 아래 "지우기"가 다 보이고 눌린다. 줄 높이는 줄지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await blockNamed(page, 'API 서버').click()
    const rowHeight = async () => (await fieldOf(page, '자기 일 시간').boundingBox())?.height
    const before = await rowHeight()
    await panelOf(page).getByText('자동 확장').click()
    const nodes = panelOf(page).getByRole('group', { name: '노드' })
    const remove = panelOf(page).getByRole('button', { name: '지우기' })
    await expect(remove).not.toBeInViewport()

    await panelOf(page).hover()
    await page.mouse.wheel(0, 2000)

    await expect(remove).toBeInViewport({ ratio: 1 })
    await expect(nodes).toBeInViewport({ ratio: 1 })
    expect(await rowHeight()).toBe(before)
    expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)).toBe(0)
    await remove.click()
    await expect(blockNamed(page, 'API 서버')).toHaveCount(0)
  })
})

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

// 연결 선의 그어진 선(경로) 가운데를 누른다. 선은 그림이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
async function clickConnection(page: Page, name: string): Promise<void> {
  const box = await connectionNamed(page, name).getByTestId('connection').boundingBox()
  if (box === null) throw new Error(`${name} 선이 그려지지 않았다`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

// 지난 시간(분:초)을 초로
async function elapsedSeconds(page: Page): Promise<number> {
  const text = (await page.getByRole('timer', { name: '지난 시간' }).textContent()) ?? ''
  const match = /(\d+):(\d+)/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN
}

// 페이지의 오류(던진 것·콘솔 오류)를 모은다
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

test.describe('SPEC-003 설정 패널: 연결', () => {
  test('AC-21 호출 연결 선을 누르면 패널에 비율·타임아웃·재시도가 그 연결의 값으로 보인다', async ({ page }) => {
    await clickConnection(page, '호출: 작업 처리에서 외부 AI API까지')

    await expect(panelOf(page).getByRole('heading', { name: '작업 처리에서 외부 AI API까지' })).toBeVisible()
    await expect(fieldOf(page, '비율')).toHaveValue('100')
    await expect(fieldOf(page, '타임아웃')).toHaveValue('30')
    await expect(fieldOf(page, '재시도')).toHaveValue('0')
    await expect(panelOf(page).getByRole('slider', { name: '비율' })).toBeVisible()
  })
})

test.describe('SPEC-003 지우기', () => {
  test('AC-23 블록에 포커스를 두고 Delete 를 누르면 그 요소와 닿은 연결이 지워지고, 포커스는 캔버스로 가며 오류가 없다', async ({ page }) => {
    const errors = collectErrors(page)
    await blockNamed(page, '캐시').click()
    await blockNamed(page, '캐시').focus()

    await page.keyboard.press('Delete')

    await expect(blockNamed(page, '캐시')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: API 서버에서 캐시까지')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: 캐시에서 DB까지')).toHaveCount(0)
    await expect(panelOf(page)).toContainText('요소나 연결 선을 고르면 설정이 여기에 나옵니다')
    // 사라진 블록에 포커스가 남지 않는다(문서 몸이 아니라 캔버스)
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('캔버스')
    // 계산은 이어지고, 남은 연결 위로 점이 계속 흐른다
    const before = await elapsedSeconds(page)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThan(before)
    await expect.poll(() => connectionNamed(page, '호출: ALB에서 API 서버까지').locator('.connection-dots circle').count()).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })

  test('AC-23 패널의 "지우기"를 누르면 고른 연결이 지워지고 포커스는 캔버스로 간다', async ({ page }) => {
    const errors = collectErrors(page)
    await clickConnection(page, '넣기: API 서버에서 큐까지')

    await panelOf(page).getByRole('button', { name: '지우기' }).click()

    await expect(connectionNamed(page, '넣기: API 서버에서 큐까지')).toHaveCount(0)
    await expect(canvasOf(page)).toBeFocused()
    expect(errors).toEqual([])
  })

  test('AC-23 숫자 칸에 포커스가 있을 때 Backspace 는 칸의 글자만 지우고 요소는 남는다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await fieldOf(page, '동시 처리 수').click()
    await page.keyboard.press('End')

    await page.keyboard.press('Backspace')

    await expect(fieldOf(page, '동시 처리 수')).toHaveValue('')
    await expect(blockNamed(page, 'DB')).toHaveCount(1)
  })

  test('AC-7 마지막 발생원을 지우면 아래 조작 줄의 트래픽 줄이 없어지고 위 줄 응답 시간이 "—"다', async ({ page }) => {
    const errors = collectErrors(page)
    await blockNamed(page, '사용자').click()

    await page.keyboard.press('Delete')

    // 캔버스는 포커스를 받아 두기만 하고 링을 그리지 않는다(키보드로 지웠어도)
    await expect(canvasOf(page)).toBeFocused()
    await expect(canvasOf(page)).toHaveCSS('outline-style', 'none')
    await expect(page.getByRole('slider', { name: '사용자 트래픽' })).toHaveCount(0)
    await expect(page.getByRole('banner')).toContainText('응답 시간 —')
    expect(errors).toEqual([])
  })
})
