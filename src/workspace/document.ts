// 문서: 캔버스에 열려 있는 것 하나 (SPEC-004 "말")
// 쓰는 법: 예시는 documentFromExample, 빈 캔버스는 blankDocument, 파일은 documentFromFile(글자, 파일 이름).
// 새로 만든 문서는 모두 고친 것이 아니다. 고치는 것은 workspace.ts 의 changeCurrent 로
// 이름은 아키텍처 밖에 둔다(계산은 이름을 모른다, SPEC-004 기술 메모)
// 앱이 붙이는 이름은 언어를 인자로 받는다(SPEC-021). 사람이 적은 이름과 파일의 이름은 언어와 상관없이 그대로다
import type { Architecture } from '../sim/architecture'
import { BLANK_ARCHITECTURE, BLANK_NAMES, examplesIn, type Example } from '../sim/examples'
import { parseArchitecture, serializeArchitecture, type ParseFailureCode } from '../sim/format'
import { DEFAULT_NAME_LANGUAGE, NAME_LANGUAGES, type NameLanguage } from '../sim/names'
import { validateArchitecture, type Problem } from '../sim/validate'

export type WorkDocument = {
  readonly name: string
  readonly architecture: Architecture
  // 연 뒤에 한 번이라도 고쳤는가. 되돌리기로 처음 값에 돌아가도 켜진 채다
  readonly modified: boolean
  // 틀이 겹친다는 알림을 사람이 닫았는가(SPEC-016 "정리"). 닫은 문서에서는 다시 열어도 알리지 않는다
  readonly tidyDeclined?: true
}

// 읽지 못한 이유. 저장 형식이 아니면 그 코드, 검사에 걸리면 문제 목록(문장은 화면이 붙인다)
export type ReadFailure =
  | { readonly code: ParseFailureCode }
  | { readonly code: 'invalid'; readonly problems: readonly Problem[] }

type ReadResult =
  | { readonly ok: true; readonly name: string | null; readonly architecture: Architecture }
  | { readonly ok: false; readonly failure: ReadFailure }

export type FileResult =
  | { readonly ok: true; readonly document: WorkDocument }
  | { readonly ok: false; readonly failure: ReadFailure }

export function documentFromExample(example: Example): WorkDocument {
  return { name: example.name, architecture: example.architecture, modified: false }
}

export function blankDocument(language: NameLanguage = DEFAULT_NAME_LANGUAGE): WorkDocument {
  return { name: BLANK_NAMES[language], architecture: BLANK_ARCHITECTURE, modified: false }
}

// 이름은 파일의 name, 없으면 파일 이름에서 .json 을 뺀 것, 그것도 비면 빈 캔버스의 이름
export function documentFromFile(text: string, fileName: string, language: NameLanguage = DEFAULT_NAME_LANGUAGE): FileResult {
  const read = readSavedText(text)
  if (!read.ok) return read
  const name = read.name ?? nonEmpty(fileName.replace(/\.json$/i, '')) ?? BLANK_NAMES[language]
  return { ok: true, document: { name, architecture: read.architecture, modified: false } }
}

// 저장 형식의 글자를 읽고 검사까지 한다. 파일과 브라우저 저장이 같은 길로 읽는다(검사를 통과한 것만 연다)
export function readSavedText(text: string): ReadResult {
  const parsed = parseArchitecture(text)
  if (!parsed.ok) {
    if (parsed.code === 'invalid') return { ok: false, failure: { code: 'invalid', problems: parsed.problems } }
    return { ok: false, failure: { code: parsed.code } }
  }
  const problems = validateArchitecture(parsed.architecture)
  if (problems.length > 0) return { ok: false, failure: { code: 'invalid', problems } }
  return parsed
}

// 지금 문서가 손대지 않은 candidate 그대로인가(이름 메뉴의 지금 열린 줄, 다시 골라도 열지 않는 것 — SPEC-004 AC-30).
// 어느 예시에서 왔는지를 따로 들고 다니지 않고 값에서 끌어낸다: 고친 것이 아니고 저장 형식 글자(이름 포함)가 같으면 같다.
// 저장 형식은 필드를 정해진 순서로 쓰므로(serializeArchitecture) 예시·저장했다 읽은 문서(새로 고친 뒤)·불러온 파일이
// 같은 값이면 같은 글자다. 메뉴를 그릴 때만 부른다(줄 넷)
export function isOpenUntouched(current: WorkDocument, candidate: WorkDocument): boolean {
  if (current.modified) return false
  return savedTextOf(current) === savedTextOf(candidate)
}

// 손대지 않은 예시나 빈 캔버스면 그 언어의 이름으로 된 같은 것, 아니면 null(SPEC-021 "옮기지 않는 것").
// 어느 언어의 것인지도 들고 다니지 않으므로 모든 언어의 것과 견준다. 이름만 다르고 id 와 값은 같다
export function untouchedIn(current: WorkDocument, language: NameLanguage): WorkDocument | null {
  if (current.modified) return null
  const inTarget = templatesIn(language)
  for (const candidates of NAME_LANGUAGES.map(templatesIn)) {
    const index = candidates.findIndex((candidate) => isOpenUntouched(current, candidate))
    if (index >= 0) return inTarget[index]
  }
  return null
}

// 이름 메뉴의 "예시" 묶음에 있는 것. 차례가 언어마다 같다
function templatesIn(language: NameLanguage): readonly WorkDocument[] {
  return [...examplesIn(language).map(documentFromExample), blankDocument(language)]
}

function savedTextOf(document: WorkDocument): string {
  return serializeArchitecture(document.architecture, document.name)
}

// 이름 칸이 받는 이름: 앞뒤 빈칸을 다듬는다. 비거나 빈칸뿐이면 받지 않는다(null — 칸은 앞 이름으로 돌아간다)
export function nameFromField(text: string): string | null {
  const trimmed = text.trim()
  return trimmed === '' ? null : trimmed
}

function nonEmpty(text: string): string | null {
  return text.trim() === '' ? null : text
}
