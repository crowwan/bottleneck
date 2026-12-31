// @vitest-environment node
// 글 묶음과 쓰는 규칙 (SPEC-007 "글")
import { describe, expect, it } from 'vitest'
import { version as packageVersion } from '../../package.json'
import { inLanguage, type Language } from '../language/language'
import { RELEASE_NOTES, type ReleaseNote } from './notes'
import { releaseVersionOf } from './version'
import { compareVersions } from './versionOrder'

const MAX_FEATURES = 7

// 글에 쓰지 않는 말: 이슈·PR 번호, 파일 이름, 저장 형식의 판 번호
const FORBIDDEN = [/#\d/, /\.(?:tsx?|css)\b/, /판\s*\d/, /\b(?:format|schema)(?: version)? v?\d/i]

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/
const notesIn = (language: Language): readonly ReleaseNote[] => inLanguage(language, () => [...RELEASE_NOTES])

function textsOf(note: ReleaseNote): string[] {
  return [
    note.name,
    note.lead,
    ...note.features.flatMap(({ title, text }) => [title, text]),
    ...(note.also === null ? [] : [note.also]),
  ]
}

// 모두 바로 앞 것보다 옛것이면 겹치는 버전도 없다
function isNewestFirst(versions: readonly string[]): boolean {
  return versions.every((version, i) => i === 0 || compareVersions(versions[i - 1], version) > 0)
}

function forbiddenIn(texts: readonly string[]): string[] {
  return texts.filter((text) => FORBIDDEN.some((pattern) => pattern.test(text)))
}

describe.each([
  ['한국어', notesIn('ko'), 'src/release/notes.ts'],
  ['영어', notesIn('en'), 'src/release/notesEnglish.ts'],
] as const)('SPEC-007 SPEC-021 새로운 기능 보기 — %s 글 묶음', (_, notes, file) => {
  it('AC-23 맨 위 글 묶음의 버전이 앱의 버전(package.json)의 앞 두 자리와 같다', () => {
    expect(
      notes[0].version,
      `버전을 올렸으면 ${file} 맨 위에 그 버전의 글 묶음을 더한다 (SPEC-007 "글")`,
    ).toBe(releaseVersionOf(packageVersion))
  })

  it('AC-24 글 묶음의 버전이 두 자리이고, 겹치지 않고 새 버전부터 차례다', () => {
    const versions = notes.map(({ version }) => version)
    for (const version of versions) expect(version).toMatch(/^\d+\.\d+$/)
    expect(isNewestFirst(versions)).toBe(true)
  })

  it('AC-24 묶음마다 기능이 하나 이상 일곱 이하다', () => {
    for (const { version, features } of notes) {
      expect(features.length, version).toBeGreaterThanOrEqual(1)
      expect(features.length, version).toBeLessThanOrEqual(MAX_FEATURES)
    }
  })

  it('AC-24 이름·소개·기능의 이름과 설명·덧붙이는 말이 비어 있지 않다', () => {
    for (const note of notes) {
      for (const text of textsOf(note)) expect(text.trim(), note.version).not.toBe('')
    }
  })

  it('릴리스한 날은 YYYY-MM-DD 다', () => {
    for (const { version, date } of notes) expect(date, version).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('AC-25 글에 이슈·PR 번호, 파일 이름, 저장 형식의 판 번호가 없다', () => {
    expect(forbiddenIn(notes.flatMap(textsOf))).toEqual([])
  })
})

describe('SPEC-021 영어로 보기 — 새로운 기능의 글', () => {
  it('AC-21 두 언어의 버전 · 날짜 · 기능의 수 · 덧붙이는 말이 있는지가 차례까지 같다', () => {
    const shapeOf = ({ version, date, features, also }: ReleaseNote) => ({ version, date, features: features.length, also: also !== null })
    expect(notesIn('en').map(shapeOf)).toEqual(notesIn('ko').map(shapeOf))
  })

  it('AC-21 영어 글에 한글이 없고, 화면이 그리지 않는 표시(백틱 · 별표)가 남지 않는다', () => {
    const texts = notesIn('en').flatMap(textsOf)
    expect(texts.filter((text) => HANGUL.test(text) || /[`*]/.test(text))).toEqual([])
  })
})

describe('SPEC-024 롤링 배포 — 새로운 기능의 글', () => {
  it.each([
    ['ko', ['파드의 상태 다섯', 'Events', '배포']],
    ['en', ['Five pod states', 'Events', 'Rollout']],
  ] as const)('AC-27 v0.7 의 글에 파드의 상태 · Events · 롤링 배포가 있다 (%s)', (language, titles) => {
    const note = notesIn(language).find(({ version }) => version === '0.7')
    expect(note?.features.map(({ title }) => title)).toEqual(expect.arrayContaining([...titles]))
  })
})

describe('SPEC-007 새로운 기능 보기 — 처음 글', () => {
  it('AC-26 v0.1 의 글이 스펙의 것과 같다', () => {
    // docs/specs/SPEC-007-whats-new.md "글" 의 v0.1 을 옮겨 적었다
    expect(RELEASE_NOTES.find(({ version }) => version === '0.1')).toEqual({
      version: '0.1',
      name: '첫 버전',
      date: '2026-12-22',
      lead: '인프라 요소를 놓고 이어서, 트래픽을 올리면 어디가 먼저 무너지는지 봅니다.',
      features: [
        { title: '놓고 잇기', text: '사용자, 로드 밸런서, 서버, 큐, 캐시, DB, 외부 API 를 캔버스에 놓고 선으로 잇습니다.' },
        { title: '트래픽 흘려 보기', text: '초당 요청 수를 올리면 요청이 점으로 흐릅니다. 먼저 무너진 곳과 그 때문에 따라 무너진 곳이 다르게 보입니다.' },
        { title: '설정 바꿔 보기', text: '서버 개수, 처리 시간, 타임아웃, 재시도 같은 값을 바꾸면 결과가 바로 달라집니다.' },
        { title: '빠르게 돌리기', text: '1배, 4배, 16배로 돌리고, 멈추거나 처음부터 다시 볼 수 있습니다.' },
        { title: '저장과 예시', text: '만든 것은 브라우저에 저절로 저장됩니다. 파일로 내보내고 불러올 수 있고, 예시 셋으로 바로 시작할 수 있습니다.' },
        { title: '되돌리기', text: '고친 것을 한 단계씩 되돌리고 다시 할 수 있습니다.' },
      ],
      also: null,
    })
  })
})

// 실제 글은 규칙을 지키므로 어긴 글을 잡는지는 견본으로 본다
describe('SPEC-007 새로운 기능 보기 — 규칙 검사가 어긴 것을 잡는다', () => {
  it('AC-24 버전의 차례: 새것부터만 맞고, 옛것부터이거나 겹치면 틀리다. 숫자로 견준다', () => {
    expect(isNewestFirst(['1.0', '0.10', '0.9'])).toBe(true)
    expect(isNewestFirst(['0.9', '0.10'])).toBe(false)
    expect(isNewestFirst(['0.2', '0.2'])).toBe(false)
  })

  it('AC-25 쓰지 않는 말: #숫자 · .ts · .tsx · .css · 판 숫자', () => {
    const bad = ['고침 (#12)', 'notes.ts를 고쳤습니다', 'App.tsx', 'Doc.css', '판 2 로 저장합니다', '판3', 'Saved as format 9', 'format version 9']
    expect(forbiddenIn(bad)).toEqual(bad)
    expect(forbiddenIn(['v0.2 에서 내보낸 파일은 v0.1 에서 열리지 않습니다.'])).toEqual([])
  })
})
