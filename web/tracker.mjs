export const corners = [[155, 50], [1136, 35], [1134, 675], [166, 672]]
  .map(([x, y]) => [x / 1280, y / 720])

const round = n => Math.round(n * 100000) / 100000
const clamp = n => Math.max(0, Math.min(1, n))

// Invert a bilinear pitch patch by refining the local horizontal and vertical axes.
export function project(x, y, quad = corners) {
  const [[a, b], [c, d], [e, f], [g, h]] = quad
  const dx = e - g - c + a, dy = f - h - d + b
  let u = 0.5, v = 0.5
  for (let i = 0; i < 5; i++) {
    const ux = c - a + dx * v, uy = d - b + dy * v
    const vx = g - a + dx * u, vy = h - b + dy * u
    const det = ux * vy - uy * vx
    if (!(det > 1e-6)) throw new RangeError('Check the pitch corners and their order')
    const rx = x - a - ux * u - (g - a) * v
    const ry = y - b - uy * u - (h - b) * v
    u += (rx * vy - ry * vx) / det
    v += (ry * ux - rx * uy) / det
  }
  return [u, v]
}

function point(x, y, [u, v]) {
  return { x: round(x), y: round(y), u: round(clamp(u)), v: round(clamp(v)) }
}

function detect(pixels, width, height, quad) {
  const mask = new Uint8Array(width * height)
  const seeds = []
  for (let i = 0; i < mask.length; i++) {
    const r = pixels[i * 4], g = pixels[i * 4 + 1], b = pixels[i * 4 + 2]
    if (b - g > 4 && b - r > 20) mask[i] = 1
    else if (Math.min(r, g, b) > 188 && g - b < 10 && g - r < 13) mask[i] = 2
    else if (r - g > 45 && r - b > 43) mask[i] = 3
    else if (r - b > 70 && g - b > 50 && r > 195) mask[i] = 4
    else continue
    seeds.push(i)
  }

  const hits = []
  const radius = Math.max(1, Math.round(width / 640))
  const candidates = []
  for (const index of seeds) {
    const color = mask[index]
    if (!color) continue
    const cluster = [index]
    mask[index] = 0
    let sx = 0, sy = 0, bright = false
    for (const p of cluster) {
      const x = p % width, y = Math.floor(p / width)
      sx += x + 0.5
      sy += y + 0.5
      if (color === 2 && Math.min(pixels[4 * p], pixels[4 * p + 1], pixels[4 * p + 2]) > 211) bright = true
      for (let j = Math.max(0, y - radius); j <= Math.min(height - 1, y + radius); j++) {
        for (let k = Math.max(0, x - radius); k <= Math.min(width - 1, x + radius); k++) {
          const q = j * width + k
          if (mask[q] === color) {
            mask[q] = 0
            cluster.push(q)
          }
        }
      }
    }
    const size = cluster.length
    if (size > 70 || size < (color === 1 ? 3 : 4)) continue
    if (color === 2 && !bright) continue
    const x = sx / size / width, y = sy / size / height
    const [u, v] = project(x, y, quad)
    if (u < 0 || v < -0.005 || u > 1 || v > 1.005) continue
    if (color > 2 && (Math.abs(v - 0.5) > 0.26 || (color === 3 ? u > 0.32 : u < 0.68))) continue
    const team = color === 1 || color === 4 ? 'blue' : 'white'
    candidates.push({ team, size, ...point(x, y, [u, v]) })
    if (candidates.length > 256) throw new RangeError('Too many color regions. Use a clear overhead pitch view.')
  }
  for (const {size, ...hit} of candidates.sort((a, b) => b.size - a.size)) {
    if (!hits.some(p => p.team === hit.team && distance(p, hit) < 0.9)) hits.push(hit)
  }
  return hits
}

function distance(a, b) {
  return Math.hypot((a.u - b.u) * 105, (a.v - b.v) * 68)
}

function assign(hits, previous, t, nextId) {
  const edges = []
  for (const track of previous) {
    const dt = t - track.t
    const prediction = { u: track.u + track.du * dt, v: track.v + track.dv * dt }
    for (const hit of hits) {
      if (track.team !== hit.team || distance(track, hit) > 0.9 + 10 * dt) continue
      edges.push({ track, hit, cost: distance(prediction, hit) + dt })
    }
  }
  const taken = new Set()
  const updated = []
  for (const {track, hit} of edges.sort((a, b) => a.cost - b.cost)) {
    if (taken.has(track) || hit.id) continue
    taken.add(track)
    hit.id = track.id
    const du = (hit.u - track.u) / (t - track.t)
    const dv = (hit.v - track.v) / (t - track.t)
    updated.push({ ...hit, t, du: (track.du + du) / 2, dv: (track.dv + dv) / 2 })
  }
  for (const hit of hits) {
    if (hit.id) continue
    hit.id = nextId()
    updated.push({ ...hit, t, du: 0, dv: 0 })
  }
  return updated.concat(previous.filter(track => !taken.has(track)))
}

export class Tracker {
  constructor(quad = corners) {
    if (quad.length !== 4 || !quad.every((p, i) => {
      const [x, y] = p, [a, b] = quad[(i + 1) % 4], [c, d] = quad[(i + 2) % 4]
      return p.length === 2 && p.every(n => Number.isFinite(n) && n >= 0 && n <= 1) &&
        (a - x) * (d - b) - (b - y) * (c - a) > 1e-6
    })) throw new RangeError('Select four clockwise corners starting at top left')
    this.quad = quad.map(p => [...p])
    this.tracks = []
    this.nextId = 1
    this.time = -1
  }

  step(rgba, width, height, t, ball = null) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
        rgba.length !== width * height * 4) throw new RangeError('Invalid RGBA frame')
    if (!Number.isFinite(t) || t < 0 || t <= this.time) throw new RangeError('Frames must be in time order')
    if (ball !== null && ![ball.x, ball.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
      throw new RangeError('Ball must be inside the frame')
    }
    const players = detect(rgba, width, height, this.quad)
    const visible = ball && point(ball.x, ball.y, project(ball.x, ball.y, this.quad))
    this.tracks = assign(players, this.tracks.filter(p => t - p.t <= 0.65), t, () => this.nextId++)
    this.time = t
    const inPlay = visible && visible.u > 0 && visible.u < 1 && visible.v > 0 && visible.v < 1
    const nearby = inPlay ? players.map(p => ({p, d: distance(p, visible)}))
      .sort((a, b) => a.d - b.d) : []
    const contested = nearby.some(({p, d}) => p.team !== nearby[0].p.team && d - nearby[0].d < 0.5)
    const owner = contested || nearby[0]?.d > 2.5 ? null : nearby[0]?.p
    return {t: round(t), players, ball: visible, possession: owner?.team ?? null, owner: owner?.id ?? null}
  }
}
