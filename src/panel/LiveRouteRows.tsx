import { useId, type MouseEvent } from 'react'
import { useDraft } from '../controls/useDraft'
import { routeAmountOf, routeRowsOf, type RouteRow } from '../display/routes'
import { panelWords } from '../language/words/panel'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture } from '../sim/architecture'
import { FieldAlert, FieldInput } from './fields'
import { accepted, type PanelActions } from './panelActions'
import { checkScreenText, rejectText, screenText } from './units'

type LiveRouteRowsProps = {
  loop: SimLoop
  architecture: Architecture // 정책에 딸린 값(고치면 바로 바뀐다)
  dnsId: string
  actions: PanelActions
}

// Route 53 의 카드의 리전마다의 줄(SPEC-019): 왼쪽에 리전의 이름과 그 아래 지금 가는 양(건강하지 않으면 건강함까지, SPEC-020), 오른쪽에 정책에 딸린 값(지연 / 가중치 칸과 비율 / 주인 줄에 "주", 예비인 줄에 "주로" 단추).
// 도는 계산을 읽는 것은 가는 양의 글자뿐이라, 글자가 바뀐 줄의 그 글자만 다시 그린다. 나가는 연결이 없으면 아무것도 그리지 않는다
export function LiveRouteRows({ loop, architecture, dnsId, actions }: LiveRouteRowsProps) {
  const rows = routeRowsOf(architecture, dnsId)
  if (rows.length === 0) return null
  return (
    <ul className="panel-routes" aria-label={panelWords().routes}>
      {rows.map(({ connection, name, value }) => (
        <li key={connection} tabIndex={-1}>
          <div className="panel-route">
            <span className="panel-route-region">{name}</span>
            <LiveAmount loop={loop} architecture={architecture} connectionId={connection} />
          </div>
          <RouteValueField connectionId={connection} name={name} value={value} actions={actions} />
        </li>
      ))}
    </ul>
  )
}

function LiveAmount({ loop, architecture, connectionId }: { loop: SimLoop; architecture: Architecture; connectionId: string }) {
  const amount = useSimValue(loop, (result) => routeAmountOf(architecture, result, connectionId))
  return <span className="panel-route-amount">{amount}</span>
}

function RouteValueField({ connectionId, name, value, actions }: { connectionId: string; name: string; value: RouteRow['value']; actions: PanelActions }) {
  switch (value.type) {
    case 'latency':
      return value.text && <span className="panel-route-latency">{value.text}</span>
    case 'weighted':
      return <WeightField connectionId={connectionId} name={name} weight={value.weight} share={value.share} actions={actions} />
    case 'failover':
      return value.primary ? <span>{panelWords().primary}</span> : <StandbyField connectionId={connectionId} name={name} actions={actions} />
  }
}

type WeightFieldProps = { connectionId: string; name: string; weight: number; share: string; actions: PanelActions }

// 가중치 칸과 그 비율. "가중치"는 바로 위의 정책 칸에 있어 줄마다 다시 적지 않는다(읽는 이름에는 있다)
function WeightField({ connectionId, name, weight, share, actions }: WeightFieldProps) {
  const alertId = useId()
  const text = useDraft(screenText(weight, null), (typed) => {
    const check = checkScreenText('weight', null, typed)
    if (!check.ok) return { ok: false, alert: check.alert }
    return accepted(actions.edit({ type: 'setWeight', id: connectionId, weight: check.value }), (reason) => rejectText(reason, 'weight', null))
  })
  return (
    <>
      <span className="panel-route-weight">
        <FieldInput {...text} className="panel-input-number" ariaLabel={panelWords().weightOf(name)} inputMode="decimal" describedBy={text.alert ? alertId : undefined} />
        <span className="panel-route-share">{share}</span>
      </span>
      <FieldAlert id={alertId} alert={text.alert} />
    </>
  )
}

// 예비인 줄: 단추가 곧 예비라는 표시라 "예비"를 따로 적지 않는다
function StandbyField({ connectionId, name, actions }: { connectionId: string; name: string; actions: PanelActions }) {
  // 누른 단추는 사라진다(그 줄이 주가 된다). 키보드의 자리를 잃지 않게 줄이 포커스를 받는다
  function makePrimary(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.closest('li')?.focus()
    actions.edit({ type: 'setPrimary', id: connectionId })
  }
  return (
    <button type="button" className="panel-button" aria-label={panelWords().makePrimaryOf(name)} onClick={makePrimary}>
      {panelWords().makePrimary}
    </button>
  )
}
