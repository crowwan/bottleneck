import { expect, test, type Locator, type Page } from '@playwright/test'
import { serializeArchitecture } from '../src/sim/format'
import { twoRegions } from '../src/test/architectures'
import { blockNamed, boxOf, canvasOf, cardOf, importFile, innerAreaOf, nameButtonOf, opened, openFromMenu, type Box } from './docPage'
import { ringArea } from './focusRing'

// SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기"(#361) 가운데 실제 배치 · 포인터 · 키보드가 있어야 확인되는 것:
// 단추와 메뉴의 자리, 복제한 뒤 두 리전이 다 보임, 키보드만으로 복제하고 고르기, 새로 고친 뒤에 남음. 나머지는 src/AppRegionEdit.test.tsx

const label = (page: Page, text: string): Locator => canvasOf(page).getByRole('button', { name: new RegExp(`^리전 ${text}(, 고름)?$`) })
const copyOf = (page: Page, name: string): Locator => canvasOf(page).getByRole('button', { name: `${name} 리전 복제` })
const menuOf = (page: Page, title: string): Locator => page.getByRole('group', { name: title })
// 틀은 역할이 없는 그림이라 이름표를 감싼 네모로 찾는다
const frameOf = (page: Page, text: string): Locator => label(page, text).locator('..')

function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

async function openAutoscale(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '자동 확장하는 API')
  await expect(blockNamed(page, 'API 서버')).toBeVisible()
}

async function openArchitecture(page: Page, architecture: ReturnType<typeof twoRegions>): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: '여럿.json', text: serializeArchitecture(architecture, '여럿') })
  await expect(nameButtonOf(page)).toHaveAccessibleName('여럿')
}

async function copy(page: Page, name: string, title: string, to: string): Promise<void> {
  await copyOf(page, name).click()
  await menuOf(page, title).getByRole('button', { name: to }).click()
}

test.describe('SPEC-018 리전을 복제하고 고치기', () => {
  test('AC-7 AC-8 이름표 곁의 단추로 복제하면 두 리전이 다 보이게 맞춰지고, 되돌리면 하나로 돌아간다', async ({ page }) => {
    await openAutoscale(page)
    const button = copyOf(page, '서울')
    // 단추는 리전의 이름표와 한 줄이고 틀 안에 있다
    expect(contains(await boxOf(frameOf(page, 'ap-northeast-2')), await boxOf(button))).toBe(true)
    expect(Math.abs((await boxOf(button)).y - (await boxOf(label(page, 'ap-northeast-2'))).y)).toBeLessThan(1)

    // 이름표처럼 여기서 끌면 화면이 밀리고 메뉴는 열리지 않는다
    const before = await boxOf(button)
    await page.mouse.move(before.x + 8, before.y + 8)
    await page.mouse.down()
    await page.mouse.move(before.x + 48, before.y + 38, { steps: 5 })
    await page.mouse.up()
    await expect.poll(async () => Math.round((await boxOf(button)).x - before.x)).toBe(40)
    await expect(menuOf(page, '서울을 복제')).toHaveCount(0)

    await button.click()
    const menu = menuOf(page, '서울을 복제')
    const [menuBox, buttonBox] = [await boxOf(menu), await boxOf(button)]
    expect(menuBox.y).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height)
    expect(menuBox.y - buttonBox.y - buttonBox.height).toBeLessThan(12)
    expect(contains({ x: 0, y: 0, width: 1280, height: 720 }, menuBox)).toBe(true)
    await menu.getByRole('button', { name: 'us-east-1 · 버지니아' }).click()

    await expect(label(page, 'us-east-1 · 버지니아')).toBeFocused()
    await expect(cardOf(page)).toHaveCount(0)
    await expect(async () => {
      const [seoul, virginia] = [await boxOf(frameOf(page, 'ap-northeast-2 · 서울')), await boxOf(frameOf(page, 'us-east-1 · 버지니아'))]
      expect(seoul.y + seoul.height).toBeLessThan(virginia.y)
      expect(virginia.width).toBeCloseTo(seoul.width, 0)
      for (const box of [seoul, virginia]) expect(contains(innerAreaOf(page), box)).toBe(true)
    }).toPass({ timeout: 5000 })

    await page.keyboard.press('ControlOrMeta+z')
    await expect(label(page, 'ap-northeast-2')).toBeVisible()
    await expect(label(page, 'us-east-1')).toHaveCount(0)
  })

  test('AC-7 AC-9 키보드만으로 복제하고, 새 리전을 고르고, 카드에서 코드를 바꾼다. 열린 메뉴에서 누른 단축키는 듣지 않는다', async ({ page }) => {
    await openAutoscale(page)
    await label(page, 'ap-northeast-2').focus()
    await page.keyboard.press('Tab')
    await expect(copyOf(page, '서울')).toBeFocused()
    const ring = await boxOf(copyOf(page, '서울'))
    const png = await page.screenshot({ clip: { x: ring.x - 8, y: ring.y - 8, width: ring.width + 16, height: ring.height + 16 } })
    expect((await ringArea(page, png.toString('base64'))).pixels).toBeGreaterThan(20)

    await page.keyboard.press('Enter')
    const first = menuOf(page, '서울을 복제').getByRole('button').first()
    await expect(first).toBeFocused()
    await page.keyboard.press('g')
    await expect(page.getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })).toHaveCount(0)
    // 메뉴의 끝에서 Tab 으로 나가면 메뉴가 닫히고 단추의 다음 것(VPC)으로 간다
    for (let count = 0; count < 3; count += 1) await page.keyboard.press('Tab')
    await expect(menuOf(page, '서울을 복제')).toHaveCount(0)
    await expect(canvasOf(page).getByRole('button', { name: 'VPC' })).toBeFocused()

    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(label(page, 'us-east-1 · 버지니아')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(cardOf(page).getByRole('heading', { name: '버지니아' })).toBeVisible()
    await cardOf(page).getByRole('combobox', { name: '리전' }).selectOption('eu-central-1')
    await expect(label(page, 'eu-central-1 · 프랑크푸르트')).toHaveAccessibleName(/고름$/)
    await expect(canvasOf(page).getByRole('button', { name: '가용 영역 1a · 1b · 1c' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(label(page, 'eu-central-1 · 프랑크푸르트')).toBeFocused()
  })

  test('AC-9 고른 리전의 틀만 굵은 실선이고, 카드의 줄과 단추가 스크롤 없이 카드 안에 다 보인다', async ({ page }) => {
    await openArchitecture(page, twoRegions())
    await label(page, 'us-east-1 · 버지니아').click()
    const line = (text: string) => frameOf(page, text).locator('.diagram-frame-line rect').evaluate((rect) => getComputedStyle(rect).strokeDasharray)
    expect(await line('us-east-1 · 버지니아')).toBe('none')
    expect(await line('ap-northeast-2 · 서울')).not.toBe('none')
    const card = await boxOf(cardOf(page))
    for (const name of ['리전 복제', '리전 지우기', '알아보기']) expect(contains(card, await boxOf(cardOf(page).getByRole('button', { name, exact: true }))), name).toBe(true)
    expect(contains(card, await boxOf(cardOf(page).getByRole('combobox', { name: '리전' })))).toBe(true)
  })

  test('AC-8 리전이 셋이면 단추를 눌러도 메뉴가 없고, 포커스를 주면 까닭이 뜬다. 하나를 지우면 다시 켜진다', async ({ page }) => {
    await openArchitecture(page, twoRegions())
    await copy(page, '서울', '서울을 복제', 'eu-central-1 · 프랑크푸르트')
    await expect(label(page, 'eu-central-1 · 프랑크푸르트')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(copyOf(page, '프랑크푸르트')).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveText('리전은 셋까지 둡니다')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('group', { name: /복제$/ })).toHaveCount(0)

    await label(page, 'eu-central-1 · 프랑크푸르트').click()
    await cardOf(page).getByRole('button', { name: '리전 지우기' }).click()
    await expect(label(page, 'eu-central-1')).toHaveCount(0)
    await expect(copyOf(page, '서울')).not.toHaveAttribute('aria-disabled')
  })

  test('복제한 리전은 요청을 받지 않아 0% 이고, 사용자의 위치는 올리면 뜨는 정보에 있다. 새로 고쳐도 둘 다 남는다', async ({ page }) => {
    await openAutoscale(page)
    await copy(page, '서울', '서울을 복제', 'us-east-1 · 버지니아')
    const albs = canvasOf(page).getByRole('group', { name: /^ALB,/ })
    await expect(albs).toHaveCount(2)
    await expect(albs.nth(1)).toHaveAccessibleName(/0%/)
    await blockNamed(page, '사용자').click()
    await cardOf(page).getByRole('combobox', { name: '위치' }).selectOption('usEast')
    await page.keyboard.press('Escape')
    await blockNamed(page, '사용자').hover()
    await expect(page.getByRole('tooltip')).toContainText('미국 동부')
    await page.reload()
    await expect(label(page, 'us-east-1 · 버지니아')).toBeVisible()
    await blockNamed(page, '사용자').click()
    await expect(cardOf(page).getByRole('combobox', { name: '위치' })).toHaveValue('usEast')
  })
})
