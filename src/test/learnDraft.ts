// 알아보기 원고(docs/learn/entries.md, 영어는 entries.en.md)를 코드의 항목과 같은 모양으로 읽는다 (SPEC-011 AC-6, SPEC-021 AC-20). 테스트만 쓴다
// 원고의 모양은 SPEC-011 "글 쓰는 규칙". 모양이 어긋나면 조용히 넘기지 않고 던진다
import { readFileSync } from 'node:fs'
import { inLanguage, type Language } from '../language/language'
import { learnWords } from '../language/words/learn'
import { ENTRY_GROUPS } from '../learn/entries'

const FILES: Readonly<Record<Language, string>> = { ko: 'entries.md', en: 'entries.en.md' }

// 칸의 이름과 차례
const FIELDS: Readonly<Record<Language, readonly string[]>> = {
  ko: ['id', '곁이름', '한 줄', '역할', '언제 쓰나', '주의할 점', '이 앱에서는', '이어진 항목', '공식 문서'],
  en: ['id', 'Alias', 'Summary', 'What it does', 'When to use it', 'Watch out for', 'In this app', 'Related', 'Docs'],
}

type DraftItem = { readonly group: string; readonly name: string; readonly lines: string[] }

export function readLearnDraft(language: Language): string {
  return readFileSync(new URL(`../../docs/learn/${FILES[language]}`, import.meta.url), 'utf8')
}

export function parseLearnDraft(markdown: string, language: Language) {
  const items = itemsOf(markdown, language).map(({ group, name, lines }) => {
    const [id, sub, one, role, when, care, here, related, doc] = fieldsOf(name, lines, FIELDS[language])
    return { id, group, name, sub, one, role, when, care, here, related: related.split(', '), doc: docOf(name, doc) }
  })
  const idByName = new Map(items.map(({ name, id }) => [name, id]))
  // 없는 이름은 이름 그대로 남아 견줄 때 드러난다
  return items.map((item) => ({ ...item, related: item.related.map((name) => idByName.get(name) ?? name) }))
}

// 첫 묶음 머리 앞(제목과 머리말)은 글이 아니다
function itemsOf(markdown: string, language: Language): DraftItem[] {
  const lines = markdown.split('\n')
  // 묶음의 머리 → 코드의 묶음. 모르는 머리는 그대로 남아 견줄 때 드러난다
  const names = inLanguage(language, () => learnWords().groups)
  const groupByHead = new Map<string, string>(ENTRY_GROUPS.map((group) => [`# ${names[group]}`, group]))
  const start = lines.findIndex((line) => groupByHead.has(line))
  if (start < 0) throw new Error('원고에 묶음의 머리가 없다')
  const items: DraftItem[] = []
  let group = ''
  for (const line of lines.slice(start)) {
    if (line === '') continue
    if (line.startsWith('# ')) group = groupByHead.get(line) ?? line
    else if (line.startsWith('## ')) items.push({ group, name: line.slice(3), lines: [] })
    else {
      const item = items.at(-1)
      if (item === undefined) throw new Error(`항목 밖의 줄: ${line}`)
      item.lines.push(line)
    }
  }
  return items
}

function fieldsOf(name: string, lines: readonly string[], fields: readonly string[]): string[] {
  if (lines.length !== fields.length) throw new Error(`${name}: 칸이 ${lines.length}개다(${fields.length}개여야 한다)`)
  return fields.map((field, i) => {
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
