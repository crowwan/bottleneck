// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { NODE_SCALE_METHODS, POD_SCALE_METHODS } from './architecture'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from './methods'

describe('SPEC-008 확장 방식 설정 — 방식의 기본값', () => {
  it('AC-15 파드 방식마다의 값이 스펙 "파드 확장" 표와 같다', () => {
    expect(POD_METHOD_DEFAULTS.utilization.values).toEqual({ min: 2, targetUtilization: 0.7, interval: 15, step: 'double', scaleDownWait: 300 })
    expect(POD_METHOD_DEFAULTS.queue.values).toEqual({ min: 0, perPod: 5, interval: 15, wakeInterval: 30, step: 'double', scaleDownWait: 300 })
  })

  it('AC-16 노드 방식마다의 값이 스펙 "노드 확장" 표와 같다', () => {
    expect(NODE_METHOD_DEFAULTS.karpenter.values).toEqual({ callInterval: 1, startupTime: 60, emptyWait: 0 })
    expect(NODE_METHOD_DEFAULTS.clusterAutoscaler.values).toEqual({ callInterval: 10, startupTime: 180, emptyWait: 600 })
  })

  it('값마다 출처가 있고, 문서에 기본값이 없는 노드가 뜨는 시간은 "어림"이다', () => {
    const methods = [...POD_SCALE_METHODS.map((method) => POD_METHOD_DEFAULTS[method]), ...NODE_SCALE_METHODS.map((method) => NODE_METHOD_DEFAULTS[method])]
    for (const { values, sources } of methods) expect(Object.keys(sources).sort()).toEqual(Object.keys(values).sort())
    for (const method of NODE_SCALE_METHODS) expect(NODE_METHOD_DEFAULTS[method].sources.startupTime).toBe('어림')
  })
})
