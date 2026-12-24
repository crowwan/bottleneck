import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, closeTraffic, elapsedSeconds, openFromMenu, opened, openTraffic, paletteButton, trafficSheetOf } from './docPage'
import { ringArea } from './focusRing'

// SPEC-005 부하 테스트(#115): 모양·시험 길이 칸을 실제 브라우저에서 본다(배치, 키보드, 새로 고침). 넓은 화면은 트래픽 판, 좁은 화면은 조작 줄이다.
// 끝난 뒤의 단추·알림은 손으로 넘기는 프레임으로 src/AppLoad.test.tsx 가 본다(여기서는 5분을 기다리지 않는다)

const CURRENT_KEY = 'bottleneck.current'

function shapeBox(page: Page, name = '사용자'): Locator {
  return page.getByRole('combobox', { name: `${name} 모양` })
}

function lengthBox(page: Page): Locator {
  return page.getByRole('combobox', { name: '시험 길이' })
}

// 조작 줄에서 만지는 것들(빠르기는 라디오 셋)과 지난 시간
// 넓은 화면은 조작 조각(SPEC-014. 그 위의 그래프 띠는 들지 않는다), 좁은 화면은 조작 줄
async function controlsOf(page: Page): Promise<Locator[]> {
  const piece = page.getByRole('region', { name: '조작', exact: true })
  const footer = (await piece.count()) > 0 ? piece : page.getByRole('contentinfo')
  return [
    footer.getByRole('slider'),
    footer.getByRole('textbox'),
    footer.getByRole('combobox'),
    footer.getByRole('button'),
    footer.getByRole('radio'),
    footer.getByRole('timer'),
  ]
}

// 조작 줄이 몇 줄로 감겼는가: 부품마다 세로 가운데가 거의 같으면 같은 줄(글자와 단추는 1px 안쪽에서 다르다)
async function rowCount(page: Page): Promise<number> {
  const middles: number[] = []
  for (const group of await controlsOf(page)) {
    for (const control of await group.all()) {
      const box = await boxOf(control)
      middles.push(box.y + box.height / 2)
    }
  }
  middles.sort((a, b) => a - b)
  return middles.filter((middle, index) => index === 0 || middle - middles[index - 1] > 10).length
}

// 칸에 키보드로 글자 하나를 친다. 고르는 칸은 첫 글자로 고른다(화살표는 OS 마다 목록을 열거나 바로 바꿔 달라서 쓰지 않는다).
// 한글은 keyboard.press 에 없는 키라 브라우저에 바로 넣는다
async function typeLetter(page: Page, letter: string): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: letter, text: letter })
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter })
  await session.detach()
}

async function expectRing(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeFocused()
  const box = await boxOf(target)
  const shot = await page.screenshot({ clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } })
  const ring = await ringArea(page, shot.toString('base64'))
  // 칸 둘레 전체에 둘린다
  expect(ring.width).toBeGreaterThanOrEqual(Math.floor(box.width))
  expect(ring.height).toBeGreaterThanOrEqual(Math.floor(box.height))
}

test.describe('SPEC-005 부하 테스트 — 조작 줄', () => {
  test('AC-13 폭 390 에서 조작 줄이 세 줄이고 가로로 넘치지 않으며, 모양과 길이를 고를 수 있다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await opened(page)

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    for (const group of await controlsOf(page)) {
      for (const control of await group.all()) {
        const box = await boxOf(control)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(390)
      }
    }
    expect(await rowCount(page)).toBe(3)
    for (const box of [await boxOf(shapeBox(page)), await boxOf(lengthBox(page))]) {
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
    }

    await shapeBox(page).selectOption('서서히')
    await lengthBox(page).selectOption('10분')
    await expect(shapeBox(page)).toHaveValue('ramp')
    await expect(lengthBox(page)).toHaveValue('600')
    // 바닥은 꼭대기(500)의 25%
    await expect(blockNamed(page, '사용자')).toHaveAccessibleName('사용자, 괜찮음, 초당 125')
  })

  test('AC-13 발생원의 이름이 화면보다 길어도 폭 390 에서 가로로 넘치지 않는다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await blockNamed(page, '사용자').click()
    const name = page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '이름' })
    const long = '아주 긴 이름의 발생원 '.repeat(6).trim()
    await name.fill(long)
    await name.press('Enter')
    // 트래픽 판에서도 줄이 판을 넘지 않는다(이름이 말줄임된다)
    await openTraffic(page)
    const sheet = await boxOf(trafficSheetOf(page))
    const shape = await boxOf(shapeBox(page, long))
    expect(shape.x + shape.width).toBeLessThanOrEqual(sheet.x + sheet.width)
    expect(await trafficSheetOf(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(paletteButton(page, '컴퓨트')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const box = await boxOf(shapeBox(page, long))
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  })

  test('폭 1280 에서 조작 조각은 한 줄이고, 발생원이 늘어도 그대로다. 는 발생원은 트래픽 판에 있다(SPEC-014 로 바뀜)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    expect(await rowCount(page)).toBe(1)

    await paletteButton(page, '발생원').click()
    await openTraffic(page)
    await expect(trafficSheetOf(page).getByRole('slider')).toHaveCount(2)
    await closeTraffic(page)
    expect(await rowCount(page)).toBe(1)
  })

  test('AC-14 숫자 칸 다음 Tab 으로 모양·길이 칸에 닿아 키보드만으로 고르고, 칸 둘레에 포커스 링이 보인다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openTraffic(page)
    await trafficSheetOf(page).getByRole('textbox', { name: '사용자 초당 요청 수' }).focus()

    await page.keyboard.press('Tab')
    await expectRing(page, shapeBox(page))
    await typeLetter(page, '갑')
    await expect(shapeBox(page)).toHaveValue('spike')

    await page.keyboard.press('Tab')
    await expectRing(page, lengthBox(page))
    await typeLetter(page, '1')
    await expect(lengthBox(page)).toHaveValue('600')
  })

  test('AC-37 모양과 길이를 바꾸고 새로 고치면 그대로이고, 지난 시간은 처음부터다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openTraffic(page)
    await lengthBox(page).selectOption('10분')
    await shapeBox(page).selectOption('계단')
    await page.getByRole('radio', { name: '16배' }).check()
    await expect.poll(() => elapsedSeconds(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(20)
    // 저장(0.5초 뒤)이 실제 localStorage 에 쓰일 때까지
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key) ?? '', CURRENT_KEY)).toMatch(/shape.*step/s)

    await page.reload()
    await opened(page)
    await openTraffic(page)
    await expect(shapeBox(page)).toHaveValue('step')
    await expect(lengthBox(page)).toHaveValue('600')
    expect(await elapsedSeconds(page)).toBeLessThan(20)
  })

  test('AC-9 "자동 확장하는 API"를 열면 바닥(초당 150)에서 시작하고, 도는 중에 "일정"으로 바꾸면 꼭대기(600)를 보낸다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '자동 확장하는 API')
    await expect(blockNamed(page, '사용자')).toHaveAccessibleName('사용자, 괜찮음, 초당 150')

    await openTraffic(page)
    await shapeBox(page).selectOption('일정')
    await expect(blockNamed(page, '사용자')).toHaveAccessibleName('사용자, 괜찮음, 초당 600')
  })
})
