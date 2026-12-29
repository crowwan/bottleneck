import { useCallback, useEffect, useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type ReactNode, type Ref, type SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import type { Architecture, Kind, LoadShape, RegionCode, SimElement } from './sim/architecture'
import { deploymentsIn } from './sim/products'
import { regionLabelOf } from './display/regionNames'
import { validateArchitecture, type Problem } from './sim/validate'
import { createBlockStore } from './canvas/blockStore'
import { Canvas } from './canvas/Canvas'
import { CanvasButtons } from './canvas/CanvasButtons'
import { createTraceStore } from './canvas/traceStore'
import type { EditActions } from './canvas/EditContext'
import type { CanvasPlacement, DropPlace } from './canvas/placement'
import { inPlusMenu } from './canvas/inPlusMenu'
import { ProblemList } from './canvas/ProblemList'
import { pickedRegionOf } from './canvas/pickedRegion'
import { insertReasonText, placeAfterReasonText, placementText } from './canvas/problemText'
import {
  addElements,
  elementsSelection,
  existingSelection,
  isSameSelection,
  onlyElementId,
  selectedElementIds,
  toggleElement,
  type Selection,
} from './canvas/selection'
import { clusterArchitecturesOf, createShownClusterReader } from './display/shownCluster'
import { createCostStore } from './cost/costStore'
import { LiveCost } from './cost/LiveCost'
import { LiveRegionCost } from './cost/LiveRegionCost'
import { finishedNotice } from './controls/loadTest'
import { ShortcutsDialog, type ShortcutsDialogHandle } from './controls/ShortcutsDialog'
import { ControlsBar } from './controls/ControlsBar'
import { TimeControls } from './controls/TimeControls'
import { TrafficControl } from './controls/TrafficControl'
import { TrafficPart, type TrafficActions } from './controls/TrafficPart'
import { useSliderEnds } from './controls/useSliderEnds'
import { watchPointerHeld, type HistoryKey, type PointerHeld } from './controls/historyKeys'
import { shortcutOf, usesCommandKey, type DialogKind, type Overlay, type ShortcutAction, type OpenedPart } from './controls/shortcuts'
import { stepSpeed } from './controls/speeds'
import { sourcesOf, type TrafficSource } from './controls/traffic'
import { connectableKinds, endsOf, newElementName, type EditCommand } from './edit/commands'
import { canRedo, canUndo, createEditor, edit, endBatch, redo, undo, type Editor } from './edit/editor'
import { createEditorStore, type EditorStore } from './edit/editorStore'
import { isMisfit, snap } from './edit/fit'
import type { Spot } from './edit/footprint'
import { insertMoved, land, moveTo, nudge } from './edit/moves'
import { pickedClusterOf } from './cluster/clusterView'
import { LiveCluster } from './cluster/LiveCluster'
import { LiveClusterCounts } from './cluster/LiveClusterCounts'
import { createOverviewReader, pickedElementOf } from './graph/graphView'
import { createGraphHistory } from './graph/history'
import { GraphStrip } from './graph/GraphStrip'
import { LiveElementGraph } from './graph/LiveElementGraph'
import { LiveMiniGraph } from './graph/LiveMiniGraph'
import { LiveOverview } from './graph/LiveOverview'
import { createEventsStore } from './events/eventsStore'
import { useScreenWidth, type ScreenWidth } from './layout/wideScreen'
import { BarLegend } from './inside/BarLegend'
import type { InsideHandle } from './inside/InsideStage'
import { LiveInside } from './inside/LiveInside'
import { LivePodLegend } from './inside/PodLegend'
import { CLUSTER_PICK, pickOf, remainingPick, selectionOfPick, type InsidePick } from './inside/insidePick'
import { layerDuration } from './layout/layerMotion'
import { Sheet } from './layout/Sheet'
import { WideFrame } from './layout/WideFrame'
import { Elapsed, ElapsedOfTest } from './loop/Elapsed'
import type { EntryId } from './learn/entries'
import { LearnDialog, type LearnDialogHandle } from './learn/LearnDialog'
import { useLearn } from './learn/useLearn'
import { createGatedLoop } from './loop/gatedLoop'
import type { FrameSource, SimLoop, Visibility } from './loop/simLoop'
import { documentVisibility, useSimLoop, useSimValue } from './loop/useSimLoop'
import { DragLayer } from './palette/DragLayer'
import { Palette } from './palette/Palette'
import { usePaletteDrop } from './palette/usePaletteDrop'
import { NoticeLayer } from './notice/NoticeLayer'
import { createNoticeStore, type NoticeStore, type NoticeText } from './notice/noticeStore'
import { clusterNameOf } from './display/clusterHead'
import { DocPath } from './doc/DocPath'
import { ExampleRows } from './doc/ExampleRows'
import { FileInput, FileRows } from './doc/FileRows'
import { KeptRows } from './doc/KeptRows'
import { NameMenu } from './doc/NameMenu'
import { browserPageHide, browserStorage, useWorkspace, type PageHide } from './doc/useWorkspace'
import { BROWSER_TIMER, type Timer } from './timer'
import { isOpenUntouched, type WorkDocument } from './workspace/document'
import type { KeyValueStorage } from './workspace/storage'
import type { WorkspaceStore } from './workspace/workspaceStore'
import { releaseWords } from './language/words/release'
import { RELEASE_NOTES } from './release/notes'
import { APP_VERSION, versionLabel } from './release/version'
import { chooseLanguage } from './language/chosenLanguage'
import { CutTextTip } from './tip/CutTextTip'
import { getLanguage, otherLanguage } from './language/language'
import { useDocumentLanguage, useLanguage } from './language/useLanguage'
import { controlsWords } from './language/words/controls'
import { noticeWords } from './language/words/notice'
import { useNewVersion } from './release/useNewVersion'
import { VersionButton } from './release/VersionButton'
import { WhatsNewDialog } from './release/WhatsNewDialog'
import { LiveClusterGroup } from './panel/LiveClusterGroup'
import { LiveClusterLists } from './panel/LiveClusterLists'
import { LiveEventsGroup } from './panel/LiveEventsGroup'
import { LiveNodePanel } from './panel/LiveNodePanel'
import { LivePodCap } from './panel/LivePodCap'
import { LiveBadge, LiveNow } from './panel/LiveNow'
import { LiveRolloutButton } from './panel/LiveRolloutButton'
import { LiveRouteRows } from './panel/LiveRouteRows'
import { LiveOutageFailures } from './region/LiveOutageFailures'
import { createPanelActions } from './panel/panelActions'
import { SelectedPanel } from './panel/SelectedPanel'
import { createTipStore } from './tip/tipStore'
import { EVENTS_GROUP, useGroupFolds, type GroupFolds } from './panel/useGroupFolds'
import { Summary, SummaryPiece, SummaryPieceView } from './summary/Summary'
import './App.css'

type AppProps = {
  // 처음 문서. 넘기면 저장소를 읽지 않고 이것으로 연다(테스트가 특정·고장 낸 아키텍처로 시작한다).
  // 없으면 브라우저 저장소의 문서, 저장된 것이 없으면 예시 "큐로 나눈 비동기 작업"(SPEC-004 AC-4)
  initialDocument?: WorkDocument
  // 계산 고리의 프레임과 탭 가림, 화면 폭(760 이상인가). 테스트가 넣는다. 없으면 브라우저 것
  frames?: FrameSource
  visibility?: Visibility
  screenWidth?: ScreenWidth
  // 알림 한 줄의 저장소(SPEC-004). 테스트가 저장소를 직접 다룰 때 넣는다. 없으면 timer 로 만든다
  notices?: NoticeStore
  // 브라우저 저장소(없으면 localStorage, null 은 저장소가 없는 것), 타이머(저장을 미루는 0.5초와 알림의 4초), 페이지 닫힘. 테스트가 넣는다
  storage?: KeyValueStorage | null
  timer?: Timer
  pageHide?: PageHide
  // 앱의 버전. 테스트가 옛것·새것을 본 브라우저를 가르려고 넣는다. 없으면 package.json 의 것
  version?: string
  // 단축키가 ⌘ 인가 Ctrl 인가. 테스트가 둘 다 보려고 넣는다. 없으면 이 컴퓨터의 것
  mac?: boolean
}

// 첫 화면. 넓으면(760 이상) 캔버스가 창 전체이고 그 위에 조각 넷(문서 · 요약 · 놓기 · 조작), 고른 것의 카드, 그래프 판이 뜬다(SPEC-014, WideFrame).
// 좁으면 위 줄 · 캔버스 · 그래프 띠 · 조작 줄이 세로로 쌓인다(보기만). 검사를 통과하면 계산이 바로 돈다.
// 통과하지 못하면 캔버스 대신 문제 목록이 보인다. 돌 계산이 없으므로 카드와 그래프가 없고, 넓은 화면의 놓기와 조작은 꺼져 있다.
// 문서 쪽(작업 공간·저장)은 여기서 갖는다: 고친 아키텍처가 작업 공간에 반영되고 0.5초 뒤·탭 가림에 저장된다.
// 이름 메뉴(SPEC-004)로 다른 것을 열면 연 문서를 바꾸고 LiveView 를 연 횟수(key)로 다시 세운다 — 계산 0·고른 것 풂·
// 되돌리기 기록 비움·전체 보기 자리·슬라이더 끝이 한 번에 새로 된다. 멈춤·빠르기는 그대로라 여기서 갖는다
export function App({
  initialDocument,
  frames,
  visibility = documentVisibility,
  screenWidth,
  notices: givenNotices,
  storage,
  timer = BROWSER_TIMER,
  pageHide = browserPageHide,
  version = APP_VERSION,
  mac = usesCommandKey(navigator.platform),
}: AppProps) {
  // 알림은 다른 것을 열어 LiveView 를 다시 세워도 이어지도록 그 바깥에서 갖는다
  const [notices] = useState(() => givenNotices ?? createNoticeStore(timer))
  const [usedStorage] = useState(() => (storage === undefined ? browserStorage() : storage))
  const { workspace, unreadable } = useWorkspace({ initialDocument, storage: usedStorage, timer, notices, visibility, pageHide })
  // 연 문서(계산 고리·편집 상태·슬라이더 끝의 처음 값)와 연 횟수. 고치는 동안의 문서는 작업 공간에 있다
  const [opened, setOpened] = useState(() => ({ document: workspace.get().workspace.current, count: 0 }))
  const name = useSyncExternalStore(workspace.subscribe, () => workspace.get().workspace.current.name)
  const saveState = useSyncExternalStore(workspace.subscribe, () => workspace.get().saveState)
  const { wide, roomy, cornered } = useScreenWidth(screenWidth)
  const [running, setRunning] = useState(true)
  const [speed, setSpeed] = useState(1)
  // 지금 도는 계산 고리(문제 목록 화면이면 null). 다른 것을 열 때 끝나서 멈춘 것인지 묻는다
  const loop = useRef<SimLoop>(null)
  // 그래프 판(좁은 화면은 그래프 띠)의 펼침. 처음에는 접혀 있다(SPEC-014 "그래프": 캔버스를 가리지 않게). 저장하지 않는다
  const [graphOpen, setGraphOpen] = useState(false)
  const folds = useGroupFolds(usedStorage)
  // 위 줄이나 조각에서 펼친 것(이름 메뉴 · 비용 내역 · 트래픽 판). 한 번에 하나만 열린다
  const [openedPart, setOpenedPart] = useState<OpenedPart | null>(null)
  // 좁은 화면에는 트래픽 판이 없다. 열어 둔 채 좁아지면 닫는다(보이지 않는 판이 단축키를 막지 않게)
  if (!wide && openedPart === 'traffic') setOpenedPart(null)
  // 줄을 고른 뒤 포커스는 이름 단추로(닫힌 메뉴의 줄에 남지 않게). 다시 세운 위 줄의 단추에 주려고 그린 뒤에 준다
  const nameButton = useRef<HTMLButtonElement>(null)
  const [focusName, setFocusName] = useState(0)
  useEffect(() => {
    if (focusName > 0) nameButton.current?.focus()
  }, [focusName])
  // 줄을 고르면 메뉴를 닫고 포커스는 이름 단추로(다른 것 열기·파일 줄). 열지 못한 알림을 닫아도 이름 단추로(불러오기를 시작한 곳)
  const focusNameButton = useCallback(() => setFocusName((count) => count + 1), [])
  const closeMenu = useCallback(() => {
    setOpenedPart(null)
    focusNameButton()
  }, [focusNameButton])
  // "파일 불러오기"가 누르는 숨긴 파일 입력. 메뉴가 닫혀도 남게 메뉴 밖에 둔다
  const fileInput = useRef<HTMLInputElement>(null)

  // 다른 것 열기의 같은 길(SPEC-004): 메뉴를 닫고 포커스를 이름 단추로 보낸 뒤 작업 공간을 바꾼다(change).
  // change 의 답은 방금 것 칸에 넣었는가, 아무것도 열지 않았으면 null. 열었으면 연 문서로 LiveView 를 다시 세우고 알림 한 줄.
  // 작업 공간의 지금 문서는 편집 상태의 최신 아키텍처를 늘 받아 두고 있어(LiveView 가 구독) 고치던 것이 온전히 방금 것 칸에 들어간다
  const openWith = useCallback(
    (change: () => boolean | null) => {
      closeMenu()
      const kept = change()
      if (kept === null) return
      // 멈춤은 그대로 잇되, 시험이 끝나 멈춘 것은 사람이 멈춘 것이 아니라서 연 문서는 돈다(SPEC-005 "모양이 끝나면")
      if (loop.current?.isFinished()) setRunning(true)
      const document = workspace.get().workspace.current
      setOpened((current) => ({ document, count: current.count + 1 }))
      // 손대지 않은 예시는 떠 있는 동안 언어를 바꾸면 이름도 바뀐다
      const nameNow = (): string => {
        const { current } = workspace.get().workspace
        return current.modified ? document.name : current.name
      }
      notices.show(() => openedNotice(nameNow(), kept))
    },
    [closeMenu, workspace, notices],
  )
  // 예시·빈 캔버스·파일. 지금 열린 손대지 않은 그 문서면 메뉴만 닫는다(AC-30)
  const openDocument = useCallback(
    (next: WorkDocument) => openWith(() => (isOpenUntouched(workspace.get().workspace.current, next) ? null : workspace.open(next))),
    [openWith, workspace],
  )
  // 방금 것 되살리기(되살린 문서는 고친 것, 지금 문서가 고친 것이면 둘이 자리를 바꾼다)
  const restoreKept = useCallback(() => openWith(workspace.restore), [openWith, workspace])

  // 지금 떠 있는 창(없으면 null)
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const showWhatsNew = useCallback(() => setDialog('whatsNew'), [])
  // 새 버전 알림과 본 버전. 저장된 것을 읽지 못했다는 알림이 먼저다(SPEC-007 AC-20)
  const whatsNew = useNewVersion({ storage: usedStorage, version, notices, held: unreadable, onOpen: showWhatsNew })
  // 닫으면 포커스는 버전 단추로(알림의 "보기"로 열었어도, 누른 단추에 포커스를 주지 않는 브라우저에서도)
  const versionButton = useRef<HTMLButtonElement>(null)
  const closeWhatsNew = useCallback(() => {
    setDialog(null)
    versionButton.current?.focus()
  }, [])
  // 단축키 목록(SPEC-009). 닫힌 뒤의 포커스는 창이 열기 전 자리로 돌려준다(ShortcutsDialog)
  const shortcutsDialog = useRef<ShortcutsDialogHandle>(null)
  const closeShortcuts = useCallback(() => setDialog(null), [])
  function toggleShortcuts(): void {
    if (dialog === 'shortcuts') shortcutsDialog.current?.close()
    else setDialog('shortcuts')
  }

  // 알아보기 창(SPEC-011)이 여는 항목. 닫힌 뒤의 포커스는 단축키 목록처럼 창이 돌려준다
  const learn = useLearn(useCallback(() => setDialog('learn'), []))
  const learnDialog = useRef<LearnDialogHandle>(null)
  const closeLearn = useCallback(() => setDialog(null), [])
  function toggleLearn(): void {
    if (dialog === 'learn') learnDialog.current?.close()
    else learn.open()
  }

  // 언어(SPEC-021). 여기서 구독해 아래를 모두 다시 그린다
  const language = useLanguage()
  useDocumentLanguage(language)
  const switchLanguage = () => chooseLanguage(otherLanguage(language), usedStorage)

  const docParts = (
    <>
      <h1>bottleneck</h1>
      <VersionButton
        ref={versionButton}
        text={versionLabel(version)}
        name={`${releaseWords().title}, ${versionLabel(version)}`}
        onOpen={whatsNew.open}
      />
      <NameMenu name={name} saveState={saveState} onRename={workspace.rename} open={openedPart === 'nameMenu'} onOpenChange={(open) => setOpenedPart(open ? 'nameMenu' : null)} buttonRef={nameButton}>
        <KeptRows workspace={workspace} onRestore={restoreKept} />
        <ExampleRows workspace={workspace} canPlace={wide} onOpen={openDocument} />
        <FileRows workspace={workspace} onChoose={() => fileInput.current?.click()} onDone={closeMenu} />
      </NameMenu>
    </>
  )
  const { architecture } = opened.document
  const problems = validateArchitecture(architecture)

  return (
    <>
      {problems.length > 0 ? (
        <ProblemView docParts={docParts} problems={problems} speed={speed} wide={wide} roomy={roomy} onToggleShortcuts={toggleShortcuts} onToggleLearn={toggleLearn} onSwitchLanguage={switchLanguage} />
      ) : (
        <LiveView
          key={opened.count}
          loopRef={loop}
          initial={architecture}
          docParts={docParts}
          name={name}
          nameButton={nameButton}
          workspace={workspace}
          frames={frames}
          visibility={visibility}
          timer={timer}
          wide={wide}
          roomy={roomy}
          cornered={cornered}
          notices={notices}
          onNoticeClosed={focusNameButton}
          running={running}
          onRunningChange={setRunning}
          speed={speed}
          onSpeedChange={setSpeed}
          graphOpen={graphOpen}
          onGraphToggle={() => setGraphOpen((open) => !open)}
          folds={folds}
          mac={mac}
          overlay={dialog ?? openedPart}
          costOpen={openedPart === 'cost'}
          onCostOpenChange={(open) => setOpenedPart(open ? 'cost' : null)}
          trafficOpen={openedPart === 'traffic'}
          onTrafficOpenChange={(open) => setOpenedPart(open ? 'traffic' : null)}
          onToggleShortcuts={toggleShortcuts}
          onToggleLearn={toggleLearn}
          onLearnEntry={learn.openAt}
          onSwitchLanguage={switchLanguage}
        />
      )}
      {/* 틀 밖에 둔다: 파일을 고르는 동안 화면이 넓어지거나 좁아져 틀이 바뀌어도 고른 파일을 받는다 */}
      <FileInput ref={fileInput} onOpen={openDocument} notices={notices} />
      {dialog === 'whatsNew' && <WhatsNewDialog notes={RELEASE_NOTES} seen={whatsNew.seenAtOpen} onClose={closeWhatsNew} />}
      {dialog === 'shortcuts' && <ShortcutsDialog ref={shortcutsDialog} mac={mac} wide={wide} onClose={closeShortcuts} />}
      {dialog === 'learn' && <LearnDialog ref={learnDialog} entryId={learn.entryId} onSelect={learn.select} wide={wide} onClose={closeLearn} />}
      <CutTextTip />
    </>
  )
}

// 고른 동안에만 있는 것(카드 · 고른 블록의 ＋)에 포커스가 있는가. 고른 것을 풀면 같이 사라진다
function holdsFocusOfSelected(): boolean {
  const active = document.activeElement
  return active !== null && (active.closest('.card') !== null || inPlusMenu({ target: active }))
}

// 고른 블록에 포커스가 있는가. 블록은 고른 것을 풀어도 남지만 요소가 없어지면 사라진다
function isOnSelectedBlock(): boolean {
  const active = document.activeElement
  return active !== null && active.closest('.react-flow__node.selected') !== null
}

type ProblemViewProps = {
  docParts: ReactNode
  problems: readonly Problem[]
  speed: number
  wide: boolean
  roomy: boolean
  onToggleShortcuts(): void
  onToggleLearn(): void
  onSwitchLanguage(): void
}

// 검사를 통과하지 못한 아키텍처의 화면. 넓으면 조각 넷은 그대로이고 캔버스 자리에 문제 목록이 온다(SPEC-014).
// 돌 계산이 없어 요약에는 값이 없고 놓기와 조작의 단추는 꺼져 있다. 이름 메뉴로 다른 것을 열면 돌아온다. 좁으면 위 줄과 문제 목록, 그 아래 언어 단추뿐이다
function ProblemView({ docParts, problems, speed, wide, roomy, onToggleShortcuts, onToggleLearn, onSwitchLanguage }: ProblemViewProps) {
  if (!wide) {
    return (
      <div className="app">
        <AppTop>{docParts}</AppTop>
        <ProblemList problems={problems} />
        <div className="app-problem-tools">
          <CanvasButtons onSwitchLanguage={onSwitchLanguage} />
        </div>
      </div>
    )
  }
  return (
    <WideFrame
      doc={docParts}
      summary={<SummaryPieceView values={null} brief={!roomy} />}
      palette={<Palette canUndo={false} canRedo={false} onUndo={ignore} onRedo={ignore} showDigits onShowLearn={onToggleLearn} onSwitchLanguage={onSwitchLanguage} onShowShortcuts={onToggleShortcuts} />}
      controls={
        <fieldset className="controls-off" disabled>
          <ControlsBar running={false} finished={false} onRunningChange={ignore} onReset={ignore} speed={speed} onSpeedChange={ignore}>
            <button type="button" className="control-button">
              {controlsWords().shapeAndDuration}
            </button>
          </ControlsBar>
        </fieldset>
      }
    >
      <ProblemList problems={problems} />
    </WideFrame>
  )
}

// 꺼진 단추의 처리기
function ignore(): void {}

// 좁은 화면의 위 줄: 왼쪽에 앱 이름과 버전 단추·이름 단추, 오른쪽에 비용 단추, 아래로 감긴 요약
function AppTop({ children }: { children: ReactNode }) {
  return <header className="app-top">{children}</header>
}

// 클러스터 안으로 들어간 길. 나올 때 포커스가 돌아갈 곳을 정한다
type EnteredBy = 'frame' | 'card' | 'key'

type LiveViewProps = {
  // 이 화면의 계산 고리를 App 에 내준다
  loopRef: Ref<SimLoop>
  initial: Architecture
  // 앱 이름과 버전 단추, 이름 단추·이름 메뉴(App 이 만든다)
  docParts: ReactNode
  // 클러스터 안에서는 docParts 대신 앱 이름과 경로(DocPath)만 둔다: 버전까지 두면 문서 조각(360)에서 문서 이름이 잘린다(SPEC-017). nameButton 은 이름 단추의 자리를 대신해 포커스를 받는다
  name: string
  nameButton: Ref<HTMLButtonElement>
  // 고친 아키텍처를 받는 작업 공간(저절로 저장)
  workspace: WorkspaceStore
  frames?: FrameSource
  visibility?: Visibility
  timer: Timer // 바꾼 흔적의 6초
  wide: boolean
  roomy: boolean // 폭이 1024 이상인가(wideScreen.ts). 아니면 요약에 답만 있고 조작 조각에 슬라이더가 없다
  cornered: boolean // "전체 보기"와 "정리"가 왼쪽 아래 구석에 드는 폭인가(wideScreen.ts)
  // 알림을 올리는 길: 이 안의 다른 곳(저장·파일)이 notices.show(...)·showUntilClosed(...) 를 부른다
  notices: NoticeStore
  // 열지 못한 알림을 닫은 뒤(닫기 단추가 사라져 포커스가 문서로 떨어지지 않게 받는 쪽이 포커스를 옮긴다)
  onNoticeClosed(): void
  // 멈춤·빠르기. 다른 것을 열어 다시 세워도 그대로라 App 이 갖는다. 고리가 스스로 멈춘 것(부하 테스트의 끝)도 onRunningChange 로 온다
  running: boolean
  onRunningChange(running: boolean): void
  speed: number
  onSpeedChange(speed: number): void
  // 그래프 판(좁은 화면은 그래프 띠)의 펼침. 다른 것을 열어도 그대로라 App 이 갖는다
  graphOpen: boolean
  onGraphToggle(): void
  // 카드에서 펼친 묶음. 다른 것을 열어도 그대로라 App 이 갖는다
  folds: GroupFolds
  // 앱 위에 떠 있는 것(이름 메뉴·비용 내역·트래픽 판·창). 떠 있는 동안 어떤 단축키를 받는지는 표가 정한다(계산은 그대로 돈다)
  overlay: Overlay | null
  // 비용 내역의 펼침. 이름 메뉴와 하나만 열리게 App 이 갖는다
  costOpen: boolean
  onCostOpenChange(open: boolean): void
  // 트래픽 판의 펼침(넓은 화면). 비용 내역과 같다
  trafficOpen: boolean
  onTrafficOpenChange(open: boolean): void
  mac: boolean // 단축키가 ⌘ 인가 Ctrl 인가
  // 단축키 목록 창을 연다. 떠 있으면 닫는다("?" 키, 놓기 줄의 ? 단추)
  onToggleShortcuts(): void
  // 알아보기 창을 마지막에 본 항목으로 연다. 떠 있으면 닫는다(I 키, 놓기 줄의 단추, 좁은 화면은 캔버스의 단추)
  onToggleLearn(): void
  // 알아보기 창을 그 항목으로 연다(카드의 "더 보기"와 방식 옆 단추)
  onLearnEntry(id: EntryId): void
  // 언어 단추(놓기 조각, 좁은 화면은 캔버스의 단추 줄). 없으면 단추가 없다
  onSwitchLanguage(): void
}

// 검사를 통과한 아키텍처를 계산 고리에 올려 화면의 부품(요약·캔버스·그래프·조작)에 잇는다.
// 고치는 중인 아키텍처는 편집 상태(Editor, 되돌리기 기록)의 present 다. 옮기기·트래픽 바꾸기 모두 명령으로 고치고,
// 편집 상태 저장소가 화면에 알리기 전에 고리에 넘긴다(다음 걸음부터 새 값, 대기열과 시각은 이어진다).
// 고른 것(요소 여럿, 연결 하나, 클러스터 또는 리전)도 여기서 갖는다. 좁은 화면(760 미만)은 놓기 줄·카드 없이 보기만 한다
function LiveView({ loopRef, initial, docParts, name, nameButton, workspace, frames, visibility, timer, wide, roomy, cornered, notices, onNoticeClosed, running, onRunningChange, speed, onSpeedChange, graphOpen, onGraphToggle, folds, overlay, costOpen, onCostOpenChange, trafficOpen, onTrafficOpenChange, mac, onToggleShortcuts, onToggleLearn, onLearnEntry, onSwitchLanguage }: LiveViewProps) {
  // 고리는 처음 아키텍처로 만들고, 그 뒤의 아키텍처는 편집 상태 저장소가 넘긴다
  const loop = useSimLoop(initial, { frames, visibility, speed, running, onRunningChange })
  useImperativeHandle(loopRef, () => loop, [loop])
  // 그래프의 기록. 화면(useSyncExternalStore)보다 먼저 고리를 구독해, 화면이 걸음을 알 때는 점이 이미 들어 있다
  const [history] = useState(() => createGraphHistory(loop))
  // 클러스터마다 쌓이는 Events(SPEC-023). 고리와 함께 만들어 다른 것을 열면 비고, 고른 것이 없는 동안에도 쌓인다
  const [events] = useState(() => createEventsStore(loop))
  // 시험 전체의 그릴 값. 작은 그래프와 그래프 판(좁은 화면은 그래프 띠)이 같이 쓴다
  const [readOverview] = useState(() => createOverviewReader(history))
  const graphSheetId = useId()
  // 위 줄의 비용. 고리에 새 아키텍처를 넘긴 뒤에 알려야 그 아키텍처로 센다
  const [costs] = useState(() => createCostStore(loop))
  // 바꾼 흔적(SPEC-015). 고리에 넘기기 전의 결과와 견주므로 먼저 부른다
  const [traces] = useState(() => createTraceStore(loop, timer))
  const [editorStore] = useState(() => {
    const store = createEditorStore(createEditor(initial), (next) => {
      traces.changing()
      loop.setArchitecture(next)
      history.setArchitecture(next)
      costs.setArchitecture(next)
    })
    store.subscribe(() => traces.edited(store.get()))
    return store
  })
  const editor = useSyncExternalStore(editorStore.subscribe, editorStore.get)
  const architecture = editor.present
  // 부하 테스트가 끝나서 멈췄는가. 끝난 순간 알림 한 줄(SPEC-005 "모양이 끝나면")
  const finished = useSyncExternalStore(loop.subscribe, loop.isFinished)
  useEffect(() => {
    if (finished) {
      const { duration } = loop.getArchitecture()
      notices.show(() => finishedNotice(duration))
    }
  }, [finished, loop, notices])
  // 편집 상태의 지금 아키텍처를 작업 공간에 넘긴다(같은 객체면 아무 일도 없다 — 고친 것 표시·저장은 작업 공간이 정한다)
  useEffect(() => editorStore.subscribe(() => workspace.changeArchitecture(editorStore.get().present)), [editorStore, workspace])
  const [selection, setSelection] = useState<Selection | null>(null)
  // 층(SPEC-017): 들어가 있는 클러스터의 리전(id, SPEC-018)이고 null 이면 바깥(구성도)이다. 다른 문서를 열면 이 화면을 다시 세우므로 늘 바깥에서 시작하고, 저장하지 않는다
  const [insideRegion, setInsideRegion] = useState<string | null>(null)
  const inside = insideRegion !== null
  // 좁은 화면에서는 고르지 않는다. 좁아지면 고른 것을 푼다(다시 넓혀도 앞의 것이 되살아나지 않게).
  // 고른 것이 아키텍처에서 없어지면(되돌리기·다시 하기) 남은 것만 고른 채다. 되살아난 요소는 고르지 않는다
  const remaining = wide ? existingSelection(architecture, selection) : null
  if (remaining !== selection) setSelection(remaining)
  // 좁은 화면에는 안이 없고, 그 리전에 Deployment 가 하나도 없으면 들어갈 곳이 없다. 다시 넓히거나 되살아나도 바깥이다
  if (insideRegion !== null && (!wide || deploymentsIn(architecture, insideRegion).length === 0)) setInsideRegion(null)
  // 안에서 고른 것은 따로 갖는다: 바깥에서 고른 것은 들어가기 전 그대로 남는다. 안에서는 늘 Deployment 하나 · 노드 하나 · 클러스터 가운데 하나를 고른 채다
  const [insidePick, setInsidePick] = useState<InsidePick>(CLUSTER_PICK)
  // 고른 노드가 사라지면(줄어들거나 처음부터) 클러스터다. 같은 번호의 노드가 다시 떠도 되살리지 않는다
  const [readShownCluster] = useState(createShownClusterReader)
  const pickedNode = inside && insidePick.type === 'node' ? insidePick.number : null
  const nodeGone = useSimValue(loop, (result) => insideRegion !== null && pickedNode !== null && !readShownCluster(null, clusterArchitecturesOf(loop, insideRegion), result)?.cluster.nodes.some(({ number }) => number === pickedNode))
  const insideOutage = useSimValue(loop, ({ outages }) => insideRegion !== null && outages.has(insideRegion)) // 들어가 있는 리전이 장애 중인가(SPEC-020)
  if (nodeGone) setInsidePick(CLUSTER_PICK)
  const shownPick = insideRegion === null ? insidePick : remainingPick(architecture, insidePick, insideRegion)
  const shownSelection = insideRegion === null ? selection : selectionOfPick(shownPick, insideRegion)
  // 카드에 그래프를 그릴 고른 요소. 여럿을 고른 동안은 없다. 카드의 클러스터 묶음도 이것을 따른다
  const pickedId = onlyElementId(shownSelection)
  const picked = pickedElementOf(architecture, pickedId)
  // 클러스터 칸(SPEC-010): 넓은 화면은 Deployment 하나나 클러스터를 고른 카드의 묶음 안(SPEC-014), 좁은 화면은 고르기가 없어 Deployment 가 있는 리전마다 그래프 띠 안
  const clusterPicked = shownSelection?.type === 'cluster'
  const pickedRegion = shownSelection?.type === 'region' ? shownSelection.id : null
  const pickedDeployment = pickedClusterOf(picked)
  // 카드가 보일 클러스터의 리전: 고른 클러스터의 것이거나 고른 Deployment 가 든 곳. 둘 다 아니면 null
  const clusterRegion = shownSelection?.type === 'cluster' ? shownSelection.region : (pickedDeployment?.region ?? null)
  // 카드의 지금 값과 배지. 캔버스의 블록 · 올리면 뜨는 정보와 같은 규칙으로 읽는다
  const [blocks] = useState(() => createBlockStore(loop))
  const [tips] = useState(() => createTipStore(loop, blocks))
  const canvas = useRef<CanvasPlacement>(null)
  // 바깥 캔버스가 읽는 고리. 안에 있는 동안에는 걸음을 알리지 않아 덮인 캔버스가 다시 그려지지 않는다
  const [canvasLoop] = useState(() => createGatedLoop(loop))
  useLayoutEffect(() => canvasLoop.setOpen(!inside), [canvasLoop, inside])
  const insideView = useRef<InsideHandle>(null)
  // 나오는 움직임 동안 안쪽 그림이 남아 있는 리전(id). 층은 이미 바깥이다
  const [leavingRegion, setLeavingRegion] = useState<string | null>(null)
  const enteredBy = useRef<EnteredBy>('key')
  const cardEnter = useRef<HTMLButtonElement>(null)
  // 새로 생기거나 맞는 자리로 옮겨 놓인 요소가 보이는 곳을 벗어났으면 화면이 따라간다(SPEC-009 AC-39·AC-40, SPEC-016). 놓은 자리에 그대로 놓인 것과 되돌리기에는 쓰지 않는다
  const revealCreated = useCallback(
    (ids: readonly string[]) => canvas.current?.reveal(editorStore.get().present.elements.filter(({ id }) => ids.includes(id))),
    [editorStore],
  )
  // 놓거나 끼울 수 없다는 알림. 다음에 놓이면 이미 틀린 말이라 거둔다
  const refusal = useRef<(() => void) | null>(null)
  function refuse(text: NoticeText): void {
    refusal.current = notices.show(text)
  }
  const withdrawRefusal = useCallback(() => {
    refusal.current?.()
    refusal.current = null
  }, [])
  // 알림에 드는 요소의 이름은 읽을 때 찾는다: 손대지 않은 예시는 언어를 바꾸면 이름도 바뀐다
  const named = ({ id, name: before }: SimElement) => ({ name: editorStore.get().present.elements.find((element) => element.id === id)?.name ?? before })
  const editActions = useMemo((): EditActions => {
    const actions = createEditActions(editorStore, setSelection)
    return {
      ...actions,
      addConnected(from, kind) {
        const created = actions.addConnected(from, kind)
        if (created === null) return null
        withdrawRefusal()
        revealCreated([created])
        return created
      },
      insertMoved(id, connection) {
        actions.insertMoved(id, connection)
        withdrawRefusal()
        revealCreated([id])
      },
      land(ids) {
        const { editor: landed, landing } = land(editorStore.get(), ids)
        editorStore.update(() => landed)
        if (landing === 'moved') revealCreated(ids)
        if (landing === 'returned') notices.show(() => placementText('returned'))
        if (landing === 'taken') notices.show(() => placementText('taken'))
      },
      moveBy(ids, dx, dy) {
        const { editor: moved, blocked } = nudge(editorStore.get(), ids, dx, dy)
        editorStore.update(() => moved)
        if (blocked) notices.show(() => placementText('blocked'))
      },
    }
  }, [editorStore, revealCreated, notices, withdrawRefusal])
  // 놓는 명령을 하고 새 요소를 고른다. 명령이 정한 자리가 화면 밖이면 따라간다(dropped: 포인터로 놓은 자리에 그대로 놓였으면 따라가지 않는다).
  // 새 요소 id(받지 않았으면 null)
  const placeBy = useCallback(
    (command: EditCommand, dropped?: Spot): string | null => {
      const result = edit(editorStore.get(), command, getLanguage())
      if (!result.ok || result.created.elementId === null) return null
      editorStore.update(() => result.editor)
      setSelection(elementsSelection([result.created.elementId]))
      withdrawRefusal()
      const placed = result.editor.present.elements.find(({ id }) => id === result.created.elementId)
      const stayed = dropped !== undefined && placed?.x === snap(dropped.x) && placed.y === snap(dropped.y)
      if (!stayed) revealCreated([result.created.elementId])
      return result.created.elementId
    },
    [editorStore, revealCreated, withdrawRefusal],
  )
  // 연결의 앞뒤 사이에 끼운다(SPEC-015): 놓기 줄에서 끌어다 놓기, 연결을 고른 채 숫자 키
  const insertInto = useCallback((kind: Kind, connection: string) => placeBy({ type: 'insertElement', connection, element: { kind } }), [placeBy])
  // 놓기 줄에서 끌어다 놓기: 놓은 자리에. 틀이 어긋나면 명령이 맞는 자리로 옮긴다(SPEC-016)
  const placeDropped = useCallback(
    (kind: Kind, place: DropPlace): void => {
      if ('connection' in place) insertInto(kind, place.connection)
      else placeBy({ type: 'addElement', kind, ...place.spot }, place.spot)
    },
    [placeBy, insertInto],
  )
  // 놓기 줄을 누르기·고른 것 없이 숫자 키: 고른 것의 리전(SPEC-018)에서 제 틀의 블록들 곁에(SPEC-016). 빈 캔버스면 보이는 곳의 가운데에
  const placeAtHome = useCallback(
    (kind: Kind): string | null => {
      const spot = canvas.current?.centerSpot()
      return spot ? placeBy({ type: 'addAtHome', kind, ...spot, region: pickedRegionOf(editorStore.get().present, selection) ?? undefined }) : null
    },
    [editorStore, placeBy, selection],
  )
  // 모든 블록을 구성도 모양으로 놓고 다 보이게 맞춘다(SPEC-016 "정리"). 이미 그 모양이면 되돌리기에 쌓이지 않는다
  const tidy = useCallback(() => {
    if (isMisfit(editorStore.get().present)) workspace.declineTidy() // 한 번 정리한 문서에는 되돌리거나 끄는 사이에 어긋나도 다시 권하지 않는다
    // 새 자리가 그려진 뒤에 맞춘다
    flushSync(() => editorStore.update(applying({ type: 'tidy' })))
    canvas.current?.fitView()
  }, [editorStore, workspace])
  // 전에 저장한 문서는 자리를 고치지 않고 연다. 틀이 어긋나 있으면 정리를 권한다. 다른 알림이 떠 있으면 그것이 사라진 뒤에 뜨고,
  // 사람이 닫으면 그 문서에서는 다시 뜨지 않는다. 고치다가 어긋난 것(제품 바꾸기)은 알리지 않는다.
  // 클러스터 안에는 정리가 없으므로 들어가면 거두고, 나오면 다시 뜬다
  const [openedMisfit] = useState(() => isMisfit(initial))
  const tidyDeclined = useSyncExternalStore(workspace.subscribe, () => workspace.get().workspace.current.tidyDeclined === true)
  const asksTidy = useMemo(() => openedMisfit && !tidyDeclined && !inside && isMisfit(architecture), [openedMisfit, tidyDeclined, inside, architecture])
  useEffect(() => {
    if (!asksTidy) return
    let withdraw: (() => void) | null = null
    function ask(): void {
      if (notices.get() === null) withdraw = notices.showWithAction(() => placementText('misfit'), { label: () => placementText('tidy'), run: tidy }, workspace.declineTidy)
    }
    const stop = notices.subscribe(ask)
    ask()
    return () => {
      stop()
      withdraw?.()
    }
  }, [asksTidy, notices, tidy, workspace])
  const palette = usePaletteDrop(canvas, placeAtHome, placeDropped)
  const panelActions = useMemo(() => createPanelActions(editorStore), [editorStore])
  const sources = sourcesOf(architecture)
  const sliderEnds = useSliderEnds(sources)
  // 트래픽: 숫자 칸과 모양은 한 단계, 슬라이더(끌기 한 번·화살표 키를 잇달아)는 놓거나 떠날 때 한 단계. 카드의 슬라이더와 같은 길이다
  const trafficActions: TrafficActions = {
    sliderEnd: sliderEnds.endOf,
    change(source, value) {
      sliderEnds.extend(source.id, value)
      panelActions.edit(trafficCommand(source, value))
    },
    slide: (source, value) => panelActions.slide(trafficCommand(source, value)),
    settle: panelActions.settle,
    changeShape: (source, shape) => panelActions.edit(shapeCommand(source, shape)),
  }
  function changeDuration(duration: number): void {
    panelActions.edit({ type: 'setDuration', duration })
  }

  // 고른 것을 지운다(패널의 "지우기"·Delete·Backspace). 요소면 닿은 연결도 한 단계로(명령). 고른 것을 풀고 포커스는 캔버스로
  // (사라진 단추·블록에 남지 않게). 지운 요소의 모양이 한 번 더 그려져도 깨지지 않는다(blockStore 가 null, 모양은 빈 것)
  const deleteSelected = useCallback(() => {
    const command = selection && removeCommandOf(selection)
    if (command === null) return
    canvas.current?.focus()
    editorStore.update(applying(command))
    setSelection(null)
  }, [editorStore, selection])

  // 고른 요소와 그 사이의 연결을 복제하고 생긴 것을 고르며, 화면 밖이면 보이게 민다(패널의 "복제"·⌘D, SPEC-009). 생긴 요소의 id 를 돌려준다(고른 요소가 없으면 빈 목록)
  const duplicateSelected = useCallback((): readonly string[] => {
    const result = edit(editorStore.get(), { type: 'duplicate', ids: selectedElementIds(selection) })
    if (!result.ok) return []
    editorStore.update(() => result.editor)
    const { duplicatedIds } = result.created
    setSelection(elementsSelection(duplicatedIds))
    revealCreated(duplicatedIds)
    return duplicatedIds
  }, [editorStore, selection, revealCreated])

  // 리전을 복제하고 두 리전이 다 보이게 맞춘다(SPEC-018). 카드가 뜨면 새 리전을 가리므로 고른 것은 풀고, 포커스가 새 리전의 이름표로 간다
  const copyRegion = useCallback(
    (region: string, code: RegionCode): void => {
      const result = edit(editorStore.get(), { type: 'copyRegion', region, code })
      if (!result.ok || result.created.regionId === null) return
      // 새 틀이 그려진 뒤에 맞춘다
      flushSync(() => {
        editorStore.update(() => result.editor)
        setSelection(null)
      })
      canvas.current?.fitView()
      canvas.current?.focusRegion(result.created.regionId)
    },
    [editorStore],
  )
  // 리전 지우기는 카드의 단추로만 한다. 누른 단추가 카드와 함께 사라지므로 포커스는 캔버스로
  const removeRegion = useCallback(
    (region: string): void => {
      canvas.current?.focus()
      editorStore.update(applying({ type: 'removeRegion', region }))
      setSelection(null)
    },
    [editorStore],
  )

  // 되돌리기·다시 하기(단추·단축키). 열린 묶음(화살표 키로 옮기던 블록 등)은 먼저 닫혀 한 단계로 되돌려진다(editor.ts).
  // 고른 것이 없어지면 위에서 풀린다. 계산은 멈추지 않고 되살아난 요소는 처음 상태다(고리가 id 로 상태를 잇는다)
  // 고른 요소가 없어지면 카드와 블록도 사라지므로, 거기 있던 포커스를 남은 것이나 캔버스로 보낸다
  const travel = useCallback(
    (key: HistoryKey) => {
      const willLoseFocus = holdsFocusOfSelected() || isOnSelectedBlock()
      const focusedRegion = document.activeElement?.closest('.diagram-frame')?.getAttribute('data-region') ?? null
      editorStore.update(key === 'undo' ? undo : redo)
      const { present } = editorStore.get()
      // 복제한 리전의 이름표에 포커스가 있었는데 그 리전이 없어졌다(SPEC-018)
      if (focusedRegion !== null && !present.regions.some(({ id }) => id === focusedRegion)) canvas.current?.focus()
      if (inside) return // 안에서는 그림이 받는다(leaveCluster 아래)
      const left = existingSelection(present, selection)
      if (!willLoseFocus || left === selection) return
      if (left === null) canvas.current?.focus()
      else canvas.current?.focusSelection(left)
    },
    [editorStore, selection, inside],
  )
  // 언어 단추. 손대지 않은 예시가 열려 있으면 이름도 바꿀 언어의 것으로 갈아 끼운다(SPEC-021). id 와 값이 같아 시험이 이어 돌고 고른 것도 그대로다.
  // 이름이 먼저다: 언어가 바뀌었다는 알림을 받는 쪽(떠 있는 알림)이 새 이름을 읽는다
  function switchLanguage(): void {
    const translated = workspace.changeLanguage(otherLanguage(getLanguage()))
    if (translated !== null) editorStore.update(() => createEditor(translated.architecture))
    onSwitchLanguage()
  }
  // 포인터를 누른 손동작 중인가. 화면이 있는 동안 내내 본다
  const pointer = useRef<PointerHeld | null>(null)
  useEffect(() => {
    const watch = watchPointerHeld(window)
    pointer.current = watch
    return () => watch.stop()
  }, [])

  // 그 리전의 클러스터 안으로(SPEC-017). 틀의 머리로 들어가면 클러스터를, 그 밖에는 고른 Deployment 나 클러스터를 고른 채다
  function enterCluster(by: EnteredBy, region: string): void {
    enteredBy.current = by
    flushSync(() => {
      setInsidePick(by === 'frame' ? CLUSTER_PICK : pickOf(architecture, selection, region))
      setLeavingRegion(null)
      setInsideRegion(region)
    })
    insideView.current?.focus()
  }
  // 바깥으로. 층은 바로 바뀌고 그림만 줄어드는 동안 남는다. 포커스는 들어갈 때 누른 단추로, 키로 들어갔으면 고른 것으로
  function leaveCluster(): void {
    if (insideRegion === null) return
    flushSync(() => {
      setLeavingRegion(layerDuration() > 0 ? insideRegion : null)
      setInsideRegion(null)
    })
    if (enteredBy.current === 'frame') canvas.current?.focusEnter(insideRegion)
    else if (enteredBy.current === 'card' && cardEnter.current) cardEnter.current.focus()
    else if (selection) canvas.current?.focusPicked(selection)
  }
  // Deployment 가 없어져 저절로 나왔으면 포커스가 사라진 그림에 있었을 수 있다. 캔버스가 받아 둔다
  const wasInside = useRef(inside)
  useEffect(() => {
    if (wasInside.current && !inside && document.activeElement === document.body) canvas.current?.focus()
    wasInside.current = inside
  }, [inside])
  // 안에서 고른 것이 바뀌면 앞 카드가 사라진다. 거기 있던 포커스는 그림이 받는다
  useEffect(() => {
    if (inside && document.activeElement === document.body) insideView.current?.focus()
  }, [inside, shownPick])
  // 카드에서 눌러 고르면 누른 줄이나 단추가 앞 카드와 함께 사라진다. 새 카드를 바로 그려 그 제목(이름을 고치는 카드는 몸)에 포커스를 준다
  function pickFromCard(pick: InsidePick): void {
    flushSync(() => setInsidePick(pick))
    const card = document.querySelector('.card')
    const next = card?.querySelector<HTMLElement>('.panel-title') ?? card?.querySelector<HTMLElement>('.card-body')
    next?.focus()
  }

  // 그래프의 표식(SPEC-023)이 설 클러스터들. 안에서는 그 화면의 클러스터 것만이다: 표식을 누르면 그 화면의 카드에 보인다
  const markedRegions = architecture.regions
    .filter(({ id }) => (insideRegion === null || id === insideRegion) && deploymentsIn(architecture, id).length > 0)
    .map(({ id }) => ({ id, name: regionLabelOf(architecture, id) }))
  // 표식을 눌렀다: 그 리전의 클러스터를 고르고 카드의 묶음 "Events"를 편다. 묶음이 카드의 아래쪽이라 펴기만 하면 줄이 보이지 않아, 머리가 카드의 위에 오게 민다
  function showEvents(region: string): void {
    flushSync(() => {
      if (inside) setInsidePick(CLUSTER_PICK)
      else editActions.select({ type: 'cluster', region })
      if (!folds.isOpen(EVENTS_GROUP)) folds.toggle(EVENTS_GROUP)
    })
    const body = document.querySelector('.card-body')
    const group = body?.querySelector('.event-list')?.closest('.panel-fold')
    if (body && group) body.scrollTop += group.getBoundingClientRect().top - body.getBoundingClientRect().top
  }

  // 숫자 키(SPEC-009): 요소 하나를 골랐으면 그 뒤에 이어 놓고(＋ 와 같은 길), 고른 것이 없거나 리전을 골랐으면 놓기 줄의 단추처럼 놓는다(리전이면 그 리전에).
  // 연결을 골랐으면 그 가운데에 끼운다(SPEC-015).
  // 이을 수 없는 종류면 이유를 알린다. 클러스터나 여럿을 골랐으면 받지 않는다(false). 새 요소는 고른 상태가 되고 포커스도 받는다
  function placeByDigit(kind: Kind): boolean {
    if (selection?.type === 'connection') return insertByDigit(kind, selection.id)
    const from = architecture.elements.find(({ id }) => id === onlyElementId(selection))
    if (from === undefined) {
      const created = selection === null || selection.type === 'region' ? placeAtHome(kind) : null
      focusPlaced(created)
      return created !== null
    }
    const kinds = editActions.connectableKinds(from.id)
    if (kinds.includes(kind)) focusPlaced(editActions.addConnected(from.id, kind))
    else refuse(() => placeAfterReasonText(named(from).name, kind, kinds))
    return true
  }
  function fitView(): void {
    if (inside) insideView.current?.fitView()
    else canvas.current?.fitView()
  }
  function insertByDigit(kind: Kind, connection: string): boolean {
    const ends = endsOf(architecture, connection)
    if (ends === null) return false
    const created = insertInto(kind, connection)
    if (created === null) refuse(() => insertReasonText({ from: named(ends.from), to: named(ends.to) }, kind))
    focusPlaced(created)
    return true
  }
  function focusPlaced(id: string | null): void {
    if (id !== null) canvas.current?.focusElement(id)
  }

  // Esc·⌘A. 블록을 끄는 중에 누르면 끌던 묶음은 그대로 둔다(select 는 묶음을 닫아, 끌기 한 번이 두 단계로 갈린다)
  function selectByKey(next: Selection | null): void {
    if (pointer.current?.now()) setSelection(next)
    else editActions.select(next)
  }

  // 단축키가 시킨 일을 한다. 했으면 true(브라우저 기본 동작을 막는다)
  function runShortcut(action: ShortcutAction): boolean {
    switch (action.type) {
      case 'unselect':
        if (selection !== null && holdsFocusOfSelected()) canvas.current?.focusSelection(selection)
        selectByKey(null)
        return false
      case 'deleteSelected':
        deleteSelected()
        return false
      case 'undo':
      case 'redo':
        // 되돌릴 것이 있을 때만 브라우저 기본 동작을 막는다
        if (!(action.type === 'undo' ? canUndo : canRedo)(editorStore.get())) return false
        travel(action.type)
        return true
      case 'toggleRunning':
        onRunningChange(!running)
        return true
      case 'reset':
        loop.reset()
        return true
      case 'speedUp':
      case 'speedDown':
        onSpeedChange(stepSpeed(speed, action.type === 'speedUp' ? 1 : -1))
        return true
      case 'fitView':
        fitView()
        return true
      case 'toggleGraph':
        onGraphToggle()
        return true
      case 'toggleLayer':
        if (inside) leaveCluster()
        else if (clusterRegion !== null && !inPlusMenu({ target: document.activeElement })) enterCluster('key', clusterRegion)
        else return false
        return true
      case 'leaveCluster':
        leaveCluster()
        return true
      case 'toggleLearn':
        onToggleLearn()
        return true
      case 'toggleShortcuts':
        onToggleShortcuts()
        return true
      case 'held':
        return true
      case 'selectAll':
        // 요소가 없어도 막는다: 브라우저가 화면의 글자를 모두 고르지 않게
        selectByKey(elementsSelection(architecture.elements.map(({ id }) => id)))
        return true
      case 'nudge': {
        // 포커스가 블록 밖에 있을 때(네모로 고른 직후 등). 격자의 기준은 고른 것의 첫 요소다
        const ids = selectedElementIds(selection)
        if (ids.length === 0) return false
        editActions.moveBy(ids, action.dx, action.dy)
        return true
      }
      case 'placeKind':
        return placeByDigit(action.kind)
      case 'duplicate': {
        // 고른 요소가 없으면 받지 않는다(브라우저의 북마크 그대로)
        const [first] = duplicateSelected()
        if (first === undefined) return false
        // 원래 블록에 남은 포커스를 복제한 것으로. 이어서 화살표로 옮길 수 있다
        canvas.current?.focusElement(first)
        return true
      }
    }
  }

  // 앱의 단축키. 어떤 키를 언제 받는지(칸의 키인가, 메뉴·창이 떠 있는가, 좁은 화면인가)는 표가 정한다(src/controls/shortcuts)
  const onShortcutKey = useEffectEvent((event: KeyboardEvent) => {
    const action = shortcutOf(event, { mac, wide, overlay, pointerHeld: pointer.current?.now() ?? false, framePicked: shownSelection?.type === 'cluster' || shownSelection?.type === 'region' ? shownSelection.type : null, layer: inside ? 'inside' : 'outside' })
    if (action !== null && runShortcut(action)) event.preventDefault()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => onShortcutKey(event)
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const stageRegion = insideRegion ?? leavingRegion // 안쪽 그림이 그리는 리전
  const cover = graphOpen ? 'piecesAndGraph' : 'pieces'
  const cost = <LiveCost costs={costs} architecture={architecture} open={costOpen} onOpenChange={onCostOpenChange} />
  const notice = <NoticeLayer notices={notices} onClosed={onNoticeClosed} />
  if (!wide) {
    return (
      <div className="app" onFocus={editActions.settle}>
        <AppTop>
          {docParts}
          <Summary loop={loop} />
          {cost}
        </AppTop>
        <div className="app-stage">
          <Canvas ref={canvas} architecture={architecture} loop={loop} traces={traces} selection={selection} onTidy={tidy} onShowLearn={onToggleLearn} onSwitchLanguage={switchLanguage}>
            {notice}
          </Canvas>
          <GraphStrip open={graphOpen} onToggle={onGraphToggle}>
            <LiveOverview loop={loop} history={history} read={readOverview} architecture={architecture} inStrip />
            <div className="cluster-regions">
              {architecture.regions
                .filter(({ id }) => deploymentsIn(architecture, id).length > 0)
                .map(({ id }) => (
                  <LiveCluster key={id} loop={loop} region={id} />
                ))}
            </div>
          </GraphStrip>
        </div>
        <footer className="app-controls">
          {sources.map((source) => (
            <TrafficControl
              key={source.id}
              name={source.name}
              value={source.requestsPerSecond}
              max={trafficActions.sliderEnd(source)}
              shape={source.shape}
              onChange={(value) => trafficActions.change(source, value)}
              onSlide={(value) => trafficActions.slide(source, value)}
              onSettle={trafficActions.settle}
              onShapeChange={(shape) => trafficActions.changeShape(source, shape)}
            />
          ))}
          <TimeControls
            duration={architecture.duration}
            onDurationChange={changeDuration}
            running={running}
            finished={finished}
            onRunningChange={onRunningChange}
            onReset={() => loop.reset()}
            speed={speed}
            onSpeedChange={onSpeedChange}
          />
          <Elapsed loop={loop} />
        </footer>
      </div>
    )
  }
  return (
    <>
      <WideFrame
        cornered={cornered}
        // 포커스가 옮겨 가면 블록 밖에서 화살표로 옮기던 묶음을 닫는다(블록에서 옮기던 것은 블록이 닫는다)
        onFocus={editActions.settle}
        inside={inside}
        doc={
          insideRegion !== null ? (
            <>
              <h1>bottleneck</h1>
              <DocPath ref={nameButton} name={name} place={clusterNameOf(regionLabelOf(architecture, insideRegion))} outage={insideOutage} onLeave={leaveCluster} />
            </>
          ) : (
            docParts
          )
        }
        summary={
          <>
            <SummaryPiece loop={loop} brief={!roomy} />
            {cost}
          </>
        }
        palette={
          <Palette
            // 안에서는 놓지 않는다: 종류만 꺼지고 되돌리기 · 알아보기 · 단축키는 된다(SPEC-017)
            onPick={inside ? undefined : palette.onPick}
            onDragStart={inside ? undefined : palette.onDragStart}
            dragging={palette.dragging}
            canUndo={canUndo(editor)}
            canRedo={canRedo(editor)}
            onUndo={() => travel('undo')}
            onRedo={() => travel('redo')}
            showDigits
            onShowLearn={onToggleLearn}
            onSwitchLanguage={switchLanguage}
            onShowShortcuts={onToggleShortcuts}
          />
        }
        tools={
          <>
            {insideRegion !== null && <LivePodLegend loop={loop} region={insideRegion} />}
            {inside && <BarLegend />}
            <CanvasButtons onFitView={fitView} onTidy={inside ? undefined : tidy} onLeave={inside ? leaveCluster : undefined} />
          </>
        }
        card={
          insideRegion !== null && pickedNode !== null ? (
            <LiveNodePanel loop={loop} region={insideRegion} number={pickedNode} events={<LiveEventsGroup key={pickedNode} events={events} region={insideRegion} subject={{ type: 'node', number: pickedNode }} folds={folds} onLearn={onLearnEntry} />} folds={folds} onPickCluster={() => pickFromCard(CLUSTER_PICK)} onLearn={onLearnEntry} />
          ) : (
            <SelectedPanel
              architecture={architecture}
              selection={shownSelection}
              actions={panelActions}
              folds={folds}
              badge={pickedId !== null && <LiveBadge blocks={blocks} elementId={pickedId} />}
              now={
                <>
                  {pickedId !== null && <LiveNow tips={tips} elementId={pickedId} />}
                  {/* 안에서는 그림이 클러스터의 모습이다. 카드에는 거기서 고르는 목록과, 그림에 없는 까닭 "파드 최대"만 둔다 */}
                  {inside && pickedDeployment !== null && <LivePodCap loop={loop} picked={pickedDeployment} />}
                  {insideRegion !== null && clusterPicked && <LiveClusterLists loop={loop} region={insideRegion} folds={folds} onPick={pickFromCard} />}
                  {!inside && clusterRegion !== null && (
                    <LiveClusterGroup loop={loop} region={clusterRegion} picked={pickedDeployment} folds={folds} onEnter={() => enterCluster('card', clusterRegion)} enterRef={cardEnter} />
                  )}
                </>
              }
              graph={picked && <LiveElementGraph loop={loop} history={history} architecture={architecture} picked={picked} />}
              routes={pickedId !== null && <LiveRouteRows loop={loop} architecture={architecture} dnsId={pickedId} actions={panelActions} />}
              events={clusterRegion !== null && <LiveEventsGroup events={events} region={clusterRegion} subject={pickedDeployment === null ? undefined : { type: 'deployment', id: pickedDeployment.id }} folds={folds} onLearn={onLearnEntry} />}
              rolloutButton={pickedDeployment !== null && <LiveRolloutButton loop={loop} elementId={pickedDeployment.id} />}
              clusterCounts={clusterRegion !== null && <LiveClusterCounts loop={loop} region={clusterRegion} deployments={deploymentsIn(architecture, clusterRegion).length} />}
              regionCost={pickedRegion !== null && <LiveRegionCost costs={costs} architecture={architecture} region={pickedRegion} />}
              outageFailures={pickedRegion !== null && <LiveOutageFailures history={history} region={pickedRegion} />}
              onCopyRegion={copyRegion}
              onRemoveRegion={removeRegion}
              onPickCluster={() => {
                if (inside) setInsidePick(CLUSTER_PICK)
                else if (clusterRegion !== null) editActions.select({ type: 'cluster', region: clusterRegion })
              }}
              onLearn={onLearnEntry}
              onDuplicate={duplicateSelected}
              onDelete={inside ? undefined : deleteSelected}
            />
          )
        }
        controls={
          <ControlsBar
            running={running}
            finished={finished}
            onRunningChange={onRunningChange}
            onReset={() => loop.reset()}
            graph={<LiveMiniGraph history={history} read={readOverview} architecture={architecture} open={graphOpen} onToggle={onGraphToggle} sheetId={graphSheetId} />}
            elapsed={<ElapsedOfTest loop={loop} duration={architecture.duration} />}
            speed={speed}
            onSpeedChange={onSpeedChange}
          >
            <TrafficPart
              sources={sources}
              actions={trafficActions}
              duration={architecture.duration}
              onDurationChange={changeDuration}
              withSlider={roomy}
              open={trafficOpen}
              onOpenChange={onTrafficOpenChange}
            />
          </ControlsBar>
        }
        graph={
          graphOpen && (
            <Sheet place="graph" id={graphSheetId}>
              <LiveOverview loop={loop} history={history} read={readOverview} architecture={architecture} eventMarks={markedRegions.length > 0 ? { events, regions: markedRegions, onPick: showEvents } : undefined} />
            </Sheet>
          )
        }
        notice={notice}
      >
        <Canvas ref={canvas} architecture={architecture} loop={canvasLoop} traces={traces} editActions={editActions} selection={selection} cover={cover} onEnterCluster={(region) => enterCluster('frame', region)} onCopyRegion={copyRegion} covered={inside} />
        {stageRegion !== null && (
          <LiveInside key={stageRegion} ref={insideView} loop={loop} region={stageRegion} picked={pickedDeployment} pickedNode={pickedNode} onPick={setInsidePick} cover={cover} leaving={!inside} frameBox={() => canvas.current?.clusterBox(stageRegion) ?? null} onLeft={() => setLeavingRegion(null)} />
        )}
      </WideFrame>
      <DragLayer drag={palette.drag} name={palette.dragging && newElementName(architecture, palette.dragging, getLanguage())} />
    </>
  )
}

// 다른 것을 열었다는 알림 한 줄. 고치던 것을 방금 것 칸에 넣었으면 뒷말을 붙인다(SPEC-004 "다른 것 열기" 3)
function openedNotice(name: string, kept: boolean): string {
  return kept ? noticeWords().openedAndKept(name) : noticeWords().opened(name)
}

// 발생원의 초당 양(꼭대기)을 바꾸는 명령(트래픽도 되돌리기 기록에 쌓인다). 모양과 위치는 그대로 둔다
function trafficCommand({ id, shape, location }: TrafficSource, requestsPerSecond: number): EditCommand {
  return { type: 'setSettings', id, change: { kind: 'source', settings: { requestsPerSecond, shape, location } } }
}

// 발생원의 모양을 바꾸는 명령. 꼭대기와 위치는 그대로 둔다
function shapeCommand({ id, requestsPerSecond, location }: TrafficSource, shape: LoadShape): EditCommand {
  return { type: 'setSettings', id, change: { kind: 'source', settings: { requestsPerSecond, shape, location } } }
}

// 명령 하나를 적용한다. 받지 않은 명령은 편집 상태 그대로
function applying(command: EditCommand): (editor: Editor) => Editor {
  return (editor) => {
    const result = edit(editor, command)
    return result.ok ? result.editor : editor
  }
}

// 고른 것을 지우는 명령. 요소를 지우면 닿은 연결도 같이 지워진다(명령 하나, 되돌리기 한 단계). 클러스터는 지울 수 없고(SPEC-010) 리전은 카드의 단추로만 지워(SPEC-018) null
function removeCommandOf(selection: Selection): EditCommand | null {
  switch (selection.type) {
    case 'elements':
      return { type: 'removeElements', ids: selection.ids }
    case 'connection':
      return { type: 'removeConnection', id: selection.id }
    case 'cluster':
    case 'region':
      return null
  }
}

// 캔버스의 손동작 → 편집 상태·고른 것. 고른 것을 바꾸면 화살표로 옮기던 묶음을 먼저 닫는다. 늘 같은 객체라 캔버스의 요소가 이것 때문에 다시 그려지지 않는다
// 알림이 따르는 것(land · moveBy)은 LiveView 가 더한다
function createEditActions(store: EditorStore, setSelection: Dispatch<SetStateAction<Selection | null>>): Omit<EditActions, 'land' | 'moveBy'> {
  function changeSelection(change: (current: Selection | null) => Selection | null): void {
    store.update(endBatch)
    setSelection(change)
  }
  return {
    select(next) {
      // 같은 것을 다시 고르면 앞 객체 그대로(캔버스의 요소를 다시 만들지 않는다)
      changeSelection((current) => (isSameSelection(current, next) ? current : next))
    },
    toggleElement(id) {
      changeSelection((current) => toggleElement(current, id))
    },
    addElements(ids) {
      changeSelection((current) => addElements(current, ids))
    },
    moveTo(ids, x, y) {
      store.update((editor) => moveTo(editor, ids, x, y))
    },
    insertMoved(id, connection) {
      store.update((editor) => insertMoved(editor, id, connection))
    },
    settle() {
      store.update(endBatch)
    },
    connect(from, to) {
      // 새 연결을 고른다(패널에 그 연결이 나온다). 받지 않은 짝이면 아무 일도 없다
      const result = edit(store.get(), { type: 'connect', from, to })
      if (!result.ok || result.created.connectionId === null) return
      const created: Selection = { type: 'connection', id: result.created.connectionId }
      store.update(() => result.editor)
      setSelection(created)
    },
    connectableKinds(from) {
      return connectableKinds(store.get().present, from)
    },
    addConnected(from, kind) {
      // 요소와 연결이 한 단계로 생기고(addConnected 명령), 새 요소를 고른다
      const result = edit(store.get(), { type: 'addConnected', from, kind }, getLanguage())
      if (!result.ok || result.created.elementId === null) return null
      const created = result.created.elementId
      store.update(() => result.editor)
      setSelection(elementsSelection([created]))
      return created
    },
  }
}
