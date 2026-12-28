import { memo } from 'react'
import { useLanguage } from '../language/useLanguage'
import { graphWords } from '../language/words/graph'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { axisRatio, percent } from './geometry'
import type { GraphAxis, OutageMark } from './graphData'
import { outageMarkGroups, type OutageMarkGroup } from './outagePlace'
import { outageMarkText } from './outageText'
import { pointerHandlers, type OnPointer } from './pointer'

type OutageMarksProps = { axis: GraphAxis; marks: readonly OutageMark[]; onPointer?: OnPointer }

// 장애의 세로선들(SPEC-020): 판정 · 다 넘어감 · 다시 건강함 · 다 돌아옴. 그래프(그림 하나라 안의 것은 읽히지 않는다) 밖, 같은 크기의 층에 둔다.
// 선 위에서도 그래프의 포인터 값이 이어지도록 자리를 그래프처럼 알린다. 지금 선만 움직일 때는 다시 그리지 않는다
export const OutageMarks = memo(function OutageMarks({ axis, marks, onPointer }: OutageMarksProps) {
  useLanguage() // memo 안이라 스스로 구독한다
  const groups = outageMarkGroups(marks, axis)
  if (groups.length === 0) return null
  return (
    <div className="graph-rows outage-marks" role="group" aria-label={graphWords().outageMarks} {...pointerHandlers(onPointer)}>
      {groups.map((group) => (
        <Mark key={group.at} axis={axis} group={group} />
      ))}
    </div>
  )
})

// 세로선 하나. 이름이 늘 보이지 않아, 틀의 글자(FrameWord)처럼 키보드로도 읽게 단추다. 뜨는 한 줄이 곧 이름이라 설명으로 또 잇지 않는다
function Mark({ axis, group: { at, marks } }: { axis: GraphAxis; group: OutageMarkGroup }) {
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  const text = outageMarkText(marks)
  return (
    <button ref={anchor} type="button" className="outage-mark" aria-label={text} style={{ left: percent(axisRatio(axis, at)) }} {...pointer} {...focus}>
      {describedBy && <WordTip id={id} hint={text} anchor={anchor} />}
    </button>
  )
}
