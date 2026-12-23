import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, nameButtonOf, opened, openFromMenu, paletteButton } from './docPage'

// 그래프 띠의 실제 배치(SPEC-005): 띠의 자리와 폭, 접힘과 캔버스 높이, 지금 선의 자리, 축이 밀린 뒤의 이름표, 폭 390,
// 포인터 선의 자리와 고른 요소의 긴 이름표(#117).
// 지금 선·이름표에는 역할이 없어 클래스와 data 속성으로 읽는다("요소 찾기"의 예외). 자리는 멈춘 뒤에 잰다

const AUTOSCALE = '자동 확장하는 API' // 모양이 "갑자기"라 5:00 에 저절로 멈춘다
// 예시 일곱과 요소의 수
const EXAMPLE_SIZES = [
  ['큐로 나눈 비동기 작업', 8],
  ['API 서버 + DB', 4],
  ['캐시를 둔 API', 5],
  [AUTOSCALE, 4],
  ['쉬다가 깨어나는 워커', 5],
  ['노드를 나눠 쓰는 API 와 워커', 5],
  ['메모리가 먼저 차는 워커', 4],
] as const

function stripOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

function kindsOf(page: Page): Locator {
  return page.getByRole('group', { name: '요소 놓기' })
}

// 놓기 줄 전체. 역할이 없는 상자라 클래스로 찾는다
function railOf(page: Page): Locator {
  return page.locator('.palette')
}

function panelOf(page: Page): Locator {
  return page.getByRole('complementary', { name: '설정' })
}

function toggleOf(page: Page): Locator {
  return stripOf(page).getByRole('button', { name: '그래프' })
}

function graphOf(page: Page): Locator {
  return stripOf(page).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
}

function elapsedOf(page: Page): Locator {
  return page.getByRole('timer', { name: '지난 시간' })
}

function labelsOf(page: Page, marker: 'now' | 'pointer' = 'now'): Locator {
  return graphOf(page).locator(`[data-marker="${marker}"] .graph-label`)
}

// 지금 선·포인터 선의 자리: 그래프 폭에 대한 비율(0 왼쪽 끝, 1 오른쪽 끝)
async function markerRatio(page: Page, marker: 'now' | 'pointer'): Promise<number> {
  const graph = await boxOf(graphOf(page))
  const line = await boxOf(graphOf(page).locator(`[data-marker="${marker}"]`))
  return (line.x - graph.x) / graph.width
}

function nowRatio(page: Page): Promise<number> {
  return markerRatio(page, 'now')
}

// 포인터를 그래프의 그 비율 자리에 올린다
async function pointAt(page: Page, ratio: number): Promise<void> {
  const graph = await boxOf(graphOf(page))
  await page.mouse.move(graph.x + graph.width * ratio, graph.y + graph.height / 2)
}

// 5분 시험을 16배로 끝까지 돌린다(저절로 멈춘다)
async function runToEnd(page: Page): Promise<void> {
  await openFromMenu(page, AUTOSCALE)
  await page.getByRole('radio', { name: '16배' }).check()
  await expect(elapsedOf(page)).toHaveText('5:00', { timeout: 60_000 })
}

async function expectLabelsInside(page: Page, marker: 'now' | 'pointer' = 'now'): Promise<void> {
  const graph = await boxOf(graphOf(page))
  await expect(labelsOf(page, marker)).toHaveCount(3)
  for (const label of await labelsOf(page, marker).all()) {
    const box = await boxOf(label)
    expect(box.x).toBeGreaterThanOrEqual(graph.x - 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(graph.x + graph.width + 0.5)
  }
}

test.describe('SPEC-005 부하 테스트 — 그래프 띠', () => {
  test('AC-15 띠가 캔버스 바로 아래에 캔버스와 같은 폭으로 펼쳐 있고, 놓기 줄과 설정 패널은 위 줄과 조작 줄 사이의 높이를 그대로 쓴다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    const strip = await boxOf(stripOf(page))
    const canvas = await boxOf(canvasOf(page))
    const top = await boxOf(page.getByRole('banner'))
    const controls = await boxOf(page.getByRole('contentinfo'))
    const rail = await boxOf(railOf(page))
    const panel = await boxOf(panelOf(page))

    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(graphOf(page)).toBeVisible()
    expect(strip.x).toBe(canvas.x)
    expect(strip.width).toBe(canvas.width)
    expect(strip.x).toBeCloseTo(rail.x + rail.width, 0)
    expect(strip.x + strip.width).toBeCloseTo(panel.x, 0)
    expect(strip.y).toBeCloseTo(canvas.y + canvas.height, 0)
    for (const side of [rail, panel]) {
      expect(side.y).toBeCloseTo(top.y + top.height, 0)
      expect(side.y + side.height).toBeCloseTo(controls.y, 0)
    }
    expect(controls.y).toBeCloseTo(strip.y + strip.height, 0)
    expect(controls.y + controls.height).toBeCloseTo(720, 0)
  })

  test('AC-16 접으면 머리 줄만 남고 캔버스가 줄어든 띠만큼 높아지고, 다시 펼치면 돌아온다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    const stripBefore = await boxOf(stripOf(page))
    const canvasBefore = await boxOf(canvasOf(page))

    await toggleOf(page).click()
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(graphOf(page)).toHaveCount(0)
    await expect(stripOf(page).getByRole('list', { name: '범례' })).toBeVisible()
    const saved = stripBefore.height - (await boxOf(stripOf(page))).height
    expect(saved).toBeGreaterThan(100)
    expect((await boxOf(canvasOf(page))).height - canvasBefore.height).toBeCloseTo(saved, 0)

    await toggleOf(page).click()
    expect(await boxOf(canvasOf(page))).toEqual(canvasBefore)
  })

  test('AC-15 1280×720 에서 띠를 펼친 채 놓기 줄의 종류 일곱과 되돌리기·다시 하기·알아보기·단축키가 스크롤 없이 다 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    const kinds = kindsOf(page)
    expect(await kinds.evaluate((list) => list.scrollHeight - list.clientHeight)).toBe(0)
    await expect(kinds.getByRole('button')).toHaveCount(7)
    const tools = ['되돌리기', '다시 하기', '알아보기', '단축키'].map((name) => railOf(page).getByRole('button', { name }))
    for (const button of [...(await kinds.getByRole('button').all()), ...tools]) {
      await expect(button).toBeInViewport({ ratio: 1 })
    }
  })

  test('화면이 낮아 놓기 줄이 모자라면 종류 목록만 스크롤되어 마지막 종류까지 놓을 수 있고, 되돌리기·다시 하기·알아보기·단축키는 늘 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 })
    await page.goto('/')
    await opened(page)
    const kinds = kindsOf(page)
    const rail = await boxOf(railOf(page))
    expect(await kinds.evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true)

    for (const name of ['되돌리기', '다시 하기', '알아보기', '단축키']) {
      const button = await boxOf(page.getByRole('button', { name }))
      expect(button.y).toBeGreaterThanOrEqual(rail.y)
      expect(button.y + button.height).toBeLessThanOrEqual(rail.y + rail.height)
    }
    await paletteButton(page, '외부 API').click()
    await expect(canvasOf(page).getByRole('group')).toHaveCount(9)
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeInViewport({ ratio: 1 })
  })

  test('AC-44·SPEC-008 AC-32 1280×720 에서 그래프를 펼친 채 예시 일곱의 블록이 처음 화면에 다 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    const canvas = await boxOf(canvasOf(page))
    for (const [name, count] of EXAMPLE_SIZES) {
      if (name !== '큐로 나눈 비동기 작업') await openFromMenu(page, name) // 처음에 열려 있는 것
      await expect(nameButtonOf(page)).toContainText(name)
      await expect(blocksOf(page)).toHaveCount(count)
      for (const block of await blocksOf(page).all()) {
        await expect(block).toBeVisible()
        const box = await boxOf(block)
        expect(box.x).toBeGreaterThanOrEqual(canvas.x)
        expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + canvas.width)
        expect(box.y).toBeGreaterThanOrEqual(canvas.y)
        expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + canvas.height)
      }
    }
  })

  test('AC-17 멈추고 재면 지금 선이 지난 시간 ÷ 5분의 자리에 있다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(elapsedOf(page)).toHaveText(/^[1-3]:/, { timeout: 30_000 })
    await page.getByRole('button', { name: '멈춤' }).click()

    const [minutes, seconds] = (await elapsedOf(page).innerText()).split(':').map(Number)
    const elapsed = minutes * 60 + seconds
    const ratio = await nowRatio(page)
    // 글자는 1초 아래를 버린다. 반 픽셀의 여유
    expect(ratio).toBeGreaterThanOrEqual(elapsed / 300 - 0.0005)
    expect(ratio).toBeLessThan((elapsed + 1) / 300 + 0.0005)
  })

  for (const width of [1280, 390]) {
    test(`AC-28 폭 ${width} 에서 끝 값으로 이어 가면 지금 선이 오른쪽 끝이고 이름표가 그래프 안에 있다`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await opened(page)
      if (width === 390) await toggleOf(page).click()
      await runToEnd(page)
      expect(await nowRatio(page)).toBeCloseTo(1, 3)
      await expectLabelsInside(page)

      // 멈춰 있을 때의 단추(이름은 "이어 가기" 또는 "끝 값으로 이어 가기")
      await page.getByRole('button', { name: /이어 가기$/ }).click()
      await expect(elapsedOf(page)).toHaveText(/^6:/, { timeout: 30_000 })
      await page.getByRole('button', { name: '멈춤' }).click()
      // 눈금 글자의 상자는 폭이 0 이라(글자가 넘쳐 보인다) 보이는지가 아니라 있는지를 본다
      await expect(graphOf(page).locator('.graph-tick').getByText('6:00', { exact: true })).toHaveCount(1)
      expect(await nowRatio(page)).toBeCloseTo(1, 3)
      await expectLabelsInside(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }

  test('AC-29 폭 390 에서 캔버스 아래에 접힌 채 있고, 펼치면 선이 보이며 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await opened(page)
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'false')
    const canvas = await boxOf(canvasOf(page))
    expect((await boxOf(stripOf(page))).y).toBeCloseTo(canvas.y + canvas.height, 0)

    await toggleOf(page).click()
    for (const line of ['traffic', 'upcoming']) {
      await expect(graphOf(page).locator(`[data-line="${line}"]`)).toHaveAttribute('d', /^M.*L/)
    }
    // 지금 선의 층은 그래프 폭 그대로 옮겨 가므로, 넘치는지는 선이 얼마쯤 간 뒤에 본다
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(elapsedOf(page)).toHaveText(/^1:/, { timeout: 30_000 })
    const graph = await boxOf(graphOf(page))
    expect(graph.x).toBeGreaterThanOrEqual(0)
    expect(graph.x + graph.width).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  for (const width of [1280, 1024, 760]) {
    test(`AC-25 폭 ${width} 에서 포인터를 올리면 그 자리에 선이 서고, 고른 요소의 이름표가 어디서든 그래프 안에 있으며, 벗어나면 사라진다`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await opened(page)
      await runToEnd(page)
      await blockNamed(page, 'API 서버').click()
      await expect(labelsOf(page).nth(1)).toContainText('처리 한도')
      await expectLabelsInside(page)

      for (const ratio of [0.002, 0.3, 0.45, 0.49, 0.51, 0.69, 0.71, 0.998]) {
        await pointAt(page, ratio)
        // 선은 가장 가까운 초에 선다(1초 = 1/300)
        await expect.poll(() => markerRatio(page, 'pointer')).toBeCloseTo(ratio, 2)
        await expectLabelsInside(page, 'pointer')
        // 두 이름표가 겹치지 않게 지금 값 이름표는 숨는다
        await expect(labelsOf(page).first()).toBeHidden()
      }
      await expect(labelsOf(page, 'pointer').nth(1)).toHaveText(/^초당 150처리 한도 [\d,]+ · 파드 \d+$/)

      await toggleOf(page).hover()
      await expect(labelsOf(page, 'pointer')).toHaveCount(0)
      await expect(labelsOf(page).first()).toBeVisible()
    })
  }

  test.describe('터치', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

    test('AC-25 누르고 있는 동안만 그 시각의 값이 뜨고, 손을 떼면 사라진다', async ({ page }) => {
      await page.goto('/')
      await opened(page)
      await toggleOf(page).click()
      const graph = await boxOf(graphOf(page))
      const touch = await page.context().newCDPSession(page)
      const point = (ratio: number) => ({ x: graph.x + graph.width * ratio, y: graph.y + graph.height / 2 })

      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0.5)] })
      await expect.poll(() => markerRatio(page, 'pointer')).toBeCloseTo(0.5, 2)
      // 옆으로 끌면 화면이 밀리지 않고 선이 따라온다
      for (const ratio of [0.6, 0.7, 0.8]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(ratio)] })
      await expect.poll(() => markerRatio(page, 'pointer')).toBeCloseTo(0.8, 2)

      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(labelsOf(page, 'pointer')).toHaveCount(0)
    })
  })
})

// 노드가 뜬 시각의 표시. 그림 안이라 역할이 없어 클래스로 찾는다
function nodeUpsOf(page: Page): Locator {
  return graphOf(page).locator('.graph-node-up')
}

test.describe('SPEC-006 클러스터 펼쳐 보기 — 그래프', () => {
  // 1024 는 그래프가 가장 짧은 폭이다(412px, 옆에 클러스터 칸)
  for (const width of [1280, 1024]) {
    test(`AC-29 AC-30 폭 ${width} 에서 노드가 뜬 시각의 글자가 서로도 지금 이름표와도 겹치지 않고, 포인터의 자리 없음이 위 칸 안에 들며 클러스터 칸은 그대로다`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 768 })
      await page.goto('/')
      await opened(page)
      await runToEnd(page)
      await blockNamed(page, 'API 서버').click()

      const graph = await boxOf(graphOf(page))
      await expect(nodeUpsOf(page)).toHaveText(['노드 2', ''])
      // 2:15·2:30 에 뜬다. 15초 뒤인 노드 3 은 글자가 겹쳐 선만 있다. 앞의 것의 선(상자의 오른쪽 끝)을 넘지 않는다
      let before = graph.x
      for (const [index, ratio] of [0.45, 0.5].entries()) {
        const box = await boxOf(nodeUpsOf(page).nth(index))
        expect((box.x + box.width - graph.x) / graph.width).toBeCloseTo(ratio, 2)
        expect(box.x).toBeGreaterThanOrEqual(before)
        before = box.x + box.width
      }
      expect((await boxOf(labelsOf(page).first())).x).toBeGreaterThanOrEqual(before - 0.5)

      const cluster = stripOf(page).getByRole('img', { name: /^EKS 클러스터\. / })
      const clusterName = (await cluster.getAttribute('aria-label')) ?? ''
      await pointAt(page, 0.4) // 2:00
      await expect(labelsOf(page, 'pointer').nth(1)).toHaveText('초당 600처리 한도 400 · 파드 4Pending 5')
      await expectLabelsInside(page, 'pointer')
      const lane = await boxOf(graphOf(page).locator('[data-lane="rate"]'))
      const label = await boxOf(labelsOf(page, 'pointer').nth(1))
      expect(label.y).toBeGreaterThanOrEqual(lane.y - 0.5)
      expect(label.y + label.height).toBeLessThanOrEqual(lane.y + lane.height)
      await expect(cluster).toHaveAccessibleName(clusterName)
    })

    test(`AC-28 폭 ${width} 에서 가장 긴 이름표도 선이 어디에 있든 그래프 안에 든다`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 768 })
      await page.goto('/')
      await opened(page)
      await runToEnd(page)
      await blockNamed(page, 'API 서버').click()
      for (const ratio of [0.002, 0.45, 0.497, 0.503, 0.6, 0.998]) {
        await pointAt(page, ratio)
        await expect.poll(() => markerRatio(page, 'pointer')).toBeCloseTo(ratio, 2)
        // 이만큼 큰 구성은 5분 안에 만들기 어려워 글자만 바꿔 폭을 본다
        const box = await labelsOf(page, 'pointer').nth(1).evaluate((label) => {
          const longest = label.cloneNode()
          if (!(longest instanceof HTMLElement)) throw new Error('이름표가 아니다')
          for (const text of ['초당 20,000', '처리 한도 20,000 · 파드 100+12', 'Pending 999,760']) longest.append(Object.assign(document.createElement('span'), { textContent: text }))
          label.replaceWith(longest)
          const { left, right } = longest.getBoundingClientRect()
          longest.replaceWith(label)
          return { left, right }
        })
        const graph = await boxOf(graphOf(page))
        expect(box.left).toBeGreaterThanOrEqual(graph.x - 0.5)
        expect(box.right).toBeLessThanOrEqual(graph.x + graph.width + 0.5)
      }
    })
  }
})
