import { costWords } from '../language/words/cost'
import { checkedText, formatHourly, totalText } from './costText'
import './Cost.css'

// 내역의 줄 하나에 그릴 값
export type CostRow = {
  readonly id: string
  readonly name: string // "DB", EKS 는 "EKS 클러스터"
  readonly product: string | null // "RDS 크게". 이름이 곧 제품이면(EKS 클러스터, 이름을 바꾸지 않은 ALB) null
  readonly hourly: number // 시간당 값(달러)
  readonly how: string // 어떻게 센 것인지(costText 의 …How)
}

// 리전 하나의 줄들(SPEC-018)
export type CostGroup = {
  readonly id: string
  readonly name: string | null // 묶음의 머리에 적는 리전의 이름. 리전이 하나면 null 이고 머리가 없다
  readonly hourly: number // 이 묶음의 합
  readonly rows: readonly CostRow[]
}

type CostBreakdownProps = {
  id?: string // 비용 단추의 aria-controls 가 가리킨다
  groups: readonly CostGroup[] // 값이 있는 요소, 그릴 차례대로. 값을 세는 요소가 없으면 비어 있다
  hourly: number // 합. 비용 단추와 같은 값
  monthly: number
  checkedOn: string // 요금 표를 확인한 날짜(YYYY-MM-DD)
}

// 비용 단추 아래에 펼쳐지는 내역(SPEC-013 "내역"). 이름 메뉴와 같은 떠 있는 흰 면이다.
// 줄이 많으면 줄 목록만 스크롤하고 합과 덧붙이는 말은 늘 보인다. 고를 것이 없어 목록이 포커스를 받는다(키보드로 스크롤할 수 있게).
// 리전이 둘 이상이면 줄이 리전마다 묶이고, 묶음의 머리에 리전의 이름과 그 합이 있다(SPEC-018)
export function CostBreakdown({ id, groups, hourly, monthly, checkedOn }: CostBreakdownProps) {
  const words = costWords()
  return (
    <div id={id} className="cost-breakdown" role="group" aria-label={words.breakdown}>
      {groups.length === 0 ? (
        <p className="cost-note">{words.noCost}</p>
      ) : (
        // list-style 을 없앤 목록은 Safari 가 목록으로 읽지 않아 역할을 적는다
        <ul className="cost-rows" role="list" aria-label={words.rows} tabIndex={0}>
          {groups.map((group) =>
            group.name === null ? (
              <CostRows key={group.id} rows={group.rows} total={hourly} />
            ) : (
              <li key={group.id} className="cost-region">
                <p className="cost-row-head">
                  <b>{group.name}</b> <span className="cost-row-price">{formatHourly(group.hourly)}</span>
                </p>
                <ul className="cost-region-rows" role="list" aria-label={words.rowsOf(group.name)}>
                  <CostRows rows={group.rows} total={hourly} />
                </ul>
              </li>
            ),
          )}
        </ul>
      )}
      <p className="cost-total">
        <span>{words.total}</span> <span>{totalText(hourly, monthly)}</span>
      </p>
      <p className="cost-note">{words.excluded}</p>
      <p className="cost-note">{checkedText(checkedOn)}</p>
    </div>
  )
}

// 줄들. total: 리전이 여럿이어도 모두의 합이다(막대끼리 견줄 수 있게)
function CostRows({ rows, total }: { rows: readonly CostRow[]; total: number }) {
  return rows.map((row) => <CostRowView key={row.id} row={row} share={total > 0 ? row.hourly / total : 0} />)
}

// share: 합에서 차지하는 몫(0~1). 막대는 장식이다(값은 글자가 말한다)
function CostRowView({ row, share }: { row: CostRow; share: number }) {
  return (
    <li className="cost-row">
      <p className="cost-row-head">
        <span>
          <b>{row.name}</b>
          {row.product !== null && <span className="cost-row-product"> {row.product}</span>}
        </span>{' '}
        <b className="cost-row-price">{formatHourly(row.hourly)}</b>
      </p>
      <span className="cost-share" aria-hidden="true">
        <span className="cost-share-fill" style={{ width: `${share * 100}%` }} />
      </span>
      <p className="cost-note">{row.how}</p>
    </li>
  )
}
