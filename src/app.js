import {clamp,inks,layer,blank,demo,poseAt,keyPose,drawing,frames,toLocal,editRow,addStroke,moveKey,parseProject,serialize,projectLimit} from './model.js'
import {paint,raster,loadImages,importImage,resetCache} from './render.js'
import {icon} from './icons.js'
import {timeline} from './timeline.js'
import {draft,saveFile} from './storage.js'
import {toast,confirmChange,rename,settings,exportDialog,shortcuts} from './dialogs.js'

const $=id=>document.getElementById(id)
const all=s=>document.querySelectorAll(s)
const active=(key,on)=>all('[data-action="'+key+'"]').forEach(b=>b.classList.toggle('active',on))
const disable=(key,on)=>all('[data-action="'+key+'"]').forEach(b=>b.disabled=on)
const viewport=$('viewport'), canvas=$('canvas'), ctx=canvas.getContext('2d')
const tools={
  move:['Move layer','V'], brush:['Brush','B'], eraser:['Eraser','E'], fill:['Fill','F'],
  line:['Line','U'],rect:['Rectangle','R'],ellipse:['Ellipse','O'],dropper:['Eyedropper','I'], hand:['Hand','H']
}
const menus={
  File:[['new','New scene','Ctrl N'],['open','Open project…','Ctrl O'],['save','Save project…','Ctrl S'],['image','Import image…'],null,['settings','Scene settings…'],['export','Export…'],null,['demo','Open Windward example']],
  Edit:[['undo','Undo','Ctrl Z'],['redo','Redo','Ctrl Shift Z'],null,['copy','Copy drawing','Ctrl C'],['paste','Paste drawing','Ctrl V'],['blank','Insert blank cel','F7'],['duplicate','Duplicate drawing','F6'],['delete','Delete cel','Del'],['key','Toggle motion key','K']],
  View:[['fit','Fit scene','0'],['more','Zoom in','+'],['less','Zoom out','−'],null,['guides','Composition guides','G'],['onion','Onion skin','N'],['loop','Loop playback','L']],
  Help:[['help','Keyboard shortcuts','?'],['demo','Open Windward example']],
  Layer:[['addLayer','New layer'],['image','Import image…'],['rename','Rename…'],['copyLayer','Duplicate layer'],['raise','Raise layer'],['lower','Lower layer'],null,['trash','Delete layer']]
}

let project=demo(), index=1, frame=1, saved=project, clipboard=null
let tool='brush', loop=true, playing=false, onion=false, guides=false
let zoom=1, dx=0, dy=0, gesture, saving, started, origin, ready=false
const undo=[], redo=[]
const row=()=>project.layers[index]
const state=()=>({project,index,frame})
const dirty=()=>saved!==project
const tracks=timeline({select,seek,stop,move(track,from,to){
  if(!editable(false))return
  if(row()[track][to])return toast('There’s already a key here.')
  change(r=>moveKey(r[track],from,to))
}})

for(const el of all('[data-icon]')) {
  el.innerHTML=icon(el.dataset.icon,el.tagName==='I'?16:18)
  if(el.title)el.setAttribute('aria-label',el.title)
}
for(const [key,[name,shortcut]] of Object.entries(tools)) {
  if(['brush','line','dropper'].includes(key))$('toolbar').append(document.createElement('em'))
  const b=document.createElement('button')
  b.title=name+' ('+shortcut+')'
  b.setAttribute('aria-label',name)
  b.dataset.action=key
  b.innerHTML=icon(key,21)
  $('toolbar').append(b)
}
for(const hex of inks){
  const b=document.createElement('button')
  b.title=hex
  b.setAttribute('aria-label','Use '+hex)
  b.style.backgroundColor=hex
  b.onclick=()=>{ $('color').value=hex; updateBrush() }
  $('swatches').append(b)
}
for(const [key,name,min,max] of [['x','X (px)',-20000,20000],['y','Y (px)',-20000,20000],['angle','Rotation (°)',-3600,3600],['scale','Scale (%)',1,1000]]) {
  const label=document.createElement('label')
  label.textContent=name
  const input=document.createElement('input')
  Object.assign(input,{type:'number',id:key,min,max,step:'any'})
  input.onchange=()=>{
    if(input.value && editable(false))change(r=>keyPose(r,frame,{[key]:clamp(+input.value,min,max)}))
    else motionUI()
  }
  label.append(input)
  $('pose').append(label)
}

// History retains shared, immutable cels. A pen gesture or key drag is one undo.
function commit(p,i=index,f=frame) {
  undo.push(state())
  if(undo.length>80)undo.shift()
  redo.length=0
  restore({project:p,index:i,frame:f})
}
function change(update) {
  commit(editRow(project,index,update))
}
function restore(s) {
  stop()
  project=s.project
  index=s.index
  frame=Math.min(s.frame,project.length)
  refresh()
  scheduleDraft()
}
function history(from,to) {
  if(!from.length)return
  to.push(state())
  restore(from.pop())
}
function scheduleDraft() {
  clearTimeout(saving)
  saving=setTimeout(async()=>{
    try {await draft({text:serialize(project),dirty:dirty(),index,frame})}
    catch(error){toast('Recovery unavailable. Save a copy. '+error.message)}
  },450)
}
function editable(requireVisible=true) {
  if(row().locked){toast('Unlock this layer to edit it.');return false}
  if(requireVisible && !row().visible){toast('Show this layer to draw on it.');return false}
  return true
}
function select(i) {
  stop()
  if(index!==i){index=i;refresh()}
}
function seek(n) {
  frame=clamp(Math.round(n)||1,1,project.length)
  render()
}
function stop() {
  if(!playing)return
  playing=false
  document.querySelector('[data-action=play]').innerHTML=icon('play')
  render()
}
function tick(now) {
  if(!playing)return
  const elapsed=Math.max(0,Math.floor((now-started)*project.fps/1000))
  const n=origin+elapsed
  if(n>project.length && !loop){seek(project.length);stop();return}
  const next=(n-1)%project.length+1
  if(next!==frame)seek(next)
  animation=requestAnimationFrame(tick)
}
let animation
function play() {
  if(playing)return stop()
  cancelAnimationFrame(animation)
  playing=true
  document.querySelector('[data-action=play]').innerHTML=icon('pause')
  origin=frame===project.length?1:frame
  started=performance.now()
  seek(origin)
  animation=requestAnimationFrame(tick)
}

function view() {
  const w=project.width*zoom,h=project.height*zoom
  const maxX=Math.max(0,(w+viewport.clientWidth)/2-50)
  const maxY=Math.max(0,(h+viewport.clientHeight)/2-50)
  dx=clamp(dx,-maxX,maxX);dy=clamp(dy,-maxY,maxY)
  Object.assign($('paper').style,{width:w+'px',height:h+'px',left:((viewport.clientWidth-w)/2+dx)+'px',top:((viewport.clientHeight-h)/2+dy)+'px'})
  $('zoom').textContent=Math.round(zoom*100)+'%'
}
function fit() {
  zoom=Math.max(.02,Math.min((viewport.clientWidth-48)/project.width,(viewport.clientHeight-42)/project.height))
  dx=dy=0
  view()
}
function magnify(factor,x=0,y=0) {
  const old=zoom
  zoom=clamp(zoom*factor,.02,12)
  dx=x+(dx-x)*zoom/old
  dy=y+(dy-y)*zoom/old
  view()
}
new ResizeObserver(fit).observe(viewport)
viewport.onwheel=e=>{
  e.preventDefault()
  const r=viewport.getBoundingClientRect()
  magnify(Math.exp(-clamp(e.deltaY,-150,150)*.002),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)
}

function slider(input) {
  input.style.setProperty('--pos',100*(input.value-input.min)/(input.max-input.min)+'%')
}
function updateBrush(){
  const color=$('color').value
  $('radiusOut').textContent=$('radius').value+' px'
  $('alphaOut').textContent=$('alpha').value+'%'
  document.querySelector('#selectedColor span').textContent=color
  all('#swatches button').forEach(b=>b.classList.toggle('chosen',b.title===color))
  all('input[type=range]').forEach(slider)
  const g=$('sample').getContext('2d')
  g.clearRect(0,0,250,54)
  g.fillStyle=tool==='eraser'?'#9399a3':'#f1f2f6'
  g.globalAlpha=$('alpha').value/100
  g.beginPath()
  const width=clamp(Math.sqrt($('radius').value)*3,3,26)
  g.moveTo(6,35)
  g.bezierCurveTo(74,25-width,101,6-width*.25,159,24-width*.4)
  g.quadraticCurveTo(195,34,242,17)
  g.bezierCurveTo(190,40+width*.5,173,33+width*.5,132,23+width*.7)
  g.quadraticCurveTo(92,20+width,6,35)
  g.fill()
}
function choose(key) {
  tool=key
  for(const k in tools)active(k,k===key)
  $('drawingOptions').hidden=['move','hand'].includes(key)
  $('motion').hidden=key!=='move'
  $('panOptions').hidden=key!=='hand'
  $('sizeLine').hidden=key==='fill'
  $('colors').hidden=key==='eraser'
  $('brushName').firstElementChild.innerHTML=icon(key)
  $('brushName').querySelector('span').textContent=tools[key][0]
  $('sample').hidden=['dropper','fill'].includes(key)
  viewport.style.cursor=key==='move'?'move':key==='hand'?'grab':'crosshair'
  $('cursor').hidden=true
  updateBrush()
  motionUI()
}
function motionUI() {
  const pose=gesture?.pose||poseAt(row(),frame)
  for(const key of ['x','y','scale','angle']){
    if(document.activeElement!==$(key))$(key).value=Math.round(pose[key]*100)/100
    $(key).disabled=row().locked
  }
  $('ease').value=pose.ease
  $('ease').disabled=row().locked
  $('keyName').textContent=row().keys[frame]?'Remove key':'Add key'
  active('key',!!row().keys[frame])
}
function paintCanvas() {
  paint(ctx,project,frame,{index,onion:onion&&!playing,ink:gesture?.ink,pose:gesture?.pose})
}
function render(){
  paintCanvas()
  $('frame').value=frame
  tracks.playhead(frame)
  motionUI()
  disable('delete',row().locked||!row().cels[frame])
  if(!playing)thumbs()
}
function thumbs(){
  all('.layer canvas').forEach((c,i)=>{
    const cel=drawing(project.layers[i],frame)
    if(c.last===cel)return
    c.last=cel
    const g=c.getContext('2d')
    g.clearRect(0,0,c.width,c.height)
    if(!cel)return
    g.drawImage(raster(cel,project),0,0,c.width,c.height)
  })
}
function layerList() {
  $('rows').replaceChildren()
  project.layers.forEach((r,i)=>{
    const el=document.createElement('div')
    el.className='layer'+(i===index?' current':'')+(r.visible?'':' invisible')
    el.style.setProperty('--tint',r.color)
    el.innerHTML='<canvas width="96" height="'+Math.round(96*project.height/project.width)+'"></canvas><span class="name"></span>'
    el.lastElementChild.textContent=r.name
    el.lastElementChild.title=r.name
    el.onclick=()=>select(i)
    el.ondblclick=()=>action('rename')
    for(const [prop,label,glyph] of [['visible',r.visible?'Hide':'Show',r.visible?'eye':'hidden'],['locked',r.locked?'Unlock':'Lock',r.locked?'lock':'unlock']]){
      const b=document.createElement('button')
      b.innerHTML=icon(glyph,16)
      b.title=label+' '+r.name
      b.setAttribute('aria-label',b.title)
      if(glyph==='unlock')b.className='openLock'
      b.onclick=e=>{e.stopPropagation();commit(editRow(project,i,d=>d[prop]=!d[prop]))}
      el.append(b)
    }
    $('rows').append(el)
  })
  $('rows').children[index].scrollIntoView({block:'nearest'})
}
function title() {
  $('title').textContent=project.name+(dirty()?' *':'')
  document.title=$('title').textContent+' — Celwick'
}
function refresh(){
  title()
  $('size').textContent=project.width+' × '+project.height
  $('count').textContent=project.layers.length
  $('frame').max=project.length
  $('length').textContent='/ '+project.length
  $('fps').textContent=project.fps+' fps'
  $('opacity').value=row().opacity
  $('opacityOut').textContent=row().opacity+'%'
  $('opacity').disabled=row().locked
  slider($('opacity'))
  disable('raise',!index)
  disable('lower',index===project.layers.length-1)
  disable('trash',project.layers.length===1||row().locked)
  disable('undo',!undo.length)
  disable('redo',!redo.length)
  for(const name of ['key','blank','duplicate'])disable(name,row().locked)
  active('onion',onion);active('loop',loop);active('guides',guides)
  $('guides').hidden=!guides
  layerList()
  tracks.rebuild(project,index,frame)
  render()
}

function point(e) {
  const rect=canvas.getBoundingClientRect()
  return [(e.clientX-rect.left)*project.width/rect.width,(e.clientY-rect.top)*project.height/rect.height]
}
function penPoint(e) {
  const xy=toLocal(point(e),poseAt(row(),frame),project)
  const p=e.pointerType==='pen'?clamp(e.pressure*1.3,.12,1):1
  return [...xy.map(n=>Math.round(n*10)/10),Math.round(p*100)/100]
}
function cursor(e) {
  const show=tool==='brush'||tool==='eraser'
  const el=$('cursor')
  el.hidden=!show
  if(!show)return
  const r=viewport.getBoundingClientRect()
  const size=clamp(Number($('radius').value)*zoom*poseAt(row(),frame).scale/100,2,1000)+'px'
  Object.assign(el.style,{left:e.clientX-r.left+'px',top:e.clientY-r.top+'px',width:size,height:size})
}
viewport.onpointerleave=()=>$('cursor').hidden=true
viewport.onpointerdown=e=>{
  if(!ready || gesture || e.button>1)return
  stop()
  document.activeElement.blur()
  e.preventDefault()
  const [x,y]=point(e)
  const pan=e.button===1||tool==='hand'
  if(!pan && e.target!==canvas)return
  if(!pan && tool==='dropper'){
    const data=ctx.getImageData(Math.floor(x),Math.floor(y),1,1).data
    if(!data[3])return toast('That pixel is transparent.')
    $('color').value='#'+[...data.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('')
    choose('brush')
    return
  }
  if(!pan&&!editable())return
  viewport.setPointerCapture(e.pointerId)
  gesture={id:e.pointerId,x,y}
  if(pan) Object.assign(gesture,{pan:true,dx,dy,left:e.clientX,top:e.clientY})
  else if(tool==='move')gesture.start=poseAt(row(),frame)
  else gesture.ink={tool,size:+$('radius').value,color:$('color').value,opacity:+$('alpha').value,points:[penPoint(e)]}
  paintCanvas()
}
viewport.onpointermove=e=>{
  cursor(e)
  if(!gesture || gesture.id!==e.pointerId)return
  if(gesture.pan) {
    dx=gesture.dx+e.clientX-gesture.left
    dy=gesture.dy+e.clientY-gesture.top
    view();return
  }
  if(gesture.start){
    const [x,y]=point(e)
    const s=gesture.start
    gesture.pose={...s,x:clamp(s.x+x-gesture.x,-20000,20000),y:clamp(s.y+y-gesture.y,-20000,20000)}
    motionUI()
  }else{
    const {points,tool:kind}=gesture.ink
    if(kind==='fill')return
    if(kind==='brush'||kind==='eraser'){
      for(const item of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){
        const pt=penPoint(item), last=points.at(-1)
        if(Math.hypot(pt[0]-last[0],pt[1]-last[1])>=.55)points.push(pt)
      }
    }else points[1]=penPoint(e)
  }
  paintCanvas()
}
viewport.onpointerup=e=>{
  if(gesture?.id!==e.pointerId)return
  const {ink,pose}=gesture
  gesture=null
  if(ink)change(r=>addStroke(r,frame,ink))
  if(pose)change(r=>keyPose(r,frame,pose))
}
viewport.onlostpointercapture=e=>{
  if(gesture?.id===e.pointerId){gesture=null;render()}
}
$('opacity').oninput=e=>{
  slider(e.target)
  $('opacityOut').textContent=e.target.value+'%'
  paint(ctx,editRow(project,index,r=>r.opacity=+e.target.value),frame,{index,onion})
}
$('opacity').onchange=e=>change(r=>r.opacity=+e.target.value)
$('ease').onchange=e=>change(r=>keyPose(r,frame,{ease:e.target.value}))
$('frame').onchange=e=>{stop();seek(+e.target.value);e.target.blur()}
for(const id of ['color','radius','alpha'])$(id).oninput=updateBrush
$('density').oninput=e=>slider(e.target)

function replaceScene(p,i=0,f=1,unsaved=false){
  stop()
  undo.length=redo.length=0
  clipboard=null
  project=p;index=i;frame=f
  saved=unsaved?null:p
  canvas.width=p.width;canvas.height=p.height
  onion=false;guides=false
  $('tracks').scrollLeft=0
  choose('brush')
  fit()
  refresh()
}
async function open(text) {
  const p=parseProject(text)
  await loadImages(p)
  replaceScene(p)
  scheduleDraft()
}
async function save() {
  const p=project
  const text=serialize(p)
  parseProject(text)
  const file={name:p.name+'.celwick',data:new TextEncoder().encode(text)}
  if(await saveFile(file)) {
    saved=p
    title()
    scheduleDraft()
    toast(window.celwick?'Project saved':'Project download started')
  }
}
function insert(r,arr=project.layers) {
  if(arr.length>=48)return toast('This scene already has 48 layers.')
  const layers=[...arr]
  layers.splice(index,0,r)
  const p={...project,layers}
  serialize(p)
  commit(p)
}
async function importLayer(file) {
  const r=layer(file.name.slice(0,80),project.layers.length)
  r.cels={ [frame]:{...blank(),image:await importImage(file,project)} }
  await loadImages({...project,layers:[...project.layers,r]})
  insert(r)
}
for(const id of ['openFile','openImage']){
  $(id).onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file)return
    try{
      if(id==='openImage')await importLayer(file)
      else{
        if(file.size>projectLimit)throw Error('Choose a project up to 32 MiB.')
        await open(await file.text())
      }
    }catch(err){toast(err.message)}
  }
}

async function action(key) {
  if(!ready || gesture || $('dialog').open)return
  if(key==='play')return play()
  stop()
  if(tools[key])return choose(key)
  const layers=[...project.layers]
  try{
    if(['demo','new','open'].includes(key)&&dirty()&&!await confirmChange('Save a copy first if you want to keep these edits. Continue without saving?','Continue'))return
    switch(key){
      case 'new':{
        const p=await settings()
        if(p){resetCache();replaceScene(p);scheduleDraft()}
        break
      }
      case 'demo':resetCache();replaceScene(demo(),1);scheduleDraft();break
      case 'open':{
        if(!window.celwick){$('openFile').click();break}
        const file=await window.celwick.openProject()
        if(file)await open(file.text)
        break
      }
      case 'save':await save();break
      case 'export':await exportDialog(project,frame);break
      case 'image':$('openImage').click();break
      case 'help':await shortcuts();break
      case 'settings':{
        const p=await settings(project)
        if(p)commit(p)
        break
      }
      case 'undo':history(undo,redo);break
      case 'redo':history(redo,undo);break
      case 'fit':fit();break
      case 'more':magnify(1.2);break
      case 'less':magnify(1/1.2);break
      case 'loop':loop=!loop;active('loop',loop);break
      case 'onion':onion=!onion;active('onion',onion);paintCanvas();break
      case 'guides':guides=!guides;active('guides',guides);$('guides').hidden=!guides;break
      case 'first':seek(1);break
      case 'last':seek(project.length);break
      case 'prev':seek(frame-1);break
      case 'next':seek(frame+1);break
      case 'addLayer':insert(layer('Drawing '+(layers.length+1),layers.length));break
      case 'copyLayer':insert({...row(),name:row().name.slice(0,75)+' copy',locked:false});break
      case 'rename':{
        const name=await rename(row().name)
        if(name)change(r=>r.name=name)
        break
      }
      case 'raise':case 'lower':{
        const i=index+(key==='raise'?-1:1)
        if(layers[i]){
          layers.splice(i,0,...layers.splice(index,1))
          commit({...project,layers},i)
        }
        break
      }
      case 'trash':{
        if(layers.length>1 && editable(false)){
          layers.splice(index,1)
          commit({...project,layers},Math.min(index,layers.length-1))
          toast('Layer deleted. Undo to restore it.')
        }
        break
      }
      case 'copy':clipboard=drawing(row(),frame)||blank();toast('Drawing copied');break
      case 'paste':case 'duplicate':case 'blank':{
        if(!editable(false))break
        if(key==='paste'&&!clipboard)return toast('Copy a drawing first.')
        const cel=key==='blank'?blank():key==='paste'?clipboard:drawing(row(),frame)||blank()
        if(key==='duplicate'&&row().cels[frame]){
          if(frame===project.length||row().cels[frame+1])return toast('Choose a held frame to split the drawing.')
          seek(frame+1)
        }
        change(r=>r.cels[frame]=cel)
        break
      }
      case 'delete':if(row().cels[frame]&&editable(false))change(r=>delete r.cels[frame]);break
      case 'key':if(editable(false))change(r=>{
        if(r.keys[frame])delete r.keys[frame]
        else keyPose(r,frame,{})
      });break
      case 'resetTool':
        if(tool==='move'&&editable(false))change(r=>keyPose(r,frame,{x:0,y:0,angle:0,scale:100,ease:'linear'}))
        else if(tool==='hand')fit()
        else{ $('color').value=inks[0];$('radius').value=8;$('alpha').value=100;updateBrush() }
        break
    }
  }catch(e){toast(e.message)}
}

function menu(b) {
  const m=$('menu')
  const name=b.dataset.menu
  const close=!m.hidden&&m.dataset.name===name
  m.hidden=true
  if(close)return
  const rect=b.getBoundingClientRect()
  m.innerHTML=menus[name].map(item=>item?'<button data-action="'+item[0]+'">'+item[1]+'<kbd>'+(item[2]||'').replace('Ctrl',navigator.platform.includes('Mac')?'⌘':'Ctrl')+'</kbd></button>':'<hr>').join('')
  m.dataset.name=name
  m.hidden=false
  m.style.left=Math.min(rect.left,innerWidth-m.offsetWidth-8)+'px'
  m.style.top=Math.min(rect.bottom+5,innerHeight-m.offsetHeight-8)+'px'
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('[data-menu],#menu'))$('menu').hidden=true
})
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.menu){stop();menu(b);return}
  $('menu').hidden=true
  if(b.dataset.action)action(b.dataset.action)
})
document.addEventListener('keydown',e=>{
  if(!ready||$('dialog').open||gesture)return
  if(e.key==='Escape'){$('menu').hidden=true;document.activeElement.blur();stop();return}
  if(e.target.matches('input:not([type=range]),select')){
    if(e.key==='Enter')e.target.blur()
    return
  }
  if(e.altKey)return
  const k=e.key.toLowerCase()
  let cmd
  if(e.metaKey||e.ctrlKey)cmd=({s:'save',n:'new',o:'open',c:'copy',v:'paste',z:e.shiftKey?'redo':'undo',y:'redo'})[k]
  else {
    cmd=Object.keys(tools).find(id=>tools[id][1].toLowerCase()===k)||
      ({' ':'play','?':'help',home:'first',end:'last',g:'guides',n:'onion',l:'loop',f7:'blank',f6:'duplicate',delete:'delete',backspace:'delete',k:'key','0':'fit','+':'more','=':'more','-':'less'})[k]
    if(['arrowleft','arrowright',',','.','[',']'].includes(k)) {
      e.preventDefault();stop()
      if(k.startsWith('arrow'))seek(frame+(k==='arrowleft'?-1:1)*(e.shiftKey?10:1))
      else if(k===',')seek(frames(row().cels).findLast(n=>n<frame)||1)
      else if(k==='.')seek(frames(row().cels).find(n=>n>frame)||project.length)
      else{$('radius').value=+ $('radius').value+(k===']'?1:-1);updateBrush()}
    }
  }
  if(cmd){
    e.preventDefault()
    $('menu').hidden=true
    if(!e.repeat||cmd==='undo'||cmd==='redo')action(cmd)
  }
})
window.onbeforeunload=e=>{
  if(dirty()){e.preventDefault();e.returnValue=false;return false}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
async function init() {
  replaceScene(demo(),1)
  try{
    const last=await draft()
    if(last) {
      const p=parseProject(last.text)
      await loadImages(p)
      replaceScene(p,clamp(last.index,0,p.layers.length-1),clamp(last.frame,1,p.length),last.dirty)
      if(last.dirty)toast('Recovered your last local draft.')
    }
  } catch(err){toast('Unable to restore draft. '+err.message)}
  ready=true
}
init()
