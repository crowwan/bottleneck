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
    await expect(fieldOf(page, '뜨는 시간')).toBeAttached()

    const sizes = await panelOf(page).evaluate((panel) => ({
      panel: panel.scrollHeight - panel.clientHeight,
      page: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }))
    expect(sizes.page).toBe(0)
    // 마지막 줄까지 패널 안에서 스크롤해 닿는다
    await fieldOf(page, '뜨는 시간').scrollIntoViewIfNeeded()
    const [panelBox, lastBox] = await Promise.all([panelOf(page).boundingBox(), fieldOf(page, '뜨는 시간').boundingBox()])
    if (panelBox === null || lastBox === null) throw new Error('패널이 그려지지 않았다')
    // 소수점 아래 배치(0.3px 등)는 넘친 것으로 보지 않는다
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(panelBox.y + panelBox.height + 1)
    // 720 에서는 넘친다(열 줄 + 머리·제품): 패널 안에 스크롤할 길이가 있다
    expect(sizes.panel).toBeGreaterThan(0)
  })
})
