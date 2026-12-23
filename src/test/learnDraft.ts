// 알아보기 원고(docs/learn/entries.md)를 코드의 항목과 같은 모양으로 읽는다 (SPEC-011 AC-6). 테스트만 쓴다
// 원고의 모양은 SPEC-011 "글 쓰는 규칙". 모양이 어긋나면 조용히 넘기지 않고 던진다
import { readFileSync } from 'node:fs'
import { ENTRY_GROUPS } from '../learn/entries'

// 칸의 이름과 차례
const FIELDS = ['id', '곁이름', '한 줄', '역할', '언제 쓰나', '주의할 점', '이 앱에서는', '이어진 항목', '공식 문서']

type DraftItem = { readonly group: string; readonly name: string; readonly lines: string[] }

export function readLearnDraft(): string {
  return readFileSync(new URL('../../docs/learn/entries.md', import.meta.url), 'utf8')
}

export function parseLearnDraft(markdown: string) {
  const items = itemsOf(markdown).map(({ group, name, lines }) => {
    const [id, sub, one, role, when, care, here, related, doc] = fieldsOf(name, lines)
    return { id, group, name, sub, one, role, when, care, here, related: related.split(', '), doc: docOf(name, doc) }
  })
  const idByName = new Map(items.map(({ name, id }) => [name, id]))
  // 없는 이름은 이름 그대로 남아 견줄 때 드러난다
  return items.map((item) => ({ ...item, related: item.related.map((name) => idByName.get(name) ?? name) }))
}

// 첫 묶음 머리 앞(제목과 머리말)은 글이 아니다
function itemsOf(markdown: string): DraftItem[] {
  const lines = markdown.split('\n')
  const start = lines.indexOf(`# ${ENTRY_GROUPS[0]}`)
  if (start < 0) throw new Error(`원고에 "# ${ENTRY_GROUPS[0]}" 묶음이 없다`)
  const items: DraftItem[] = []
  let group = ''
  for (const line of lines.slice(start)) {
    if (line === '') continue
    if (line.startsWith('# ')) group = line.slice(2)
    else if (line.startsWith('## ')) items.push({ group, name: line.slice(3), lines: [] })
    else {
      const item = items.at(-1)
      if (item === undefined) throw new Error(`항목 밖의 줄: ${line}`)
      item.lines.push(line)
    }
  }
  return items
}

function fieldsOf(name: string, lines: readonly string[]): string[] {
  if (lines.length !== FIELDS.length) throw new Error(`${name}: 칸이 ${lines.length}개다(${FIELDS.length}개여야 한다)`)
  return FIELDS.map((field, i) => {
    const head = `- ${field}: `
    if (!lines[i].startsWith(head)) throw new Error(`${name}: "${field}" 칸이 있어야 할 줄: ${lines[i]}`)
    return lines[i].slice(head.length)
  })
}

function docOf(name: string, text: string): { label: string; url: string } {
  const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(text)
  if (match === null) throw new Error(`${name}: 공식 문서는 [이름](주소) 하나다: ${text}`)
  return { label: match[1], url: match[2] }
}
