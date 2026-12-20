import { expect, test, type Locator, type Page } from '@playwright/test'

// 위 줄과 아래 조작 줄을 실제 브라우저에서 만진다(슬라이더 끌기·화살표 키·단추·빠르기, 좁은 화면의 줄바꿈).
// 기다림은 시간에 기대지 않는다: 값이 바뀔 때까지 단언을 다시 해 보는 toHaveText·toHaveAccessibleName·expect.poll 만 쓴다

function slider(page: Page): Locator {
  return page.getByRole('slider', { name: '사용자 트래픽' })
}

function elapsed(page: Page): Locator {
  return page.getByRole('timer', { name: '지난 시간' })
}

function firstDown(page: Page): Locator {
  return page.getByRole('banner').getByRole('status')
}

// 브라우저 프레임(requestAnimationFrame) n 개가 지날 때까지 기다린다
async function animationFrames(page: Page, count: number): Promise<void> {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick))
        requestAnimationFrame(tick)
      }),
    count,
  )
}

// 지난 시간(분:초) → 초
async function seconds(page: Page): Promise<number> {
  const [minutes, rest] = (await elapsed(page).innerText()).split(':')
  return Number(minutes) * 60 + Number(rest)
}

// 찍은 그림(PNG)에서 포커스 링 색(--color-ring)으로 칠해진 곳의 크기. 그림은 페이지 안에서 풀어 읽는다(따로 받는 꾸러미 없이)
async function ringArea(page: Page, png: string): Promise<{ pixels: number; width: number; height: number }> {
  return page.evaluate(async (data) => {
    const probe = document.createElement('span')
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--color-ring')
    document.body.append(probe)
    const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? []).map(Number)
    probe.remove()

    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('canvas 2d 가 없다')
    context.drawImage(image, 0, 0)
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height)

    let pixels = 0
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < rgba.length; i += 4) {
      // 가장자리의 흐린 픽셀은 빼고 링 색에 가까운 것만
      if (Math.abs(rgba[i] - r) + Math.abs(rgba[i + 1] - g) + Math.abs(rgba[i + 2] - b) > 60) continue
      const x = (i / 4) % image.width
      const y = Math.floor(i / 4 / image.width)
      pixels += 1
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    return { pixels, width: right - left + 1, height: bottom - top + 1 }
  }, png)
}

test.describe('SPEC-002 흐름 보기 — 위 줄과 조작 줄', () => {
  test('AC-8·AC-9 슬라이더로 1,500 으로 올리면 먼저 무너진 곳이 "DB", 1,000 에서 처음부터 돌리면 "없음"', async ({ page }) => {
    await page.goto('/')
    await expect(firstDown(page)).toHaveText('먼저 무너진 곳 없음')

    await slider(page).fill('1500')
    await page.getByRole('radio', { name: '16배' }).check()

    await expect(firstDown(page)).toHaveText('먼저 무너진 곳 DB', { timeout: 15_000 })
    await expect(page.getByRole('group', { name: /^DB,/ })).toHaveAccessibleName(/^DB, 먼저 무너짐,/)
    await expect(page.getByRole('group', { name: /^API 서버,/ })).toHaveAccessibleName(/^API 서버, 따라 무너짐,/, { timeout: 15_000 })

    await slider(page).fill('1000')
    await page.getByRole('button', { name: '처음부터' }).click()
    // 큐가 쌓이고 작업 처리가 밀리기까지 기다린 뒤 멈춰서 본다(1,000 은 오래 두면 큐 대기가 넘쳐 무너진다)
    await expect(page.getByRole('group', { name: /^작업 처리,/ })).toHaveAccessibleName(/^작업 처리, 밀림,/, { timeout: 15_000 })
    await expect(page.getByRole('group', { name: /^큐,/ })).toHaveAccessibleName(/^큐, 쌓이는 중,/, { timeout: 15_000 })
    await page.getByRole('button', { name: '멈춤' }).click()

    await expect(firstDown(page)).toHaveText('먼저 무너진 곳 없음')
  })

  test('AC-15 슬라이더는 화살표 키 한 번에 10 씩 움직이고, 숫자 칸이 따라 바뀐다', async ({ page }) => {
    await page.goto('/')
    const input = page.getByRole('textbox', { name: '사용자 초당 요청 수' })

    await slider(page).focus()
    await page.keyboard.press('ArrowRight')
    await expect(slider(page)).toHaveValue('510')
    await expect(input).toHaveValue('510')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect(input).toHaveValue('490')
  })

  test('AC-15 숫자 칸에 10 의 배수가 아닌 값(1505)을 넣으면 슬라이더도 1505 이고, 화살표는 그 자리에서 10 씩, Home·End 는 끝으로 간다', async ({
    page,
  }) => {
    await page.goto('/')
    const input = page.getByRole('textbox', { name: '사용자 초당 요청 수' })

    await input.fill('1505')
    await input.press('Enter')
    await expect(slider(page)).toHaveValue('1505')

    await slider(page).focus()
    await page.keyboard.press('ArrowRight')
    await expect(input).toHaveValue('1515')
    await page.keyboard.press('PageDown')
    const afterPageDown = Number(await input.inputValue())
    expect(afterPageDown).toBeLessThan(1515)
    await page.keyboard.press('Home')
    await expect(input).toHaveValue('0')
    await page.keyboard.press('End')
    await expect(input).toHaveValue('2000')
  })

  test('슬라이더에 키보드 포커스가 가면 링은 손잡이에 둘리고, 누르는 칸 전체(높이 44)를 감싸지 않는다', async ({ page }) => {
    await page.goto('/')
    // 키보드로 포커스를 옮긴다(:focus-visible). 숫자 칸에서 Shift+Tab 이면 바로 앞이 슬라이더다
    await page.getByRole('textbox', { name: '사용자 초당 요청 수' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(slider(page)).toBeFocused()

    // 손잡이는 브라우저가 그리는 조각이라 계산된 모양을 읽을 수 없다. 슬라이더 둘레를 찍어 링 색이 칠해진 곳을 잰다
    const box = await slider(page).boundingBox()
    if (box === null) throw new Error('슬라이더가 그려지지 않았다')
    const around = 8
    const shot = await page.screenshot({
      clip: { x: box.x - around, y: box.y - around, width: box.width + around * 2, height: box.height + around * 2 },
    })
    const ring = await ringArea(page, shot.toString('base64'))

    expect(ring.pixels).toBeGreaterThan(0)
    // 손잡이(16) + 틈과 링(2 + 2)씩 = 24 안팎. 칸 전체를 감싸면 높이가 48 이 넘는다
    expect(ring.height).toBeLessThan(30)
    expect(ring.width).toBeLessThan(30)
  })

  test('AC-15 숫자 칸에 끝보다 큰 값을 치고 Enter 를 누르면 슬라이더 끝이 늘고, 음수는 들어가지 않는다', async ({ page }) => {
    await page.goto('/')
    const input = page.getByRole('textbox', { name: '사용자 초당 요청 수' })

    await input.fill('3000')
    await input.press('Enter')
    await expect(slider(page)).toHaveAttribute('max', '3000')
    await expect(slider(page)).toHaveValue('3000')
    await expect(page.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 3,000')

    await input.fill('')
    await input.pressSequentially('-50')
    await expect(input).toHaveValue('50')
  })

  test('AC-16 멈춤을 누르면 지난 시간이 멈추고, 이어 가기를 누르면 멈춘 데서 이어진다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: '16배' }).check()
    await expect.poll(() => seconds(page), { timeout: 10_000 }).toBeGreaterThan(2)

    await page.getByRole('button', { name: '멈춤' }).click()
    const paused = await seconds(page)
    // 브라우저 프레임 30개(16배라면 계산의 시각으로 8초쯤)가 지나도 그대로다. 시계가 아니라 프레임 수로 기다린다
    await animationFrames(page, 30)
    expect(await seconds(page)).toBe(paused)

    await page.getByRole('button', { name: '이어 가기' }).click()
    await expect.poll(() => seconds(page), { timeout: 10_000 }).toBeGreaterThan(paused + 3)
  })

  test('AC-17 처음부터를 누르면 지난 시간이 0:00 으로 돌아가고 트래픽 값은 그대로다', async ({ page }) => {
    await page.goto('/')
    await slider(page).fill('1500')
    await page.getByRole('radio', { name: '16배' }).check()
    await expect.poll(() => seconds(page), { timeout: 10_000 }).toBeGreaterThan(10)
    await page.getByRole('button', { name: '멈춤' }).click()

    await page.getByRole('button', { name: '처음부터' }).click()

    await expect(elapsed(page)).toHaveText('0:00')
    await expect(page.getByRole('group', { name: /^큐,/ })).toHaveAccessibleName('큐, 괜찮음, 쌓임 0')
    await expect(slider(page)).toHaveValue('1500')
  })

  test('AC-18 빠르기를 16배로 하면 지난 시간이 1배보다 빨리 간다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: '16배' }).check()

    // 1배라면 10초가 넘게 걸릴 시각
    await expect.poll(() => seconds(page), { timeout: 5_000 }).toBeGreaterThan(30)
  })

  test('AC-26 화면 폭 390 에서 가로로 넘치지 않고, 조작 줄이 줄을 바꿔 쌓여 모두 화면 안에서 눌린다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const footer = page.getByRole('contentinfo')
    await expect(footer).toBeVisible()

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const controls = [
      slider(page),
      page.getByRole('textbox', { name: '사용자 초당 요청 수' }),
      page.getByRole('button', { name: '멈춤' }),
      page.getByRole('button', { name: '처음부터' }),
      page.getByRole('radio', { name: '16배' }),
      elapsed(page),
    ]
    for (const control of controls) {
      const box = await control.boundingBox()
      if (box === null) throw new Error('조작 줄의 부품이 그려지지 않았다')
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390)
    }
    // 누르는 곳은 손가락 하나(44) 이상
    for (const control of controls.slice(0, 5)) {
      const box = await control.boundingBox()
      expect(box?.height).toBeGreaterThanOrEqual(44)
    }

    await page.getByRole('radio', { name: '4배' }).check()
    await expect(page.getByRole('radio', { name: '4배' })).toBeChecked()
  })
})
