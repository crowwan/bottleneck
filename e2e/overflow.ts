import type { Page } from '@playwright/test'

// 글자가 담긴 것 밖으로 나가는지 재는 도우미(SPEC-021 AC-15). 담긴 것의 목록을 적어 두지 않아 새 부품도 저절로 본다:
// - 글자 줄마다 그것을 담은 단추와 면(테두리나 바닥색이 있는 가장 가까운 것)의 안에 있는가. 말줄임하는 칸의 글자는 칸에서 끝난 것으로 치고, 스크롤로 가려진 것은 뺀다
// - 한 면 안의 글자끼리, 캔버스의 블록과 그 이름표 · 배지끼리 겹치지 않는가
// - 조각 · 카드 · 창 안의 칸이 제 자리보다 넓지 않은가(면이 없는 칸은 글자가 옆 칸으로 나가도 면 안에 있다)
// SVG 안의 글자(클러스터의 안쪽 그림)는 보지 않는다: 판의 옆면에 눕힌 것이라 네모로 견줄 수 없다

export type Overflow = { text: string; inside: string; by: number; why: '넘침' | '잘림' | '겹침' }

// 글자의 폭은 소수라 1px 까지, 글자 줄의 네모는 글자보다 줄 사이만큼 커서 위아래로 4px 까지는 넘친 것이 아니다
const SLACK = { across: 1, down: 4 }

// 칸보다 넓은 것이 제 모양인 것: 펼친 것을 매단 칸, 그래프의 지금 선, 누르는 곳을 넓힌 그림 단추와 그 칸(음수 여백), 앞이 가려지는 영역 이름, 글자 칸(안에서 스크롤한다)
const OWN_SHAPE = '.doc-name-menu, .cost-menu, .traffic-part, .controls-bar, .graph, .graph *, .panel-label-group, .panel-fold-action, .graph-toggle, .cluster-zone-label, .cluster-zone-label *, input, select'

export async function overflowsIn(page: Page): Promise<Overflow[]> {
  return page.evaluate(
    ({ slack, ownShape }) => {
      const found: { text: string; inside: string; by: number; why: '넘침' | '잘림' | '겹침' }[] = []
      const nameOf = (element: Element): string => element.tagName.toLowerCase() + [...element.classList].map((name) => `.${name}`).join('')
      const round = (value: number): number => Math.round(value * 10) / 10
      const clear = (color: string): boolean => color === 'transparent' || color.endsWith(', 0)')
      const hasFace = (style: CSSStyleDeclaration): boolean => !clear(style.backgroundColor) || (parseFloat(style.borderLeftWidth) > 0 && !clear(style.borderLeftColor))
      const shortens = (style: CSSStyleDeclaration): boolean => style.overflowX !== 'visible' && style.textOverflow === 'ellipsis'
      const isShown = (element: Element): boolean =>
        element.closest('[inert]') === null && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && getComputedStyle(element).clipPath !== 'inset(50%)'
      const overlapOf = (one: DOMRect, other: DOMRect): { across: number; down: number } => ({
        across: Math.min(one.right, other.right) - Math.max(one.left, other.left),
        down: Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top),
      })

      const lines: { text: string; rect: DOMRect; element: Element; face: Element }[] = []
      const addLine = (text: string, element: Element, rect: DOMRect): void => {
        let { left, right, top, bottom } = rect
        let face: Element = element
        for (let box: Element | null = element; box !== null && box !== document.body; box = box.parentElement) {
          const style = getComputedStyle(box)
          if (style.display === 'inline' || style.display === 'contents') continue
          face = box
          const edge = box.getBoundingClientRect()
          const inside = nameOf(box)
          const scale = box instanceof HTMLElement && box.offsetWidth > 0 ? edge.width / box.offsetWidth : 1 // 캔버스의 배율
          const report = (across: number, down: number, why: '넘침' | '잘림'): void => {
            if (across / scale > slack.across || down / scale > slack.down) found.push({ text, inside, by: round(Math.max(across, down) / scale), why })
          }
          const across = Math.max(edge.left - left, right - edge.right)
          if (shortens(style)) {
            left = Math.max(left, edge.left)
            right = Math.min(right, edge.right)
            if (right <= left) return
          } else if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
            if (bottom <= edge.top || top >= edge.bottom) return // 스크롤로 가려진 것
            if (style.overflowX !== 'visible') report(across, 0, '잘림')
            if (style.overflowY === 'hidden' || style.overflowY === 'clip') report(0, Math.max(edge.top - top, bottom - edge.bottom), '잘림')
            top = Math.max(top, edge.top)
            bottom = Math.min(bottom, edge.bottom)
          }
          if (hasFace(style) || box.matches('button')) {
            report(Math.max(edge.left - left, right - edge.right), Math.max(edge.top - top, bottom - edge.bottom), '넘침')
            if (hasFace(style)) break
          } else if (style.position === 'absolute') {
            // 면 밖에 놓이는 것이 제 모양인 이름표(블록 아래, 틀의 위): 제 상자의 폭과만 견준다. 폭 없는 상자는 가운데를 맞추는 점이다
            if (edge.width > 0) report(Math.max(edge.left - left, right - edge.right), 0, '넘침')
            break
          }
        }
        if (right > left && bottom > top) lines.push({ text, rect: new DOMRect(left, top, right - left, bottom - top), element, face })
      }

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        const element = node.parentElement
        const text = node.textContent?.trim() ?? ''
        // ▾ 는 돌려 놓은 그림이라 네모가 글자와 다르다
        if (text === '' || element === null || element.closest('svg, script, style, .graph-chevron') !== null || !isShown(element)) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) if (rect.width >= 1) addLine(text, element, rect)
      }
      for (const [index, one] of lines.entries())
        for (const other of lines.slice(index + 1)) {
          if (one.face !== other.face || one.element === other.element) continue
          const { across, down } = overlapOf(one.rect, other.rect)
          if (across > slack.across && down > slack.down) found.push({ text: `${one.text} × ${other.text}`, inside: nameOf(one.face), by: round(across), why: '겹침' })
        }

      const wide = [...document.querySelectorAll('.piece *, .card *, .sheet *, .app-top *, .graph-strip *, dialog *')].filter((box) => {
        if (box.clientWidth <= 1 || box.scrollWidth - box.clientWidth <= slack.across || box.matches(ownShape) || box.closest('svg') !== null || box.querySelector('.graph, .panel-fold-action') !== null) return false
        const style = getComputedStyle(box)
        return style.display !== 'inline' && !shortens(style) && isShown(box)
      })
      for (const box of wide)
        if (!wide.some((inner) => inner !== box && box.contains(inner))) found.push({ text: box.textContent?.slice(0, 60) ?? '', inside: nameOf(box), by: box.scrollWidth - box.clientWidth, why: '넘침' })

      const marks = [...document.querySelectorAll('.element-block, .element-block-name, .element-block-badge')].filter(isShown)
      for (const [index, one] of marks.entries())
        for (const other of marks.slice(index + 1)) {
          if (one.closest('.element-block') === other.closest('.element-block')) continue
          const { across, down } = overlapOf(one.getBoundingClientRect(), other.getBoundingClientRect())
          if (across > slack.across && down > slack.across) found.push({ text: `${one.textContent} × ${other.textContent}`, inside: '캔버스', by: round(across), why: '겹침' })
        }
      return found
    },
    { slack: SLACK, ownShape: OWN_SHAPE },
  )
}

// 가로 스크롤이 생긴 만큼(px)
export async function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}
