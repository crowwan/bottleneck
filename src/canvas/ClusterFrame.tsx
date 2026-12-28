import type { Rect } from '@xyflow/react'
import type { ReactNode } from 'react'
import { clusterHeadLabel, clusterNameOf, nodeCountText, startingText, type ClusterHead } from '../display/clusterHead'
import { clusterWords } from '../language/words/cluster'
import { EnterButton } from '../inside/EnterButton'
import './ClusterFrame.css'

type ClusterFrameProps = {
  rect: Rect
  region: string // 이 클러스터가 있는 리전의 id
  several?: boolean // 리전이 둘 이상인가. 머리가 길의 앞에 온다(ClusterFrame.css)
  selected: boolean
  children: ReactNode
}

// 클러스터의 틀(SPEC-010 "캔버스의 틀"): 블록 뒤의 네모. 포인터를 받지 않아 선과 안쪽은 캔버스의 빈 곳과 같다. 단추는 안(children)의 머리와 영역 띠뿐이다
export function ClusterFrame({ rect, region, several = false, selected, children }: ClusterFrameProps) {
  return (
    // 틀은 역할이 없는 그림이라 테스트가 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외). data-region 은 캔버스가 그 리전의 틀을 찾는 데 쓴다(Canvas 의 clusterPart)
    <div className="cluster-frame" data-region={region} data-several={several || undefined} data-selected={selected} data-testid="cluster-frame" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      {children}
    </div>
  )
}

type ClusterFrameHeadProps = {
  head: ClusterHead
  regionName?: string | null // 리전이 둘 이상이면 읽히는 이름에 드는 리전(SPEC-018). 보이는 글자는 그대로다: 리전의 틀이 이미 말한다
  selected: boolean
  onSelect: (() => void) | null // 없으면(보기만 하는 좁은 화면) 단추가 아니라 글자다
  onEnter?(): void // 클러스터 안으로 들어간다(SPEC-017). 없으면(좁은 화면) 단추가 없다
}

// 틀의 머리: 이름, 뜬 노드 수, 뜨는 중이면 "+N", 걸렸으면 "노드 최대"
export function ClusterFrameHead({ head, regionName = null, selected, onSelect, onEnter }: ClusterFrameHeadProps) {
  const texts = (
    <>
      <b>{clusterNameOf(null)}</b>
      <span>
        {nodeCountText(head.up)}
        {head.starting > 0 && ` ${startingText(head.starting)}`}
      </span>
      {head.capped && <b>{clusterWords().caps.nodes}</b>}
    </>
  )
  if (onSelect === null) return <div className="cluster-frame-head">{texts}</div>
  return (
    // nopan: 머리에서 끌어도 화면이 밀리지 않는다(블록과 같다)
    <div className="cluster-frame-top nopan">
      <button type="button" className="cluster-frame-head" aria-label={clusterHeadLabel(head, selected, regionName)} onClick={onSelect}>
        {texts}
      </button>
      {onEnter && <EnterButton regionName={regionName} className="cluster-frame-enter" onEnter={onEnter} />}
    </div>
  )
}
