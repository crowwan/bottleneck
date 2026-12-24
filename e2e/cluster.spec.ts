import { expect, test, type Locator, type Page } from '@playwright/test'
import { clusterOf, hiddenHeight, middleOf, openCluster, outsideOf, pageWidth, pickApi, podsOf, stripOf } from './clusterPage'
import { blockNamed, blocksOf, boxOf, canvasOf, exportFile, importFile, nameButtonOf, opened, openFromMenu, openGraph } from './docPage'

// 그래프 띠의 클러스터 칸의 실제 배치(SPEC-006 #141): 그래프의 오른쪽·아래, 색과 대비,
// 폭 1024 미만과 390(띠를 펼칠 때 블록의 자리도), 칸이 있을 때 예시 일곱의 블록.
// 노드 상자가 몇이나 드는지, 넘칠 때, 넓은 글꼴은 e2e/cluster-size.spec.ts.
// 예시의 정확한 시각에 기대지 않고 그 모습이 되기를 기다린다

const AUTOSCALE = '자동 확장하는 API'
// EKS 컴퓨트를 가진 예시 일곱과 요소의 수, 고를 컴퓨트의 이름
const EXAMPLE_SIZES = [
  ['큐로 나눈 비동기 작업', 8, 'API 서버'],
  ['API 서버 + DB', 4, 'API 서버'],
  ['캐시를 둔 API', 5, 'API 서버'],
  [AUTOSCALE, 4, 'API 서버'],
  ['쉬다가 깨어나는 워커', 5, 'API 서버'],
  ['노드를 나눠 쓰는 API 와 워커', 5, 'api'],
  ['메모리가 먼저 차는 워커', 4, '워커'],
] as const

function graphOf(page: Page): Locator {
  return stripOf(page).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
}

function toggleOf(page: Page): Locator {
  return stripOf(page).getByRole('button', { name: '그래프' })
}

// 캔버스의 크기가 바뀐 것을 React Flow 가 재고 그 결과가 그려질 때까지(프레임 셋). "그대로다"는 기다릴 바뀜이 없어 프레임으로 기다린다
async function afterResize(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 3; frame += 1) await new Promise((resolve) => requestAnimationFrame(resolve))
  })
}

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
  if (width >= 760) await openGraph(page)
}

test.describe('SPEC-006 클러스터 펼쳐 보기 — 클러스터 칸', () => {
  test('AC-17 1280×720 에서 EKS 를 고르면 그래프 오른쪽에 칸이 붙고 띠의 높이는 그대로이며, 풀면 그래프가 띠의 폭 전체로 돌아온다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openFromMenu(page, AUTOSCALE)
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    const stripBefore = await boxOf(stripOf(page))
    const graphBefore = await boxOf(graphOf(page))

    await pickApi(page)
    const graph = await boxOf(graphOf(page))
    const cluster = await boxOf(clusterOf(page))
    expect(cluster.x).toBeGreaterThanOrEqual(graph.x + graph.width)
    expect(cluster.x + cluster.width).toBeCloseTo(graphBefore.x + graphBefore.width, 0)
    expect(cluster.y).toBeCloseTo(graph.y, 0)
    expect(cluster.height).toBeCloseTo(graph.height, 0)
    expect(graph.width).toBeLessThan(graphBefore.width - 250)
    expect(await boxOf(stripOf(page))).toEqual(stripBefore)

    await page.keyboard.press('Escape')
    await expect(clusterOf(page)).toHaveCount(0)
    expect(await boxOf(graphOf(page))).toEqual(graphBefore)
  })

  test('AC-19 AC-23 더 많으면 칸 안에서만 세로로 스크롤하고 띠의 높이는 그대로다. 자리 없는 파드가 100만이어도 열린다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openCluster(page, { count: 1_000_000, requests: { cpu: 240, memory: 256 }, nodeMax: 30 }) // 노드마다 여덟
    const strip = await boxOf(stripOf(page))
    await pickApi(page)

    expect((await boxOf(stripOf(page))).height).toBe(strip.height)
    expect(await hiddenHeight(page)).toBeGreaterThan(0)
    expect(await middleOf(page).evaluate((middle) => middle.scrollWidth - middle.clientWidth)).toBe(0)
    await expect(podsOf(page, 'waiting')).toHaveCount(8)
    await expect(clusterOf(page).getByText('+999,752')).toBeInViewport({ ratio: 1 })
    await expect(clusterOf(page).getByText('Pending 999,760')).toBeInViewport({ ratio: 1 })
    await expect(clusterOf(page).getByText('Running')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720)
  })

  test('AC-21 AC-27 무너진 동안 Running 인 칸이 문제 색이고, 글자는 4.5:1, 상자와 칸의 선은 3:1 을 넘는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openFromMenu(page, AUTOSCALE)
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    await pickApi(page)
    const runningColor = () => podsOf(page, 'running').first().evaluate((pod) => getComputedStyle(pod).backgroundColor)
    const colorOf = (token: string) =>
      page.evaluate((name) => {
        const probe = document.createElement('i')
        probe.style.color = `var(${name})`
        document.body.append(probe)
        const { color } = getComputedStyle(probe)
        probe.remove()
        return color
      }, token)
    expect(await runningColor()).toBe(await colorOf('--color-ink'))

    await page.getByRole('radio', { name: '16배' }).check()
    await expect.poll(() => podsOf(page, 'waiting').count(), { timeout: 60_000 }).toBeGreaterThan(0)
    await page.getByRole('button', { name: '멈춤' }).click()
    await expect(podsOf(page, 'waiting').first()).toBeVisible()
    expect(await runningColor()).toBe(await colorOf('--color-down'))
    // 범례의 견본은 먹 그대로다
    expect(await clusterOf(page).locator('.cluster-legend [data-pod="running"]').evaluate((pod) => getComputedStyle(pod).backgroundColor)).toBe(await colorOf('--color-ink'))

    // 띠의 흰 바탕과의 대비
    const ratios = await clusterOf(page).evaluate((cluster) => {
      const luminance = (color: string) => {
        const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
          const value = Number(part) / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const strip = cluster.closest('.graph-strip')
      if (strip === null) throw new Error('띠가 없다')
      const back = luminance(getComputedStyle(strip).backgroundColor)
      const contrast = (color: string) => {
        const [light, dark] = [luminance(color), back].sort((a, b) => b - a)
        return (light + 0.05) / (dark + 0.05)
      }
      const styles = (selector: string) => [...cluster.querySelectorAll(selector)].map((part) => getComputedStyle(part))
      return {
        texts: styles('b, span').map(({ color }) => contrast(color)),
        lines: styles('[data-pod], [data-box="ready"], [data-box="starting"]').map(({ borderTopColor }) => contrast(borderTopColor)),
      }
    })
    expect(Math.min(...ratios.texts)).toBeGreaterThanOrEqual(4.5)
    expect(Math.min(...ratios.lines)).toBeGreaterThanOrEqual(3)
  })

  for (const width of [1000, 760]) {
    test(`AC-24 폭 ${width} 에서 칸이 그래프 아래에 있고 가로로 넘치지 않으며, 노드 셋과 Pending 이 다 보인다`, async ({ page }) => {
      await visit(page, width, 844)
      await openCluster(page, { count: 14, nodeMax: 3 })
      const graphBefore = await boxOf(graphOf(page))
      const { height } = await boxOf(canvasOf(page))
      const block = await boxOf(blockNamed(page, 'API 서버'))
      await pickApi(page)

      const graph = await boxOf(graphOf(page))
      const cluster = await boxOf(clusterOf(page))
      // 띠가 높아져도 캔버스의 크기와 누른 블록의 자리는 그대로다(SPEC-014)
      await afterResize(page)
      expect((await boxOf(canvasOf(page))).height).toBe(height)
      expect((await boxOf(blockNamed(page, 'API 서버'))).y).toBe(block.y)
      expect(graph.width).toBe(graphBefore.width)
      expect(cluster.y).toBeGreaterThanOrEqual(graph.y + graph.height)
      expect(cluster.x).toBeCloseTo(graph.x, 0)
      expect(cluster.width).toBeCloseTo(graph.width, 0)
      expect(await outsideOf(page)).toBe(0)
      expect(await pageWidth(page)).toBe(width)
    })
  }

  test('AC-25 SPEC-010 폭 390 에서 띠를 펼치면 자동 확장을 켜지 않은 예시에도 그래프 아래에 클러스터를 고른 것 같은 칸이 있고 가로로 넘치지 않는다. Deployment 가 없으면 없다', async ({ page }) => {
    await visit(page, 390, 844)
    await toggleOf(page).click()
    for (const name of ['큐로 나눈 비동기 작업', AUTOSCALE]) {
      if (name === AUTOSCALE) await openFromMenu(page, name)
      await expect(nameButtonOf(page)).toContainText(name)
      await expect(clusterOf(page)).toBeInViewport({ ratio: 1 })
      await expect(clusterOf(page).getByText('EKS 클러스터')).toBeVisible()
      const graph = await boxOf(graphOf(page))
      const cluster = await boxOf(clusterOf(page))
      expect(cluster.y).toBeGreaterThanOrEqual(graph.y + graph.height)
      expect(cluster.x).toBeGreaterThanOrEqual(0)
      expect(cluster.x + cluster.width).toBeLessThanOrEqual(390)
      expect(await middleOf(page).evaluate((middle) => middle.scrollWidth - middle.clientWidth)).toBe(0)
      expect(await pageWidth(page)).toBe(390)
    }

    const saved: { name: string; elements: Array<{ id: string }>; connections: unknown[] } = JSON.parse((await exportFile(page)).text)
    saved.name = '클러스터 없음'
    saved.elements = saved.elements.filter(({ id }) => id !== 'api')
    saved.connections = []
    await importFile(page, { name: 'none.json', text: JSON.stringify(saved) })
    await expect(nameButtonOf(page)).toContainText(saved.name)
    await expect(graphOf(page)).toBeVisible()
    await expect(clusterOf(page)).toHaveCount(0)
  })

  test('AC-25 폭 390 에서 띠를 펼치고 접으면 블록이 바뀐 캔버스 높이의 가운데에 다시 놓이고, 손으로 민 뒤에는 그대로다', async ({ page }) => {
    await visit(page, 390, 844)
    await openFromMenu(page, AUTOSCALE)
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    const user = blockNamed(page, '사용자')
    await expect(user).toBeVisible()
    const start = await boxOf(user)
    // 블록 가운데와 캔버스 가운데의 세로 거리
    const offset = async () => {
      const [canvas, block] = await Promise.all([boxOf(canvasOf(page)), boxOf(user)])
      return block.y + block.height / 2 - (canvas.y + canvas.height / 2)
    }
    const centered = await offset()

    await toggleOf(page).click()
    await expect(clusterOf(page)).toBeVisible()
    expect((await boxOf(canvasOf(page))).height).toBeLessThan(330)
    await expect.poll(offset).toBeCloseTo(centered, 0)
    expect((await boxOf(user)).width).toBeCloseTo(start.width, 0)
    await toggleOf(page).click()
    await expect.poll(async () => (await boxOf(user)).y).toBeCloseTo(start.y, 0)

    const canvas = await boxOf(canvasOf(page))
    await page.mouse.move(canvas.x + 30, canvas.y + 30)
    await page.mouse.down()
    await page.mouse.move(canvas.x + 70, canvas.y + 60, { steps: 8 })
    await page.mouse.up()
    await expect.poll(async () => (await boxOf(user)).y).toBeCloseTo(start.y + 30, 0)
    const moved = await boxOf(user)
    await toggleOf(page).click()
    await expect(clusterOf(page)).toBeVisible()
    await expect.poll(async () => (await boxOf(canvasOf(page))).height).toBeLessThan(330)
    await afterResize(page)
    expect(await boxOf(user)).toEqual(moved)
  })

  test('AC-41 1280×720 에서 EKS 컴퓨트를 고른 채 예시 일곱의 블록이 처음 화면에 다 있다', async ({ page }) => {
    await visit(page, 1280, 720)
    await toggleOf(page).click() // 띠를 접는다: 펼친 띠는 아래 줄의 블록을 가린다(SPEC-014)
    for (const [name, count, compute] of EXAMPLE_SIZES) {
      if (name !== '큐로 나눈 비동기 작업') await openFromMenu(page, name) // 처음에 열려 있는 것
      await expect(nameButtonOf(page)).toContainText(name)
      await expect.poll(() => blocksOf(page).count()).toBe(count)
      await blockNamed(page, compute).click()
      const canvas = await boxOf(canvasOf(page))
      await expect.poll(() => blocksOf(page).count()).toBe(count)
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
})
