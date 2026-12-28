// 파일을 열지 못한 알림의 문장 (SPEC-004 "파일 불러오기"의 표). 문장은 src/language/words/problems.ts 에.
// 판 번호가 더 작거나 0·소수인 파일(otherVersion)과 읽기 자체가 실패한 파일(unreadable)은 표에 없어
// "bottleneck 파일이 아닙니다"와 같이 본다(#91 에서 정함, 스펙 변경 이력)
import { problemWords } from '../language/words/problems'
import type { Problem } from '../sim/validate'
import type { ReadFailure } from '../workspace/document'

export type FileFailure = ReadFailure | { readonly code: 'unreadable' }

export function fileFailureText(failure: FileFailure): string {
  return problemWords().fileFailed(reasonOf(failure))
}

function reasonOf(failure: FileFailure): string {
  const words = problemWords()
  switch (failure.code) {
    case 'newerVersion':
      return words.newerVersion
    case 'invalid': {
      const first = failure.problems[0]
      return first === undefined ? words.notOurs : words.invalid(problemReason(first))
    }
    case 'notJson':
    case 'wrongShape':
    case 'otherVersion':
    case 'unreadable':
      return words.notOurs
  }
}

// 검사에 걸린 첫 문제를 알림의 말투(~습니다)로 짧게. 파일을 고른 사람은 id 를 모르므로 넣지 않는다(#92).
// 문제 목록 화면의 문장(canvas/problemText.ts — 코드 자리를 알리는 "~다", id 포함)과는 읽는 사람이 달라 따로 둔다
function problemReason({ code, target, field }: Problem): string {
  const words = problemWords()
  switch (code) {
    case 'duplicateId':
      return words.duplicateIdOf[target === 'element' ? 'element' : 'connection']
    // 범위를 벗어난 값이 어디 것인가. 아키텍처 전체의 값 가운데 범위가 있는 것은 클러스터의 노드 설정과 리전 장애(SPEC-020)다(시험 길이는 unknownDuration)
    case 'outOfRange':
      return words.outOfRangeOf(words.owners[field?.startsWith('outage.') ? 'outage' : target])
    default:
      return words.file[code]
  }
}
