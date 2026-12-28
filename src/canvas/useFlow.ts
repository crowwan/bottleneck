// 캔버스가 React Flow 에 넘기는 요소·연결. 그리는 모양(자리·이름·연결, sameLayout)이나 고른 것·고칠 수 있는지가
// 바뀔 때, 언어가 바뀔 때, 그리고 React Flow 가 블록의 크기를 새로 쟀을 때(sizes, 처음과 새 요소)만 새로 만든다. 트래픽·설정값만 바뀐 아키텍처는 앞에서 그린 아키텍처를 그대로 써서 같은 객체를 넘긴다
import { useMemo, useState } from 'react'
import { inLanguage } from '../language/language'
import { useLanguage } from '../language/useLanguage'
import type { Architecture } from '../sim/architecture'
import type { Selection } from './selection'
import { architectureToFlow, sameLayout, type BlockSizes, type Flow } from './toFlow'

// layout: 마지막으로 그린 아키텍처. 자리로 구하는 것(틀의 네모)이 트래픽·설정값의 바뀜에 다시 구해지지 않게 같이 돌려준다
export function useFlow(architecture: Architecture, editable: boolean, selection: Selection | null, sizes: BlockSizes): Flow & { layout: Architecture } {
  // 마지막으로 그린 아키텍처. 그리는 모양이 달라질 때만 바꾼다(앞 렌더의 값을 기억하는 React 의 방법)
  const [drawn, setDrawn] = useState(architecture)
  const layoutChanged = !sameLayout(drawn, architecture)
  if (layoutChanged) setDrawn(architecture)
  const layout = layoutChanged ? architecture : drawn

  // 연결의 읽히는 이름에 방식의 이름이 든다
  const language = useLanguage()

  return useMemo(() => ({ ...inLanguage(language, () => architectureToFlow(layout, { editable, selection, sizes })), layout }), [language, layout, editable, selection, sizes])
}
