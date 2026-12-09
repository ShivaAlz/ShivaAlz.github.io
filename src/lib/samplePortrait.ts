// Image → point cloud. Pixels are importance-sampled: detailed areas
// (edges, skin) get more points than flat ones.

export type PointCloudData = {
  positions: Float32Array
  colors: Float32Array
  count: number
  cutout: HTMLCanvasElement // photo with transparent background
  worldWidth: number
  worldHeight: number
}

type Pixels = { data: Uint8ClampedArray; width: number; height: number }

const loadPixels = async (src: string): Promise<Pixels> => {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  return { data: ctx.getImageData(0, 0, img.width, img.height).data, width: img.width, height: img.height }
}

const isSkin = (r: number, g: number, b: number) => r > 110 && r > g && g > b && r - b > 40

const luminance = (data: Uint8ClampedArray, i: number) =>
  (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / (3 * 255)

const writePoint = (
  { data, width, height }: Pixels,
  i: number,
  p: number,
  positions: Float32Array,
  colors: Float32Array,
  jitter: number,
) => {
  const scale = 4 / height // 4 world units tall
  const x = (i % width) + (Math.random() - 0.5) * jitter
  const y = Math.floor(i / width) + (Math.random() - 0.5) * jitter
  const r = data[i * 4] / 255
  const g = data[i * 4 + 1] / 255
  const b = data[i * 4 + 2] / 255

  positions[p * 3] = (x - width / 2) * scale
  positions[p * 3 + 1] = -(y - height / 2) * scale
  // Shallow relief from brightness; deeper makes features smear when turning.
  positions[p * 3 + 2] = ((r + g + b) / 3) * 0.25

  // Lift darks so they stay visible on the dark page.
  colors[p * 3] = 0.15 + r * 0.85
  colors[p * 3 + 1] = 0.15 + g * 0.85
  colors[p * 3 + 2] = 0.15 + b * 0.85
}

const detailWeights = (pixels: Pixels, foreground: number[]) => {
  const { data, width } = pixels
  return foreground.map((i) => {
    const edge =
      Math.abs(luminance(data, i + 1) - luminance(data, i - 1)) +
      Math.abs(luminance(data, i + width) - luminance(data, i - width))
    const skin = isSkin(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) ? 1 : 0
    const flatDark = luminance(data, i) < 0.16 && edge < 0.05 ? 1 : 0
    if (flatDark) return 0.03
    return 0.15 + edge * 4 + skin * 0.8
  })
}

// Weighted random pick: binary search in the cumulative weights.
const pickWeighted = (cumulative: Float64Array) => {
  const target = Math.random() * cumulative[cumulative.length - 1]
  let low = 0
  let high = cumulative.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (cumulative[mid] < target) low = mid + 1
    else high = mid
  }
  return low
}

export const samplePortrait = async (src: string, maxPoints: number): Promise<PointCloudData> => {
  const pixels = await loadPixels(src)
  const { width, height } = pixels
  const { data } = pixels

  // The photo is a cutout: only fully opaque pixels become points.
  // Skip the 1 px border, the edge filter reads neighbours.
  const foreground: number[] = []
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      if (data[i * 4 + 3] > 200) foreground.push(i)
    }
  }

  const count = maxPoints
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)

  const weights = detailWeights(pixels, foreground)
  const cumulative = new Float64Array(weights.length)
  let runningSum = 0
  weights.forEach((w, k) => {
    runningSum += w
    cumulative[k] = runningSum
  })
  for (let p = 0; p < count; p++) {
    const i = foreground[pickWeighted(cumulative)]
    writePoint(pixels, i, p, positions, colors, 0.8)
  }

  return {
    positions,
    colors,
    count,
    cutout: makeCutout(pixels),
    worldWidth: (width * 4) / height,
    worldHeight: 4,
  }
}

// The photo already has a transparent background; only fade out its bottom edge.
const makeCutout = ({ data, width, height }: Pixels) => {
  const faded = new ImageData(new Uint8ClampedArray(data), width, height)
  for (let y = 0; y < height; y++) {
    const bottomFade = Math.min(1, (height - y) / (0.15 * height))
    for (let x = 0; x < width; x++) faded.data[(y * width + x) * 4 + 3] *= bottomFade
  }
  const cutout = document.createElement('canvas')
  cutout.width = width
  cutout.height = height
  cutout.getContext('2d')!.putImageData(faded, 0, 0)
  return cutout
}

export const scatterPositions = (count: number) => {
  const scattered = new Float32Array(count * 3)
  for (let p = 0; p < count; p++) {
    scattered[p * 3] = (Math.random() - 0.5) * 14
    scattered[p * 3 + 1] = (Math.random() - 0.5) * 9
    scattered[p * 3 + 2] = (Math.random() - 0.5) * 6
  }
  return scattered
}

// Neon line art on black: weighted by brightness, so points land on the lines.

export type ArtworkData = {
  positions: Float32Array
  colors: Float32Array
  image: HTMLCanvasElement
  worldWidth: number
  worldHeight: number
}

export const sampleArtwork = async (src: string, count: number): Promise<ArtworkData> => {
  const pixels = await loadPixels(src)
  const { data, width, height } = pixels

  const lit: number[] = []
  const weights: number[] = []
  for (let i = 0; i < width * height; i++) {
    const l = luminance(data, i)
    if (l < 0.12) continue
    lit.push(i)
    weights.push(l * l)
  }

  const cumulative = new Float64Array(weights.length)
  let runningSum = 0
  weights.forEach((w, k) => {
    runningSum += w
    cumulative[k] = runningSum
  })

  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  for (let p = 0; p < count; p++) {
    writePoint(pixels, lit[pickWeighted(cumulative)], p, positions, colors, 0.8)
  }

  return {
    positions,
    colors,
    image: fadeEdges(pixels),
    worldWidth: (width * 4) / height,
    worldHeight: 4,
  }
}

// The artwork's black is darker than the page: make it transparent.
const fadeEdges = ({ data, width, height }: Pixels) => {
  const faded = new ImageData(new Uint8ClampedArray(data), width, height)
  const margin = 0.08 * Math.min(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const toEdge = Math.min(x, y, width - 1 - x, height - 1 - y)
      const brightest = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) / 255
      const lit = Math.min(1, Math.max(0, (brightest - 0.04) / 0.14))
      faded.data[i * 4 + 3] = 255 * Math.min(1, toEdge / margin) * lit
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.putImageData(faded, 0, 0)
  return canvas
}
