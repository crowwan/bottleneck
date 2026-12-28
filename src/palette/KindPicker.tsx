import type { KeyboardEvent } from 'react'
import { paletteWords } from '../language/words/palette'
import type { Kind } from '../sim/architecture'
import { KindButton } from './KindButton'
import './Palette.css'

type KindPickerProps = {
  id: string // ＋ 단추가 aria-controls 로 가리킨다
  kinds: readonly Kind[] // 고른 요소 뒤에 이을 수 있는 종류만
  onPick(kind: Kind): void
}

// 판 안의 화살표 키: 세 칸씩 놓이므로 옆으로 한 칸, 위아래로 한 줄(세 칸). 끝에서 넘어가지 않는다
const COLUMNS = 3
const ARROW_STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }

// ＋의 종류 판(SPEC-003 "놓으면서 잇는 ＋"): 이을 수 있는 종류만 담은 작은 목록. 놓기 줄과 같은 종류 단추를 세 줄로 놓는다.
// 판 안은 화살표 키로 옮겨 다니고 Enter 로 누른다(단추 그대로). 자리(＋ 아래)와 닫기(Esc·다른 곳 누르기)는 놓는 쪽이 정한다
export function KindPicker({ id, kinds, onPick }: KindPickerProps) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const step = ARROW_STEPS[event.key]
    if (step === undefined) return
    // 화살표가 페이지를 밀지 않게
    event.preventDefault()
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
    const from = buttons.findIndex((button) => button === document.activeElement)
    const to = from + step
    if (from === -1 || to < 0 || to >= buttons.length) return
    buttons[to].focus()
  }

  return (
    <div id={id} className="kind-picker" role="group" aria-label={paletteWords().nextKinds} onKeyDown={onKeyDown}>
      {kinds.map((kind) => (
        <KindButton key={kind} kind={kind} onClick={() => onPick(kind)} />
      ))}
    </div>
  )
}
