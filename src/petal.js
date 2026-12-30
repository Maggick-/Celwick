// Petal · a 48-frame painted spring lake. All shapes are editable strokes.
// Coordinates describe the shot at 960 × 540 in scene space.
import { createProject, layer, blank, defaultPose } from './model.js'
import { particlePreset, bakeParticles } from './particles.js'
import { bakeStrip, stripSpace, paintWeight } from './finish.js'

const night='#15253e', ink='#242749', wood='#473251', dusk='#9f4560', bloom='#ed7183', light='#ffb7a0', gleam='#fff2bf', berry='#cd3a45'
const poly=(color,...xy)=>({tool:'polygon',color,size:1,opacity:100,points:Array.from({length:xy.length/2},(_,n)=>[xy[n*2],xy[n*2+1],1])})
const box=(color,x,y,w,h)=>poly(color,x,y,x+w,y,x+w,y+h,x,y+h)
const oval=(color,x,y,w,h,n=24)=>poly(color,...Array.from({length:n},(_,i)=>[x+Math.round(w*Math.cos(i*Math.PI*2/n)),y+Math.round(h*Math.sin(i*Math.PI*2/n))]).flat())
const key=(x=0,y=0,angle=0)=>({...defaultPose,x,y,angle,ease:'smooth'})
function sky(){
 return [
  box('#77b9be',0,0,960,306),poly('#b1d6ca',0,115,130,96,514,145,751,102,960,85,960,350,0,350),
  poly('#f0d7ba',0,188,383,155,531,179,960,128,960,288,0,317),
  oval('#fff6cc',666,181,112,112,80),
  poly('#ffd5ac',0,236,404,193,520,226,810,205,960,213,960,362,0,362),
  poly('#8894aa',0,282,335,206,390,216,449,189,474,192,510,163,544,205,570,199,602,211,628,227,683,253,771,213,786,218,858,179,960,201,960,368,0,368),
  poly('#fff1cf',448,190,474,192,510,163,544,205,570,199,594,210,552,210,559,218,513,191,519,216,500,193,470,211,482,199),
  poly('#657b97',390,298,459,238,480,241,504,205,499,222,509,220,531,212,522,222,553,220,615,257,722,298),
  poly('#9ba3af',233,269,377,239,409,256,553,264,467,269,720,279,856,265,837,304,214,317),
  poly('#557993',0,251,212,196,247,190,375,258,437,271,492,289,541,293,607,326,710,274,763,260,845,210,870,213,960,169,960,323,0,334),
  poly('#385878',0,228,295,262,333,278,391,285,457,308,531,311,579,343,720,319,771,302,840,292,960,222,960,376,0,376)
 ]
}
function scenery(){
 const out=sky()
 for(let i=0;i<47;i++){
   const x=710+i*6,h=Math.round(11+15*(1+Math.cos(7*i)))
   const y=Math.round(331-(x-710)*.22-Math.max(0,x-848)*.28)
   out.push(poly('#385878',x-10,y+6,x-5,y-3,x-7,y-2,x-2,y-h*.5,x-5,y-h*.42,x,y-h,x+6,y-4,x+10,y+4))
 }
 out.push(box('#79b7b7',0,330,960,215),poly('#4b899f',0,336,319,345,602,371,443,396,660,392,751,373,941,346,960,347,960,540,0,540),
  poly('#345779',0,382,589,435,465,449,788,451,960,405,960,540,0,540),
  poly('#244262',0,456,356,465,766,502,960,461,960,540,0,540),
  poly(gleam,662,329,686,329,737,375,654,366,673,356,640,352),
  poly('#93c8c3',0,333,329,333,523,347,291,342,170,354,0,348),
  poly('#345779',0,241,336,283,421,321,459,325,501,339,0,344),poly(ink,960,228,934,256,863,280,817,323,774,332,750,343,960,337))
 for(let i=0;i<30;i++){
  const x=630+Math.round(Math.cos(i*13)*50)+i,y=331+Math.round(i*4.3)
  out.push(box(i%3?'#efceae':gleam,x,y,10+Math.round(47*(1+Math.sin(i*5))),i%4?2:4))
 }
 return out
}
function gate(){
 const out=[]
 for (const x of [544,762]){
   const dir=x===544?1:-1
   out.push(poly(night,x-14,383,x+14,383,x+dir*13+10,170,x+dir*13-10,170),poly(berry,x-11,350,x+11,350,x+dir*13+10,170,x+dir*13-10,170),
     poly('#ff8456',x-11,350,x-6,350,x+dir*13-6,170,x+dir*13-10,170),
     box(night,x-15,343,30,11), box('#4b5070',x-18,381,36,5),
     poly('#2c4661',x-18,385,x+12,385,x-8,411,x+23,416,x-1,433,x+21,439,x-18,445,x-3,429,x-16,417,x-10,403,x-30,400))
 }
 out.push(box(berry,503,218,300,10),box('#ff8e4e',503,218,300,3),box(ink,648,167,10,57),box(berry,638,176,30,43),box(gleam,651,184,4,26),
  poly(berry,490,155,621,174,700,174,818,155,809,180,730,187,620,187,497,180),
  poly('#ff9d58',485,157,630,175,704,174,821,155,815,162,721,181,602,180,487,163),
  poly(night,462,129,511,146,604,156,705,156,803,146,845,129,833,153,781,166,693,174,599,173,508,166,472,155))
 for(let i=0;i<6;i++){
  const x=545+i*36,y=239+Math.round(Math.sin(i*Math.PI/5)*12)
  out.push(poly(gleam,x+15,y,x+50,y+Math.cos(i*.75)*5,x+50,y+2+Math.cos(i*.75)*5,x+15,y+2),
  poly('#fff1cf',x+26,y+5,x+32,y+3,x+31,y+12,x+34,y+14,x+29,y+24,x+24,y+15,x+27,y+13))
 }
 return out
}
function blossoms(){
 const out=[
  poly(wood,0,82,130,16,280,43,379,99,463,84,530,32,605,33,551,56,494,111,380,131,310,100,235,83,162,122,116,204,150,339,99,420,0,449),
  poly(night,0,467,68,365,38,301,34,234,4,183,0,129,112,88,262,53,334,94,378,115,423,110,399,126,351,128,297,100,260,96,142,138,102,209,110,265,131,316,120,392,190,456),
  poly('#633657',0,460,87,377,70,286,95,319,99,379,116,411,21,490),
  poly(wood,140,131,265,97,291,162,310,176,320,208,305,181,278,165,253,115,138,148),
  poly(ink,109,277,142,181,196,167,236,134,216,172,144,200),
  poly(ink,549,60,591,58,626,23,684,17,632,30,603,65,530,77)
 ]
 const clusters=[[32,122,125],[135,48,93],[230,25,72],[331,25,103],[411,47,55],[459,29,63],[553,16,77],[655,26,45],[707,15,33],[157,146,32],[227,145,26],[298,169,22],[403,116,26],[476,91,23],[530,63,26]]
 for (const [x,y,r] of clusters){
  out.push(oval(dusk,x,y,r,.61*r,11))
  for (let j=0;j<13;j++){
    const t=(Math.PI*2*j)/13,offset=r*(.57+Math.sin(j*19+x)*.31)
    const u=x+Math.round(Math.cos(t)*offset),v=y+Math.round(Math.sin(t)*r*.43)
    const size=Math.round(r*(.21+.12*Math.cos(j*11+y)))
    out.push(oval(j%4&&v>y?dusk:bloom,u,v,size,size*.8,7))
  }
  for (let j=0;j<8;j++){
    const u=x+Math.round(Math.cos(j*12.1+x)*r*.8),v=y+Math.round(Math.sin(j*16+y)*r*.53)
    out.push(poly(j%3?light:'#ffdae0',u-6,v,u,v-5,u+7,v-4,u+3,v+2,u-3,v+2))
  }
 }
 return out
}
function lantern(){
 const out=[box(night,229,90,4,118),box(night,204,194,54,18),
   oval(berry,231,253,46,56,12),oval('#ff8050',226,251,39,50,14),oval(gleam,218,252,21,47,14),box(night,204,298,54,15),box('#db4c48',229,307,5,16),oval(gleam,231,328,9,7)]
 for(let j=-2;j<=2;j++)out.push(box('#b84242',188+Math.abs(j)*3,252+j*16,87-6*Math.abs(j),3))
 return out
}
function shore(){
 const out=[poly(night,0,401,153,418,211,435,234,434,276,469,352,481,395,514,487,541,0,541),
 poly(ink,0,419,124,436,195,430,242,478,304,480,394,534,0,544),
 poly(night,655,540,752,496,865,466,893,453,960,411,960,540)]
 for(let i=0;i<54;i++){
   const x=i<31?i*10:757+(i-31)*10
   const y=Math.round(x<400?411+(x/310)**2*85:501-(x-757)*.38)
   const h=17+Math.round(19*Math.sin(i*3.8))
   out.push(poly(night,x-12,y+13,x+4,y-h,x+6,y,x+25,y-23,x+11,y+11))
   if(i%3===0)out.push(oval(bloom,x+5,y-h,8,6,6),oval(light,x+9,y-h-4,5,3,5))
 }
 return out
}

export function petalDemo(){
 let p=createProject('Petal',960,540,48,24,'#97cbc9')
 const [branch,lanternLayer,tail,near,arch,waves,hills]=p.layers=['Plum blossom','Lantern','Ribbon','Shore','Gate','Reflections','Morning lake'].map(layer)
 for(const [row,strokes] of [[branch,blossoms()],[lanternLayer,lantern()],[near,shore()],[arch,gate()],[hills,scenery()]])row.cels[1].strokes=strokes
 for(let i=0;i<51;i++){
   const x=Math.round(350+Math.sin(i*13.5)*274+i*8),y=345+Math.round(i*3.1)
   waves.cels[1].strokes.push(box(i%3?'#8bc7bf':gleam,x,y,Math.round(20+14*Math.cos(i*5)),i%8?2:4))
 }
 waves.keys={1:key(-14),25:key(8),48:key(-14)}
 lanternLayer.pivot={x:231,y:106}
 lanternLayer.keys={1:key(0,0,3),25:key(0,0,-5),48:key(0,0,3)}
 tail.parent=lanternLayer.id
 tail.cels[1].strokes=[
   poly(berry,225,328,237,328,243,353,247,382,242,414,226,402,219,423,216,392,220,351),
   poly('#fa8053',226,330,233,330,235,361,231,385,222,404,223,370)]
 const strip={axis:'down',root:12,middleX:16,middleY:-3,curlX:9,curlY:2,tipX:47,tipY:-16,timing:{count:23,step:2,loop:true}}
 const space=stripSpace(tail.cels[1],strip)
 strip.weights=paintWeight(space,undefined,[231,366],14,65)
 p=bakeStrip(p,2,1,strip,23,2,true)
 const recipe={...particlePreset(p,1,'petal'),duration:48,step:2,count:26,x:360,y:60,size:22,spread:430,wind:195,lift:-205,gravity:241,color:'#ff8595',seed:7977}
 return bakeParticles(p,0,recipe,[])
}
