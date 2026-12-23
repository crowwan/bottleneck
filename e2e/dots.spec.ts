import { expect, test, type Locator, type Page } from '@playwright/test'
import { opened } from './docPage'

// 흐르는 점을 실제 브라우저(빌드 결과)에서 본다: 수, 모양(채운 점·빈 고리·빨강), 동작 줄이기, 멈춤, 확대.
// 연결 선은 이름("호출: 사용자에서 ALB까지")으로 찾는다. 점은 장식이라 역할·이름이 없어(aria-hidden)
// 그 선 안의 점 무리(.connection-dots)와 원을 클래스로 읽는다("요소 찾기"의 예외: 글자로 드러나지 않는 그림).
// 기다림은 시간에 기대지 않는다: expect.poll·toPass 로 다시 해 보고, 멈춤 확인은 브라우저 프레임 수로 기다린다

const CONNECTIONS = [
  '호출: 사용자에서 ALB까지',
  '호출: ALB에서 API 서버까지',
  '호출: API 서버에서 캐시까지',
  '호출: 캐시에서 DB까지',
  '넣기: API 서버에서 큐까지',
  '꺼내기: 큐에서 작업 처리까지',
  '호출: 작업 처리에서 외부 AI API까지',
]
const MAX_DOTS_PER_CONNECTION = 12 // src/dots/dots.ts

function connection(page: Page, name: string): Locator {
  return page.getByRole('img', { name })
}

function dotsOn(page: Page, name: string): Locator {
  return connection(page, name).locator('.connection-dots circle')
}

function allDots(page: Page): Locator {
  return page.locator('.connection-dots circle')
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

// 연결 하나의 점 자리(화면 좌표)
async function positions(page: Page, name: string): Promise<string[]> {
  return dotsOn(page, name).evaluateAll((circles) =>
    circles.map((circle) => `${circle.getAttribute('cx')},${circle.getAttribute('cy')}`),
  )
}

// 첫 점의 칠·선·반지름과, 토큰이 실제로 갖는 색(같은 rgb 표기로 비교하려고 브라우저에서 풀어 쓴다)
async function dotStyle(page: Page, name: string) {
  return dotsOn(page, name)
    .first()
    .evaluate((circle) => {
      const style = getComputedStyle(circle)
      const probe = document.createElement('span')
      document.body.append(probe)
      const color = (token: string) => {
        probe.style.color = `var(${token})`
        return getComputedStyle(probe).color
      }
      const tokens = {
        ink: color('--color-ink'),
        down: color('--color-down'),
        canvas: color('--color-canvas'),
        r: getComputedStyle(document.documentElement).getPropertyValue('--dot-r').trim(),
        rHot: getComputedStyle(document.documentElement).getPropertyValue('--dot-r-hot').trim(),
      }
      probe.remove()
      return { fill: style.fill, stroke: style.stroke, r: style.getPropertyValue('r'), tokens }
    })
}

function slider(page: Page): Locator {
  return page.getByRole('slider', { name: '사용자 트래픽' })
}

test.describe('SPEC-002 흐름 보기 — 흐르는 점', () => {
  test('AC-10 초당 500 에서 연결마다 점이 흐르고, 연결 하나의 점은 상한을 넘지 않는다', async ({ page }) => {
    await page.goto('/')

    for (const name of CONNECTIONS) {
      await expect.poll(() => dotsOn(page, name).count()).toBeGreaterThan(0)
      expect(await dotsOn(page, name).count()).toBeLessThanOrEqual(MAX_DOTS_PER_CONNECTION)
    }
  })

  test('AC-10 트래픽을 0 으로 내리면 점이 없고, 2,000 으로 올리면 500 보다 점이 많다', async ({ page }) => {
    await page.goto('/')
    // 초당 500: √500 ÷ 6 ≈ 3.7 → 4개
    await expect.poll(() => dotsOn(page, CONNECTIONS[0]).count()).toBe(4)

    await slider(page).fill('0')
    await expect.poll(() => allDots(page).count()).toBe(0)

    // 초당 2,000: √2000 ÷ 6 ≈ 7.5 → 7개
    await slider(page).fill('2000')
    await expect.poll(() => dotsOn(page, CONNECTIONS[0]).count()).toBe(7)
  })

  test('AC-11 호출의 점은 먹색으로 채운 점, 넣기·꺼내기의 점은 바닥색으로 비운 고리다', async ({ page }) => {
    await page.goto('/')
    await expect.poll(() => dotsOn(page, '넣기: API 서버에서 큐까지').count()).toBeGreaterThan(0)

    const call = await dotStyle(page, '호출: 사용자에서 ALB까지')
    expect(call.fill).toBe(call.tokens.ink)
    expect(call.r).toBe(call.tokens.r)

    for (const name of ['넣기: API 서버에서 큐까지', '꺼내기: 큐에서 작업 처리까지']) {
      const ring = await dotStyle(page, name)
      expect(ring.fill).toBe(ring.tokens.canvas)
      expect(ring.stroke).toBe(ring.tokens.ink)
    }
  })

  test('AC-11 초당 1,500 에서 무너진 DB 와 따라 무너진 API 서버로 가는 점은 빨갛고 크다', async ({ page }) => {
    await page.goto('/')
    await slider(page).fill('1500')
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(page.getByRole('group', { name: /^DB,/ })).toHaveAccessibleName(/^DB, 먼저 무너짐,/, { timeout: 15_000 })
    await expect(page.getByRole('group', { name: /^API 서버,/ })).toHaveAccessibleName(/^API 서버, 따라 무너짐,/, {
      timeout: 15_000,
    })

    for (const name of ['호출: 캐시에서 DB까지', '호출: ALB에서 API 서버까지']) {
      await expect(async () => {
        const hot = await dotStyle(page, name)
        expect(hot.fill).toBe(hot.tokens.down)
        expect(hot.r).toBe(hot.tokens.rHot)
      }).toPass()
    }
    // 괜찮은 ALB 로 가는 점은 평소 점이다
    const calm = await dotStyle(page, '호출: 사용자에서 ALB까지')
    expect(calm.fill).toBe(calm.tokens.ink)
  })

  test('AC-12 동작 줄이기가 켜져 있으면 점이 없고, 지난 시간은 계속 간다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    await expect(page.getByRole('timer', { name: '지난 시간' })).toHaveText('0:02', { timeout: 10_000 })
    expect(await allDots(page).count()).toBe(0)
  })

  test('AC-12 도는 중에 동작 줄이기를 켜면 점이 사라지고, 끄면 다시 흐른다', async ({ page }) => {
    await page.goto('/')
    await expect.poll(() => allDots(page).count()).toBeGreaterThan(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => allDots(page).count()).toBe(0)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect.poll(() => allDots(page).count()).toBeGreaterThan(0)
  })

  test('AC-16 멈춤을 누르면 점이 멈추고, 이어 가기를 누르면 다시 흐른다', async ({ page }) => {
    await page.goto('/')
    const name = CONNECTIONS[0]
    await expect.poll(() => dotsOn(page, name).count()).toBeGreaterThan(0)

    await page.getByRole('button', { name: '멈춤' }).click()
    // 멈춘 뒤 점은 잠깐(고리의 마지막 알림 뒤 0.1초) 더 가고 선다. 10프레임 사이에 자리가 그대로일 때까지 다시 본다
    await expect(async () => {
      const before = await positions(page, name)
      await animationFrames(page, 10)
      expect(await positions(page, name)).toEqual(before)
    }).toPass()
    const stopped = await positions(page, name)
    await animationFrames(page, 30)
    expect(await positions(page, name)).toEqual(stopped)

    await page.getByRole('button', { name: '이어 가기' }).click()
    await expect.poll(() => positions(page, name)).not.toEqual(stopped)
  })

  test('점은 확대·밀기와 같이 움직여 늘 연결 선 위에 있다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    const name = CONNECTIONS[0]
    await expect.poll(() => dotsOn(page, name).count()).toBeGreaterThan(0)

    const canvas = await page.getByRole('region', { name: '캔버스' }).boundingBox()
    if (canvas === null) throw new Error('캔버스가 그려지지 않았다')
    await page.mouse.move(canvas.x + 24, canvas.y + 24)
    for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, -300)

    await expect(async () => {
      // 사용자 → ALB 는 가로 선이다. 점의 가운데는 선의 높이에 있고, 선의 가로 범위 안에 있다
      const line = await connection(page, name).locator('path.connection-line').boundingBox()
      const dots = await dotsOn(page, name).evaluateAll((circles) =>
        circles.map((circle) => {
          const box = circle.getBoundingClientRect()
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        }),
      )
      if (line === null) throw new Error('연결 선이 그려지지 않았다')
      expect(dots.length).toBeGreaterThan(0)
      for (const dot of dots) {
        expect(Math.abs(dot.y - (line.y + line.height / 2))).toBeLessThan(1)
        expect(dot.x).toBeGreaterThanOrEqual(line.x - 1)
        expect(dot.x).toBeLessThanOrEqual(line.x + line.width + 1)
      }
    }).toPass()
  })
})
