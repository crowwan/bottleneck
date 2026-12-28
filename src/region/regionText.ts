// 리전의 화면 글자 (SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기", SPEC-020 의 장애). 순수 함수
import { formatWhole } from '../display/tipFormat'
import { regionNameOf } from '../display/regionNames'
import { regionWords } from '../language/words/region'
import type { RegionCode } from '../sim/architecture'

// 장애 중인 리전의 이름 끝에(SPEC-020): 틀의 이름표와 클러스터 안의 경로
export function withOutage(name: string): string {
  return `${name} · ${regionWords().outage}`
}

// 실패한 요청의 수(SPEC-020 AC-16). 초마다 더한 어림이라 만 건부터는 천 단위로, 그 아래는 더 잘게 반올림한다. 적을 만큼 없으면 null
export function outageFailuresText(count: number): string | null {
  const step = count >= 10_000 ? 1000 : count >= 1000 ? 100 : 10
  const rounded = Math.round(count / step) * step
  return rounded === 0 ? null : regionWords().failures(formatWhole(rounded))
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
