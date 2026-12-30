export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export const inks = ['#202431','#485577','#78959e','#c3d8cc','#f8edda','#ffffff',
  '#9c383e','#dd5544','#f28a54','#ffc15e','#8db6a0','#468999']
export const tints = ['#a99ae2','#ed8878','#e9ba69','#71b8a9','#79a9dc','#b0b9c9']
export const parts = ['wind','scarf','ranger','birds','peaks','sky']
export const brushTools = ['brush','eraser','line','rect','ellipse','fill']
export const defaultPose = { x:0, y:0, scale:100, angle:0, ease:'linear' }
export const blank = () => ({strokes:[]})
export const layer = (name, index = 0) => ({
  name, color:tints[index % tints.length], visible:true, locked:false, opacity:100,
  cels:{1:blank()}, keys:{}
})

export function createProject(name='Untitled', width=1280, height=720, length=48, fps=24, background='#ffffff') {
  return {version:1,name,width,height,length,fps,background,layers:[layer('Drawing 1')]}
}

export function demo() {
  const project = createProject('Windward',1280,720,48,24,'#ffe3b4')
  const names = ['Wind','Scarf','Ranger','Birds','Mountains','Sky']
  project.layers = parts.map((part,i)=>{
    const row=layer(names[i],i)
    for (let f=1; f<=48; f++) {
      if (f===1 || (i<=1 && f%2===1) || (i===2 && (f%3===1 || [25,26,28,29].includes(f))) || (i===3 && f%4===1))
        row.cels[f]={...blank(),art:[part,f]}
    }
    row.locked=i>3
    return row
  })
  return project
}

export const frames = track => Object.keys(track).map(Number)
export const heldAt = (track, f) => frames(track).findLast(n=>n<=f)
export const drawing = (row, f) => row.cels[heldAt(row.cels, f)]
export const hasArt = cel => Boolean(cel && (cel.art || cel.image || cel.strokes.length))

// A held exposure and an interpolated transform have independent clocks.
export function poseAt(row,f) {
  const prev=heldAt(row.keys,f)
  if (!prev) return defaultPose
  const a=row.keys[prev]
  const next=frames(row.keys).find(n=>n>f)
  if (prev===f || !next || a.ease==='hold') return a
  const b=row.keys[next]
  let t=(f-prev)/(next-prev)
  if(a.ease==='smooth') t=t*t*(3-2*t)
  const pose={ease:a.ease}
  for (const prop of ['x','y','scale','angle']) pose[prop]=a[prop]+(b[prop]-a[prop])*t
  return pose
}

export function keyPose(row,f,patch) {
  const pose=poseAt(row,f)
  if(f!==1 && !row.keys[1]) row.keys[1]={...defaultPose}
  row.keys[f]={...pose,...patch}
}

export function toLocal([x,y],pose,{width,height}) {
  const dx=x-width/2-pose.x, dy=y-height/2-pose.y
  const theta=pose.angle*Math.PI/180
  const a=Math.cos(theta)*100/pose.scale, b=Math.sin(theta)*100/pose.scale
  return [a*dx+b*dy+width/2, -b*dx+a*dy+height/2]
}

// Edits replace the changed cel, keeping earlier holds, copies and history immutable.
export function editRow(project,i,update) {
  const layers=[...project.layers]
  const row=layers[i]
  const draft={...row,cels:{...row.cels},keys:{...row.keys}}
  update(draft)
  layers[i]=draft
  return {...project,layers}
}

export function addStroke(row,frame,stroke) {
  const cel=drawing(row,frame) || blank()
  row.cels[frame]={...cel,strokes:[...cel.strokes,stroke]}
}

export function moveKey(track,from,to) {
  if(!track[from] || track[to]) return false
  track[to]=track[from]
  delete track[from]
  return true
}

export function resize(project,length) {
  const trim = track=>Object.fromEntries(Object.entries(track).filter(([f])=>Number(f)<=length))
  return {...project,length,layers:project.layers.map(r=>({...r,cels:trim(r.cels),keys:trim(r.keys)}))}
}

export const projectLimit=32*1024*1024
export function serialize(project) {
  const text=JSON.stringify(project)
  if(new Blob([text]).size>projectLimit) throw new Error('Project exceeds 32 MiB. Remove large images or shorten the scene.')
  return text
}

// Only accept versioned drawing data. Imported projects can never specify a URL or code.
export function parseProject(text) {
  const check=(ok,msg='Invalid Celwick project data.')=>{ if(!ok) throw new Error(msg) }
  check(typeof text==='string' && new Blob([text]).size<=projectLimit, 'Project must be 32 MiB or smaller.')
  let p
  try { p=JSON.parse(text) } catch { throw new Error('Cannot read this file as a Celwick project.') }
  check(p?.version===1,'Unsupported project. Open a version 1 .celwick file.')
  const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
  const num=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
  const label=n=>typeof n==='string'&&n.trim().length>0&&n.length<=80
  const color=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)
  const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)
  check(label(p.name)&&integer(p.width,64,2560)&&integer(p.height,64,2560))
  check(integer(p.fps,1,60)&&integer(p.length,1,480)&&(p.background===null||color(p.background)))
  check(Array.isArray(p.layers)&&integer(p.layers.length,1,48))
  let points=0
  for (const row of p.layers) {
    check(object(row)&&label(row.name)&&color(row.color)&&num(row.opacity,0,100))
    check(typeof row.visible==='boolean'&&typeof row.locked==='boolean')
    for (const track of [row.cels,row.keys]) {
      check(object(track)&&Object.keys(track).every(k=>integer(+k,1,p.length)&&String(+k)===k))
    }
    for(const key of Object.values(row.keys)) {
      check(object(key)&&num(key.x,-20000,20000)&&num(key.y,-20000,20000)&&num(key.scale,1,1000))
      check(num(key.angle,-3600,3600)&&['hold','linear','smooth'].includes(key.ease))
    }
    for (const cel of Object.values(row.cels)) {
      check(object(cel)&&Array.isArray(cel.strokes))
      if(cel.art!==undefined) check(Array.isArray(cel.art)&&parts.includes(cel.art[0])&&integer(cel.art[1],1,48))
      if(cel.image!==undefined) check(typeof cel.image==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(cel.image))
      for(const s of cel.strokes) {
        check(object(s)&&brushTools.includes(s.tool)&&color(s.color)&&num(s.size,1,150)&&num(s.opacity,1,100))
        check(Array.isArray(s.points)&&s.points.length>0)
        points+=s.points.length
        check(points<=1500000,'Project exceeds the point limit.')
        for(const pt of s.points) check(Array.isArray(pt)&&pt.length===3&&num(pt[0],-1e7,1e7)&&num(pt[1],-1e7,1e7)&&num(pt[2],0,1))
      }
    }
  }
  return p
}
