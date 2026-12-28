// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KINDS, type Architecture } from '../sim/architecture'
import { BLANK_ARCHITECTURE, exampleById } from '../sim/examples'
import { newElementName, type EditCommand } from './commands'
import { createEditor, edit, type Editor } from './editor'

function edited(editor: Editor, command: EditCommand, language: 'ko' | 'en'): Editor {
  const result = edit(editor, command, language)
  if (!result.ok) throw new Error(result.reason)
  return result.editor
}

const namesOf = ({ elements }: Architecture) => elements.map(({ name }) => name)
const BASE = exampleById('asyncQueue').architecture

describe('SPEC-021 영어로 보기 — 새로 생기는 요소의 이름', () => {
  it('AC-10 놓기 · 눌러 놓기 · 이어 놓기 · 끼워 넣기의 이름이 넘긴 언어의 것이고, 같은 이름에는 번호가 붙는다', () => {
    const editor = createEditor(BASE)
    const commands: EditCommand[] = [
      { type: 'addElement', kind: 'source', x: 0, y: 600 },
      { type: 'addAtHome', kind: 'db', x: 0, y: 0 },
      { type: 'addConnected', from: 'worker', kind: 'db' },
      { type: 'insertElement', connection: 'c7', element: { kind: 'compute' } },
    ]
    const added = (language: 'ko' | 'en') => commands.map((command) => namesOf(edited(editor, command, language).present).at(-1))
    expect(added('en')).toEqual(['Users', 'RDS small', 'RDS small', 'EKS'])
    expect(added('ko')).toEqual(['사용자 2', 'RDS 작게', 'RDS 작게', 'EKS'])
    const once = edited(createEditor(BLANK_ARCHITECTURE), { type: 'addElement', kind: 'source', x: 0, y: 0 }, 'en')
    expect(newElementName(once.present, 'source', 'en')).toBe('Users 2')
  })

  it('끄는 동안 보이는 이름에 한글이 없다', () => {
    expect(KINDS.map((kind) => newElementName(BLANK_ARCHITECTURE, kind, 'en')).filter((name) => /[가-힣]/.test(name))).toEqual([])
  })

  it('다른 언어의 화면에서 놓은 것도 제품 이름이면 제품을 따라 바뀌고, 사람이 적은 이름은 그대로다', () => {
    const korean = edited(createEditor(BLANK_ARCHITECTURE), { type: 'addElement', kind: 'db', x: 0, y: 0 }, 'ko')
    const { id } = korean.present.elements[0]
    expect(namesOf(edited(korean, { type: 'changeProduct', id, product: 'rdsLarge' }, 'en').present)).toEqual(['RDS large'])
    const named = edited(korean, { type: 'rename', id, name: '주문 DB' }, 'en')
    expect(namesOf(edited(named, { type: 'changeProduct', id, product: 'rdsLarge' }, 'en').present)).toEqual(['주문 DB'])
  })

  it('복제한 이름은 원래 이름의 언어를 따른다', () => {
    const korean = edited(createEditor(BLANK_ARCHITECTURE), { type: 'addElement', kind: 'source', x: 0, y: 0 }, 'ko')
    expect(namesOf(edited(korean, { type: 'duplicate', ids: [korean.present.elements[0].id] }, 'en').present)).toEqual(['사용자', '사용자 2'])
  })
})
