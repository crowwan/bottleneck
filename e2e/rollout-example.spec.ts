import { expect, test, type Page } from '@playwright/test'
import { exampleById } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import type { Architecture } from '../src/sim/architecture'
import { largeCluster } from '../src/test/architectures'
import { blockNamed, blocksOf, cardOf, elementGraphOf, enterButtonOf, importFile, insideOf, nameButtonOf, noticeOf, opened, openFromMenu, openGraph, openGroup } from './docPage'
import { openEnglishExample } from './englishPage'
import { expectSmooth, measureFrames } from './frameMeter'
import { rollingOut } from './rolloutPage'

// SPEC-024 예시 열째와 마무리(#416): 예시를 그대로 돌린 것과 maxUnavailable 을 0% 로 바꿔 다시 돌린 것의 흐름, 알아보기 "롤링 배포"를 여는 단추, 프레임.
// 시각과 값의 표는 src/sim/examples-run.test.ts

const EXAMPLE = '배포하는 동안의 서비스'

const answerOf = (page: Page) => page.getByRole('region', { name: '요약' }).getByRole('status')
const elapsedOf = (page: Page) => page.getByRole('timer', { name: '지난 시간' })

async function openExample(page: Page): Promise<void> {
  await openFromMenu(page, EXAMPLE)
  await expect(nameButtonOf(page)).toHaveAccessibleName(EXAMPLE)
}

async function visit(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
}

test('SPEC-024 AC-21 예시를 그대로 돌리면 배포하는 동안 API 서버가 넘쳤다가 돌아오고, maxUnavailable 을 0% 로 바꿔 다시 돌리면 끝까지 넘치지 않는다', async ({ page }) => {
  test.setTimeout(120_000)
  // 시계를 멈춰 두고 손으로 넘긴다: 1배라 넘긴 만큼이 계산의 시각이다
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await visit(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openExample(page)
  await page.clock.runFor(5000)
  await expect(noticeOf(page)).toBeEmpty()

  const card = cardOf(page)
  await blockNamed(page, 'API 서버').press('Enter')
  await openGroup(page, '배포')
  await expect(card.getByRole('switch', { name: '배포' })).toBeChecked()
  await expect(card.getByText('아직 배포하지 않았습니다')).toBeVisible()
  const restart = page.getByRole('button', { name: '처음부터', exact: true })

  // 그대로: 1:00 에 시작해 2:05 에 끝난다
  await restart.click()
  await page.clock.runFor(55_000)
  await expect(answerOf(page)).toHaveText('모두 버팀')
  await page.clock.runFor(35_000)
  await expect(elapsedOf(page)).toHaveText(/^1:30/)
  await expect(answerOf(page)).toHaveText('먼저 무너진 곳 API 서버')
  await expect(card.getByText(/^새 버전 \d\/8 · Ready 6\/8$/)).toBeVisible()
  await expect(elementGraphOf(page).getByText('배포', { exact: true })).toBeVisible()
  await page.clock.runFor(60_000)
  await expect(answerOf(page)).toHaveText('모두 버팀')
  await expect(card.getByText('배포에 1분 5초')).toBeVisible()
  await expect(card.getByText('배포 동안 실패한 요청 약 1,400건')).toBeVisible()

  // 0%: 바꾸는 것만으로는 다시 돌지 않는다. 처음부터 돌리면 받는 파드가 줄지 않는다
  const field = card.getByRole('textbox', { name: 'maxUnavailable' })
  await field.fill('0')
  await field.press('Enter')
  await expect(elapsedOf(page)).toHaveText(/^2:3/)
  await restart.click()
  await page.clock.runFor(58_000)
  for (let count = 0; count < 13; count += 1) {
    await page.clock.runFor(10_000)
    await expect(answerOf(page)).toHaveText('모두 버팀')
    if (count < 12) await expect(card.getByText(/^새 버전 \d\/8 · Ready 8\/8$/)).toBeVisible()
  }
  await expect(card.getByText('배포에 2분')).toBeVisible()
  await expect(card.getByText(/실패한 요청/)).toHaveCount(0)
})

for (const [language, words] of [
  ['ko', { card: '고른 것', group: '배포', open: '롤링 배포 알아보기', dialog: '알아보기', title: '롤링 배포' }],
  ['en', { card: 'Selection', group: 'Rollout', open: 'Learn about Rolling update', dialog: 'Learn', title: 'Rolling update' }],
] as const) {
  test(`SPEC-024 AC-22 묶음의 머리의 단추(${language})가 접혀 있어도 "${words.title}" 글을 열고, 고른 항목이 목록에 보이며, 닫으면 포커스가 단추로 돌아온다`, async ({ page }) => {
    const { architecture } = exampleById('rollingUpdate', language)
    if (language === 'en') await openEnglishExample(page, exampleById('rollingUpdate', 'en'))
    else {
      await visit(page)
      await openExample(page)
    }
    await blockNamed(page, architecture.elements.find(({ id }) => id === 'api')?.name ?? '').press('Enter')
    const card = page.getByRole('region', { name: words.card })
    await expect(card.getByRole('button', { name: words.group, exact: true })).toHaveAttribute('aria-expanded', 'false')
    const opener = card.getByRole('button', { name: words.open, exact: true })
    await opener.click()
    const dialog = page.getByRole('dialog', { name: words.dialog })
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(words.title)
    await expect(dialog.getByRole('button', { name: words.title, exact: true }).and(dialog.locator('[aria-current]'))).toBeInViewport({ ratio: 0.99 }) // 스크롤된 자리가 1px 아래로 어긋난다
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(opener).toBeFocused()
  })
}

test('SPEC-024 AC-23 예시 열째를 16배로 돌리는 동안 한 프레임의 일이 16.7ms 안이다: 배포가 시작하기 전부터 끝난 뒤까지, 카드와 그래프 판을 연 채', async ({ page }) => {
  test.setTimeout(60_000)
  await visit(page)
  await openExample(page)
  await blockNamed(page, 'API 서버').press('Enter')
  await openGroup(page, '배포')
  await openGraph(page)
  await page.getByRole('button', { name: '처음부터', exact: true }).click()
  await page.getByRole('radio', { name: '16배' }).check()
  expectSmooth(await measureFrames(page), '예시 열째 16배')
  await expect(cardOf(page).getByText('배포에 1분 5초')).toBeVisible() // 재는 동안 배포가 지나갔다
})

// 재는 동안(16배로 계산의 2분 남짓) 배포가 끝나지 않게 준비를 늦춘다
function slowToReady(architecture: Architecture): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, readyTime: 120 } } } : element,
    ),
  }
}

test('SPEC-024 AC-23 노드 30 · 파드 300 을 배포하는 동안 한 프레임의 일이 16.7ms 안이다: 클러스터의 안쪽 화면에서', async ({ page }) => {
  test.setTimeout(90_000)
  await visit(page)
  const { architecture } = rollingOut({ id: 'rollingUpdate', name: '노드 서른', description: '', architecture: slowToReady(largeCluster()) })
  await importFile(page, { name: 'large.json', text: serializeArchitecture(architecture, '노드 서른') })
  await expect(blocksOf(page)).toHaveCount(4)
  await enterButtonOf(page).click()
  await expect(insideOf(page).locator('[data-node]')).toHaveCount(30)
  await page.getByRole('radio', { name: '16배' }).check()
  // 그림은 하나로 읽혀 안의 것에는 역할이 없다
  const banded = insideOf(page).locator('.inside-pod[data-new]')
  await expect.poll(() => banded.count()).toBeGreaterThan(0)
  const work = await measureFrames(page)
  expect(await banded.count()).toBeGreaterThan(0) // 띠는 진행 중에만 있다: 재는 동안 끝나지 않았다
  expectSmooth(work, '노드 30 · 파드 300 배포 중')
})
