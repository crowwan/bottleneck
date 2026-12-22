import { useId, type ReactNode } from 'react'

// 카탈로그의 묶음 하나: 제목이 영역 이름이다
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="catalog-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}
