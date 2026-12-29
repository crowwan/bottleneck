import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, exportFile, importFile, nameButtonOf, opened, openFromMenu, openGroup } from './docPage'

// 클러스터 하나에 Deployment 가 둘일 때의 클러스터 칸(SPEC-010 #228): 실제로 칠해진 색, 올리면 뜨는 정보의 자리, 범례의 자리, 좁은 폭.
// 칸은 그림 하나라 안의 상자·칸에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외).
// 파드 확장을 끄고 파드 수를 정한 문서라 도는 동안 칸의 모습이 바뀌지 않는다

type Counts = { api: number; worker: number; nodeMax: number; traffic?: number }
type SavedElement = { id: string; name: string; settings: { count?: number; requestsPerSecond?: number; shape?: string; autoscale?: { enabled: boolean } } }
type SavedFile = { name: string; regions: Array<{ cluster: { nodes: { min: number; max: number } } }>; elements: SavedElement[] }

// "쉬다가 깨어나는 워커"의 API 서버와 워커를 파드 수가 정해진 Deployment 둘로 바꾼 파일로 연다(노드 하나에 파드 넷)
async function openShared(page: Page, { api, worker, nodeMax, traffic }: Counts): Promise<void> {
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '쉬다가 깨어나는 워커')
  await expect.poll(() => blocksOf(page).count()).toBe(5)
  const saved: SavedFile = JSON.parse((await exportFile(page)).text)
  const counts = new Map([['API 서버', api], ['워커', worker]])
  for (const { name, settings } of saved.elements) {
    const count = counts.get(name)
    if (count !== undefined) {
      settings.count = count
      if (settings.autoscale) settings.autoscale.enabled = false
    }
    if (traffic !== undefined && settings.requestsPerSecond !== undefined) {
      settings.requestsPerSecond = traffic
      settings.shape = 'flat' // 예시는 "몰아서"라 처음 1분은 아무것도 오지 않는다
    }
  }
  saved.regions[0].cluster.nodes.min = 1
  saved.regions[0].cluster.nodes.max = nodeMax
  saved.name = '나눠 쓰는 클러스터'
  await importFile(page, { name: 'shared.json', text: JSON.stringify(saved) })
  await expect(nameButtonOf(page)).toContainText(saved.name)
  await expect.poll(() => blocksOf(page).count()).toBe(5)
}

function clusterOf(page: Page): Locator {
  return page.getByRole('img', { name: /^EKS 클러스터\. / })
}

async function pick(page: Page, name: string): Promise<void> {
  await blockNamed(page, name).click()
  await openGroup(page, '클러스터')
  await clusterOf(page).scrollIntoViewIfNeeded()
}

function podsOf(page: Page, state: string, whose: 'picked' | 'other'): Locator {
  return clusterOf(page).locator(`[data-box] [data-pod="${state}"]${whose === 'other' ? '[data-other]' : ':not([data-other])'}`)
}

function styleOf(pod: Locator): Promise<{ fill: string; border: string; line: string }> {
  return pod.evaluate((cell) => {
    const { backgroundColor, borderTopColor, borderTopStyle } = getComputedStyle(cell)
    return { fill: backgroundColor, border: borderTopColor, line: borderTopStyle }
  })
}

function colorOf(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('i')
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const { color } = getComputedStyle(probe)
    probe.remove()
    return color
  }, token)
}

test.describe('SPEC-010 클러스터 칸 — 고른 워크로드만 진하게', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('AC-24 AC-25 AC-26 고른 Deployment 의 파드만 먹이고 다른 것은 옅은 회색이다. 다른 쪽을 고르면 뒤집힌다', async ({ page }) => {
    // 노드 셋(열두 자리)에 API 서버 6 과 워커 6, 워커 둘은 자리가 없다
    await openShared(page, { api: 6, worker: 8, nodeMax: 3 })
    const [ink, faint, warn] = await Promise.all(['--color-ink', '--color-pod-other', '--color-warn'].map((token) => colorOf(page, token)))
    const summary = 'EKS 클러스터. 노드 3. CPU 93%, 메모리 54%. API 서버 파드 Ready 6. 워커 파드 Ready 6, Pending 2. 노드 최대'

    await pick(page, 'API 서버')
    await expect(clusterOf(page)).toHaveAccessibleName(summary)
    await expect(podsOf(page, 'running', 'picked')).toHaveCount(6)
    await expect(podsOf(page, 'running', 'other')).toHaveCount(6)
    expect(await styleOf(podsOf(page, 'running', 'picked').first())).toEqual({ fill: ink, border: ink, line: 'solid' })
    expect(await styleOf(podsOf(page, 'running', 'other').first())).toEqual({ fill: faint, border: faint, line: 'solid' })
    expect(await styleOf(podsOf(page, 'waiting', 'other').first())).toMatchObject({ border: faint, line: 'dashed' })

    await pick(page, '워커')
    await expect(clusterOf(page)).toHaveAccessibleName(summary)
    await expect(podsOf(page, 'waiting', 'picked')).toHaveCount(2)
    expect(await styleOf(podsOf(page, 'waiting', 'picked').first())).toMatchObject({ border: warn, line: 'dashed' })
    expect(await styleOf(podsOf(page, 'running', 'other').first())).toMatchObject({ fill: faint })
  })

  test('무너진 동안의 문제 색은 고른 Deployment 가 무너졌을 때 그 파드에만 있고, 다른 것을 고르면 무너진 쪽도 옅은 회색이다', async ({ page }) => {
    // API 서버 둘의 처리 한도(초당 약 267)를 넘는 트래픽
    await openShared(page, { api: 2, worker: 4, nodeMax: 3, traffic: 800 })
    const [ink, faint, down] = await Promise.all(['--color-ink', '--color-pod-other', '--color-down'].map((token) => colorOf(page, token)))
    await pick(page, 'API 서버')
    const fills = async (whose: 'picked' | 'other') => (await styleOf(podsOf(page, 'running', whose).first())).fill
    await expect.poll(() => fills('picked')).toBe(down)
    expect(await fills('other')).toBe(faint)

    await pick(page, '워커')
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/무너짐/)
    expect(await fills('picked')).toBe(ink)
    expect(await fills('other')).toBe(faint)
  })

  test('AC-28 파드 칸에 올리면 포인터 곁에 "이름 · 상태 · 요청량"이 화면 안에 뜨고, 벗어나면 사라진다', async ({ page }) => {
    await openShared(page, { api: 6, worker: 5, nodeMax: 3 })
    await pick(page, 'API 서버')
    const tip = page.getByRole('tooltip')
    const cases = [
      [podsOf(page, 'running', 'picked').first(), 'API 서버 · Running 1/1 · 450m · 1,024Mi'],
      [podsOf(page, 'running', 'other').first(), '워커 · Running 1/1 · 450m · 1,024Mi'],
    ] as const
    for (const [cell, text] of cases) {
      await cell.hover()
      await expect(tip).toHaveText(text)
      const [box, at] = await Promise.all([boxOf(tip), boxOf(cell)])
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(1280)
      expect(box.y + box.height).toBeLessThanOrEqual(720)
      expect(Math.abs(box.x - at.x)).toBeLessThan(200)
      // 가려지지 않고 맨 위에 보인다(포인터는 통과시킨다)
      expect(box.y + box.height <= at.y || box.y >= at.y + at.height).toBe(true)
    }
    await blockNamed(page, 'API 서버').hover()
    await expect(page.getByText(/^워커 · Running/)).toHaveCount(0)
  })

  test('AC-29 SPEC-012 AC-19 노드 상자가 이름표가 있는 영역 셋의 묶음에 번호 차례로 돌아가며 놓이고, 다른 워크로드가 있으면 범례에 더해져 칸 안에 다 보인다', async ({ page }) => {
    await openShared(page, { api: 10, worker: 6, nodeMax: 4 })
    await pick(page, 'API 서버')
    const cluster = clusterOf(page)
    // 묶음의 네모 안에 그 영역의 노드가 있다(카드 안에서는 묶음이 위아래로 쌓인다, SPEC-014)
    for (const [zone, names] of [['2a', ['노드 1', '노드 4']], ['2b', ['노드 2']], ['2c', ['노드 3']]] as const) {
      const group = await boxOf(cluster.locator('.cluster-zone').filter({ hasText: `ap-northeast-${zone}` }))
      for (const name of names) {
        const box = await boxOf(cluster.getByText(name, { exact: true }))
        expect(box.x).toBeGreaterThanOrEqual(group.x)
        expect(box.x + box.width).toBeLessThanOrEqual(group.x + group.width)
        expect(box.y).toBeGreaterThanOrEqual(group.y)
        expect(box.y + box.height).toBeLessThanOrEqual(group.y + group.height)
      }
    }
    const area = await boxOf(cluster)
    for (const label of ['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating', '다른 워크로드']) {
      const box = await boxOf(cluster.getByText(label, { exact: true }))
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width)
      expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height + 0.5)
    }
  })

  test('AC-33 범례의 말에 올리면 설명 한 줄이 포인터 곁, 화면 안에 뜨고 벗어나면 사라진다', async ({ page }) => {
    await openShared(page, { api: 6, worker: 8, nodeMax: 3 })
    await pick(page, 'API 서버')
    const tip = page.getByRole('tooltip')
    for (const [word, hint] of [
      ['Running 0/1', '컨테이너는 떴지만 준비 확인(readinessProbe)을 지나기 전이다. Service 가 아직 요청을 보내지 않는다'],
      ['Running 1/1', '준비 확인을 지났다(Ready). Service 가 요청을 보낸다'],
      ['Terminating', '지워지는 중이다. 요청은 받지 않고, 끝날 때까지 노드의 자리를 차지한다'],
      ['ContainerCreating', '노드에 놓였고 파드가 뜨는 시간이 지나는 중'],
      ['Pending', '만들어졌지만 놓일 노드가 없는 파드'],
    ]) {
      await clusterOf(page).getByText(word, { exact: true }).hover()
      await expect(tip).toHaveText(hint)
      const box = await boxOf(tip)
      expect(box.height).toBeLessThan(40) // 한 줄
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(1280)
      expect(box.y + box.height).toBeLessThanOrEqual(720)
    }
    await clusterOf(page).getByText('다른 워크로드', { exact: true }).hover()
    await expect(tip).toHaveCount(0)
  })

  test('AC-28 폭 760 의 카드에서도 범례가 칸의 폭을 넘지 않고, 뜨는 정보가 화면 안에 있다', async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 844 })
    await openShared(page, { api: 6, worker: 8, nodeMax: 3 })
    await pick(page, '워커')
    const area = await boxOf(clusterOf(page))
    for (const label of ['ContainerCreating', '다른 워크로드', '아래 막대 메모리']) {
      const box = await boxOf(clusterOf(page).getByText(label, { exact: true }))
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width)
    }
    await podsOf(page, 'waiting', 'picked').first().hover()
    const tip = page.getByRole('tooltip')
    await expect(tip).toHaveText('워커 · Pending · 450m · 1,024Mi')
    const box = await boxOf(tip)
    expect(box.y + box.height).toBeLessThanOrEqual(844)
    expect(box.x + box.width).toBeLessThanOrEqual(760)
  })
})
