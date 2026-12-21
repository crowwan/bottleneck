// 파일을 열지 못한 알림의 문장 (SPEC-004 "파일 불러오기"의 표). 코드 → 문장은 여기 한곳에.
// 판 번호가 더 작거나 0·소수인 파일(otherVersion)과 읽기 자체가 실패한 파일(unreadable)은 표에 없어
// "bottleneck 파일이 아닙니다"와 같이 본다(#91 에서 정함, 스펙 변경 이력)
import { problemText } from '../canvas/problemText'
import type { ReadFailure } from '../workspace/document'

export type FileFailure = ReadFailure | { readonly code: 'unreadable' }

const LEAD = '파일을 열지 못했습니다 — '
const NOT_OURS = 'bottleneck 파일이 아닙니다'

export function fileFailureText(failure: FileFailure): string {
  return LEAD + reasonOf(failure)
}

function reasonOf(failure: FileFailure): string {
  switch (failure.code) {
    case 'newerVersion':
      return '더 새 판에서 만든 파일입니다'
    case 'invalid': {
      const first = failure.problems[0]
      return first === undefined ? NOT_OURS : problemText(first)
    }
    case 'notJson':
    case 'wrongShape':
    case 'otherVersion':
    case 'unreadable':
      return NOT_OURS
  }
}
