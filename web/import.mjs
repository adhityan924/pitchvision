import { Tracker } from './tracker.mjs'

const $ = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const canvas = $('preview')
const ctx = canvas.getContext('2d',{willReadFrequently:true})
ctx.imageSmoothingQuality='high'
const width=1280, height=720
const names=['top left','top right','bottom right','bottom left']

function waitFor(video,event,signal) {
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{
      clearTimeout(timer)
      video.removeEventListener(event,success)
      video.removeEventListener('error',fail)
      signal.removeEventListener('abort',fail)
    }
    const success=()=>{cleanup();resolve()}
    const fail=()=>{cleanup();reject(new Error('Cannot decode this video. Try a browser-compatible clip.'))}
    const timer=setTimeout(fail,10000)
    signal.addEventListener('abort',fail)
    video.addEventListener(event,success)
    video.addEventListener('error',fail)
  })
}

function jpeg() {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if (!blob) reject(new Error('The browser could not cache this frame.'))
    else resolve(URL.createObjectURL(blob))
  },'image/jpeg',.91))
}

export function setupImport(pause,load,notice) {
  const input=$('input')
  $('open').onclick=()=>{pause();input.click()}
  $('close').onclick=()=>dialog.close()
  input.onchange=async()=>{
    const file=input.files[0]
    input.value=''
    if (!file) return
    if (file.size>500*1024**2) return notice('Choose a clip smaller than 500 MB.')
    const video=document.createElement('video')
    video.hidden=true
    dialog.append(video)
    const url=URL.createObjectURL(file)
    const points=[]
    const controller=new AbortController()
    const {signal}=controller
    let running=false, ready=false
    notice()
    $('step').textContent='Reading clip…'
    $('undo').disabled=$('run').disabled=true
    ctx.clearRect(0,0,width,height)
    dialog.onclose=()=>{
      controller.abort()
      video.removeAttribute('src')
      video.load()
      video.remove()
      URL.revokeObjectURL(url)
    }
    dialog.showModal()
    function calibrate() {
      ctx.drawImage(video,0,0,width,height)
      ctx.beginPath()
      for (const [x,y] of points) {
        ctx.lineTo(x*width,y*height)
        ctx.fillStyle='#bafa67'
        ctx.fillRect(x*width-6,y*height-6,12,12)
      }
      if (points.length===4) ctx.closePath()
      ctx.strokeStyle='#bafa67'
      ctx.lineWidth=3
      ctx.stroke()
      $('undo').disabled=!points.length
      $('run').disabled=points.length!==4
      $('step').textContent=points.length===4?'Check the outline before analysis.':'Click the '+names[points.length]+' corner of the pitch.'
    }
    canvas.onclick=e=>{
      if (running || !ready || points.length===4) return
      const box=canvas.getBoundingClientRect()
      points.push([(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height])
      calibrate()
    }
    $('undo').onclick=()=>{points.pop();calibrate()}
    try {
      video.muted=true
      video.playsInline=true
      const available=waitFor(video,'loadeddata',signal)
      video.src=url
      await available
      if (!Number.isFinite(video.duration)||video.duration<.4) throw new Error('Use a video at least 0.4 seconds long.')
      const first=waitFor(video,'seeked',signal)
      video.currentTime=.008
      await first
      ctx.drawImage(video,0,0,width,height)
      const pixels=ctx.getImageData(0,0,width,height).data
      if (!pixels.some(v=>v>0)) throw new Error('No video pixels decoded. Choose a compatible overhead video.')
      ready=true
      calibrate()
    } catch(err) {
      if (!signal.aborted) {dialog.close();notice(err.message)}
      return
    }

    $('run').onclick=async()=>{
      const urls=[]
      running=true
      $('undo').disabled=$('run').disabled=true
      try {
        const tracker=new Tracker(points)
        const frames=[]
        const duration=Math.min(30,video.duration)
        const count=Math.floor(duration*5)
        for (let i=0;i<count;i++) {
          const t=i/5
          if (i) {
            const sought=waitFor(video,'seeked',signal)
            video.currentTime=t+.008
            await sought
          }
          ctx.drawImage(video,0,0,width,height)
          frames.push(tracker.step(ctx.getImageData(0,0,width,height).data,width,height,t))
          urls.push(await jpeg())
          signal.throwIfAborted()
          $('step').textContent='Analyzing frame '+(i+1)+' of '+count
        }
        dialog.close()
        load({corners:points,frames,fps:5,duration:count/5},urls,file.name)
      } catch(err) {
        for (const item of urls) URL.revokeObjectURL(item)
        if (signal.aborted) return
        if (!urls.length && err instanceof RangeError) {
          running=false
          $('undo').disabled=false
          $('step').textContent=err.message+'. Undo to correct.'
        } else {
          dialog.close()
          notice(err.message)
        }
      }
    }
  }
}
