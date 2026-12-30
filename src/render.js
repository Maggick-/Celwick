import {drawing,frames,poseAt,heldAt,clamp} from './model.js'
import {drawPart} from './scene.js'

const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const images=new Map()
const cache=new Map()
let pixels=0
export function resetCache(){
  cache.clear()
  pixels=0
  images.clear()
}

async function decode(url) {
  if(images.has(url)) return
  const bytes=atob(url.slice(url.indexOf(',')+1, url.indexOf(',')+33))
  const header=new DataView(Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer)
  if (header.getUint32(0)!==0x89504e47 || header.getUint32(12)!==0x49484452 ||
      header.getUint32(16)>2560 || header.getUint32(20)>2560)
    throw Error('Invalid embedded PNG or dimensions larger than 2560 px.')
  const image=new Image()
  image.src=url
  await image.decode()
  images.set(url,image)
}
export async function loadImages(p) {
  const sources=new Set(p.layers.flatMap(r=>Object.values(r.cels).map(c=>c.image).filter(Boolean)))
  let area=0
  for (const url of sources) {
    await decode(url)
    const img=images.get(url)
    area+=img.width*img.height
    if(area>48e6) throw Error('Imported artwork exceeds 48 megapixels.')
  }
}

export async function importImage(file,project) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>24*1024*1024)
    throw Error('Choose a PNG, JPEG or WebP image under 24 MiB.')
  const bmp=await createImageBitmap(file)
  const {width:w,height:h}=project
  const k=Math.min(w/bmp.width,h/bmp.height)
  const c=makeCanvas(w,h), g=c.getContext('2d')
  g.imageSmoothingQuality='high'
  g.drawImage(bmp,(w-bmp.width*k)/2,(h-bmp.height*k)/2,bmp.width*k,bmp.height*k)
  bmp.close()
  return c.toDataURL()
}

function flood(g,x,y,color,opacity) {
  const {width:w,height:h}=g.canvas
  const start=Math.floor(y)*w+Math.floor(x)
  if(x<0 || x>=w || y<0 || y>=h) return
  const img=g.getImageData(0,0,w,h)
  const d=new Uint32Array(img.data.buffer)
  const src=d[start]
  const dest=new Uint32Array(new Uint8Array([1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).concat(Math.round(255*opacity/100))).buffer)[0]
  if(dest===src) return
  const stack=new Uint32Array(w*h)
  let top=0
  function visit(i){ if(d[i]===src) { d[i]=dest; stack[top++]=i } }
  visit(start)
  while(top) {
    const i=stack[--top]
    if(i%w) visit(i-1)
    if(i%w<w-1) visit(i+1)
    if(i>=w) visit(i-w)
    if(i<w*(h-1)) visit(i+w)
  }
  g.putImageData(img,0,0)
}

function stroke(g,s) {
  const {points,tool,size,color,opacity}=s
  const [x,y,p]=points[0], [u,v]=points.at(-1)
  if(tool==='fill') return flood(g,x,y,color,opacity)
  g.save()
  g.beginPath()
  g.lineCap='round'
  g.lineJoin='round'
  g.lineWidth=size
  g.globalAlpha=opacity/100
  g.fillStyle=g.strokeStyle=color
  if(tool==='eraser') g.globalCompositeOperation='destination-out'
  if(tool==='line'||tool==='rect'||tool==='ellipse'){
    if(tool==='line'){g.moveTo(x,y);g.lineTo(u,v)}
    if(tool==='rect') g.rect(x,y,u-x,v-y)
    if(tool==='ellipse') g.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,Math.PI*2)
    g.stroke()
  } else {
    // One non-zero fill avoids darker seams on translucent pressure strokes.
    let a=x,b=y,r=size*p/2
    g.moveTo(a+r,b)
    g.arc(a,b,r,0,Math.PI*2)
    for(let i=1;i<points.length;i++){
      const [cx,cy,pressure]=points[i]
      const cr=size*pressure/2, len=Math.hypot(cx-a,cy-b)
      if(len<0.001) continue
      const ox=(cy-b)/len, oy=(a-cx)/len
      g.moveTo(a+ox*r,b+oy*r)
      g.lineTo(cx+ox*cr,cy+oy*cr)
      g.lineTo(cx-ox*cr,cy-oy*cr)
      g.lineTo(a-ox*r,b-oy*r)
      g.closePath()
      g.moveTo(cx+cr,cy)
      g.arc(cx,cy,cr,0,Math.PI*2)
      a=cx;b=cy;r=cr
    }
    g.fill()
  }
  g.restore()
}

// Cache only fully painted cels. Transform keys and opacity stay compositable.
export function raster(cel,p) {
  if(!cel) return
  if(cache.has(cel)) {
    const hit=cache.get(cel)
    cache.delete(cel)
    cache.set(cel,hit)
    return hit
  }
  const {width:w,height:h}=p
  const c=makeCanvas(w,h), g=c.getContext('2d')
  if(cel.art) {
    g.save()
    g.scale(w/1280,h/720)
    drawPart(g,...cel.art)
    g.restore()
  }
  if(cel.image) g.drawImage(images.get(cel.image),0,0,w,h)
  for (const s of cel.strokes) stroke(g,s)
  while(cache.size && pixels+w*h>24e6) {
    const [old,img]=cache.entries().next().value
    pixels-=img.width*img.height
    cache.delete(old)
  }
  cache.set(cel,c)
  pixels+=w*h
  return c
}

let scratch
function overlay(p,base,ink,tint) {
  if(!scratch || scratch.width!==p.width || scratch.height!==p.height) scratch=makeCanvas(p.width,p.height)
  const g=scratch.getContext('2d')
  g.clearRect(0,0,p.width,p.height)
  if(base) g.drawImage(base,0,0)
  if(tint) {
    g.save()
    g.globalCompositeOperation='source-in'
    g.fillStyle=tint
    g.fillRect(0,0,p.width,p.height)
    g.restore()
  }
  if(ink) stroke(g,ink)
  return scratch
}

function composite(g,p,layer,f,ink,tint,pose) {
  const base=raster(drawing(layer,f),p)
  if(!base&&!ink) return
  const {x,y,scale,angle}=pose||poseAt(layer,f)
  g.save()
  g.globalAlpha=clamp(layer.opacity/100,0,1)*(tint?0.3:1)
  g.translate(x+p.width/2,y+p.height/2)
  g.rotate(angle*Math.PI/180)
  g.scale(scale/100,scale/100)
  g.drawImage(ink||tint?overlay(p,base,ink,tint):base,-p.width/2,-p.height/2)
  g.restore()
}
export function paint(g,p,f,{index,onion,ink,pose}={}) {
  g.clearRect(0,0,p.width,p.height)
  if(p.background) {g.fillStyle=p.background;g.fillRect(0,0,p.width,p.height)}
  for(let i=p.layers.length-1;i>=0;i--) {
    const row=p.layers[i]
    if(!row.visible) continue
    const active=i===index
    if(active && onion) {
      const at=heldAt(row.cels,f)
      const prev=frames(row.cels).findLast(n=>n<at)
      const next=frames(row.cels).find(n=>n>f)
      if(prev) composite(g,p,row,prev,null,'#ff4956')
      if(next) composite(g,p,row,next,null,'#27daff')
    }
    composite(g,p,row,f,active?ink:null,null,active?pose:null)
  }
}
