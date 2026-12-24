import { expect, test, type Page } from '@playwright/test'
import { blockNamed, clusterHeadOf, opened, cardOf, elementGraphOf, openFromMenu, openGroup } from './docPage'

// 부하 테스트를 한 번에 지나가는 흐름(SPEC-005 AC-43 #118, SPEC-006 AC-40 #143, SPEC-008 AC-33 #180, SPEC-010 AC-41 #234): 예시를 열어 요소를 고르고 끝까지 돌린 뒤, 설정을 바꿔 다시 돌려 견준다.
// 5분 시험을 16배로 두 번 돌린다(한 번에 19초 남짓). 끝난 것은 시간이 아니라 단추의 이름으로 기다리고, 멈춘 그래프를 읽는다

const FINISHED = '끝 값으로 이어 가기'
const DURATION = 300 // 초

type Span = { from: number; to: number } // 계산의 시각(초)

// 카드의 요소 그래프에 그려진 못 따라간 동안(빨간 면)의 구간들. 그림에는 역할이 없어 data 속성으로 찾고("요소 찾기"의 예외),
// 면의 가로 자리를 시간 축(그림의 폭 = 시험 길이)의 시각으로 바꾼다
async function behindSpans(page: Page): Promise<Span[]> {
  const boxes = await elementGraphOf(page)
    .locator('.graph-lane path[data-line="behind"]')
    .evaluateAll((paths) =>
      paths.flatMap((path) => {
        if (!(path instanceof SVGPathElement) || path.ownerSVGElement === null) return []
        const { x, width } = path.getBBox()
        const whole = path.ownerSVGElement.viewBox.baseVal.width
        return [{ from: x / whole, to: (x + width) / whole }]
      }),
    )
  return boxes.map(({ from, to }) => ({ from: from * DURATION, to: to * DURATION }))
}

function lengthOf(spans: readonly Span[]): number {
  return spans.reduce((sum, { from, to }) => sum + (to - from), 0)
}

async function finished(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: FINISHED })).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('timer', { name: '지난 시간' })).toHaveText('5:00')
}

test.describe('SPEC-005 부하 테스트 — 전체 흐름', () => {
  test('AC-43 "자동 확장하는 API"를 끝까지 돌린 뒤 API 서버의 확인 주기를 줄여 처음부터 다시 돌리면, 그래프의 못 따라간 동안이 짧아진다', async ({ page }) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '자동 확장하는 API')
    await blockNamed(page, 'API 서버').click()
    await page.getByRole('radio', { name: '16배' }).check()
    await finished(page)

    const before = await behindSpans(page)
    expect(before).toHaveLength(1)
    // 1:00 에 뛰어 2:45 무렵에 따라잡는다(노드가 뜨기를 기다린다, SPEC-008 "예시"). 점이 초마다라 두 초의 여유
    expect(Math.abs(before[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(before[0].to - 165)).toBeLessThanOrEqual(2)

    await page.getByRole('button', { name: '파드 확장' }).click()
    const interval = page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '확인 주기' })
    await expect(interval).toHaveValue('15')
    await interval.fill('5')
    await interval.press('Enter')
    // 끝나서 멈춘 채 바꾼 설정은 지난 그래프를 바꾸지 않는다
    expect(await behindSpans(page)).toEqual(before)

    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(page.getByRole('button', { name: '멈춤' })).toBeVisible()
    await finished(page)

    // 노드가 뜨는 시간은 그대로라, 노드를 부르는 첫 확인이 이른 10초(1:15 → 1:05)만큼 짧아져 2:35 에 따라잡는다
    const after = await behindSpans(page)
    expect(after).toHaveLength(1)
    expect(Math.abs(after[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(after[0].to - 155)).toBeLessThanOrEqual(2)
    expect(after[0].to).toBeLessThan(before[0].to - 5)
  })
})

test.describe('SPEC-006 클러스터 펼쳐 보기 — 전체 흐름', () => {
  test('AC-40 "자동 확장하는 API"를 끝까지 돌린 뒤 노드가 뜨는 시간을 줄여 처음부터 다시 돌리면, 그래프의 못 따라간 동안이 짧아진다', async ({ page }) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '자동 확장하는 API')
    await blockNamed(page, 'API 서버').click()
    await page.getByRole('radio', { name: '16배' }).check()
    await finished(page)

    // 1:00 ~ 2:45 의 105초(SPEC-008 "예시"). 점이 초마다라 두 초의 여유
    const before = await behindSpans(page)
    expect(before).toHaveLength(1)
    expect(Math.abs(before[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(before[0].to - 165)).toBeLessThanOrEqual(2)
    await openGroup(page, '클러스터')
    const cluster = page.getByRole('img', { name: /^EKS 클러스터\. / })
    await expect(cluster).toHaveAccessibleName(/^EKS 클러스터\. 노드 3\. /)

    // 노드 설정은 클러스터의 것이다(SPEC-010). 고친 뒤 못 따라간 동안을 보러 API 서버로 돌아온다
    await clusterHeadOf(page).click()
    await openGroup(page, '노드 확장')
    const startup = page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '노드가 뜨는 시간' })
    await expect(startup).toHaveValue('60')
    await startup.fill('30')
    await startup.press('Enter')
    await blockNamed(page, 'API 서버').click()
    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(page.getByRole('button', { name: '멈춤' })).toBeVisible()
    await finished(page)

    // 노드를 30초 덜 기다려 2:15 에 따라잡는다(75초)
    const after = await behindSpans(page)
    expect(after).toHaveLength(1)
    expect(Math.abs(after[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(after[0].to - 135)).toBeLessThanOrEqual(2)
  })
})

test.describe('SPEC-008 확장 방식 설정 — 전체 흐름', () => {
  // 앞 시험의 선·길이·새로 고침(AC-23·24·26)도 여기서 같이 본다: 두 번 끝까지 돌리는 데 드는 시간을 한 번만 쓴다
  test('AC-33 AC-23 AC-24 AC-26 "자동 확장하는 API"를 Cluster Autoscaler 로 끝까지, Karpenter 로 되돌려 처음부터 돌리면 못 따라간 동안이 3:00 에서 1:45 로 짧아지고 앞 시험의 값과 함께 보인다. 새로 고치면 앞 시험이 없다', async ({ page }) => {
    test.setTimeout(240_000)
    const behindTime = page.getByRole('region', { name: '고른 것' }).getByText(/^못 따라간 동안 (없음|\d)/)
    const previousName = cardOf(page).getByRole('group', { name: '그래프' }).getByText('앞 시험', { exact: true })
    const line = (name: string) => elementGraphOf(page).locator(`.graph-lane path[data-line="${name}"]`)
    // 선이 꺾이는 시각(가로 자리). 눈금은 시험마다 달라 높이는 견주지 않는다
    const timesOf = async (name: string) => [...((await line(name).getAttribute('d')) ?? '').matchAll(/[MH]([\d.]+)/g)].map(([, x]) => x)
    const nodes = page.getByRole('region', { name: '고른 것' }).getByRole('group', { name: '노드 확장' })
    const method = nodes.getByRole('combobox', { name: '방식' })

    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '자동 확장하는 API')
    await clusterHeadOf(page).click()
    await openGroup(page, '노드 확장')
    await method.selectOption('Cluster Autoscaler')
    await blockNamed(page, 'API 서버').click()
    await page.getByRole('button', { name: '처음부터' }).click()
    await page.getByRole('radio', { name: '16배' }).check()
    await finished(page)

    // 노드가 뜨는 데 180초라 꼭대기(1:00~4:00)가 끝날 때까지 따라잡지 못한다. 점이 초마다라 두 초의 여유
    const slow = await behindSpans(page)
    expect(slow).toHaveLength(1)
    expect(Math.abs(slow[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(slow[0].to - 240)).toBeLessThanOrEqual(2)
    const slowLimit = await timesOf('limit')
    expect(slowLimit.length).toBeGreaterThan(290)

    await clusterHeadOf(page).click()
    await method.selectOption('Karpenter')
    await blockNamed(page, 'API 서버').click()
    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(previousName).toBeVisible()
    expect(await timesOf('previous')).toEqual(slowLimit)
    await finished(page)

    // 1:00 ~ 2:45 의 105초(SPEC-008 "예시")
    const fast = await behindSpans(page)
    expect(fast).toHaveLength(1)
    expect(Math.abs(fast[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(fast[0].to - 165)).toBeLessThanOrEqual(2)
    // 그래프 아래의 길이 둘이 저마다의 그래프에 그려졌던 면의 길이와 같다
    await expect(behindTime).toHaveText(/^못 따라간 동안 1분\s\d+초 · 앞\s시험\s(3분|2분\s\d+초)$/)
    const [now, previous] = ((await behindTime.textContent()) ?? '').split('·').map((text) => Number(/(\d+)분/.exec(text)?.[1] ?? 0) * 60 + Number(/(\d+)초/.exec(text)?.[1] ?? 0))
    expect(Math.abs(now - lengthOf(fast))).toBeLessThan(1)
    expect(Math.abs(previous - lengthOf(slow))).toBeLessThan(1)
    expect(now).toBeLessThan(previous)
    await expect(line('previous')).toHaveCount(1)

    await page.reload()
    await expect(blockNamed(page, 'API 서버')).toBeVisible()
    await blockNamed(page, 'API 서버').click()
    await expect(behindTime).toHaveText('못 따라간 동안 없음')
    await expect(previousName).toHaveCount(0)
    await expect(line('previous')).toHaveCount(0)
  })
})

test.describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 전체 흐름', () => {
  test('AC-41 "노드를 나눠 쓰는 API 와 워커"를 끝까지 돌린 뒤 틀의 머리로 클러스터를 골라 노드 최소를 3 으로 올리고 처음부터 돌리면, api 의 못 따라간 동안이 105초에서 45초로 짧아진다', async ({ page }) => {
    test.setTimeout(240_000)
    const minimum = page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '노드 최소' })
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '노드를 나눠 쓰는 API 와 워커')
    await blockNamed(page, 'api').click()
    await page.getByRole('radio', { name: '16배' }).check()
    await finished(page)

    // 1:00 ~ 2:45 의 105초(SPEC-010 "예시"). 점이 초마다라 두 초의 여유
    const before = await behindSpans(page)
    expect(before).toHaveLength(1)
    expect(Math.abs(before[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(before[0].to - 165)).toBeLessThanOrEqual(2)

    await clusterHeadOf(page).click()
    await expect(clusterHeadOf(page)).toHaveAccessibleName(/, 고름$/)
    await openGroup(page, '노드 확장')
    await expect(minimum).toHaveValue('1')
    await minimum.fill('3')
    await minimum.press('Enter')
    // 못 따라간 동안은 api 를 고른 그래프에 있다
    await blockNamed(page, 'api').click()
    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(page.getByRole('button', { name: '멈춤' })).toBeVisible()
    await finished(page)

    // 빈 노드가 미리 있어 1:15 에 만든 파드가 바로 놓이고, 뜨는 시간 30초 뒤인 1:45 에 따라잡는다
    const after = await behindSpans(page)
    expect(after).toHaveLength(1)
    expect(Math.abs(after[0].from - 60)).toBeLessThanOrEqual(2)
    expect(Math.abs(after[0].to - 105)).toBeLessThanOrEqual(2)
    await expect(page.getByRole('region', { name: '고른 것' }).getByText(/^못 따라간 동안 4\d초 · 앞\s시험\s1분\s4\d초$/)).toBeVisible()
  })
})
