import { useSyncExternalStore } from 'react'
import type { BlockStore } from '../canvas/blockStore'
import { nowRowsOf } from '../display/tips'
import { STATE_LABELS } from '../element/kinds'
import { StatusBadge } from '../element/StatusBadge'
import type { TipStore } from '../tip/tipStore'

// 고른 요소의 지금 값(SPEC-014 "카드"의 "지금", 고르는 법은 nowRowsOf). 올리면 뜨는 정보와 같은 저장소에서 읽어 두 곳이 같은 글자다. 값이 그대로면 다시 그리지 않는다
export function LiveNow({ tips, elementId }: { tips: TipStore; elementId: string }) {
  const tip = useSyncExternalStore(tips.subscribe, () => tips.get(elementId))
  if (tip?.type !== 'element') return null
  return (
    <dl className="panel-now">
      {nowRowsOf(tip.rows).map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// 고른 요소의 상태 배지. 블록의 것과 같다: 괜찮으면 글자가 있을 때만("쉬는 중")
export function LiveBadge({ blocks, elementId }: { blocks: BlockStore; elementId: string }) {
  const block = useSyncExternalStore(blocks.subscribe, () => blocks.get(elementId))
  if (block === null || block.kind === 'source' || (block.state === 'ok' && block.badge === undefined)) return null
  return <StatusBadge state={block.state} label={block.badge ?? STATE_LABELS[block.state]} />
}
