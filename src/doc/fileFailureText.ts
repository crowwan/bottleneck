// 파일을 열지 못한 알림의 문장 (SPEC-004 "파일 불러오기"의 표). 코드 → 문장은 여기 한곳에.
// 판 번호가 더 작거나 0·소수인 파일(otherVersion)과 읽기 자체가 실패한 파일(unreadable)은 표에 없어
// "bottleneck 파일이 아닙니다"와 같이 본다(#91 에서 정함, 스펙 변경 이력)
import { K8S_WORDS } from '../display/k8sWords'
import type { Problem, ProblemCode } from '../sim/validate'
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
      return first === undefined ? NOT_OURS : `아키텍처에 문제가 있습니다(${problemReason(first)})`
    }
    case 'notJson':
    case 'wrongShape':
    case 'otherVersion':
    case 'unreadable':
      return NOT_OURS
  }
}

// 검사에 걸린 첫 문제를 알림의 말투(~습니다)로 짧게. 파일을 고른 사람은 id 를 모르므로 넣지 않는다(#92).
// 문제 목록 화면의 문장(canvas/problemText.ts — 코드 자리를 알리는 "~다", id 포함)과는 읽는 사람이 달라 따로 둔다.
// Record 라 코드가 늘면 타입 검사가 문장을 빠뜨린 곳을 알린다
// 범위를 벗어난 값이 어디 것인가. 아키텍처 전체의 값 가운데 범위가 있는 것은 클러스터의 노드 설정과 리전 장애(SPEC-020)다(시험 길이는 unknownDuration)
const VALUE_OWNERS: Record<Problem['target'], string> = { element: '요소', connection: '연결', architecture: '클러스터' }

function ownerOf({ target, field }: Problem): string {
  return field?.startsWith('outage.') ? '리전 장애' : VALUE_OWNERS[target]
}

const REASONS: Record<ProblemCode, (problem: Problem) => string> = {
  duplicateId: (problem) => `id 가 같은 ${problem.target === 'element' ? '요소가' : '연결이'} 있습니다`,
  unknownElement: () => '연결이 가리키는 요소가 없습니다',
  selfConnection: () => '연결이 자기 자신으로 갑니다',
  pairNotAllowed: () => '이을 수 없는 짝이 이어져 있습니다',
  duplicateConnection: () => '같은 두 요소를 잇는 연결이 둘 있습니다',
  regionTaken: () => 'Route 53 에서 같은 리전으로 가는 연결이 둘 있습니다',
  cycle: () => '연결이 순환을 이룹니다',
  outOfRange: (problem) => `${ownerOf(problem)}의 값이 범위를 벗어났습니다`,
  minAboveMax: () => '자동 확장의 최소가 최대보다 큽니다',
  podMinZero: () => `사용률 기준의 ${K8S_WORDS.minReplicas.word}가 0입니다`,
  nodeMinAboveMax: () => '노드 최소가 노드 최대보다 큽니다',
  unknownShape: () => '트래픽의 모양이 일정·서서히·갑자기·계단·몰아서 가운데 하나가 아닙니다',
  unknownDuration: () => '시험 길이가 5분이나 10분이 아닙니다',
  regionCount: () => '리전이 하나도 없거나 셋보다 많습니다',
  duplicateRegion: () => '같은 리전이 둘 있습니다',
  unknownRegion: () => '요소가 가리키는 리전이 없습니다',
}

function problemReason(problem: Problem): string {
  return REASONS[problem.code](problem)
}
