const position = p => [p.u*105,p.v*68]

function clip(cell,[x,y],[a,b]) {
  const side=([u,v])=>(u-(x+a)/2)*(a-x)+(v-(y+b)/2)*(b-y)
  const result=[]
  for(let i=0;i<cell.length;i++){
    const u=cell[i], v=cell[(i+1)%cell.length], f=side(u), g=side(v)
    if(f<=0)result.push(u)
    if((f<=0)!==(g<=0))result.push(u.map((n,j)=>n+(v[j]-n)*f/(f-g)))
  }
  return result
}

export function territory(players){
  const points=players.map(position)
  const cells=players.map((player,i)=>{
    let polygon=[[0,0],[105,0],[105,68],[0,68]]
    for(let j=0;j<points.length&&polygon.length;j++){
      if(i===j)continue
      if(points[i][0]===points[j][0]&&points[i][1]===points[j][1]){
        if(i>j)polygon=[]
      }else polygon=clip(polygon,points[i],points[j])
    }
    const area=Math.abs(polygon.reduce((s,[x,y],i)=>{
      const [a,b]=polygon[(i+1)%polygon.length]
      return s+x*b-y*a
    },0))/2
    return {player,polygon,area}
  })
  const both=['blue','white'].every(team=>players.some(p=>p.team===team))
  const blue=both?cells.reduce((sum,c)=>c.player.team==='blue'?sum+c.area:sum,0)/(105*68):null
  return {cells,blue}
}

export function lanes(players,source){
  const origin=players.find(p=>p.id===source)
  if(!origin)return []
  const rivals=players.filter(p=>p.team!==origin.team).map(position)
  if(!rivals.length)return []
  const [x,y]=position(origin)
  const options=[]
  for(const player of players){
    if(player===origin||player.team!==origin.team)continue
    const [a,b]=position(player), dx=a-x,dy=b-y
    const length=Math.hypot(dx,dy)
    if(!length||length>40)continue
    const clearance=Math.min(...rivals.map(([u,v])=>{
      const t=Math.min(1,Math.max(0,((u-x)*dx+(v-y)*dy)/(length*length)))
      return Math.hypot(u-x-t*dx,v-y-t*dy)
    }))
    options.push({player,length,clearance})
  }
  return options.sort((a,b)=>b.clearance-a.clearance||a.length-b.length).slice(0,3)
}
