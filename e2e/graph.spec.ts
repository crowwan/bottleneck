import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, cardOf, elementGraphOf, graphButtonOf, nameButtonOf, opened, openFromMenu, openGraph, openGroup, overviewOf, paletteButton } from './docPage'

// 그래프의 실제 배치(SPEC-005, 나누기는 SPEC-014 #307): 그래프 판의 자리와 폭, 작은 그래프, 지금 선의 자리, 축이 밀린 뒤의 이름표, 폭 390 의 띠,
// 포인터 선의 자리와 카드 안 요소 그래프의 긴 이름표.
// 지금 선·이름표에는 역할이 없어 클래스와 data 속성으로 읽는다("요소 찾기"의 예외). 자리는 멈춘 뒤에 잰다

const AUTOSCALE = '자동 확장하는 API' // 모양이 "갑자기"라 5:00 에 저절로 멈춘다
// 예시 열과 요소의 수
const EXAMPLE_SIZES = [
  ['큐로 나눈 비동기 작업', 8],
  ['API 서버 + DB', 4],
  ['캐시를 둔 API', 5],
  [AUTOSCALE, 4],
  ['쉬다가 깨어나는 워커', 5],
  ['노드를 나눠 쓰는 API 와 워커', 5],
  ['메모리가 먼저 차는 워커', 4],
  ['두 리전에 나눈 서비스', 9],
  ['리전 하나가 죽는 서비스', 9],
  ['배포하는 동안의 서비스', 4],
] as const

// 그래프 판, 좁은 화면은 그래프 띠
function sheetOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

function kindsOf(page: Page): Locator {
  return page.getByRole('group', { name: '요소 놓기' })
}

// 놓기 줄 전체. 역할이 없는 상자라 클래스로 찾는다
function railOf(page: Page): Locator {
  return page.locator('.palette')
}

function elapsedOf(page: Page): Locator {
  return page.getByRole('timer', { name: '지난 시간' })
}

function labelsOf(graph: Locator, marker: 'now' | 'pointer' = 'now'): Locator {
  return graph.locator(`[data-marker="${marker}"] .graph-label`)
}

// 지금 선·포인터 선의 자리: 그래프 폭에 대한 비율(0 왼쪽 끝, 1 오른쪽 끝)
async function markerRatio(graph: Locator, marker: 'now' | 'pointer' = 'now'): Promise<number> {
  const whole = await boxOf(graph)
  const line = await boxOf(graph.locator(`[data-marker="${marker}"]`))
  return (line.x - whole.x) / whole.width
}

// 포인터를 그래프의 그 비율 자리에 올린다
async function pointAt(page: Page, graph: Locator, ratio: number): Promise<void> {
  const box = await boxOf(graph)
  await page.mouse.move(box.x + box.width * ratio, box.y + box.height / 2)
}

// 5분 시험을 16배로 끝까지 돌린다(저절로 멈춘다)
async function runToEnd(page: Page): Promise<void> {
  await openFromMenu(page, AUTOSCALE)
  await page.getByRole('radio', { name: '16배' }).check()
  await expect(elapsedOf(page)).toHaveText('5:00', { timeout: 60_000 })
}

async function expectLabelsInside(graph: Locator, marker: 'now' | 'pointer' = 'now'): Promise<void> {
  const whole = await boxOf(graph)
  await expect(labelsOf(graph, marker)).not.toHaveCount(0)
  for (const label of await labelsOf(graph, marker).all()) {
    const box = await boxOf(label)
    expect(box.x).toBeGreaterThanOrEqual(whole.x - 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(whole.x + whole.width + 0.5)
  }
}

// 이름표가 그래프 안에 있고, 그리는 곳(두 칸)의 위에서 끝난다
async function expectLabelsAboveLanes(graph: Locator, when: string, marker: 'now' | 'pointer' = 'now'): Promise<void> {
  await expectLabelsInside(graph, marker)
  const lane = await boxOf(graph.locator('[data-lane="rate"]'))
  for (const label of await labelsOf(graph, marker).all()) {
    const box = await boxOf(label)
    expect(box.y + box.height, `${when}: ${await label.textContent()}`).toBeLessThanOrEqual(lane.y + 0.5)
  }
}

test.describe('SPEC-014 그래프 판과 작은 그래프(SPEC-005 의 규칙)', () => {
  for (const width of [1280, 1024, 760]) {
    test(`AC-20 폭 ${width} 에서 처음에 접혀 있고, 작은 그래프를 누르면 판이 조작 조각 바로 위에 같은 폭으로 뜨고, 다시 누르거나 G 를 누르면 접힌다. 캔버스와 놓기 줄의 크기는 그대로다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/')
      await opened(page)
      await expect(graphButtonOf(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(sheetOf(page)).toHaveCount(0)
      const before = [await boxOf(railOf(page)), await boxOf(canvasOf(page))]

      await graphButtonOf(page).click()
      await expect(overviewOf(page)).toBeVisible()
      const sheet = await boxOf(sheetOf(page))
      const controls = await boxOf(page.getByRole('region', { name: '조작', exact: true }))
      expect([sheet.x, sheet.width]).toEqual([controls.x, controls.width])
      expect(controls.y - (sheet.y + sheet.height)).toBeCloseTo(12, 0) // --piece-gap
      expect(sheet.height).toBe(176) // --sheet-graph-h. 안쪽 영역이 이 값으로 구해진다
      // 그래프가 판 안에 다 든다
      const graph = await boxOf(overviewOf(page))
      expect(graph.y).toBeGreaterThan(sheet.y)
      expect(graph.y + graph.height).toBeLessThan(sheet.y + sheet.height)
      expect([await boxOf(railOf(page)), await boxOf(canvasOf(page))]).toEqual(before)

      await graphButtonOf(page).click()
      await expect(sheetOf(page)).toHaveCount(0)
      await page.keyboard.press('g')
      await expect(sheetOf(page)).toBeVisible()
      await page.keyboard.press('g')
      await expect(sheetOf(page)).toHaveCount(0)
    })
  }

  test('AC-24 무너진 뒤 작은 그래프의 축 아래에 빨간 줄이 단추 안에 보인다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, AUTOSCALE)
    const downs = graphButtonOf(page).locator('[data-line="down"]')
    await expect(downs).toHaveCount(0)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(elapsedOf(page)).toHaveText(/^2:/, { timeout: 30_000 })
    await page.getByRole('button', { name: '멈춤' }).click()

    await expect(downs).toHaveCount(1)
    const [button, down, lines] = [await boxOf(graphButtonOf(page)), await boxOf(downs), await boxOf(graphButtonOf(page).locator('[data-line="traffic"]'))]
    expect(down.width).toBeGreaterThan(5)
    expect(down.y).toBeGreaterThanOrEqual(lines.y + lines.height - 1)
    expect(down.y + down.height).toBeLessThan(button.y + button.height)
    expect(down.x + down.width).toBeLessThan(button.x + button.width)
    expect(await downs.evaluate((path) => getComputedStyle(path).stroke)).toBe('rgb(200, 30, 30)') // --color-down
  })

  test('AC-15 1280×720 에서 놓기 줄의 종류 여덟과 되돌리기·다시 하기·알아보기·언어·단축키가 스크롤 없이 다 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    const kinds = kindsOf(page)
    expect(await kinds.evaluate((list) => list.scrollHeight - list.clientHeight)).toBe(0)
    await expect(kinds.getByRole('button')).toHaveCount(8)
    const tools = ['되돌리기', '다시 하기', '알아보기', 'Switch to English', '단축키'].map((name) => railOf(page).getByRole('button', { name }))
    for (const button of [...(await kinds.getByRole('button').all()), ...tools]) {
      await expect(button).toBeInViewport({ ratio: 1 })
    }
  })

  test('화면이 낮아 놓기 줄이 모자라면 종류 목록만 스크롤되어 마지막 종류까지 놓을 수 있고, 되돌리기·다시 하기·알아보기·언어·단축키는 늘 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 })
    await page.goto('/')
    await opened(page)
    const kinds = kindsOf(page)
    const rail = await boxOf(railOf(page))
    expect(await kinds.evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true)

    for (const name of ['되돌리기', '다시 하기', '알아보기', 'Switch to English', '단축키']) {
      const button = await boxOf(page.getByRole('button', { name }))
      expect(button.y).toBeGreaterThanOrEqual(rail.y)
      expect(button.y + button.height).toBeLessThanOrEqual(rail.y + rail.height)
    }
    await paletteButton(page, '외부 API').click()
    await expect(canvasOf(page).getByRole('group')).toHaveCount(9)
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeInViewport({ ratio: 1 })
  })

  test('AC-44·SPEC-008 AC-32 1280×720 에서 예시 열의 블록이 처음 화면에 다 있다(SPEC-014 로 바뀜: 그래프는 접혀 있다)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await expect(graphButtonOf(page)).toHaveAttribute('aria-expanded', 'false')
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
    await openGraph(page)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(elapsedOf(page)).toHaveText(/^[1-3]:/, { timeout: 30_000 })
    await page.getByRole('button', { name: '멈춤' }).click()

    const [minutes, seconds] = (await elapsedOf(page).innerText()).split(':').map(Number)
    const elapsed = minutes * 60 + seconds
    const ratio = await markerRatio(overviewOf(page))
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
      await openGraph(page)
      await runToEnd(page)
      expect(await markerRatio(overviewOf(page))).toBeCloseTo(1, 3)
      await expectLabelsInside(overviewOf(page))

      // 멈춰 있을 때의 단추(이름은 "이어 가기" 또는 "끝 값으로 이어 가기")
      await page.getByRole('button', { name: /이어 가기$/ }).click()
      await expect(elapsedOf(page)).toHaveText(/^6:/, { timeout: 30_000 })
      await page.getByRole('button', { name: '멈춤' }).click()
      // 눈금 글자의 상자는 폭이 0 이라(글자가 넘쳐 보인다) 보이는지가 아니라 있는지를 본다
      await expect(overviewOf(page).locator('.graph-tick').getByText('6:00', { exact: true })).toHaveCount(1)
      expect(await markerRatio(overviewOf(page))).toBeCloseTo(1, 3)
      await expectLabelsInside(overviewOf(page))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }

  test('AC-29 폭 390 에서 캔버스 아래에 접힌 채 있고, 펼치면 선이 보이며 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await opened(page)
    await expect(graphButtonOf(page)).toHaveAttribute('aria-expanded', 'false')
    const canvas = await boxOf(canvasOf(page))
    expect((await boxOf(sheetOf(page))).y).toBeCloseTo(canvas.y + canvas.height, 0)

    await graphButtonOf(page).click()
    for (const line of ['traffic', 'upcoming']) {
      await expect(overviewOf(page).locator(`[data-line="${line}"]`)).toHaveAttribute('d', /^M.*L/)
    }
    // 지금 선의 층은 그래프 폭 그대로 옮겨 가므로, 넘치는지는 선이 얼마쯤 간 뒤에 본다
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(elapsedOf(page)).toHaveText(/^1:/, { timeout: 30_000 })
    const graph = await boxOf(overviewOf(page))
    expect(graph.x).toBeGreaterThanOrEqual(0)
    expect(graph.x + graph.width).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  for (const width of [1280, 760]) {
    test(`AC-25 폭 ${width} 에서 판과 카드의 그래프에 포인터를 올리면 그 자리에 선이 서고, 이름표가 어디서든 그래프 안에 있으며, 벗어나면 사라진다`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await opened(page)
      await openGraph(page)
      await runToEnd(page)
      await blockNamed(page, 'API 서버').click()

      for (const graph of [overviewOf(page), elementGraphOf(page)]) {
        await expectLabelsInside(graph)
        for (const ratio of [0.002, 0.3, 0.45, 0.49, 0.51, 0.69, 0.71, 0.998]) {
          await pointAt(page, graph, ratio)
          // 선은 가장 가까운 초에 선다(1초 = 1/300)
          await expect.poll(() => markerRatio(graph, 'pointer')).toBeCloseTo(ratio, 2)
          await expectLabelsInside(graph, 'pointer')
          // 두 이름표가 겹치지 않게 지금 값 이름표는 숨는다
          await expect(labelsOf(graph).first()).toBeHidden()
        }
        await page.mouse.move(400, 90)
        await expect(labelsOf(graph, 'pointer')).toHaveCount(0)
        await expect(labelsOf(graph).first()).toBeVisible()
      }
      await pointAt(page, overviewOf(page), 0.998)
      await expect(labelsOf(overviewOf(page), 'pointer').nth(1)).toHaveText('트래픽 초당 150')
      await pointAt(page, elementGraphOf(page), 0.998)
      await expect(labelsOf(elementGraphOf(page), 'pointer').nth(1)).toHaveText(/^들어오는 양 초당 150처리 한도 [\d,]+ · 파드 \d+$/)
    })
  }

  for (const width of [1280, 760]) {
    test(`AC-34 폭 ${width} 에서 선의 이름과 지금 값이 판과 카드의 그래프에서 선을 덮지 않는다(처음 · 반을 넘은 뒤 · 끝)`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await opened(page)
      await openFromMenu(page, AUTOSCALE)
      await openGraph(page)
      await blockNamed(page, 'API 서버').click()
      const running = page.getByRole('radio', { name: '16배' })
      for (const [when, shown] of [['처음', /^0:[1-5]/], ['반을 넘은 뒤', /^2:[345]/], ['끝', '5:00']] as const) {
        if (when === '반을 넘은 뒤') await page.getByRole('button', { name: '이어 가기' }).click()
        if (when === '끝') await page.getByRole('button', { name: '이어 가기' }).click()
        await running.check()
        await expect(elapsedOf(page)).toHaveText(shown, { timeout: 60_000 })
        if (when !== '끝') await page.getByRole('button', { name: '멈춤' }).click()

        for (const graph of [overviewOf(page), elementGraphOf(page)]) {
          await expectLabelsAboveLanes(graph, when)
        }
        // 카드의 선 이름은 그래프 위의 한 줄이다
        const names = await boxOf(cardOf(page).getByText('들어오는 양', { exact: true }).last())
        expect(names.y + names.height, when).toBeLessThanOrEqual((await boxOf(elementGraphOf(page))).y + 0.5)
      }
    })
  }

  for (const width of [390, 360]) {
    test(`SPEC-005 폭 ${width} 의 그래프 띠에서 지금 이름표와 포인터의 이름표가 선과 면을 덮지 않는다(처음 · 반을 넘은 뒤 · 끝)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.clock.install({ time: '2026-01-01T00:00:00' })
      await page.goto('/')
      await opened(page)
      await page.clock.pauseAt('2026-01-01T00:10:00')
      await openFromMenu(page, AUTOSCALE)
      await openGraph(page)
      await page.getByRole('radio', { name: '16배' }).check()

      const graph = overviewOf(page)
      // 16배라 1초를 넘기면 시험의 16초가 간다
      for (const [when, wait, shown] of [
        ['처음', 2000, /^0:[1-5]/],
        ['반을 넘은 뒤', 8000, /^2:[345]/],
        ['끝', 12_000, '5:00'],
      ] as const) {
        await page.clock.runFor(wait)
        await expect(elapsedOf(page)).toHaveText(shown)
        await expect(labelsOf(graph)).toHaveCount(3)
        if (when === '반을 넘은 뒤') await expect(labelsOf(graph).last()).toHaveText(/^응답 .+ · 오류 \d/)
        await expectLabelsAboveLanes(graph, when)
      }
      for (const ratio of [0.002, 0.49, 0.51, 0.998]) {
        await pointAt(page, graph, ratio)
        await expect.poll(() => markerRatio(graph, 'pointer')).toBeCloseTo(ratio, 2)
        await expectLabelsAboveLanes(graph, `포인터 ${ratio}`, 'pointer')
      }
    })
  }

  test.describe('터치', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

    test('AC-25 누르고 있는 동안만 그 시각의 값이 뜨고, 손을 떼면 사라진다', async ({ page }) => {
      await page.goto('/')
      await opened(page)
      await graphButtonOf(page).click()
      const graph = await boxOf(overviewOf(page))
      const touch = await page.context().newCDPSession(page)
      const point = (ratio: number) => ({ x: graph.x + graph.width * ratio, y: graph.y + graph.height / 2 })

      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0.5)] })
      await expect.poll(() => markerRatio(overviewOf(page), 'pointer')).toBeCloseTo(0.5, 2)
      // 옆으로 끌면 화면이 밀리지 않고 선이 따라온다
      for (const ratio of [0.6, 0.7, 0.8]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(ratio)] })
      await expect.poll(() => markerRatio(overviewOf(page), 'pointer')).toBeCloseTo(0.8, 2)

      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(labelsOf(overviewOf(page), 'pointer')).toHaveCount(0)
    })
  })
})

// 노드가 뜬 시각의 표시. 그림 안이라 역할이 없어 클래스로 찾는다
function nodeUpsOf(page: Page): Locator {
  return elementGraphOf(page).locator('.graph-node-up')
}

test.describe('SPEC-006 클러스터 펼쳐 보기 — 카드의 요소 그래프(SPEC-014)', () => {
  test('AC-29 AC-30 노드가 뜬 시각의 글자가 서로도 지금 이름표와도 겹치지 않고, 가장 긴 이름표도 그래프 안에 들며 클러스터 칸은 그대로다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 768 })
    await page.goto('/')
    await opened(page)
    await runToEnd(page)
    await blockNamed(page, 'API 서버').click()

    const element = elementGraphOf(page)
    const graph = await boxOf(element)
    await expect(nodeUpsOf(page)).toHaveText(['노드 2', ''])
    // 2:15·2:30 에 뜬다. 15초 뒤인 노드 3 은 글자가 겹쳐 선만 있다. 앞의 것의 선(상자의 오른쪽 끝)을 넘지 않는다
    let before = graph.x
    for (const [index, ratio] of [0.45, 0.5].entries()) {
      const box = await boxOf(nodeUpsOf(page).nth(index))
      expect((box.x + box.width - graph.x) / graph.width).toBeCloseTo(ratio, 2)
      expect(box.x).toBeGreaterThanOrEqual(before)
      before = box.x + box.width
    }
    expect((await boxOf(labelsOf(element).first())).x).toBeGreaterThanOrEqual(before - 0.5)

    await openGroup(page, '클러스터')
    const cluster = page.getByRole('img', { name: /^EKS 클러스터\. / })
    const clusterName = (await cluster.getAttribute('aria-label')) ?? ''
    await pointAt(page, element, 0.4) // 2:00
    const values = labelsOf(element, 'pointer').nth(1)
    await expect(values).toHaveText('들어오는 양 초당 600처리 한도 400 · 파드 4Pending 5')
    const lane = await boxOf(element.locator('[data-lane="rate"]'))
    const label = await boxOf(values)
    expect(label.y).toBeGreaterThanOrEqual(lane.y - 0.5)
    expect(label.y + label.height).toBeLessThanOrEqual(lane.y + lane.height)
    await expect(cluster).toHaveAccessibleName(clusterName)

    for (const ratio of [0.002, 0.45, 0.497, 0.503, 0.6, 0.998]) {
      await pointAt(page, element, ratio)
      await expect.poll(() => markerRatio(element, 'pointer')).toBeCloseTo(ratio, 2)
      // 이만큼 큰 구성은 5분 안에 만들기 어려워 글자만 바꿔 폭을 본다. 앞의 견본은 그대로 둔다
      const box = await values.evaluate((shown) => {
        const longest = shown.cloneNode(true)
        if (!(longest instanceof HTMLElement)) throw new Error('이름표가 아니다')
        for (const [index, text] of ['들어오는 양 초당 20,000', '처리 한도 20,000 · 파드 100+12'].entries()) longest.children[index].lastChild?.replaceWith(text)
        shown.replaceWith(longest)
        const { left, right } = longest.getBoundingClientRect()
        longest.replaceWith(shown)
        return { left, right }
      })
      expect(box.left).toBeGreaterThanOrEqual(graph.x - 0.5)
      expect(box.right).toBeLessThanOrEqual(graph.x + graph.width + 0.5)
    }
  })
})
