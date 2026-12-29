// Events 의 줄 → 카드의 글자 (SPEC-023 "카드의 Events" · "풀이"). 순수 함수
// 메시지는 줄이 이미 갖고 있다. 여기서 만드는 것은 시각의 글자(쿠버네티스의 표기라 두 언어가 같다)와 지금 언어의 풀이다
import { formatElapsed, withoutNoise } from '../display/format'
import { eventsWords } from '../language/words/events'
import type { Happening, Shortage } from '../sim/happenings'
import type { EventLine } from './eventsStore'

// "2:15", 되풀이했으면 "2:15 (x3 over 75s)". kubectl describe 의 Age 와 같은 모양이되 앞은 지난 시간이 아니라 화면의 시각이다
export function eventTimeText({ first, last, count }: Pick<EventLine, 'first' | 'last' | 'count'>): string {
  const at = formatElapsed(withoutNoise(last))
  return count === 1 ? at : `${at} (x${count} over ${humanDuration(withoutNoise(last - first))})`
}

// kubectl 의 시간 표기: 2분까지 초, 10분까지 분과 초, 3시간까지 분, 8시간까지 시간과 분, 그 뒤는 시간
// k8s.io/apimachinery/pkg/util/duration 의 HumanDuration (v0.35.3). 이틀부터의 "2d" 는 시험에서 나올 일이 없어 두지 않는다
export function humanDuration(duration: number): string {
  const seconds = Math.floor(duration)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (seconds < 120) return `${seconds}s`
  if (minutes < 10) return `${minutes}m${seconds % 60 === 0 ? '' : `${seconds % 60}s`}`
  if (hours < 3) return `${minutes}m`
  if (hours < 8) return `${hours}h${minutes % 60 === 0 ? '' : `${minutes % 60}m`}`
  return `${hours}h`
}

// "pod/api-… ×2". 묶지 않은 것은 오브젝트만
export function podTimesText({ pods }: Pick<EventLine, 'pods'>): string | null {
  return pods !== null && pods.count > 1 ? `×${pods.count}` : null
}

// 줄 하나의 풀이. 값은 줄이 된 일에서 읽는다. 일의 종류가 늘면 여기서 컴파일이 안 된다(빠뜨린 종류는 돌려주는 글자가 없다)
export function explain(happening: Happening): string {
  const words = eventsWords()
  switch (happening.type) {
    case 'rescaled': {
      const { method, from, to } = happening
      if (method === 'queue' && from === 0) return words.woken(to)
      if (method === 'queue' && to === 0) return words.putToSleep(from)
      return to > from ? words.scaledUp[method](to) : words.scaledDown(to)
    }
    case 'replicasChanged': {
      const { from, to, rollout } = happening
      if (rollout === 'old') return words.rollout.oldRemoved(from, to) // 배포는 옛 버전을 늘리지 않는다
      if (rollout === 'new') return to > from ? words.rollout.newAdded(from, to) : words.rollout.newRemoved(from, to)
      return to > from ? words.podsAdded(from, to) : words.podsRemoved(from, to)
    }
    case 'placed':
      return words.placed(happening.node)
    case 'notPlaced': {
      const { upNodes, shortage, tooLarge } = happening
      return upNodes === 0 ? words.noNodeUp : words.notPlaced(shortageText(upNodes, shortage), tooLarge ? words.tooLarge : words.noVictims)
    }
    case 'started':
      return words.started
    case 'killed':
      return words.killed
    case 'nodeCalled':
      return words.nodeCalled[happening.method](happening.from, happening.to)
    case 'nodeCapped':
      return words.nodeCapped
    case 'nodeLaunched':
      return words.nodeLaunched
    case 'nodeReady':
      return words.nodeReady(happening.node)
    case 'nodeRemoved':
      return words.nodeRemoved[happening.method](happening.node)
  }
}

// 뜬 노드마다 무엇이 모자란가. 한 노드에 둘이 모자라면 둘 다 센 수라, 하나로 말할 수 없으면 까닭마다의 수를 적는다
function shortageText(upNodes: number, shortage: Shortage): string {
  const words = eventsWords()
  const short = (['cpu', 'memory', 'pods'] as const).filter((reason) => shortage[reason] > 0)
  const [only] = short
  if (short.length === 1 && shortage[only] === upNodes) return words.onEveryNode(upNodes, words.everyNode[only])
  return words.onSomeNodes(upNodes, short.map((reason) => words.someNodes[reason](shortage[reason])).join(', '))
}
