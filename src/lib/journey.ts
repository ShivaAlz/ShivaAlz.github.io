// Globe with the Shiraz → Magdeburg flight on the great circle,
// landmarks on both cities and an airplane (animated in the shader).

type LatLon = { lat: number; lon: number }
type Vec3 = [number, number, number]

const SHIRAZ: LatLon = { lat: 29.59, lon: 52.58 }
const MAGDEBURG: LatLon = { lat: 52.12, lon: 11.63 }
// Faces the camera.
const VIEW_CENTER: LatLon = { lat: 42, lon: 32 }

const RADIUS = 1.9
const ARC_LIFT = 0.28
const LANDMARK_HEIGHT = 0.85

// Share of points per part; the remainder is the airplane.
const GLOBE_SHARE = 0.65
const ARC_SHARE = 0.12
export const LANDMARK_SHARE = 0.09 // each

const AMBER: Vec3 = [1, 0.62, 0.2]
const ICE: Vec3 = [0.45, 0.78, 1]

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

const toSphere = ({ lat, lon }: LatLon): Vec3 => {
  const phi = toRadians(lat)
  const lambda = toRadians(lon - VIEW_CENTER.lon)
  const x = Math.cos(phi) * Math.sin(lambda)
  const y = Math.sin(phi)
  const z = Math.cos(phi) * Math.cos(lambda)
  const tilt = toRadians(VIEW_CENTER.lat)
  return [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)]
}

const shiraz = toSphere(SHIRAZ)
const magdeburg = toSphere(MAGDEBURG)
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const FLIGHT = {
  from: shiraz,
  to: magdeburg,
  omega: Math.acos(dot(shiraz, magdeburg)),
  radius: RADIUS,
  lift: ARC_LIFT,
}

const slerp = (a: Vec3, b: Vec3, t: number): Vec3 => {
  const omega = FLIGHT.omega
  const wa = Math.sin((1 - t) * omega) / Math.sin(omega)
  const wb = Math.sin(t * omega) / Math.sin(omega)
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]
}

const mixColor = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(v[0], v[1], v[2])
  return [v[0] / length, v[1] / length, v[2] / length]
}

// Top view, x = forward, y = sideways.
const airplanePoint = (): [number, number] => {
  const r = Math.random()
  const jitter = () => (Math.random() - 0.5) * 0.008
  if (r < 0.4) return [(Math.random() - 0.5) * 0.17 + jitter(), jitter()] // body
  if (r < 0.85) {
    const side = (Math.random() - 0.5) * 0.15 // wings, swept back
    return [0.015 - Math.abs(side) * 0.45 + jitter(), side]
  }
  const side = (Math.random() - 0.5) * 0.06 // tail
  return [-0.075 - Math.abs(side) * 0.3 + jitter(), side]
}

type Landmark = { positions: Float32Array; colors: Float32Array }

export const journeyShape = (count: number, hafezieh: Landmark, cathedral: Landmark) => {
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)

  // Packed into one vec4 to stay under the vertex attribute limit (16).
  // w: 0 globe, 1 arc (x = progress), 2 landmark (xyz = rise), 3 airplane (xy = shape)
  const motion = new Float32Array(count * 4)

  const set = (i: number, p: Vec3, c: Vec3) => {
    positions.set(p, i * 3)
    colors.set(c, i * 3)
  }

  // Fibonacci sphere
  const globeCount = Math.floor(count * GLOBE_SHARE)
  for (let i = 0; i < globeCount; i++) {
    const y = 1 - (2 * (i + 0.5)) / globeCount
    const ring = Math.sqrt(1 - y * y)
    const angle = i * Math.PI * (3 - Math.sqrt(5)) // golden angle
    const p: Vec3 = [Math.cos(angle) * ring, y, Math.sin(angle) * ring]
    const facing = (p[2] + 1) / 2
    const shade = 0.12 + 0.38 * facing
    const color = mixColor(ICE, AMBER, (p[0] + 1) / 2)
    set(i, [p[0] * RADIUS, p[1] * RADIUS, p[2] * RADIUS], [color[0] * shade, color[1] * shade, color[2] * shade])
  }

  // Flight path
  let i = globeCount
  const arcCount = Math.floor(count * ARC_SHARE)
  for (let k = 0; k < arcCount; k++, i++) {
    const t = k / (arcCount - 1)
    const p = slerp(shiraz, magdeburg, t)
    const height = RADIUS * (1 + ARC_LIFT * Math.sin(Math.PI * t))
    const jitter = () => (Math.random() - 0.5) * 0.04
    const color = mixColor(AMBER, ICE, t)
    set(i, [p[0] * height + jitter(), p[1] * height + jitter(), p[2] * height + jitter()], [color[0] * 0.55, color[1] * 0.55, color[2] * 0.55])
    motion.set([t, 0, 0, 1], i * 4)
  }

  // Landmarks: mostly screen-up with a slight lean; along the pure surface
  // normal they would face away and look squashed.
  const placeLandmark = (landmark: Landmark, city: Vec3) => {
    const up = normalize([city[0] * 0.25, 0.75 + city[1] * 0.25, city[2] * 0.25])
    const right = normalize([up[1], -up[0], 0]) // up × (0, 0, 1)
    const n = landmark.positions.length / 3
    let bottom = Infinity
    let top = -Infinity
    for (let k = 0; k < n; k++) {
      bottom = Math.min(bottom, landmark.positions[k * 3 + 1])
      top = Math.max(top, landmark.positions[k * 3 + 1])
    }
    const scale = LANDMARK_HEIGHT / (top - bottom)
    for (let k = 0; k < n && i < count; k++, i++) {
      const x = landmark.positions[k * 3] * scale
      const h = (landmark.positions[k * 3 + 1] - bottom) * scale
      set(
        i,
        [
          city[0] * RADIUS + right[0] * x + up[0] * h,
          city[1] * RADIUS + right[1] * x + up[1] * h,
          city[2] * RADIUS + right[2] * x + up[2] * h,
        ],
        [landmark.colors[k * 3], landmark.colors[k * 3 + 1], landmark.colors[k * 3 + 2]],
      )
      motion.set([up[0] * h, up[1] * h, up[2] * h, 2], i * 4)
    }
  }
  placeLandmark(hafezieh, shiraz)
  placeLandmark(cathedral, magdeburg)

  // Airplane: only its shape here, the position comes from the shader.
  for (; i < count; i++) {
    const [forward, sideways] = airplanePoint()
    motion.set([forward, sideways, 0, 3], i * 4)
    set(i, [shiraz[0] * RADIUS, shiraz[1] * RADIUS, shiraz[2] * RADIUS], [1, 0.95, 0.85])
  }

  return { positions, colors, motion }
}
