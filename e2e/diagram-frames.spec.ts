import { expect, test, type Locator, type Page } from '@playwright/test'
import { ENTRY_BY_ID } from '../src/learn/entries'
import { blockNamed, boxOf, canvasOf, cardOf, clusterHeadOf, innerAreaOf, opened, openFromMenu, type Box } from './docPage'

// SPEC-016 구성도 틀(#326) 가운데 실제 배치·포인터가 있어야 확인되는 것: 틀이 블록·이름표·배지를 감싸는지, 끌기와 지우기를 따라오는지,
// 틀 위의 누르기와 네모 고르기, 처음 자리. 네모를 구하는 법은 src/frames/diagramRects.test.ts

const REGION = '리전 ap-northeast-2'
const [PUBLIC, PRIVATE, DATA] = ['퍼블릭 서브넷', '프라이빗 서브넷', '데이터 서브넷']
const ZONES = '가용 영역 2a · 2b · 2c'
const ALL = [REGION, 'VPC', PUBLIC, PRIVATE, DATA]

// 예시 "큐로 나눈 비동기 작업"의 블록마다 드는 틀 (스펙 "틀과 그 안에 드는 것" 표)
const HOMES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['사용자', []],
  ['외부 AI API', []],
  ['큐', [REGION]],
  ['ALB', [REGION, 'VPC', PUBLIC]],
  ['API 서버', [REGION, 'VPC', PRIVATE]],
  ['작업 처리', [REGION, 'VPC', PRIVATE]],
  ['캐시', [REGION, 'VPC', DATA]],
  ['DB', [REGION, 'VPC', DATA]],
]

// 틀은 역할이 없는 그림이라 이름표에서 찾는다: 이름표를 감싼 네모가 틀이다
function frameNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByText(name, { exact: true }).locator('..')
}

function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}

async function remove(page: Page, name: string): Promise<void> {
  await blockNamed(page, name).click()
  await expect(cardOf(page)).toBeVisible()
  await page.keyboard.press('Delete')
  await expect(blockNamed(page, name)).toHaveCount(0)
}

// 서브넷의 왼쪽 아래 구석: 블록도 선도 없는 틀의 면
async function cornerOf(page: Page, name: string): Promise<{ x: number; y: number }> {
  const box = await boxOf(frameNamed(page, name))
  return { x: box.x + 8, y: box.y + box.height - 8 }
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-016 구성도 틀', () => {
  test('AC-2 예시 "큐로 나눈 비동기 작업"에 리전 · VPC · 서브넷 셋의 틀이 있고, 블록과 이름표가 제 틀 안에 있으며 남의 틀에 걸치지 않는다', async ({ page }) => {
    for (const name of ALL) await expect(frameNamed(page, name)).toBeVisible()
    await expect(async () => {
      const frames = await Promise.all(ALL.map(async (name) => [name, await boxOf(frameNamed(page, name))] as const))
      for (const [block, homes] of HOMES) {
        const parts = [await boxOf(blockNamed(page, block)), await boxOf(blockNamed(page, block).getByText(block, { exact: true }))]
        for (const [name, frame] of frames) {
          for (const part of parts) {
            if (homes.includes(name)) expect(contains(frame, part), `${block} 이 ${name} 안`).toBe(true)
            else expect(overlaps(frame, part), `${block} 이 ${name} 밖`).toBe(false)
          }
        }
      }
      // 이름표도 제 틀 안에 있다
      for (const [name, frame] of frames) expect(contains(frame, await boxOf(canvasOf(page).getByText(name, { exact: true }))), `${name} 이름표`).toBe(true)
    }).toPass({ timeout: 5000 })
  })

  test('AC-3 무너진 블록의 배지까지 서브넷 틀 안에 있고, 틀의 이름표를 가리지 않는다', async ({ page }) => {
    const field = page.getByLabel('사용자 초당 요청 수')
    await field.fill('8000')
    await field.press('Enter')
    for (const [block, subnet] of [['ALB', PUBLIC], ['DB', DATA]] as const) {
      const badge = blockNamed(page, block).getByText(/무너짐/)
      await expect(badge).toBeVisible({ timeout: 15_000 })
      expect(contains(await boxOf(frameNamed(page, subnet)), await boxOf(badge)), block).toBe(true)
      expect(overlaps(await boxOf(canvasOf(page).getByText(subnet, { exact: true })), await boxOf(badge)), block).toBe(false)
    }
  })

  test('AC-3 블록을 끄는 동안 틀이 따라 커지고, 되돌리면 처음 네모 그대로다', async ({ page }) => {
    const sizes = () => Promise.all(ALL.map((name) => boxOf(frameNamed(page, name))))
    const before = await sizes()
    const db = await boxOf(blockNamed(page, 'DB'))
    const at = { x: db.x + db.width / 2, y: db.y + db.height / 2 }

    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await page.mouse.move(at.x + 60, at.y - 40, { steps: 8 })
    // 놓기 전에 데이터 서브넷과 그 바깥의 틀이 이미 커져 있고, 이웃 서브넷은 그대로다
    await expect.poll(async () => (await boxOf(frameNamed(page, DATA))).width).toBeGreaterThan(before[4].width + 30)
    const during = await sizes()
    for (const outer of [0, 1]) expect(during[outer].width).toBeGreaterThan(before[outer].width + 30)
    for (const neighbor of [2, 3]) expect(during[neighbor]).toEqual(before[neighbor])
    expect(contains(during[4], await boxOf(blockNamed(page, 'DB')))).toBe(true)
    await page.mouse.up()

    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect.poll(async () => (await boxOf(frameNamed(page, DATA))).width).toBeCloseTo(before[4].width, 1)
  })

  test('AC-4 DB 와 캐시를 지우면 데이터 서브넷이, VPC 안의 것을 다 지우면 VPC 가, 큐까지 지우면 리전이 사라진다', async ({ page }) => {
    await remove(page, 'DB')
    await expect(frameNamed(page, DATA)).toBeVisible()
    await remove(page, '캐시')
    await expect(frameNamed(page, DATA)).toHaveCount(0)
    await expect(frameNamed(page, 'VPC')).toBeVisible()

    for (const name of ['ALB', 'API 서버', '작업 처리']) await remove(page, name)
    await expect(frameNamed(page, 'VPC')).toHaveCount(0)
    await expect(frameNamed(page, REGION)).toBeVisible()

    await remove(page, '큐')
    await expect(frameNamed(page, REGION)).toHaveCount(0)
    await expect(blockNamed(page, '사용자')).toBeVisible()
  })

  test('AC-5 클러스터 틀이 프라이빗 서브넷 안에 있고, Lambda 는 프라이빗 서브넷 안 · 클러스터 틀 밖에 있다', async ({ page }) => {
    const cluster = await boxOf(canvasOf(page).getByTestId('cluster-frame')) // 이름 없는 그림이라 식별자로(PLAYBOOK "요소 찾기"의 예외)
    const subnet = await boxOf(frameNamed(page, PRIVATE))
    const lambda = await boxOf(blockNamed(page, '작업 처리'))
    expect(contains(subnet, cluster)).toBe(true)
    expect(contains(subnet, lambda)).toBe(true)
    expect(overlaps(cluster, lambda)).toBe(false)
    // 틀이 뒤에 있어 클러스터의 머리가 그대로 눌린다
    await clusterHeadOf(page).click()
    await expect(cardOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
  })

  test('AC-6 영역 띠가 클러스터 틀의 아래 가장자리에 있고 블록의 이름표와 겹치지 않는다. 노드가 늘면 네모가 같이 늘고 틀의 크기는 그대로다', async ({ page }) => {
    await openFromMenu(page, '자동 확장하는 API')
    const frame = canvasOf(page).getByTestId('cluster-frame')
    const band = canvasOf(page).getByRole('button', { name: /^가용 영역마다의 노드/ })
    const nodes = band.getByTestId('zone-node') // 글자 없는 장식이라 식별자로(PLAYBOOK "요소 찾기"의 예외)
    await expect(nodes).toHaveCount(1)
    await page.getByRole('button', { name: '멈춤' }).click()
    const label = blockNamed(page, 'API 서버').getByText('API 서버', { exact: true })
    const [outer, inner] = [await boxOf(frame), await boxOf(band)]
    expect(contains(outer, inner)).toBe(true)
    expect(outer.y + outer.height - (inner.y + inner.height)).toBeLessThanOrEqual(1)
    expect(overlaps(inner, await boxOf(label))).toBe(false)

    await page.getByRole('button', { name: '이어 가기' }).click()
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(nodes).toHaveCount(3, { timeout: 30_000 })
    expect(await boxOf(frame)).toEqual(outer)
    expect(contains(outer, await boxOf(band))).toBe(true)
  })

  test('AC-7 이름표에 올리거나 Tab 으로 가면 뜻 한 줄이 이름표 곁에 뜬다. 이름표에서 끌면 화면이 밀리고 Shift + 끌기는 고르는 네모다', async ({ page }) => {
    const label = canvasOf(page).getByRole('button', { name: PRIVATE })
    await label.hover()
    await expect(page.getByRole('tooltip')).toHaveText(ENTRY_BY_ID.subnet.one)
    await page.mouse.move(640, 700)
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    await canvasOf(page).focus()
    for (const [name, id] of [[REGION, 'region'], ['VPC', 'vpc'], [ZONES, 'availabilityZone'], [PUBLIC, 'subnet']] as const) {
      await page.keyboard.press('Tab')
      if (name === 'VPC') await page.keyboard.press('Tab') // 리전의 이름표 뒤의 복제 단추(SPEC-018)를 지나서
      await expect(canvasOf(page).getByRole('button', { name, exact: true })).toBeFocused()
      await expect(page.getByRole('tooltip')).toHaveText(ENTRY_BY_ID[id].one)
    }
    await page.keyboard.press('Escape')
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    // 가용 영역의 글자까지 VPC 의 틀 안에 있다
    expect(contains(await boxOf(frameNamed(page, 'VPC')), await boxOf(canvasOf(page).getByText(ZONES)))).toBe(true)

    // 이름표에서 끌면 빈 곳처럼 화면이 밀린다
    const pulled = await boxOf(label)
    await drag(page, { x: pulled.x + 8, y: pulled.y + pulled.height / 2 }, { x: pulled.x + 48, y: pulled.y + pulled.height / 2 + 30 })
    await expect.poll(async () => Math.round((await boxOf(label)).x - pulled.x)).toBe(40)

    const [from, api] = [await boxOf(label), await boxOf(blockNamed(page, 'API 서버'))]
    await page.keyboard.down('Shift')
    await drag(page, { x: from.x + 8, y: from.y + from.height / 2 }, { x: api.x + api.width / 2, y: api.y + api.height / 2 })
    await page.keyboard.up('Shift')
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)
  })

  test('AC-7 VPC 에 든 것이 하나뿐인 가장 좁은 틀에도 가용 영역의 글자가 든다', async ({ page }) => {
    await openFromMenu(page, '빈 캔버스')
    await page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name: '로드 밸런서' }).click()
    await expect(frameNamed(page, 'VPC')).toBeVisible()
    expect(contains(await boxOf(frameNamed(page, 'VPC')), await boxOf(canvasOf(page).getByText(ZONES)))).toBe(true)
  })

  test('AC-9 틀을 눌러도 골라지지 않고(고른 것이 풀린다), Tab 은 이름표에만 멈춘다(AC-7)', async ({ page }) => {
    await blockNamed(page, '사용자').click()
    await expect(cardOf(page)).toBeVisible()
    const corner = await cornerOf(page, PUBLIC)
    await page.mouse.click(corner.x, corner.y)
    await expect(cardOf(page)).toHaveCount(0)
    // 이름표를 눌러도 같다
    await blockNamed(page, '사용자').click()
    await expect(cardOf(page)).toBeVisible()
    await canvasOf(page).getByRole('button', { name: PUBLIC }).click()
    await expect(cardOf(page)).toHaveCount(0)
    for (const name of ALL) expect(await frameNamed(page, name).locator('button, a, input, [tabindex]').allTextContents(), name).toEqual(name === 'VPC' ? ['VPC', ZONES] : name === REGION ? [REGION, ''] : [name]) // 리전의 이름표 뒤는 그림뿐인 복제 단추(SPEC-018)
  })

  test('AC-9 틀 위에서 Shift 를 누른 채 끌면 고르는 네모가 그려지고 걸친 블록이 골라진다. 그냥 끌면 화면이 밀린다', async ({ page }) => {
    const start = await cornerOf(page, PRIVATE)
    const worker = await boxOf(blockNamed(page, '작업 처리'))
    await page.keyboard.down('Shift')
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(worker.x + worker.width / 2, worker.y + worker.height / 2, { steps: 8 })
    await expect(page.locator('.react-flow__selection')).toBeVisible() // React Flow 가 그리는 이름 없는 네모
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await expect(blockNamed(page, '작업 처리')).toHaveAccessibleName(/, 고름$/)
    await page.keyboard.press('Escape')

    const from = await cornerOf(page, PRIVATE)
    const before = await boxOf(blockNamed(page, 'ALB'))
    await drag(page, from, { x: from.x + 50, y: from.y + 30 })
    await expect.poll(async () => Math.round((await boxOf(blockNamed(page, 'ALB'))).x - before.x)).toBe(50)
  })

  test('처음 자리와 "전체 보기"가 리전의 틀까지 안쪽 영역에 들게 맞춘다', async ({ page }) => {
    const inside = async () => contains(innerAreaOf(page), await boxOf(frameNamed(page, REGION)))
    await expect.poll(inside).toBe(true)
    await openFromMenu(page, '쉬다가 깨어나는 워커')
    await expect(blockNamed(page, '워커')).toBeVisible()
    await expect.poll(inside).toBe(true)

    const corner = await cornerOf(page, REGION)
    await drag(page, corner, { x: corner.x + 40, y: corner.y - 300 })
    await expect.poll(inside).toBe(false)
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect.poll(inside).toBe(true)
  })
})

test.describe('SPEC-016 구성도 틀 — 좁은 화면', () => {
  test('보기만 하는 좁은 화면에도 같은 틀이 있다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('region', { name: '놓기' })).toHaveCount(0) // 좁은 화면의 틀로 바뀐 뒤에 잰다
    for (const name of ALL) await expect(frameNamed(page, name)).toHaveCount(1)
    await expect(blockNamed(page, 'ALB')).toBeVisible()
    expect(contains(await boxOf(frameNamed(page, PUBLIC)), await boxOf(blockNamed(page, 'ALB')))).toBe(true)
  })

  test('AC-7 폭 360 에서도 가장 긴 뜻이 화면 안에 든다', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await expect(page.getByRole('region', { name: '놓기' })).toHaveCount(0)
    await canvasOf(page).getByRole('button', { name: PUBLIC }).focus()
    const tip = page.getByRole('tooltip')
    await expect(tip).toHaveText(ENTRY_BY_ID.subnet.one)
    const box = await boxOf(tip)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
  })
})
