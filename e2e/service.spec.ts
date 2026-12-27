import { expect, test, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, clusterHeadOf, importFile, opened, type Box } from './docPage'

// Service 이름표(SPEC-010 #232)의 실제 배치: 선·화살촉·블록·배지·이름표를 덮지 않는 자리, 확대, 포인터를 가로막지 않는지, 걸음을 따라 바뀌는 수,
// 선에 올리면 뜨는 정보, 좁은 화면. 이름표는 글자("Service 16/16")로 찾는다. 어느 연결에 붙는지는 src/display/service.test.ts 가 본다

const LINE = '호출: ALB에서 API 서버까지'

function labelsOf(page: Page) {
  return canvasOf(page).getByText(/^Service [\d,]+\/[\d,]+$/)
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// 연결 선의 화면 좌표(시작과 끝)와 그 가운데
async function lineOf(page: Page, name: string) {
  return page
    .getByRole('img', { name })
    .getByTestId('connection')
    .evaluate((element) => {
      if (!(element instanceof SVGPathElement)) throw new Error('선이 아니다')
      const matrix = element.getScreenCTM()
      if (matrix === null) throw new Error('화면에 그려지지 않았다')
      const at = (ratio: number) => {
        const point = element.getPointAtLength(element.getTotalLength() * ratio).matrixTransform(matrix)
        return { x: point.x, y: point.y }
      }
      return { start: at(0), middle: at(0.5), end: at(1), scale: matrix.a }
    })
}

function source(id: string, x: number, y: number, requestsPerSecond: number) {
  return { id, kind: 'source', product: 'user', name: id, x, y, settings: { requestsPerSecond, shape: 'flat' } }
}

function deployment(id: string, name: string, x: number, y: number, autoscale: object, nodes: object) {
  return {
    id,
    kind: 'compute',
    product: 'eks',
    name,
    x,
    y,
    settings: {
      count: 2,
      concurrency: 8,
      workTime: 0.06,
      autoscale: { enabled: false, min: 2, max: 30, targetUtilization: 0.7, interval: 0.1, startupTime: 9999, ...autoscale },
      nodes: { podsPerNode: 4, min: 1, max: 10, startupTime: 9999, ...nodes },
    },
  }
}

function fileOf(name: string, elements: object[], connections: object[]) {
  return { name: `${name}.json`, text: JSON.stringify({ version: 3, name, duration: 300, elements, connections }) }
}

function call(id: string, from: string, to: string) {
  return { id, from, to, share: 1, timeout: 3, retries: 0 }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-010 클러스터 하나에 워크로드 여럿 — Service 이름표', () => {
  test('AC-21 기준 예시에서 API 서버로 들어오는 호출에만 붙고, 선의 끝 가까이에서 선과 블록을 덮지 않는다', async ({ page }) => {
    await expect(labelsOf(page)).toHaveText(['Service 16/16'])
    const label = await boxOf(labelsOf(page))
    const line = await lineOf(page, LINE)

    // 선의 위, 가장 굵은 길(반 8)과 화살촉(반 5.3)보다 멀리(SPEC-015). 오른쪽 끝이 선의 끝에 맞는다
    expect(line.end.y - (label.y + label.height)).toBeGreaterThan(8 * line.scale)
    expect(line.end.y - (label.y + label.height)).toBeLessThan(11 * line.scale)
    expect(Math.abs(label.x + label.width - line.end.x)).toBeLessThanOrEqual(1)
    for (const name of ['ALB', 'API 서버']) expect(overlaps(label, await boxOf(blockNamed(page, name)))).toBe(false)
  })

  test('어느 쪽에서 들어와도 이름표가 화살촉·블록·배지·블록의 이름표를 덮지 않는다', async ({ page }) => {
    // Deployment 여덟에 저마다 한 방향에서 들어온다. 모두 무너져 배지가 붙어 있다
    const offsets = [[-200, 0], [-200, -120], [-200, 120], [200, 0], [0, -200], [-120, -200], [0, 200], [-120, 200]]
    const elements = offsets.flatMap(([dx, dy], index) => {
      const x = (index % 4) * 600
      const y = Math.floor(index / 4) * 700
      return [deployment(`d${index}`, `주문 처리 ${index}`, x, y, {}, {}), source(`s${index}`, x + dx, y + dy, 5000)]
    })
    await importFile(page, fileOf('여덟 방향', elements, offsets.map((_, index) => call(`c${index}`, `s${index}`, `d${index}`))))
    await expect(labelsOf(page)).toHaveCount(8)
    await expect(canvasOf(page).getByText(/무너짐$/)).toHaveCount(8)

    // 이름표마다 가장 가까운 선 끝이 자기 연결의 것이다(아키텍처의 차례와 같은 차례로 그려진다)
    const labels = await Promise.all((await labelsOf(page).all()).map(boxOf))
    for (const [index, label] of labels.entries()) {
      const name = `주문 처리 ${index}`
      const block = blockNamed(page, name)
      const { end, scale } = await lineOf(page, `호출: s${index}에서 ${name}까지`)
      const arrow = { x: end.x - 5 * scale, y: end.y - 5 * scale, width: 10 * scale, height: 10 * scale }
      const others = [arrow, await boxOf(block), await boxOf(block.getByText(name, { exact: true })), await boxOf(block.getByText(/무너짐$/))]
      for (const [part, box] of others.entries()) expect(overlaps(label, box), `${name} 의 ${part}`).toBe(false)
      const near = Math.hypot(label.x + label.width / 2 - end.x, label.y + label.height / 2 - end.y)
      expect(near).toBeLessThan(60 * scale)
    }
  })

  // Deployment 하나에 저마다 다른 쪽에서 들어온다. 파드가 100개라 글자가 길고, 글자 사이도 벌려 넓은 글꼴을 흉내 낸다
  const SIDES: ReadonlyArray<readonly [string, ReadonlyArray<readonly [number, number]>]> = [
    ['왼쪽', [[-200, 0]]],
    ['왼쪽 위', [[-200, -120]]],
    ['오른쪽', [[200, 0]]],
    ['위', [[0, -240]]],
    ['왼쪽에서 비스듬히 위', [[-120, -240]]],
    ['아래', [[0, 240]]],
    ['왼쪽에서 비스듬히 아래', [[-120, 240]]],
    ['왼쪽 셋', [[-260, -140], [-260, 0], [-260, 140]]],
    ['오른쪽 셋', [[260, -140], [260, 0], [260, 140]]],
    ['위 셋', [[-140, -260], [0, -260], [140, -260]]],
    ['아래 셋', [[-140, 260], [0, 260], [140, 260]]],
  ]
  for (const [from, offsets] of SIDES) {
    test(`${from}에서 들어오는 이름표가 클러스터 틀의 선과 머리에 걸치지 않는다`, async ({ page }) => {
      const api = deployment('api', 'api', 400, 400, {}, { max: 25 })
      const elements = [{ ...api, settings: { ...api.settings, count: 100 } }, ...offsets.map(([dx, dy], index) => source(`s${index}`, 400 + dx, 400 + dy, 10))]
      await importFile(page, fileOf(from, elements, offsets.map((_, index) => call(`c${index}`, `s${index}`, 'api'))))
      await page.addStyleTag({ content: '.service-label { letter-spacing: 1.5px; }' })
      await expect(labelsOf(page)).toHaveText(offsets.map(() => 'Service 100/100'))

      await expect(async () => {
        // 틀은 역할도 이름도 없는 그림이다(PLAYBOOK "요소 찾기"의 예외)
        const frame = await boxOf(canvasOf(page).getByTestId('cluster-frame'))
        const block = blockNamed(page, 'api')
        const others = [await boxOf(clusterHeadOf(page)), await boxOf(block), await boxOf(block.getByText('api', { exact: true }))]
        for (const label of await Promise.all((await labelsOf(page).all()).map(boxOf))) {
          expect(label.x).toBeGreaterThan(frame.x)
          expect(label.y).toBeGreaterThan(frame.y)
          expect(label.x + label.width).toBeLessThan(frame.x + frame.width)
          expect(label.y + label.height).toBeLessThan(frame.y + frame.height)
          for (const other of others) expect(overlaps(label, other)).toBe(false)
        }
      }).toPass({ timeout: 5000 })
    })
  }

  test('AC-21 같은 면으로 여럿이 들어와도 저마다 보이고, 이름표끼리 겹치거나 화살촉을 덮지 않는다', async ({ page }) => {
    const callers = [80, 200, 320].map((y, index) => source(`s${index}`, 200, y, 100))
    const elements = [deployment('api', 'api', 400, 200, {}, {}), ...callers]
    await importFile(page, fileOf('셋이 부름', elements, callers.map(({ id }) => call(`c-${id}`, id, 'api'))))
    await expect(labelsOf(page)).toHaveCount(3)

    const { end, scale } = await lineOf(page, '호출: s1에서 api까지')
    const arrows = { x: end.x - 10 * scale, y: end.y - 10 * scale, width: 10 * scale, height: 20 * scale }
    const labels = await Promise.all((await labelsOf(page).all()).map(boxOf))
    // 줄끼리는 맞닿는다. 소수 자리의 어긋남만큼 안쪽으로 본다
    const inner = labels.map(({ x, y, width, height }) => ({ x: x + 0.5, y: y + 0.5, width: width - 1, height: height - 1 }))
    for (const [index, label] of inner.entries()) {
      expect(overlaps(label, arrows)).toBe(false)
      for (const other of inner.slice(index + 1)) expect(overlaps(label, other)).toBe(false)
    }
  })

  test('캔버스를 확대하면 이름표도 같이 커지고 선의 끝에 붙어 있다', async ({ page }) => {
    const before = await boxOf(labelsOf(page))
    const scaleBefore = (await lineOf(page, LINE)).scale
    await page.mouse.move(before.x, before.y - 60)
    await page.mouse.wheel(0, -200)

    await expect.poll(async () => (await lineOf(page, LINE)).scale).toBeGreaterThan(scaleBefore * 1.05)
    await expect(async () => {
      const line = await lineOf(page, LINE)
      const label = await boxOf(labelsOf(page))
      expect(Math.abs(label.width / before.width - line.scale / scaleBefore)).toBeLessThan(0.02)
      expect(Math.abs(label.x + label.width - line.end.x)).toBeLessThanOrEqual(1)
    }).toPass()
  })

  test('이름표는 포인터를 받지 않는다: 그 위를 눌러도 골라지는 것이 없고, 선을 누르면 연결이 골라진다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click() // 카드에 가려지지 않아 고를 때 화면이 밀리지 않는다
    const label = await boxOf(labelsOf(page))
    // 선이 받는 폭(선에서 10px)을 벗어난 이름표의 위쪽. 캔버스의 빈 곳을 누른 것과 같다
    await page.mouse.click(label.x + label.width / 2, label.y + 1)
    await expect(page.getByRole('region', { name: '고른 것' })).toHaveCount(0)

    const { middle } = await lineOf(page, LINE)
    await page.mouse.click(middle.x, middle.y)
    await expect(page.getByRole('img', { name: `${LINE}, 고름` })).toBeVisible()
    await expect(labelsOf(page)).toBeVisible()
  })

  test('AC-22 늘리는 동안 N 은 Running, M 은 만들어진 파드 모두이고, 꺼내기 연결에는 붙지 않는다', async ({ page }) => {
    const user = source('사용자', 0, 0, 5000)
    const api = deployment('api', 'api', 200, 0, { enabled: true }, {})
    const queue = { id: 'queue', kind: 'queue', product: 'sqs', name: '큐', x: 400, y: 0, settings: { maxWait: 60 } }
    const worker = deployment('worker', 'worker', 600, 0, {}, {})
    const connections = [call('c1', '사용자', 'api'), call('c2', 'api', 'queue'), call('c3', 'queue', 'worker')]
    await importFile(page, fileOf('늘리는 중', [user, api, queue, worker], connections))

    // 뜨는 시간이 아주 길어 처음의 둘만 돈다
    await expect(labelsOf(page)).toHaveText(['Service 2/30'])
    await expect(page.getByRole('img', { name: '꺼내기: 큐에서 worker까지' })).toBeVisible()

    const { middle } = await lineOf(page, '호출: 사용자에서 api까지')
    await page.mouse.move(middle.x, middle.y)
    await expect(page.getByRole('tooltip')).toContainText('Service — 파드 30개 가운데 Running 2개가 받는다')
  })

  test('AC-23 연결에 올리면 Service 의 한 줄이 뜨고 벗어나면 사라진다. Service 가 없는 호출에는 그 줄 없이 흐르는 양만 뜬다(SPEC-015)', async ({ page }) => {
    const { middle } = await lineOf(page, LINE)
    await page.mouse.move(middle.x, middle.y)
    await expect(page.getByRole('tooltip')).toContainText('ALB → API 서버')
    await expect(page.getByRole('tooltip')).toContainText('Service — 파드 16개 가운데 Running 16개가 받는다')

    const other = await lineOf(page, '호출: 작업 처리에서 외부 AI API까지')
    await page.mouse.move(other.middle.x, other.middle.y)
    await expect(page.getByRole('tooltip')).toContainText('작업 처리 → 외부 AI API')
    await expect(page.getByRole('tooltip')).not.toContainText('Service')

    await page.mouse.move(400, 100)
    await expect(page.getByRole('tooltip')).toBeHidden()
  })
})

test.describe('SPEC-010 클러스터 하나에 워크로드 여럿 — Service 이름표(좁은 화면, 터치)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('AC-21 AC-23 보기만 하는 화면에도 이름표가 있고, 선을 누르면 Service 의 한 줄이 뜨고 다른 곳을 누르면 사라진다', async ({ page }) => {
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect(async () => {
      const label = await boxOf(labelsOf(page))
      expect(label.x + label.width).toBeLessThanOrEqual(390)
      const { middle } = await lineOf(page, LINE)
      await page.touchscreen.tap(middle.x, middle.y)
      await expect(page.getByRole('tooltip')).toContainText('Running 16개가 받는다', { timeout: 500 })
    }).toPass()

    const canvas = await boxOf(canvasOf(page))
    await page.touchscreen.tap(canvas.x + 24, canvas.y + 24)
    await expect(page.getByRole('tooltip')).toBeHidden()
  })
})
