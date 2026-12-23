// 캔버스가 요소 모양(ElementNode)에 올리면 뜨는 정보의 대상 저장소와 뜬 것의 id 를 건넨다
import { createContext, useContext, useMemo, useSyncExternalStore, type FocusEvent, type PointerEvent } from 'react'
import type { TipController } from './tipController'

export type TipLink = {
  readonly tips: TipController
  readonly tipId: string // 뜬 것(role="tooltip")의 id. 떠 있는 블록이 aria-describedby 로 가리킨다
}

export const TipContext = createContext<TipLink | null>(null)

// 요소(또는 연결 선, SPEC-010) 하나를 올리면 뜨는 정보에 잇는다: 요소를 감싸는 곳에 달 처리기와, 그 요소의 것이 떠 있을 때의 aria-describedby
// - 마우스(펜): 들어오고 움직이면 포인터를 따라 뜨고, 벗어나면 사라진다
// - 누르기: 그 자리에 뜬다. 터치는 손가락을 떼도 남고 다른 곳을 누르면 사라진다(TipLayer)
// - 포커스: 블록 옆에 뜨고, 포커스가 나가면 사라진다. 앱이 넘긴 포커스(quietly 안에서 옮긴 것)로는 뜨지 않는다
export function useTipTrigger(elementId: string) {
  const link = useContext(TipContext)
  if (!link) throw new Error('요소 모양은 캔버스(TipContext) 안에서만 그린다')
  const trigger = useTipHandlers(link, elementId)
  return { ...trigger, quietly: link.tips.quietly }
}

// 뜨는 것 하나의 처리기. 캔버스 밖의 것(말의 설명, useWordTip)도 자기 저장소로 같은 규칙을 쓴다
export function useTipHandlers({ tips, tipId }: TipLink, elementId: string) {
  // 떠 있는 요소가 이 요소로 바뀌거나 이 요소에서 바뀔 때만 다시 그린다
  const shown = useSyncExternalStore(tips.subscribe, () => tips.getTarget()?.id === elementId)

  const handlers = useMemo(() => {
    function hover(event: PointerEvent<Element>): void {
      if (event.pointerType !== 'touch') tips.pointerAt(elementId, event.clientX, event.clientY)
    }
    return {
      onPointerEnter: hover,
      onPointerMove: hover,
      // 손가락을 떼도 벗어남이 온다. 터치로 뜬 것은 대상 저장소가 남겨 둔다(다른 곳을 누를 때까지)
      onPointerLeave() {
        tips.pointerLeave(elementId)
      },
      onPointerDown(event: PointerEvent<Element>) {
        tips.press(elementId, event.clientX, event.clientY, event.pointerType === 'touch' ? 'touch' : 'mouse')
      },
      onFocus(event: FocusEvent<Element>) {
        const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect()
        tips.focus(elementId, { left, top, right, bottom })
      },
      onBlur() {
        tips.blur(elementId)
      },
    }
  }, [tips, elementId])

  return { handlers, describedBy: shown ? tipId : undefined }
}
