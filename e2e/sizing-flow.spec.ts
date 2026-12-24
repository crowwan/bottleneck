import { expect, test } from '@playwright/test'
import { clusterOf, nodeBoxesOf, pickApi } from './clusterPage'
import { blockNamed, blocksOf, clusterHeadOf, nameButtonOf, opened, openFromMenu, openGroup } from './docPage'

// 노드의 크기를 한 번에 지나가는 흐름(SPEC-012 #273): 요청량을 키운다 → 패널의 한 줄이 바뀐다 → 돌리면 노드가 늘어난다 → 인스턴스 종류를 바꿔 다시 돌린다 → 막대와 노드 수가 바뀐다 → 새로 고쳐도 남는다.
// 조각은 cluster-panel(패널)·cluster-size(칸의 자리)·example-places(새 예시).
// "자동 확장하는 API"의 파드·노드·막대는 1:15 까지 처음 그대로이고(1배로 늦추고 본다), 3:00 에 다 늘어난 뒤로는 시험이 끝나 멈추는 5:00 까지 그대로다:
// 4:00 에 트래픽이 내려도 줄이기 전 기다림이 300초라 시험 안에서는 줄지 않는다(SPEC-008). 그래서 다 늘어난 이름을 본 뒤에 막대를 따로 읽어도 그 사이에 바뀌지 않는다

const EXAMPLE = '자동 확장하는 API'
const GROWN = { timeout: 90_000 } // 16배로 3:00 까지 12초 남짓

test.describe('SPEC-012 노드의 크기 — 전체 흐름', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('메모리 요청을 키우면 패널의 한 줄이 "2개 — 메모리가 먼저 찬다"가 되고 돌리면 노드가 둘에서 다섯으로 는다. r7g.large 로 바꿔 다시 돌리면 막대가 바뀌고 노드가 셋까지만 늘며, 새로 고쳐도 요청량과 인스턴스 종류가 남는다', async ({ page }) => {
    test.setTimeout(240_000)
    const panel = page.getByRole('region', { name: '고른 것' })
    const memory = panel.getByRole('textbox', { name: 'requests.memory' })
    const instance = panel.getByRole('combobox', { name: '인스턴스 종류' })
    const speed = (name: string) => page.getByRole('radio', { name, exact: true })
    // 노드마다 CPU·메모리 막대의 백분율, 노드 번호 차례로(상자는 가용 영역의 묶음 차례로 놓인다). 그림 안이라 data 속성으로 찾는다("요소 찾기"의 예외)
    const bars = () =>
      nodeBoxesOf(page).evaluateAll((boxes) =>
        boxes
          .map((box) => ({ node: Number(box.getAttribute('data-node')), used: [...box.querySelectorAll('[data-resource]')].map((bar) => bar.textContent) }))
          .sort((a, b) => a.node - b.node)
          .map(({ used }) => used),
      )

    await page.goto('/')
    await opened(page)
    await openFromMenu(page, EXAMPLE)
    await expect(nameButtonOf(page)).toHaveAccessibleName(EXAMPLE)
    await expect(blocksOf(page)).toHaveCount(4)
    await pickApi(page)
    await openGroup(page, '요청량')
    await expect(panel.getByText('m7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 1. CPU 70%, 메모리 41%. API 서버 파드 Running 3')

    await memory.fill('3072')
    await memory.press('Enter')
    await expect(panel.getByText('m7g.large 하나에 2개 — 메모리가 먼저 찬다')).toBeVisible()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 2. CPU 35%, 메모리 61%. API 서버 파드 Running 3')

    // CPU 는 반도 안 찼는데 메모리에 자리가 없어 노드가 다섯까지 는다
    await speed('16배').check()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 5. CPU 42%, 메모리 74%. API 서버 파드 Running 9', GROWN)
    expect(await bars()).toEqual([['47%', '82%'], ['47%', '82%'], ['47%', '82%'], ['47%', '82%'], ['23%', '41%']])

    // 메모리가 두 배인 인스턴스에는 넷이 들고, 이번에는 CPU 가 먼저 찬다
    await speed('1배').check()
    await panel.getByRole('button', { name: '클러스터 설정' }).click()
    await instance.selectOption('r7g.large')
    await page.getByRole('button', { name: '처음부터' }).click()
    await blockNamed(page, 'API 서버').click()
    await expect(panel.getByText('r7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 1. CPU 70%, 메모리 59%. API 서버 파드 Running 3')
    await speed('16배').check()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 3. CPU 70%, 메모리 59%. API 서버 파드 Running 9', GROWN)
    expect(await bars()).toEqual([['93%', '78%'], ['93%', '78%'], ['23%', '20%']])

    await page.reload()
    await expect(nameButtonOf(page)).toHaveAccessibleName(EXAMPLE)
    await expect(blocksOf(page)).toHaveCount(4)
    await pickApi(page)
    await openGroup(page, '요청량')
    await expect(memory).toHaveValue('3072')
    await expect(panel.getByText('r7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()
    await expect(clusterOf(page)).toHaveAccessibleName('EKS 클러스터. 노드 1. CPU 70%, 메모리 59%. API 서버 파드 Running 3')
    await clusterHeadOf(page).click()
    await expect(instance).toHaveValue('r7g.large')
  })
})
