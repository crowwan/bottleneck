import { useEffect, useId, useRef } from 'react'
import { useTipHandlers } from './TipContext'
import { createTipController } from './tipController'

// 말의 설명은 앱에 하나만 뜬다(설정 패널과 클러스터 칸이 같이 쓴다). 캔버스의 것과는 대상이 달라 저장소를 따로 둔다
export const wordTips = createTipController()

// 말 하나를 설명 한 줄(WordTip)에 잇는다. 뜨고 따라오고 닫히는 규칙은 요소의 정보와 같다(useTipHandlers).
// - pointer: 말에 단다
// - focus: 포커스를 받는 것(칸, 또는 말 자신)을 감싸는 곳에 단다. anchor 를 단 네모 옆에 뜬다
export function useWordTip<Anchor extends Element>() {
  const id = useId()
  const anchor = useRef<Anchor>(null)
  const { handlers, describedBy } = useTipHandlers({ tips: wordTips, tipId: id }, id)

  // 떠 있는 채로 말이 화면에서 빠지면(Events 의 줄이 비워짐) 벗어났다는 알림이 오지 않는다. 남은 대상이 말줄임된 글자의 설명(CutTextTip)을 막지 않게 닫는다
  useEffect(
    () => () => {
      if (wordTips.getTarget()?.id === id) wordTips.clear()
    },
    [id],
  )

  const { onFocus, onBlur, ...pointer } = handlers
  return { id, anchor, pointer, focus: { onFocus, onBlur }, describedBy }
}
