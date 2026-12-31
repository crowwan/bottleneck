// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = new URL('../../', import.meta.url)
const APP = 'https://bottleneck-red.vercel.app'

const read = (file: string): string => readFileSync(new URL(file, ROOT), 'utf8')

// 제목 다음의 첫 글 줄
const firstLineOf = (markdown: string): string | undefined => markdown.split('\n').slice(1).find((line) => line !== '')

const imagesOf = (markdown: string): string[] => Array.from(markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g), ([, path]) => path)

// 링크와 그림이 가리키는 곳 모두
const targetsOf = (markdown: string): string[] => Array.from(markdown.matchAll(/\]\(([^)]+)\)/g), ([, target]) => target)

const missingIn = (paths: readonly string[]): string[] => paths.filter((path) => !existsSync(new URL(path, ROOT)))

const korean = read('README.md')
const english = read('README.en.md')

describe('SPEC-021 영어로 보기 — README', () => {
  it('AC-22 두 README 의 맨 위에 서로의 링크가 있다', () => {
    expect(firstLineOf(korean)).toBe('**한국어** · [English](README.en.md)')
    expect(firstLineOf(english)).toBe('[한국어](README.md) · **English**')
  })

  it('AC-22 영어 README 의 그림은 한국어 README 와 같은 여섯 장이고 모두 영어 화면의 폴더에 있다', () => {
    const images = imagesOf(english)
    expect(images).toHaveLength(6)
    expect(images).toEqual(imagesOf(korean).map((path) => path.replace('docs/readme/', 'docs/readme/en/')))
    expect(missingIn(images)).toEqual([])
  })

  it('AC-22 영어 README 에서 앱으로 가는 링크는 영어로 연다', () => {
    const links = targetsOf(english).filter((target) => target.startsWith(APP))
    expect(links).toEqual([`${APP}/?lang=en`])
  })

  it.each([
    ['README.md', korean],
    ['README.en.md', english],
  ])('AC-22 %s 가 가리키는 레포 안의 그림과 문서가 모두 있다', (_, markdown) => {
    const paths = targetsOf(markdown).filter((target) => !/^https?:/.test(target))
    expect(paths).not.toEqual([])
    expect(missingIn(paths)).toEqual([])
  })
})
