// Events 의 글자에 들어가는 이름 (SPEC-023 "이름"). 실제의 모양으로 지어낸 것이고, 무작위와 시각을 쓰지 않아 같은 문서면 늘 같은 이름이다
// 쿠버네티스의 말이라 화면의 언어를 타지 않는다
import type { Architecture, RegionCode } from '../sim/architecture'
import { FIRST_VERSION } from '../sim/cluster'
import { deploymentsIn } from '../sim/products'

// 쿠버네티스가 이름을 지을 때 쓰는 글자: 모음과 헷갈리는 숫자가 없다
// k8s.io/apimachinery/pkg/util/rand 의 alphanums (Kubernetes 1.38)
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789'
const SUFFIX_LENGTH = 5
const SUFFIXES = LETTERS.length ** SUFFIX_LENGTH
const SCATTER = 8_867_849 // 이어진 번호가 닮지 않은 이름이 되게 흩는다. 글자 수(27)와 서로소라 번호가 다르면 이름도 다르다

// 요소 · 큐의 이름에서: 영문자와 숫자만 소문자로, 그 밖의 것이 이어진 곳은 "-" 하나. 남는 것이 없으면 "app"
export function kubeNameOf(name: string): string {
  return name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'app'
}

// 그 리전의 Deployment(요소 id)마다의 이름. 겹치면 요소 목록에서 뒤의 것에 "-2", "-3"
export function deploymentNamesIn(architecture: Architecture, regionId: string): ReadonlyMap<string, string> {
  const names = new Map<string, string>()
  const taken = new Set<string>()
  for (const { id, name } of deploymentsIn(architecture, regionId)) {
    const base = kubeNameOf(name)
    let unique = base
    for (let next = 2; taken.has(unique); next += 1) unique = `${base}-${next}`
    taken.add(unique)
    names.set(id, unique)
  }
  return names
}

// ReplicaSet 의 이름. 버전마다 다르다(배포가 새 버전을 만든다, SPEC-024). 뒤의 글자는 pod-template-hash 와 같은 법으로 짓는다: 32비트 해시를 십진수로 적고 숫자마다 글자로 바꾼다(controller_utils.go 의 ComputeHash)
export function replicaSetNameOf(deploymentName: string, deployment: string, version: number): string {
  const template = version === FIRST_VERSION ? deployment : `${deployment}/v${version}`
  const hash = [...String(hashOf(template))].map((digit) => LETTERS[digit.charCodeAt(0) % LETTERS.length]).join('')
  return `${deploymentName}-${hash}`
}

// 파드의 이름. serial 은 계산이 준 번호(cluster.ts 의 PlacedPod.serial)
export function podNameOf(replicaSet: string, deployment: string, serial: number): string {
  return `${replicaSet}-${suffixOf(deployment, serial)}`
}

// 노드의 이름: 가용 영역마다 서브넷이 하나라 셋째 자리가 영역의 차례다(노드는 번호 차례로 영역을 돈다)
// 서브넷 하나의 주소가 다하기 전에(노드 240개마다) 다음 서브넷 셋으로 넘어가 주소가 255 를 넘지 않는다
export function kubeNodeNameOf(code: RegionCode, number: number): string {
  const index = number - 1
  const subnet = (index % ZONE_COUNT) + 1 + ZONE_COUNT * Math.floor(index / NODES_PER_TURN)
  const host = 11 + (index % NODES_PER_TURN)
  return `ip-10-0-${subnet}-${host}.${code === 'us-east-1' ? 'ec2.internal' : `${code}.compute.internal`}`
}

const ZONE_COUNT = 3
const NODES_PER_TURN = 240

// Karpenter 의 NodeClaim. 노드마다 하나다
export function nodeClaimNameOf(regionId: string, node: number): string {
  return `default-${suffixOf(`${regionId}/nodeclaim`, node)}`
}

// Cluster Autoscaler 가 늘리는 노드 그룹(Auto Scaling 그룹). 리전마다 하나다
export function nodeGroupNameOf(regionId: string): string {
  const hex = [0, 1, 2, 3].map((part) => hashOf(`${regionId}/nodegroup/${part}`).toString(16).padStart(8, '0')).join('')
  return `eks-default-${[hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')}`
}

function suffixOf(owner: string, number: number): string {
  let left = ((number % SUFFIXES) * SCATTER + hashOf(owner)) % SUFFIXES
  let suffix = ''
  for (let index = 0; index < SUFFIX_LENGTH; index += 1) {
    suffix += LETTERS[left % LETTERS.length]
    left = Math.floor(left / LETTERS.length)
  }
  return suffix
}

// FNV-1a 32비트
function hashOf(text: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  return hash >>> 0
}
