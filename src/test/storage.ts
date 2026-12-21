// 테스트가 넣는 브라우저 저장소(localStorage 대신). 실제 저장소(jsdom 의 localStorage)에 쓰지 않아 테스트끼리 새지 않는다
import type { KeyValueStorage } from '../workspace/storage'

export type MemoryStorage = KeyValueStorage & {
  readonly items: Map<string, string>
  // setItem 을 부른 수(같은 값을 다시 쓴 것도 센다)
  readonly writes: number
}

// 메모리 저장소. 처음 값을 넣어 "저장된 것이 있는" 브라우저를 흉내 낸다
export function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const items = new Map(Object.entries(initial))
  let writes = 0
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      writes += 1
      items.set(key, value)
    },
    removeItem(key) {
      items.delete(key)
    },
    get writes() {
      return writes
    },
  }
}

// 읽기는 되지만 쓰기가 던지는 저장소(사생활 보호 모드, 용량 초과). failing 을 끄면 다시 써진다
export function failingStorage(initial: Record<string, string> = {}): MemoryStorage & { failing: boolean } {
  const memory = memoryStorage(initial)
  return {
    failing: true,
    items: memory.items,
    getItem: memory.getItem,
    setItem(key, value) {
      if (this.failing) throw new Error('QuotaExceededError')
      memory.setItem(key, value)
    },
    removeItem: memory.removeItem,
    get writes() {
      return memory.writes
    },
  }
}
