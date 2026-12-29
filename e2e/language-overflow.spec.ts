import { expect, test, type Locator, type Page } from '@playwright/test'
import { exampleById, examplesIn, type Example } from '../src/sim/examples'
import { inLanguage } from '../src/language/language'
import { ENTRY_BY_ID } from '../src/learn/entries'
import { boxOf, canvasOf, enterButtonOf } from './docPage'
import { louder, openEnglishExample } from './englishPage'
import { overflowsIn, sidewaysScroll } from './overflow'
import { ROLLOUT_START, rollingOut } from './rolloutPage'

// SPEC-021 "긴 글자": 영어 화면에서 글자가 담긴 것 밖으로 나가지 않고, 말줄임된 글자는 올리거나 포커스를 주면 전체가 뜬다.
// 무엇이 넘침인지는 overflow.ts. 글자 조각과 가리는 넓이는 language-type-count.spec.ts, 알아보기와 "새로운 기능"의 창은 language-articles.spec.ts

const card = (page: Page): Locator => page.getByRole('region', { name: 'Selection' })
const nameButton = (page: Page): Locator => page.getByRole('banner').getByRole('button').nth(1)
const tip = (page: Page): Locator => page.getByRole('tooltip')
const graphButton = (page: Page): Locator => page.getByRole('button', { name: 'Graph', exact: true })

type Box = { x: number; y: number; width: number; height: number }

async function expectFits(page: Page, when: string): Promise<void> {
  expect(await sidewaysScroll(page), when).toBe(0)
  expect(await overflowsIn(page), when).toEqual([])
}

async function unfoldAll(page: Page): Promise<void> {
  const folded = card(page).locator('.panel-fold-head[aria-expanded="false"]')
  while ((await folded.count()) > 0) await folded.first().click()
}

// 폭 셋의 화면. 좁은 화면은 그래프 띠(클러스터 칸)를, 넓은 화면은 그래프 판을 펼친 것까지 본다. 끝나면 1280 이다
async function expectFitsAtEveryWidth(page: Page, when: string): Promise<void> {
  for (const [width, height] of [[390, 844], [1024, 720], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.app-top')).toHaveCount(width < 760 ? 1 : 0) // 좁은 화면의 위 줄. 화면의 틀이 바뀔 때까지 기다린다
    await page.clock.runFor(200) // 폭이 바뀐 뒤의 그리기
    await expect(canvasOf(page).getByRole('group').first()).toBeVisible()
    await expectFits(page, `${when}, 폭 ${width}`)
    await graphButton(page).click()
    await expect(page.getByRole('img', { name: 'Traffic and response time over time' })).toBeVisible()
    await expectFits(page, `${when}, 폭 ${width} 에서 그래프를 펼친 때`)
    await graphButton(page).click()
  }
}

// 요소 · 연결 · 클러스터 · 리전의 카드와 펼치는 것들. 묶음을 접은 때와 펼친 때를 다 본다
async function expectOpenedFits(page: Page, when: string): Promise<void> {
  const canvas = canvasOf(page)
  const look = async (what: string): Promise<void> => {
    await expect(card(page)).toBeVisible()
    await expectFits(page, `${when}, ${what}`)
    await unfoldAll(page)
    await expectFits(page, `${when}, ${what} 를 펼친 때`)
  }
  for (const [index, block] of (await canvas.getByRole('group').all()).entries()) {
    await block.focus()
    await block.press('Enter')
    await look(`요소 ${index} 의 카드`)
  }
  for (const [index, edge] of (await canvas.locator('.react-flow__edge').all()).entries()) {
    await edge.dispatchEvent('click')
    await expect(card(page).getByRole('heading', { name: /^From .+ to .+$/ })).toBeVisible()
    await look(`연결 ${index} 의 카드`)
  }
  for (const head of await canvas.getByRole('button', { name: /^(EKS cluster|Region )/ }).all()) {
    await head.press('Enter')
    await look(`${await head.textContent()} 의 카드`)
  }
  await page.keyboard.press('Escape')

  for (const [opener, opened] of [
    [nameButton(page), 'Document menu'],
    [page.getByRole('button', { name: /^Cost / }), 'Cost breakdown'],
    [page.getByRole('button', { name: 'Load profile · Duration' }), 'Traffic'],
  ] as const) {
    await opener.click()
    await expect(page.getByRole('group', { name: opened, exact: true })).toBeVisible()
    await expectFits(page, `${when}, ${opened}`)
    await page.keyboard.press('Escape')
  }
  await page.keyboard.press('Shift+Slash')
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  await expectFits(page, `${when}, 단축키 창`)
  await page.keyboard.press('Escape')

  await enterButtonOf(page).first().click()
  await expect(page.getByRole('navigation', { name: 'Current location' })).toBeVisible()
  await page.clock.runFor(1000) // 들어가는 움직임
  await look('클러스터의 안')
  await card(page).getByRole('button', { name: /^Node \d/ }).first().click() // 배포로 비워진 노드는 지워져 1번부터가 아닐 수 있다
  await look('노드의 카드')
  await page.keyboard.press('e')
  await expect(page.getByRole('navigation', { name: 'Current location' })).toHaveCount(0)
  await page.clock.runFor(1000)
  await page.keyboard.press('Escape')
}

// 그 안에서 말줄임된 글자. 폭을 소수까지 견준다(1px 이 안 되게 모자라도 …이 된다)
async function cutTexts(within: Locator): Promise<string[]> {
  const found = await within.evaluateAll((roots) =>
    roots.flatMap((root) =>
      [root, ...root.querySelectorAll('*')].flatMap((part) => {
        if (getComputedStyle(part).textOverflow !== 'ellipsis') return []
        const range = document.createRange()
        range.selectNodeContents(part)
        return range.getBoundingClientRect().width > part.getBoundingClientRect().width + 0.01 ? [part.textContent ?? ''] : []
      }),
    ),
  )
  return found
}

const overlaps = (one: Box, other: Box): boolean => one.x < other.x + other.width && other.x < one.x + one.width && one.y < other.y + other.height && other.y < one.y + one.height

// 조각 넷과 왼쪽 아래의 단추가 서로 틈(--piece-gap 12)을 두고 떨어져 있다. 한쪽을 틈만큼 키워 견준다(놓기 조각과 위 · 아래 조각은 가로나 세로 한쪽으로만 떨어져 있다)
async function expectPiecesApart(page: Page, when: string): Promise<void> {
  const GAP = 11.5 // 소수 자리를 뺀 12
  const parts = await page.locator('.piece, .wide-tools').evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { name: element.getAttribute('data-place') ?? 'tools', x, y, width, height }
    }),
  )
  expect(parts, when).toHaveLength(5)
  for (const [index, one] of parts.entries())
    for (const other of parts.slice(index + 1))
      expect(overlaps({ x: one.x - GAP, y: one.y - GAP, width: one.width + GAP * 2, height: one.height + GAP * 2 }, other), `${when}: ${one.name} · ${other.name}`).toBe(false)
}

// 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다. 0.01em 은 영어의 폭이 CI(리눅스)와 같아지는 값이고, 0.06em 은 카탈로그의 넓은 글꼴이다
const FONTS = ['그대로', '0.01em'] as const
// "말줄임 없이 다 보인다"의 0.01em 은 로컬에서만 본다: CI 의 글꼴이 이미 그 폭이라 또 벌리면 두 번 넓어진다. 조각 사이의 틈은 어느 글꼴에서나 지켜야 해 0.06em 의 테스트가 CI 에서도 본다
function skipWidenedInCI(spacing: (typeof FONTS)[number]): void {
  test.skip(Boolean(process.env.CI) && spacing !== '그대로', 'CI 의 글꼴은 이미 이 폭이다')
}
async function widen(page: Page, spacing: string): Promise<void> {
  if (spacing !== '그대로') await page.addStyleTag({ content: `:is(.piece, .wide-tools) { letter-spacing: ${spacing}; }` })
}

// 예시 아홉째에서 둘째 리전도 멈춘 것: 요약의 답이 가장 길다
function withBothRegionsDown(): Example {
  const example = exampleById('regionOutage', 'en')
  const regions = example.architecture.regions.map((region) => ({ ...region, outage: { start: 60, length: null } }))
  return { ...example, architecture: { ...example.architecture, regions } }
}

// 요약 조각의 답과 숫자는 말줄임되지 않는다. 폭을 소수까지 견준다: 1px 이 안 되게 모자라도 "Bottlene…"이 되는데 scrollWidth 는 정수라 모른다(배치의 눈금은 1/64px)
async function expectSummaryWhole(page: Page, when: string): Promise<void> {
  const cut = await page.getByRole('region', { name: 'Summary' }).evaluate((summary) =>
    [...summary.querySelectorAll('.summary-answer > span, .summary-value, .cost-button-price')].flatMap((part) => {
      const range = document.createRange()
      range.selectNodeContents(part)
      return range.getBoundingClientRect().width > part.getBoundingClientRect().width + 0.01 ? [part.textContent] : []
    }),
  )
  expect(cut, when).toEqual([])
}

for (const example of examplesIn('en').map(louder)) {
  test(`SPEC-021 AC-15 AC-17 "${example.name}": 폭 1280 · 1024 · 390 의 처음 화면과 무너진 뒤에 가로 스크롤이 없고 글자가 담긴 것 밖으로 나가지 않으며, 도는 동안 요약의 답과 숫자가 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(120_000)
    await openEnglishExample(page, example)
    await expectFitsAtEveryWidth(page, '처음 화면')
    await expectOpenedFits(page, '처음 화면')

    await page.getByRole('radio').last().check() // 가장 빠르게(16배)
    for (let half = 0; half < 24; half += 1) {
      await page.clock.runFor(500)
      const when = `${await page.getByRole('timer').first().textContent()}`
      await expectFits(page, when)
      await expectSummaryWhole(page, when)
      if (half === 8) {
        await page.getByRole('button', { name: 'Pause', exact: true }).click()
        await expectFitsAtEveryWidth(page, `무너지는 중 ${when}`)
        await expectOpenedFits(page, `무너지는 중 ${when}`)
        await page.getByRole('button', { name: 'Resume', exact: true }).click()
      }
    }
    await expectFitsAtEveryWidth(page, '무너진 뒤')
    await expectOpenedFits(page, '무너진 뒤')
  })
}

// 범례를 재는 글자 사이. CI 의 0.06em 은 로컬의 0.075em 쯤이라, 로컬에서도 그만큼은 보게 0.09em 을 더한다(#415: 한국어의 막대의 이름이 CI 에서만 넘쳤다)
const LEGEND_FONTS = ['0', '0.01em', '0.06em', '0.09em'] as const

// 범례의 말이 다섯(SPEC-022), 다른 워크로드가 있어 여섯, 리전이 둘이라 칸이 둘인 것. 띠는 조각이 아니라 widen 이 닿지 않는다.
// 범례에만 건다: 칸 전체를 벌리면 노드 상자의 이름까지 넓어진다. CI 의 글꼴은 이 글자에서 0.02em 쯤 넓어 0.06em 을 얹으면 0.08em 이 되는데, 범례는 로컬의 0.12em 에서도 든다
for (const id of ['autoscaleApi', 'sharedNodes', 'twoRegions'] as const) {
  test(`SPEC-021 AC-15 SPEC-022 AC-16 "${exampleById(id, 'en').name}": 폭 390 의 그래프 띠를 펼친 클러스터 칸의 글자가 넘치지 않고, 범례는 넓은 글꼴(글자 사이 0.09em 까지)에서도 넘치지 않는 세 줄이다`, async ({ page }) => {
    await openEnglishExample(page, exampleById(id, 'en'))
    await page.setViewportSize({ width: 390, height: 844 })
    await graphButton(page).click()
    const legend = page.locator('.cluster-legend').first()
    await expect(legend).toBeVisible()
    for (const spacing of LEGEND_FONTS) {
      await page.addStyleTag({ content: `.cluster-legend { letter-spacing: ${spacing}; }` })
      await expectFits(page, `글자 사이 ${spacing}`)
      expect((await boxOf(legend)).height, `글자 사이 ${spacing}`).toBeCloseTo(14 * 3, 0)
    }
  })
}

// 배포 중에는 범례에 "새 버전"이 더해져 말이 여섯이다(SPEC-024. 좁은 화면에는 고르기가 없어 "다른 워크로드"는 없다). 한국어의 것도 여기서 같이 본다
for (const id of ['autoscaleApi', 'sharedNodes'] as const) {
  test(`SPEC-024 AC-20 배포 중인 "${exampleById(id, 'en').name}": 폭 390 의 그래프 띠를 펼친 클러스터 칸의 글자가 두 언어와 넓은 글꼴에서 넘치지 않고 범례는 그대로 세 줄이다`, async ({ page }) => {
    await openEnglishExample(page, rollingOut(exampleById(id, 'en')))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.runFor((ROLLOUT_START + 5) * 1000)
    await graphButton(page).click()
    const legend = page.locator('.cluster-legend').first()
    for (const [language, word] of [['en', 'New version'], ['ko', '새 버전']] as const) {
      if (language === 'ko') {
        await page.goto('/?lang=ko')
        await page.clock.runFor((ROLLOUT_START + 5) * 1000)
        await page.getByRole('button', { name: '그래프', exact: true }).click()
      }
      await expect(legend.getByText(word)).toBeVisible()
      for (const spacing of LEGEND_FONTS) {
        await page.addStyleTag({ content: `.cluster-legend { letter-spacing: ${spacing}; }` })
        await expectFits(page, `${language}, 글자 사이 ${spacing}`)
        expect((await boxOf(legend)).height, `${language}, 글자 사이 ${spacing}`).toBeCloseTo(14 * 3, 0)
      }
    }
  })
}

test.describe('SPEC-021 말줄임된 글자의 전체', () => {
  const longest = exampleById('memoryWorker', 'en')

  test('AC-16 말줄임된 문서 이름에 올리면 전체가 뜨고 벗어나면 사라지며, 읽히는 이름은 늘 전체다. 다 보이는 이름에는 뜨지 않는다', async ({ page }) => {
    await openEnglishExample(page, longest)
    await expect(nameButton(page)).toHaveAccessibleName(longest.name)
    await nameButton(page).hover()
    await expect(tip(page)).toHaveText(longest.name)
    await page.mouse.move(640, 640)
    await expect(tip(page)).toHaveCount(0)

    await nameButton(page).click()
    await page.getByRole('group', { name: 'Document menu' }).getByRole('button', { name: 'Autoscaling API' }).click()
    await expect(nameButton(page)).toHaveAccessibleName('Autoscaling API')
    await page.mouse.move(640, 640)
    await nameButton(page).hover()
    await page.clock.runFor(500)
    await expect(tip(page)).toHaveCount(0)
  })

  test('AC-16 키보드로 가면 그 옆에 전체가 뜨고 Esc 나 다음 것으로 가면 사라진다. 이름 메뉴의 줄은 이름과 설명이 같이 뜬다', async ({ page }) => {
    await openEnglishExample(page, longest)
    await page.setViewportSize({ width: 760, height: 720 }) // 1280 에서는 단추의 글자가 다 보인다
    const profile = page.getByRole('button', { name: 'Load profile · Duration' })
    await page.getByRole('textbox', { name: 'Users requests per second' }).focus()
    await page.keyboard.press('Tab')
    await expect(profile).toBeFocused()
    await expect(tip(page)).toHaveText('Load profile · Duration')
    await page.keyboard.press('Escape')
    await expect(tip(page)).toHaveCount(0)

    // 넓은 화면에서는 메뉴가 늘어나 예시의 줄이 다 보인다(SPEC-024). 말줄임되는 것은 이름의 길이에 끝이 없는 방금 것의 줄이다
    await page.setViewportSize({ width: 1280, height: 720 })
    const longName = 'Checkout, orders, notifications, settlement, search indexing and recommendations in one service'
    const menu = page.getByRole('group', { name: 'Document menu' })
    const tabTo = async (row: Locator): Promise<void> => {
      for (let count = 0; count < 20 && !(await row.evaluate((element) => element === document.activeElement)); count += 1) await page.keyboard.press('Tab')
      await expect(row).toBeFocused()
    }
    await nameButton(page).click()
    const field = menu.getByRole('textbox', { name: 'Name' })
    await field.fill(longName)
    await field.press('Enter')
    await menu.getByRole('button', { name: longest.name, exact: true }).click()
    await expect(menu).toHaveCount(0)
    await page.mouse.move(640, 640) // 누르고 가만히 둔 포인터가 포커스로 뜬 것을 가로채지 않게
    await nameButton(page).focus()
    await page.keyboard.press('Enter')
    const kept = menu.getByRole('button', { name: 'Restore previous document', exact: true })
    await tabTo(kept)
    await expect(tip(page)).toHaveText(longName)
    const [box, shown] = [await boxOf(kept), await boxOf(tip(page))]
    expect(overlaps(box, shown)).toBe(false)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)

    // 가장 좁은 폰에서는 예시의 이름도 설명도 말줄임되어 같이 뜬다
    await page.setViewportSize({ width: 320, height: 844 })
    await expect(page.locator('.app-top')).toHaveCount(1)
    await nameButton(page).focus()
    await page.keyboard.press('Enter')
    const row = menu.getByRole('button', { name: longest.name, exact: true })
    await expect(row).toHaveAccessibleDescription(longest.description)
    await tabTo(row)
    await expect(tip(page)).toHaveText(`${longest.name} · ${longest.description}`)
    // 줄이 사라지면 그 글자도 사라진다. 포커스가 돌아간 이름 단추의 것이 뜬다
    await page.keyboard.press('Enter')
    await expect(menu).toHaveCount(0)
    await expect(tip(page)).toHaveText(longest.name)
  })

  test('AC-16 무너진 뒤의 화면에서 말줄임된 것 하나하나가 올리면 전체를 띄운다', async ({ page }) => {
    // 1280 에서는 거의 다 보여, 말줄임이 남는 조건에서 본다: 두 리전이 다 멈춰 답이 길고, 왼쪽 아래의 단추가 구석에 있는 가장 좁은 폭(1104)이고, 글꼴이 넓다
    await openEnglishExample(page, withBothRegionsDown())
    await page.setViewportSize({ width: 1104, height: 720 })
    await widen(page, '0.06em')
    await page.getByRole('radio').last().check()
    await page.clock.runFor(12_000)
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await nameButton(page).click()
    const cut = page.locator('.piece *').filter({ visible: true })
    const indexes = await cut.evaluateAll((parts) =>
      parts.flatMap((part, index) => (getComputedStyle(part).textOverflow === 'ellipsis' && part.scrollWidth > part.clientWidth ? [index] : [])),
    )
    const texts: string[] = []
    for (const index of indexes) {
      const text = (await cut.nth(index).textContent()) ?? ''
      await page.mouse.move(640, 640) // 누른 단추 위에 그대로 있던 포인터도 다시 올리게
      await cut.nth(index).hover()
      await expect(tip(page)).toContainText(text)
      texts.push(text)
    }
    expect(texts).toEqual(expect.arrayContaining(['Service that loses a region', 'Response time', 'Error rate', 'Load profile · Duration']))
  })

  test('AC-16 폭 390 의 그래프 띠에서 말줄임된 클러스터의 이름도 올리면 전체가 뜬다', async ({ page }) => {
    await openEnglishExample(page, exampleById('twoRegions', 'en'))
    await page.setViewportSize({ width: 390, height: 844 })
    await graphButton(page).click()
    const name = page.locator('.cluster-name', { hasText: 'N. Virginia · EKS cluster' })
    await name.hover()
    await expect(tip(page)).toHaveText('N. Virginia · EKS cluster')
  })

  test('AC-16 AC-14 리전의 틀보다 긴 이름표는 말줄임되고 전체 이름이 뜻과 같이 뜬다. 한국어 화면은 자르지 않는다', async ({ page }) => {
    const { architecture, ...rest } = exampleById('regionOutage', 'en')
    // 둘째 리전에 ALB 하나만 남겨 틀을 가장 좁게 한다
    const [seoul, second] = architecture.regions
    const elements = architecture.elements.filter((element) => !('region' in element) || element.region === seoul.id || element.kind === 'loadBalancer')
    const ids = new Set(elements.map(({ id }) => id))
    const connections = architecture.connections.filter(({ from, to }) => ids.has(from) && ids.has(to))
    const regions = [seoul, { ...second, code: 'eu-central-1' as const, outage: { start: 0, length: null } }]
    await openEnglishExample(page, { ...rest, architecture: { ...architecture, elements, connections, regions } })
    await page.clock.runFor(1000)
    const label = canvasOf(page).getByRole('button', { name: 'Region eu-central-1 · Frankfurt · Outage', exact: true })
    await expect(label).toBeVisible()
    await expectFits(page, '가장 좁은 리전')
    await label.hover()
    await expect(tip(page)).toHaveText(`Region eu-central-1 · Frankfurt · Outage — ${inLanguage('en', () => ENTRY_BY_ID.region.one)}`)
    await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
    await expect(canvasOf(page).getByRole('button', { name: '리전 ap-northeast-2 · 서울', exact: true })).toHaveCSS('text-overflow', 'clip')
  })
})

test.describe('SPEC-021 놓기 조각과 조작 조각', () => {
  test('AC-19 영어 화면의 1280×720 에서 놓기 조각의 종류 여덟과 단추 다섯이 스크롤 없이 들고, 누르는 곳이 모두 44 이상이며 이름이 다 보인다', async ({ page }) => {
    await openEnglishExample(page, exampleById('asyncQueue', 'en'))
    const palette = page.getByRole('region', { name: 'Palette' })
    expect((await boxOf(palette)).height).toBeLessThanOrEqual(627) // 드는 높이는 630 이다
    const buttons = await palette.getByRole('button').all()
    expect(buttons).toHaveLength(13)
    for (const button of buttons) {
      await expect(button).toBeInViewport({ ratio: 1 })
      const box = await boxOf(button)
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    const kinds = palette.getByRole('group', { name: 'Add elements' })
    expect(await kinds.evaluate((list) => [list.scrollHeight - list.clientHeight, list.scrollWidth - list.clientWidth])).toEqual([0, 0])
    await expect(kinds.getByRole('button')).toHaveText([/^Traffic source/, /^Load balancer/, /^Compute/, /^Queue/, /^Cache/, /^Database/, /^External API/, /^DNS/])
  })

  // 두 언어의 폭은 글꼴에 따라 몇 px 다르다. 한국어의 그래프는 남는 폭이라 글꼴이 좁으면 조금 더 넓다
  const NARROWER = 4
  const piece = (page: Page): Locator => page.locator('.piece[data-place="controls"]')
  const partsOf = async (page: Page) => {
    const [input, graph, slider] = await Promise.all(['.traffic-input', '.controls-graph-room', '.traffic-slider'].map(async (part) => (await boxOf(piece(page).locator(part))).width))
    return { input, graph, slider }
  }

  for (const spacing of FONTS) {
    test(`SPEC-021 AC-14 AC-15 1280×720 에서 조작 조각이 글자만큼 늘어나 "Load profile · Duration" 이 다 보이고, 숫자 칸 · 작은 그래프 · 슬라이더는 한국어 화면보다 ${NARROWER}px 넘게 좁지 않다 (글자 사이 ${spacing})`, async ({ page }) => {
      skipWidenedInCI(spacing)
      await openEnglishExample(page, exampleById('asyncQueue', 'en'))
      await widen(page, spacing)
      expect(await cutTexts(piece(page))).toEqual([])
      await expectPiecesApart(page, '처음 화면')
      const controls = await boxOf(piece(page))
      const english = await partsOf(page)
      // 그래프 판은 조작 조각과 같은 폭이다
      await graphButton(page).click()
      const sheet = await boxOf(page.locator('.sheet[data-place="graph"]'))
      expect([sheet.x, sheet.width]).toEqual([controls.x, controls.width])
      await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
      const korean = await partsOf(page)
      const measured = JSON.stringify({ english, korean })
      expect((await boxOf(piece(page))).width).toBe(744)
      expect(english.input, measured).toBeGreaterThanOrEqual(korean.input - NARROWER)
      expect(english.graph, measured).toBeGreaterThanOrEqual(korean.graph - NARROWER)
      expect(english.slider, measured).toBeGreaterThanOrEqual(korean.slider - NARROWER)
    })
  }

  for (const { width, spacing } of [{ width: 1104, spacing: '0.01em' }, { width: 1280, spacing: '0.06em' }]) {
    test(`SPEC-021 AC-15 자리가 모자라면 긴 단추의 글자가 먼저 말줄임되고 작은 그래프 · 슬라이더 · 숫자 칸은 제 폭을 지킨다 (폭 ${width}, 글자 사이 ${spacing})`, async ({ page }) => {
      await openEnglishExample(page, exampleById('asyncQueue', 'en'))
      await page.setViewportSize({ width, height: 720 })
      await widen(page, spacing)
      expect(await cutTexts(piece(page))).toEqual(['Load profile · Duration'])
      const { input, graph, slider } = await partsOf(page)
      expect([input, graph, slider].map(Math.round)).toEqual([80, 64, 104]) // --traffic-input-w, --mini-graph-w-en, --traffic-slider-piece-w
      await expectPiecesApart(page, `폭 ${width}`)
    })
  }
})

test.describe('SPEC-021 조각이 글자만큼 늘어난다', () => {
  const summary = (page: Page): Locator => page.getByRole('region', { name: 'Summary' })

  for (const [id, spacing] of (['autoscaleApi', 'regionOutage'] as const).flatMap((each) => FONTS.map((font) => [each, font] as const))) {
    const example = exampleById(id, 'en')
    test(`AC-15 "${example.name}": 1280×720 의 처음 화면과 무너진 뒤에 단추와 값의 이름이 말줄임 없이 다 보이고 조각끼리 겹치지 않는다 (글자 사이 ${spacing})`, async ({ page }) => {
      skipWidenedInCI(spacing)
      await openEnglishExample(page, example)
      await widen(page, spacing)
      const names = page.locator('.piece:is([data-place="summary"], [data-place="controls"])')
      expect(await cutTexts(names)).toEqual([])
      await page.getByRole('radio').last().check()
      const answers = new Set<string | null>()
      for (let count = 0; count < 40; count += 1) {
        await page.clock.runFor(400)
        const when = (await page.getByRole('timer').first().textContent()) ?? ''
        answers.add(await summary(page).getByRole('status').textContent())
        expect(await cutTexts(names), when).toEqual([])
        await expectPiecesApart(page, when)
      }
      expect([...answers]).toContain(id === 'autoscaleApi' ? 'Bottleneck API server' : 'Region outage: Seoul')
    })
  }

  for (const spacing of FONTS) {
    test(`AC-15 시험이 끝나 멈춤 단추가 길어지면 그래프와 슬라이더가 좁아져 글자가 다 보인다 (글자 사이 ${spacing})`, async ({ page }) => {
      skipWidenedInCI(spacing)
      await openEnglishExample(page, exampleById('autoscaleApi', 'en'))
      await widen(page, spacing)
      await page.getByRole('radio').last().check()
      await page.clock.runFor(22_000)
      await expect(page.getByRole('button', { name: 'Continue at final rate' })).toBeVisible()
      expect(await cutTexts(page.locator('.toggle-button, .control-button'))).toEqual([])
      await expectFits(page, '끝난 뒤')
      await expectPiecesApart(page, '끝난 뒤')
    })
  }

  for (const width of [1280, 1104, 760]) {
    test(`AC-15 폭 ${width}: 글꼴이 아주 넓어도(글자 사이 0.06em) 처음 화면 · 끝난 뒤에 조작 조각과 왼쪽 아래의 단추가 틈을 두고 떨어져 있다`, async ({ page }) => {
      await openEnglishExample(page, exampleById('autoscaleApi', 'en'))
      await page.setViewportSize({ width, height: 720 })
      await widen(page, '0.06em')
      await expectPiecesApart(page, '처음 화면')
      await page.getByRole('radio').last().check()
      await page.clock.runFor(22_000)
      await expect(page.getByRole('button', { name: 'Continue at final rate' })).toBeVisible()
      await expectPiecesApart(page, '끝난 뒤')
    })
  }

  for (const width of [1280, 1104, 1103, 1024, 1023, 760]) {
    test(`AC-15 폭 ${width}: 두 리전이 다 멈춰 답이 가장 길 때에도 조각 · 왼쪽 아래의 단추가 겹치지 않고 답과 숫자가 잘리지 않으며 가로 스크롤이 없다`, async ({ page }) => {
      await openEnglishExample(page, withBothRegionsDown())
      await page.setViewportSize({ width, height: 720 })
      await page.getByRole('radio').last().check()
      await page.clock.runFor(8000)
      await expect(summary(page).getByRole('status')).toHaveText('Region outage: Seoul · N. Virginia')
      await expectFits(page, `폭 ${width}`)
      await expectSummaryWhole(page, `폭 ${width}`)
      await expectPiecesApart(page, `폭 ${width}`)
    })
  }

  for (const language of ['en', 'ko'] as const) {
    for (const height of [720, 600, 900]) {
      test(`#400 ${language === 'en' ? '영어' : '한국어'} 화면의 1280×${height} 에서 React Flow 글자표시가 다 보이고 조각에 가려지지 않는다`, async ({ page }) => {
        await openEnglishExample(page, exampleById('asyncQueue', 'en'))
        if (language === 'ko') await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
        await expect(page.locator('html')).toHaveAttribute('lang', language)
        await page.setViewportSize({ width: 1280, height })
        const mark = page.locator('.react-flow__attribution')
        await expect(mark).toHaveText('React Flow')
        await expect(mark).toBeInViewport({ ratio: 1 })
        const box = await boxOf(mark)
        for (const cover of await page.locator('.piece, .wide-tools').all()) expect(overlaps(box, await boxOf(cover))).toBe(false)
      })
    }
  }
})
