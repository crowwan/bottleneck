import { Fragment, useId } from 'react'
import './ShortcutList.css'

export type ShortcutRow = {
  label: string // 하는 일
  // 키 글자들. 안쪽은 같이 누르는 키(⌘ D), 바깥쪽은 어느 것이나 되는 것·짝(Delete · Backspace)
  keys: ReadonlyArray<readonly string[]>
}
export type ShortcutGroup = { title: string; rows: readonly ShortcutRow[] }

// 단축키 목록(SPEC-009): 묶음마다 제목과 줄(하는 일 + 키). 제목 있는 창(src/release/TitledDialog)의 몸이다.
// 무엇을 어떤 글자로 보일지(맥의 ⌘ · 그 밖의 Ctrl, 좁은 화면의 보기 묶음만)는 받는 값이 정한다.
// 목록은 점을 그리지 않는데, Safari 는 그런 목록을 목록으로 읽지 않아 role="list" 를 적어 둔다
export function ShortcutList({ groups }: { groups: readonly ShortcutGroup[] }) {
  return groups.map((group) => <Group key={group.title} {...group} />)
}

function Group({ title, rows }: ShortcutGroup) {
  const titleId = useId()
  return (
    <section className="shortcut-group" aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      <ul role="list">
        {rows.map(({ label, keys }) => (
          <li key={label}>
            {label} <Keys keys={keys} />
          </li>
        ))}
      </ul>
    </section>
  )
}

// 키 사이의 빈칸은 보이지 않지만(배치는 CSS 의 틈) 키가 한 낱말로 붙어 읽히지 않게 둔다
function Keys({ keys }: Pick<ShortcutRow, 'keys'>) {
  return (
    <span className="shortcut-keys">
      {keys.map((combo, index) => (
        <Fragment key={combo.join(' ')}>
          {index > 0 && ' · '}
          <span className="shortcut-combo">
            {combo.map((key, position) => (
              <Fragment key={key}>
                {position > 0 && ' '}
                <kbd className="shortcut-key">{key}</kbd>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  )
}
