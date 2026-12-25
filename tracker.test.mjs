import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { corners, project, Tracker } from './web/tracker.mjs'

const width = 1280, height = 720
const blue = [80, 115, 170, 255], white = [238, 237, 239, 255]
const unit = [[0, 0], [1, 0], [1, 1], [0, 1]]
const ball = { x: 0.5, y: 0.5 }

function pixels(...markers) {
  const field = new Uint8ClampedArray(width * height * 4)
  for (const [color, x, y = 360] of markers) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) field.set(color, 4 * ((y + j) * width + x + i))
    }
  }
  return field
}

test('four corners and center map to the tactical pitch', () => {
  const center = [0, 0]
  corners.forEach(([x, y], i) => {
    const [u, v] = project(x, y)
    assert.ok(Math.hypot(u - unit[i][0], v - unit[i][1]) < 1e-8)
    center[0] += x / 4
    center[1] += y / 4
  })
  const [u, v] = project(...center)
  assert.ok(Math.hypot(u - 0.5, v - 0.5) < 1e-8)
  assert.throws(() => new Tracker(unit.toReversed()), RangeError)
  assert.throws(() => new Tracker([unit[0], ...unit.slice(1, 3), unit[0]]), RangeError)
})

test('track IDs persist across short gaps without adding ghost detections', () => {
  const tracker = new Tracker()
  const first = tracker.step(pixels([blue, 640]), width, height, 0)
  const absent = tracker.step(pixels(), width, height, 0.2, ball)
  assert.deepEqual(absent.players, [])
  assert.equal(absent.owner, null)
  const returned = tracker.step(pixels([blue, 651]), width, height, 0.4)
  assert.equal(returned.players[0].id, first.players[0].id)
  const late = tracker.step(pixels([blue, 657]), width, height, 1.1)
  assert.notEqual(late.players[0].id, first.players[0].id)
})

test('each ID can be assigned at most once and cannot change teams', () => {
  const tracker = new Tracker()
  const first = tracker.step(pixels([blue, 640]), width, height, 0)
  const moved = tracker.step(pixels([blue, 625], [white, 640], [blue, 650]), width, height, 0.2)
  assert.equal(moved.players.length, 3)
  assert.equal(new Set(moved.players.map(p => p.id)).size, 3)
  assert.equal(moved.players.find(p => p.id === first.players[0].id).team, 'blue')
})

test('only an uncontested, close player with ball evidence receives possession', () => {
  const tracker = new Tracker()
  const frame = pixels([blue, 635], [white, 680])
  const first = tracker.step(frame, width, height, 0, ball)
  assert.equal(first.possession, 'blue')
  assert.equal(first.players.find(p => p.id === first.owner).team, 'blue')
  assert.deepEqual(first.players, new Tracker().step(frame, width, height, 0).players)
  assert.equal(tracker.step(frame, width, height, 0.2).possession, null)
  assert.equal(tracker.step(frame, width, height, 0.4, { x: 0.65, y: 0.5 }).possession, null)
  const duel = pixels([blue, 635], [white, 645])
  assert.equal(tracker.step(duel, width, height, 0.6, ball).owner, null)
  assert.equal(tracker.step(pixels([blue, 162]), width, height, 0.8, { x: 0, y: 0.5 }).owner, null)
})

test('rejects malformed inputs without advancing state', () => {
  const tracker = new Tracker()
  const empty = pixels()
  assert.throws(() => tracker.step(empty, width, height + 1, 0), RangeError)
  assert.throws(() => tracker.step(empty, width, height, 0, {x: NaN, y: 1}), RangeError)
  tracker.step(empty, width, height, 0)
  assert.throws(() => tracker.step(empty, width, height, 0), RangeError)
})

test('local replay has one team per track, a valid owner and ordered samples', () => {
  const path = new URL('./web/tracks.json', import.meta.url)
  const { frames, duration, fps, evaluation } = JSON.parse(readFileSync(path))
  const teams = new Map()
  assert.equal(frames.length, 150)
  assert.ok(Math.abs(frames.length / fps - duration) < 1e-5)
  for (const [index, frame] of frames.entries()) {
    assert.ok(Math.abs(index / fps - frame.t) < 1e-5)
    const ids = new Set()
    for (const p of frame.players) {
      assert.ok(!ids.has(p.id))
      ids.add(p.id)
      assert.ok([p.x, p.y, p.u, p.v].every(n => n >= 0 && n <= 1))
      assert.ok(!teams.has(p.id) || teams.get(p.id) === p.team)
      teams.set(p.id, p.team)
    }
    if (frame.owner === null) assert.equal(frame.possession, null)
    else {
      assert.ok(frame.ball)
      assert.equal(frame.players.find(p => p.id === frame.owner).team, frame.possession)
    }
  }
  assert.equal(evaluation.frames, frames.length - 40)
  assert.equal(evaluation.total, 22 * evaluation.frames)
  assert.equal(evaluation.precision, evaluation.matched / evaluation.detected)
  assert.equal(evaluation.recall, evaluation.matched / evaluation.total)
})

import { territory,lanes } from './web/tactics.mjs'

test('territory fills the calibrated field without double-counting coincident detections',()=>{
  const a={team:'blue',u:0,v:0},b={team:'white',u:1,v:0}
  assert.equal(territory([a,a,b]).blue,.5)
  assert.equal(territory([a]).blue,null)
  assert.equal(territory([]).blue,null)
  for(const f of JSON.parse(readFileSync('web/tracks.json')).frames){
    const {cells}=territory(f.players)
    assert.ok(Math.abs(cells.reduce((s,c)=>s+c.area,0)-105*68)<1e-6)
  }
})
test('passing paths measure distance to the finite segment and require rival evidence',()=>{
  const a={id:1,team:'blue',u:0,v:0},b={...a,id:2,u:20/105}
  const rival={id:3,team:'white',u:10/105,v:3/68}
  assert.equal(lanes([a,b,rival],1)[0].clearance,3)
  assert.equal(lanes([a,b,{...rival,u:24/105}],1)[0].clearance,5)
  assert.deepEqual(lanes([a,b],1),[])
  assert.deepEqual(lanes([a,b,rival],9),[])
  assert.deepEqual(lanes([a,{...b,u:1},rival],1),[])
})
