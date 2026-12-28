import { useEffect, useId, useRef, useState } from 'react'
import { cutTextOf, holderOf } from './cutText'
import { wordTips } from './useWordTip'
import { WordTip } from './WordTip'

// 말줄임된 글자의 전체(SPEC-021 AC-16). 앱에 하나만 두고, 어느 부품이든 말줄임된 글자를 담은 것에 올리거나 키보드로 가면 전체가 뜬다.
// 부품마다 달지 않는 까닭: 말줄임되는지는 언어와 폭에 따라 달라 그릴 때는 모르고, 새로 말줄임하는 부품이 빠뜨릴 수 없게. 읽히는 이름은 부품이 이미 전체로 갖고 있어 이것과 잇지 않는다
export function CutTextTip() {
  const id = useId()
  const anchor = useRef<Element | null>(null) // 포커스로 떴을 때 그 옆에 놓일 것
  const [text, setText] = useState<string | null>(null) // 떠 있는 글자

  useEffect(() => {
    let pointed: Element | null = null // 포인터 아래의 것
    // 다른 설명이 떠 있으면(틀의 글자, 말의 설명) 그것에 맡긴다
    function cutIn(holder: Element | null): string | null {
      const shown = wordTips.getTarget()
      return holder === null || (shown !== null && shown.id !== id) ? null : cutTextOf(holder)
    }
    // 누른 채 지나가는 동안(끌기)과 터치에는 뜨지 않는다
    const hovers = ({ pointerType, buttons }: PointerEvent): boolean => pointerType !== 'touch' && buttons === 0
    function onPointerOver(event: PointerEvent): void {
      if (!hovers(event)) return
      const holder = holderOf(event.target)
      if (holder !== pointed) wordTips.pointerLeave(id)
      pointed = holder
      const cut = cutIn(holder)
      if (cut === null) return
      setText(cut)
      wordTips.pointerAt(id, event.clientX, event.clientY)
    }
    // 포커스로 떠 있는 것은 포인터를 따라가지 않는다
    function onPointerMove(event: PointerEvent): void {
      const shown = wordTips.getTarget()
      if (hovers(event) && shown?.id === id && shown.via === 'pointer') wordTips.pointerAt(id, event.clientX, event.clientY)
    }
    function onPointerLeave(): void {
      pointed = null
      wordTips.pointerLeave(id)
    }
    function onFocusIn(event: FocusEvent): void {
      if (!(event.target instanceof Element) || !event.target.matches(':focus-visible')) return
      wordTips.pointerLeave(id)
      const cut = cutIn(holderOf(event.target))
      if (cut === null) return
      anchor.current = event.target
      setText(cut)
      wordTips.focus(id, event.target.getBoundingClientRect())
    }
    const onFocusOut = (): void => wordTips.blur(id)
    const stop = wordTips.subscribe(() => {
      if (wordTips.getTarget()?.id !== id) setText(null)
    })
    document.addEventListener('pointerover', onPointerOver)
    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    return () => {
      stop()
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [id])

  return text === null ? null : <WordTip id={id} hint={text} anchor={anchor} />
}
