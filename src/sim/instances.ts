// 인스턴스 표 (SPEC-012 "인스턴스 종류"): 노드 한 대의 크기와 파드에 줄 수 있는 양
// 값마다 출처와 확인한 날짜를 적는다. 줄 수 있는 양과 파드 수 상한은 출처의 식으로 계산한 값이다(조사 docs/ideas/node-sizing.md, 식을 다시 푸는 것은 instances.test.ts)
// - 파드 수 상한 = 네트워크 인터페이스 수 × (인터페이스당 IPv4 수 − 1) + 2
// - 줄 수 있는 CPU = vCPU − 떼어 두는 양(첫 코어 6%, 둘째 1%, 다음 둘 0.5%씩, 그 뒤 0.25%씩)
// - 줄 수 있는 메모리 = 메모리 − (255Mi + 11Mi × 파드 수 상한) − eviction 기준 100Mi. 커널의 몫을 빼지 않아 실제보다 조금 크다
// 시스템 파드(DaemonSet)의 몫은 빼지 않는다
// 요금(SPEC-013 "요금 표")은 서울 리전 온디맨드, 리눅스, 달러다
import type { InstanceType, PodRequests } from './architecture'
import { PRICES_CHECKED_ON } from './prices'

// 출처와 확인한 날짜
export type CheckedSource = { readonly url: `https://${string}`; readonly checkedOn: string }

type InstanceValues = {
  readonly vcpu: number
  readonly memory: number // GiB
  readonly allocatable: PodRequests // 줄 수 있는 양. 단위는 요청량과 같다(m · Mi)
  readonly maxPods: number // 파드 수 상한
  readonly hourlyPrice: number // 한 대의 시간당 값(달러)
}

export type Instance = InstanceValues & {
  readonly sources: { readonly [Key in keyof InstanceValues]: readonly CheckedSource[] }
}

const CHECKED_ON = '2026-12-23'
const GENERAL: CheckedSource = { url: 'https://docs.aws.amazon.com/ec2/latest/instancetypes/gp.html', checkedOn: CHECKED_ON }
const COMPUTE_OPTIMIZED: CheckedSource = { url: 'https://docs.aws.amazon.com/ec2/latest/instancetypes/co.html', checkedOn: CHECKED_ON }
const MEMORY_OPTIMIZED: CheckedSource = { url: 'https://docs.aws.amazon.com/ec2/latest/instancetypes/mo.html', checkedOn: CHECKED_ON }
const RESERVED: CheckedSource = { url: 'https://github.com/awslabs/amazon-eks-ami/blob/main/nodeadm/internal/kubelet/config.go', checkedOn: CHECKED_ON }
const MAX_PODS: CheckedSource = { url: 'https://docs.aws.amazon.com/eks/latest/userguide/choosing-instance-type.html', checkedOn: CHECKED_ON }
// 요금 페이지와, 그 페이지가 값을 읽어 오는 파일
const PRICE: readonly CheckedSource[] = [
  { url: 'https://aws.amazon.com/ec2/pricing/on-demand/', checkedOn: PRICES_CHECKED_ON },
  {
    url: 'https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/ec2/USD/current/ec2-ondemand-without-sec-sel/Asia%20Pacific%20(Seoul)/Linux/index.json',
    checkedOn: PRICES_CHECKED_ON,
  },
]

// 크기와 인터페이스 수는 EC2 의 제품군 문서에 있다
function sourcesOf(family: CheckedSource): Instance['sources'] {
  return { vcpu: [family], memory: [family], allocatable: [family, RESERVED], maxPods: [family, MAX_PODS], hourlyPrice: PRICE }
}

export const INSTANCES: Readonly<Record<InstanceType, Instance>> = {
  't4g.medium': { vcpu: 2, memory: 4, allocatable: { cpu: 1930, memory: 3554 }, maxPods: 17, hourlyPrice: 0.0416, sources: sourcesOf(GENERAL) },
  'c7g.large': { vcpu: 2, memory: 4, allocatable: { cpu: 1930, memory: 3422 }, maxPods: 29, hourlyPrice: 0.0816, sources: sourcesOf(COMPUTE_OPTIMIZED) },
  'm7g.large': { vcpu: 2, memory: 8, allocatable: { cpu: 1930, memory: 7518 }, maxPods: 29, hourlyPrice: 0.1003, sources: sourcesOf(GENERAL) },
  'r7g.large': { vcpu: 2, memory: 16, allocatable: { cpu: 1930, memory: 15_710 }, maxPods: 29, hourlyPrice: 0.1292, sources: sourcesOf(MEMORY_OPTIMIZED) },
  'm7g.xlarge': { vcpu: 4, memory: 16, allocatable: { cpu: 3920, memory: 15_391 }, maxPods: 58, hourlyPrice: 0.2006, sources: sourcesOf(GENERAL) },
  'm7g.2xlarge': { vcpu: 8, memory: 32, allocatable: { cpu: 7910, memory: 31_775 }, maxPods: 58, hourlyPrice: 0.4012, sources: sourcesOf(GENERAL) },
}
