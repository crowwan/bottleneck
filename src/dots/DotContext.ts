import { createContext } from 'react'
import type { DotDriver } from './dotDriver'

// 캔버스가 연결 선에 점을 그리는 쪽을 건넨다. 없으면(디자인 카탈로그의 선 견본) 점을 그리지 않는다
export const DotContext = createContext<DotDriver | null>(null)
