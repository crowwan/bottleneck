import '../canvas/Canvas.css'
import { ShortcutList } from '../controls/ShortcutList'
import { shortcutGroups } from '../controls/shortcuts'
import { ElementBlock } from '../element/ElementBlock'
import { getLanguage, otherLanguage, setLanguage } from '../language/language'
import { Palette } from '../palette/Palette'
import { ElementsPanel } from '../panel/ElementsPanel'
import type { Kind } from '../sim/architecture'
import { DialogSample } from './DialogSample'
import { Section } from './Section'

// 빠르게 고치기(SPEC-009)의 부품 견본: 종류 단추의 숫자와 ? 단추, 여럿을 고른 패널, 단축키 목록, 고르는 네모.
// 단축키 목록은 앱의 표(src/controls/shortcuts)를 그대로 그린다

const noop = () => undefined
const switchLanguage = () => setLanguage(otherLanguage(getLanguage()))

const TWO_KINDS: readonly Kind[] = ['compute', 'queue', 'compute']
const ALL_KINDS: readonly Kind[] = [
  'source', 'loadBalancer', 'loadBalancer', 'compute', 'compute', 'compute', 'compute', 'queue', 'cache', 'db', 'db', 'externalApi', 'dns',
]

export function QuickSections() {
  return (
    <>
      <Section title="종류 단추의 숫자와 ? 단추">
        <p className="catalog-caption">놓기 줄의 종류 단추 오른쪽 위에 1~8, 맨 아래에 ?, 그 위에 언어 단추(누르면 카탈로그의 글자가 바뀐다). 올리면 테두리가 진해지고, Tab 으로 포커스 링</p>
        <div className="catalog-floor catalog-edit">
          <div className="catalog-rail">
            <Palette onPick={noop} canUndo canRedo={false} onUndo={noop} onRedo={noop} showDigits onShowLearn={noop} onSwitchLanguage={switchLanguage} onShowShortcuts={noop} />
          </div>
        </div>
      </Section>

      <Section title="여럿을 고른 패널">
        <p className="catalog-caption">두 종류 / 여덟 종류(수가 감긴다). 종류의 차례는 놓기 줄 그대로</p>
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
          <ShortcutList groups={shortcutGroups({ mac: true, wide: true })} />
        </DialogSample>
        <p className="catalog-caption">그 밖(Ctrl)</p>
        <DialogSample title="단축키">
          <ShortcutList groups={shortcutGroups({ mac: false, wide: true })} />
        </DialogSample>
        <p className="catalog-caption">좁은 화면(폭 390 안팎): 보기 묶음만</p>
        <div className="catalog-narrow">
          <DialogSample title="단축키">
            <ShortcutList groups={shortcutGroups({ mac: true, wide: false })} />
          </DialogSample>
        </div>
      </Section>

      <Section title="고르는 네모">
        <p className="catalog-caption">Shift 를 누른 채 빈 곳에서 끄는 동안. 네모에 걸친 블록(고름)과 걸치지 않은 블록</p>
        <div className="catalog-floor catalog-blocks catalog-select-box">
          <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" selected />
          <ElementBlock kind="db" name="DB" state="warn" usage={0.82} primary="82%" selected />
          <ElementBlock kind="cache" name="캐시" state="ok" usage={0.3} primary="30%" />
          <div className="react-flow__selection" aria-hidden="true" />
        </div>
      </Section>
    </>
  )
}
