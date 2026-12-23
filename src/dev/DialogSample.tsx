import type { ReactNode } from 'react'
import { TitledDialog } from '../release/TitledDialog'

// 창을 화면 가운데에 띄우지 않고 뒤 가림 색의 틀 안에 펼쳐 둔다. low 면 틀의 높이가 정해져 있어 창이 넘친다
export function DialogSample({ title, low = false, panes = false, children }: { title: string; low?: boolean; panes?: boolean; children: ReactNode }) {
  return (
    <div className="catalog-dialog" data-low={low}>
      <TitledDialog open title={title} panes={panes} onClose={() => undefined}>
        {children}
      </TitledDialog>
    </div>
  )
}
