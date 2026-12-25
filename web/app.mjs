import { territory, lanes } from './tactics.mjs?v=4'
import { setupImport } from './import.mjs'

const $ = id => document.getElementById(id)
const ctx = $('frame').getContext('2d')
const colors = {blue:'#377dff',white:'#fff',ball:'#ffe259'}
const label = {blue:'Blue',white:'White',unknown:'Unknown'}
const clock = s => '00:'+s.toFixed(1).padStart(4,'0')
const percent = n => (100*n).toFixed(1)+'%'
const frames = new Map()
let study, media=[], index=0, selected=null, team='all', timer, revision=0
const on = id => $(id).getAttribute('aria-pressed')==='true'
const visible = p => team==='all'||team===p.team

function notice(text='') {
  $('notice').hidden = !text
  $('notice').textContent = text
}

function pause() {
  clearTimeout(timer)
  timer = null
  $('play').setAttribute('aria-label','Play')
  $('playIcon').innerHTML = '<path d="M6 4L20 12 6 20Z"/>'
}

function toggle() {
  if (timer) return pause()
  $('play').setAttribute('aria-label','Pause')
  $('playIcon').innerHTML = '<path d="M6 5h3v14H6zM15 5h3v14h-3z"/>'
  const start = index===study.frames.length-1 ? 0 : index
  const began = performance.now()
  const interval = 1000 / study.fps / Number($('rate').value)
  function tick() {
    const elapsed = performance.now()-began
    const offset = Math.floor(elapsed/interval)
    const next = Math.min(start+offset,study.frames.length-1)
    if (next!==index) seek(next)
    if (next===study.frames.length-1) return pause()
    timer = setTimeout(tick,Math.max(1,(offset+1)*interval-elapsed))
  }
  tick()
}

function imageAt(i) {
  if (!frames.has(i)) {
    const img = new Image()
    img.src = media[i]
    frames.set(i,img)
  }
  return frames.get(i)
}

function drawTrackingView(frame) {
  const [a,b,c,d]=study.corners
  function point(u,v){
    const x=(1-u)*((1-v)*a[0]+v*d[0])+u*((1-v)*b[0]+v*c[0])
    const y=(1-u)*((1-v)*a[1]+v*d[1])+u*((1-v)*b[1]+v*c[1])
    return [1280*x,720*y]
  }
  function box(x,y,w,h,fill){
    ctx.beginPath()
    for(const [u,v] of [[x,y],[x+w,y],[x+w,y+h],[x,y+h]])ctx.lineTo(...point(u,v))
    ctx.closePath()
    if(fill){ctx.fillStyle=fill;ctx.fill()}else ctx.stroke()
  }
  ctx.fillStyle='#0a2425'
  ctx.fillRect(0,0,1280,720)
  for(let i=0;i<12;i++)box(i/12,0,1/12,1,i%2?'#17463e':'#194d43')
  ctx.lineWidth=3
  ctx.strokeStyle='#9dd4bc99'
  box(0,0,1,1)
  box(0,0,.5,1)
  for(const x of [0,1-16.5/105])box(x,14/68,16.5/105,40/68)
  ctx.beginPath()
  ctx.arc(...point(.5,.5),84,0,2*Math.PI)
  ctx.stroke()
  for(const p of [...frame.players,...(frame.ball?[{...frame.ball,team:'ball'}]:[])]){
    ctx.beginPath()
    ctx.arc(p.x*1280,p.y*720,p.team==='ball'?8:12,0,2*Math.PI)
    ctx.fillStyle=colors[p.team]
    ctx.fill()
  }
}

async function seek(i) {
  const token = ++revision
  index = Math.max(0,Math.min(i,study.frames.length-1))
  if (!media.length) {
    notice()
    render()
    return
  }
  const img = imageAt(index)
  for (let j=index+1;j<Math.min(index+4,study.frames.length);j++) imageAt(j)
  for (const key of frames.keys()) if (Math.abs(key-index)>4) frames.delete(key)
  try {
    await img.decode()
    if (token !== revision) return
    ctx.drawImage(img,0,0,1280,720)
    notice()
    render()
  } catch {
    if (token !== revision) return
    pause()
    notice('Frame unavailable. Reopen the local clip or choose Open study.')
    $('desk').hidden=true
  }
}

function trail(p,map) {
  if (!on('paths')) return ''
  const points=[]
  const seconds = p.id===selected ? 5 : 1.6
  for (let j=index;j>=0 && j>=index-seconds*study.fps;j--) {
    const f = study.frames[j]
    const hit = p.team==='ball' ? f.ball : f.players.find(a=>a.id===p.id)
    if (!hit) break
    points.push(map ? [hit.u*630,hit.v*408] : [hit.x*1280,hit.y*720])
  }
  return `<polyline points="${points.join(' ')}" fill="none" stroke="${colors[p.team]}" stroke-width="${p.id===selected?5:3}" opacity=".8" stroke-linecap="round"/>`
}

function tagOffset(p,players,placed) {
  const x=p.x*1280, y=p.y*720
  const slots=[[0,-28],[-34,0],[34,0],[0,28],[-34,-28],[34,-28],[-34,28],[34,28]]
  for (const [dx,dy] of slots) {
    const a=x+dx, b=y+dy
    if (placed.some(([u,v])=>Math.abs(a-u)<32 && Math.abs(b-v)<22)) continue
    if (players.some(q=>q!==p && Math.abs(q.x*1280-a)<30 && Math.abs(q.y*720-b)<26)) continue
    placed.push([a,b])
    return [dx,dy]
  }
}

function marker(p,map,peers,placed) {
  const x = map ? p.u*630 : p.x*1280
  const y = map ? p.v*408 : p.y*720
  const color=colors[p.team]
  if (p.team==='ball') return `<g transform="translate(${x} ${y})" pointer-events="none">
    <circle r="14" stroke="#152108" stroke-width="5" fill="none"/><circle r="14" stroke="${color}" stroke-width="3" fill="none"/>
    <circle r="3" fill="${color}"/></g>`
  const active=p.id===selected
  const offset = map ? null : tagOffset(p,peers,placed)
  return `<g transform="translate(${x} ${y})" data-id="${p.id}">
    <title>${label[p.team]} track ${p.id}</title>
    ${active ? '<circle r="23" fill="none" stroke="#bafa67" stroke-width="4"/>':''}
    ${map ? `<circle cy="3" r="12" fill="#0008"/><circle r="11" fill="${p.team==='blue'?'#1355f5':'#f0fbfb'}" stroke="${p.team==='blue'?'#86d4ff':'#182835'}" stroke-width="1.4"/><text text-anchor="middle" y="4.2" font-size="11.5" font-weight="780" fill="${p.team==='blue'?'#fff':'#132339'}">${p.id}</text>` :
    `<circle r="16" fill="transparent" stroke="#0c151e" stroke-opacity=".6" stroke-width="4"/>
     <circle r="16" fill="none" stroke="${color}" stroke-width="2.7"/>
     ${offset ? `<g transform="translate(${offset.join(' ')})">
     <rect x="-15" y="-10" width="30" height="20" rx="5" fill="${p.team==='blue'?'#1447c4':'#fff'}"/>
     <text y="5" text-anchor="middle" font-family="Geist" font-weight="700" font-size="15" fill="${p.team==='white'?'#0f1822':'#fff'}">${p.id}</text></g>` : ''}`}
    </g>`
}

function render() {
  const f=study.frames[index]
  const players=f.players.filter(visible)
  if(!media.length)drawTrackingView({players,ball:f.ball})
  const points=f.ball ? [...players,{...f.ball,team:'ball'}] : players
  const placed=[]
  const draw = map => points.map(p=>trail(p,map)).join('') + points.map(p=>marker(p,map,players,placed)).join('')
  strategy(f,players)
  $('dots').innerHTML = draw(true)
  $('overlay').innerHTML = on('ids') ? draw(false) : ''
  $('overlay').style.pointerEvents=on('ids')?'auto':'none'
  $('seek').value=index
  $('cursor').style.left=(100*index/(study.frames.length-1))+'%'
  $('time').innerHTML=clock(f.t)+' <span>/ '+clock(study.duration)+'</span>'
  $('stamp').textContent='FRAME '+String(index+1).padStart(3,'0')+' / '+study.frames.length
  $('count').textContent=players.length+' candidates'
  $('position').textContent=f.owner ? 'Estimated control · '+label[f.possession]+' #'+f.owner : 'Control unknown'
  $('ball').textContent=f.ball ? 'Ball · reference label' : 'No ball label'
  $('ball').classList.toggle('off',!f.ball)
  const player=players.find(p=>p.id===selected)
  $('location').textContent=player ? (player.u*105).toFixed(1)+' m, '+(player.v*68).toFixed(1)+' m' :
    selected?'Track missing':'105 × 68 m'
  $('trackNote').textContent=selected ? (player?'Position from the top left. IDs can change.':'No detection here. Seek another frame.') : 'Select a player on either view to follow a track.'
}

for(const layer of [$('overlay'),$('dots')]){
  layer.onpointerover=e=>{
    const id=e.target.closest('[data-id]')?.dataset.id
    for(const mark of document.querySelectorAll('#overlay [data-id],#dots [data-id]'))
      mark.classList.toggle('paired',mark.dataset.id===id)
  }
  layer.onpointerout=e=>{
    if(e.relatedTarget?.closest?.('[data-id]')===e.target.closest('[data-id]'))return
    for(const mark of document.querySelectorAll('.paired'))mark.classList.remove('paired')
  }
}

function revealLanes(){
  if(timer||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  Array.from($('routes').children).forEach((route,i)=>{
    route.style.transformOrigin=route.getAttribute('x1')+'px '+route.getAttribute('y1')+'px'
    route.animate({transform:['scale(0)','scale(1)']},
      {duration:345,delay:i*60,fill:'backwards',easing:'cubic-bezier(.2,.64,.22,1)'})
  })
}
function choose(id) {
  selected=id
  $('track').value=id||''
  render()
  revealLanes()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('options').animate({opacity:[.5,1],translate:['0 6px','0 0']},{duration:240,easing:'ease-out'})
}
function filter(value) {
  team=value
  document.querySelectorAll('[data-team]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.team===team))
  const tracks=new Map()
  for (const f of study.frames) for (const p of f.players) if (visible(p)) tracks.set(p.id,p.team)
  $('track').replaceChildren(new Option('All tracks',''))
  for (const [id,side] of tracks) $('track').add(new Option(label[side]+' #'+id,id))
  if (!tracks.has(selected)) selected=null
  $('track').value=selected||''
}

function summary() {
  const counts={blue:0,white:0,unknown:0}
  $('stripe').innerHTML=study.frames.map(f=>{
    const key=f.possession || 'unknown'
    counts[key]++
    return `<span class="${key}"></span>`
  }).join('')
  $('shares').innerHTML=Object.entries(counts).map(([name,n])=>n?`<span class="${name}" style="flex:${n}"></span>`:'').join('')
  $('breakdown').innerHTML=Object.entries(counts).map(([name,n])=>`<div><span><i class="${name}"></i>${label[name]}</span><strong>${percent(n/study.frames.length)}</strong></div>`).join('')
  $('method').textContent=study.evaluation?'Nearest player within 2.5 m of the labeled ball. Close contests and loose balls count as unknown.':'No ball labels in local clips. Player positions alone cannot establish possession.'
  const e=study.evaluation
  $('quality').textContent=e ? `${percent(e.precision)} precision  ·  ${percent(e.recall)} recall  ·  ${e.switches} ID changes` : 'No reference labels'
  $('about').textContent=(e ? `On the final ${e.frames} frames, ${e.matched} of ${e.detected} detections matched ${e.total} labeled player positions by team within 8 pixels. The first 40 frames were used for tuning. These results cover one clip. `:'')+
    'Players are detected from kit colors, then matched by predicted motion. Numbers identify tracks, not jerseys. Occlusions, pitch lines and camera motion can break tracks. The map assumes a 105 × 68 m pitch.'
  $('ticks').innerHTML=Array.from({length:7},(_,i)=>'<span>'+clock(i*study.duration/6)+'</span>').join('')
  $('seek').max=study.frames.length-1
}

function load(data,urls=[],name='') {
  pause()
  for (const url of media) URL.revokeObjectURL(url)
  media=urls
  frames.clear()
  study=data
  selected=null
  $('loading').hidden=true
  $('desk').hidden=false
  $('sample').hidden=!name
  $('eyebrow').textContent=name?'Local clip / on device':'SoccerTrack / Reconstructed view'
  if (name) $('title').textContent=name
  else $('title').innerHTML='Blue <span>vs</span> White'
  $('credit').textContent=name?'Local analysis · 5 samples/s':'SoccerTrack · Scott et al. (2022) · ~5 samples/s'
  $('save').disabled=false
  filter('all')
  summary()
  seek(name ? 0 : 72)
}

async function sample() {
  try {
    const r=await fetch('tracks.json')
    if (!r.ok) throw new Error()
    const data=await r.json()
    if (!data.frames?.length) throw new Error()
    load(data)
  } catch {
    $('loading').hidden=true
    notice('Study unavailable. Open a local clip or generate the study using METHODS.md.')
  }
}

$('sample').onclick=sample
$('play').onclick=toggle
$('prev').onclick=()=>{pause();seek(index-1)}
$('next').onclick=()=>{pause();seek(index+1)}
$('seek').oninput=e=>{pause();seek(Number(e.target.value))}
$('rate').onchange=()=>{if(timer){pause();toggle()}}
$('track').onchange=e=>choose(Number(e.target.value)||null)
for (const id of ['overlay','field']) $(id).onclick=e=>{
  const player=e.target.closest('[data-id]')
  if (player) {
    const n=Number(player.dataset.id)
    choose(selected===n ? null : n)
  }
}
for(const id of ['ids','paths','passing','territory']) $(id).onclick=()=>{
  $(id).setAttribute('aria-pressed',!on(id))
  render()
  if(id==='passing')revealLanes()
}
document.querySelectorAll('[data-team]').forEach(b=>b.onclick=()=>{
  if (study) {filter(b.dataset.team);render()}
})
document.addEventListener('keydown',e=>{
  if (!study || $('desk').hidden || $('calibrate').closest('dialog').open ||
      e.target.closest('select,input,button,summary') || e.metaKey || e.altKey || e.ctrlKey) return
  const action={Space:'play',ArrowLeft:'prev',ArrowRight:'next'}[e.code]
  if (action) {e.preventDefault();$(action).click()}
})
$('save').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify({...study,
    ballSource:study.evaluation?'SoccerTrack annotation':null,
    possessionMethod:'Nearest player within 2.5 m unless contested within 0.5 m'
  })],{type:'application/json'}))
  link.download='pitchvision.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
setupImport(pause,load,notice)
sample()

function strategy(frame,visiblePlayers){
  const {cells,blue}=territory(frame.players)
  $('blueArea').textContent=blue===null?'Territory unknown':'Blue '+percent(blue)
  $('whiteArea').textContent=blue===null?'':'White '+percent(1-blue)
  $('split').parentElement.hidden=blue===null
  $('split').style.width=percent(blue||0)
  $('cells').innerHTML=blue!==null&&on('territory')?cells.filter(c=>visible(c.player)).map(({polygon,player})=>
    `<polygon points="${polygon.map(([x,y])=>[x*6,y*6]).join(' ')}" class="${player.team} ${selected===player.id?'picked':''}"/>`
  ).join(''):''
  const origin=visiblePlayers.find(p=>p.id===(selected??frame.owner))
  const options=origin?lanes(frame.players,origin.id):[]
  $('passer').textContent=origin?label[origin.team]+' #'+origin.id:'No origin'
  $('routes').innerHTML=on('passing')?options.map(({player},i)=>
    `<line x1="${origin.u*630}" y1="${origin.v*408}" x2="${player.u*630}" y2="${player.v*408}" stroke="${i===0?'#caff4d':'#fff'}" stroke-opacity="${i===0?1:.78}" stroke-width="${i===0?3:1.6}" stroke-dasharray="6 4"/>`
  ).join(''):''
  $('options').innerHTML=options.map(({player,length,clearance})=>
    `<div><b>To #${player.id}</b><span>${length.toFixed(1)} m</span><strong>${clearance.toFixed(1)} m clear</strong></div>`
  ).join('')
  $('explain').textContent=!origin?'Select a visible player to explore passing lanes.':!options.length?'Requires rivals and a teammate within 40 m.':
    (selected?'Selected origin':'Estimated carrier')+' · Ranked by distance to nearest rival along each segment.'
}

function changeCamera(){
  const drone=!on('swap')
  $('swap').setAttribute('aria-pressed',drone)
  $('swap').textContent=drone?'Enlarge pitch':'Enlarge tracks'
  $('sideTitle').textContent=drone?'Tactical view':'Camera coordinates'
  const main=drone?$('stage'):$('board'), small=drone?$('board'):$('stage')
  $('broadcast').querySelector('.area').before(main)
  $('sideTitle').parentElement.after(small)
}
$('swap').onclick=()=>swapPanels($('stage'),$('board'),changeCamera)

function swapPanels(primary,secondary,change){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return change()
  const panels=[primary,secondary]
  const old=panels.map(panel=>panel.getBoundingClientRect())
  for(const panel of panels)panel.getAnimations().forEach(effect=>effect.cancel())
  change()
  panels.forEach((panel,i)=>{
    const box=panel.getBoundingClientRect(),from=old[i]
    if(!box.width||!box.height||!from.width||!from.height)return
    const x=from.left-box.left,y=from.top-box.top
    const pose=t=>'translate('+x*t+'px,'+(y*t+(i?-1:1)*Math.sin(Math.PI*t)*18)+'px) scale('+
      (1+t*(from.width/box.width-1))+','+(1+t*(from.height/box.height-1))+')'
    const frames=Math.abs(y)>innerHeight*.55?
      [{clipPath:'inset(0 0 75% 0)'},{clipPath:'inset(0)'}]:
      [{transform:pose(1)},{transform:pose(.5)},{transform:'none'}]
    panel.classList.add('swapping')
    const effect=panel.animate(frames,{duration:425,easing:'cubic-bezier(.28,.74,.26,1)'})
    effect.onfinish=()=>panel.classList.remove('swapping')
  })
}
