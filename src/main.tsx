import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글꼴은 npm 패키지에서 앱 빌드에 넣는다(외부 CDN 을 부르지 않는다). 동적 서브셋이라 화면에 쓰인 글자의 조각만 내려받는다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
// 토큰이 먼저, 그 토큰을 쓰는 기본 스타일이 다음
import './styles/tokens.css'
import './base.css'
import { App } from './App'
import { browserStorage } from './doc/useWorkspace'
import { openLanguage } from './language/chosenLanguage'

// 그리기 전에 언어를 정한다(SPEC-021)
openLanguage(browserStorage())

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('index.html 에 #root 가 없다')
const root = createRoot(rootElement)

// 디자인 카탈로그는 개발 모드에서만 열린다. 빌드는 import.meta.env.DEV 를 false 로 바꿔 쓰므로
// 이 갈래와 카탈로그 파일이 프로덕션 빌드에 들어가지 않는다
if (import.meta.env.DEV && location.pathname === '/dev/catalog') {
  void import('./dev/Catalog').then(({ Catalog }) =>
    root.render(
      <StrictMode>
        <Catalog />
      </StrictMode>,
    ),
  )
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
