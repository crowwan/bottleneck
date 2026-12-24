import { expect, test, type Locator, type Page } from '@playwright/test'
import { cardBodyOf, opened, openGroup } from './docPage'

// SPEC-003 "설정 패널: 요소" 가운데 실제 브라우저의 포커스·배치가 있어야 확인되는 것: 칸을 떠나는 것(다른 블록 누르기)으로
// 반영되는지, 슬라이더를 끄는 동안 블록이 따라 바뀌는지, 확장 묶음을 펼친 컴퓨트가 낮은 화면에서 패널만 스크롤되는지(SPEC-008),
// 제품 아래의 값 한 줄이 줄을 밀거나 넘치지 않는지(SPEC-013).
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·expect.poll 류만 쓴다

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function fieldOf(page: Page, name: string): Locator {
  return panelOf(page).getByRole('textbox', { name, exact: true })
}

// 블록 이름에서 "사용률 N%" 의 N
async function utilizationOf(page: Page, name: string): Promise<number> {
  const label = (await blockNamed(page, name).getAttribute('aria-label')) ?? ''
  const match = /사용률 (\d+)%/.exec(label)
  return match ? Number(match[1]) : Number.NaN
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-003 설정 패널: 요소', () => {
  test('AC-16 숫자 칸에 치다가 다른 블록을 누르면 칸을 떠난 것으로 반영되고, 패널은 새 요소의 것이 된다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await openGroup(page, '처리')
    await fieldOf(page, '자기 일 시간').fill('120')

    await blockNamed(page, '캐시').click()

    await expect(fieldOf(page, '이름')).toHaveValue('캐시')
    await expect(fieldOf(page, '자기 일 시간')).toHaveValue('2')
    await blockNamed(page, 'API 서버').click()
    await expect(fieldOf(page, '자기 일 시간')).toHaveValue('120')
  })

  test('AC-18 replicas 슬라이더를 끄는 동안(놓기 전에도) 블록의 값이 따라 바뀐다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await expect.poll(() => utilizationOf(page, 'API 서버')).toBe(27)
    const slider = panelOf(page).getByRole('slider', { name: 'replicas' })
    await expect(slider).toHaveAttribute('max', '64')
    await slider.scrollIntoViewIfNeeded() // 카드가 길어 아래에 있다
    const box = await slider.boundingBox()
    if (box === null) throw new Error('슬라이더가 그려지지 않았다')
    // 손잡이(지름 16)의 가운데가 다니는 길: 양 끝에서 8 안쪽
    const at = (value: number) => box.x + 8 + ((box.width - 16) * value) / 64
    const y = box.y + box.height / 2

    await page.mouse.move(at(16), y)
    await page.mouse.down()
    await page.mouse.move(at(8), y, { steps: 6 })

    // 아직 놓지 않았다: 개수가 반쯤으로 줄어 사용률이 오른다
    await expect.poll(() => utilizationOf(page, 'API 서버')).toBeGreaterThan(40)
    await expect(fieldOf(page, 'replicas')).not.toHaveValue('16')
    await page.mouse.up()
  })
})

test.describe('SPEC-008 설정 패널의 확장 묶음', () => {
  const overflowOf = (page: Page) =>
    cardBodyOf(page).evaluate((body) => ({
      panel: body.scrollHeight - body.clientHeight,
      page: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }))

  test('AC-20 높이 720 에서 "파드 확장"을 접은 EKS 카드는 머리를 두고 몸만 스크롤해 "알아보기"까지 보인다(SPEC-014 로 바뀜)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await blockNamed(page, 'API 서버').click()

    await expect(panelOf(page).getByRole('button', { name: '파드 확장', expanded: false })).toBeAttached()
    expect((await overflowOf(page)).page).toBe(0)
    await cardBodyOf(page).hover()
    await page.mouse.wheel(0, 5000)
    for (const name of ['클러스터 설정', '알아보기', '지우기']) await expect(panelOf(page).getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    await expect(fieldOf(page, '이름')).toBeInViewport({ ratio: 1 })
  })

  test('AC-20 높이 720 에서 펼치면 카드의 몸만 스크롤하고, 휠로 끝까지 내려도 머리의 "지우기"가 보이고 눌린다. 줄 높이는 줄지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await blockNamed(page, 'API 서버').click()
    const rowHeight = async () => (await fieldOf(page, 'replicas').boundingBox())?.height
    const before = await rowHeight()
    await panelOf(page).getByRole('button', { name: '파드 확장' }).click()
    // 진짜 체크박스는 그린 길 아래에 투명하게 깔려 있어, 사람이 누르듯 줄(레이블)을 누른다
    await panelOf(page).getByText('자동 확장').click()
    await expect(fieldOf(page, '파드가 뜨는 시간')).toBeAttached()
    const remove = panelOf(page).getByRole('button', { name: '지우기' })
    await expect(remove).toBeInViewport({ ratio: 1 })

    const overflow = await overflowOf(page)
    expect(overflow.page).toBe(0)
    expect(overflow.panel).toBeGreaterThan(0)
    await cardBodyOf(page).hover()
    await page.mouse.wheel(0, 5000)

    await expect(remove).toBeInViewport({ ratio: 1 })
    await expect(fieldOf(page, '파드가 뜨는 시간')).toBeInViewport({ ratio: 1 })
    expect(await rowHeight()).toBe(before)
    await remove.click()
    await expect(blockNamed(page, 'API 서버')).toHaveCount(0)
  })

  test('AC-15·16 방식을 고르는 칸의 글자가 잘리지 않는다(카드 폭 288)', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await panelOf(page).getByRole('button', { name: '파드 확장' }).click()
    await panelOf(page).getByText('자동 확장').click()

    for (const [title, method] of [
      ['파드 확장', 'utilization'],
      ['파드 확장', 'queue'],
      ['노드 확장', 'clusterAutoscaler'],
    ]) {
      if (title === '노드 확장') await panelOf(page).getByRole('button', { name: '클러스터 설정' }).click()
      await openGroup(page, title)
      const select = panelOf(page).getByRole('group', { name: title }).getByRole('combobox', { name: '방식' })
      await select.selectOption(method)
      // 고른 글자의 폭을 칸의 글꼴로 재어 칸 안쪽 폭과 견준다(select 는 글자가 넘쳐도 scrollWidth 에 드러나지 않는다)
      const spare = await select.evaluate((element) => {
        if (!(element instanceof HTMLSelectElement)) return Number.NaN
        const style = getComputedStyle(element)
        const text = document.createElement('span')
        text.style.cssText = 'position:absolute;white-space:nowrap'
        text.style.font = style.font
        text.style.letterSpacing = style.letterSpacing
        text.textContent = element.selectedOptions[0].text
        document.body.append(text)
        const width = text.getBoundingClientRect().width
        text.remove()
        return element.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) - width
      })
      expect(spare, method).toBeGreaterThanOrEqual(0)
    }
  })
})

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

// 연결 선의 그어진 선(경로) 가운데를 누른다. 선은 그림이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
async function clickConnection(page: Page, name: string): Promise<void> {
  const box = await connectionNamed(page, name).getByTestId('connection').boundingBox()
  if (box === null) throw new Error(`${name} 선이 그려지지 않았다`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

// 지난 시간(분:초)을 초로
async function elapsedSeconds(page: Page): Promise<number> {
  const text = (await page.getByRole('timer', { name: '지난 시간' }).textContent()) ?? ''
  const match = /(\d+):(\d+)/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN
}

// 페이지의 오류(던진 것·콘솔 오류)를 모은다
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

test.describe('SPEC-003 설정 패널: 연결', () => {
  test('AC-21 호출 연결 선을 누르면 패널에 비율·타임아웃·재시도가 그 연결의 값으로 보인다', async ({ page }) => {
    await clickConnection(page, '호출: 작업 처리에서 외부 AI API까지')

    await expect(panelOf(page).getByRole('heading', { name: '작업 처리에서 외부 AI API까지' })).toBeVisible()
    await expect(fieldOf(page, '비율')).toHaveValue('100')
    await openGroup(page, '호출')
    await expect(fieldOf(page, '타임아웃')).toHaveValue('30')
    await expect(fieldOf(page, '재시도')).toHaveValue('0')
    await expect(panelOf(page).getByRole('slider', { name: '비율' })).toBeVisible()
  })
})

test.describe('SPEC-003 지우기', () => {
  test('AC-23 블록에 포커스를 두고 Delete 를 누르면 그 요소와 닿은 연결이 지워지고, 포커스는 캔버스로 가며 오류가 없다', async ({ page }) => {
    const errors = collectErrors(page)
    await blockNamed(page, '캐시').click()
    await blockNamed(page, '캐시').focus()

    await page.keyboard.press('Delete')

    await expect(blockNamed(page, '캐시')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: API 서버에서 캐시까지')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: 캐시에서 DB까지')).toHaveCount(0)
    await expect(panelOf(page)).toHaveCount(0)
    // 사라진 블록에 포커스가 남지 않는다(문서 몸이 아니라 캔버스)
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('캔버스')
    // 계산은 이어지고, 남은 연결 위로 점이 계속 흐른다
    const before = await elapsedSeconds(page)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThan(before)
    await expect.poll(() => connectionNamed(page, '호출: ALB에서 API 서버까지').locator('.connection-dots circle').count()).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })

  test('AC-23 패널의 "지우기"를 누르면 고른 연결이 지워지고 포커스는 캔버스로 간다', async ({ page }) => {
    const errors = collectErrors(page)
    await clickConnection(page, '넣기: API 서버에서 큐까지')

    await panelOf(page).getByRole('button', { name: '지우기' }).click()

    await expect(connectionNamed(page, '넣기: API 서버에서 큐까지')).toHaveCount(0)
    await expect(canvasOf(page)).toBeFocused()
    expect(errors).toEqual([])
  })

  test('AC-23 숫자 칸에 포커스가 있을 때 Backspace 는 칸의 글자만 지우고 요소는 남는다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await openGroup(page, '처리')
    await fieldOf(page, '동시 처리 수').click()
    await page.keyboard.press('ArrowRight') // 숫자(한 자리)의 뒤로. 맥의 End 는 커서를 옮기지 않는다

    await page.keyboard.press('Backspace')

    await expect(fieldOf(page, '동시 처리 수')).toHaveValue('')
    await expect(blockNamed(page, 'DB')).toHaveCount(1)
  })

  test('AC-7 마지막 발생원을 지우면 아래 조작 줄의 트래픽 줄이 없어지고 위 줄 응답 시간이 "—"다', async ({ page }) => {
    const errors = collectErrors(page)
    await blockNamed(page, '사용자').click()

    await page.keyboard.press('Delete')

    // 캔버스는 포커스를 받아 두기만 하고 링을 그리지 않는다(키보드로 지웠어도)
    await expect(canvasOf(page)).toBeFocused()
    await expect(canvasOf(page)).toHaveCSS('outline-style', 'none')
    await expect(page.getByRole('slider', { name: '사용자 트래픽' })).toHaveCount(0)
    await expect(page.getByRole('banner')).toContainText('응답 시간 —')
    expect(errors).toEqual([])
  })
})

test.describe('SPEC-010 설정 패널의 쿠버네티스의 말', () => {
  test('AC-33 키보드로 minReplicas 칸에 가면 설명이 패널을 가리지 않고 그 줄의 옆에 뜨고, 패널을 밀어도 줄을 따라간다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 480 }) // 패널이 스크롤되는 높이
    await blockNamed(page, 'API 서버').click()
    await panelOf(page).getByRole('button', { name: '파드 확장' }).click()
    await panelOf(page).getByText('자동 확장').click()
    await page.mouse.move(640, 100) // 스크롤된 카드가 포인터 아래로 다른 말을 가져오지 않게
    await panelOf(page).getByRole('combobox', { name: '방식' }).focus()
    await page.keyboard.press('Tab')
    await expect(fieldOf(page, 'minReplicas')).toBeFocused()

    const tip = page.getByRole('tooltip')
    await expect(tip).toHaveText('파드 확장이 지키는 가장 적은 파드 수')
    await expect(fieldOf(page, 'minReplicas')).toHaveAccessibleDescription('파드 확장이 지키는 가장 적은 파드 수')
    const distance = async () => {
      const [layer, field] = await Promise.all([tip.boundingBox(), fieldOf(page, 'minReplicas').boundingBox()])
      return layer === null || field === null ? Number.NaN : layer.y - field.y
    }
    const [layer, panel] = await Promise.all([tip.boundingBox(), panelOf(page).boundingBox()])
    if (layer === null || panel === null) throw new Error('화면에 그려지지 않았다')
    expect(layer.x).toBeGreaterThanOrEqual(panel.x + panel.width)
    const before = await distance()
    await cardBodyOf(page).evaluate((element) => element.scrollBy(0, 40))
    await expect.poll(async () => Math.abs((await distance()) - before)).toBeLessThanOrEqual(1)

    await page.keyboard.press('Escape')
    await expect(tip).toHaveCount(0)
    await expect(fieldOf(page, 'minReplicas')).toBeFocused()
  })

  test('AC-32 minReplicas·maxReplicas 가 글자가 넓게 그려져도 한 줄이고 숫자 칸과 겹치지 않는다', async ({ page }) => {
    await page.addStyleTag({ content: '.card { letter-spacing: 1px; }' })
    await blockNamed(page, 'API 서버').click()
    await panelOf(page).getByRole('button', { name: '파드 확장' }).click()
    await panelOf(page).getByText('자동 확장').click()
    for (const word of ['replicas', 'minReplicas', 'maxReplicas']) {
      const [label, field] = await Promise.all([panelOf(page).getByText(word, { exact: true }).boundingBox(), fieldOf(page, word).boundingBox()])
      if (label === null || field === null) throw new Error('화면에 그려지지 않았다')
      expect(label.height).toBeLessThan(30)
      expect(label.x + label.width).toBeLessThanOrEqual(field.x)
    }
  })
})

test.describe('SPEC-013 설정 패널의 값 한 줄', () => {
  const PRICES = [
    ['ALB', '시간당 $0.0225 + 지나간 양'],
    ['API 서버', '클러스터 시간당 $0.10 + 노드 — 노드의 값은 클러스터에서 정합니다'],
    ['작업 처리', '요청 100만 건에 $0.20 + 실행 시간'],
    ['큐', '요청 100만 건에 $0.40'],
    ['캐시', 'cache.m7g.large · 시간당 $0.19'],
    ['DB', 'db.t4g.medium · 시간당 $0.10'],
  ] as const

  // 글꼴이 넓은 기기를 흉내 내 글자 사이를 벌려도 같다
  for (const spacing of ['normal', '2px']) {
    test(`AC-21 제품마다의 한 줄이 제품 칸 아래에 있고, 다음 줄과 겹치거나 가로로 넘치지 않는다 (글자 사이 ${spacing})`, async ({ page }) => {
      await page.addStyleTag({ content: `.card { letter-spacing: ${spacing}; }` })
      for (const [name, text] of PRICES) {
        await blockNamed(page, name).click()
        // 값의 줄 다음은 첫 숫자 칸이거나(DB 는) 묶음 "처리"의 머리다
        const following = name === 'DB' ? panelOf(page).getByRole('button', { name: '처리' }) : panelOf(page).getByRole('textbox').nth(1)
        const line = panelOf(page).getByText(text, { exact: true })
        await expect(line).toBeVisible()
        const [product, price, next] = await Promise.all([
          panelOf(page).getByRole('combobox', { name: '제품' }).boundingBox(),
          line.boundingBox(),
          following.boundingBox(),
        ])
        if (product === null || price === null || next === null) throw new Error('화면에 그려지지 않았다')
        expect(price.y, name).toBeGreaterThanOrEqual(product.y + product.height)
        expect(price.y + price.height, name).toBeLessThanOrEqual(next.y)
        // 긴 낱말이 문단 밖으로 나가면 문단의 scrollWidth 에, 패널을 넓히면 패널의 것에 드러난다
        for (const part of [line, cardBodyOf(page)]) expect(await part.evaluate((element) => element.scrollWidth - element.clientWidth), name).toBe(0)
      }
    })
  }
})
