// 리전의 화면 글자 (SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기", SPEC-020 의 장애). 순수 함수
import { formatWhole } from '../display/tipFormat'
import type { RegionCode } from '../sim/architecture'
import { MAX_REGIONS, REGION_INFO } from '../sim/regions'

export const COPY_REGION = '리전 복제'
export const REMOVE_REGION = '리전 지우기'
const COUNT_WORDS = ['하나', '둘', '셋']
export const REGION_LIMIT_TEXT = `리전은 ${COUNT_WORDS[MAX_REGIONS - 1]}까지 둡니다`

// 장애 중인 리전의 이름 끝에(SPEC-020): 틀의 이름표와 클러스터 안의 경로
export function withOutage(name: string): string {
  return `${name} · 장애`
}

// 실패한 요청의 수(SPEC-020 AC-16). 초마다 더한 어림이라 만 건부터는 천 단위로, 그 아래는 더 잘게 반올림한다. 적을 만큼 없으면 null
export function outageFailuresText(count: number): string | null {
  const step = count >= 10_000 ? 1000 : count >= 1000 ? 100 : 10
  const rounded = Math.round(count / step) * step
  return rounded === 0 ? null : `이 장애로 실패한 요청 약 ${formatWhole(rounded)}건`
}

// 고르는 줄: "us-east-1 · 버지니아"
export function regionOptionText(code: RegionCode): string {
  return `${code} · ${REGION_INFO[code].name}`
}

// 메뉴의 머리: "서울을 복제", "버지니아를 복제". 이름은 리전의 표의 것이라 모두 한글이다
export function copyTitleOf(name: string): string {
  const endsClosed = (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0
  return `${name}${endsClosed ? '을' : '를'} 복제`
}
