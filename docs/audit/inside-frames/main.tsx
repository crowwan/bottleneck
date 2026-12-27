// 안쪽 그림(SPEC-017)만 띄우는 화면. measure.mjs 가 주소의 ?scene= 으로 장면을 고른다. 앱의 빌드에는 들어가지 않는다
import { createRoot } from 'react-dom/client'
import '../../../src/styles/tokens.css'
import '../../../src/base.css'
import type { ClusterNode } from '../../../src/cluster/clusterData'
import { LARGE_SAMPLE } from '../../../src/dev/insideSamples'
import { InsideCluster } from '../../../src/inside/InsideCluster'
import type { InsideData } from '../../../src/inside/insideView'

const AFTER = LARGE_SAMPLE.data // 노드 30 · 파드 300
const starting = (node: ClusterNode): ClusterNode => ({ ...node, ready: false, pods: [] })
const beforeWith = (kept: number): InsideData => ({ ...AFTER, cluster: { ...AFTER.cluster, nodes: AFTER.cluster.nodes.map((node, index) => (index < kept ? node : starting(node))) } })

const SETTLE_EVERY = 500 // 전환(200ms)이 끝나고 쉬는 틈까지
const filled = (data: InsideData, now: number): InsideData => ({ ...data, utilizations: new Map([...data.utilizations.keys()].map((id, index) => [id, 0.6 + 0.4 * Math.sin(now / 400 + index)])) })
const settling = (before: InsideData) => (now: number) => (Math.floor(now / SETTLE_EVERY) % 2 === 0 ? before : AFTER)
const [FEW, ALL] = [beforeWith(22), beforeWith(0)]

const SCENES: Record<string, (now: number) => InsideData> = {
  still: () => AFTER,
  fill: (now) => filled(AFTER, now),
  settleFew: settling(FEW), // 노드 여덟이 뜨고 파드 여든이 내려앉는다
  settleAll: settling(ALL), // 노드 서른이 뜨고 파드 삼백이 내려앉는다
  both: (now) => filled(settling(FEW)(now), now),
}

const scene = SCENES[new URLSearchParams(location.search).get('scene') ?? 'still']
const container = document.getElementById('root')
if (container === null) throw new Error('#root 가 없다')
const root = createRoot(container)
function draw(now: number): void {
  root.render(<InsideCluster data={scene(now)} />)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
