import { expect, test, type Locator, type Page } from '@playwright/test'
import { examplesIn, type Example } from '../src/sim/examples'
import { koreanLeft } from '../src/test/koreanLeft'
import { documentFromExample } from '../src/workspace/document'
import { saveWorkspace } from '../src/workspace/storage'
import { canvasOf } from './docPage'

// SPEC-021 AC-9 영어로 연 예시 아홉의 캔버스 · 무너진 뒤 · 올리면 뜨는 정보 · 그래프 판 · 클러스터의 안쪽 화면에 한글이 없다.
// 멈춘 채로 바꾸는 것은 src/AppLanguageCanvas.test.tsx
// 영어 이름의 예시로 열어 빼는 것이 없다. 카드와 조각은 e2e/language-cards.spec.ts

// 트래픽을 다섯 배로 올린 예시: 기본값에서는 버티는 예시도 무너진다
function louder({ architecture, ...example }: Example): Example {
  const elements = architecture.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: element.settings.requestsPerSecond * 5 } } : element))
  return { ...example, architecture: { ...architecture, elements } }
}

// 예시를 저장된 문서로 두고 영어로 연다. 이름 메뉴의 글자에 기대지 않는다. 시계는 손으로 넘긴다
async function openExample(page: Page, example: Example): Promise<void> {
  const items: [string, string][] = []
  saveWorkspace({ getItem: () => null, setItem: (key, text) => items.push([key, text]), removeItem: () => undefined }, { current: documentFromExample(example), kept: null })
  await page.addInitScript((saved) => saved.forEach(([key, text]) => localStorage.setItem(key, text)), items)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/?lang=en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(canvasOf(page).getByRole('group')).toHaveCount(example.architecture.elements.length)
  await page.clock.pauseAt('2026-01-01T00:10:00')
}

async function expectNoKorean(area: Locator, what: string): Promise<void> {
  expect(await area.evaluate(koreanLeft), what).toEqual([])
}

for (const example of examplesIn('en').map(louder)) {
  test(`SPEC-021 AC-9 영어로 연 "${example.name}"의 캔버스 · 무너진 뒤 · 뜨는 정보 · 그래프 · 클러스터의 안에 한글이 없다`, async ({ page }) => {
    await openExample(page, example)
    const canvas = canvasOf(page)
    await expectNoKorean(canvas, '처음 화면')

    await page.getByRole('radio').last().check() // 가장 빠르게(16배)
    // 계산의 2분 반을 넘긴다: 예시마다 무너진 것이나 리전 장애가 있다
    const down = canvas.getByRole('group', { name: /, (Bottleneck|Region outage|Scaling up|Backlogged), / })
    let everDown = false // 늘어나는 예시는 무너졌다가 돌아온다
    for (let half = 0; half < 20; half += 1) {
      await page.clock.runFor(500)
      everDown ||= (await down.count()) > 0
      await expectNoKorean(canvas, `도는 중 ${half}`)
    }

    expect((await page.getByRole('timer').first().textContent()) ?? '').toMatch(/^2:[3-5]\d/)
    expect(everDown).toBe(true)

    const tip = page.locator('.tip-layer')
    const blocks = canvas.getByRole('group')
    for (let index = 0; index < example.architecture.elements.length; index += 1) {
      await blocks.nth(index).focus()
      await expectNoKorean(tip, `요소 ${index} 의 정보`)
    }
    for (const line of await canvas.getByTestId('connection').all()) {
      await line.dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 600, clientY: 300 })
      await expect(tip.locator('.element-tip-lines')).toBeVisible()
      await expectNoKorean(tip, '연결의 정보')
    }

    // 틀의 글자(이름표 · 영역 띠)에 뜨는 뜻 한 줄
    const words = canvas.locator('.frame-word')
    expect(await words.count()).toBeGreaterThan(0)
    for (const word of await words.all()) {
      await word.focus()
      await expect(word).toHaveAttribute('aria-describedby')
      await expectNoKorean(page.locator('.tip-line'), '틀의 뜻 한 줄')
    }

    await page.getByRole('button', { name: 'Graph', exact: true }).click()
    const graph = page.getByRole('img', { name: 'Traffic and response time over time' })
    await graph.hover({ position: { x: 60, y: 40 } })
    await expectNoKorean(page.locator('.sheet[data-place="graph"]'), '그래프 판')

    for (const enter of (await canvas.getByRole('button', { name: /^Enter cluster/ }).all()).slice(0, 1)) {
      await enter.click()
      const inside = page.locator('.inside-stage')
      await expect(inside.getByRole('img', { name: /EKS cluster\. Nodes \d/ })).toBeVisible()
      await expectNoKorean(inside, '클러스터의 안')
      await expect(page.getByRole('button', { name: 'Back to diagram' })).toBeVisible()
    }
  })
}
