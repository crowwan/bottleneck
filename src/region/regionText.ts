// 리전의 화면 글자 (SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기", SPEC-020 의 장애). 순수 함수
import { roundedCount } from '../display/tipFormat'
import { regionNameOf } from '../display/regionNames'
import { regionWords } from '../language/words/region'
import type { RegionCode } from '../sim/architecture'

// 장애 중인 리전의 이름 끝에(SPEC-020): 틀의 이름표와 클러스터 안의 경로
export function withOutage(name: string): string {
  return `${name} · ${regionWords().outage}`
}

// 실패한 요청의 수(SPEC-020 AC-16). 적을 만큼 없으면 null
export function outageFailuresText(count: number): string | null {
  const rounded = roundedCount(count)
  return rounded && regionWords().failures(rounded)
}

// 고르는 줄: "us-east-1 · 버지니아"
export function regionOptionText(code: RegionCode): string {
  return `${code} · ${regionNameOf(code)}`
}

// 메뉴의 머리: "서울을 복제", "버지니아를 복제". 받침은 한글 이름에서만 뜻이 있고, 영어는 쓰지 않는다
export function copyTitleOf(name: string): string {
  const endsClosed = (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0
  return regionWords().copyTitle(name, endsClosed)
}
