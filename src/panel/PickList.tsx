type PickListProps<Key extends string | number> = {
  label: string // 목록의 이름. 보이지 않는다
  rows: ReadonlyArray<{ readonly key: Key; readonly name: string; readonly value: string }>
  onPick(key: Key): void
}

// 카드 안에서 고르는 목록(SPEC-017): 줄 하나가 단추이고, 왼쪽에 이름 · 오른쪽에 지금 값. 누르면 그것이 골라진다
export function PickList<Key extends string | number>({ label, rows, onPick }: PickListProps<Key>) {
  return (
    <ul className="panel-picks" aria-label={label}>
      {rows.map(({ key, name, value }) => (
        <li key={key}>
          <button type="button" className="panel-pick" onClick={() => onPick(key)}>
            <span className="panel-pick-name">{name}</span> <span className="panel-pick-value">{value}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
