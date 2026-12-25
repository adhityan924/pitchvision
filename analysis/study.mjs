import { readFileSync, writeFileSync } from 'node:fs'
import { corners, Tracker } from '../web/tracker.mjs'

const dev = process.argv[2] === '--dev'
const browser = process.argv[2] === '--browser'
const fps = 30000 / 6006
const [teams, ids, attributes, , ...rows] = readFileSync('.analysis/labels.csv', 'utf8')
  .trim().split(/\r?\n/).map(line => line.split(','))
if (rows.length !== 900 || teams.length !== 93 || teams[89] !== 'BALL' ||
    attributes.slice(1, 5).join() !== 'bb_height,bb_left,bb_top,bb_width') {
  throw new Error('Expected SoccerTrack drone labels with 22 players and a ball')
}

function center(row, i) {
  const box = row.slice(i, i + 4)
  if (box.some(s => !s || !Number.isFinite(Number(s)))) return null
  const [h, l, t, w] = box.map(Number)
  if (h <= 0 || w <= 0) return null
  return {x: (l + w / 2) / 3840, y: (t + h / 2) / 2160}
}

async function analyze() {
  const tracker = new Tracker()
  const frames = []
  const pixels = Buffer.alloc(1280 * 720 * 4)
  let offset = 0
  for await (const chunk of process.stdin) {
    let consumed = 0
    while (consumed < chunk.length) {
      const bytes = chunk.copy(pixels, offset, consumed)
      offset += bytes
      consumed += bytes
      if (offset !== pixels.length) continue
      const row = rows[frames.length * 6]
      if (Number(row?.[0]) !== frames.length * 6 + 1) throw new Error('Frame label mismatch')
      frames.push(tracker.step(pixels, 1280, 720, frames.length / fps, center(row, 89)))
      offset = 0
    }
  }
  if (offset || frames.length !== (dev ? 40 : 150)) throw new Error('Incomplete raw stream')
  return frames
}

const frames = browser ? JSON.parse(readFileSync(process.argv[3], 'utf8')).frames : await analyze()
if (browser && (frames.length !== 150 || frames.some((f,i)=>f.t !== i/5 || f.ball !== null))) {
  throw new Error('Expected the 30-second browser import of the original unlabeled video')
}

const last = new Map(), misses = {}
let matched = 0, total = 0, detected = 0, switches = 0
const start = dev ? 0 : 40
for (let index = start; index < frames.length; index++) {
  const {players} = frames[index]
  const row = rows[browser ? Math.floor((frames[index].t + .008) * 30000 / 1001) : index * 6]
  const edges = [], truth = []
  for (let i = 1; i < 89; i += 4) {
    const ref = center(row, i)
    if (!ref) continue
    const team = teams[i] === '0' ? 'white' : 'blue'
    const label = team + ids[i]
    truth.push(label)
    for (const p of players) {
      const d = Math.hypot((ref.x - p.x) * 1280, (ref.y - p.y) * 720)
      if (team === p.team && d <= 8) edges.push({label, id: p.id, d})
    }
  }
  total += truth.length
  detected += players.length
  const used = new Set(), seen = new Set()
  for (const {label, id} of edges.sort((a, b) => a.d - b.d)) {
    if (seen.has(label) || used.has(id)) continue
    if (last.has(label) && last.get(label) !== id) switches++
    last.set(label, id)
    seen.add(label)
    used.add(id)
    matched++
  }
  if (dev) {
    for (const label of truth) if (!seen.has(label)) misses[label] = (misses[label] || 0) + 1
  }
}
if (!total || !detected) throw new Error('No comparable observations')
const evaluation = {precision: matched / detected, recall: matched / total, switches,
  matched, total, detected, start: frames[start].t, frames: frames.length - start}
console.log(evaluation)
if (dev) console.log(misses)
else if (!browser) writeFileSync('web/tracks.json', JSON.stringify({corners, duration: frames.length / fps, fps, frames, evaluation}))
