import { useInsertTarget } from './InsertContext'
import { PointerNote } from './PointerNote'

// 끄는 것을 놓으면 끼워질 연결 위에 있는 동안의 안내 한 줄(SPEC-015 "끼워 넣기" 1). 끌고 있는 블록에 가려지지 않게 블록의 옆에 뜬다
export function InsertHint() {
  const target = useInsertTarget()
  return target && <PointerNote text={target.hint} anchor={target.held} />
}
