import type { Kind } from '../sim/architecture'
import { KindButton } from './KindButton'
import './Palette.css'

type KindPickerProps = {
  id: string // ＋ 단추가 aria-controls 로 가리킨다
  kinds: readonly Kind[] // 고른 요소 뒤에 이을 수 있는 종류만
  onPick(kind: Kind): void
}

// ＋의 종류 판(SPEC-003 "놓으면서 잇는 ＋"): 이을 수 있는 종류만 담은 작은 목록. 놓기 줄과 같은 종류 단추를 세 줄로 놓는다.
// 자리(＋ 아래)와 닫기(Esc·다른 곳 누르기)는 놓는 쪽이 정한다
export function KindPicker({ id, kinds, onPick }: KindPickerProps) {
  return (
    <div id={id} className="kind-picker" role="group" aria-label="이어 놓을 종류">
      {kinds.map((kind) => (
        <KindButton key={kind} kind={kind} onClick={() => onPick(kind)} />
      ))}
    </div>
  )
}
