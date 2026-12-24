import { expect, test, type Page } from '@playwright/test'
import { clusterOf, hiddenHeight, middleOf, nodeBoxesOf, openCluster, outsideOf, pageWidth, pickApi, podsOf, stripOf } from './clusterPage'
import { boxOf, opened, openGraph } from './docPage'

// 노드의 크기가 있는 클러스터 칸의 자리(SPEC-012 #271, SPEC-006 AC-23 의 새 기준): 몇 노드가 스크롤 없이 드는지, 넘칠 때 노드만 스크롤하는지, 넓은 글꼴, 뜨는 정보.
// 파드 확장을 끈 문서라 처음 상태가 그대로 있는다. 기본 요청량(450m · 1,024Mi)은 m7g.large 하나에 넷이다

// 헤드리스는 스크롤바를 숨긴다. 스크롤바가 자리를 차지할 때도 상자가 맞는지 보려고 켠다
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const SPACINGS = ['0px', '0.5px', '1.5px'] // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
  await openGraph(page)
}

// 노드 상자마다의 자리와, 그 안의 파드 칸·막대의 시작이 놓인 자리
function placesOf(page: Page) {
  return nodeBoxesOf(page).evaluateAll((boxes) =>
    boxes.map((box) => {
      const { x, y, width, height } = box.getBoundingClientRect()
      const pods = [...box.querySelectorAll('[data-pod]')].map((pod) => pod.getBoundingClientRect())
      const bars = [...box.querySelectorAll('.node-usage-track')].map((bar) => bar.getBoundingClientRect())
      return { node: box.getAttribute('data-node'), x, y, width, height, podRows: new Set(pods.map((pod) => pod.y)).size, bars: bars.map((bar) => bar.x) }
    }),
  )
}

// 막대가 가장 짧은 것의 길이
function shortestBar(page: Page): Promise<number> {
  return nodeBoxesOf(page).locator('.node-usage-track').evaluateAll((bars) => Math.min(...bars.map((bar) => bar.getBoundingClientRect().width)))
}

test.describe('SPEC-012 클러스터 칸 — 그래프 옆', () => {
  // 1024 는 칸이 그래프 옆에 있는 가장 좁은 폭이다
  for (const width of [1280, 1024]) {
    test(`AC-23 폭 ${width} 에서 노드 6과 Pending 이 스크롤 없이 다 보이고, 글꼴이 넓어도 노드 상자의 자리가 같다`, async ({ page }) => {
      await visit(page, width, 720)
      await openCluster(page, { count: 28, nodeMax: 6 })
      const strip = await boxOf(stripOf(page))
      await pickApi(page)
      await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 6. CPU 93%, 메모리 54%. API 서버 파드 Running 24, Pending 4. 노드 최대')
      await expect(podsOf(page, 'running')).toHaveCount(24)
      await expect(podsOf(page, 'waiting')).toHaveCount(4)
      expect((await boxOf(stripOf(page))).height).toBe(strip.height)

      const before = await placesOf(page)
      expect(before).toHaveLength(6)
      const widths = before.map((box) => box.width)
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.1) // 나누고 남은 소수만큼은 다르다
      expect(before.map(({ podRows }) => podRows)).toEqual([1, 1, 1, 1, 1, 1])
      for (const spacing of SPACINGS) {
        await page.addStyleTag({ content: `.cluster { letter-spacing: ${spacing}; }` })
        expect(await placesOf(page)).toEqual(before)
        expect(await hiddenHeight(page)).toBe(0)
        expect(await outsideOf(page)).toBe(0)
        await expect(clusterOf(page).getByText('노드 최대')).toBeInViewport({ ratio: 1 })
        // 범례는 늘 두 줄 두 칸이다(SPEC-010 AC-32)
        const [running, creating, pending] = await Promise.all(['Running', 'ContainerCreating', 'Pending'].map((word) => boxOf(clusterOf(page).getByText(word, { exact: true }))))
        expect(creating.y).toBe(running.y)
        expect(pending.x).toBe(running.x)
        expect(pending.y).toBeGreaterThanOrEqual(running.y + running.height)
      }
    })

    test(`AC-23 폭 ${width} 에서 노드가 6을 넘으면 노드만 스크롤되고 Pending 과 걸린 까닭은 그 자리에 늘 보인다. 스크롤바가 보여도 상자는 한 줄에 파드 넷이다`, async ({ page }) => {
      await visit(page, width, 720)
      await openCluster(page, { count: 52, nodeMax: 12 })
      await pickApi(page)
      const pending = clusterOf(page).getByText('Pending 4')
      const cap = clusterOf(page).getByText('노드 최대')
      const last = nodeBoxesOf(page).filter({ hasText: '노드 12' })
      const places = async () => [await boxOf(pending), await boxOf(cap)]
      const before = await places()

      expect(await hiddenHeight(page)).toBeGreaterThan(0)
      // 더 있음을 알리는 가는 스크롤바가 있고, 옆으로는 넘치지 않는다
      const bar = await middleOf(page).evaluate((middle) => ({ width: middle.getBoundingClientRect().width - middle.clientWidth, hidden: middle.scrollWidth - middle.clientWidth }))
      expect(bar.width).toBeCloseTo(4, 0)
      expect(bar.hidden).toBe(0)
      expect((await placesOf(page)).every(({ podRows }) => podRows === 1)).toBe(true)
      await expect(last).not.toBeInViewport()
      await expect(pending).toBeInViewport({ ratio: 1 })

      await middleOf(page).hover()
      await page.mouse.wheel(0, 1000)
      await expect(last).toBeInViewport({ ratio: 1 })
      expect(await places()).toEqual(before)
      await expect(pending).toBeInViewport({ ratio: 1 })
      await expect(cap).toBeInViewport({ ratio: 1 })
    })
  }

  test('AC-21 파드 칸과 막대에 올리면 요청량과 쓴 양이 화면 안에 뜬다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openCluster(page, { count: 7, nodeMax: 1 })
    await pickApi(page)
    const node = nodeBoxesOf(page).first()
    const tip = page.getByRole('tooltip')
    for (const [target, text] of [
      [node.locator('[data-pod]').first(), 'API 서버 · Running · 450m · 1,024Mi'],
      [podsOf(page, 'waiting').first(), 'API 서버 · Pending · 450m · 1,024Mi'],
      [node.locator('.node-usage-track').first(), 'CPU 1,800m / 1,930m'],
      [node.locator('.node-usage-track').last(), '메모리 4,096Mi / 7,518Mi'],
    ] as const) {
      await target.hover()
      await expect(tip).toHaveText(text)
      const box = await boxOf(tip)
      expect(box.x + box.width).toBeLessThanOrEqual(1280)
      expect(box.y + box.height).toBeLessThanOrEqual(720)
    }
  })
})

test.describe('SPEC-012 클러스터 칸 — 그래프 아래', () => {
  // 폭과 스크롤 없이 드는 노드의 수. 360 은 흔한 가장 좁은 폰이다
  for (const [width, fitting] of [[1023, 6], [1000, 3], [760, 3], [390, 3], [360, 3]] as const) {
    test(`AC-23 폭 ${width} 에서 노드 ${fitting}과 Pending 이 스크롤 없이 보이고 화면을 넘지 않으며, 글꼴이 넓어도 노드 상자의 자리가 같다`, async ({ page }) => {
      await visit(page, 1280, 844)
      await openCluster(page, { count: fitting * 4 + 2, nodeMax: fitting })
      await page.setViewportSize({ width, height: 844 })
      if (width < 760) {
        const toggle = stripOf(page).getByRole('button', { name: '그래프' })
        if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
      } else await pickApi(page)
      await expect(clusterOf(page)).toBeInViewport({ ratio: 1 })
      await expect(nodeBoxesOf(page)).toHaveCount(fitting)

      const before = await placesOf(page)
      expect(before.every(({ podRows }) => podRows === 1)).toBe(true)
      expect(await shortestBar(page)).toBeGreaterThan(3)
      for (const spacing of SPACINGS) {
        await page.addStyleTag({ content: `.cluster { letter-spacing: ${spacing}; }` })
        expect(await placesOf(page)).toEqual(before)
        expect(await hiddenHeight(page)).toBe(0)
        await expect(clusterOf(page).getByText('Pending 2')).toBeInViewport({ ratio: 1 })
        expect(await pageWidth(page)).toBe(width)
      }
      await page.addStyleTag({ content: '.cluster { letter-spacing: 0; }' })
      expect(await outsideOf(page)).toBe(0)
    })
  }
})
