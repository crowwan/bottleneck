import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { blocksOf, nameButtonOf, menuOf, rowOf, noticeOf, openFromMenu, exportFile, importFile } from './docPage'

// SPEC-004 파일로 내보내기와 불러오기(#91): 실제 내려받기(download 이벤트)와 파일 고르는 창(filechooser)으로 본다
// (AC-9 의 파일 줄, AC-31~35). 테스트마다 새 컨텍스트라 저장소가 비어 있는 데서 시작한다(처음 방문 → 기준 예시)

const FIRST_NAME = '큐로 나눈 비동기 작업'
const FIRST_ELEMENTS = 8
const NOT_OURS = '파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'
const NEWER = '파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다'

async function visit(page: Page): Promise<void> {
  await page.goto('/')
  await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS)
}

async function rename(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  const field = menuOf(page).getByRole('textbox', { name: '이름' })
  await field.fill(name)
  await field.press('Enter')
  // 이름 칸의 Esc 는 칸에서 끝나므로 이름 단추로 닫는다
  await nameButtonOf(page).click()
  await expect(menuOf(page)).toHaveCount(0)
}

type SavedShape = { version: number; name: string; elements: Array<{ id: string }>; connections: Array<{ id: string; from: string; to: string }> }

function parsed(text: string): SavedShape {
  const data: SavedShape = JSON.parse(text)
  return data
}

test.describe('SPEC-004 파일로 내보내기와 불러오기', () => {
  test('AC-9 메뉴의 "파일" 묶음에 파일로 내보내기·파일 불러오기가 있다(넓은 화면·폭 390)', async ({ page }) => {
    await visit(page)
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await nameButtonOf(page).click()
      const files = menuOf(page).getByRole('group', { name: '파일' })
      await expect(files.getByRole('button')).toHaveText([/^파일로 내보내기/, '파일 불러오기'])
      await expect(files.getByRole('button', { name: '파일로 내보내기' })).toBeInViewport()
      await page.keyboard.press('Escape')
    }
  })

  test('AC-31 파일로 내보내면 〈이름〉.json 이 내려받아지고, 내용은 지금 판·이름·같은 요소다. 메뉴는 닫히고 문서는 그대로', async ({ page }) => {
    await visit(page)
    const file = await exportFile(page)

    expect(file.name).toBe(`${FIRST_NAME}.json`)
    const saved = parsed(file.text)
    expect(saved.version).toBe(10)
    expect(saved.name).toBe(FIRST_NAME)
    expect(saved.elements).toHaveLength(FIRST_ELEMENTS)
    await expect(menuOf(page)).toHaveCount(0)
    await expect(nameButtonOf(page)).toBeFocused()
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(noticeOf(page)).toHaveText('')
  })

  test('AC-32 이름의 / 같은 글자는 파일 이름에서 - 가 된다(파일 안의 이름은 그대로)', async ({ page }) => {
    await visit(page)
    await rename(page, 'API / DB: 1차?')
    const file = await exportFile(page)

    expect(file.name).toBe('API - DB- 1차-.json')
    expect(parsed(file.text).name).toBe('API / DB: 1차?')
  })

  test('AC-33 내보낸 파일을 빈 캔버스에서 불러오면 같은 아키텍처(요소·연결·설정·자리·이름)가 열린다', async ({ page }) => {
    await visit(page)
    await openFromMenu(page, 'API 서버 + DB')
    await rename(page, '우리 서비스')
    const exported = await exportFile(page)
    await openFromMenu(page, '빈 캔버스')
    await expect.poll(() => blocksOf(page).count()).toBe(0)

    await importFile(page, exported)
    await expect(nameButtonOf(page)).toHaveAccessibleName('우리 서비스')
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    // 손대지 않은 빈 캔버스에서 열어 방금 것 칸은 그대로다(알림에 뒷말이 없다)
    await expect(noticeOf(page)).toHaveText('우리 서비스 열림')
    // 다시 내보낸 값이 같다: 요소·연결·설정·자리·이름이 모두 같다(예시는 만든 순서로 필드를 써서 글자의 필드 순서만 다를 수 있다)
    const again = await exportFile(page)
    expect(again.name).toBe(exported.name)
    expect(parsed(again.text)).toEqual(parsed(exported.text))
  })

  test('AC-35 name 이 없는 판 1 파일은 파일 이름을 이름으로 연다', async ({ page }) => {
    await visit(page)
    const exported = parsed((await exportFile(page)).text)
    const withoutName = JSON.stringify({ version: 1, elements: exported.elements, connections: exported.connections })

    await importFile(page, { name: '주문 서버.json', text: withoutName })
    await expect(nameButtonOf(page)).toHaveAccessibleName('주문 서버')
    await expect(noticeOf(page)).toHaveText('주문 서버 열림')
  })

  test('SPEC-005 AC-39·SPEC-006 AC-36·SPEC-008 AC-29·SPEC-010 AC-38 v0.1.0 이 쓴 판 1 파일이 알림에 문제 없이 열리고, 다시 내보내면 판 10·일정·5분·방식의 기본값이고 EKS 넷의 노드 최대가 클러스터 하나에 더해져 있다', async ({ page }) => {
    await visit(page)
    await importFile(page, { name: 'thirty-elements.json', text: readFileSync('docs/qa/thirty-elements.json', 'utf8') })
    await expect(noticeOf(page)).toHaveText('요소 30개 열림')
    await expect.poll(() => blocksOf(page).count()).toBe(30)

    const again = JSON.parse((await exportFile(page)).text)
    expect(again).toMatchObject({ version: 10, duration: 300 })
    expect(again.elements[0].settings).toEqual({ requestsPerSecond: 2000, shape: 'flat', location: 'korea' })
    expect(again.regions[0].cluster.nodes).toEqual({
      method: 'karpenter',
      instanceType: 'm7g.large',
      min: 1,
      max: 40,
      callInterval: 1,
      startupTime: 60,
      emptyWait: 0,
    })
    expect(again.elements[2].settings.requests).toEqual({ cpu: 450, memory: 1024 }) // SPEC-012 AC-25
    expect(again.elements[2].settings.autoscale).toMatchObject({ method: 'utilization', perPod: 5, wakeInterval: 30, step: 'double', scaleDownWait: 300 })
  })

  test('SPEC-008 AC-28 방식과 새 값을 고친 파일을 열면 새로 고쳐도, 다시 내보내도 같은 값이다', async ({ page }) => {
    await visit(page)
    const file = JSON.parse((await exportFile(page)).text)
    const { settings } = file.elements.find((element: { id: string }) => element.id === 'api')
    Object.assign(settings.autoscale, { method: 'queue', min: 0, perPod: 20, wakeInterval: 45, step: 'one', scaleDownWait: 120 })
    Object.assign(file.regions[0].cluster.nodes, { method: 'clusterAutoscaler', callInterval: 12, startupTime: 150, emptyWait: 90 })
    file.name = '방식을 고친 것'

    await importFile(page, { name: 'methods.json', text: JSON.stringify(file) })
    await expect(noticeOf(page)).toHaveText('방식을 고친 것 열림')
    await expect.poll(() => page.evaluate(() => localStorage.getItem('bottleneck.current'))).toContain('clusterAutoscaler')
    await page.reload()
    await expect(nameButtonOf(page)).toHaveAccessibleName('방식을 고친 것')
    await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS)
    expect(JSON.parse((await exportFile(page)).text)).toEqual(file)
  })

  test('AC-34 JSON 이 아닌 파일·더 새 판의 파일·순환이 있는 파일은 열리지 않고 캔버스가 그대로이며, 닫기가 있는 알림에 표의 문장이 있다', async ({ page }) => {
    await visit(page)
    const exported = parsed((await exportFile(page)).text)
    const loop = { ...exported.connections[0], id: 'loop', from: 'worker', to: 'api' }
    const cases = [
      { file: { name: 'memo.json', text: '메모 아님' }, sentence: NOT_OURS },
      { file: { name: 'newer.json', text: JSON.stringify({ ...exported, version: 11 }) }, sentence: NEWER },
      {
        file: { name: 'cycle.json', text: JSON.stringify({ ...exported, connections: [...exported.connections, loop] }) },
        sentence: '파일을 열지 못했습니다 — 아키텍처에 문제가 있습니다(연결이 순환을 이룹니다)',
      },
    ]
    for (const { file, sentence } of cases) {
      await importFile(page, file)
      await expect(noticeOf(page)).toHaveText(sentence)
      await expect(page.getByRole('button', { name: '알림 닫기' })).toBeVisible()
      await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
      await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS)
    }
    // 저장된 것도 그대로다(열지 못한 파일은 저장되지 않는다)
    const stored = await page.evaluate(() => localStorage.getItem('bottleneck.current'))
    expect(stored === null || stored.includes(FIRST_NAME)).toBe(true)
    expect(await page.evaluate(() => localStorage.getItem('bottleneck.kept'))).toBeNull()
  })

  test('열지 못한 알림의 닫기를 키보드로 누르면 알림이 없어지고 포커스는 이름 단추로 간다', async ({ page }) => {
    await visit(page)
    await importFile(page, { name: 'memo.json', text: '메모 아님' })
    await expect(noticeOf(page)).toHaveText(NOT_OURS)

    await page.getByRole('button', { name: '알림 닫기' }).focus()
    await page.keyboard.press('Enter')
    await expect(noticeOf(page)).toHaveText('')
    await expect(page.getByRole('button', { name: '알림 닫기' })).toHaveCount(0)
    await expect(nameButtonOf(page)).toBeFocused()
  })

  test('같은 파일을 두 번 골라도 열린다(다른 것을 연 뒤)', async ({ page }) => {
    await visit(page)
    await rename(page, '두 번')
    const exported = await exportFile(page)
    await openFromMenu(page, 'API 서버 + DB')
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')

    await importFile(page, exported)
    await expect(nameButtonOf(page)).toHaveAccessibleName('두 번')
    await openFromMenu(page, '캐시를 둔 API')
    await expect(nameButtonOf(page)).toHaveAccessibleName('캐시를 둔 API')

    await importFile(page, exported)
    await expect(nameButtonOf(page)).toHaveAccessibleName('두 번')
    await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS)
  })

  test('파일 고르는 창에서 아무것도 고르지 않으면 아무 일도 없다', async ({ page }) => {
    await visit(page)
    await nameButtonOf(page).click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, '파일 불러오기').click()])
    await chooser.setFiles([])
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(noticeOf(page)).toHaveText('')
    await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS)
  })
})
