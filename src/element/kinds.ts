// 종류 · 상태 · 방식 · 정책의 화면 이름. 글자는 사전(src/language/words/element.ts)에 있고, 부를 때마다 지금 언어로 읽는다(SPEC-021)
// Kind 같은 목록은 계산 쪽(src/sim/architecture.ts)이 기준이다. 하나 늘면 사전에 빠진 것을 타입 검사가 알린다
import { elementWords } from '../language/words/element'
import type { ConnectionMode, Kind, RoutingPolicy } from '../sim/architecture'

export function kindLabel(kind: Kind): string {
  return elementWords().kinds[kind]
}

// 요소의 상태(GLOSSARY): 괜찮음 · 아슬아슬 · 무너짐(원인) · 따라 무너짐
export type ElementState = 'ok' | 'warn' | 'down' | 'follow'

// 배지 글자를 따로 주지 않았을 때의 상태 이름
export function stateLabel(state: ElementState): string {
  return elementWords().states[state]
}

// 리전 장애로 멈춘 요소(SPEC-020)에 상태 대신 읽히는 말. 올리면 뜨는 정보의 첫 줄과 같은 이름이다
export function outageLabel(): string {
  return elementWords().outage
}

// 연결 방식의 화면 이름(GLOSSARY). src/sim 은 방식의 코드만 안다. 연결 선의 이름과 설정 패널의 연결 머리가 쓴다
export function modeLabel(mode: ConnectionMode): string {
  return elementWords().modes[mode]
}

// 라우팅 정책의 화면 이름(SPEC-019). 카드의 고르는 칸과 올리면 뜨는 정보가 쓴다
export function policyLabel(policy: RoutingPolicy): string {
  return elementWords().policies[policy]
}
