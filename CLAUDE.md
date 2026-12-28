# bottleneck

인프라 요소를 놓고 잇고, 가상 트래픽과 설정을 바꾸면 요청 흐름과 먼저 무너지는 곳이 실시간으로 보이는 웹 플레이그라운드.

출발점: `docs/ideas/infra-playground.md` (결정 14개, 시안 1판 계산 방식). 용어: `GLOSSARY.md`.

## 개발 규칙

개인 프로젝트 공용 규칙(`~/Works/personal/_playbook/PLAYBOOK.md`)을 따른다.

- 기획: `docs/prd.md`, `docs/specs/SPEC-*.md` — 스펙이 동작의 기준. 구현 중 동작이 바뀌면 스펙부터 고친다.
- 작업: GitHub Issues + Projects. 이슈는 approved 스펙에서만 만든다 (`/spec-issues`).
- 브랜치 `<종류>/<이슈번호>-<이름>`, 커밋 `feat: 한글 메시지 (#12)`, PR 로만 머지 (squash).
- 테스트: 스펙 ID 를 테스트 묶음 이름에, AC 내용을 테스트 이름에 한글로. 저장된 문서만 넣은 테스트 저장소는 "v0.1 을 쓰던 사람"이 되어 새 버전 알림이 뜬다 — 알림을 보지 않는 테스트는 본 버전(`SEEN_VERSION_KEY`)도 넣는다
- 릴리스: `/release v0.x`. 릴리스 PR 에서 `src/release/notes.ts` 맨 위에 그 버전의 글 묶음을 더한다(v0.2.0 의 #222 가 본)

## 현재 상태

- 마일스톤: v0.1 은 릴리스함(v0.1.0, 2026-12-22, 릴리스 이슈 #104), v0.2 "자동 확장 보기"도 릴리스함(v0.2.0, 2026-12-23, 릴리스 이슈 #220, PR #222 — SPEC-005~009), v0.3 "EKS 처럼 보기"도 릴리스함(v0.3.0, 2026-12-24, 릴리스 이슈 #299, PR #300 — SPEC-010~013, `docs/ideas/eks-like-view.md`), v0.4 "구성도처럼 보기"도 릴리스함(v0.4.0, 2026-12-26, 릴리스 이슈 #354, PR #355 — SPEC-014~017, `docs/ideas/ui-v04.md`), v0.5 "여러 리전"도 릴리스함(v0.5.0, 2026-12-28, 릴리스 이슈 #384, PR #386 — SPEC-018~020, 시안 `docs/sian/region-v1.html`, 값의 조사 `docs/ideas/multi-region.md`). 미룬 수동 QA 는 #107(v0.1 의 항목)·#219(v0.2)·#301(v0.3)·#356(v0.4)·#385(v0.5) — 모두 마일스톤 v0.6 에 있다
- 지금 마일스톤: v0.6 "영어로 보기" — SPEC-021 하나다(파드의 상태 · 이벤트 목록 · 롤링 배포는 v0.7, 나머지 사건 · 매니페스트는 v0.8).
- 진행 중인 스펙: SPEC-021 영어로 보기 (`docs/specs/SPEC-021-english.md`, in-progress, 상위 #387, 시안 `docs/sian/i18n-v1.html`). 한국어와 영어, 처음은 브라우저의 언어, 놓기 조각의 단추로 **화면을 다시 열지 않고** 바꾼다. 영어는 실제로 쓰는 개발 용어를 쓰고 넘치는 이름은 말줄임한다(숫자는 자르지 않는다). 테스트는 한국어로 고정하고 영어는 따로 본다
  - 순서: #388 언어의 바탕(언어 저장소 · 사전의 틀 · 단추 · 열린 채로 바꾸는 길) → (#389 캔버스의 글자 · #390 카드와 조각의 글자와 예시의 이름 · #391 알아보기와 "새로운 기능"의 영어 글) → #392 긴 글자와 영어 화면 점검 → #393 영어 README
  - 알아보기의 영어 원고는 `docs/learn/entries.en.md`(한국어 원고와 항목 · 칸이 같다 — 글을 고칠 때는 두 원고를 같이)
  - 영어의 말은 `GLOSSARY.md` "영어의 말"이 기준이다(실제로 쓰는 개발 용어, 자리에 맞춰 줄이지 않는다). 표에 없는 말은 표에 먼저 더한다
  - **만드는 동안 배포본은 한국어만이다**: 영어는 `opensEnglish()`(`src/language/chosenLanguage.ts` — 개발 서버이거나 빌드 값 `VITE_ENGLISH=1`)가 참인 빌드에서만 열린다. Playwright 의 `webServer` 가 이 값을 켠다. #392 가 없앤다
  - #388(PR #394): 언어의 바탕. 언어 저장소 `src/language/language.ts`(`getLanguage` · `setLanguage` · `subscribeLanguage` · `wordsOf` · `withLanguage` · `inLanguage`, React · 브라우저를 모른다), 처음 언어 `firstLanguage.ts`(순수: `?lang` → 적어 둔 것 `bottleneck.language` → 브라우저의 첫째 언어), 브라우저에 잇는 곳 `chosenLanguage.ts`(`openLanguage` 는 `main.tsx` 가 그리기 전에 한 번, `chooseLanguage` 는 단추. 저장소를 쓸 수 없으면 주소의 `lang` 에 적는다), 언어 단추 `LanguageButton`(바꿀 언어의 선 그림 "EN" · "한" — 글자로 넣으면 리전 둘인 화면이 글자 조각의 상한을 넘는다. `lang` 과 읽히는 이름은 바꿀 언어의 것). 단추는 놓기 조각의 "?" 위 · 좁은 화면은 캔버스 단추의 끝 · 좁은 문제 목록 화면은 목록 아래. 놓기 조각의 종류 사이 틈과 종류 단추 안의 위아래 여백이 0 이 됐다(1280×720 에 7px 남는다). 옮긴 영역: 종류 · 상태 · 방식 · 정책의 이름(`src/element/kinds.ts` 의 상수가 함수 `kindLabel` · `stateLabel` · `modeLabel` · `policyLabel` · `outageLabel` 이 됐다), 숫자와 단위(`src/display/format.ts` 의 `formatRate` · `perSecond` · `formatTimes` · `formatLength` · `formatLessThan`, 말은 `words/units.ts`), 블록의 배지와 읽히는 이름, 놓기 조각, 요약. 테스트는 `src/AppLanguage.test.tsx` · `src/language/*.test.ts` · `e2e/language.spec.ts`
  - **글자를 옮기는 법**(#389 ~ #391 이 따른다):
    1. `src/language/words/<영역>.ts` 에 `const ko = {…}` · `const en = {…} satisfies typeof ko` · `export const <영역>Words = wordsOf({ ko, en })`. 수가 드는 문장은 함수. 등록할 곳은 없다(`words.test.ts` 가 폴더의 파일을 모두 읽어 영어 값에 한글이 없는지 본다). 병렬 PR 이 부딪히지 않게 영역마다 파일을 가른다
    2. 글자를 만드는 함수 **안에서** `<영역>Words().…` 를 읽는다. 글자가 든 모듈 상수는 함수로 바꾼다 — 모듈의 맨 위에서 읽으면 처음 언어로 굳는다
    3. 글자가 든 값을 들고 있는 저장소는 구독을 `withLanguage(loop.subscribe)` 로 감싸고, 다시 구할지 정하는 값에 `getLanguage()` 를 넣는다(본: `src/canvas/blockStore.ts`). 멈춘 동안에는 계산의 알림이 없어 이것이 없으면 앞 언어의 글자가 남는다. 부를 때마다 새로 구하는 저장소는 구독만 감싼다
    4. 화면은 App 이 뿌리에서 `useLanguage()` 로 구독해 다시 그리므로 보통 부품은 할 일이 없다. `memo` 안에서 글자를 읽는 부품은 스스로 `useLanguage()` 를 부르고(본: `ElementBlock`), `useMemo` 로 글자를 붙든 곳은 `inLanguage(language, () => …)` 로 감싸 언어를 의존 값에 넣는다(본: `useFlow`)
    5. `src/sim` · `src/edit` · `src/workspace` 는 `src/language` 를 불러오지 못한다(린트). 이름이 필요하면 언어를 인자로 받는다
    6. 테스트는 한국어로 돈다(`src/test/setup.ts` 가 테스트마다 되돌린다, E2E 는 `ko-KR`). 영어는 `setLanguage('en')`(그린 뒤에는 `act` 안에서), E2E 는 `?lang=en` 이나 `test.use({ locale: 'en-US' })`. `it.each` 의 표는 불러올 때 계산되므로 글자는 함수로 넣는다. 멈춘 채로 바꾸는 테스트는 `src/AppLanguage.test.tsx` 에 더한다
    7. 조심할 것: `LEARN_TITLE` 은 펼친 묶음의 열쇠로도 쓰인다(`useGroupFolds`) — 사전으로 옮기기 전에 열쇠를 글자와 뗀다. 리전의 영어 이름은 지금 요약의 사전(`summaryWords().regions`)에만 있다 — 틀과 카드를 옮길 때 같이 쓸 자리로 옮긴다. 영어 화면의 놓기 조각은 이름 셋이 두 줄이라 25px 넘친다(#392)
- 레포는 공개이고 README(#296, PR #297 — 그림은 `docs/readme/shots.mjs` 로 찍는다, 릴리스 때 그 버전의 화면으로 다시 찍는다)와 `LICENSE`(MIT)가 있다. 예시의 리전과 값은 일반적인 구성이다
- 끝난 스펙(v0.5, 이슈는 스펙의 절 하나 크기)
  - SPEC-018 리전 여럿 (`docs/specs/SPEC-018-regions.md`, **구현 끝 — done 2026-12-27**, 상위 #358 닫음, 남은 것은 수동 QA AC-22 — #385): #359 값과 계산 → #360 리전마다 그리기 → #361 복제하고 고치기 · #362 놓기와 옮기기 · 정리
    - #359(PR #374): 리전의 값과 계산(화면은 그대로). `Architecture.regions`(`{ id, code, cluster }`, 처음 리전의 id 는 `FIRST_REGION_ID` 'r0')가 앞의 `cluster` 를 대신하고, 틀 안에 드는 종류의 요소에만 `region`(리전의 id)이 있다 — 타입이 종류로 갈려 `isInRegion` 으로 좁힌다(제품 표의 `network` 와 어긋나면 컴파일이 안 된다). 발생원의 `location`(korea · japan · usEast · centralEurope). 저장 형식 판 7(`fromVersion6`: 서울 리전 하나 · 사용자는 한국). 리전과 지연의 표는 `src/sim/regions.ts`(`REGION_INFO` · `placeOf` · `latencyMsBetween`, 끝은 `MAX_REGIONS` 3), 연결마다의 지연은 `topology.ts` 의 `latencyOf`, 응답 시간에 더하는 곳은 `calls.ts` 의 `callOutcome`. 리전을 건너는 호출은 지연 + 받는 요소의 한 건 시간이 타임아웃을 넘으면 모두 실패하고, 받는 요소의 기다림 한계는 "타임아웃 − 지연" 가운데 가장 짧은 것이다(`waitLimitOf`). 같은 곳의 호출은 앞 버전 그대로다. 클러스터는 리전마다 따로 돈다(`autoscale.ts` 의 `initialClusters` · `nextClusters`, 결과는 `SimResult.clusters`: 리전의 id → `ClusterResult`, Deployment 가 없는 리전은 없다). 요소를 지워 빈 리전은 없어진다(`withoutEmptyRegions`, 마지막 하나는 남는다). `firstRegionOf` 는 새 요소의 리전을 정할 것이 없을 때만 쓴다(#362). 앞 판과 같은지는 `src/test/v6Runs.ts` 와 견준다(고치기 전의 계산으로 뽑은 것 — 다시 만들지 않는다), 판 6 글자는 `src/test/savedV6.ts`
    - #360(PR #376): 리전마다 그리기. 틀은 `src/frames/diagramRects.ts` 의 `regionFramesOf`(리전마다 리전 · VPC · 서브넷과 클러스터 틀, 요소가 없는 리전은 없다), 화면에 붙는 리전의 이름은 `regions.ts` 의 `regionLabelOf` — **리전이 하나면 null 이라 이름표 · 카드 · 경로 · 비용 내역이 앞과 같다**(둘 이상이면 "리전 us-east-1 · 버지니아"). 고른 클러스터는 `{ type: 'cluster', region }`, 안쪽 화면의 층은 App 의 `insideRegion`, 클러스터를 읽는 곳은 `clusterArchitecturesOf(loop, 리전의 id)`. 노드의 명령 셋(`setNodes` · `setInstanceType` · `setScaleMethod` 의 nodes)은 `region` 이 필수이고 없는 리전이면 `unknownRegion`(기본 리전은 없다). 리전을 건너는 호출의 "리전 사이 177ms"는 `src/display/latency.ts`(올리면 뜨는 정보와 연결 카드, 카드에는 값의 출처 한 줄. 큐에 넣기 · 꺼내기 · 외부 API · Route 53 의 두 연결에는 없다 — 응답에 더하지 않는 값이다). 비용 내역은 `costGroupsOf` 가 리전마다 묶는다(머리에 리전의 합). 리전이 둘 이상이면 클러스터 틀의 머리가 길의 앞이다(다른 리전으로 가는 길이 들어가기 단추를 덮지 않게, `ClusterFrame.css` 의 `data-several`). 좁은 화면의 그래프 띠에는 리전마다 클러스터 칸이 있다. 리전 둘의 견본은 `src/test/architectures.ts` 의 `twoRegions()`(서울 + 버지니아), E2E 는 `e2e/regions.spec.ts`, 컴포넌트는 `src/AppRegions.test.tsx`. 리전이 둘인 문서의 1280×720 은 글자 조각 66 · 틀의 글자 18(리전 하나의 상한 60 · 9 는 리전 하나인 문서에서만 견준다 — 리전 둘의 상한은 #366 이 예시 여덟째에서 세어 정했다).
    - #361(PR #380): 리전을 복제하고 고치기. 명령 `copyRegion`(요소 · 그 사이의 연결 · 외부 API 로 가는 연결 · Route 53 에서 들어오는 연결(예비로, SPEC-019 AC-13) · 클러스터의 설정을 새 코드의 리전에. 생긴 리전은 `created.regionId`, id 는 `r<n>` — `ids.ts`) · `removeRegion`(하나뿐이면 `regionCount`) · `setRegionCode`. 복제가 만드는 것과 놓이는 자리는 `src/edit/regionCopy.ts`(가장 아래 틀의 아래로 `TIDY_REGION_GAP`, 틀 밖의 블록을 품게 되면 더 비킨다 — 정리된 문서를 복제하고 "정리"해도 리전 안의 블록은 움직이지 않는다). **복제는 리전을 `{ id, code, cluster }` 로 하나씩 적어 만들어 장애(`outage`)가 따라가지 않고, 코드 바꾸기는 펼쳐서 장애가 남는다.** 고른 것에 `{ type: 'region', id }` 가 생겼다(리전의 이름표를 누른다. 클러스터는 `{ type: 'cluster', region }` 이라 `type` 으로 가른다). 단축키 표의 `clusterPicked` 는 `framePicked`: 틀을 고른 동안 Delete · 화살표 · 복제는 받지 않고, 리전은 카드의 단추로만 지운다. 리전을 고른 채의 숫자 키 · 놓기 줄은 그 리전에 놓는다(`pickedRegionOf`). 화면은 새 폴더 `src/region`: `RegionCopy`(이름표 곁의 그림 단추와 카드의 글자 단추가 같이 쓰는 메뉴 — **놓기 조각에 두지 않은 것은 종류 여덟에서 8px 만 남아서다**. 틀의 단추에는 `nopan` 을 두지 않는다: 누르는 곳이 틀 위 빈 곳까지 넓어 화면 밀기를 막는다. 메뉴가 열린 동안 앱 단축키를 받지 않는다) · `RegionPanel`(리전 바꾸기 → 요소의 수 · 비용 → 복제 · 지우기 → 알아보기. **#370 의 장애 절은 `Contents` 와 단추 줄 사이**) · `regionText`. 리전의 비용은 `src/cost/LiveRegionCost`. 복제하면 고른 것이 풀리고(카드가 새 리전을 가린다) 두 리전이 다 보이게 맞춘 뒤 포커스가 새 리전의 이름표로 간다. 사용자의 카드에 "위치" 칸, 올리면 뜨는 정보에 위치 한 줄(이름은 `src/display/locations.ts`). 위치는 트래픽이 아니라 구성이라 바꾸면 흔적을 남긴다(`trace.ts`). 테스트는 `src/AppRegionEdit.test.tsx` · `src/edit/region-commands.test.ts` · `e2e/region-edit.spec.ts` — "복제" 단추는 `exact: true` 로 찾는다("서울 리전 복제"와 겹친다)
    - #362(PR #379): 리전을 넘는 놓기 · 옮기기와 정리. 놓은 곳의 리전은 `src/edit/regions.ts`(`regionAt`: 블록의 가운데를 품은 리전의 틀, 없으면 가장 가까운 틀 · `crossingsOf`: 끌고 있는 것 가운데 다른 리전의 것이 될 것 — **틀은 끌고 있는 것을 빼고 구한다**, 넣으면 틀이 블록을 따라 커져 빠져나오지 못한다 · `withRegions`). 놓으면 될 모습은 `moves.ts` 의 `dropOf` 하나이고 끄는 동안의 표시(`dragPreview.ts` 의 `layout`)와 `land` 가 같이 쓴다. **리전은 놓을 때만 바뀐다**(끄는 동안 바꾸면 지나친 리전의 클러스터에 파드가 떴다 사라진다. 화살표 키는 바꾸지 않는다). 리전을 바꾸는 것은 `moveElements` 의 `regions`(요소의 id → 리전의 id, 비게 된 리전은 사라지고 되돌리기 한 번에 클러스터 설정까지 돌아온다), `addAtHome` 은 `region` 을 받는다(없으면 첫 리전). 눌러 놓는 리전은 `src/canvas/pickedRegion.ts` 의 `pickedRegionOf`(고른 요소 · 클러스터의 리전). 이어 놓기 · 끼워 넣기는 앞 요소의 리전, 앞이 틀 밖이면 뒤 요소의 리전. 옮겨서 Route 53 이 한 리전에 둘로 이어지게 되면 제자리로 돌아가고 알린다(`Landing` 의 `taken`). 어긋남의 이름에 리전이 든다(`db>r0/public`, `r0|r1`). "정리"는 리전이 하나면 `wholeSpots`(앞과 같다 — 예시 일곱의 자리는 `tidy.test.ts` 가 지킨다), 여럿이면 `stackedSpots`: 리전마다 따로 놓아 만든 차례대로 위에서 아래로 쌓고(`--tidy-region-gap` 40 = `TIDY_REGION_GAP`), 사용자 · Route 53 · 외부 API 는 이어진 것의 높이(여러 리전에 이어졌으면 그 가운데)에 선다. 사용자와 Route 53 사이는 `--tidy-outside-gap` 80. 멈춘 동안 리전을 옮긴 Deployment 는 다음 한 걸음의 모습으로 보인다(`shownCluster.ts`). 견본 `splitRegions()` · `twentyInTwoRegions()`, 끄는 동안의 프레임은 `e2e/frameMeter.ts` 의 `measureDragging` · `expectSmooth`(두 리전 사이로 끌기 5.4ms). 남은 것: 리전을 건너는 연결에 끼우려고 끄는 동안의 파란 틀은 포인터가 있는 리전인데 실제로는 앞 요소의 리전에 든다. Route 53 이나 사용자에서 이어 놓으면 늘 첫 리전이다
  - SPEC-019 리전에 나누기 (`docs/specs/SPEC-019-route53.md`, **구현 끝 — done 2026-12-27**, 상위 #363 닫음, 남은 것은 수동 QA AC-17 — #385): #364 Route 53 블록과 정책 셋의 계산 → #365 보기 → #366 예시 여덟째와 알아보기
    - #364(PR #375): 종류 `dns`(나누는 곳, 제품 Route 53, 숫자 키 8, 틀 밖). Route 53 은 이름만 풀어 주므로 계산은 사용자 → Route 53 → 리전의 요소를 **사용자마다의 길로 펴서 끝의 요소를 바로 부른 것**으로 센다 — 길과 몫은 `src/sim/routes.ts`(`routesOf` · `routeShares`: 지연 기반 · 가중치 · 장애 조치, 리전마다 옮겨 간 비율 `shifted` 를 받을 자리가 있다), 부르는 곳은 `step.ts` 의 `callsOf`, 결과는 `SimResult.routes`(사용자 · 나가는 연결 · 리전 · 몫 · 흐르는 양). 지연은 사용자의 위치와 그 리전, 타임아웃 · 재시도는 사용자 → Route 53 연결의 값이다. 정책은 Route 53 의 설정(`policy`, 명령 `setSettings`), 가중치 · 주는 나가는 연결의 `weight` · `primary`(명령 `setWeight` · `setPrimary`, 주가 없으면 먼저 이은 쪽) — 모든 연결에 있고 Route 53 밖에서는 쓰지 않는다. 나가는 연결은 리전마다 하나(`regionTaken`). 저장 형식 판 8(`fromVersion7`, 판 7 글자는 `src/test/savedV7.ts`). **나가는 연결이 없는 Route 53 은 막지 않는 문제다**(`validate.ts` 의 `warningsOf` — 블록의 "연결 없음"과 카드의 한 줄. 막으면 놓기만 하고 새로 고친 문서가 열리지 않는다). 눌러 놓으면 사용자들 아래, "정리"가 사용자와 리전 사이의 열로 옮긴다. 놓기 조각은 종류 여덟에서 8px 남는다(`--icon-tool` 26, 단추의 옆 여백 0 — "나누는 곳"이 52px 에 51px). 길의 모양은 아키텍처마다 한 번, 몫은 걸음마다 구한다(#368). E2E 는 `e2e/route53.spec.ts`
    - #365(PR #378): Route 53 보기. 글자는 `src/display/routes.ts` 한곳(`routeRowsOf` 카드의 리전마다의 줄 · `routeAmountOf` 지금 가는 양 · `userLinesOf` 나가는 선에 올리면 뜨는 사용자마다의 줄 · `destinationsOf` 사용자의 "가는 곳"), 비율과 주는 계산의 `routeShares` 로 구한다 — **카드의 비율 · 주는 적어 둔 값이라 멈춘 동안에도 바로 바뀌고 장애 중에도 그대로다. 가는 양과 "가는 곳"만 계산의 결과를 따른다.** 카드의 줄은 `src/panel/LiveRouteRows`(도는 계산은 가는 양만 읽는다, 왼쪽에 리전 이름과 가는 양 · 오른쪽에 지연 / 가중치 칸과 비율 / 주 · 예비와 "주로"), 다른 줄과의 차례는 `elementLines.ts` 의 `{ type: 'routes' }` 줄. 조금이라도 가는 몫은 "0%" 대신 "1% 미만". 나가는 선의 줄은 위치가 아니라 사용자 블록의 이름으로 적는다. 위치의 화면 이름은 `src/display/locations.ts` 의 `LOCATION_LABELS`. 견본 `routedRegions(정책)`(`src/test/architectures.ts` — 예시 여덟째의 값: 한국 초당 300 · 미국 동부 초당 200), 테스트 `src/AppRoute53View.test.tsx` · `e2e/route53-view.spec.ts`. 카드의 차례는 정책 → 리전마다의 줄 → 묶음 "상태 확인" → 알아보기이고, **"지금" 구역과 요소 그래프가 없다**(지나가는 양 하나뿐이고 블록과 그래프 판에 있다 — `SelectedPanel` · `graphView.ts` 의 `GRAPHLESS_KINDS`). 장애 조치의 예비인 줄에는 "주로" 단추만 있다("예비"를 적지 않는다). 고른 뒤의 글자는 리전 둘에서 지연 기반 87 · 14, 가중치 88 · 14, 장애 조치 90 · 15(상한 95 · 16, "알아보기" 묶음까지) — 카드에 줄을 더하면 장애 조치에서 다시 센다. 1280×720 에서 리전 셋 + 접힌 묶음 둘이 스크롤 없이 든다. AC-13(리전 복제와 만날 때)은 #361 에서 한다
    - #366(PR #381): 예시 여덟째 "두 리전에 나눈 서비스"(id `twoRegions`, `src/sim/examples.ts` — 사용자 둘(한국 초당 300 · 미국 동부 초당 200) → Route 53(지연 기반) → 서울과 버지니아의 ALB → EKS → RDS 작게. 지연 기반 80ms 버팀 / 가중치 같은 값 169ms 버팀 / 장애 조치 3.0초 · 서울의 DB 가 먼저 무너짐 — 값의 표는 SPEC-019 "예시 여덟째"). **예시가 값의 기준이고** 테스트 견본 `routedRegions(정책)` 은 예시에서 정책만 바꾼 것이다(`splitRegions` 는 없앴다. 이름이 비슷한 `twoRegions()` 견본은 Route 53 이 없는 두 리전이다). 알아보기 글 둘 "Route 53"(묶음 요소) · "라우팅 정책"(묶음 네트워크)과 "리전"의 "이 앱에서는" — 글은 25개, `ENTRY_OF_PRODUCT` 에 null 이 없고 정책 칸 옆 단추의 항목은 `ENTRY_OF_ROUTING_POLICY`. **리전이 둘인 문서의 글자 상한**: 처음 화면 글자 조각 70 · 굵은 글씨 13, 주 리전이 무너진 뒤 73 · 14, 틀의 글자 18(`e2e/typeCount.ts` 의 `Limits.frames`) — 센 값 그대로라 여유가 없다. 틀이나 블록에 늘 보이는 글자를 더하면 `e2e/type-count.spec.ts` 가 실패한다. 이름 메뉴는 1280×720 에서 예시 여덟째부터 메뉴 안에서 스크롤된다(줄의 높이 44 는 줄일 데가 없다). 넘칠 때만 4px 스크롤바가 보인다(`--menu-scroll-w`), `e2e/doc-menu.spec.ts` 는 스크롤바를 켜고 잰다. 앞 판과 견주는 예시 일곱은 `EXAMPLES_BEFORE_FRAMES`. 모든 예시를 복제하는 테스트는 쓰지 않은 리전을 골라 셋까지 복제한다
  - SPEC-020 리전 장애 (`docs/specs/SPEC-020-region-outage.md`, **구현 끝 — done 2026-12-27**, 상위 #367 닫음, 남은 것은 수동 QA AC-20 · 21 — #385): #368 장애와 상태 확인의 계산 → #370 보기 → #371 예시 아홉째와 알아보기
    - #368(PR #377): 리전 장애와 상태 확인의 계산(리전의 카드의 장애 칸 · 틀 · 선 · 그래프는 #370). 값은 `Region.outage`(시작 · 길이, 길이 null 은 "끝까지", 걸지 않았으면 필드가 없다 — 리전을 복제할 때 따라가면 안 된다)와 Route 53 설정의 `healthCheck`(켬 · 간격 · 임계값). 명령은 `setOutage`(리전의 id, 끄면 null, 켤 때의 기본값 `DEFAULT_OUTAGE`), 상태 확인은 `setSettings`. 시험 길이를 줄여 장애의 시작이 넘으면 시작을 새 길이로 맞춘다. 저장 형식 판 9(`fromVersion8`, 판 8 글자는 `src/test/savedV8.ts` — 다시 만들지 않는다). 아키텍처와 시각에서 읽는 것은 `src/sim/outage.ts`(`outagesAt` · `healthsAt` · `regionClock` · `timedValuesChanged`), 시간의 규칙은 `failover.ts` — 걸음이 들고 다니는 상태가 없다. **장애 중인 리전의 요소와 클러스터는 걸음에서 건너뛴다**: `SimState.elements` 에 멈추기 전의 값이 그대로 남고(끝난 걸음이 거기서 잇는다), 결과는 `readResult` 가 `stopped`(온 양)로 덮어 낸다(온 양 그대로 · 사용률 0 · 실패 비율 1 · 상태는 괜찮음 — 판정하지 않는다, 무너져 있던 것도 풀린다). 그리로 가는 호출과 넣기는 모두 바로 실패한다(`FAILED_AT_ONCE`). 클러스터는 멈춘 걸음을 세지 않는 리전의 시계로 돈다(노드가 뜨는 시각 `upAt` 은 진짜 시각으로 바꿔 낸다). `routes.ts` 는 길의 모양(`all`)과 시각마다의 몫(`ratiosAt`)을 가른다 — 이은 리전에 장애가 없으면 몫을 한 번만 구한다. 돌아오는 중인 리전은 건강한 리전으로 친다(`RouteTarget.healthy`). 화면이 읽을 것은 `SimResult.outages`(지금 장애 중인 리전의 id)와 `SimResult.health`(Route 53 id → 리전 id → `RegionHealth`). 장애 · 상태 확인의 값을 바꾸면 고리가 처음부터 다시 세고(`simLoop.ts`) 바꾼 흔적을 남기지 않는다(`trace.ts` 의 `isTraced`). Route 53 의 카드에는 접는 묶음 "상태 확인"(접힌 한 줄 "30초 × 3번", 펴면 "넘어가는 데 150초 = 30초 × 3번 + TTL 60초"). 계산 테스트는 `src/sim/outage-run.test.ts`. 다른 리전을 건너 부르는 사용자는 장애의 끝을 한 걸음(0.05초) 늦게 본다
    - #370(PR #382): 리전 장애 보기 — 계산은 바꾸지 않았다. 리전의 카드의 장애 절은 `src/region/OutageFields`(스위치 "장애" · "시작" · 스위치 "끝까지" · "길이", 늘 있는 한 줄 "바꾸면 처음부터 다시 돕니다"). 시작 칸의 끝은 그 문서의 시험 길이다 — 숫자 줄의 `max`(`NumberLine.max` → `checkScreenText` 의 넷째 인자)는 문서의 다른 값이 끝을 정할 때만 쓴다. **멈춘 블록**은 `blocks.ts` 의 `isStopped` 로 알고 `outage: true` · 사용률 null · 숫자 "—"다(0% 로 적으면 한가한 것으로 읽힌다). 상태 대신 "리전 장애"(`kinds.ts` 의 `OUTAGE_STATE`)로 읽히고 뜨는 정보는 "리전 장애 — 모두 실패"로 시작한다. 흐린 것은 테두리 · 그림 · 막대 · 숫자뿐이고 이름표와 링은 그대로다. **틀**은 `src/canvas/LiveDiagramFrames` 가 장애 중인가 하나만 읽어 `DiagramFrames` 의 `outage` 로 넘긴다(선과 이름표가 빨강, 이름표 끝에 "· 장애" — `regionText.ts` 의 `withOutage`, 클러스터 안의 경로 `DocPath` 도 같다). **길**은 `src/display/road.ts` 의 `Road.outage`: `failing`(멈춘 리전으로 흐르는 동안 — Route 53 을 지나지 않는 길도. 굵기 그대로 `--color-down`) · `cut`(Route 53 이 건강하지 않다고 판정해 보내지 않는 동안 — 장애가 끝나도 다시 건강하다고 판정될 때까지. 가는 점선 `--cut-dash`), 올리면 뜨는 한 줄은 `outageLineOf`, Route 53 에서 나가는 선의 방식 곁의 리전 이름은 `routes.ts` 의 `destinationRegionOf`. **Route 53 의 카드**의 건강함은 `routeAmountOf(architecture, result, 연결 id)` 가 가는 양과 한 덩이로 낸다("초당 300 · 확인 중 2/3" · "초당 0 · 건강하지 않음", 건강하면 적지 않는다). **그래프**의 구간과 세로선은 `graphView.ts` 의 `outageDataOf`("끝까지"의 끝은 Infinity — 그리는 쪽이 축에서 자른다. 시험 끝을 넘겨 돌면 구간이 축을 따라 이어진다), 돌리기 전에는 구간만 있다. **실패한 요청의 수**는 `src/graph/outageFailures.ts`(장애 중인 리전으로 가는 길과 바로 이은 사용자의 연결에 흐르는 양 ÷ (다시 시도 + 1) — 리전끼리의 호출은 세지 않는다)를 `history` 가 점을 넣는 초마다 더하고(`readOutageFailures(리전 id)`, 처음부터 다시 돌리면 0), 카드의 줄은 `src/region/LiveOutageFailures`(반올림은 `outageFailuresText`). **글자의 상한**: 예시 여덟째의 구성에서 서울이 멈추면 판정 전 69 · 13, 다 넘어간 뒤 73 · 14, 틀의 글자 18 그대로(`e2e/type-count.spec.ts` 의 `TWO_REGIONS_OUTAGE` · `TWO_REGIONS_MOVED`) — "장애"는 이름표와 한 조각이고 "—"는 사용률의 자리라 늘 보이는 글자가 늘지 않는다. 테스트 견본은 `regionOutage(정책, 장애)`(`routedRegions` 에서 서울에 장애를 건 것, 기본 60초 · 끝까지), 테스트는 `src/AppOutage.test.tsx` · `e2e/region-outage.spec.ts`, 카탈로그 "리전 장애". 이 견본은 다 넘어간 뒤 버지니아의 DB(한도 400)가 초당 500 을 못 받아 무너진다(73 · 14 는 그 모습의 것). 멈춘 Deployment 의 "Service 8/8"은 그대로 둔다(판이 멈춘 것이다)
    - #371(PR #383): 예시 아홉째 "리전 하나가 죽는 서비스"(id `regionOutage`, `src/sim/examples.ts` — 여덟째 `TWO_REGIONS` 에서 서울의 장애(60초 시작 · 끝까지)와 버지니아의 셋만 `readyForFailover` 로 바꿔 만든다: API 서버 파드 4 · 자동 확장 켬(최소 4), 노드 최소 2, DB 는 RDS 보통. 2:30 판정 → 3:10~3:50 버지니아의 API 서버가 넘침 → 3:30 다 넘어감 → 파드 8 로 버팀, 실패한 요청은 간격 30초에 약 36,000건 · 10초에 약 18,000건 — 값과 시각의 표는 SPEC-020 "예시 아홉째", `examples-run.test.ts` 가 지킨다). **테스트 견본 `regionOutage()` 는 예시가 아니다**: 여덟째에 장애만 얹은 것이라 값이 다르다(남은 리전이 못 받아 무너지는 모습). 모양이 "일정"이라 5:00 에 멈추지 않고 이어 돈다. **요약**: 무너진 요소가 없고 장애 중인 리전이 있으면 "모두 버팀" 대신 "리전 장애 서울"(한 조각, 무너짐의 색. 둘이면 "서울 · 버지니아") — `summarize.ts` 의 `Summary.outage`(무너진 요소가 있으면 null 이고 "먼저 무너진 곳"이 앞선다). 장애를 무너짐으로 치는 것은 아니다(`firstDown` 은 그대로). 좁은 화면의 요약도 같다. 알아보기 글 둘 "상태 확인"(id `healthCheck`) · "넘어가기"(id `failover`)를 묶음 "네트워크"의 끝에 — 글은 27개. 여는 곳은 Route 53 의 묶음 "상태 확인"의 머리 오른쪽 끝(`GroupLine.learn` → `FieldGroup` 의 `action`, 접혀 있어도 있다 — `ENTRY_OF_HEALTH_CHECK`)과 리전의 카드의 스위치 "장애" 곁(`SwitchField` 의 `aside` — `ENTRY_OF_OUTAGE`. `aside` 가 있으면 레이블을 둘로 나눠 스위치의 이름에 단추의 이름이 섞이지 않게 한다). 리전의 카드에서 "알아보기" 단추는 `exact: true` 로 찾는다("넘어가기 알아보기"와 갈린다). **조작 조각의 폭이 776 → 744**(`--piece-controls-w`): 버지니아가 넘친 동안 요약 조각이 넓어져 조각이 가리는 넓이가 12.14% 가 돼, 상한 12% 를 올리지 않고 줄였다(11.98% — 여유가 거의 없다. 요약이나 문서 이름이 길어지면 넘는다). 작은 그래프가 96px 에서 64px 로 좁아졌다. "전체 보기"가 구석에 드는 경계 1104 는 그대로다. 글자: 처음 화면 70 · 13(여덟째와 같다), 판정 전과 끝까지 돌린 뒤 69 · 13, 버지니아가 넘친 동안 72 · 14 까지(`TWO_REGIONS_FULL`). 이름 메뉴는 방금 것까지 있으면 85px 스크롤된다(예시와 빈 캔버스는 다 보인다)
    - 먼저 떼어 낸 조각 둘(값에 기대지 않아 #359 와 같이 했다. 시간 계산은 #368 이 걸음에, 그래프의 부품은 #370 이 앱에 이었다): 넘어가기의 시간 계산 `src/sim/failover.ts`(PR #372, `Refs #368` — `isOutageAt` · `healthAt` · `shiftedRatioAt` · `failoverMomentsOf` · `failoverSecondsOf`. 장애는 제 길이대로 가고 시험 길이는 세로선의 시각을 거를 때만 받는다), 그래프의 장애 구간과 세로선 부품(PR #373, `Refs #370` — `OverviewData.outage`, `src/graph` 의 `OutageBands` · `OutageMarks` · `outagePlace.ts` · `outageText.ts`, 카탈로그 "그래프의 장애". 그리는 쪽이 구간을 시험 끝에서 자른다. 세로선은 단추라 장애를 건 문서에서만 탭 멈춤이 는다)
- 끝난 스펙: SPEC-014 뜬 화면 틀 (`docs/specs/SPEC-014-floating-layout.md`, done 2026-12-24, 상위 이슈 #302, 하위 #303~#310). 넓은 화면에서 캔버스가 창 전체이고 나머지는 뜬 조각 넷(문서 · 요약 · 놓기 · 조작), 고르면 왼쪽에 카드 하나(지금 → 그래프 → 설정 → 알아보기). 글자 조각 60 · 95, 굵은 글씨 16 이 상한이다
  - 순서: #303 조각 부품과 토큰 → #304 화면 틀 바꾸기 → (#305 안쪽 영역과 가려짐 · #306 요약 · 조작 조각과 트래픽 판 · #308 카드의 구역) → #307 그래프 나누기 → #309 글자의 위계와 세는 테스트 → #310 마무리(구현은 여기까지 다 됨)
  - #303: 부품과 토큰(모양만, 카탈로그 `src/dev/FloatingSections` — 창 1280 · 1024 · 760 의 견본). `src/layout` 의 조각 `Piece`(`place` 가 자리와 이름) · 카드 `Card`(구역 `now` · `graph` · `settings` · `learn`) · 판 `Sheet`(`graph` 는 틀에, `traffic` 은 조작 조각 안에)와 `Floating.css`(틀 `.floating-area`, 캔버스를 까는 `.floating-floor`). 토큰은 `--piece-*` · `--card-*` · `--sheet-*` 이고 안쪽 영역을 구하는 법은 `docs/design.md` "뜬 화면 틀"(px 로만 적는다). 조각에는 `z-index` 를 주지 않는다(안에서 펼친 메뉴가 카드 아래로 깔린다)
  - #304: 화면 틀. 넓은 화면은 `src/layout/WideFrame`(조각 넷 · 카드 · 그래프 띠 · 알림의 자리, 창을 세 줄로 나눠 조작 조각의 높이를 재지 않는다), 좁은 화면은 `App.css` 의 세 줄 그대로. `SettingsPanel` 이 `Card` 에 담기고 고른 것이 없으면 카드째 없다(`--panel-w` 없어짐). 그래프 띠(클러스터 칸도 그 안)는 #307 · #308 전까지 조작 조각 위에 같은 폭으로 뜨고 **처음에 접혀 있다**. 조작 조각은 #306 전까지 두 줄. 문제 목록 화면도 조각 넷이 있고 놓기의 종류와 조작은 꺼져 있다. 놓기 조각에서 끌다가 조각 · 카드 위에 놓으면 놓이지 않는다. 테스트에서 알림 · 그래프 펼치기는 `src/test/frame.ts`, E2E 의 빈 바닥(`emptyFloorPoint`) · 카드(`cardOf` · `cardBodyOf`) · `openGraph` 는 `e2e/docPage.ts`. 조각에 가려지는 블록, 조각에 닿으면 뒤집기(올리면 뜨는 정보 · ＋ 판)는 #305
  - #305(PR #316): 안쪽 영역과 가려짐. 조각에 가려지지 않는 네모는 `src/canvas/innerArea.ts` 하나가 토큰으로 구한다(`Cover`: none · pieces · piecesAndGraph, 카드까지 빼면 `besideCard`). 처음 자리(넓은 화면은 "전체 보기"와 같다) · 전체 보기 · 놓는 자리 · 새 요소 따라가기 · 뒤집기가 모두 이것을 쓴다. 고른 블록 하나가 카드의 자리(자랄 수 있는 데까지)에 걸치면 고를 때와 끌어 놓은 때 한 번 민다(`UncoverPicked`). ＋ 의 종류 판은 `body` 에 그린다(`PickerLayer`, 자리는 `pickerPlace`) — 그 안의 일인지는 `inPlusMenu` 로 본다. E2E 의 네모는 `docPage.ts` 의 `innerAreaOf`.
  - #306(PR #315): 요약 · 조작 조각과 트래픽 판. 요약 조각은 `SummaryPiece`(답이 맨 앞이고 그것만 굵다, 폭 1024 미만은 답과 비용만), 좁은 화면의 위 줄은 `Summary` 그대로. 조작 조각은 `src/controls/ControlsBar` 한 줄이다(작은 그래프는 #307). 첫 발생원의 트래픽과 "모양 · 길이" · 트래픽 판은 `TrafficPart`, 슬라이더의 끝은 `useSliderEnds` 하나를 조각과 판이 같이 쓴다. 펼친 것은 App 의 `openedPart`('nameMenu' | 'cost' | 'traffic' | null, 앞의 `topMenu`) 하나다. 문서 · 요약 조각의 자리는 `Floating.css` 가 정하고 `header` 는 `display: contents` 라 E2E 에서 banner 의 상자를 잴 수 없다(조각을 잰다). 넓은 화면의 모양 · 시험 길이 칸은 판을 열어야 있다: 테스트는 `openTraffic`(`src/test/frame.ts` · `e2e/docPage.ts`), 판이 열린 동안은 같은 이름의 슬라이더 · 숫자 칸이 둘이라 판 안에서 찾는다. 배치 · 굵기 · 포커스는 `e2e/pieces.spec.ts`
  - #308(PR #317): 카드의 구역. `SettingsPanel` 이 머리(종류 그림 · 이름 · 배지 · 지우기) → `now` → 설정(children) → `learn` 을 `Card` 에 담고, 없는 구역은 건너뛴다. "지금"은 `src/panel/LiveNow`(올리면 뜨는 정보와 같은 `tipStore` 의 위 세 줄 + 원인), 배지는 `LiveBadge`. 늘 보이는 칸과 접는 묶음은 `elementLines.ts` · `connectionLines.ts` 의 줄이 정한다(묶음 밖의 줄 = 늘 보이는 칸, 클러스터는 `clusterLines`). 묶음은 모두 접힌 채 시작한다("노드 확장"도). 넓은 화면의 클러스터 칸은 카드의 묶음 "클러스터"(`LiveClusterGroup`, `Cluster` 의 `inCard`), 좁은 화면만 그래프 띠 안(`LiveCluster`). 테스트에서 묶음 안의 칸은 `openGroup`(`src/test/frame.ts` · `e2e/docPage.ts`)으로 먼저 펼친다. 구역의 차례와 칸은 `src/AppCard.test.tsx`, 스크롤과 겹침은 `e2e/card.spec.ts`
  - #307: 그래프 나누기. 기록 하나에서 그릴 값 둘을 만든다: 시험 전체 `OverviewData`(그래프 판 · 작은 그래프 · 좁은 화면의 띠)와 고른 요소 `ElementData`(카드의 "그래프" 구역). `graphView.ts` 의 함수도 `overview…` · `element…` 둘로 갈린다. 그래프 판은 `WideFrame` 의 `graph` 에 `Sheet` 로 펼친 동안만 있고, 여닫는 것은 조작 조각의 작은 그래프(단추 "그래프")와 G 다. 범례 줄은 좁은 화면의 띠(`GraphStrip`)에만 있고, 판과 카드는 지금 이름표에 선의 이름만(값은 포인터를 올렸을 때). 클러스터 · 발생원 · 연결 · 여럿의 카드에는 그래프가 없다. 카드 · 알림 · "전체 보기"가 멈추는 높이는 `Floating.css` 의 `--covered-bottom` 하나(카드의 `aboveGraph` 없어짐)이고 안쪽 영역의 셈과 같다. 조작 조각의 폭 776(#371 부터 744). 테스트에서 여닫는 단추는 `graphButton`(`src/test/frame.ts`) · `graphButtonOf`, 두 그래프는 `overviewOf` · `elementGraphOf`(`e2e/docPage.ts`). 견본의 선도 `data-line` 이라 그래프의 선은 `.graph-lane` 안에서 찾는다
  - #309(PR #340): 글자의 위계와 세는 테스트. 글자 조각 · 굵은 글씨 · 가리는 넓이는 `e2e/typeCount.ts` 가 세고(화면 점검 때의 법) `e2e/type-count.spec.ts` 가 스펙의 상한과 견준다 — 무너진 뒤에도 같은 상한이고, 시계는 `page.clock` 으로 멈춰 손으로 넘긴다. **넘으면 상한을 올리지 말고 글자를 줄인다**(무너진 뒤의 글자 조각은 59 로 여유가 하나다). 넓은 화면에서만 보통 두께인 부품(상태 배지 · 클러스터 틀의 머리 · 문서 이름 단추 · 전체 보기)은 `Floating.css` 한곳. 가로 조각의 높이 46, 비용 단추는 늘 "$0.50/시간"(읽히는 이름은 "비용 시간당 …"). Esc 로 풀 때의 포커스는 `CanvasPlacement.focusSelection`(블록 · 틀의 머리 · 캔버스로 돌아간다), 키보드만으로 하는 흐름은 `e2e/keyboard-flow.spec.ts`
  - #310(PR #342): 마무리. 그래프의 이름표가 선을 덮지 않는다 — 시험 전체의 그래프(그래프 판 · 좁은 화면의 띠)는 시각의 줄에 한 줄(`GraphFrame` 의 `labels="above"`, 띠는 #347 · PR #352), 카드의 요소 그래프는 선의 이름이 그래프 위의 한 줄(`.graph-names`)이고 포인터의 값만 세로 선 옆(`beside`). React Flow 가 잰 블록 크기를 `Canvas` 가 받아 두었다가 새 요소에 싣는다(`toFlow` 의 `sizes` — 없으면 고를 때마다 블록이 다시 잴 때까지 숨어 포커스가 떨어지고 누른 키가 사라진다). ＋ 의 종류 판은 제 블록을, 올리면 뜨는 정보는 펼친 판(트래픽 판 · 비용 내역 · 이름 메뉴)을 비킨다(`pickerPlace` · `placeTipClearOf`). 되돌리기로 고른 것이 사라지면 포커스는 `App` 의 `travel` 이 옮긴다. 프레임은 `e2e/frameMeter.ts` 의 `measureFrames`(한 프레임에 메인 스레드가 쓴 CPU 시간을 16.7ms 와 견준다 — 간격은 CI 에서 흔들려 견주지 않는다. SPEC-015 AC-28 · SPEC-017 AC-27 도 이것으로), 전체 흐름은 `e2e/floating-flow.spec.ts`. 남은 것은 수동 QA(AC-39 · 40)와 릴리스 PR 의 "새로운 기능" 글(AC-41)
- 끝난 스펙(v0.4, done 2026-12-24)
  - SPEC-015 길의 굵기와 바꾼 흔적 (`docs/specs/SPEC-015-roads.md`, 상위 #319): #320 길의 굵기 → #321 넘침 · #322 끼워 넣기 → #323 바꾼 흔적 → #324 마무리. 요소를 지울 때 앞뒤를 다시 잇지 않는다
    - #320(PR #339): 길의 굵기. 연결 선의 굵기가 흐르는 양이다 — `src/display/road.ts`(`roadOf`: 2 + 0.3 × √초당, 16px 까지, 0.1 단위. 굵기를 구하는 곳은 여기 하나이고 길 위에 얹는 것도 이 굵기에서 나눈다), 계산의 1초마다만 다시 세는 저장소 `src/canvas/roadStore.ts` · `RoadContext.ts`(값이 그대로인 연결은 앞 객체를 줘 다시 그리지 않는다), `ConnectionEdge` 가 무리의 `--road-w` 로 받아 150ms 에 바꾼다. 흐르는 길은 옅은 먹의 면 + 먹색 화살촉, 넣기 · 꺼내기는 끊긴 길, 고른 연결은 몸통 둘레의 테두리(화살촉의 밑변에서 끝난다), 누르는 자리는 길의 양쪽 8px 씩. 견본은 카탈로그 "길의 굵기"(`src/dev/RoadSections`), E2E 는 `e2e/road.spec.ts`. 양쪽으로 이어진 두 요소(순환)와 문제 목록 화면의 길은 없는 상황이라 스펙에서 뺐다
    - #321(PR #343): 넘침. 원인인 요소로 들어가는 호출에서 못 받는 몫이 빨간 줄이다 — `src/display/road.ts`(`roadsOf`: 연결마다의 길, `flowLineOf`: 올리면 뜨는 한 줄). 원인은 스스로 떨어뜨리지 않을 때가 많아(앞 요소의 한도가 같이 줄어 앞에서 타임아웃된다), 원인을 따라 무너진 앞 요소들이 못 보낸 만큼을 길을 거슬러 "늘림 값"으로 센다(큐 너머로는 가지 않는다). 넘치는 길의 굵기와 "초당 N"은 흐른 양이 아니라 **오려던 양**이다. 이름표는 한 요소에 하나이고(자리는 `src/canvas/overflowPlace.ts`) 여럿이 넘쳐 들어오면 "합쳐 초당 N / 한도 N". 빨간 줄과 이름표는 모든 길 위의 층(`EdgeLabelRenderer`)에 그린다. 모든 연결에 올리면 흐르는 양이 뜬다(`src/element/ConnectionTip.tsx`). 무너진 뒤의 글자 조각이 60/60 이라 캔버스에 글자를 더할 자리가 없다. 넘긴 것(#324): 몫이 클 때 줄 끝의 울퉁불퉁함, 여러 길 가운데 하나만 넘칠 때의 "초당 N", 쌓이는 중의 "오류율 0% 인데 못 받음"
    - #322(PR #345): 끼워 넣기. 명령 `insertElement` 하나가 연결을 지우고 요소를 놓고 둘을 잇는다(끼울 수 있는지는 `canInsert` — 명령이 받아들이는지로 물어 잇기 규칙이 한곳이다. 끌어온 블록은 `insertMoved` 로 옮긴 것까지 한 단계). 놓이는 자리는 명령이 정한다: 앞뒤 블록의 한가운데, 겹치면 가로 연결은 바로 아래 · 세로 연결은 바로 오른쪽으로. 끌기의 판정과 표시는 `src/canvas/useInserting.ts`("연결 위" = 그 점의 맨 위가 연결의 누르는 자리), 끼워질 연결은 `insertStore` 하나를 선(파랑 `--color-insert`) · 안내(`InsertHint`) · 끄는 블록(옅어짐)이 읽는다. 끄는 동안의 한 줄은 `PointerNote` 가 놓는다. 연결을 고른 채 숫자 키는 `App` 의 `insertByDigit`. E2E 는 `e2e/insert.spec.ts`. 넘긴 것: 끼워 넣으면 있던 연결의 id 가 없어지고 새 id 둘이 생겨 "전의 굵기"를 id 로 찾을 수 없다(#323), 아래로 비킨 요소로 가는 선이 앞 블록의 이름표를 지난다(#329), 끼울 수 없다는 알림이 다음에 끼운 뒤에도 남는다
  - SPEC-016 구성도 틀 (`docs/specs/SPEC-016-diagram-frames.md`, 상위 #325): #326 틀 그리기 → #327 틀의 뜻(영역 띠 · 알아보기 글 넷) · #328 맞는 자리에 놓이기 → #329 정리 → #331 마무리, #330 블록의 숫자 하나는 따로. Lambda 는 프라이빗 서브넷, 가용 영역은 클러스터 틀의 노드 띠로, 옛 문서는 저절로 정리하지 않는다
    - #326(PR #344): 구성도 틀. 드는 자리는 제품 표의 `network`(`src/sim/products.ts` 의 `NetworkPlace` — 빠뜨리면 컴파일이 안 된다), 네모는 `src/frames/diagramRects.ts`(`diagramFramesOf`: 서브넷이 블록과 클러스터 틀을, VPC 가 서브넷을, 리전이 VPC 와 SQS 를 여백 20 으로 감싼다. 드는 것이 없으면 틀도 없다), 그리기는 `DiagramFrames`(클러스터 틀보다 뒤, 포인터를 받지 않는다). 전체 보기와 처음 자리는 리전 틀까지 맞춘다. 예시의 자리를 바꾸면 앞의 자리를 `src/test/examplesBeforeFrames.ts` 에 더하고, 간격으로 재는 E2E 는 `openTwoRows` 로 앞의 자리를 연다. **글자 세기에서 틀의 이름표는 상한과 따로 센다**(다섯까지, SPEC-016 "블록의 숫자"). 넘긴 것: 예시 여섯의 자리(#328 — 서브넷 틀이 18px 겹치는 셋, 틀 밖이어야 할 것이 안에 있는 둘)와 "큐로 나눈 비동기 작업"의 첫 화면 배율이 0.75 로 준 것(#328 에서 세로 간격을 줄여 0.9 위로)
    - #327 · #330(PR #349): 틀의 뜻과 블록의 숫자 하나. 블록의 숫자는 막대와 같은 값 하나이고(큐는 대기 시간 ÷ 기다려도 되는 시간, 끝이 없으면 "막힘", 접근성 이름은 "대기 40%") 나머지 값은 `tips.ts` 에 있다. 카드의 "지금"은 `nowRowsOf` 가 사용률 · 거절을 빼고 "쌓임 · 응답 시간"을 한 줄로 합쳐 셋을 지킨다(줄을 더하면 높이 720 에서 replicas 가 밀린다). 틀의 글자는 `FrameWord`(단추, 올리거나 포커스를 주면 알아보기의 한 줄, 그 밖에는 빈 곳과 같다 — Shift 를 누른 동안은 포인터를 받지 않는다), 영역 띠는 `ZoneBand` 와 `zoneNodes.ts`. 이름표가 가리키는 항목은 `entryOf.ts` 의 `ENTRY_OF_FRAME` · `ENTRY_OF_ZONE`. 알아보기는 묶음 넷(네트워크: 리전 · 가용 영역 · VPC · 서브넷) · 글 23개. 글자 조각은 무너진 뒤 57/60, 틀의 글자(이름표 다섯 · 가용 영역 · 영역 이름 셋)는 따로 9/9. 블록보다 앞의 탭 멈춤이 일곱 늘었다
  - SPEC-017 클러스터 안으로 들어가기 (`docs/specs/SPEC-017-inside-cluster.md`, 상위 #332): #333 안쪽 그림의 바탕(프레임 먼저 재기) → #334 안쪽 화면 → #335 들어가고 나오기 → #336 안에서 고르기 → #337 마무리. 들어가는 키는 `E`, design.md 원칙 5 를 "흐름과, 상태가 바뀌는 순간"으로 넓힌다
    - #333(PR #338): 안쪽 그림의 바탕. `src/inside` — `iso.ts`(등각의 식: 화면 x = (x − y)·cos30, y = (x + y)·sin30 − z, 상자의 면 셋과 윤곽), `insidePlace.ts`(`placeInside` — 영역의 띠 → 노드 판 → 파드 상자 → Pending 의 자리, 돌려주는 차례가 곧 그리는 차례. 그리는 끝은 파드 16 · Pending 8 · 노드 30), `insideSize.ts`(비례는 여기에만), SVG 부품 `InsideCluster`(`data: ClusterData`, `utilizations`: Deployment 이름 → 사용률). 찬 높이는 맨 바깥의 CSS 변수(`--fill-N`)로만 바꾼다 — 면마다 transition 을 걸면 프레임을 놓친다(35ms). 견본은 카탈로그 "클러스터 안"(`src/dev/InsideSections`). 상태의 모양 · 빨강 · 고르기는 #334 부터
    - #334(PR #341): 안쪽 화면의 상태. 그릴 값은 `insideView.ts` 의 `InsideData`(`ClusterData` + Deployment id 마다의 사용률 + 기다리는 까닭 `waitingFor`)이고 `createInsideReader()` 가 읽는다(바뀐 것이 없으면 앞의 객체, 사용률만 바뀌면 `cluster` 는 그대로). 파드는 `ClusterPod.deployment`(요소 id)로 가른다 — 이름은 같을 수 있다. 찬 높이의 전환은 `--fill-N` 을 `CSS.registerProperty` 로 등록해 `.inside` 하나에만 건다(면마다 걸지 않는다). 그림이 처음 본 것은 움직이지 않고 그 뒤에 생긴 판과 파드만 한 번 움직인다(`settled.ts`). 떠 있는 Pending 은 바닥의 제 자리와 점선, 곁에 까닭 한 줄("노드 최대", "노드보다 큰 파드", "노드를 기다림"). 프레임을 재는 도구는 `docs/audit/inside-frames/measure.mjs [포트]`(빌드에 들지 않는다). 판의 깊이는 가장 작은 파드 기준 그대로 둔다. 아직 카탈로그에서만 보이고 앱에는 #335 에서 붙인다
    - #335(PR #346): 들어가고 나오기. 층은 `LiveView` 의 `layer`('outside' | 'inside')이고 안에서 고른 것은 `insideSelection`(바깥의 고른 것은 그대로 둬 나오면 전과 같다). 안에 있는 동안 바깥 캔버스는 치우지 않고 `inert` 로 두며(자리 · 배율이 남는다) 계산 고리의 알림만 끊는다 — `src/loop/gatedLoop.ts`(계산은 그대로 돈다). 안쪽 화면은 `src/inside/InsideStage.tsx`(끌어 밀기 · 휠과 두 손가락 확대 · "전체 보기", 보는 자리는 저절로 맞추지 않는다. 셈은 `canvas/viewport.ts` 의 `zoomAround` · `followFingers` · `wheelFactor`), 앱에 붙이는 것은 `LiveInside`. 층이 바뀌는 움직임은 `src/layout/layerMotion.ts`(클러스터 틀의 네모에서 창 전체로 clip-path 300ms `--motion-layer`, 동작 줄이기면 바로). 들어가는 단추는 `inside/EnterButton`(틀의 머리 · 카드), 경로는 `doc/DocPath`(문서 이름을 누르면 나간다, 안에서는 이름 메뉴가 없다), 막대의 범례는 `inside/BarLegend`. 키 `E` 와 안에서 받는 키는 `controls/shortcuts.ts` 의 `layers`(숫자 키 · 끼워 넣기는 바깥에서만). 안쪽 화면의 글자 상한은 "고른 뒤"의 것(95 · 16 · 32%)이고 `e2e/type-count.spec.ts` 가 센다. E2E 는 `e2e/inside.spec.ts`. 넘긴 것: 그림의 노드 · 파드 고르기와 카드의 중복 정리(#336), 파드 300 의 프레임 · 폭 760 의 그림 크기 · Safari/Firefox(#337)
    - #336 · #337(PR #348): 안에서 고르기와 마무리 — SPEC-017 의 구현 끝(done, 남은 것은 수동 QA AC-28 · 29 와 릴리스 PR 의 글 AC-30). 안에서 고른 것은 `src/inside/insidePick.ts` 의 `InsidePick`(클러스터 · Deployment · 노드)이고 바깥의 `Selection` 과 따로다. 고른 노드가 아직 있는지는 계산의 결과로 본다(App 의 `nodeGone`). 포인터 아래의 것은 `insideTarget.tsx` 가 그림의 DOM 에서 찾고, 누르기와 밀기는 `InsideStage` 의 `useDrag` 가 6px 로 가른다. 안의 카드에는 묶음 "클러스터"가 없고(그림이 그 일을 한다) `LiveClusterLists`(Deployment · 노드 목록)와 `NodePanel`(고칠 칸 없음)이 있다. 파드 최대에 걸린 것은 `panel/LivePodCap` 이 Deployment 카드의 한 줄로 보인다. 프레임은 `largeCluster()`(`src/test/architectures.ts`, 노드 30 · 파드 300)로 재어 5.3ms. E2E 는 `e2e/inside-pick.spec.ts`(그림을 누르기 전에 들어가는 움직임이 끝나길 기다린다), 컴포넌트는 `src/AppInsidePick.test.tsx`. 노드가 많으면 옆면의 이름으로 글자 상한을 넘는다(노드 30 에서 글자 조각 101) — 상한은 "자동 확장하는 API"에서 잰다
    - #328 · #329(PR #350): 맞는 자리와 정리. 어긋남과 가장 가까운 맞는 자리는 `src/edit/fit.ts`(`misfitsOf` · `nearestFit` · `fitToward`, **앞에 없던 어긋남만 본다**, 찾는 거리 `REACH` 는 블록 여섯의 폭), 눌러 놓는 자리는 `home.ts`, 정리는 `tidy.ts`(명령 `tidy`, 띄움은 `--tidy-*` 와 같은 값). 끌기는 놓을 때 `moves.ts` 의 `land`, 화살표는 `nudge`, 끄는 동안의 파란 틀과 점선 네모는 `src/canvas/dragPreview.ts` 가 같은 규칙으로 구한다. 예시의 자리는 정리한 자리 그대로다(`tidy.test.ts` 가 지킨다) — 예시에 요소를 더하거나 정리의 규칙을 바꾸면 예시의 자리도 같이 바꾼다. 옛 자리는 `examplesBeforeFrames.ts`(앞 버전에서 저장한 예시와 견주는 테스트용). 넓은 화면에서 맞출 때의 둘레 여백은 1(`FRAMED_PADDING`, 좁은 화면은 48). 어긋난 문서의 알림을 닫은 것은 `WorkDocument.tidyDeclined`(브라우저 저장소에만, 저장 형식은 그대로). "전체 보기" · "정리"가 구석에 드는 폭은 1104 부터(`wideScreen.ts` 의 `cornered`). 놓은 자리 그대로를 재는 E2E 는 `openBlank` 로 빈 캔버스에서 하고, 1280 에서 사용자 · ALB · 큐는 카드에 가려지니 카드가 뜬 채 누르는 테스트는 가려지지 않는 블록을 쓴다. 틀의 네모를 구하는 순수 함수는 #331 에서 `src/frames` 로 옮겼다
    - #323 · #324(PR #351): 바꾼 흔적과 마무리 — SPEC-015 의 구현 끝(done, 남은 것은 수동 QA AC-29 · 30 과 릴리스 PR 의 글 AC-31). 견주기는 `src/display/trace.ts`(순수), 6초와 묶음은 `src/canvas/traceStore.ts` — App 이 고리에 넘기기 전에 `changing()`, 편집 상태가 바뀐 뒤 `edited()` 를 부른다. **길의 양은 앞뒤 모두 대기열을 비운 한 걸음(`getNextResultWithoutWaiting()`, `step.ts` 의 `withoutWaiting`)으로 센다**: 그대로 세면 쌓인 것이 한꺼번에 흘러 "500 → 640"이 된다(막대의 눈금은 화면에 있던 값 그대로). 끼워 넣기는 id 가 아니라 모양(A → 사이 → B)으로 전의 길을 찾는다. 옮기기(끌기 · 화살표 · 정리) · 이름 · "처음부터"는 흔적을 남기지 않고, 트래픽 · 시험 길이는 떠 있던 흔적을 지운다. 막대의 눈금과 흔적의 이름표도 `role="img"` 라 테스트에서 연결은 이름(호출 · 넣기 · 꺼내기)으로 센다. E2E 는 `e2e/trace.spec.ts`(시계를 멈추고 손으로 넘긴다)
    - #331(PR #353): 마무리 — SPEC-016 의 구현 끝(done, 남은 것은 수동 QA AC-28 · 29 · 30 과 릴리스 PR 의 글 AC-31). 영역 띠는 클러스터 틀의 오른쪽 끝(큐로 오가는 선이 왼쪽 아래를 지난다). 틀의 네모 · Service 이름표 · 선이 닿는 자리의 순수 함수는 `src/frames`(린트로 막음) — `src/edit` 는 `src/canvas` 를 부르지 않는다. 이어 놓기와 끼워 넣기는 **연결을 먼저 넣은 틀로 자리를 고른다**(`commands.ts` 의 `withConnections` — 클러스터 틀은 Service 이름표만큼 넓어진다). `placeAtHome` 에는 x · y 만 넘긴다(앞 요소를 통째로 넘기면 id 까지 덮여 새 블록이 그 요소와 같이 움직였다). 새 블록이 겹치지 않는 것은 `fit.test.ts` 가 예시마다 모든 명령으로 본다. "정리"를 누른 문서에는 "틀이 겹칩니다"를 다시 띄우지 않는다. 끄는 동안의 프레임은 `e2e/frame-placement.spec.ts`(맞는 자리가 없는 곳 약 7ms)
- 큰 목표(2026-12-22): **AWS 의 쿠버네티스 환경(EKS)을 거의 같게 UI 로 본다** — `docs/ideas/eks-like-view.md`, 방향을 고르는 페이지 `docs/sian/eks-v1.html`(https://claude.ai/artifact/GpUTL8B4KWKu4mzBu8joUd, `picks/eks-v1`: 무엇을 같게 · 클러스터를 그리는 법 · 먼저 할 것 · 화면의 말)(지금과 실제의 차이 표, 갈 길 다섯: 클러스터 하나에 워크로드 여럿 → 요청량·인스턴스 종류·가용 영역 → 파드 상태·이벤트 → 사건 → 매니페스트). v0.2 는 그대로 끝내고 v0.3 으로 간다. 방향은 넷 다 추천안으로 정함(2026-12-22): 가상으로 같게(실제 클러스터를 읽지 않는다) · 클러스터는 캔버스 위의 큰 틀 · 먼저 "클러스터 하나에 워크로드 여럿" · 화면의 말은 쿠버네티스의 말 그대로. v0.3 ① 시안 `docs/sian/workloads-v1.html` 은 셋 다 추천안으로 골라 SPEC-010 이 됨
- 끝난 스펙: SPEC-012 노드의 크기 (`docs/specs/SPEC-012-node-sizing.md`, done 2026-12-23, 상위 이슈 #267, 하위 #268~#273, 수동 QA AC-24·32 와 AC-21·22·23·30 의 눈으로 보기가 남음 — `docs/qa-checklist.md`). Deployment 의 요청량(`requests.cpu` · `requests.memory`)과 클러스터의 인스턴스 종류로 노드의 자리를 재고("노드당 파드 수"는 없어짐), 클러스터 칸에 노드마다의 막대와 가용 영역 셋의 묶음을 그린다. 저장 형식 판 6. 시안 `docs/sian/sizing-v1.html`(넷 다 추천안), 조사 `docs/ideas/node-sizing.md`
  - #268(PR #283): 부품(모양만, 카탈로그 `src/dev/SizingSections`). 노드 상자는 두 줄(이름 + CPU 막대 / 파드 칸 + 메모리 막대)이고 영역 셋의 묶음(`ZoneGroups`)으로 놓인다. 막대의 이름은 범례에 한 번, Pending 과 걸린 까닭은 스크롤 밖의 한 줄(`.cluster-stuck`). 스크롤 없이 드는 노드는 그래프 옆 6 · 아래 6 · 폭 390 에서 3. 빈자리 칸은 그리지 않는다(열린 질문 1). 패널의 문장은 `src/panel/sizingText`
  - #269(PR #284): 요청량(`ComputeSettings.requests`) · 인스턴스 종류(`NodeSettings.instanceType`)와 저장 형식 판 6. 표는 `src/sim/instances.ts`, 자리 재기는 `src/sim/room.ts` 하나(`fitOf` 가 놓이는 수와 먼저 차는 것), 결과는 `ClusterResult.instanceType` 과 노드마다 `used`. 명령 `setInstanceType`(요청량은 `setSettings`). 앞 판을 열 때 노드당 파드 수 4 는 지금의 기본 요청량(450m · 1,024Mi), 그 밖은 내림한 CPU 와 256Mi(열린 질문 3). 앞 판과 같은지는 `src/test/v5Runs.ts` 와 견준다(고치기 전의 계산으로 뽑은 것 — 다시 만들지 않는다), 판 5 글자는 `src/test/savedV5.ts`. 클러스터 패널의 "노드당 파드 수" 칸은 빠졌다
  - #270(PR #288): 설정 패널의 요청량 두 칸(접는 묶음 밖)과 클러스터의 "인스턴스 종류". `linesOf(element, instanceType)` 는 클러스터의 인스턴스 종류를 같이 받는다. 한 줄의 글자는 `src/panel/sizingText` 가 계산과 같은 `fitOf` 로 잰다. 점으로 이은 레이블은 점 뒤에서 줄이 바뀌고, 긴 인스턴스 종류는 닫힌 칸에서 말줄임. 높이 720 에서 두 패널 모두 처음부터 패널만 스크롤한다(SPEC-008 AC-20 이 바뀜). 도는 중에 바꾸는 테스트는 `src/sim/sizing.test.ts`.
  - #271(PR #289): 클러스터 칸을 노드의 크기에 이음. 그릴 값은 `ClusterData` 하나(앞의 빈자리 칸 모양과 `Sized…` 이름은 없어짐), 까닭 "노드보다 큰 파드"와 "노드 최대"의 판정은 `src/display/shownCluster.ts`(`oversizedIn` · `isNodeCapped` — 노드보다 큰 파드뿐이면 노드 최대가 아니다. 틀의 머리와 칸이 같이 쓴다). 노드 6 + Pending 이 스크롤 없이, 넘치면 노드만 스크롤(넘칠 때만 스크롤바). 폭 1024 의 그래프는 312px 이고 긴 이름표는 CSS 가 그래프 안으로 물린다
  - #272(PR #287): 예시 "메모리가 먼저 차는 워커"(일곱째, id `memoryWorker` — m7g.large 에서 노드 2 → 5, r7g.large 면 1 → 2, 값은 SPEC-012 "예시")와 알아보기의 글 여섯 항목. 판 5 와 견주는 예시는 `src/test/examplesInV5.ts` 의 여섯. 이름 메뉴는 1280×720 에 예시 일곱 + 방금 것이 한계다(더하면 메뉴 안에서 스크롤)
  - #273: 마무리. 전체 흐름은 `e2e/sizing-flow.spec.ts` — "자동 확장하는 API"의 메모리 요청을 3,072Mi 로 키우면 노드가 2 → 5, r7g.large 로 바꾸면 1 → 3, 새로 고쳐도 남는다. 프레임은 스펙 전의 빌드와 견주어도 16.7ms. 쓰이지 않던 명령 `setRequests` 를 지움. 고르는 줄의 `field` 는 받지 않았을 때 알릴 범위의 이름인데, 고르는 줄에서 나는 거절은 제 문장이 있는 `podMinZero` 뿐이라 그대로 둔다(#273 에서 모두 골라 확인). 릴리스 PR 에서 `src/release/notes.ts` 에 이 기능의 글을 넣는다(AC-31)
- 끝난 스펙: SPEC-013 비용 보기 (`docs/specs/SPEC-013-cost.md`, done 2026-12-23, 상위 이슈 #274, 하위 #275~#280, 수동 QA AC-26·27·28 과 16배속에서 값이 바뀌는 잦기가 남음 — `docs/qa-checklist.md`, AC-25 는 릴리스 PR 에서). AWS 공개 요금(서울 · 온디맨드)으로 지금 구성의 시간당 · 한 달 값을 어림한다: 위 줄의 비용 단추 → 누르면 내역. 노드의 값은 SPEC-012 의 인스턴스 표에 더한다. 시안 `docs/sian/cost-v1.html`(https://claude.ai/artifact/Y2CCZyVSm5UzoU7efyGDzw, 넷 다 추천안), 생각 `docs/ideas/cost.md`, 조사 `docs/ideas/aws-prices.md`
  - #275(PR #282): 부품(모양만, 카탈로그 `src/dev/CostSections`). `src/cost` 의 글자(`costText` — 값의 표기 · 센 법 · 패널의 한 줄), 비용 단추 `CostButton`, 내역 `CostBreakdown`(그릴 값 `CostRow`). 위 줄의 배치는 `.cost-menu` 가 있을 때만 걸린다. 짧은 글자("$0.50/시간")는 폭 1024 미만. 앱에는 #277~#279 에서 붙인다
  - #276(PR #286): 요금 표와 계산(화면 없음). 제품의 값은 `src/sim/prices.ts`(`PRICES`, 확인한 날짜 `PRICES_CHECKED_ON`), 노드의 값은 `INSTANCES[종류].hourlyPrice`. `costOf(아키텍처, 결과)`(`src/sim/cost.ts`)가 줄 목록 · 합 · 한 달을 낸다: 줄은 `unit` 으로 갈리고 센 것의 수를 그대로 담는다, 값이 0 인 줄도 있다, 클러스터는 첫 Deployment 의 자리에 한 줄(`id: null`). Lambda 의 시간은 결과의 `serviceTime`(한 건에 걸리는 시간 — 뒤 요소를 기다린 시간도, 대기열은 빼고). 기준 예시의 손 계산은 스펙 "기준 예시의 값" — 세는 법을 고치면 그 표부터 다시 푼다
  - #277(PR #290): 위 줄의 비용 단추. 다시 세는 때는 `src/cost/costStore.ts`(`createCostStore(loop)` — 계산의 1초마다 · 처음부터 · 고친 순간, 그 사이에는 같은 `Cost` 객체)가 정하고, 고친 뒤의 값은 고친 구성으로 한 걸음 간 결과(고리의 `getNextResult()`)로 센다. 자리와 이름만 바꾸면 다시 세지 않는다. 위 줄의 줄 수와 넘침은 `e2e/cost.spec.ts`
  - #278(PR #293): 내역. `LiveCost` 가 단추와 `CostBreakdown` 을 같은 `Cost` 로 그리고, 줄은 `src/cost/costRows.ts`(계산의 줄 → 이름 · 제품 · 센 법, 이름이 제품과 같으면 한 번만). 위 줄에서 펼친 것은 App 의 `topMenu`('nameMenu' | 'cost' | null) 하나라 이름 메뉴와 같이 열리지 않고, 키 표의 `Overlay` 에 'cost' 가 있다. 여닫는 규칙은 이름 메뉴와 같다(밖 누르기는 `src/controls/useOutsidePress.ts` 를 ＋ 의 판까지 셋이 쓴다). 열면 포커스가 줄 목록으로 간다
  - #279(PR #291): 설정 패널의 값 한 줄. 요소 패널의 제품 바로 아래에 단가(값은 `PRICES`, 제품의 세는 법마다 어느 글자인지는 `src/panel/priceText.ts`), 클러스터 패널의 "인스턴스 종류" 목록에 시간당 값과 칸 아래 고른 종류의 값 한 줄(닫힌 칸에서는 값이 말줄임된다). 흐르는 양에 따라 바뀌지 않는다(`costOf` 를 부르지 않는다). 높이 720 에서 클러스터 패널이 넘치는 양은 60px(패널만 스크롤)
  - #280: 마무리. 전체 흐름(AC-23)은 `e2e/cost.spec.ts` 의 끝. 비용을 읽는 E2E 는 멈춘 화면에서만 읽는다 — "자동 확장하는 API"는 노드를 1:15 와 1:30 에 하나씩 불러 도는 동안의 값은 16배로 실제 1초쯤이면 지나간다. 끝까지 돌리면(5:00 에 저절로 멈춤) 노드 셋 · $0.94 로 그대로다. 인스턴스 종류를 바꾸면 클러스터가 처음 상태로 맞춰져 노드 수도 바뀐다. 내역은 폭 360 까지 지킨다(320 은 스펙 "내역")
- "새로운 기능"의 글은 릴리스 PR 에서 넣는다(버전을 올리기 전에 넣으면 배포본의 창에 먼저 보인다). SPEC-014 의 AC-41 도 v0.4 릴리스 PR 에서
- 끝난 스펙: SPEC-011 요소 알아보기 (`docs/specs/SPEC-011-learn.md`, done 2026-12-23, 상위 이슈 #250, 하위 #251~#255, 수동 QA AC-7·29·30·31 이 남음 — `docs/qa-checklist.md`). 요소 · 연결 · 쿠버네티스의 말 19개의 역할과 언제 쓰는지를 설정 패널의 묶음 "알아보기"와 알아보기 창(키 `I`)에서 읽는다. 시안 `docs/sian/learn-v1.html`(넷 다 추천안). **글의 원고는 `docs/learn/entries.md` 이고 코드는 그것을 옮긴다 — 글을 고칠 때는 원고부터**, 공식 문서와 견준 기록은 `docs/learn/check.md`.
  - #251: 글과 가리키기(화면 없음). 글 19개는 `src/learn/entries.ts`(`ENTRY_BY_ID` · `ENTRIES` · 묶음마다 `ENTRY_SECTIONS`, 백틱은 원고 그대로), 원고와 같은지는 `entries.test.ts` 가 `src/test/learnDraft.ts` 로 읽어 견준다. 고른 것 → 항목은 `src/learn/entryOf.ts` 의 표(요소는 제품으로 `ENTRY_OF_PRODUCT` — 제품·방식을 더하면 타입이 빠진 것을 잡는다). `K8S_WORDS` 의 Deployment·Pending 한 줄은 항목의 `one` 을 읽는다
  - #252: 알아보기 창. 여는 길은 `useLearn` 의 `open()`(마지막에 본 항목)·`openAt(id)`, 닫는 길은 `LearnDialog` 의 ref `close()`. `dialog` 와 키 표의 `Overlay` 에 'learn'. 창을 여는 것은 바깥의 layout effect 라, 창 안에서 배치가 있어야 하는 일(목록 스크롤)은 `useEffect` 로 한다. 놓기 줄은 1280×720 에 약 10px 남는다
  - #253(PR #261): 여는 곳과 키. 키 `I` 가 여닫는다(키 표의 `toggleLearn` — 글자·숫자·고르는 칸에서는 받지 않고, 알아보기 창이 떠 있을 때도 받는다. App 의 `toggleLearn` 이 `LearnDialog` 의 ref 로 닫는다). 좁은 화면은 캔버스의 "전체 보기" 옆 단추(`src/canvas/CanvasButtons`). 단축키 목록은 열일곱 줄이 720 에 들게 줄 여백을 반으로 줄였다. E2E 의 `elapsedSeconds` 는 창에 가려진 지난 시간도 읽는다(`includeHidden`)
  - #254(PR #263): 패널의 묶음 "알아보기"(`src/panel/LearnGroup`)와 "더 보기"·방식 옆 단추(`LearnOpener`, 항목은 줄의 값 `SelectLine.learn`). 처음 펼침과 저장 키는 `useGroupFolds` 의 표 `FOLD_GROUPS` — 저장하는 것은 "알아보기"뿐(`bottleneck.learnFold`), 확장 묶음은 새로 고치면 처음으로. 넓은 화면에서 고른 것이 있으면 이름이 "알아보기"인 단추가 둘(놓기 줄·패널)이라 테스트는 영역 안에서 찾는다
  - #255: 마무리. 전체 흐름(AC-27)은 `e2e/learn-panel.spec.ts` 의 끝. 릴리스 PR 에서 `src/release/notes.ts` 에 이 기능의 글을 넣는다
- 끝난 스펙: SPEC-010 클러스터 하나에 워크로드 여럿 (`docs/specs/SPEC-010-shared-cluster.md`, done 2026-12-23, 상위 이슈 #225, 하위 #226~#234, 수동 QA AC-26·43 의 눈으로 보기와 AC-44·45·46 이 남음 — `docs/qa-checklist.md`). v0.3 의 첫 단계. EKS 컴퓨트는 클러스터 하나의 Deployment 이고(`isDeployment` 하나로 묻는다) 노드는 클러스터의 것이다(`Architecture.cluster`, 저장 형식 판 5). 화면의 말은 `src/display/k8sWords.ts`. 이슈별 기록은 `docs/spec-notes.md`
  - E2E 에서 블록 전부를 읽을 때는 `e2e/docPage.ts` 의 `shownBlocksOf`(처음 그릴 때와 새 요소는 React Flow 가 블록을 잴 때까지 약 27ms 숨긴다 — 그 사이에 읽으면 빈다). 자리를 재는 테스트는 열거나 새로 고친 뒤 `opened` 를 지나서 잰다(글꼴 조각을 모두 싣고 끝난다. Pretendard 는 글자 범위마다 조각이라 `document.fonts.ready` 만으로는 뒤에 여는 창의 글자에서 또 바뀐다 — #242, 확인은 `e2e/fonts.spec.ts`)
- 끝난 스펙: SPEC-007 새로운 기능 보기 (`docs/specs/SPEC-007-whats-new.md`, done 2026-12-22, 상위 이슈 #162, 하위 #163~#167, 수동 QA AC-29~31 이 남음). 시안 `docs/sian/release-v1.html`(https://claude.ai/artifact/KL5dKxA2fM1Y8ujutCtgQH)에서 셋 다 추천안: 위 줄의 버전 글자 · 새 버전 알림 한 줄 · 기능 이름 + 설명. 글은 개발 용어가 아니라 들어간 기능이 무엇인지로 쓴다
  - 순서: #163 부품(design.md·카탈로그) · #164 글 묶음과 버전 값 · #165 본 버전의 판단과 알림의 단추 → #166 버전 단추와 창 → #167 새 버전 알림과 마무리
  - #164: 글 묶음과 버전 값. 글은 `src/release/notes.ts` 의 `RELEASE_NOTES`(새 버전부터, 지금 v0.1 하나)에만 둔다. 앱 버전은 vite `define` 이 `package.json` 에서 넣고 읽는 곳은 `src/release/version.ts` 하나(`APP_VERSION`, 견주는 값 `releaseVersionOf` "0.1", 보이는 글자 `versionLabel` "v0.1"). 버전을 올리고 글을 쓰지 않으면 `notes.test.ts` 가 실패한다
  - #163: 부품(모양만, 카탈로그). 버전 단추 `VersionButton`, 제목과 몸을 받는 창의 틀 `TitledDialog`(`<dialog>`, 앱에서는 `open` 을 주지 않고 ref 의 `showModal()` 로 연다. 머리와 몸이 창을 채워 `event.target` 이 dialog 자신이면 바깥을 누른 것. 몸도 포커스를 받는다. SPEC-009 의 단축키 목록도 쓴다), 글 묶음 `ReleaseNoteView`(`note`·`fresh`), `NoticeLine` 의 단추(`action`). 토큰 `--color-scrim`(28%)·`--dialog-w`·`--dialog-edge`. 앱에 붙이는 것은 #166(버전 단추·창)·#167(알림)
  - #165: 본 버전의 판단과 알림의 단추(앱에 붙이기는 #167). `src/release/seen.ts` 의 `seenOnOpen`(본 버전·지금 버전·저장된 문서가 있는가 → notify·write)은 저장을 시작하기 전에 한 번 묻는다. 처음 온 사람·알 수 없는 값은 지금 버전을 적고, v0.1 을 쓰던 사람은 "0.1" 을 적고 알린다. `noticeStore.showWithAction` 은 닫기나 다음 알림까지 남고, 단추는 알림 사라짐 → action.run → onClosedByPerson 차례, 다른 알림에 밀리면 아무것도 부르지 않는다
  - #166: 버전 단추와 창. 위 줄의 앱 이름 뒤 버전 단추(넓은·좁은·문제 목록 화면) → "새로운 기능" 창. App 이 떠 있는 창을 값 하나(`dialog`)로 갖고, 떠 있는 동안 document 키 처리기를 달지 않는다(계산은 돈다). 본 버전은 아직 null(#167). 가끔 실패하던 `e2e/edit.spec.ts` 의 폭 759 테스트는 두 자리를 한 번에 읽게 고침(#194)
  - #167(PR #206): 새 버전 알림과 본 버전. `src/release/useNewVersion.ts` 가 열 때의 판단(`seen.ts`)·알림·본 버전 적기를 App 에 잇고, 창에는 연 순간의 옛 값(`seenAtOpen`)을 넘긴다. 본 버전은 브라우저 저장소 `bottleneck.seenVersion` 이고 처음 방문에도 적는다("저장소가 비어 있다"는 `bottleneck.current` 가 없는지로 본다). 저장된 것을 읽지 못했다는 알림이 먼저(`held`), 쓸 수 없는 브라우저에는 알리지 않는다. `useWorkspace` 는 `{ workspace, unreadable }`, App 은 `version` prop(테스트용). 던지지 않는 쓰기는 `storage.ts` 의 `writeSafely` 하나. 창의 몸은 `group "내용"`, E2E 에서 알림의 "보기"는 `exact: true`. 자동 AC 는 다 찼고 수동 QA AC-29~31 이 남음. 버전을 올릴 때 `src/release/notes.ts` 맨 위에 글 묶음을 더한다(쓰지 않으면 테스트가 실패)
- 끝난 스펙: SPEC-008 확장 방식 설정 (`docs/specs/SPEC-008-scale-methods.md`, done 2026-12-22, 상위 이슈 #172, 하위 #173~#180·#200, 수동 QA AC-35(실제 브라우저)·36·37·38 이 남음 — `docs/qa-checklist.md`). v0.2 의 셋째 단계. 시안 `docs/sian/scale-v1.html`(https://claude.ai/artifact/BBU8QpNMuxoNYqxsXfSZLu)에서 넷 다 추천안: 방식을 고르면 값이 채워진다 · 접는 묶음 · 앞 시험의 선 · 0개까지. 기본값 조사 `docs/ideas/autoscale-defaults.md`
  - 순서: #173 부품 · #174 값·방식 바꾸기 명령·저장 형식 판 4 → #175 파드 계산 → #176 노드 계산, #177 설정 패널, #178 앞 시험과 견주어 보기 → #179 "쉬는 중" 배지와 예시 "쉬다가 깨어나는 워커" → #180 마무리
  - #173: 확장 방식 부품(모양만): 접는 묶음(`FieldGroup` 의 `fold`) · "쉬는 중" 배지(괜찮음 + badge) · 앞 시험의 선(`GraphData.previous`) · 띠 머리의 못 따라간 동안의 길이(`GraphStrip` 의 `behindTime`). 카탈로그에만 있고 앱에는 #177 · #178 · #179 에서 붙인다
  - #174: 확장 방식의 값(값·검사·명령·저장 형식, 계산은 #175·#176). `AutoscaleSettings` 에 method(utilization|queue)·perPod·wakeInterval·step(one|double)·scaleDownWait, `NodeSettings` 에 method(karpenter|clusterAutoscaler)·callInterval·emptyWait — 방식에 없는 값도 늘 있고 검사한다. 방식의 기본값과 출처는 `src/sim/methods.ts` 하나(제품 표·명령·판 옮기기가 읽음). 명령 `setScaleMethod`(target pods|nodes, 표의 값만 채움, 같은 방식이면 그대로), 새 문제 `podMinZero`(사용률 기준의 파드 최소 0). 저장 형식 판 4: 판 1 → 2 → 3 → 4(`MIGRATIONS`), 앞 판의 파드 최소 0 은 1 로 올려 연다. SPEC-006 이 쓴 글자는 `src/test/savedV3.ts` — 다시 쓰지 않는다
  - #175: 파드 쪽 계산. `autoscale.ts` 의 `checkPods` 가 원하는 수(`desiredPods`: 사용률 기준·큐 기준) → 한 번에 늘리기(`stepLimitOf`) → 줄이기 창(`AutoscaleState.desires`, 시작할 때의 파드 수도 든다) 차례. 0개면 확인 주기 대신 `wakeInterval` 로 확인해 하나를 만든다. 쌓인 건수는 `step.ts` 의 `backlogOf`(앞 걸음의 큐 + 대기열, 받을 파드가 없어 버려지면 적어도 1건). 예시 넷째는 값 그대로 2:45 에 따라잡는다(105초, 노드 2:15·2:30, 파드 9·노드 3, 5분 안에는 줄지 않음), 숫자는 SPEC-008 "예시" 표. 늘어나는 차례를 하나씩 보는 테스트는 `step: 'one'`(줄이는 것까지면 `scaleDownWait: 0`)
  - #176(PR #204): 노드 쪽 계산. 부르기까지(`callInterval`)는 처음 상태부터 이어 세고(`AutoscaleState.lastCall`) 간격이 된 걸음에 모자란 노드를 한 번에 부른다. 빈 노드는 `emptyWait` 뒤(0 이면 다음 걸음)에 사라진다(`EMPTY_NODE_SECONDS` 는 없앰). 자동 확장을 끈 EKS 도 파드 수 확인만 빼고 같은 길(설정이 그대로면 처음 상태 그대로). `canGrow` 는 노드를 부르기를 기다리는 동안도 참. 예시 "자동 확장하는 API"는 5분 안이 그대로(2:45, 105초)이고 Cluster Autoscaler 는 5분 안에 못 따라잡음(10분 시험에서 5:50, 230초)
  - #177(PR #203): 설정 패널의 접는 묶음 "파드 확장"·"노드 확장"과 방식 고르기. 줄·요약은 `src/panel/elementLines.ts`(고르는 줄 `type: 'select'` 는 명령을 만든다, 요약은 `podSummary`·`nodeSummary`), 펼침은 App 의 `useGroupFolds`(제목마다, 저장·되돌리기 없음, 다른 것을 열어도 이어짐). `FieldGroup` 은 늘 접는 묶음. 고르는 칸은 레이블 옆에 들지 않으면 다음 줄. 받지 않은 방식은 칸 아래 알림(`SelectLineField`). E2E 에서 확장 줄을 만지려면 묶음 단추를 먼저 누르고, "방식" 칸은 둘이라 묶음 안에서 찾는다
  - #178(PR #202): 앞 시험과 견주어 보기. 10초 이상 돌고 처음부터 다시 시작하면 그때까지의 기록이 앞 시험(하나만, 저장 안 함, `history.ts` 의 `readPrevious`). 고른 요소의 앞 시험 처리 한도(큐면 쌓인 것)가 점선, 눈금은 앞 시험의 보이는 값까지. 띠 머리의 길이 둘은 그래프의 면과 같은 구간의 합(`graphView.ts` 의 `stripHeadOf`), 큐·한도 없는 요소는 글자 없음. 띠는 `LiveStrip` 이 기록을 읽어 초마다 띠만 다시 그린다(그래프 띠에 더할 것은 App 이 아니라 여기에). 요소 30개·16배에서 프레임 16.7ms
  - #200(PR #209): 큐 기준의 원하는 수에 처리 중인 건수를 더함 — `올림((쌓인 건수 + 처리 중인 건수) ÷ 맡을 건수)`. 처리 중인 건수는 `step.ts` 의 `inFlightOf`(앞 걸음의 초당 처리한 양 × 한 건에 걸리는 시간, 뒤 요소를 기다리는 시간도). 일을 받는 동안에는 큐가 비어도 0개로 줄지 않는다(초당 100·파드 셋은 5:00 에 2 가 되어 머묾). 맡을 건수가 파드당 동시 처리보다 크면 줄었다 느는 되풀이가 남는다(스펙의 경계 상황)
  - #179(PR #212): "쉬는 중" 배지(`blocks.ts` 의 `stateOf`: 괜찮음 + EKS 의 파드 세 상태 모두 0)와 예시 다섯째 "쉬다가 깨어나는 워커"(`idleWorker`: 초당 300 "몰아서", 워커 큐 기준 0~8, RDS 크게. 1:30 깨움 · 2:15 에 21,000건 · 3:28 다 비움 · 이어 가면 8:15 에 0개). 부하 테스트 모양이 다섯("몰아서" `burst`: 20~60% 만 꼭대기, 앞뒤와 끝 값 0, 판 4 그대로). 판 2·3 의 옛 글자 테스트는 `OLD_EXAMPLES`(예시 넷). 이 예시의 워커를 고르면 띠 머리가 "못 따라간 동안 없음"인 것은 #180 에서 정한다
  - #180(PR #216): 마무리. 전체 흐름(AC-33)은 `e2e/load-flow.spec.ts` — 5분 시험에서 Cluster Autoscaler 180초 대 Karpenter 105초, 앞 시험의 선·길이·새로 고침도 여기서 같이 본다(`previous-run.spec.ts` 는 띠 머리의 자리만). 들어오는 연결이 모두 큐에서 오는 요소는 띠 머리에 못 따라간 동안의 글자가 없다(`stripHeadOf`). "부르기까지"는 확인 주기를 나누어떨어지게 하는 값(15초에 1·3·5·15초)이면 바꿔도 결과가 같다. 프레임은 끈·켠 EKS 모두 16.7ms(요소 30개 파일의 EKS 넷으로 잼)
- 끝난 스펙: SPEC-009 빠르게 고치기 (`docs/specs/SPEC-009-quick-edit.md`, done 2026-12-22, 상위 이슈 #181, 하위 #182~#189, 수동 QA AC-33(실제 브라우저)·34·35·36 이 남음 — `docs/qa-checklist.md`). `docs/ideas/quick-edit.md`. 끌기는 지금처럼 화면 밀기, Shift + 끌기가 고르기. 시안 `docs/sian/quick-v1.html`(https://claude.ai/artifact/VmVeXG9mKipi4gwmcjpCLm)에서 셋 다 추천안: 숫자 1~7 로 이어 놓기 · 여럿은 옮기기·지우기 + 복제(⌘D) · ? 목록 창. 보는 키(멈춤 Space · 처음부터 R · 빠르기 ] [ · 전체 보기 F · 그래프 G)
  - 순서: #182 부품(SPEC-007 #163 뒤) · #183 여럿짜리 명령 · #184 단축키 표와 보는 키(SPEC-007 #166 뒤) → #185 숫자 키로 이어 놓기, #186 여럿 고르기 → #187 여럿을 골랐을 때, #188 단축키 목록 창 → #189 마무리
  - #182: 빠르게 고치기 부품(모양만). `Palette` 의 `showDigits?`(종류 단추에 1~7, 장식)·`onShowShortcuts?`(줄 때만 맨 끝에 "단축키" 단추), 여럿을 고른 패널 `src/panel/ElementsPanel`(kinds·onDuplicate·onDelete, 글자는 `elementsText`), 단축키 목록 `src/controls/ShortcutList`(groups → rows → label·keys, keys 의 안쪽은 같이 누르는 키, `TitledDialog` 의 몸), 고르는 네모는 `Canvas.css`(React Flow 의 무리 상자는 숨김). 카탈로그 `src/dev/QuickSections.tsx`. 앱에는 #185~#188 에서 붙인다
  - #183: 여럿짜리 명령(`src/edit/commands.ts`). `moveElements`(ids + dx·dy, 첫 id 의 요소를 20px 격자에 맞추고 나머지는 같은 차이만큼 — 끄는 블록을 맨 앞에)·`removeElements`(닿은 연결도)·`duplicate`(요소와 그 사이의 연결을 설정째, (40, 40)씩 겹치지 않을 때까지, 이름은 번호를 이음, 생긴 요소는 `created.duplicatedIds`). 하나짜리 moveElement·removeElement 는 없앰. 목록이 비었거나 없는 id 가 섞이면 unknownElement
  - #184(PR #205): 단축키 표와 보는 키(Space·R·]·[·F·G). 어떤 키를 언제 받는지는 `src/controls/shortcuts.ts` 의 표가 정하고(`shortcutOf`: 자판의 자리 `code` 로 가림, 칸의 것인가·무엇이 떠 있어도 받는가·되풀이), App 의 `runShortcut` 이 실행한다(떠 있는 것은 `overlay` 로 넘긴다. 했을 때만 `true` 를 돌려줘 브라우저 기본 동작을 막는다). 단축키 목록은 `shortcutGroups` 로 같은 표를 그린다. 블록을 키보드로 고르는 키는 Enter 하나(Space 는 멈춤), React Flow 의 Space + 끌기는 끔. ⌘/Ctrl 은 App 의 prop `mac`(#188)
  - #186(PR #211): 여럿 고르기. 고른 것은 `{ type: 'elements', ids } | { type: 'connection', id }`(`src/canvas/selection.ts`), 하나일 때만 쓰는 곳은 `onlyElementId` 로 묻는다. 네모는 React Flow 가 그리고(`selectionKeyCode="Shift"`) 걸친 요소는 `SelectBox` 가 네모에서 구한다(React Flow 의 select 바뀜은 받지 않는다. 누르기는 onNodeClick·onEdgeClick·onPaneClick). 그리는 동안은 블록의 표시만, 고른 것은 놓을 때. 블록의 `nokey` 클래스가 블록 위의 Shift + 끌기를 네모로 만들지 않는다. 여럿이면 toFlow 가 connectable 을 꺼 ＋·붙는 자리가 없다
  - #188(PR #210): 단축키 목록 창. App 의 `dialog` 가 'whatsNew' | 'shortcuts' | null. "?" 키와 놓기 줄의 ? 단추가 `toggleShortcuts` 로 여닫고, 줄은 `shortcutGroups` 에서 온다. 닫힌 뒤의 포커스는 브라우저의 dialog 가 돌려주므로 닫는 길은 모두 `close()` 를 지난다(상태만 바꿔 치우면 포커스를 잃는다). ⌘·Ctrl 은 App 의 prop `mac`. 문제 목록 화면은 "?" 를 받지 않는다. 놓기 줄의 높이는 #252 에서 다시 맞췄다(e2e/graph.spec.ts 가 지킨다)
  - #185(PR #213): 숫자 키로 이어 놓기. App 의 `placeByDigit`: 요소 하나를 골랐으면 `EditActions.addConnected`(＋ 와 같은 길), 고른 것이 없으면 `centerSpot` 에 놓기, 연결·여럿이면 받지 않음. 이을 수 없으면 `placeAfterReasonText`(`src/canvas/problemText.ts`)를 알림 한 줄로. 새 요소는 포커스도 받는다(`CanvasPlacement.focusElement`). 손동작 중(포인터를 누름)에는 숫자를 받지 않는다(표의 `whileHeld: false`). 놓기 줄의 `showDigits` 를 켬(1280×720 에 남는 높이 약 4px 그대로)
  - #187(PR #214): 여럿을 골랐을 때. 끌기는 `onNodesChange` 의 바뀜을 모아 `moveTo(ids…)` 한 번(끄는 블록이 맨 앞 = 격자의 기준, `withLead`), 화살표는 포커스가 있는 고른 블록에서 고른 것 모두(`SelectedIdsContext`), 지우기·복제는 App 의 `deleteSelected`·`duplicateSelected`. ⌘D 뒤 포커스는 복제한 첫 블록(`CanvasPlacement.focusElement`)
  - #189(PR #217): 마무리. 키보드만의 흐름은 `e2e/quick-flow.spec.ts`. 복제한 것이 화면 밖이면 `CanvasPlacement.reveal`(`viewport.ts` 의 `revealViewport`)이 따라간다. 블록 밖의 화살표는 표의 `nudge`(`moves.ts` 의 `nudgeOf` 를 블록과 같이 씀, 받는 조건은 `typingTarget.ts` 의 `takesArrows`), 묶음은 포커스·고른 것이 바뀔 때 닫힌다(App 의 `onFocus={settle}`, 고른 것을 바꾸는 `EditActions` 는 열린 묶음을 먼저 닫는다). 앱이 넘긴 포커스(숫자 키·복제·＋ 판)는 `tipController.quietly` 로 정보를 띄우지 않는다. 프레임은 30개를 끌어도 16.7ms. CI 시간 제한 20분
  - #224: 새 요소 따라가기. 숫자 키·＋(`EditActions.addConnected`)·놓기 줄 누르기(App 의 `placeAtCenter`)도 복제처럼 App 의 `revealCreated` 로 화면이 따라간다(AC-40). 끌어다 놓기(`placeElement`)와 되돌리기·다시 하기는 움직이지 않는다. E2E 에서 다 보이는지는 `docPage.ts` 의 `expectInView`(이름표까지)
- 끝난 스펙: SPEC-001 흐름 계산 · 002 흐름 보기 · 003 놓고 잇기 · 004 저장과 예시 · 005 부하 테스트 모양과 시간 그래프 · 006 클러스터 펼쳐 보기. 이슈별로 정한 것과 이유는 `docs/spec-notes.md` 에 있다. 그 부분을 고치기 전에 해당 스펙 묶음을 읽는다.
- 배포: Vercel, https://bottleneck-red.vercel.app (2026-12-21). GitHub 과 이어져 main 에 머지하면 다시 올라간다. PR 브랜치의 미리 보기는 끔(`vercel.json` 의 `git.deploymentEnabled` — main 만 true. 2026-12-22, 하루 배포 100번 제한에 걸리고 PR 마다 메일이 와서). 화면 확인은 PR 의 캡처로 한다. 스크린샷을 두는 `assets` 브랜치는 그 브랜치의 `vercel.json`(`git.deploymentEnabled: false`)으로 빌드하지 않는다
- 겉모습: 정함(2026-12-18). 시안 2판의 라 — 흰 블록 안에 종류 그림과 지표, 블록 아래 작은 이름표, 색은 문제에만, 자세한 값은 요소에 올리면 포인터 옆에. 기준은 `docs/design.md`, 시안은 https://claude.ai/artifact/WCvmWFWE6XaXZL59ewNiYv (`docs/sian/look-v2.html`)
- Projects 보드: 12 (https://github.com/users/crowwan/projects/12)
- 앱 뼈대(빈 화면, 린트, Vitest·Playwright, CI)는 #1 에서 세웠다
- 디자인 바탕(#8): 토큰(`src/styles/tokens.css`), 종류 그림 일곱 개, 요소 블록, 상태 배지, 올리면 뜨는 정보(모양만), 디자인 카탈로그 `/dev/catalog`, 대비 테스트. 요소 블록과 연결 선은 #24 부터 앱 화면(캔버스)에 쓰인다

## 스택

- Vite + React + TypeScript, 서버 없음. 캔버스는 React Flow(`@xyflow/react` 13), 계산은 `src/sim` 의 순수 TypeScript (`docs/decisions/001-stack.md`)
  - 아키텍처 데이터가 기준이고 React Flow 는 그리는 쪽이다. `src/canvas/toFlow.ts` 가 아키텍처와 고른 것을 React Flow 의 요소·연결로 바꾸고, React Flow 에는 통제 모드로 넘긴다. 넓은 화면에서는 React Flow 의 바뀜(`onNodesChange` 의 자리·고르기, `onEdgesChange` 의 고르기)을 고치는 처리기(`src/canvas/EditContext.ts` 의 `EditActions`)로 넘기고, App 이 명령(`src/edit`)과 고른 것으로 바꾼다. React Flow 안의 상태(자리·고른 것)를 기준으로 삼지 않고, 받은 바뀜을 React Flow 에 되돌려 적용(applyNodeChanges)하지도 않는다. 좁은 화면은 처리기 없이 보기만
  - 계산은 `src/loop/simLoop.ts`(React 를 모르는 작은 저장소)가 돌린다. 프레임(requestAnimationFrame)과 탭 가림은 넣어 주는 값이라 테스트는 `src/test/frames.ts` 의 손으로 넘기는 프레임을 쓴다(실제 시간·가짜 타이머에 기대지 않는다). 결과는 걸음이 있었던 프레임마다 한 번 알리고, 요소 모양은 `useSyncExternalStore` 로 자기 블록만 받는다. React Flow 의 `nodes` 에는 블록 값을 싣지 않는다(아키텍처가 바뀔 때만 새로)
  - 흐르는 점은 React Flow 연결 선 안의 SVG 무리(`<g aria-hidden>`)에 그리고, React 밖의 작은 고리(`src/dots/dotDriver.ts`)가 프레임마다 원을 더하고 빼고 자리를 적는다. 모양은 무리의 `data-shape`·`data-hot` 과 CSS 토큰. 점의 규칙(수·모양·자리·시계)은 `src/dots/dots.ts` 의 순수 함수 (`docs/decisions/002-flow-dots.md`)
  - React Flow 의 CSS 는 배치만 하는 `@xyflow/react/dist/base.css`(`@layer xyflow`) 하나를 쓰고, 모양은 우리 CSS 가 토큰으로 준다. React Flow 글자표시(attribution)는 그대로 둔다(MIT, 개인 프로젝트)
- Node 24, npm. 개발 서버 7840, 미리 보기 7841, 둘 다 `strictPort` 라 포트가 차 있으면 다른 포트로 넘어가지 않고 실패한다 (3000 은 쓰지 않는다). 워크트리를 여럿 띄울 때만 `BOTTLENECK_DEV_PORT`·`BOTTLENECK_PREVIEW_PORT` 로 바꾼다
- 린트(`eslint.config.js`)가 코드 규칙을 잡는다
  - `any` 금지(`no-explicit-any`), 타입 단언 금지(`consistent-type-assertions` never, `no-non-null-assertion`). `as const` 는 허용
  - `src/sim/`·`src/edit/`·`src/workspace/`·`src/graph/history*.ts`·`src/graph/graphView*.ts`·`src/cluster/clusterView*.ts`·`src/release/notes*.ts`·`src/release/version*.ts`·`src/release/seen*.ts`·`src/learn/entries*.ts`·`src/learn/entryOf*.ts`·`src/frames/`·`src/inside/*.ts` 안에서는 `react`·`react-dom`·`@xyflow/*` 불러오기(`no-restricted-imports`)와 `window`·`document` 같은 브라우저 전역(`no-restricted-globals`)이 실패한다. 계산 모듈 테스트는 `// @vitest-environment node` 로 DOM 없이 돌린다
- 모양: 순수 CSS + 디자인 토큰(`src/styles/tokens.css`). 부품 CSS·`base.css` 는 토큰만 쓴다(`tokens.test.ts` 가 색·길이 값을 찾으면 실패). 글꼴 Pretendard 는 npm 패키지(`pretendard`)로 빌드에 넣는다
- 테스트: Vitest + Testing Library(`src/**/*.test.{ts,tsx}`), Playwright chromium(`e2e/`, 빌드한 뒤 미리 보기 7841 에서)
  - jsdom 에는 배치가 없어 `src/test/reactFlow.ts` 가 ResizeObserver 와 요소 크기를 흉내 내 React Flow 가 요소·연결을 그리게 한다. 밀기·확대·전체 보기·끌기·선 모양처럼 실제 배치가 필요한 것은 `e2e/canvas.spec.ts`, 뜬 화면 틀의 자리·겹침·조각 위의 끌기는 `e2e/floating.spec.ts`, 화면 틀의 폭·옮기기·고르기·잇기는 `e2e/edit.spec.ts`, 놓기 줄은 `e2e/palette.spec.ts`, 설정 패널·지우기는 `e2e/panel.spec.ts`, 클러스터 칸은 `e2e/cluster.spec.ts`, 부하 테스트를 끝까지 두 번 돌려 견주는 흐름은 `e2e/load-flow.spec.ts`, ＋ 는 `e2e/plus.spec.ts`, 되돌리기(끌기 한 번·손동작 중의 ⌘Z·슬라이더를 밖에서 놓기)는 `e2e/undo.spec.ts`, 놓고 잇기를 한 번에 지나가는 흐름은 `e2e/flow.spec.ts`, 키보드만으로 쓰기·포커스 링은 `e2e/keyboard.spec.ts`, 저절로 저장·새로 고침·저장 실패·읽지 못한 값의 알림은 `e2e/autosave.spec.ts`(실제 localStorage, 테스트마다 빈 저장소), 이름 메뉴(자리·말줄임·위 줄 한 줄·키보드)와 예시 열기는 `e2e/doc-menu.spec.ts`, 방금 것은 `e2e/kept.spec.ts`, 파일 내보내기·불러오기(download·filechooser)는 `e2e/file.spec.ts`, 저장과 예시를 한 번에 지나가는 흐름은 `e2e/save-flow.spec.ts`(SPEC-004 E2E 의 도우미는 `e2e/docPage.ts`), 조작 줄의 모양·길이(배치·키보드·새로 고침)는 `e2e/load-test.spec.ts`, 그래프 띠의 배치(폭·접힘·지금 선·축 밀림·폭 390·포인터 선과 고른 요소의 이름표·터치, 예시 넷이 처음 화면에 드는지)는 `e2e/graph.spec.ts`, 부하 테스트를 한 번에 지나가는 흐름은 `e2e/load-flow.spec.ts`, 클러스터 칸의 배치(오른쪽·아래·폭 390)는 `e2e/cluster.spec.ts`, 노드 상자가 몇이나 드는지·넘칠 때·넓은 글꼴은 `e2e/cluster-size.spec.ts`(스크롤바를 켜고 잰다, 칸의 E2E 도우미는 `e2e/clusterPage.ts`), 노드의 크기를 한 번에 지나가는 흐름은 `e2e/sizing-flow.spec.ts`, 알아보기 창과 키는 `e2e/learn.spec.ts`, 패널의 알아보기(창·포커스·새로 고침·넘침)는 `e2e/learn-panel.spec.ts`, 위 줄의 비용 단추(줄 수·넘침)와 내역(자리·스크롤·키보드), 비용 보기를 한 번에 지나가는 흐름은 `e2e/cost.spec.ts`, 포커스 링을 그림으로 보는 도우미는 `e2e/focusRing.ts`. 끝난 뒤의 단추·알림·다른 것 열기는 `src/AppLoad.test.tsx`, 고른 요소에 따른 그래프의 선·범례와 포인터 값은 `src/AppGraph.test.tsx`, 어느 컴퓨트의 클러스터 칸이 붙는지는 `src/AppCluster.test.tsx`, 비용의 값과 내역의 줄은 `src/AppCost.test.tsx`
  - App 이 받는 타이머는 `timer` 하나다(저장의 0.5초와 알림의 4초). App 을 그리는 테스트는 `manualTimer` 를 넣는다. 실제 타이머(`BROWSER_TIMER`)를 건 단위 테스트는 `src/test/setup.ts` 가 떨어뜨린다

## 실행

```bash
npm install
npx playwright install --only-shell chromium   # 처음 한 번, E2E 용 브라우저

npm run dev        # 개발 서버 http://localhost:7840 (디자인 카탈로그 http://localhost:7840/dev/catalog)
npm run lint       # ESLint
npm run typecheck  # tsc -b
npm test           # Vitest (단위·컴포넌트)
npm run build      # tsc -b && vite build → dist/
npm run preview    # 빌드 결과 http://localhost:7841
npm run test:e2e   # Playwright: 빌드 → 미리 보기 7841 을 띄워 확인
```

디자인 카탈로그(`/dev/catalog`)는 개발 서버에서만 열린다. `src/main.tsx` 가 `import.meta.env.DEV` 일 때만 `src/dev/Catalog` 를 동적으로 불러와, 빌드 결과(`dist`)에는 카탈로그 코드가 없다(E2E 가 미리 보기에서 `/dev/catalog` 가 첫 화면인지 확인한다). 부품을 더하거나 상태가 늘면 카탈로그에도 넣는다.

CI(`.github/workflows/ci.yml`)는 PR 에서 린트 → 타입 검사 → 테스트 → 빌드 → E2E 를 같은 명령으로 돌린다. Actions 시간(비공개 레포 월 2,000분, 한 번 10분쯤)을 아끼려고 draft PR 과 main 푸시에는 돌지 않는다(2026-12-22): PR 은 로컬 전체 검사를 통과시킨 뒤 draft 로 열고, 리뷰가 끝나 main 을 합친 상태에서 ready 로 바꿀 때 한 번 돈다. 그래서 main 에 뒤처진 PR 은 합친 뒤에 머지한다(합친 상태의 검사가 main 의 검사다). 손으로 돌리려면 Actions 탭의 Run workflow.

## 폴더 구조

```
src/
  main.tsx        진입점 (#root 에 App 을, 개발 모드의 /dev/catalog 에서는 카탈로그를 그린다)
  App.tsx         첫 화면: 넓으면 `WideFrame`(캔버스 위에 뜬 조각 넷 · 카드 · 그래프 판), 좁으면 위 줄 · 캔버스 · 그래프 띠 · 조작 줄(접힘은 App 의 상태). 검사를 통과하지 못하면 ProblemView(문제 목록). LiveView 가 편집 상태 저장소(고친 아키텍처는 고리에 먼저 넘긴다)·고른 것을 갖는다. App 이 멈춤·빠르기·이름 메뉴 열림·연 문서와 연 횟수(LiveView 의 key — 다른 것을 열면 다시 세운다)를 갖는다. 캔버스의 손동작을 명령으로 바꾸는 EditActions 를 만든다. 앱 단축키(Esc·Delete·Backspace·되돌리기·다시 하기)를 받는다. 문서 쪽(작업 공간 저장소, useWorkspace)·알림 저장소·연 문서를 LiveView 바깥에서 갖는다. 처음 문서·프레임·탭 가림·화면 폭·알림 저장소·브라우저 저장소·저장 타이머·페이지 닫힘을 받는 자리가 있다(처음 문서를 넘기면 저장소를 읽지 않는다. 기본은 저장된 문서 또는 "큐로 나눈 비동기 작업"·브라우저 것)
  base.css        기본 스타일 (토큰만 쓴다)
  timer.ts        넣어 받는 타이머의 타입(Timer)과 브라우저 값(BROWSER_TIMER). 알림의 4초·저장의 0.5초가 같이 쓴다. 테스트는 src/test/frames.ts 의 manualTimer
  layout/
    wideScreen.ts 화면 폭의 경계 둘(matchMedia, useScreenWidth): 넓은 화면 wide(760 이상), 요약과 조작 조각이 다 들어가는 roomy(1024 이상). 경계는 CSS 변수를 미디어 쿼리에 쓸 수 없어 여기에만. 테스트는 src/test/frames.ts 의 manualScreenWidth
    Piece · Card · Sheet  뜬 화면 틀의 조각 · 카드 · 판(SPEC-014, 자리와 쌓임은 Floating.css)
    WideFrame     넓은 화면의 틀: 조각 넷 · 바닥 · 카드 · 그래프 판 · 알림을 DOM(Tab)의 차례로 놓는다. LiveView 와 ProblemView 가 같이 쓴다
  styles/
    tokens.css    디자인 토큰. 색·글꼴·간격·크기 값은 여기에만 (역할은 docs/design.md)
    tokens.test.ts  대비(글자 4.5:1, 테두리·게이지·선·링 3:1), 다른 CSS 에 값이 없는지, design.md 토큰이 다 있는지
    lengthOf.ts   길이 토큰(px)을 계산된 스타일에서 읽기. 자리를 JS 가 구하는 곳(놓기·뜬 정보·잇는 중의 이유·＋ 의 종류 판)이 같이 쓴다
  loop/           계산 고리. 계산(src/sim)을 프레임마다 돌리고 결과를 알린다
    simLoop.ts    고리: 고정 걸음·남는 시간 넘기기·걸음 상한(12)·탭 가림·빠르기·멈춤·처음부터·아키텍처 바꾸기·부하 테스트의 끝(시험 길이에서 멈춤, 끝남, 길이·모양이 바뀌면 처음부터), 지금 결과를 낸 아키텍처(getSteppedArchitecture). 프레임·탭 가림은 넣어 준다
    useSimLoop.ts React 연결(브라우저 프레임·탭 가림, 고리 만들기, 결과에서 고른 값 구독 useSimValue)
    Elapsed       지난 시간(분:초, role="timer")
  display/        계산 결과 → 화면용 값. React 를 모르는 순수 함수
    trace.ts 바꾼 흔적의 견주기(문턱 · 이름표 셋 · 없어진 연결 · 막대), runsSame.ts 두 구성의 계산이 같은가(비용과 흔적이 같이 쓴다)
    blocks.ts     결과 → 요소마다 블록 값(게이지·숫자 하나·상태·배지 글자). "밀림"·"밀려 있음"·"먼저 무너짐" 의 기준이 여기
    format.ts     숫자 표기(개수·사용률·시간·지난 시간·오류율). 블록 안 폭에 들어가게 짧게
    tips.ts       결과 → 요소 하나의 올리면 뜨는 정보(이름·한 줄 설정·종류별 값 목록·원인). 상태·배지는 블록 값을 붙인다(withBlockState)
    resourceText.ts  CPU · 메모리의 이름과 단위("1,930m" · "7,518Mi", SPEC-012)
    tipFormat.ts  올리면 뜨는 정보의 숫자 표기(블록보다 덜 줄임: 1만 넘어도 쉼표, 100 아래 소수 한 자리, 사용률은 %만)
  tip/            올리면 뜨는 정보의 자리와 떠 있는 상태
    placeTip.ts   자리 계산(포인터·블록 옆 + 간격, 넘치는 축만 뒤집기, 끝 여백). 순수 함수
    tipController.ts  떠 있는 것 하나(포인터·터치·포커스, Esc 기억, 다른 곳 누르기, 캔버스가 밀리거나 확대되면 무엇으로 떴든 닫기). React 를 모르는 작은 저장소
    tipStore.ts   떠 있는 요소 하나의 내용. 값이 그대로면 같은 객체
    TipContext    요소 모양에 트리거 처리기와 aria-describedby 를 건네는 문맥(useTipTrigger)
    TipLayer      화면 좌표에 ElementTip 을 그리는 층(Esc·다른 곳 누르기, transform 으로 자리만 옮김)
  summary/        위 줄 요약
    summarize.ts  결과 → 응답 시간·오류율(보내는 양으로 무게를 둔 평균, 이어지지 않은 발생원은 뺀다)·먼저 무너진 곳 이름. 순수 함수
    Summary       요약(값마다 useSimValue). 알림 영역은 먼저 무너진 곳 하나. SummaryView 는 모양만(카탈로그)
  controls/       아래 조작 줄
    traffic.ts    발생원 목록, 슬라이더 끝(처음 값 × 4), 화살표 키 한 번에 10(arrowStep), 끌어 넣은 값은 10 단위(draggedTraffic), 숫자 칸에 받는 값(0 이상의 정수)
    TrafficControl  발생원 하나의 슬라이더(눈금 1, 화살표 10, 끌기 10 단위, 길·손잡이를 직접 그려 포커스 링은 손잡이에만) + 숫자 칸(Enter·떠날 때 반영, 늘어난 끝은 줄지 않음). 숫자 칸은 onChange(한 단계), 슬라이더는 onSlide·onSettle(놓거나 떠날 때 한 단계). 모양 고르는 칸(onShapeChange, 한 단계)
    TimeControls  시험 길이, 멈춤/이어 가기/끝 값으로 이어 가기(이름이 바뀜), 처음부터, 빠르기 라디오 묶음
    loadTest.ts   부하 테스트의 고르는 목록(모양·시험 길이), 모양의 작은 그림의 점(shapeRatioAt 에서), 끝난 알림 문장. 순수 함수
    Slider        트래픽과 설정 패널이 같이 쓰는 슬라이더(길·손잡이를 직접 그려 포커스 링은 손잡이에만)
    useDraft.ts   숫자·글자 칸의 초안 규칙(Enter·떠날 때 반영, 받지 않으면 Enter 는 알림·떠나면 앞 값, Esc 버림)과 칸이 받는 값의 타입 FieldText. 트래픽 숫자 칸과 설정 패널이 같이 쓴다
    useOutsidePress.ts  열린 동안 밖을 누르면 부른다(＋ 의 종류 판 · 이름 메뉴 · 비용 내역)
    typingTarget.ts  키가 칸의 것인가: isTypingTarget(글자·숫자 칸·고르는 칸, Delete·Backspace), isTextField(글자·숫자 칸, ⌘Z), takesSpace(Space 로 눌리는 단추·칸), takesArrows(Tab 으로 가는 것이면 화살표는 그것의 것)
    shortcuts.ts     단축키 표 하나(SPEC-009): shortcutOf(지금 이 키가 무슨 일인가), shortcutGroups(단축키 목록에 보일 묶음)
    speeds.ts        고를 수 있는 빠르기와 한 칸 바꾸기(stepSpeed)
    ControlsBar   넓은 화면의 조작 조각의 한 줄(SPEC-014): 멈춤 · 처음부터 · 작은 그래프 · 지난 시간 · 빠르기 · 트래픽
    TrafficPart   그 줄의 트래픽(첫 발생원)과 "모양 · 길이", 트래픽 판(여닫기 · 포커스). useSliderEnds.ts 슬라이더의 끝(조각과 판이 같이 쓴다)
    historyKeys.ts  되돌리기·다시 하기 단축키 판정(historyKeyOf)과 포인터를 누른 손동작 중인지(watchPointerHeld, 창의 캡처 단계)
    ShortcutList    단축키 목록(묶음 → 줄 → 이름·키, 모양만. 값은 shortcuts.ts 의 shortcutGroups)
    ShortcutsDialog "단축키" 창(SPEC-009): release/TitledDialog + useModalDialog 에 ShortcutList 를 담는다
  dots/           흐르는 점
    dots.ts       점의 수(√양÷6, 상한 12)·모양(fill/ring, hot)·자리(화살촉 앞 stop 까지)·시계(걸음 알림 뒤 0.1초). 순수 함수
    dotDriver.ts  점을 그리는 고리: 연결 선마다 SVG 무리에 원을 프레임마다 고친다. 프레임·동작 줄이기는 넣어 준다
    dotTokens.ts  --dot-travel·--dot-stop 읽기(빌드가 줄여 쓴 .9s 도)
    useDotDriver  React 연결(브라우저 프레임·prefers-reduced-motion·토큰), DotContext
    ConnectionDots  연결 선 안의 점 무리(aria-hidden), 카탈로그 견본 DotSample
  element/        요소 부품. 화면용 값만 받는다. src/sim 에서는 종류 이름(KINDS, Kind)만 가져온다
    kinds.ts      종류·상태·연결 방식의 화면 이름 (종류 목록은 src/sim/architecture.ts 가 기준)
    KindIcon      종류 그림 (장식, aria-hidden)
    ElementBlock  요소 블록 (그림 + 게이지 + 숫자 하나 + 이름표 + 상태 배지)
    StatusBadge   상태 배지
    ElementTip    올리면 뜨는 정보 (모양만, role="tooltip". 자리는 src/tip 이 정한다)
    ConnectPoints 붙는 자리(네 면의 점), PlusButton ＋, ConnectReason 이을 수 없는 이유 (모양만, SPEC-003)
  inside/         클러스터의 안쪽 화면(SPEC-017). iso.ts 등각의 식, insidePlace.ts 놓는 자리, insideView.ts 그릴 값, InsideCluster 그림, InsideStage 밀기 · 확대 · 누르기, LiveInside 앱에 붙이는 곳
    insidePick.ts 안에서 고른 것의 타입과 순수 함수, insideTarget.tsx 포인터 아래의 파드 · 노드 찾기와 올리면 뜨는 글자
  canvas/         캔버스. React Flow 와 우리 부품을 잇는 곳
    traceStore.ts 바꾼 흔적의 저장소(6초), TraceContext.ts 연결 선 · 블록에 건네는 문맥, RoadTrace 점선 테두리 · 이름표 · 없어진 연결, traceLabelPlace.ts 이름표의 자리(순수 함수)
    dragPreview.ts 끄는 동안 들 틀과 옮겨질 자리, LandingSpots 그 점선 네모
    toFlow.ts     아키텍처 + 보기(고칠 수 있는지·고른 것) → React Flow 요소·연결(자리, 마주 보는 면, 방식, 연결 이름, 옮기기·고르기 켬, selected). 블록 값은 싣지 않는다. sameLayout: 그리는 모양이 같은가(트래픽·설정값은 보지 않는다)
    useFlow.ts    toFlow 를 그리는 모양·고른 것·고칠 수 있는지가 바뀔 때만 다시 부르는 훅(트래픽만 바뀌면 같은 nodes·edges)
    selection.ts  고른 것(요소 여럿 또는 연결 하나)과 더하고 빼는 순수 함수, onlyElementId
    SelectBox     고르는 네모(SPEC-009): 걸친 요소 구하기, Esc 로 그만두기
    inPlusMenu.ts ＋ 와 판 안에서 일어난 일인가
    EditContext   고치는 처리기(EditActions: select·toggleElement·addElements·moveTo·moveBy(id 여럿)·settle·connect·connectableKinds·addConnected)와 그것을 요소 모양에 건네는 문맥, 고른 요소들(SelectedIdsContext). 좁은 화면은 null
    blockStore.ts 고리의 결과를 요소 id 마다 블록 값으로. 값이 그대로면 같은 객체를 돌려줘 다시 그리지 않는다. 아키텍처에 없는 id 는 null(사라진 요소의 모양이 한 번 더 그려져도 깨지지 않게)
    BlockContext  블록 저장소를 요소 모양에 건네는 문맥, useBlock(id)
    Canvas        React Flow 설정(넓은 화면은 옮기기 20px 격자·고르기·잇기 켬, 지우기 끔, 확대 끝), 바뀜 → EditActions, 끄는 동안 뜬 정보 막기, 처음 자리 놓기(좁은 화면은 크기가 바뀌면 다시), 바닥 격자, 전체 보기 단추, 요소가 없으면 빈 캔버스 안내. 놓기 줄이 놓을 자리를 묻는 ref(PlacementHandle)
    CanvasButtons 캔버스 왼쪽 아래의 단추 줄: 전체 보기, 좁은 화면의 알아보기(SPEC-011)
    viewport.ts   확대의 끝(0.25~2), 전체 보기(여백 48, 1배까지), 처음 자리(좁으면 읽히는 배율 0.88 에서 왼쪽 끝부터), 새 요소 따라가기(revealViewport)
    ElementNode   React Flow 의 요소 모양(블록 값이 null 이면 아무것도 그리지 않음): 요소 블록(고름 표시·잇는 중 흐림) + 붙는 자리(connect-point)·받는 곳(connect-target)·선 닿는 곳(edge-anchor), 블록을 감싸는 position: relative 상자. 넓은 화면에서 Enter·Space 로 고르기, 고른 블록의 화살표 키로 옮기기, 블록을 떠나면 묶음 닫기
    ConnectionEdge  연결 선(곧은 선, 호출 실선·넣기/꺼내기 점선)과 화살촉. 카탈로그 견본도 ConnectionLine 으로 그린다. 고른 선·잇는 중의 선(ConnectingLine)
    FrameWord     틀의 글자 하나(SPEC-016): 이름표 · 가용 영역 · 영역 띠가 같이 쓴다. 올리거나 포커스를 주면 뜻 한 줄(WordTip)
    ZoneBand      클러스터 틀 아래 가장자리의 영역 띠. zoneNodes.ts 노드 → 영역마다의 수, 폭에 드는 네모의 수, 읽히는 이름(순수 함수)
    placement.ts  놓을 자리(CanvasPlacement: 보이는 곳의 가운데·포인터 자리 → 블록 왼쪽 위, 캔버스 밖이면 null). 순수 함수와 타입, 지운 뒤 포커스(focus), 새 요소에 포커스(focusElement), 새 요소 따라가기(reveal)
    useConnecting.ts  끌어 잇기의 React Flow 처리기(onConnectStart·End·onConnect·isValidConnection)와 잇는 중 상태
    ConnectContext    잇는 중(끈 블록·이을 수 없는 블록과 이유)을 요소 모양에 건네는 문맥
    ConnectingOverlay 잇는 중 이을 수 없는 블록 위의 이유 한 줄(포인터 옆, 캔버스 끝을 넘는 축만 뒤집기 — placeTip)과 Esc 그만두기
    PlusMenu      고른 블록의 ＋ 와 종류 판(펼침·첫 종류 포커스·Esc 는 판만 닫고 ＋ 로·밖 누르기 닫기, 캔버스 끝에서 뒤집기). nodrag nopan
    innerArea.ts  안쪽 영역(SPEC-014): 조각 · 그래프 판 · 카드에 가려지지 않는 네모를 토큰으로 구한다. 가리는 것 Cover 와 그 문맥
    pickerPlace.ts ＋ 의 종류 판의 자리와 뒤집기(안쪽 영역에서 카드를 뺀 네모의 끝을 넘는 축). 순수 함수
    focusRequest.ts  키보드로 만든 새 요소(＋ 판·숫자 키·복제)의 블록에 포커스를 넘기는 길(React Flow 가 재기 전 숨김이라 그려질 때마다 시도)
    CanvasEmpty   빈 캔버스 안내 한 줄(좁은 화면은 놓기 줄을 말하지 않는 문장)
    problemText.ts  검사 문제 코드 → 한글 문장, 끌어 잇기의 이을 수 없는 이유 문장(connectReasonText), 숫자 키로 이어 놓을 수 없는 이유(placeAfterReasonText)
    ProblemList   검사를 통과 못 했을 때 캔버스 대신 보이는 문제 목록
  palette/        놓기 줄(Palette: 종류 여덟 + 되돌리기·다시 하기), 종류 단추(KindButton, ＋의 종류 판과 같이 씀), 종류 판(KindPicker), 끄는 동안의 요소(DragGhost). 값과 처리기만 받는다
    paletteDrag.ts  놓기 줄에서 끄는 동작의 상태(문턱 6px, 끄는 동안의 요소 자리, 끌기 뒤 click 삼키기). React 를 모르는 작은 저장소
    usePaletteDrop  누르기 → 가운데에, 끌어다 놓기 → 놓은 자리에 place 를 부르는 훅(포인터 이벤트, 창 리스너, Esc)
    DragLayer     끄는 동안의 요소를 화면 좌표에 그리는 층
  panel/          설정 패널의 틀과 머리(SettingsPanel — Card 에 담는다, 지우기 처리기를 받을 때만 "지우기", ElementHead — 이름 칸, ConnectionHead)와 줄(fields.tsx: 숫자 칸·슬라이더 + 숫자 칸·고르는 칸·레이블이 보이지 않는 고르는 칸 SelectBox(조작 줄)·켬/끔·설명·지금 몫). 칸의 초안 글자·알림 문장·반영 시점은 받는 쪽이 정한다
    NodePanel · LiveNodePanel  노드의 카드(클러스터 안에서만, 고칠 칸 없음). LiveClusterLists 안에서 클러스터 카드의 목록 둘, PickList 고르는 목록(줄 하나가 단추), LivePodCap 파드 최대의 한 줄
    SelectedPanel 아키텍처와 고른 것 → 카드(없으면 null). 요소는 ElementPanel, 연결은 ConnectionPanel, 둘 다 지우기
    ElementPanel  요소 패널: 이름 칸·제품·종류마다의 줄(숫자 칸·슬라이더·켬/끔·설명). 슬라이더 끝은 연 때 값의 4배
    elementLines.ts  요소 → 줄 목록(값 이름·레이블·단위·슬라이더, change → 종류와 설정값 통째로. "노드"는 줄들을 담은 묶음 항목), 제품 목록. 순수 함수
    ConnectionPanel  연결 패널: "앞 → 뒤"·방식, 방식마다의 줄과 지금 몫
    connectionLines.ts  연결 → 줄 목록(비율·타임아웃·재시도, 설명, 지금 몫). 순수 함수
    NumberLineField  숫자 줄 하나(숫자 칸·슬라이더, 받은 값 → 명령). 요소·연결 패널이 같이 쓴다
    SelectLineField  고르는 줄 하나(방식·한 번에 늘리기, 받지 않으면 칸 아래 알림. 방식은 레이블 옆에 알아보기 단추), useGroupFolds.ts 펼친 묶음(App 이 가짐. 묶음마다의 처음 펼침과 저장 키는 표 FOLD_GROUPS)
    LiveNow       카드의 "지금"(SPEC-014, 올리면 뜨는 정보의 위 세 줄 + 원인)과 머리의 배지 LiveBadge. LiveClusterGroup 접는 묶음 "클러스터"(도는 클러스터 칸)
    LearnGroup    패널 맨 아래의 묶음 "알아보기"(SPEC-011): 접히면 한 줄, 펴면 역할·언제 쓰나와 "더 보기". LearnOpener 창을 여는 두 단추("더 보기"·방식 옆 단추)
    units.ts      화면 단위 ↔ 아키텍처 값(ms↔초, %↔0~1), 칸 글자 검사와 받지 않는 값의 문장(범위 rangeText, 명령의 이유 rejectText)
    sizingText.ts 노드 크기의 문장(SPEC-012): 노드 하나에 놓이는 수와 먼저 차는 것 fitText, 줄 수 있는 양 allocatableText, 고르는 줄의 글자 instanceLabel. 인스턴스 종류와 요청량을 받아 room.ts 로 잰다. 순수 함수
    priceText.ts  제품 → 값 한 줄(SPEC-013, 요금 표의 단가). 순수 함수
    panelActions.ts  패널·트래픽 → 명령(edit 한 단계·slide 묶음·settle)
  cluster/        클러스터 칸(SPEC-006): 그림(Cluster — 그릴 값 clusterData.ts 만 받는다), 결과 → 그릴 값·어느 컴퓨트인지·걸린 까닭·요약 문장(clusterView.ts — 순수, React·브라우저 전역 금지), 도는 계산에 잇기(LiveCluster). SPEC-012: ZoneGroups(영역 묶음 · 두 줄 노드 상자 · 막대), Pod(파드 칸 하나)
  cost/           비용 보기(SPEC-013): costText(값의 표기 · 센 법 · 패널의 한 줄, 순수 함수), CostButton · CostBreakdown(그릴 값만 받는다), costStore.ts 언제 다시 세는가(고리를 구독하는 저장소, React 를 모른다), costRows.ts 계산의 줄 → 내역의 줄(순수 함수), LiveCost 위 줄에 잇기(여닫기 · 포커스)
  frames/         구성도 틀의 순수 함수(React · React Flow · 브라우저를 모른다, 린트로 막음). frameRect.ts 클러스터 틀과 블록의 상자, diagramRects.ts 리전 · VPC · 서브넷, servicePlace.ts Service 이름표의 자리, connectionLine.ts 선이 닿는 면과 두 끝
  graph/          부하 테스트의 그래프 부품(SPEC-005, SPEC-014). 그릴 값과 처리기만 받는다. 전체(Overview)와 고른 요소(Element) 둘
    graphData.ts  그릴 값의 타입(OverviewData·ElementData·GraphMarkerData·LabelLine·BehindTime)
    behindText.ts 못 따라간 동안의 길이 글자 "1분 45초"(순수 함수, SPEC-008)
    geometry.ts   (시각, 값) → 그림 좌표, 못 따라간 동안의 면, 이름표·눈금·노드 글자의 자리. 순수 함수
    GraphFrame    두 그래프의 틀(눈금·칸·지금 선과 포인터 선의 이름표). 폭은 재지 않고 CSS 가 늘린다. LineKey 선 이름 앞의 견본
    OverviewGraph 시험 전체(위 칸 트래픽·올 모양, 아래 칸 응답 시간), ElementGraph 고른 요소 하나와 그 아래의 길이. 선은 data 가 바뀔 때만
    MiniGraph     작은 그래프: 그래프 판을 여닫는 단추
    GraphStrip    좁은 화면의 그래프 띠(접는 단추·범례·그래프 자리). 옆으로 넘치는 것을 자른다
    ShapeSelect   모양 고르는 칸(작은 그림 + SelectBox)
    history.ts    그래프의 기록(초마다 한 점, 요소마다 노드가 뜬 시각, 장애로 실패한 요청의 합, 고리 구독). React·브라우저 전역 금지(린트)
    graphView.ts  기록·아키텍처·결과 → 그릴 값(축·올 모양·눈금·고른 요소의 선·이름표·못 따라간 동안의 길이)과 읽는 것 createOverviewReader·createElementReader. React·브라우저 전역 금지(린트)
    LiveOverview · LiveElementGraph · LiveMiniGraph  고리·기록에 이어 포인터의 자리를 갖는다(앱이 쓰는 것). 접히면 없다
  doc/            저장과 예시 부품(SPEC-004). 값과 처리기만 받는다
    DocNameButton 위 줄의 이름 단추(이름 + ▾, aria-expanded, 감싸는 칸의 폭에서 말줄임, 누르는 곳은 위아래 44)
    NameMenu      앱의 이름 단추 + 이름 메뉴(펼침·첫 줄 포커스·Esc·밖 누르기·닫힐 때 쓰던 이름 반영·열린 동안 Delete/Backspace 막기·이름 칸 초안). 줄은 받는다. menuPlace.ts: 메뉴가 화면 오른쪽 끝을 넘을 때 옮길 거리, 순수 함수
    ExampleRows   메뉴의 "예시" 묶음(예시 셋 + 빈 캔버스, 지금 열린 줄 표시). 열린 동안만 지금 문서를 구독
    KeptRows      메뉴의 방금 것 줄(방금 것이 있을 때만, 메뉴의 첫 줄). 열린 동안만 작업 공간을 구독
    FileRows      메뉴의 "파일" 묶음(내보내기·불러오기)과 메뉴 밖의 숨긴 파일 입력 FileInput(고른 파일을 읽어 열거나 열지 못한 알림)
    download.ts   글자를 파일로 내려받기(Blob + a[download])
    fileFailureText.ts  열지 못한 파일의 알림 문장(판·모양 실패, 검사에 걸린 첫 문제의 알림용 짧은 문장)
    DocMenu       이름 메뉴(이름 칸·저장 상태 한 줄·받은 줄)와 줄 부품 MenuGroup·ExampleRow·KeptRow·FileRow
    ArchitectureThumb  예시 작은 그림(장식). thumbnail.ts: 요소 자리를 같은 배율로 줄인 네모·선, 순수 함수
    useWorkspace.ts  화면의 문서 쪽: 작업 공간 저장소를 처음 한 번 만드는 훅(처음 문서 또는 저장소 읽기, 읽지 못한 값의 알림·덮어쓰기, 탭 가림·pagehide 에 바로 저장, 저장 실패 알림). 브라우저 저장소(browserStorage, 꺼내기가 던지면 null)·페이지 닫힘(PageHide)
  release/        새로운 기능 보기(SPEC-007)
    notes.ts      버전마다의 글 묶음(ReleaseNote, RELEASE_NOTES). 글은 여기에만. React·브라우저 전역 금지(린트)
    version.ts    빌드 때 넣은 앱 버전, 앞 두 자리와 보이는 글자. React·브라우저 전역 금지(린트)
    versionOrder.ts 버전 글자("0.2")의 앞뒤를 숫자로: compareVersions(알 수 없는 모양이면 NaN)·isVersion
    seen.ts       본 버전(키 bottleneck.seenVersion) 읽고 쓰기(던지지 않음)와 알릴 것인가의 판단 seenOnOpen. React·브라우저 전역 금지(린트)
    VersionButton 위 줄의 버전 단추(모양), TitledDialog 제목과 몸을 받는 창의 틀(SPEC-009 도 같이 씀), ReleaseNoteView 글 묶음 하나 그리기
    WhatsNewDialog "새로운 기능" 창(글 묶음들 + 연 순간의 본 버전), useModalDialog.ts 창을 showModal 로 열고 ×·바깥·Esc 로 닫기
    useNewVersion.ts 새 버전 알림과 본 버전을 App 에 잇는 훅(판단은 seen.ts)
  learn/          알아보기(SPEC-011). 글(entries·entryOf)은 src/sim 의 타입만 읽고 화면 쪽을 모른다(src/display 가 글을 읽는다)
    entries.ts    항목 27개의 글(LearnEntry). 원고 docs/learn/entries.md 를 옮긴 것. 공식 문서 사이트 목록 DOC_SITES. React·브라우저 전역 금지(린트)
    entryOf.ts    고른 것(제품·연결 방식·클러스터·확장 방식) → 항목의 id 표. React·브라우저 전역 금지(린트)
    learnText.ts  화면의 말(칸의 머리·"새 탭")과 백틱 짝을 코드로 가르는 textParts
    useLearn.ts   창에 보이는 항목(= 마지막에 본 항목): open·openAt·select. 창이 떠 있는지는 App 의 dialog
    LearnDialog   "알아보기" 창(TitledDialog 의 panes + useModalDialog), LearnView 몸(목록과 글, 스크롤·포커스), EntryNav 항목 목록·좁은 창의 고르는 칸, EntryView 글 하나
    EntryText     글 한 칸의 글자(백틱 짝은 코드로). 창과 패널의 묶음이 같이 쓴다. bookPath.ts 책 그림(놓기 줄·방식 옆 단추)
  language/       언어(SPEC-021). language.ts 지금 언어의 저장소, firstLanguage.ts 어느 언어로 여는가(순수), chosenLanguage.ts 고른 언어를 브라우저에 잇기와 영어를 여는 빌드인가, useLanguage.ts React 연결, LanguageButton 언어 단추, words/ 영역마다의 사전(한국어의 모양이 타입, 영어가 satisfies). language · firstLanguage · words 는 React · 브라우저 전역 금지(린트)
  notice/         알림 한 줄
    NoticeLine    모양(role="status" 영역은 늘 있고 글자만 바뀐다, 단추 하나(action)와 닫기는 영역 밖, 면은 포인터를 막지 않는다)
    noticeStore.ts  알림 하나의 저장소(4초·남는 알림·단추 달린 알림 showWithAction·바꿔 끼우기, 타이머는 넣어 받는다). React 를 모르는 작은 저장소
    NoticeLayer   저장소의 알림을 캔버스 안에 그리는 층
  region/         리전의 복제 단추와 메뉴(RegionCopy), 리전의 카드(RegionPanel), 카드의 장애 절(OutageFields · LiveOutageFailures, SPEC-020), 글자(regionText) — SPEC-018
  edit/           고치는 명령과 되돌리기 기록. React·React Flow·브라우저를 모르는 순수 TypeScript (린트로 막음)
    fit.ts 틀의 어긋남과 맞는 자리 찾기, home.ts 눌러 놓는 자리, tidy.ts 정리(구성도 모양으로 다시 놓기), regions.ts 놓은 곳이 어느 리전인가(SPEC-018)
    editor.ts     입구(맨 위에 쓰는 법): 편집 상태 Editor(기록 + id 세는 값), edit(한 단계, 열린 묶음을 먼저 닫음)·editInBatch(끄는 동안)·endBatch·undo·redo·canUndo·canRedo, 50 단계
    commands.ts   명령의 타입(EditCommand)과 적용(applyCommand → 새 아키텍처·생긴 id | 이유 코드), 여럿을 같이 옮기기·지우기·복제(moveElements·removeElements·duplicate), 확장 방식 바꾸기(setScaleMethod), ＋ 판의 종류(connectableKinds), 끌어 잇기에서 이을 수 없는 요소와 이유(connectBlockers), 놓으면 붙을 이름(newElementName)
    ids.ts        새 id 받기(e<n>·c<n>, 한 번 쓴 id 는 다시 쓰지 않는다)
    footprint.ts  블록이 차지하는 자리(블록 크기 값 + 이름표 + 둘레 틈)와 겹침 판정(overlaps). 놓기·＋ 가 비킬 때 쓴다
    values.ts     설정값 하나의 검사와 받는 범위(숫자 칸 알림)
    moves.ts      옮기기 손동작: moveTo(끌기, 묶음을 열고 옮김)·moveBy(화살표 키), id 여럿(첫 id 가 격자의 기준), 화살표 한 칸(nudgeOf). 묶음은 손동작이 끝날 때 endBatch
    editorStore.ts  화면이 편집 상태를 받는 작은 저장소: update(편집 상태 → 편집 상태), 아키텍처가 바뀌면 onPresent(계산 고리)를 구독자보다 먼저 부른다
  workspace/      문서와 저장 규칙(SPEC-004). React·브라우저를 모르는 순수 TypeScript (린트로 막음). 저장소·타이머는 넣어 받는다
    document.ts   문서 { name, architecture, modified }와 만드는 함수(예시·빈 캔버스·파일), 저장 형식 글자 읽기 + 검사(readSavedText), 지금 열린 손대지 않은 그 문서인가(isOpenUntouched), 이름 칸이 받는 이름(nameFromField)
    workspace.ts  작업 공간 { current, kept }와 전이: changeCurrent(같은 값이면 그대로)·openDocument·restoreKept(방금 것 칸에 넣었는가)
    storage.ts    브라우저 저장소(KeyValueStorage) 읽고 쓰기: 키 bottleneck.current·bottleneck.kept, 값 { modified, file }. loadWorkspace(없거나 읽지 못하면 기준 예시, unreadable)·saveWorkspace(실패 값), 던지지 않음. hasSavedDocument(지금 문서의 키에 값이 있는가, 읽을 수 있는지는 묻지 않음)·getItemSafely
    deferredSaver.ts  미루는 저장기: schedule(0.5초 조용하면 저장)·flush(바로), 마지막으로 저장된 값과 같으면 쓰지 않음, 결과 onResult
    workspaceStore.ts  화면의 문서 쪽 저장소: 작업 공간·저장 상태(saved|failing), changeArchitecture·rename·open(방금 것 칸에 넣었는가)·restore(방금 것 되살리기, 없으면 null)·flush·saveNow, 실패가 시작될 때만 onSaveFailed
    fileName.ts   내보낼 파일 이름(〈이름〉.json, 못 쓰는 글자는 -, 비면 bottleneck.json)
  dev/Catalog     디자인 카탈로그 (개발 모드에서만). LoadSections(SPEC-005 견본)·ClusterSections(SPEC-006 견본)·ReleaseSections(SPEC-007 견본)·ScaleSections(SPEC-008 견본)·QuickSections(SPEC-009 견본)·DialogSample(창 견본의 틀)·graphSamples.ts(두 견본이 같이 쓰는 그래프 값)·Section(묶음)·SizingSections(SPEC-012 설정 패널의 줄)·CostSections(SPEC-013 견본)·FloatingSections(SPEC-014 견본)
  sim/            계산 모듈. 순수 TypeScript, React·브라우저 API 를 모른다 (ADR 001, 린트로 막음)
    architecture.ts  값의 타입(아키텍처·리전·요소·연결, 종류마다 설정값), 종류 목록, 리전 코드·사용자의 위치 목록, 모양·시험 길이 목록, 연결 방식 구하기, 연결 기본값, 요소의 리전(isInRegion·regionOf·firstRegionOf)
    regions.ts       리전의 표(이름·가용 영역)와 리전 사이의 왕복 지연(SPEC-018), 요소가 있는 곳 placeOf. 출처는 docs/ideas/multi-region.md
    shape.ts         부하 테스트의 모양 값(진행 → 꼭대기에 대한 비율)과 그 시각의 양. 걸음과 화면이 같이 쓴다
    products.ts      제품 표(값마다 출처), 제품으로 요소 만들기
    methods.ts       확장 방식(파드·노드)의 기본값 표와 값마다의 출처(SPEC-008)
    format.ts        저장 형식(판 번호 9 JSON(판 9 는 Route 53 의 상태 확인과 리전의 장애. 판 5 는 클러스터의 노드, 판 6 은 요청량 · 인스턴스 종류, 판 7 은 리전 · 요소의 리전 · 사용자의 위치, 판 8 은 Route 53 과 연결의 가중치 · 주. 아래는 판 4 까지의 것) — 이름 name·시험 길이 duration·발생원의 shape·컴퓨트의 nodes·확장 방식과 그 값, 판 1·2·3 은 읽어서 옮김) 내보내기·읽기. 쓸 때 요소·연결 안 필드는 이름 순서(같은 값이면 같은 글자). 읽기는 단언 없이 모양을 확인하고 실패를 값(종류 코드)으로 돌려준다
    examples.ts      예시 아홉(EXAMPLES·exampleById)과 빈 캔버스. 처음 트래픽은 examples-run.test.ts 가 고정
    validate.ts      검사: 아키텍처 → 문제 목록(코드·요소/연결·id·값 이름). 글자는 화면이 붙인다
    baseline.ts      기준 예시(SPEC-001) — 요소 여덟 개·연결 일곱 개·자리. 뒤 이슈의 테스트와 SPEC-002 첫 화면이 쓴다
    step.ts          한 걸음: 처음 상태 만들기·한 걸음(아키텍처, 상태) → 상태·결과 꺼내기 셋과, 고리가 쓰는 지운 요소의 상태 빼기(withoutRemoved)만 밖에 낸다. 걸음 0.05초 상수, 상태는 새 값으로 돌려준다. 큐 맞추기·발생원 결과도 여기
    rules.ts         종류 규칙: 자기 일 시간, 처리 한도(없음은 null), 나가는 연결마다 몫, 대기열·거절
    topology.ts      연결 방향 순서와 들어오고 나가는 연결·방식, 호출마다의 리전 사이 지연. 아키텍처 객체마다 한 번만 구한다
    routes.ts        Route 53 을 지나는 길(SPEC-019): 사용자 → Route 53 → 리전의 요소를 사용자마다 펴고 정책대로 몫을 나눈다. 길의 모양은 한 번, 몫은 시각마다(SPEC-020)
    failover.ts      넘어가기의 시간(SPEC-020): 장애 · 상태 확인의 값과 시각 → 장애 중인가 · 건강함 · 옮겨 간 비율. 순수 함수
    outage.ts        아키텍처에서 읽는 리전 장애: 지금 장애 중인 리전, Route 53 이 보는 건강함, 멈췄던 만큼 늦은 리전의 시계, 시각에 묶인 값이 바뀌었는가
    calls.ts         호출의 규칙: 호출에 걸리는 시간(리전 사이의 지연을 더해 타임아웃에서 자름), 재시도 배수와 끝내 실패하는 비율, 실패 비율 합치기, 기다림 한계
    autoscale.ts     자동 확장: 노드가 있는 컴퓨트(EKS)의 파드·노드를 걸음마다 맞추는 차례(설정 맞추기 → 파드 수 확인 → 놓기 → 노드 늘리기 → 노드 줄이기). 파드 수 확인은 원하는 수 → 한 번에 늘리기 → 줄이기 창(checkPods), 0개면 깨우는 주기로. 노드는 부르기까지의 간격마다 부른다. 걸음 수로 센다(배수가 아니면 올림)
    cluster.ts       파드·노드의 상태, 처음 상태, 놓기·노드 늘리기·줄이기, 화면이 읽을 ClusterResult. 부르는 차례는 autoscale.ts
    instances.ts     인스턴스 표(SPEC-012): 종류마다 vCPU · 메모리 · 줄 수 있는 양 · 파드 수 상한과 값마다의 출처. SPEC-013 이 요금을 더한다
    room.ts          자리 재기(SPEC-012): 노드의 남은 양에 파드가 몇 개 들어가고 무엇이 먼저 차는가(fitOf), 처음 들어가는 곳에 담기(packPods)
    prices.ts        요금 표(SPEC-013): 제품마다의 값 · 출처 · 확인한 날짜. 노드의 값은 instances.ts
    cost.ts          (아키텍처, 결과) → 비용의 줄 목록 · 합 · 한 달. 순수 함수
    status.ts        문제 신호와 상태: 괜찮음·아슬아슬·무너짐, 기대는 요소로 원인·따라 무너짐(따라간 원인 id), 먼저 무너진 곳
    testing.ts       계산 테스트가 같이 쓰는 도우미(작은 아키텍처 만들기·돌리기)
  test/           Vitest 준비(setup.ts, jsdom 의 React Flow 준비 reactFlow.ts), 대비 계산·토큰 읽기 도우미, 손으로 넘기는 프레임·탭 가림·동작 줄이기·화면 폭(frames.ts), setup.ts 가 tokens.css 를 jsdom 에 넣는다, 테스트용 아키텍처(architectures.ts — 기준 예시의 초당 양 바꾸기, 요소 30개), 손으로 넘기는 타이머·페이지 닫힘(frames.ts 의 manualTimer·manualPageHide), 메모리 저장소·쓰기가 던지는 저장소(storage.ts), v0.1.0 이 쓴 저장 형식 판 1 글자(savedV1.ts), SPEC-005 가 쓴 저장 형식 판 2 글자(savedV2.ts), SPEC-006 이 쓴 판 3 글자(savedV3.ts), 판 2 가 쓴 예시의 그때 모습(examplesInV2.ts — 넷째만 DB 가 RDS 보통), 판 5 가 쓴 글자(savedV5.ts)와 고치기 전의 계산으로 뽑은 걸음마다의 결과(v5Runs.ts — 다시 만들지 않는다, 적는 법은 recordRun.ts), 판 5 의 글자와 기록이 있는 예시 여섯(examplesInV5.ts)
e2e/              Playwright 테스트(docPage.ts: SPEC-004 E2E 가 같이 쓰는 도우미)
docs/             PRD, 스펙, 결정(ADR), 디자인, QA 체크리스트(qa/: 수동 QA 에 쓰는 파일), 아이디어
dev/              작업 계획 문서
```
