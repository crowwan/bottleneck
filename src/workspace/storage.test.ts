// @vitest-environment node
// 브라우저 저장소 읽고 쓰기 (SPEC-004 "저절로 저장", "예외와 경계 상황")
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { BLANK_NAMES, exampleById } from '../sim/examples'
import { serializeArchitecture } from '../sim/format'
import { nodesOf } from '../sim/testing'
import { V1_API_DB_TEXT } from '../test/savedV1'
import { exampleBeforeFrames } from '../test/examplesBeforeFrames'
import { exampleInV2 } from '../test/examplesInV2'
import { V2_STORED_CURRENT, V2_STORED_KEPT } from '../test/savedV2'
import { V3_STORED_CURRENT, V3_STORED_KEPT } from '../test/savedV3'
import { V4_STORED_CURRENT, V4_STORED_KEPT } from '../test/savedV4'
import { V5_STORED_CURRENT, V5_STORED_KEPT } from '../test/savedV5'
import { memoryStorage } from '../test/storage'
import { documentFromExample, isOpenUntouched, type WorkDocument } from './document'
import { CURRENT_KEY, KEPT_KEY, hasSavedDocument, loadWorkspace, saveWorkspace, type KeyValueStorage } from './storage'
import { changeCurrent, declineTidy, openDocument, restoreKept } from './workspace'

const API_DB = documentFromExample(exampleById('apiDb'))
const CACHED_API = documentFromExample(exampleById('cachedApi'))
const ASYNC_QUEUE = documentFromExample(exampleById('asyncQueue'))
const OLD_API_DB = documentFromExample(exampleBeforeFrames('apiDb'))
const OLD_ASYNC_QUEUE = documentFromExample(exampleBeforeFrames('asyncQueue')) // v0.3 까지 저장한 것의 자리

// 모든 읽기·쓰기가 던지는 저장소(사생활 보호 모드, 용량 초과)
const THROWING: KeyValueStorage = {
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
  removeItem: () => {
    throw new Error('SecurityError')
  },
}

function storedValue(document: WorkDocument): string {
  return JSON.stringify({ modified: document.modified, file: serializeArchitecture(document.architecture, document.name) })
}

function recordOf(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('객체가 아니다')
  return { ...value }
}

const CYCLE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
}

describe('SPEC-004 저장과 예시 — 브라우저에 쓰기', () => {
  it('키 둘에 지금 문서와 방금 것을 쓰고, 다시 읽으면 같은 문서다', () => {
    const storage = memoryStorage()
    const current = { ...API_DB, name: '내 것', modified: true }
    const kept = { ...CACHED_API, modified: true }
    expect(saveWorkspace(storage, { current, kept })).toEqual({ ok: true })
    expect([...storage.items.keys()].sort()).toEqual([CURRENT_KEY, KEPT_KEY].sort())
    expect(loadWorkspace(storage)).toEqual({ workspace: { current, kept }, unreadable: false })
  })

  it('고친 것인지도 남는다(손대지 않은 문서는 손대지 않은 채로 읽힌다)', () => {
    const storage = memoryStorage()
    saveWorkspace(storage, { current: API_DB, kept: null })
    expect(loadWorkspace(storage).workspace.current.modified).toBe(false)
  })

  it('AC-6 저장한 내용에 대기열·지난 시간·고른 것·화면 자리가 없다(이름·아키텍처·고친 것만)', () => {
    const storage = memoryStorage()
    saveWorkspace(storage, { current: { ...ASYNC_QUEUE, modified: true }, kept: null })
    const saved = recordOf(JSON.parse(storage.items.get(CURRENT_KEY) ?? ''))
    expect(Object.keys(saved).sort()).toEqual(['file', 'modified'])
    const file = recordOf(JSON.parse(String(saved.file)))
    expect(Object.keys(file).sort()).toEqual(['connections', 'duration', 'elements', 'name', 'regions', 'version'])
    const elements: unknown = file.elements
    if (!Array.isArray(elements)) throw new Error('elements 가 목록이 아니다')
    const elementKeys = new Set(elements.flatMap((element) => Object.keys(recordOf(element))))
    expect([...elementKeys].sort()).toEqual(['id', 'kind', 'name', 'product', 'region', 'settings', 'x', 'y'])
  })

  it('방금 것이 없어지면 그 키를 지운다', () => {
    const storage = memoryStorage()
    saveWorkspace(storage, { current: API_DB, kept: { ...CACHED_API, modified: true } })
    saveWorkspace(storage, { current: API_DB, kept: null })
    expect(storage.items.has(KEPT_KEY)).toBe(false)
  })

  it('AC-38 쓰기가 던지면 실패 값을 돌려준다(던지지 않는다)', () => {
    expect(saveWorkspace(THROWING, { current: API_DB, kept: null })).toEqual({ ok: false })
  })

  it('AC-38 저장소가 아예 없으면(null) 쓰기는 실패 값이다', () => {
    expect(saveWorkspace(null, { current: API_DB, kept: null })).toEqual({ ok: false })
  })
})

describe('SPEC-004 저장과 예시 — 브라우저에서 읽기', () => {
  it('AC-4 저장된 것이 없으면 "큐로 나눈 비동기 작업"이 열린다(읽지 못한 것이 아니다)', () => {
    expect(loadWorkspace(memoryStorage())).toEqual({ workspace: { current: ASYNC_QUEUE, kept: null }, unreadable: false })
  })

  it('AC-25 방금 것도 다시 읽힌다', () => {
    const kept = { ...CACHED_API, modified: true }
    const storage = memoryStorage({ [CURRENT_KEY]: storedValue(API_DB), [KEPT_KEY]: storedValue(kept) })
    expect(loadWorkspace(storage).workspace.kept).toEqual(kept)
  })

  it.each([
    ['JSON 이 아님', '이건 JSON 이 아니다'],
    ['모양이 다름', JSON.stringify({ modified: 'yes', file: 3 })],
    ['저장 형식이 JSON 이 아님', JSON.stringify({ modified: true, file: '{' })],
    ['더 새 판', JSON.stringify({ modified: true, file: JSON.stringify({ version: 12, name: 'x', ...BASELINE_ARCHITECTURE }) })],
    ['검사에 걸림(순환)', JSON.stringify({ modified: true, file: serializeArchitecture(CYCLE, '순환') })],
  ])('AC-39 저장된 지금 문서가 %s 이면 읽지 못한 것으로 알리고 기준 예시를 연다(던지지 않는다)', (_, value) => {
    const kept = { ...CACHED_API, modified: true }
    const storage = memoryStorage({ [CURRENT_KEY]: value, [KEPT_KEY]: storedValue(kept) })
    expect(loadWorkspace(storage)).toEqual({ workspace: { current: ASYNC_QUEUE, kept }, unreadable: true })
  })

  it('방금 것을 읽지 못하면 방금 것이 없는 것으로 본다(알리지 않는다)', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: storedValue(API_DB), [KEPT_KEY]: '{깨짐' })
    expect(loadWorkspace(storage)).toEqual({ workspace: { current: API_DB, kept: null }, unreadable: false })
  })

  it('저장된 이름이 없으면 "이름 없는 아키텍처"로 읽는다', () => {
    const value = JSON.stringify({ modified: true, file: JSON.stringify({ version: 1, ...BASELINE_ARCHITECTURE }) })
    const storage = memoryStorage({ [CURRENT_KEY]: value })
    expect(loadWorkspace(storage).workspace.current.name).toBe(BLANK_NAMES.ko)
  })

  it('AC-40 저장소가 아예 없으면(null) 처음 방문처럼 연다', () => {
    expect(loadWorkspace(null)).toEqual({ workspace: { current: ASYNC_QUEUE, kept: null }, unreadable: false })
  })

  it('AC-40 읽기가 던져도 처음 방문처럼 연다(던지지 않는다)', () => {
    expect(loadWorkspace(THROWING)).toEqual({ workspace: { current: ASYNC_QUEUE, kept: null }, unreadable: false })
  })
})

describe('SPEC-016 정리 — 알림을 닫은 문서', () => {
  it('AC-19 닫은 것이 문서와 같이 저장되고, 방금 것으로 갔다가 되살려도 남는다. 고친 것이 되지는 않는다', () => {
    const storage = memoryStorage()
    saveWorkspace(storage, declineTidy({ current: OLD_API_DB, kept: null }))
    const { current } = loadWorkspace(storage).workspace
    expect(current).toEqual({ ...OLD_API_DB, tidyDeclined: true })

    const edited = changeCurrent({ current, kept: null }, { name: '고친 것' })
    const restored = restoreKept(openDocument(edited, CACHED_API).workspace)
    expect(restored?.workspace.current).toMatchObject({ name: '고친 것', tidyDeclined: true })
    expect(restored && openDocument(restored.workspace, CACHED_API).workspace.current.tidyDeclined).toBeUndefined()
  })
})

describe('SPEC-005 부하 테스트 모양 — v0.1 이 저장한 것 읽기', () => {
  // v0.1.0 의 저장 값: { modified, file }, file 은 판 1 의 글자
  const v1Value = (modified: boolean) => JSON.stringify({ modified, file: V1_API_DB_TEXT })

  it('AC-39 판 1 로 저장된 지금 문서와 방금 것이 알림 없이 열리고, 모양은 일정·길이는 5분이다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: v1Value(false), [KEPT_KEY]: v1Value(true) })
    expect(loadWorkspace(storage)).toEqual({
      workspace: { current: OLD_API_DB, kept: { ...OLD_API_DB, modified: true } },
      unreadable: false,
    })
    expect(OLD_API_DB.architecture.duration).toBe(300)
  })

  it('판 1 로 저장된 손대지 않은 예시는 그때의 예시와 같다. 지금의 예시는 자리가 달라(SPEC-016) 이름 메뉴에서 지금 열린 것이 아니다', () => {
    const { current } = loadWorkspace(memoryStorage({ [CURRENT_KEY]: v1Value(false) })).workspace
    expect(isOpenUntouched(current, OLD_API_DB)).toBe(true)
    expect(isOpenUntouched(current, API_DB)).toBe(false)
    expect(isOpenUntouched(current, CACHED_API)).toBe(false)
  })

  it('판 1 로 저장된 것을 읽어 다시 저장하면 지금 판(11)으로 쓴다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: v1Value(false) })
    saveWorkspace(storage, loadWorkspace(storage).workspace)
    const saved = recordOf(JSON.parse(storage.items.get(CURRENT_KEY) ?? ''))
    expect(recordOf(JSON.parse(String(saved.file)))).toMatchObject({ version: 11, duration: 300 })
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — SPEC-005 가 저장한 것 읽기', () => {
  const AUTOSCALE_API = documentFromExample(exampleInV2('autoscaleApi')) // 그때의 값(DB 는 RDS 보통)
  const storedV2 = () => memoryStorage({ [CURRENT_KEY]: V2_STORED_CURRENT, [KEPT_KEY]: V2_STORED_KEPT })

  it('AC-36 판 2 로 저장된 지금 문서와 방금 것이 알림 없이 열리고, 클러스터에 노드 기본값이 들어 있다', () => {
    const { workspace, unreadable } = loadWorkspace(storedV2())
    expect(unreadable).toBe(false)
    expect(workspace.current).toEqual(AUTOSCALE_API)
    expect(workspace.kept).toEqual({ ...OLD_ASYNC_QUEUE, name: '고친 비동기 작업', modified: true })
    for (const document of [workspace.current, workspace.kept]) {
      expect(document && nodesOf(document.architecture)).toMatchObject({ instanceType: 'm7g.large', min: 1, max: 10, startupTime: 60 })
    }
  })

  it('판 2 로 저장된 손대지 않은 문서는 그때의 예시와 같아 손대지 않은 것으로 본다', () => {
    const { current } = loadWorkspace(storedV2()).workspace
    expect(isOpenUntouched(current, AUTOSCALE_API)).toBe(true)
    expect(isOpenUntouched(current, ASYNC_QUEUE)).toBe(false)
  })

  it('판 2 로 저장된 것을 읽어 다시 저장하면 지금 문서와 방금 것 모두 지금 판(11)으로 쓴다', () => {
    const storage = storedV2()
    saveWorkspace(storage, loadWorkspace(storage).workspace)
    for (const key of [CURRENT_KEY, KEPT_KEY]) {
      const saved = recordOf(JSON.parse(storage.items.get(key) ?? ''))
      expect(recordOf(JSON.parse(String(saved.file))).version, key).toBe(11)
    }
  })
})

describe('SPEC-007 새로운 기능 보기 — 저장된 문서가 있는가', () => {
  it('AC-18 · 19 지금 문서의 키에 값이 있으면 있는 것이다(본 버전만 있는 것은 아니다)', () => {
    expect(hasSavedDocument(memoryStorage())).toBe(false)
    expect(hasSavedDocument(memoryStorage({ 'bottleneck.seenVersion': '0.2' }))).toBe(false)
    const storage = memoryStorage()
    saveWorkspace(storage, { current: API_DB, kept: null })
    expect(hasSavedDocument(storage)).toBe(true)
  })

  it('읽지 못할 값이어도 있는 것이다(쓰던 사람이다)', () => {
    expect(hasSavedDocument(memoryStorage({ [CURRENT_KEY]: '깨진 값' }))).toBe(true)
  })

  it('AC-21 저장소가 없거나 읽기가 던지면 없는 것으로 친다', () => {
    expect(hasSavedDocument(null)).toBe(false)
    expect(hasSavedDocument(THROWING)).toBe(false)
  })
})

describe('SPEC-008 확장 방식 설정 — SPEC-006 이 저장한 것 읽기', () => {
  const storedV3 = () => memoryStorage({ [CURRENT_KEY]: V3_STORED_CURRENT, [KEPT_KEY]: V3_STORED_KEPT })

  it('AC-29 판 3 으로 저장된 지금 문서가 알림 없이 열리고, 그때 고친 값에 사용률 기준·Karpenter 의 기본값이 더해진다', () => {
    const { workspace, unreadable } = loadWorkspace(storedV3())
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '고친 자동 확장', modified: true })
    expect(workspace.current.architecture.elements.find(({ id }) => id === 'api')?.settings).toEqual({
      count: 3,
      concurrency: 8,
      workTime: 0.06,
      requests: { cpu: 241, memory: 256 }, // 노드당 파드 수 8 이던 문서(SPEC-012)
      autoscale: {
        enabled: true,
        min: 3,
        max: 24,
        targetUtilization: 0.55,
        interval: 20,
        startupTime: 12.5,
        method: 'utilization',
        perPod: 5,
        wakeInterval: 30,
        step: 'double',
        scaleDownWait: 300,
        readyTime: 0,
        terminationTime: 0,
      },
      rollout: { enabled: false, start: 60, maxSurge: 25, maxUnavailable: 25 },
    })
    expect(nodesOf(workspace.current.architecture)).toEqual({ instanceType: 'm7g.large', min: 2, max: 20, startupTime: 45, method: 'karpenter', callInterval: 1, emptyWait: 0 })
  })

  it('AC-29 판 3 으로 저장된 손대지 않은 방금 것은 자리만 앞의 것인 그 예시와 같아 손대지 않은 것으로 본다', () => {
    const { kept } = loadWorkspace(storedV3()).workspace
    expect(kept).toEqual(OLD_ASYNC_QUEUE)
    expect(kept !== null && isOpenUntouched(kept, OLD_ASYNC_QUEUE)).toBe(true)
  })

  it('AC-28 판 3 으로 저장된 것을 읽어 다시 저장하면 지금 판(11)으로 쓰고, 다시 읽으면 같은 값이다', () => {
    const storage = storedV3()
    const { workspace } = loadWorkspace(storage)
    saveWorkspace(storage, workspace)
    for (const key of [CURRENT_KEY, KEPT_KEY]) {
      const saved = recordOf(JSON.parse(storage.items.get(key) ?? ''))
      expect(recordOf(JSON.parse(String(saved.file))).version, key).toBe(11)
    }
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — v0.2 가 저장한 것 읽기', () => {
  const storedV4 = () => memoryStorage({ [CURRENT_KEY]: V4_STORED_CURRENT, [KEPT_KEY]: V4_STORED_KEPT })

  it('AC-37·38 판 4 로 저장된 지금 문서가 알림 없이 열리고, EKS 둘의 노드 설정이 클러스터 하나로 합쳐져 있다', () => {
    const { workspace, unreadable } = loadWorkspace(storedV4())
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '고친 워커', modified: true })
    // API 서버(첫째)는 노드 최대 12, 워커는 7 이었다
    expect(nodesOf(workspace.current.architecture)).toEqual({ method: 'clusterAutoscaler', instanceType: 'm7g.large', min: 2, max: 19, callInterval: 20, startupTime: 90, emptyWait: 300 })
  })

  it('AC-38 손대지 않은 방금 것은 자리만 앞의 것인 그 예시와 같고, 다시 저장하면 지금 판(11)으로 쓰고 다시 읽으면 같은 값이다', () => {
    const storage = storedV4()
    const { workspace } = loadWorkspace(storage)
    expect(workspace.kept).toEqual(OLD_ASYNC_QUEUE)
    saveWorkspace(storage, workspace)
    for (const key of [CURRENT_KEY, KEPT_KEY]) {
      const saved = recordOf(JSON.parse(storage.items.get(key) ?? ''))
      expect(recordOf(JSON.parse(String(saved.file))).version, key).toBe(11)
    }
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})

describe('SPEC-012 노드의 크기 — 판 5 로 저장한 것 읽기', () => {
  const storedV5 = () => memoryStorage({ [CURRENT_KEY]: V5_STORED_CURRENT, [KEPT_KEY]: V5_STORED_KEPT })

  it('AC-26 판 5 로 저장된 지금 문서가 알림 없이 열리고, 노드당 파드 수 6 이 요청량과 인스턴스 종류로 바뀌어 있다', () => {
    const { workspace, unreadable } = loadWorkspace(storedV5())
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '고친 워커', modified: true })
    const { elements } = workspace.current.architecture
    expect(nodesOf(workspace.current.architecture)).toEqual({ method: 'clusterAutoscaler', instanceType: 'm7g.large', min: 2, max: 9, callInterval: 20, startupTime: 45, emptyWait: 40 })
    expect(elements.flatMap((element) => (element.kind === 'compute' ? [element.settings.requests] : []))).toEqual([{ cpu: 321, memory: 256 }, { cpu: 321, memory: 256 }])
  })

  it('AC-26 손대지 않은 방금 것은 자리만 앞의 것인 그 예시와 같고, 다시 저장하면 지금 판(11)으로 쓰고 다시 읽으면 같은 값이다', () => {
    const storage = storedV5()
    const { workspace } = loadWorkspace(storage)
    expect(workspace.kept !== null && isOpenUntouched(workspace.kept, OLD_ASYNC_QUEUE)).toBe(true)
    saveWorkspace(storage, workspace)
    for (const key of [CURRENT_KEY, KEPT_KEY]) {
      const saved = recordOf(JSON.parse(storage.items.get(key) ?? ''))
      expect(recordOf(JSON.parse(String(saved.file))).version, key).toBe(11)
    }
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})
