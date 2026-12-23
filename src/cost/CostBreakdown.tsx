import { checkedText, EXCLUDED_TEXT, formatHourly, NO_COST_TEXT, totalText } from './costText'
import './Cost.css'

// 내역의 줄 하나에 그릴 값
export type CostRow = {
  readonly id: string
  readonly name: string // "DB", EKS 는 "EKS 클러스터"
  readonly product: string | null // "RDS 크게". 이름이 곧 제품이면(EKS 클러스터, 이름을 바꾸지 않은 ALB) null
  readonly hourly: number // 시간당 값(달러)
  readonly how: string // 어떻게 센 것인지(costText 의 …How)
}

type CostBreakdownProps = {
  id?: string // 비용 단추의 aria-controls 가 가리킨다
  rows: readonly CostRow[] // 값이 있는 요소, 그릴 차례대로
  hourly: number // 합. 비용 단추와 같은 값
  monthly: number
  checkedOn: string // 요금 표를 확인한 날짜(YYYY-MM-DD)
}

// 비용 단추 아래에 펼쳐지는 내역(SPEC-013 "내역"). 이름 메뉴와 같은 떠 있는 흰 면이다.
// 줄이 많으면 줄 목록만 스크롤하고 합과 덧붙이는 말은 늘 보인다. 고를 것이 없어 목록이 포커스를 받는다(키보드로 스크롤할 수 있게)
export function CostBreakdown({ id, rows, hourly, monthly, checkedOn }: CostBreakdownProps) {
  return (
    <div id={id} className="cost-breakdown" role="group" aria-label="비용 내역">
      {rows.length === 0 ? (
        <p className="cost-note">{NO_COST_TEXT}</p>
      ) : (
        // list-style 을 없앤 목록은 Safari 가 목록으로 읽지 않아 역할을 적는다
        <ul className="cost-rows" role="list" aria-label="요소마다의 비용" tabIndex={0}>
          {rows.map((row) => (
            <CostRowView key={row.id} row={row} share={hourly > 0 ? row.hourly / hourly : 0} />
          ))}
        </ul>
      )}
      <p className="cost-total">
        <span>합</span> <span>{totalText(hourly, monthly)}</span>
      </p>
      <p className="cost-note">{EXCLUDED_TEXT}</p>
      <p className="cost-note">{checkedText(checkedOn)}</p>
    </div>
  )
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
