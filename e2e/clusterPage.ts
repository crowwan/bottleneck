import { expect, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, exportFile, importFile, nameButtonOf, openFromMenu, openGroup } from './docPage'

// 클러스터 칸의 배치를 재는 E2E(cluster·cluster-size)가 같이 쓰는 도우미. 칸은 넓은 화면에서 카드의 묶음 안, 좁은 화면에서 그래프 띠 안에 있다(SPEC-014).
// 칸은 그림 하나라 안의 상자·칸에는 역할이 없다. data 속성과 클래스로 찾는다("요소 찾기"의 예외)

type Requests = { cpu: number; memory: number }
type ComputeChange = { count?: number; requests?: Requests; nodeMax?: number }
type SavedFile = { name: string; regions: Array<{ cluster: { nodes: { max: number } } }>; elements: Array<{ id: string; settings: { count: number; requests: Requests } }> }

export function stripOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

export function clusterOf(page: Page): Locator {
  return page.getByRole('img', { name: /^EKS 클러스터\. / })
}

// 가운데(영역 묶음). 여기만 스크롤한다
export function middleOf(page: Page): Locator {
  return clusterOf(page).locator('.cluster-nodes')
}

export function nodeBoxesOf(page: Page): Locator {
  return middleOf(page).locator('[data-node]')
}

// 범례의 견본은 상자 밖이라 들지 않는다
export function podsOf(page: Page, state: string): Locator {
  return clusterOf(page).locator(`[data-box] [data-pod="${state}"]`)
}

export function hiddenHeight(page: Page): Promise<number> {
  return middleOf(page).evaluate((middle) => middle.scrollHeight - middle.clientHeight)
}

export function pageWidth(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth)
}

// 자동 확장을 끈 예시 "API 서버 + DB"의 API 서버와 클러스터를 바꾼 파일로 연다. 처음 상태가 곧 그 모습이고 도는 동안 그대로다
export async function openCluster(page: Page, { count, requests, nodeMax }: ComputeChange): Promise<void> {
  await openFromMenu(page, 'API 서버 + DB')
  await expect.poll(() => blocksOf(page).count()).toBe(4)
  const file = await exportFile(page)
  const saved: SavedFile = JSON.parse(file.text)
  const api = saved.elements.find(({ id }) => id === 'api')
  if (api === undefined) throw new Error('API 서버가 없다')
  api.settings.count = count ?? api.settings.count
  api.settings.requests = requests ?? api.settings.requests
  const { nodes } = saved.regions[0].cluster
  nodes.max = nodeMax ?? nodes.max
  // 요소의 수가 앞 문서와 같아, 이름이 바뀐 것으로 열렸는지 안다
  saved.name = '클러스터 시험'
  await importFile(page, { name: 'cluster.json', text: JSON.stringify(saved) })
  await expect(nameButtonOf(page)).toContainText(saved.name)
  await expect.poll(() => blocksOf(page).count()).toBe(4)
}

// 고르고 카드의 묶음 "클러스터"를 펼쳐 칸을 보이는 곳으로 민다
export async function pickApi(page: Page, name = 'API 서버'): Promise<void> {
  await blockNamed(page, name).click()
  await openGroup(page, '클러스터')
  await clusterOf(page).scrollIntoViewIfNeeded()
}

// 노드 상자·막대·파드 칸이 모두 스크롤하지 않고 보이는 자리 안에 있고, Pending 줄과 범례까지 칸 밖으로 나간 것이 없는가. 나간 것의 수
export function outsideOf(page: Page): Promise<number> {
  return clusterOf(page).evaluate((cluster) => {
    const outside = (areaOf: Element, selector: string) => {
      const area = areaOf.getBoundingClientRect()
      return [...areaOf.querySelectorAll(selector)].filter((part) => {
        if (part.getClientRects().length === 0) return false // 자리가 없는 틀(display: contents)
        const box = part.getBoundingClientRect()
        return box.left < area.left - 0.5 || box.right > area.right + 0.5 || box.top < area.top - 0.5 || box.bottom > area.bottom + 0.5
      }).length
    }
    const middle = cluster.querySelector('.cluster-nodes')
    if (middle === null) throw new Error('노드 상자들의 자리가 없다')
    return outside(middle, '[data-box], [data-box] *') + outside(cluster, '.cluster-stuck, .cluster-stuck *, .cluster-legend, .cluster-legend *')
  })
}
