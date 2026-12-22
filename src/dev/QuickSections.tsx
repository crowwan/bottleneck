import '../canvas/Canvas.css'
import { ShortcutList, type ShortcutGroup } from '../controls/ShortcutList'
import { ElementBlock } from '../element/ElementBlock'
import { Palette } from '../palette/Palette'
import { ElementsPanel } from '../panel/ElementsPanel'
import type { Kind } from '../sim/architecture'
import { DialogSample } from './DialogSample'
import { Section } from './Section'

// 빠르게 고치기(SPEC-009)의 부품 견본: 종류 단추의 숫자와 ? 단추, 여럿을 고른 패널, 단축키 목록, 고르는 네모.
// 단축키는 스펙의 표를 옮긴 견본이다(앱의 표는 #184 의 src/controls/shortcuts)

const noop = () => undefined

const TWO_KINDS: readonly Kind[] = ['compute', 'queue', 'compute']
const ALL_KINDS: readonly Kind[] = [
  'source', 'loadBalancer', 'loadBalancer', 'compute', 'compute', 'compute', 'compute', 'queue', 'cache', 'db', 'db', 'externalApi',
]

const VIEW_GROUP: ShortcutGroup = {
  title: '보기',
  rows: [
    { label: '멈춤 · 이어 가기', keys: [['Space']] },
    { label: '처음부터', keys: [['R']] },
    { label: '빠르기 올리기 · 내리기', keys: [[']'], ['[']] },
    { label: '전체 보기', keys: [['F']] },
    { label: '그래프 접기 · 펼치기', keys: [['G']] },
    { label: '단축키 보기', keys: [['?']] },
  ],
}

function editGroup(command: string, redo: readonly string[]): ShortcutGroup {
  return {
    title: '고치기',
    rows: [
      { label: '이어 놓기(요소 하나를 고른 채)', keys: [['1~7']] },
      { label: '가운데에 놓기(고른 것이 없을 때)', keys: [['1~7']] },
      { label: '네모로 고르기', keys: [['Shift', '끌기']] },
      { label: '더하고 빼기', keys: [['Shift', '누르기']] },
      { label: '모두 고르기', keys: [[command, 'A']] },
      { label: '복제', keys: [[command, 'D']] },
      { label: '지우기', keys: [['Delete'], ['Backspace']] },
      { label: '옮기기', keys: [['←', '↑', '↓', '→']] },
      { label: '고른 것 풀기', keys: [['Esc']] },
      { label: '되돌리기 · 다시 하기', keys: [[command, 'Z'], redo] },
    ],
  }
}
const MAC = [editGroup('⌘', ['⇧', '⌘', 'Z']), VIEW_GROUP]
const OTHER = [editGroup('Ctrl', ['Ctrl', 'Shift', 'Z']), VIEW_GROUP]

export function QuickSections() {
  return (
    <>
      <Section title="종류 단추의 숫자와 ? 단추">
        <p className="catalog-caption">놓기 줄의 종류 단추 오른쪽 위에 1~7, 맨 아래에 ?. 올리면 테두리가 진해지고, Tab 으로 포커스 링</p>
        <div className="catalog-floor catalog-edit">
          <div className="catalog-rail">
            <Palette onPick={noop} canUndo canRedo={false} onUndo={noop} onRedo={noop} showDigits onShowShortcuts={noop} />
          </div>
        </div>
      </Section>

      <Section title="여럿을 고른 패널">
        <p className="catalog-caption">두 종류 / 일곱 종류(수가 감긴다). 종류의 차례는 놓기 줄 그대로</p>
        <div className="catalog-floor catalog-edit">
          {[TWO_KINDS, ALL_KINDS].map((kinds) => (
            <div key={kinds.length} className="catalog-panel-frame catalog-panel-low">
              <ElementsPanel kinds={kinds} onDuplicate={noop} onDelete={noop} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="단축키 목록">
        <p className="catalog-caption">맥(⌘)</p>
        <DialogSample title="단축키">
          <ShortcutList groups={MAC} />
        </DialogSample>
        <p className="catalog-caption">그 밖(Ctrl)</p>
        <DialogSample title="단축키">
          <ShortcutList groups={OTHER} />
        </DialogSample>
        <p className="catalog-caption">좁은 화면(폭 390 안팎): 보기 묶음만</p>
        <div className="catalog-narrow">
          <DialogSample title="단축키">
            <ShortcutList groups={[VIEW_GROUP]} />
          </DialogSample>
        </div>
      </Section>

      <Section title="고르는 네모">
        <p className="catalog-caption">Shift 를 누른 채 빈 곳에서 끄는 동안. 네모에 걸친 블록(고름)과 걸치지 않은 블록</p>
        <div className="catalog-floor catalog-blocks catalog-select-box">
          <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" secondary="68ms" selected />
          <ElementBlock kind="db" name="DB" state="warn" usage={0.82} primary="82%" secondary="초당 300" selected />
          <ElementBlock kind="cache" name="캐시" state="ok" usage={0.3} primary="30%" secondary="초당 900" />
          <div className="react-flow__selection" aria-hidden="true" />
        </div>
      </Section>
    </>
  )
}
