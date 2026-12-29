import { expect, test, type Page } from '@playwright/test'
import { blockNamed, blocksOf, type Box, boxOf, canvasOf, clusterHeadOf, elapsedSeconds, nameButtonOf, opened, openFromMenu, openGroup } from './docPage'

// SPEC-010 "예시"(#233)·SPEC-012 "예시"(#272) 가운데 실제 배치가 있어야 확인되는 것: 예시마다 처음 화면에서 클러스터의 틀이 다른 종류의 블록과 겹치지 않는지,
// Service 이름표가 틀의 선·블록에 걸치지 않는지, 새 예시를 열어 보기만 해도 파드가 기다리다 놓이는지, 인스턴스 종류를 바꾸면 노드가 주는지(#270). 시각과 값은 src/sim/examples-run.test.ts

const FIRST_NAME = '큐로 나눈 비동기 작업' // 처음에 열려 있는 것
const SHARED_NAME = '노드를 나눠 쓰는 API 와 워커'
const MEMORY_NAME = '메모리가 먼저 차는 워커'

// 리전이 하나인 예시 여덟(여덟째와 아홉째는 리전이 둘이라 regions.spec.ts). 예시마다 Deployment 와 다른 종류의 이름. Service 이름표는 Deployment 로 들어오는 호출에 붙어서, 큐에서 꺼내기만 하는 워커뿐인 예시에는 없다
const EXAMPLES = [
  { name: FIRST_NAME, deployments: ['API 서버'], others: ['사용자', 'ALB', '캐시', 'DB', '큐', '작업 처리', '외부 AI API'] },
  { name: 'API 서버 + DB', deployments: ['API 서버'], others: ['사용자', 'ALB', 'DB'] },
  { name: '캐시를 둔 API', deployments: ['API 서버'], others: ['사용자', 'ALB', '캐시', 'DB'] },
  { name: '자동 확장하는 API', deployments: ['API 서버'], others: ['사용자', 'ALB', 'DB'] },
  { name: '쉬다가 깨어나는 워커', deployments: ['API 서버', '워커'], others: ['사용자', '큐', 'DB'] },
  { name: SHARED_NAME, deployments: ['api', 'worker'], others: ['사용자', 'ALB', '큐'] },
  { name: MEMORY_NAME, deployments: ['워커'], others: ['사용자', '접수', '큐'] },
  { name: '배포하는 동안의 서비스', deployments: ['API 서버'], others: ['사용자', 'ALB', 'DB'] },
] as const
const WITH_SERVICE = EXAMPLES.filter(({ name }) => name !== MEMORY_NAME)

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

// 틀은 역할도 이름도 없는 그림이다(PLAYBOOK "요소 찾기"의 예외)
function frameOf(page: Page) {
  return canvasOf(page).getByTestId('cluster-frame')
}

function serviceOf(page: Page) {
  return canvasOf(page).getByText(/^Service \d+\/\d+$/)
}

// 블록과 그 아래 이름표
async function partsOf(page: Page, name: string): Promise<Box[]> {
  const block = blockNamed(page, name)
  return [await boxOf(block), await boxOf(block.getByText(name, { exact: true }))]
}

async function openExample(page: Page, name: string, count: number): Promise<void> {
  await page.goto('/')
  await opened(page)
  if (name !== FIRST_NAME) await openFromMenu(page, name)
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
  await expect(blocksOf(page)).toHaveCount(count)
}

test.describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 예시의 자리', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  for (const { name, deployments, others } of EXAMPLES) {
    test(`"${name}"의 처음 화면에서 틀이 Deployment 만 감싸고 다른 종류의 블록·이름표와 겹치지 않는다`, async ({ page }) => {
      await openExample(page, name, deployments.length + others.length)

      // 처음 자리로 맞춰질 때까지 다시 잰다
      await expect(async () => {
        const canvas = await boxOf(canvasOf(page))
        const frame = await boxOf(frameOf(page))
        expect(contains(canvas, frame), '틀이 캔버스 안').toBe(true)
        for (const deployment of deployments) for (const part of await partsOf(page, deployment)) expect(contains(frame, part), deployment).toBe(true)
        for (const other of others) {
          for (const part of await partsOf(page, other)) {
            expect(overlaps(frame, part), other).toBe(false)
            expect(contains(canvas, part), `${other} 가 캔버스 안`).toBe(true)
          }
        }
      }).toPass({ timeout: 5000 })
    })
  }

  // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴로도 잰다
  for (const spacing of ['0px', '1.5px']) {
    for (const { name, deployments, others } of WITH_SERVICE) {
      test(`"${name}"의 Service 이름표가 틀 안에 들어 선에 걸치지 않고, 머리와 어느 블록과도 겹치지 않는다(글자 사이 ${spacing})`, async ({ page }) => {
        await openExample(page, name, deployments.length + others.length)
        await page.addStyleTag({ content: `.service-label { letter-spacing: ${spacing}; }` })
        await expect(serviceOf(page)).toHaveCount(1)

        await expect(async () => {
          const label = await boxOf(serviceOf(page))
          expect(contains(await boxOf(frameOf(page)), label)).toBe(true)
          expect(overlaps(label, await boxOf(clusterHeadOf(page))), '머리').toBe(false)
          for (const block of [...deployments, ...others]) for (const part of await partsOf(page, block)) expect(overlaps(label, part), block).toBe(false)
        }).toPass({ timeout: 5000 })
      })
    }
  }
})

// 클러스터 틀을 지나는 연결 선(길의 굵기까지)이 영역 띠와 겹치는 곳. 선은 비스듬해서 감싼 네모가 아니라 선을 따라가며 본다.
// 선은 이름 없는 그림이라 클래스로 찾는다
async function linesOverBand(page: Page): Promise<string[]> {
  const band = await boxOf(canvasOf(page).getByRole('button', { name: /^가용 영역마다의 노드/ }))
  return canvasOf(page).locator('.react-flow__edge').evaluateAll((edges, { x, y, width, height }) => {
    return edges.flatMap((edge) => {
      const line = edge.querySelector<SVGPathElement>('.connection-line')
      const matrix = line?.getScreenCTM()
      if (!line || !matrix) throw new Error('선이 그려지지 않았다')
      const half = (Number.parseFloat(getComputedStyle(line).strokeWidth) * matrix.a) / 2
      const length = line.getTotalLength()
      for (let at = 0; at <= length; at += 1) {
        const point = line.getPointAtLength(at).matrixTransform(matrix)
        if (point.x > x - half && point.x < x + width + half && point.y > y - half && point.y < y + height + half) return [edge.getAttribute('aria-label') ?? '']
      }
      return []
    })
  }, band)
}

test.describe('SPEC-016 구성도 틀 — 예시의 영역 띠', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  for (const { name, deployments, others } of EXAMPLES) {
    test(`"${name}"에서 어느 선도 영역 띠를 지나지 않는다: 처음과, 끝까지 돌려 노드가 는 뒤`, async ({ page }) => {
      await page.clock.install({ time: '2026-01-01T00:00:00' })
      await openExample(page, name, deployments.length + others.length)
      await expect(async () => expect(await linesOverBand(page)).toEqual([])).toPass({ timeout: 5000 })

      await page.clock.pauseAt('2026-01-01T00:10:00')
      await page.getByRole('radio', { name: '16배' }).check()
      await page.clock.runFor(25_000)
      await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(300) // 모양이 있는 시험은 5:00 에 멈춘다
      expect(await linesOverBand(page)).toEqual([])
    })
  }
})

test.describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 새 예시', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('AC-40 "노드를 나눠 쓰는 API 와 워커"를 열어 보기만 해도 api 의 파드가 자리 없이 기다리다, 노드가 뜬 뒤 놓여 돈다', async ({ page }) => {
    await openExample(page, SHARED_NAME, 5)
    await blockNamed(page, 'api').click()
    await openGroup(page, '클러스터')
    const cluster = page.getByRole('region', { name: '고른 것' }).getByRole('img', { name: /^EKS 클러스터\. / })
    const waiting = cluster.locator('[data-box] [data-pod="waiting"]')
    const head = clusterHeadOf(page)
    await expect(serviceOf(page)).toHaveText('Service 2/2')
    await expect(head).toContainText('노드 2')
    await page.getByRole('radio', { name: '16배' }).check()

    // 놓일 자리가 없어 넷이 기다리고, 노드 하나가 뜨는 중이다
    await expect(waiting).toHaveCount(4, { timeout: 30_000 })
    await expect(head).toContainText('+1')
    await expect(serviceOf(page)).toHaveText('Service 2/6')

    await expect(serviceOf(page)).toHaveText('Service 6/6', { timeout: 30_000 })
    await expect(waiting).toHaveCount(0)
    await expect(head).toContainText('노드 3')
    await expect(head).not.toContainText('+')
  })
})

test.describe('SPEC-012 노드의 크기 — 새 예시', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('AC-28 이름 메뉴에서 "메모리가 먼저 차는 워커"를 열면 노드 둘로 시작하고, 워커가 늘면서 노드가 다섯이 된다', async ({ page }) => {
    await openExample(page, MEMORY_NAME, 4)
    const head = clusterHeadOf(page)
    await expect(head).toContainText('노드 2')
    await expect(serviceOf(page)).toHaveCount(0)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(head).toContainText('노드 5', { timeout: 30_000 })
  })

  test('AC-13 AC-15 새 예시에서 패널의 한 줄이 "하나에 2개 — 메모리가 먼저 찬다"이고, 클러스터 패널에서 r7g.large 로 바꾸면 "5개"가 되며 노드가 둘에서 하나로 준다', async ({ page }) => {
    // 1배에서는 1:15 까지 파드가 넷 그대로다(파드가 늘어서 노드 수가 바뀌는 일이 끼지 않는다)
    await openExample(page, MEMORY_NAME, 4)
    const head = clusterHeadOf(page)
    const panel = page.getByRole('region', { name: '고른 것' })
    await expect(head).toHaveAccessibleName('EKS 클러스터, 노드 2')

    await blockNamed(page, '워커').click()
    await openGroup(page, '요청량')
    await expect(panel.getByRole('textbox', { name: 'requests.cpu' })).toHaveValue('250')
    await expect(panel.getByRole('textbox', { name: 'requests.memory' })).toHaveValue('3072')
    await expect(panel.getByText('m7g.large 하나에 2개 — 메모리가 먼저 찬다')).toBeVisible()

    await panel.getByRole('button', { name: '클러스터 설정' }).click()
    await panel.getByRole('combobox', { name: '인스턴스 종류' }).selectOption('r7g.large')
    await expect(panel.getByText('줄 수 있는 양 CPU 1,930m · 메모리 15,710Mi · 파드 29개까지')).toBeVisible()
    await expect(head).toHaveAccessibleName('EKS 클러스터, 노드 1, 고름')

    await blockNamed(page, '워커').click()
    await expect(panel.getByText('r7g.large 하나에 5개 — 메모리가 먼저 찬다')).toBeVisible()
  })

  test('AC-17 AC-20 새 예시를 돌리면 클러스터 칸의 노드마다 메모리 막대가 CPU 막대보다 먼저 차고, r7g.large 로 바꾸면 칸의 노드 수와 막대가 같이 바뀐다', async ({ page }) => {
    await openExample(page, MEMORY_NAME, 4)
    await blockNamed(page, '워커').click()
    await openGroup(page, '클러스터')
    const cluster = page.getByRole('region', { name: '고른 것' }).getByRole('img', { name: /^EKS 클러스터\. / })
    // 노드 상자마다 파드 칸의 수와 막대 둘의 백분율. 그림 안이라 data 속성으로 찾는다("요소 찾기"의 예외)
    const nodes = () =>
      cluster.locator('[data-node]').evaluateAll((boxes) =>
        boxes.map((box) => [box.querySelectorAll('[data-pod]').length, ...[...box.querySelectorAll('[data-resource]')].map((bar) => bar.textContent)]),
      )
    const filled = (resource: string) => cluster.locator(`[data-node="1"] [data-resource="${resource}"] .node-usage-fill`).evaluate((bar) => bar.getBoundingClientRect().width)
    expect(await nodes()).toEqual([[2, '26%', '82%'], [2, '26%', '82%']])
    expect(await filled('memory')).toBeGreaterThan((await filled('cpu')) * 2)

    // 파드 열이 다 돌면 큐가 비어도 한동안 그대로다. 1배로 늦춰 두고 인스턴스 종류를 바꾼다.
    // 바꾸면 처음 상태(파드 넷)로 맞춰진다. m7g.large 에서 노드 둘이던 넷이 노드 하나에 든다
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(cluster).toHaveAccessibleName('EKS 클러스터. 노드 5. CPU 26%, 메모리 82%. 워커 파드 Ready 10', { timeout: 30_000 })
    await page.getByRole('radio', { name: '1배', exact: true }).check()
    expect(await nodes()).toEqual(Array.from({ length: 5 }, () => [2, '26%', '82%']))

    const panel = page.getByRole('region', { name: '고른 것' })
    await panel.getByRole('button', { name: '클러스터 설정' }).click()
    await panel.getByRole('combobox', { name: '인스턴스 종류' }).selectOption('r7g.large')
    await expect(cluster).toHaveAccessibleName('EKS 클러스터. 노드 1. CPU 52%, 메모리 78%. 워커 파드 Ready 4')
    expect(await nodes()).toEqual([[4, '52%', '78%']])
  })
})
