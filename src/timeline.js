import {frames,hasArt,clamp} from './model.js'
import {icon} from './icons.js'

export function timeline({select,seek,move,stop}) {
  const byId=id=>document.getElementById(id)
  const tracks=byId('tracks'), grid=byId('grid'), zoom=byId('density')
  let project,index,frame,drag,step,offset
  const x=f=>(f-.5)*step
  const frameAt=clientX=>clamp(Math.floor((clientX-grid.getBoundingClientRect().left-offset)/step)+1,1,project.length)
  const updateWidth=()=>{
    offset=parseInt(getComputedStyle(document.documentElement).getPropertyValue('--names'))
    step=Math.max(10,Math.min(58,(tracks.clientWidth-offset)/project.length))+Number(zoom.value)*.38
    grid.style.setProperty('--tick',step+'px')
    grid.style.width=offset+step*project.length+'px'
  }
  function rebuild(p,i,f) {
    project=p;index=i;frame=f
    updateWidth()
    let html='<div class="ruler"><div class="trackName">Layers<button data-action="addLayer" title="New layer">'+icon('add',15)+'</button></div><div class="lane">'
    const stride=step<16?8:step<31?4:2
    for(let n=1;n<=p.length;n++) {
      if(n===1 || !(n%stride)) html+='<span class="tick" style="left:'+((n-1)*step)+'px">'+n+'</span>'
    }
    html+='<div id="marker"></div></div></div>'
    p.layers.forEach((row,idx)=>{
      const keys=frames(row.cels)
      html+='<div class="track'+(idx===index?' selected':'')+'" data-row="'+idx+'" style="--tint:'+row.color+'"><div class="trackName'+(idx===index?' current':'')+'"><span></span>'+(row.locked?icon('lock',13):'')+'</div><div class="lane'+(!row.visible?' muted':'')+'">'
      keys.forEach((n,j)=>{
        const span=(keys[j+1]||p.length+1)-n
        const has=hasArt(row.cels[n])
        if(has) html+='<div class="exposure" style="left:'+((n-1)*step+1)+'px;width:'+(span*step-2)+'px"></div>'
        html+='<span class="dot'+(has?'':' blank')+'" data-track="cels" data-at="'+n+'" style="left:'+x(n)+'px" title="'+(has?'Drawing':'Blank cel')+' · '+span+'f"></span>'
      })
      for(const n of frames(row.keys)) html+='<span class="diamond" data-track="keys" data-at="'+n+'" style="left:'+x(n)+'px" title="Motion key"></span>'
      html+='</div></div>'
    })
    grid.innerHTML=html+'<div id="playhead"></div>'
    grid.querySelectorAll('.trackName span').forEach((label,j)=>label.textContent=p.layers[j].name)
    playhead(f)
  }
  function playhead(f) {
    frame=f
    const pos=x(f)
    byId('marker').style.left=pos+'px'
    byId('marker').textContent=f
    byId('playhead').style.left=offset+pos+'px'
    if(pos<tracks.scrollLeft || offset+pos+step/2>tracks.scrollLeft+tracks.clientWidth+1)
      tracks.scrollLeft=Math.max(0,pos-tracks.clientWidth*.32)
  }
  tracks.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('button'))return
    stop()
    const row=e.target.closest('[data-row]')
    const lane=e.target.closest('.lane')
    const track=e.target.dataset.track, at=Number(e.target.dataset.at)
    if(row) select(Number(row.dataset.row))
    if(!lane)return
    drag={id:e.pointerId,from:at,track,start:e.clientX}
    tracks.setPointerCapture(e.pointerId)
    seek(at||frameAt(e.clientX))
    e.preventDefault()
  }
  tracks.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    if(Math.abs(e.clientX-drag.start)>3)drag.moved=true
    if(drag.moved)seek(frameAt(e.clientX))
  }
  tracks.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    const d=drag
    drag=null
    if(d.track && d.moved && d.from!==frame)move(d.track,d.from,frame)
  }
  tracks.onpointercancel=()=>drag=null
  const refresh=()=>{if(project)rebuild(project,index,frame)}
  zoom.addEventListener('input',refresh)
  new ResizeObserver(refresh).observe(tracks)
  byId('resize').onpointerdown=e=>{
    e.target.setPointerCapture(e.pointerId)
    e.target.onpointermove=ev=>document.documentElement.style.setProperty('--timeline',clamp(innerHeight-ev.clientY,140,innerHeight-355)+'px')
    e.target.onlostpointercapture=()=>e.target.onpointermove=null
  }
  return {rebuild,playhead}
}
