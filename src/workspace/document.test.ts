// @vitest-environment node
// 문서와 만드는 함수 (SPEC-004 "말", "파일 불러오기")
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { BLANK_NAME, exampleById } from '../sim/examples'
import { serializeArchitecture } from '../sim/format'
import { V1_API_DB_TEXT } from '../test/savedV1'
import { exampleInV2, OLD_EXAMPLES } from '../test/examplesInV2'
import { V2_EXAMPLE_TEXTS } from '../test/savedV2'
import { blankDocument, documentFromExample, documentFromFile, isOpenUntouched, nameFromField, readSavedText } from './document'

// 순환이 있는 아키텍처(검사에 걸린다): API 서버 → 작업 처리 → API 서버
const CYCLE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
}

describe('SPEC-004 저장과 예시 — 문서 만들기', () => {
  it('예시에서 연 문서는 예시의 이름·아키텍처이고 고친 것이 아니다', () => {
    const example = exampleById('apiDb')
    expect(documentFromExample(example)).toEqual({
      name: 'API 서버 + DB',
      architecture: example.architecture,
      modified: false,
    })
  })

  it('AC-21 빈 캔버스 문서는 요소가 없고 이름이 "이름 없는 아키텍처"이며 고친 것이 아니다', () => {
    const blank = blankDocument()
    expect(blank.name).toBe(BLANK_NAME)
    expect(blank.architecture.elements).toEqual([])
    expect(blank.architecture.connections).toEqual([])
    expect(blank.modified).toBe(false)
  })

  it('AC-33 파일에서 연 문서는 파일의 이름과 아키텍처이고 고친 것이 아니다', () => {
    const text = serializeArchitecture(BASELINE_ARCHITECTURE, '내 아키텍처')
    expect(documentFromFile(text, '아무거나.json')).toEqual({
      ok: true,
      document: { name: '내 아키텍처', architecture: BASELINE_ARCHITECTURE, modified: false },
    })
  })

  it('AC-35 name 이 없는 파일은 파일 이름에서 .json 을 뺀 것을 이름으로 연다', () => {
    const text = JSON.stringify({ version: 1, ...BASELINE_ARCHITECTURE })
    const result = documentFromFile(text, '우리 서비스.json')
    expect(result.ok && result.document.name).toBe('우리 서비스')
  })

  it('name 도 없고 파일 이름도 .json 뿐이면 "이름 없는 아키텍처"로 연다', () => {
    const text = JSON.stringify({ version: 1, ...BASELINE_ARCHITECTURE })
    const result = documentFromFile(text, '.json')
    expect(result.ok && result.document.name).toBe(BLANK_NAME)
  })

  it('AC-34 JSON 이 아닌 파일은 notJson 실패 값이다(던지지 않는다)', () => {
    expect(documentFromFile('이건 JSON 이 아니다', 'a.json')).toEqual({ ok: false, failure: { code: 'notJson' } })
  })

  it('AC-34 판 번호가 더 큰 파일은 newerVersion 실패 값이다', () => {
    const text = JSON.stringify({ version: 5, name: 'x', ...BASELINE_ARCHITECTURE })
    expect(documentFromFile(text, 'a.json')).toEqual({ ok: false, failure: { code: 'newerVersion' } })
  })

  it.each([
    ['모양이 다섯 밖', '"flat"', '"wave"', { code: 'unknownShape', target: 'element', id: 'user', field: 'shape' }],
    ['길이가 5분·10분 밖', '"duration": 300', '"duration": 420', { code: 'unknownDuration', target: 'architecture', id: null, field: 'duration' }],
  ])('SPEC-005 AC-6 %s인 파일은 열리지 않고 검사 문제를 준다', (_, from, to, problem) => {
    const text = serializeArchitecture(BASELINE_ARCHITECTURE, 'x').replace(from, to)
    expect(documentFromFile(text, 'a.json')).toEqual({ ok: false, failure: { code: 'invalid', problems: [problem] } })
  })

  it.each([
    ['노드당 파드 수가 범위 밖', '"podsPerNode": 4', '"podsPerNode": 33', { code: 'outOfRange', target: 'element', id: 'api', field: 'nodes.podsPerNode' }],
    ['노드 최소가 최대보다 큼', '"max": 10,\n          "method": "karpenter",\n          "min": 1', '"max": 2,\n          "method": "karpenter",\n          "min": 3', { code: 'nodeMinAboveMax', target: 'element', id: 'api', field: 'nodes.min' }],
    ['사용률 기준의 파드 최소가 0', '"min": 2', '"min": 0', { code: 'podMinZero', target: 'element', id: 'api', field: 'autoscale.min' }],
  ])('SPEC-006 AC-11·SPEC-008 AC-9 %s인 파일은 열리지 않고 검사 문제를 준다', (_, from, to, problem) => {
    const text = serializeArchitecture(BASELINE_ARCHITECTURE, 'x').replace(from, to)
    expect(documentFromFile(text, 'a.json')).toEqual({ ok: false, failure: { code: 'invalid', problems: [problem] } })
  })

  it('SPEC-006 AC-36 판 1·2 의 파일을 불러오면 노드 기본값이 든 문서가 열리고, 손대지 않은 그 예시와 같다', () => {
    const texts = [['apiDb', V1_API_DB_TEXT], ...OLD_EXAMPLES.map(({ id }) => [id, V2_EXAMPLE_TEXTS[id]] as const)] as const
    for (const [id, text] of texts) {
      const file = documentFromFile(text, 'a.json')
      if (!file.ok) throw new Error('열지 못했다')
      const example = documentFromExample(exampleInV2(id))
      expect(file.document).toEqual(example)
      expect(isOpenUntouched(file.document, example)).toBe(true)
    }
  })

  it('SPEC-006 판 2 로 내보낸 "자동 확장하는 API"는 DB 가 그때의 RDS 보통 그대로라, 지금의 그 예시가 열린 것이 아니다', () => {
    const file = documentFromFile(V2_EXAMPLE_TEXTS.autoscaleApi, 'a.json')
    if (!file.ok) throw new Error('열지 못했다')
    expect(file.document.architecture.elements.find(({ id }) => id === 'db')?.product).toBe('rdsMedium')
    expect(isOpenUntouched(file.document, documentFromExample(exampleById('autoscaleApi')))).toBe(false)
  })

  it('AC-34 순환이 있는 파일은 검사에 걸린 실패 값이고 문제 목록을 함께 준다', () => {
    const result = documentFromFile(serializeArchitecture(CYCLE, '순환'), 'a.json')
    if (result.ok) throw new Error('열리면 안 된다')
    expect(result.failure.code).toBe('invalid')
    if (result.failure.code !== 'invalid') return
    expect(result.failure.problems.map((problem) => problem.code)).toContain('cycle')
  })
})

describe('SPEC-004 저장과 예시 — 지금 열린 줄', () => {
  const apiDb = documentFromExample(exampleById('apiDb'))

  it('AC-30 손대지 않은 그 예시가 열려 있으면 그 예시가 지금 열린 것이다', () => {
    expect(isOpenUntouched(apiDb, apiDb)).toBe(true)
  })

  it('다른 예시는 지금 열린 것이 아니다', () => {
    expect(isOpenUntouched(apiDb, documentFromExample(exampleById('cachedApi')))).toBe(false)
  })

  it('고친 문서는 그 예시와 아키텍처가 같아도 지금 열린 것이 아니다(고친 예시에서 같은 예시를 고르면 다시 연다)', () => {
    expect(isOpenUntouched({ ...apiDb, modified: true }, apiDb)).toBe(false)
  })

  it('저장했다 읽은 문서(새로 고친 뒤)도 손대지 않았으면 그 예시가 지금 열린 것이다', () => {
    const read = readSavedText(serializeArchitecture(apiDb.architecture, apiDb.name))
    if (!read.ok || read.name === null) throw new Error('읽지 못했다')
    const reopened = { name: read.name, architecture: read.architecture, modified: false }
    expect(isOpenUntouched(reopened, apiDb)).toBe(true)
  })

  it('그 예시를 내보낸 파일을 필드 순서를 바꿔 불러와도(예전 순서로 쓴 파일) 손대지 않았으면 그 예시가 지금 열린 것이다', () => {
    const text = serializeArchitecture(apiDb.architecture, apiDb.name)
    const reordered = JSON.stringify(JSON.parse(text, (_, value: unknown) => reversedKeys(value)))
    const file = documentFromFile(reordered, 'api.json')
    if (!file.ok) throw new Error('열지 못했다')
    expect(isOpenUntouched(file.document, apiDb)).toBe(true)
  })

  it('이름이 다르면(같은 구성의 파일을 다른 이름으로 열었으면) 그 예시가 아니다', () => {
    expect(isOpenUntouched({ ...apiDb, name: '우리 서비스' }, apiDb)).toBe(false)
  })

  it('AC-21 손대지 않은 빈 캔버스가 열려 있으면 빈 캔버스 줄이 지금 열린 것이다', () => {
    expect(isOpenUntouched(blankDocument(), blankDocument())).toBe(true)
  })
})

describe('SPEC-004 저장과 예시 — 이름 칸이 받는 이름', () => {
  it('AC-12 친 이름을 그대로 받는다', () => {
    expect(nameFromField('우리 서비스')).toBe('우리 서비스')
  })

  it('앞뒤 빈칸은 다듬어 받는다', () => {
    expect(nameFromField('  우리 서비스 ')).toBe('우리 서비스')
  })

  it('AC-12 비우거나 빈칸뿐이면 받지 않는다(앞 이름으로 돌아간다)', () => {
    expect(nameFromField('')).toBeNull()
    expect(nameFromField('   ')).toBeNull()
  })
})

// 객체면 필드 순서를 뒤집은 새 객체
function reversedKeys(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).reverse())
}
