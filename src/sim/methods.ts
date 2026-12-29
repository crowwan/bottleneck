// 확장 방식의 기본값 표 (SPEC-008 "파드 확장"·"노드 확장"). 방식을 고르면 그 방식의 values 만 채워진다(src/edit 의 setScaleMethod).
// 표에 없는 값(파드 최대·파드의 한살이(SPEC-022)·인스턴스 종류·노드 최소·최대)은 방식이 정하지 않는다
// 시간은 초. 값마다 출처를 적는다. 조사는 docs/ideas/autoscale-defaults.md
import type { AutoscaleSettings, NodeScaleMethod, NodeSettings, PodScaleMethod } from './architecture'
import type { Source } from './products'

type Defaults<Settings, Key extends keyof Settings> = {
  readonly values: Pick<Settings, Key>
  readonly sources: { readonly [K in Key]: Source }
}

type SharedPodKey = 'min' | 'interval' | 'step' | 'scaleDownWait'

type PodDefaults = {
  readonly utilization: Defaults<AutoscaleSettings, SharedPodKey | 'targetUtilization'>
  readonly queue: Defaults<AutoscaleSettings, SharedPodKey | 'perPod' | 'wakeInterval'>
}

const HPA = 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/'
const KEDA = 'https://keda.sh/docs/2.21/reference/scaledobject-spec/'
const KEDA_SQS = 'https://keda.sh/docs/2.21/scalers/aws-sqs/'
const KARPENTER_SETTINGS = 'https://karpenter.sh/docs/reference/settings/'
const KARPENTER_DISRUPTION = 'https://karpenter.sh/docs/concepts/disruption/'
const CLUSTER_AUTOSCALER = 'https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md'

export const POD_METHOD_DEFAULTS = {
  utilization: {
    values: { min: 2, targetUtilization: 0.7, interval: 15, step: 'double', scaleDownWait: 300 },
    sources: { min: '임의', targetUtilization: '임의', interval: HPA, step: HPA, scaleDownWait: HPA },
  },
  // 1개부터는 HPA 가 늘리므로 확인 주기·한 번에 늘리기·줄이기 전 기다림은 HPA 의 값이다
  queue: {
    values: { min: 0, perPod: 5, interval: 15, wakeInterval: 30, step: 'double', scaleDownWait: 300 },
    sources: { min: KEDA, perPod: KEDA_SQS, interval: HPA, wakeInterval: KEDA, step: HPA, scaleDownWait: HPA },
  },
} as const satisfies PodDefaults & Record<PodScaleMethod, unknown>

type NodeDefaults = Defaults<NodeSettings, 'callInterval' | 'startupTime' | 'emptyWait'>

// 노드가 뜨는 시간은 문서에 기본값이 없다: 소개 문구(1분 미만)와 경험값(3~4분)에서 어림한 값
export const NODE_METHOD_DEFAULTS = {
  karpenter: {
    values: { callInterval: 1, startupTime: 60, emptyWait: 0 },
    sources: { callInterval: KARPENTER_SETTINGS, startupTime: '어림', emptyWait: KARPENTER_DISRUPTION },
  },
  clusterAutoscaler: {
    values: { callInterval: 10, startupTime: 180, emptyWait: 600 },
    sources: { callInterval: CLUSTER_AUTOSCALER, startupTime: '어림', emptyWait: CLUSTER_AUTOSCALER },
  },
} as const satisfies Record<NodeScaleMethod, NodeDefaults>
