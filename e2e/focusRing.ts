import type { Page } from '@playwright/test'

// 포커스 링을 그림으로 보는 도우미(controls·keyboard·load-test)

// 찍은 그림(PNG)에서 포커스 링 색(--color-ring)으로 칠해진 곳의 크기. 그림은 페이지 안에서 풀어 읽는다(따로 받는 꾸러미 없이)
export async function ringArea(page: Page, png: string): Promise<{ pixels: number; width: number; height: number }> {
  return page.evaluate(async (data) => {
    const probe = document.createElement('span')
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--color-ring')
    document.body.append(probe)
    const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? []).map(Number)
    probe.remove()

    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('canvas 2d 가 없다')
    context.drawImage(image, 0, 0)
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height)

    let pixels = 0
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < rgba.length; i += 4) {
      // 가장자리의 흐린 픽셀은 빼고 링 색에 가까운 것만
      if (Math.abs(rgba[i] - r) + Math.abs(rgba[i + 1] - g) + Math.abs(rgba[i + 2] - b) > 60) continue
      const x = (i / 4) % image.width
      const y = Math.floor(i / 4 / image.width)
      pixels += 1
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    return { pixels, width: right - left + 1, height: bottom - top + 1 }
  }, png)
}
