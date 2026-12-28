import { expect, test, type Locator, type Page } from '@playwright/test'
import { exampleById, examplesIn } from '../src/sim/examples'
import { inLanguage } from '../src/language/language'
import { ENTRY_BY_ID } from '../src/learn/entries'
import { boxOf, canvasOf, enterButtonOf } from './docPage'
import { louder, openEnglishExample } from './englishPage'
import { overflowsIn, sidewaysScroll } from './overflow'

// SPEC-021 "긴 글자": 영어 화면에서 글자가 담긴 것 밖으로 나가지 않고, 말줄임된 글자는 올리거나 포커스를 주면 전체가 뜬다.
// 무엇이 넘침인지는 overflow.ts. 글자 조각과 가리는 넓이는 language-type-count.spec.ts, 알아보기와 "새로운 기능"의 창은 language-articles.spec.ts

const card = (page: Page): Locator => page.getByRole('region', { name: 'Selection' })
const nameButton = (page: Page): Locator => page.getByRole('banner').getByRole('button').nth(1)
const tip = (page: Page): Locator => page.getByRole('tooltip')
const graphButton = (page: Page): Locator => page.getByRole('button', { name: 'Graph', exact: true })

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
  await card(page).getByRole('button', { name: /^Node 1/ }).click()
  await look('노드의 카드')
  await page.keyboard.press('e')
  await expect(page.getByRole('navigation', { name: 'Current location' })).toHaveCount(0)
  await page.clock.runFor(1000)
  await page.keyboard.press('Escape')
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
    const profile = page.getByRole('button', { name: 'Load profile · Duration' })
    await page.getByRole('textbox', { name: 'Users requests per second' }).focus()
    await page.keyboard.press('Tab')
    await expect(profile).toBeFocused()
    await expect(tip(page)).toHaveText('Load profile · Duration')
    await page.keyboard.press('Escape')
    await expect(tip(page)).toHaveCount(0)

    await nameButton(page).focus()
    await page.keyboard.press('Enter')
    const menu = page.getByRole('group', { name: 'Document menu' })
    const row = menu.getByRole('button', { name: longest.name, exact: true })
    await expect(row).toHaveAccessibleDescription(longest.description)
    for (let count = 0; count < 20 && !(await row.evaluate((element) => element === document.activeElement)); count += 1) await page.keyboard.press('Tab')
    await expect(tip(page)).toHaveText(`${longest.name} · ${longest.description}`)
    const [box, shown] = [await boxOf(row), await boxOf(tip(page))]
    expect(shown.x >= box.x + box.width || shown.y >= box.y + box.height || shown.x + shown.width <= box.x || shown.y + shown.height <= box.y).toBe(true)
    // 줄이 사라지면 그 글자도 사라진다. 포커스가 돌아간 이름 단추의 것이 뜬다
    await page.keyboard.press('Enter')
    await expect(menu).toHaveCount(0)
    await expect(tip(page)).toHaveText(longest.name)
  })

  test('AC-16 무너진 뒤의 화면에서 말줄임된 것 하나하나가 올리면 전체를 띄운다', async ({ page }) => {
    await openEnglishExample(page, exampleById('regionOutage', 'en'))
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

  // 두 언어의 줄지 않는 글자(Pause · Restart · req/s 와 멈춤 · 처음부터 · 초당)의 폭이 달라 남는 폭도 몇 px 다르다. 글꼴이 넓으면 영어의 단추가 가장 작은 폭에 닿아 그만큼 그래프가 준다
  const NARROWER = 4
  // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다. 0.01em 은 영어의 폭이 CI 와 같아지는 값이고, 0.06em 은 카탈로그의 넓은 글꼴이다
  for (const spacing of ['그대로', '0.01em', '0.06em']) {
    test(`AC-14 AC-15 조작 조각의 긴 단추가 먼저 줄어, 조각과 숫자 칸의 폭은 한국어 화면과 같고 작은 그래프와 슬라이더는 ${NARROWER}px 넘게 좁지 않다 (글자 사이 ${spacing})`, async ({ page }) => {
      await openEnglishExample(page, exampleById('asyncQueue', 'en'))
      if (spacing !== '그대로') await page.addStyleTag({ content: `.piece[data-place='controls'] { letter-spacing: ${spacing}; }` })
      const piece = page.locator('.piece[data-place="controls"]')
      const widths = async () => {
        const [controls, input, graph, slider] = await Promise.all(
          [piece, piece.locator('.traffic-input'), piece.locator('.controls-graph-room'), piece.locator('.traffic-slider')].map(async (part) => (await boxOf(part)).width),
        )
        return { same: [controls, input].map(Math.round), graph, slider }
      }
      const english = await widths()
      await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
      const korean = await widths()
      const measured = JSON.stringify({ english, korean })
      expect(english.same, measured).toEqual([744, 80])
      expect(korean.same, measured).toEqual([744, 80])
      expect(english.graph, measured).toBeGreaterThanOrEqual(korean.graph - NARROWER)
      expect(english.slider, measured).toBeGreaterThanOrEqual(korean.slider - NARROWER)
    })
  }
})
