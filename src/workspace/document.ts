// 문서: 캔버스에 열려 있는 것 하나 (SPEC-004 "말")
// 쓰는 법: 예시는 documentFromExample, 빈 캔버스는 blankDocument, 파일은 documentFromFile(글자, 파일 이름).
// 새로 만든 문서는 모두 고친 것이 아니다. 고치는 것은 workspace.ts 의 changeCurrent 로
// 이름은 아키텍처 밖에 둔다(계산은 이름을 모른다, SPEC-004 기술 메모)
import type { Architecture } from '../sim/architecture'
import { BLANK_ARCHITECTURE, BLANK_NAME, type Example } from '../sim/examples'
import { parseArchitecture, type ParseFailureCode } from '../sim/format'
import { validateArchitecture, type Problem } from '../sim/validate'

export type WorkDocument = {
  readonly name: string
  readonly architecture: Architecture
  // 연 뒤에 한 번이라도 고쳤는가. 되돌리기로 처음 값에 돌아가도 켜진 채다
  readonly modified: boolean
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

export function blankDocument(): WorkDocument {
  return { name: BLANK_NAME, architecture: BLANK_ARCHITECTURE, modified: false }
}

// 이름은 파일의 name, 없으면 파일 이름에서 .json 을 뺀 것, 그것도 비면 빈 캔버스의 이름
export function documentFromFile(text: string, fileName: string): FileResult {
  const read = readSavedText(text)
  if (!read.ok) return read
  const name = read.name ?? nonEmpty(fileName.replace(/\.json$/i, '')) ?? BLANK_NAME
  return { ok: true, document: { name, architecture: read.architecture, modified: false } }
}

// 저장 형식의 글자를 읽고 검사까지 한다. 파일과 브라우저 저장이 같은 길로 읽는다(검사를 통과한 것만 연다)
export function readSavedText(text: string): ReadResult {
  const parsed = parseArchitecture(text)
  if (!parsed.ok) return { ok: false, failure: { code: parsed.code } }
  const problems = validateArchitecture(parsed.architecture)
  if (problems.length > 0) return { ok: false, failure: { code: 'invalid', problems } }
  return parsed
}

function nonEmpty(text: string): string | null {
  return text.trim() === '' ? null : text
}
