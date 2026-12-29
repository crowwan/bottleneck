import { expect, test, type Locator, type Page } from '@playwright/test'
import { clusterHeadOf, enterButtonOf, nameButtonOf, opened, openGroup, versionButtonOf } from './docPage'
import { ringArea } from './focusRing'

// SPEC-003 AC-31: 놓기 줄·캔버스·설정 패널을 키보드만으로 쓸 수 있는지, 칸·단추마다 이름이 있고 포커스가 보이는지.
// - 한 번에 지나가는 흐름: 놓기(Enter) → 고르기(Enter) → 옮기기(화살표) → ＋ 로 잇기 → 설정 바꾸기 → 지우기 → 되돌리기
// - 탭 순서: 놓기 줄 → 캔버스(블록, 고른 블록의 ＋) → 설정 패널 → 조작 줄
// - 보이는 포커스: 포커스를 받은 것 둘레를 찍어 포커스 링 색(--color-ring)이 칠해졌는지 본다(링을 손잡이·스위치 길에 그리는 것도 있어서
//   CSS 값이 아니라 그림으로 본다)
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 다시 해 보는 toBeFocused·expect.poll 류만 쓴다

const ELEMENT_COUNT = 8
const BLOCK_W = 116 // --block-w
const MAX_TABS = 80

type Box = { x: number; y: number; width: number; height: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function paletteOf(page: Page): Locator {
  return page.getByRole('group', { name: '요소 놓기' })
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function plusOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: '이어 놓기' })
}

function pickerOf(page: Page): Locator {
  return page.getByRole('group', { name: '이어 놓을 종류' })
}

function focused(page: Page): Locator {
  return page.locator(':focus')
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(blockNamed(page, '사용자'))).width / BLOCK_W
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 글꼴이 실리고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(canvasOf(page).getByRole('group')).toHaveCount(ELEMENT_COUNT)
  await opened(page)
  let previous = await boxOf(blockNamed(page, 'DB'))
  await expect(async () => {
    const now = await boxOf(blockNamed(page, 'DB'))
    const same = now.x === previous.x && now.y === previous.y && now.width === previous.width
    previous = now
    expect(same).toBe(true)
  }).toPass()
}

// target 에 포커스가 갈 때까지 Tab 을 누른다(키보드로 닿는지). 누른 수를 돌려준다
async function tabTo(page: Page, target: Locator): Promise<number> {
  for (let count = 1; count <= MAX_TABS; count += 1) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((element) => element === document.activeElement)) return count
  }
  throw new Error(`Tab ${MAX_TABS} 번 안에 닿지 않았다`)
}

// Shift+Tab 으로 되돌아가 target 에 포커스를 준다
async function shiftTabTo(page: Page, target: Locator): Promise<void> {
  for (let count = 0; count < MAX_TABS && !(await target.evaluate((element) => element === document.activeElement)); count += 1) {
    await page.keyboard.press('Shift+Tab')
  }
  await expect(target).toBeFocused()
}

// 지금 포커스를 받은 것: 이름(레이블)이 있고, 둘레(링이 그려지는 바깥 8px 까지)에 포커스 링이 보인다
async function expectVisibleFocus(page: Page): Promise<string> {
  const target = focused(page)
  await expect(target).toHaveAccessibleName(/\S/)
  const box = await boxOf(target)
  const png = await page.screenshot({ clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } })
  const name = (await target.getAttribute('aria-label')) ?? (await target.innerText())
  expect((await ringArea(page, png.toString('base64'))).pixels, `${name} 둘레에 포커스 링이 보인다`).toBeGreaterThan(20)
  return name
}

// from 에서 시작해 Tab 으로 area 안을 지나가며 포커스를 받은 것마다 이름과 링을 본다. area 를 벗어나면 멈춘다
async function walkWithTab(page: Page, area: Locator): Promise<number> {
  let visited = 0
  while (await area.evaluate((element) => element.contains(document.activeElement))) {
    await expectVisibleFocus(page)
    visited += 1
    if (visited > MAX_TABS) throw new Error('탭이 끝나지 않는다')
    await page.keyboard.press('Tab')
  }
  return visited
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await settled(page)
})

test.describe('SPEC-003 놓고 잇기 — 키보드', () => {
  test('AC-31 키보드만으로 놓기(Enter) → 고르기 → 옮기기(화살표) → ＋ 로 잇기 → 설정 바꾸기 → 지우기 → 되돌리기를 한 번에 지나간다', async ({
    page,
  }) => {
    // 탭 순서의 처음은 위 줄의 버전 단추(SPEC-007 #166)와 이름 단추(SPEC-004 #89), 비용 단추(SPEC-013 #278), 그다음이 놓기 줄이다
    await page.keyboard.press('Tab')
    await expect(versionButtonOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(nameButtonOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('banner').getByRole('button', { name: /^비용 시간당 / })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(paletteOf(page).getByRole('button', { name: '발생원' })).toBeFocused()

    // 놓기: 컴퓨트에서 Enter → 보이는 곳의 가운데에 EKS 가 생기고 고른 상태. Esc 로 풀어 둔다
    await tabTo(page, paletteOf(page).getByRole('button', { name: '컴퓨트' }))
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    await page.keyboard.press('Escape')
    await expect(blockNamed(page, 'EKS')).not.toHaveAccessibleName(/, 고름$/)

    // 고르기: 놓기 줄 다음은 캔버스의 블록들. EKS 에서 Enter
    await tabTo(page, blockNamed(page, 'EKS'))
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)

    // 옮기기: 오른쪽 화살표 한 번에 20px
    const zoom = await zoomOf(page)
    const before = await boxOf(blockNamed(page, 'EKS'))
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await boxOf(blockNamed(page, 'EKS'))).x).toBeCloseTo(before.x + 20 * zoom, 0)

    // ＋ 로 잇기: 고른 블록 다음이 ＋. 판의 종류를 화살표로 옮겨 DB 에서 Enter → 이어 놓인 새 블록에 포커스
    await page.keyboard.press('Tab')
    await expect(plusOf(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(pickerOf(page).getByRole('button', { name: '로드 밸런서' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await expect(pickerOf(page).getByRole('button', { name: 'DB' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, 'RDS 작게')).toBeFocused()
    await expect(blockNamed(page, 'RDS 작게')).toHaveAccessibleName(/, 고름$/)
    await expect(connectionNamed(page, '호출: EKS에서 RDS 작게까지')).toHaveCount(1)

    // 설정 바꾸기: 캔버스 다음이 설정 패널. 동시 처리 수에 16 을 치고 Enter
    // 동시 처리 수는 접힌 묶음 "처리"에 있다(SPEC-014)
    await tabTo(page, panelOf(page).getByRole('button', { name: '처리' }))
    await page.keyboard.press('Enter')
    const concurrency = panelOf(page).getByRole('textbox', { name: '동시 처리 수' })
    await tabTo(page, concurrency)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('16')
    await page.keyboard.press('Enter')
    await expect(concurrency).toHaveValue('16')

    // 지우기: 카드의 머리에 있는 "지우기"로 돌아가 Enter → 요소와 연결이 지워지고 포커스는 캔버스로
    await shiftTabTo(page, panelOf(page).getByRole('button', { name: '지우기' }))
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(0)
    await expect(connectionNamed(page, '호출: EKS에서 RDS 작게까지')).toHaveCount(0)
    await expect(canvasOf(page)).toBeFocused()

    // 되돌리기: ⌘Z 로 지우기를, 놓기 줄의 "되돌리기" 단추(Shift+Tab 으로 돌아가 Enter)로 설정 바꾸기를 되돌린다
    await page.keyboard.press('ControlOrMeta+z')
    await expect(blockNamed(page, 'RDS 작게')).toHaveCount(1)
    await expect(connectionNamed(page, '호출: EKS에서 RDS 작게까지')).toHaveCount(1)
    const undo = page.getByRole('button', { name: '되돌리기' })
    await shiftTabTo(page, undo)
    await page.keyboard.press('Enter')
    await tabTo(page, blockNamed(page, 'RDS 작게'))
    await page.keyboard.press('Enter')
    await expect(panelOf(page).getByRole('textbox', { name: '동시 처리 수' })).toHaveValue('8')
  })

  test('AC-31 놓기 줄의 종류 여덟 개와 되돌리기·다시 하기·알아보기·언어·단축키에 이름이 있고, 탭으로 가면 포커스 링이 보인다', async ({ page }) => {
    // 되돌리기·다시 하기를 둘 다 켜 둔다(꺼진 단추는 탭 순서에 없다): 두 번 놓고 한 번 되돌린다
    await paletteOf(page).getByRole('button', { name: '캐시' }).click()
    await paletteOf(page).getByRole('button', { name: 'DB' }).click()
    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect(page.getByRole('button', { name: '다시 하기' })).toBeEnabled()
    // 포인터를 치우고, 키보드를 한 번 쓴 뒤 놓기 줄의 처음에 포커스를 둔다(키보드로 옮긴 포커스라야 링이 보인다)
    await page.mouse.move(0, 0)
    await page.keyboard.press('Escape')
    await paletteOf(page).getByRole('button', { name: '발생원' }).focus()
    const names: string[] = []
    for (let count = 0; count < 13; count += 1) {
      names.push(await expectVisibleFocus(page))
      await page.keyboard.press('Tab')
    }

    expect(names.slice(8)).toEqual(['되돌리기', '다시 하기', '알아보기', 'Switch to English', '단축키'])
    // 놓기 줄 다음은 구성도 틀의 이름표 여섯(SPEC-016. 리전의 것 뒤에는 복제 단추, SPEC-018), 클러스터 틀의 머리(SPEC-010)와 들어가기 단추(SPEC-017), 영역 띠, 그다음이 캔버스의 첫 블록
    for (const name of ['리전 ap-northeast-2', '서울 리전 복제', 'VPC', '가용 영역 2a · 2b · 2c', '퍼블릭 서브넷', '프라이빗 서브넷', '데이터 서브넷']) {
      await expect(canvasOf(page).getByRole('button', { name, exact: true })).toBeFocused()
      expect(await expectVisibleFocus(page)).toBe(name)
      await page.keyboard.press('Tab')
    }
    await expect(page.getByRole('button', { name: /^EKS 클러스터/ })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(enterButtonOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(canvasOf(page).getByRole('button', { name: /^가용 영역마다의 노드/ })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(blockNamed(page, '사용자')).toBeFocused()
  })

  test('AC-31 요소 패널(자동 확장을 켠 컴퓨트)의 모든 칸·단추에 이름이 있고, 탭으로 가면 포커스 링이 보인다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    for (const title of ['클러스터', '처리', '요청량', '파드 확장', '파드의 한살이', '배포']) await openGroup(page, title)
    await panelOf(page).getByText('자동 확장').click()
    await expect(panelOf(page).getByRole('textbox', { name: 'minReplicas' })).toBeVisible()

    await tabTo(page, panelOf(page).getByRole('textbox', { name: '이름' }))
    const visited = await walkWithTab(page, panelOf(page))

    // 이름·Deployment(설명)·지우기·카드의 몸(스크롤)·클러스터(머리·안으로 들어가기)·제품·replicas(칸·슬라이더),
    // 처리(머리·하나당 동시 처리 수·자기 일 시간)·요청량(머리·requests.cpu·requests.memory),
    // 파드 확장(머리·자동 확장·HPA 알아보기·방식·minReplicas·maxReplicas·기준 사용률·확인 주기·한 번에 늘리기·줄이기 전 기다림),
    // 파드의 한살이(머리·파드의 한살이 알아보기·파드가 뜨는 시간·준비 확인 알아보기·준비까지·끝나는 시간),
    // 배포(머리·롤링 배포 알아보기·배포·maxSurge·maxUnavailable·지금 배포, SPEC-024 가 더한 여섯),
    // 클러스터 설정, Events(접힌 묶음의 머리·Events 알아보기, SPEC-023 #411 · #412 가 더한 둘), 알아보기
    expect(visited).toBe(41)
  })

  test('SPEC-010 AC-35 키보드로 "클러스터 설정"을 누르면 클러스터의 패널 제목이 포커스를 받고, 이어지는 칸마다 이름이 있고 포커스 링이 보인다', async ({ page }) => {
    await tabTo(page, blockNamed(page, 'API 서버'))
    await page.keyboard.press('Enter')
    await tabTo(page, panelOf(page).getByRole('button', { name: '클러스터 설정' }))
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')

    await expect(clusterHeadOf(page)).toHaveAccessibleName(/, 고름$/)
    await expect(panelOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeFocused()
    await page.keyboard.press('Tab') // 카드의 몸(스크롤)
    await page.keyboard.press('Tab')
    await expect(panelOf(page).getByRole('button', { name: '클러스터', exact: true })).toBeFocused()
    // 클러스터(머리·안으로 들어가기)·인스턴스 종류·노드 확장·Events(머리·Events 알아보기, SPEC-023 #411 · #412)·알아보기(접힌 묶음의 머리와 늘 보이는 칸)
    expect(await walkWithTab(page, panelOf(page))).toBe(7)
  })

  test('SPEC-010 AC-42 키보드만으로 틀의 머리에 가서 클러스터를 고르고 노드 설정을 바꾸면, 틀의 노드 수가 따라 바뀐다. "클러스터 설정" 단추로 가도 같다', async ({ page }) => {
    const minimum = panelOf(page).getByRole('textbox', { name: '노드 최소' })
    const changeMinimum = async (value: string) => {
      await tabTo(page, minimum)
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.type(value)
      await page.keyboard.press('Enter')
      await expect(minimum).toHaveValue(value)
      // 모자란 노드가 뜨기 시작한다(뜨는 데 60초). 느린 기기라 벌써 떴어도 받는다
      await expect(clusterHeadOf(page)).toHaveAccessibleName(new RegExp(`^EKS 클러스터, (노드 4, 뜨는 중 ${Number(value) - 4}|노드 ${value}), 고름$`))
    }

    // 기준 예시: 파드 16개가 노드 넷에 있다
    await tabTo(page, clusterHeadOf(page))
    await expectVisibleFocus(page)
    await expect(clusterHeadOf(page)).toHaveAccessibleName('EKS 클러스터, 노드 4')
    await page.keyboard.press('Enter')
    await expect(clusterHeadOf(page)).toHaveAccessibleName(/, 고름$/)
    await tabTo(page, panelOf(page).getByRole('button', { name: '노드 확장' }))
    await page.keyboard.press('Enter')
    await changeMinimum('6')

    // Deployment 를 골라 그 패널의 단추로 간다
    await tabTo(page, blockNamed(page, 'API 서버'))
    await page.keyboard.press('Enter')
    await tabTo(page, panelOf(page).getByRole('button', { name: '클러스터 설정' }))
    await page.keyboard.press('Enter')
    await expect(panelOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeFocused()
    await page.keyboard.press('Tab') // 카드의 몸(스크롤)
    await page.keyboard.press('Tab')
    await expect(panelOf(page).getByRole('button', { name: '클러스터', exact: true })).toBeFocused()
    // 펼쳐 둔 묶음은 다른 것을 골랐다 와도 펼쳐져 있다
    await changeMinimum('7')
  })

  test('SPEC-006 AC-34 키보드만으로 노드 설정을 바꿀 수 있고(받지 않는 값은 알림 뒤 고쳐 넣기) 칸마다 포커스 링이 보인다', async ({ page }) => {
    await tabTo(page, clusterHeadOf(page))
    await page.keyboard.press('Enter')
    const nodes = panelOf(page).getByRole('group', { name: '노드 확장' })
    const typeOver = async (text: string) => {
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.type(text)
      await page.keyboard.press('Enter')
    }

    await tabTo(page, nodes.getByRole('button', { name: '노드 확장' }))
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await tabTo(page, nodes.getByRole('textbox', { name: '노드 최소' }))
    for (const [name, value] of [
      ['노드 최소', '2'],
      ['노드 최대', '20'],
      ['부르기까지', '5'],
      ['노드가 뜨는 시간', '20'],
      ['빈 노드를 지우기까지', '30'],
    ]) {
      const field = nodes.getByRole('textbox', { name })
      await expect(field).toBeFocused()
      await expectVisibleFocus(page)
      if (name === '노드 최소') {
        await typeOver('11')
        await expect(field).toHaveAccessibleDescription('노드 최소는 노드 최대보다 클 수 없습니다')
        await expect(field).toBeFocused()
      }
      await typeOver(value)
      await expect(field).toHaveValue(value)
      await expect(field).not.toHaveAttribute('aria-invalid')
      await page.keyboard.press('Tab')
    }
    // 묶음 다음은 접힌 "Events"와 그 머리의 알아보기 단추(SPEC-023), "알아보기"(SPEC-011)이고 그것이 패널의 끝이다(클러스터에는 지우기가 없다)
    await expect(panelOf(page).getByRole('button', { name: 'Events', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(panelOf(page).getByRole('button', { name: 'Events 알아보기', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(panelOf(page).getByRole('button', { name: '알아보기', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(panelOf(page).locator(':focus')).toHaveCount(0)

    // ⌘Z 한 번에 줄 하나씩 돌아온다
    await page.keyboard.press('ControlOrMeta+z')
    await expect(nodes.getByRole('textbox', { name: '빈 노드를 지우기까지' })).toHaveValue('0')
    await expect(nodes.getByRole('textbox', { name: '노드가 뜨는 시간' })).toHaveValue('20')
  })

  test('SPEC-008 AC-34 키보드만으로 확장 묶음을 접었다 펼쳐 방식을 바꾸고 값을 고친 뒤 접으면, 접힌 요약이 바꾼 방식과 값이다', async ({ page }) => {
    await tabTo(page, clusterHeadOf(page))
    await page.keyboard.press('Enter')
    const nodes = panelOf(page).getByRole('group', { name: '노드 확장' })
    const head = nodes.getByRole('button', { name: '노드 확장' })
    const method = nodes.getByRole('combobox', { name: '방식' })
    const startup = nodes.getByRole('textbox', { name: '노드가 뜨는 시간' })

    // 접힌 채 시작한다(SPEC-014). 펼쳤다 접고 다시 펼치기
    await tabTo(page, head)
    await expect(head).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(head).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Enter')
    await expect(head).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(head).toHaveAttribute('aria-expanded', 'true')

    // 방식 바꾸기: 레이블 옆의 단추(SPEC-011) 다음이 고르는 칸. 첫 글자를 친다(화살표는 운영체제마다 목록을 펼치기도 한다)
    await page.keyboard.press('Tab')
    await expect(nodes.getByRole('button', { name: 'Karpenter 알아보기' })).toBeFocused()
    await expectVisibleFocus(page)
    await page.keyboard.press('Tab')
    await expect(method).toBeFocused()
    await expectVisibleFocus(page)
    await page.keyboard.press('c')
    await expect(method).toHaveValue('clusterAutoscaler')
    await expect(method).toBeFocused()
    await expect(startup).toHaveValue('180')

    // 값 고치기
    await tabTo(page, startup)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('120')
    await page.keyboard.press('Enter')
    await expect(startup).toHaveValue('120')

    // 접기: 머리로 돌아가 Enter
    await shiftTabTo(page, head)
    await page.keyboard.press('Enter')
    await expect(head).toHaveAttribute('aria-expanded', 'false')
    await expect(head).toBeFocused()
    await expect(method).toHaveCount(0)
    await expect(nodes.getByText('Cluster Autoscaler · 뜨는 데 120초')).toBeVisible()
  })

  test('AC-31 연결 패널(호출)의 모든 칸·단추에 이름이 있고, 탭으로 가면 포커스 링이 보인다', async ({ page }) => {
    await connectionNamed(page, '호출: API 서버에서 캐시까지').click()
    await openGroup(page, '호출')

    await tabTo(page, panelOf(page).getByRole('textbox').first())
    const visited = await walkWithTab(page, panelOf(page))

    // 비율(칸·슬라이더)·호출(머리·타임아웃·재시도)·알아보기. "지우기"는 칸들 앞의 머리에 있다
    expect(visited).toBe(6)
  })

  test('AC-31 고른 블록과 ＋, ＋ 의 종류 판 단추에 탭으로 가면 포커스 링이 보인다', async ({ page }) => {
    // 포인터를 쓰지 않는다(포인터가 블록 위에 남으면 올리면 뜨는 정보가 ＋ 를 덮는다)
    await tabTo(page, blockNamed(page, 'API 서버'))
    await page.keyboard.press('Enter')
    await expect(plusOf(page)).toBeVisible()
    await expectVisibleFocus(page)

    await page.keyboard.press('Tab')
    await expect(plusOf(page)).toBeFocused()
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(pickerOf(page).getByRole('button', { name: '로드 밸런서' })).toBeFocused()
    await expectVisibleFocus(page)
  })
})

test.describe('SPEC-011 알아보기 — 키보드', () => {
  test('AC-25 키보드만으로 I 로 열어 목록에서 항목을 바꾸고, 이어진 항목을 따라가고, 닫으면 포커스가 연 곳에 있다', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: '알아보기' })
    const list = dialog.getByRole('navigation', { name: '항목' })
    const text = dialog.getByRole('group', { name: '내용' })
    const title = text.getByRole('heading', { level: 3 })
    await tabTo(page, blockNamed(page, 'DB'))
    await page.keyboard.press('i')
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeFocused()

    for (const [name, key] of [['Deployment', 'Enter'], ['HPA', 'Space']] as const) {
      const item = list.getByRole('button', { name, exact: true })
      await tabTo(page, item)
      await page.keyboard.press(key)
      await expect(title).toHaveText(name)
      await expect(item).toBeFocused()
      await expectVisibleFocus(page)
    }

    await tabTo(page, text.getByRole('button', { name: 'Deployment', exact: true }))
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(title).toHaveText('Deployment')
    await expect(title).toBeFocused()
    await expectVisibleFocus(page)

    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(blockNamed(page, 'DB')).toBeFocused()

    await page.keyboard.press('i')
    await expect(title).toHaveText('Deployment')
    await page.keyboard.press('i')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(blockNamed(page, 'DB')).toBeFocused()
  })
})
