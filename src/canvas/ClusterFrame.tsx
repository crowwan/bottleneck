import type { Rect } from '@xyflow/react'
import type { ReactNode } from 'react'
import { CLUSTER_NAME, clusterHeadLabel, NODE_CAP_LABEL, nodeCountText, startingText, type ClusterHead } from '../display/clusterHead'
import { EnterButton } from '../inside/EnterButton'
import './ClusterFrame.css'

// 클러스터의 틀(SPEC-010 "캔버스의 틀"): 블록 뒤의 네모. 포인터를 받지 않아 선과 안쪽은 캔버스의 빈 곳과 같다. 단추는 안(children)의 머리와 영역 띠뿐이다
export function ClusterFrame({ rect, selected, children }: { rect: Rect; selected: boolean; children: ReactNode }) {
  return (
    // 틀은 역할이 없는 그림이라 테스트가 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    <div className="cluster-frame" data-selected={selected} data-testid="cluster-frame" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      {children}
    </div>
  )
}

type ClusterFrameHeadProps = {
  head: ClusterHead
  selected: boolean
  onSelect: (() => void) | null // 없으면(보기만 하는 좁은 화면) 단추가 아니라 글자다
  onEnter?(): void // 클러스터 안으로 들어간다(SPEC-017). 없으면(좁은 화면) 단추가 없다
}

// 틀의 머리: 이름, 뜬 노드 수, 뜨는 중이면 "+N", 걸렸으면 "노드 최대"
export function ClusterFrameHead({ head, selected, onSelect, onEnter }: ClusterFrameHeadProps) {
  const texts = (
    <>
      <b>{CLUSTER_NAME}</b>
      <span>
        {nodeCountText(head.up)}
        {head.starting > 0 && ` ${startingText(head.starting)}`}
      </span>
      {head.capped && <b>{NODE_CAP_LABEL}</b>}
    </>
  )
  if (onSelect === null) return <div className="cluster-frame-head">{texts}</div>
  return (
    // nopan: 머리에서 끌어도 화면이 밀리지 않는다(블록과 같다)
    <div className="cluster-frame-top nopan">
      <button type="button" className="cluster-frame-head" aria-label={clusterHeadLabel(head, selected)} onClick={onSelect}>
        {texts}
      </button>
      {onEnter && <EnterButton className="cluster-frame-enter" onEnter={onEnter} />}
    </div>
  )
}
