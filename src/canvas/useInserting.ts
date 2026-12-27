// 끌어서 끼워 넣기(SPEC-015 "끼워 넣기"): 포인터가 끼울 수 있는 연결 위에 있는지 보고, 놓으면 끼워질 연결을 저장소에 적는다.
// "연결 위"는 누르는 자리와 같은 판정이다: 그 점에서 맨 위에 있는 것이 연결의 선(길의 양쪽 --road-reach 까지)인가.
// 그래서 다른 블록이나 조각 · 카드가 덮은 곳에는 끼워지지 않는다. 끌고 있는 블록 자신은 없는 것으로 친다
import { useEffect, useMemo, type RefObject } from 'react'
import { canInsert, endsOf, type Insertable } from '../edit/commands'
import type { SimLoop } from '../loop/simLoop'
import { createInsertStore, type InsertStore } from './insertStore'
import { insertHintText } from './problemText'
import type { Size } from './placement'

// 놓기 줄에서 끄는 종류(가운데가 포인터에 온다)의 크기, 또는 캔버스의 블록에서 포인터를 누른 점까지의 거리와 크기(화면 px)
type Held = Size & { readonly what: Insertable; readonly dx: number; readonly dy: number }

export type Inserting = {
  store: InsertStore
  // 놓기 줄에서 끄는 동안: 이 자리에 놓으면 끼워질 연결을 표시하고, 끼워지는지 돌려준다. block 은 끄는 요소의 크기(화면 px)
  hover(what: Insertable, x: number, y: number, block: Size): boolean
  // 이 자리에 놓으면 끼워질 연결의 id. 끼워지지 않으면 null
  connectionAt(what: Insertable, x: number, y: number): string | null
  clear(): void
  // 캔버스의 블록 하나를 끌기 시작함. 놓을 때까지 포인터를 따라 표시한다. 이미 이어진 블록이면 아무 일도 없다
  grab(id: string): void
  // 끌던 블록을 놓음: 그 블록과 끼워질 연결. 끼워지지 않으면 null. 두 번째부터는 null
  drop(): { readonly id: string; readonly connection: string } | null
  // 포인터를 누른 자리. 끌기는 조금 움직인 뒤에 시작해, 블록에서 포인터까지의 거리를 이것으로 잰다
  pressed(x: number, y: number): void
}

export function useInserting(loop: SimLoop, section: RefObject<HTMLElement | null>): Inserting {
  const inserting = useMemo(() => createInserting(loop, () => section.current), [loop, section])
  useEffect(() => () => void inserting.drop(), [inserting])
  return inserting
}

function createInserting(loop: SimLoop, sectionOf: () => HTMLElement | null): Inserting {
  const store = createInsertStore()
  let press = { x: 0, y: 0 }
  let grabbed: (Held & { readonly id: string }) | null = null

  function connectionAt(what: Insertable, x: number, y: number): string | null {
    const section = sectionOf()
    const connection = section && lineAt(section, x, y, 'id' in what ? what.id : null)
    return connection !== null && canInsert(loop.getArchitecture(), connection, what) ? connection : null
  }

  function show({ what, dx, dy, width, height }: Held, x: number, y: number): boolean {
    const connection = connectionAt(what, x, y)
    const ends = connection === null ? null : endsOf(loop.getArchitecture(), connection)
    const canvas = sectionOf()?.getBoundingClientRect()
    if (connection === null || ends === null || !canvas) {
      store.set(null)
      return false
    }
    const heldId = 'id' in what ? what.id : null
    const left = x - dx - canvas.left
    const top = y - dy - canvas.top
    store.set({ connection, heldId, hint: insertHintText(ends), held: { left, top, right: left + width, bottom: top + height } })
    return true
  }

  // 끄는 동안의 포인터는 창에서 듣는다: 조각 위로 나가면 캔버스에는 오지 않는다. React Flow 가 놓기를 받는 mouseup 보다 먼저 온다
  function onPointer(event: PointerEvent): void {
    if (grabbed !== null && event.isPrimary) show(grabbed, event.clientX, event.clientY)
  }
  function listen(on: boolean): void {
    const change = on ? window.addEventListener : window.removeEventListener
    change('pointermove', onPointer, true)
    change('pointerup', onPointer, true)
  }

  return {
    store,
    connectionAt,
    hover: (what, x, y, block) => show({ what, dx: block.width / 2, dy: block.height / 2, ...block }, x, y),
    clear: () => store.set(null),
    grab(id) {
      const isConnected = loop.getArchitecture().connections.some(({ from, to }) => from === id || to === id)
      const block = blockOf(sectionOf(), id)?.getBoundingClientRect()
      if (isConnected || !block) return
      grabbed = { id, what: { id }, dx: press.x - block.left, dy: press.y - block.top, width: block.width, height: block.height }
      listen(true)
    },
    drop() {
      if (grabbed === null) return null
      const { id } = grabbed
      const connection = store.get()?.connection ?? null
      grabbed = null
      listen(false)
      store.set(null)
      return connection === null ? null : { id, connection }
    },
    pressed(x, y) {
      press = { x, y }
    },
  }
}

// 그 점에서 누르면 골라질 연결의 id. heldId 는 끌고 있는 블록
function lineAt(section: HTMLElement, x: number, y: number, heldId: string | null): string | null {
  const held = heldId === null ? null : blockOf(section, heldId)
  const top = document.elementsFromPoint(x, y).find((element) => !held?.contains(element))
  if (top === undefined || !section.contains(top)) return null
  return top.closest('.react-flow__edge')?.getAttribute('data-id') ?? null
}

function blockOf(section: HTMLElement | null, id: string): Element | null {
  return [...(section?.querySelectorAll('.react-flow__node') ?? [])].find((node) => node.getAttribute('data-id') === id) ?? null
}
