import { expect, test, type Locator, type Page } from '@playwright/test'
import { serializeArchitecture } from '../src/sim/format'
import type { Architecture } from '../src/sim/architecture'
import { exampleById, type ExampleId } from '../src/sim/examples'
import { largeCluster } from '../src/test/architectures'
import { blockNamed, blocksOf, boxOf, cardOf, elapsedSeconds, enterButtonOf, importFile, insideOf, nameButtonOf, opened, openFromMenu, openGroup } from './docPage'
import { openEnglishExample } from './englishPage'
import { expectSmooth, measureFrames } from './frameMeter'

// SPEC-022 파드의 한살이(#408) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 올렸다 내리는 전체 흐름, 한꺼번에 끝나는 동안의 프레임, 안쪽 화면의 범례의 자리.
// 모양과 말은 src/inside · src/cluster 의 컴포넌트 테스트, 고른 뒤의 글자 세기는 e2e/type-count.spec.ts, 영어 화면은 e2e/language-*.spec.ts

// 그림은 하나로 읽혀 안의 것에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외)
const podsOf = (page: Page, state: string): Locator => insideOf(page).locator(`[data-pod="${state}"]`)

async function enter(page: Page): Promise<void> {
  await enterButtonOf(page).click()
  await expect(insideOf(page)).toBeFocused()
  await expect.poll(() => page.evaluate(() => document.querySelector('.inside-stage')?.getAnimations().length)).toBe(0)
}

type Look = { nodes: number; ready: number; notReady: number; terminating: number }

// 한 순간의 그림을 한 번에 읽는다
function lookAt(page: Page): Promise<Look> {
  return insideOf(page).evaluate((picture) => {
    const count = (selector: string) => picture.querySelectorAll(selector).length
    return { nodes: count('[data-node][data-ready="true"]'), ready: count('[data-pod="running"]'), notReady: count('[data-pod="notReady"]'), terminating: count('[data-pod="terminating"]') }
  })
}

test('SPEC-022 AC-19 "자동 확장하는 API"를 올렸다 내리면 새 파드가 Running 0/1 을 거쳐 받기 시작하고, 줄어든 파드가 Terminating 을 거쳐 사라진 뒤에 빈 노드가 지워진다', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, '자동 확장하는 API')
  await expect(nameButtonOf(page)).toHaveAccessibleName('자동 확장하는 API')
  await enter(page)
  await page.getByRole('radio', { name: '16배' }).check()

  // 한 번에 계산의 1.6초쯤 넘긴다. 가장 짧은 상태(Terminating 5초)도 두 번은 보인다
  const looks: Look[] = []
  const runUntil = async (done: () => Promise<boolean>): Promise<void> => {
    for (let count = 0; count < 600; count += 1) {
      if (await done()) return
      await page.clock.runFor(100)
      looks.push(await lookAt(page))
    }
    throw new Error('기다리던 모습이 되지 않았다')
  }
  const goOn = page.getByRole('button', { name: '끝 값으로 이어 가기' })
  await runUntil(() => goOn.isVisible())
  const most = Math.max(...looks.map(({ nodes }) => nodes))
  const grown = looks.at(-1)
  expect(most).toBe(3)

  // 늘 때: 준비 전인 파드가 보인 뒤에 그만큼 Ready 가 는다
  const firstNotReady = looks.findIndex(({ notReady }) => notReady > 0)
  const firstGrowth = looks.findIndex(({ ready }) => ready > looks[0].ready)
  expect(firstNotReady).toBeGreaterThan(-1)
  expect(firstGrowth).toBeGreaterThan(firstNotReady)
  expect(looks[firstGrowth].ready - looks[0].ready).toBe(looks[firstGrowth - 1].notReady)

  // 줄 때: Terminating 이 보이는 동안 노드는 그대로이고, 다 사라진 뒤에 지워진다
  await goOn.click()
  looks.length = 0
  await runUntil(async () => (looks.at(-1)?.nodes ?? most) < most)
  const firstGone = looks.findIndex(({ terminating }) => terminating > 0)
  expect(firstGone).toBeGreaterThan(-1)
  expect(looks[firstGone].ready).toBe((grown?.ready ?? 0) - looks[firstGone].terminating) // 끝나기 시작한 때부터 받지 않는다
  expect(looks.filter(({ terminating }) => terminating > 0).every(({ nodes }) => nodes === most)).toBe(true)
  expect(looks.at(-1)?.terminating).toBe(0)
})

// 파드 확장이 켜져 있어 파드 최대를 낮추면 넘는 파드가 그 걸음에 모두 없어진다(replicas 를 바꾸면 처음 상태로 맞춰 Terminating 을 거치지 않는다).
// 확인 주기가 길어 그 밖에는 수가 그대로이고, 끝나는 시간이 길어 재는 동안 내내 Terminating 이다
function slowToEnd(architecture: Architecture): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, enabled: true, min: 1, max: 300, interval: 300, terminationTime: 280 } } } : element,
    ),
  }
}

test('SPEC-022 AC-17 노드 30 · 파드 300 에서 거의 모두가 한꺼번에 Terminating 인 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: 'large.json', text: serializeArchitecture(slowToEnd(largeCluster()), '노드 서른') })
  await expect(blocksOf(page)).toHaveCount(4)
  await enter(page)
  await expect(podsOf(page, 'running')).toHaveCount(300)

  for (const name of ['API', '워커']) {
    await cardOf(page).getByRole('list', { name: 'Deployment' }).getByRole('button', { name: new RegExp(`^${name} `) }).click()
    await openGroup(page, '파드 확장')
    const max = cardOf(page).getByRole('textbox', { name: 'maxReplicas' })
    await max.fill('1')
    await max.press('Enter')
    await cardOf(page).getByRole('button', { name: '클러스터 설정' }).click()
  }
  await expect(podsOf(page, 'terminating')).toHaveCount(298)
  await page.getByRole('radio', { name: '16배' }).check()
  const work = await measureFrames(page)
  await expect(podsOf(page, 'terminating')).toHaveCount(298) // 재는 동안 내내 그랬다
  expect(await elapsedSeconds(page)).toBeLessThan(300)
  expectSmooth(work, '파드 298 이 Terminating')
})

for (const [language, buttons] of [
  ['ko', { enter: '클러스터 안으로 들어가기', leave: '흐름으로', fit: '전체 보기' }],
  ['en', { enter: 'Enter cluster', leave: 'Back to diagram', fit: 'Zoom to fit' }],
] as const) {
  for (const width of [1280, 1024, 760]) {
    test(`SPEC-022 AC-12 창 폭 ${width}(${language}) 의 안쪽 화면에서 범례의 다섯 말이 카드 · 놓기 조각 · 단추와 겹치지 않고 다 보인다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await page.goto(language === 'en' ? '/?lang=en' : '/')
      await opened(page)
      await page.locator('.cluster-frame').getByRole('button', { name: buttons.enter }).click()
      const box = page.locator('.pod-legend')
      await expect(box).toBeVisible()
      const area = await boxOf(box)
      for (const word of ['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating']) {
        const at = await boxOf(box.getByText(word, { exact: true }))
        expect(at.x).toBeGreaterThanOrEqual(area.x)
        expect(at.x + at.width).toBeLessThanOrEqual(area.x + area.width)
        expect(at.y + at.height).toBeLessThanOrEqual(area.y + area.height + 0.5)
      }
      const others = [page.locator('.card'), page.locator('.piece[data-place="palette"]'), page.locator('.piece[data-place="controls"]'), page.locator('.bar-legend'), page.getByRole('button', { name: buttons.leave }), page.getByRole('button', { name: buttons.fit })]
      for (const other of others) {
        const { x, y, width: wide, height } = await boxOf(other)
        const apart = x >= area.x + area.width || x + wide <= area.x || y >= area.y + area.height || y + height <= area.y
        expect(apart, await other.evaluate((element) => element.className)).toBe(true)
      }
    })
  }
}

test('SPEC-022 AC-18 카드의 묶음 머리와 "준비까지" 칸 곁의 단추로 글을 열고 닫으면 포커스가 그 단추에 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '자동 확장하는 API')
  await blockNamed(page, 'API 서버').click()
  await openGroup(page, '파드의 한살이')
  for (const name of ['파드의 한살이', '준비 확인']) {
    const opener = cardOf(page).getByRole('button', { name: `${name} 알아보기` })
    await opener.click()
    await expect(page.getByRole('dialog', { name: '알아보기' }).getByRole('heading', { level: 3 })).toHaveText(name)
    await page.keyboard.press('Escape')
    await expect(opener).toBeFocused()
  }
})

async function openExampleIn(page: Page, id: ExampleId, language: 'ko' | 'en'): Promise<void> {
  const example = exampleById(id, language)
  if (language === 'en') return openEnglishExample(page, example)
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, example.name)
  await expect(nameButtonOf(page)).toHaveAccessibleName(example.name)
}

// 말이 다섯인 것과, 다른 워크로드가 있어 여섯인 것
for (const [language, group, id, count] of [['ko', '클러스터', 'autoscaleApi', 5], ['ko', '클러스터', 'sharedNodes', 6], ['en', 'Cluster', 'autoscaleApi', 5], ['en', 'Cluster', 'sharedNodes', 6]] as const) {
  test(`SPEC-022 카드의 클러스터 칸(${language}, 말 ${count})에서 막대 둘의 이름은 파드의 말들 아래에 따로 한 줄이고, 범례는 네 줄을 넘지 않는다`, async ({ page }) => {
    await openExampleIn(page, id, language)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.locator('.react-flow__node[data-id="api"] [role="group"]').first().click()
    await page.locator('.card').getByRole('button', { name: group, exact: true }).click()
    // 칸은 그림 하나라 안의 줄에는 역할이 없다
    const { height, words, keys } = await page.locator('.card .cluster-legend').evaluate((legend) => {
      const rows = [...legend.children].map((part) => ({ key: part.matches('.cluster-usage-key'), y: part.getBoundingClientRect().top }))
      return { height: legend.getBoundingClientRect().height, words: rows.filter(({ key }) => !key).map(({ y }) => y), keys: rows.filter(({ key }) => key).map(({ y }) => y) }
    })
    expect(words).toHaveLength(count)
    expect(new Set(keys).size).toBe(1)
    expect(keys[0]).toBeGreaterThan(Math.max(...words))
    expect(height).toBeLessThanOrEqual(14 * 4 + 2 * 3)
  })
}
