// Across the Ravine. Build editable drawings once when opening the example.
// All pose coordinates below are relative to the planted front paw.
import {createProject,blank,layer,defaultPose} from './model.js'

const ink='#171e35', shade='#862840', fur='#e64529', cream='#ffefbf', amber='#ff9a3c'
function polygon(color,...xy) {
  const points=[]
  for(let i=0;i<xy.length;i+=2) points.push([Math.round(xy[i]),Math.round(xy[i+1]),1])
  return {tool:'polygon',size:1,color,opacity:100,points}
}
function disc(color,x,y,r) {
  const points=[]
  for(let i=0;i<60;i++) points.push(x+r*Math.cos(i*Math.PI/30),y+r*Math.sin(i*Math.PI/30))
  return polygon(color,...points)
}
function cel(strokes,wide=false) {
  const drawing={...blank(),strokes}
  if(wide) Object.assign(drawing,{width:2048,height:720})
  return drawing
}
function pose(x,y=0,ease='smooth',bend=0) {
  return {...defaultPose,x,y,ease,bend}
}

// Frame, hip, shoulder, front toe, back toe, tail lift, ear fold.
const poses=[
  [1, -164,-104, -23,-107,  0,0, -157,0, 16,0],
  [5, -163,-109, -21,-112,  0,0, -157,0, 31,0],
  [7, -171,-94,  -31,-92,   0,0, -157,0, 54,3],
  [9, -181,-80,  -51,-66,   0,0, -157,0, 73,9],
  [11,-172,-76,  -38,-73,   0,0, -157,0, 68,14],
  [13,-138,-47,   -4,-114, 44,-42,-215,58, 1,17],
  [15,-154,-48,    8,-112, 96,-94,-250,25,-42,23],
  [17,-164,-61,    6,-109,122,-117,-275,3,-22,26],
  [19,-172,-67,   10,-98, 135,-104,-287,-23,8,26],
  [21,-173,-77,   11,-88, 145,-92,-290,-49,50,25],
  [23,-173,-86,   12,-78, 150,-73,-292,-63,73,25],
  [25,-173,-95,   10,-73, 144,-54,-287,-72,70,22],
  [27,-165,-108,   9,-67, 131,-40,-271,-64,59,20],
  [29,-156,-117,   5,-63, 107,-33,-247,-57,55,18],
  [31,-155,-125,   2,-64, 79,-25,-204,-47,78,15],
  [33,-145,-124,  -9,-66, 36,-23,-178,-35,91,12],
  [35,-153,-76,  -22,-52, 0,0,-168,0,110,24],
  [36,-143,-59,   -5,-57, 0,0,-168,0,84,20],
  [38,-148,-77,  -11,-79, 0,0,-168,0,42,12],
  [40,-157,-103, -18,-109,0,0,-168,0,12,4],
  [42,-163,-110, -23,-116,0,0,-168,0,-2,0],
  [44,-163,-105, -21,-110,0,0,-168,0,2,0],
  [46,-161,-103, -20,-108,0,0,-168,0,10,0]
]

function fox([frame,h,k,x,y,u,v,r,s,lift,fold]) {
  const out=[]
  function mark(color,...xy) {
    const shape=polygon(color,...xy)
    if(color===fur) shape.swatch='sw7'
    for(const point of shape.points) {point[0]+=640;point[1]+=492}
    out.push(shape)
  }
  const air=frame>11&&frame<35
  const flat=frame===35||frame===36
  // Tail, two distant legs, then the main line of action.
  const t=k, tip=h-201
  mark(ink,h+9,k-22,h-62,k-7,h-108,t-8,h-160,t-5,tip,t-42,tip+8,t+2,tip-11,t-4,tip+27,t+43,h-122,t+59,h-75,t+46,h-22,k+19)
  mark(fur,h+6,k-19,h-65,k-3,h-114,t-3,h-166,t+3,h-155,t+36,h-121,t+53,h-67,t+33,h-34,k+16)
  mark(cream,tip+6,t-29,tip+19,t+10,tip-3,t+2,tip+33,t+43,tip+91,t+51,tip+68,t+32,tip+92,t+36,tip+74,t+8,tip+81,t-4,tip+44,t+2)
  mark(amber,h-28,k-8,h-96,t+14,h-83,t+3,h-118,t+9,h-124,t-1,h-71,k-3)
  mark(shade,h-15,k+7,h-61,t+38,h-110,t+50,h-65,t+24,h-69,t+32)
  const angle=Math.atan2(lift,163)
  for(const stroke of out) for(const point of stroke.points) {
    const dx=point[0]-640-h,dy=point[1]-492-k
    point[0]=Math.round(640+h+dx*Math.cos(angle)-dy*Math.sin(angle))
    point[1]=Math.round(492+k+dx*Math.sin(angle)+dy*Math.cos(angle))
  }
  // Taper each thigh and shin perpendicular to its own bone. At full
  // extension the lower leg is nearly parallel to the back.
  function leg(color,x1,y1,x2,y2,a,b) {
    const length=Math.hypot(x2-x1,y2-y1)||1
    const nx=(y2-y1)/length,ny=(x1-x2)/length
    mark(color,x1+a*nx,y1+a*ny,x2+b*nx,y2+b*ny,x2-b*nx,y2-b*ny,x1-a*nx,y1-a*ny)
  }
  const farX=air?u-45:u-50,farY=air?v+53:v-4
  const farR=r+(air?62:-18),farS=air?Math.min(42,s+41):s-3
  leg(ink,x-34,y+6,farX-21,farY-9,24,7)
  mark(ink,farX-28,farY-11,farX-6,farY-10,farX+1,farY,farX-27,farY)
  leg(ink,h+9,k,farR-22,farS-9,26,9)
  mark(ink,farR-32,farS-13,farR-6,farS-11,farR+1,farS,farR-26,farS)
  mark(ink,h-42,k-8,h-26,k-35,h+9,k-45,x-30,y-39,x+23,y-53,x+39,y-12,x+13,y+31,x-45,y+29,h+36,k+15,h-18,k+39)
  mark(fur,h-37,k-8,h-23,k-31,h+7,k-40,x-34,y-34,x+18,y-48,x+35,y-19,x+8,y+23,x-43,y+21,h+31,k+9,h-16,k+31)
  mark(amber,h-22,k-30,h+6,k-40,x-34,y-34,x+13,y-47,x-22,y-26,h+29,k-30)
  mark(shade,h+4,k+2,x-76,y+4,x-39,y-9,x-68,y+7,x-35,y+17,h+29,k+12,h+12,k+24)
  // Rear hock and the planted or reaching forepaw.
  const knee=air?(r+h)/2:h+23, bend=air?(k+s)/2+24:k+44
  leg(ink,h-6,k-5,knee,bend,34,19)
  leg(ink,knee,bend-7,r-27,s-9,17,9)
  mark(ink,r-36,s-13,r-6,s-11,r,s,r-27,s)
  leg(fur,h-7,k-5,knee,bend,29,14)
  leg(shade,h+8,k-4,knee+7,bend,8,5)
  if(air) v+=33
  const elbow=(x+u)/2-(air?6:16),joint=air?(y+v)/2+17:y*.46
  leg(ink,x-13,y+1,elbow,joint,24,15)
  leg(ink,elbow,joint-5,u-14,v-7,14,8)
  mark(ink,u-22,v-13,u-4,v-12,u,v,u-23,v)
  leg(fur,x-13,y+1,elbow,joint-3,21,10)
  leg(shade,x-29,y+4,elbow-9,joint-2,6,3)
  // Contrasting cheek and throat stay well clear of the shoulder joint.
  const a=x+(air?56:36), b=y-(flat?19:air?26:41)
  mark(ink,x-25,y-14,a-40,b-37,a-22-fold,b-76+fold*.65,a+2,b-35,a+30,b-26,a+48,b-4,a+78,b+1,a+53,b+22,a+4,b+33,x+8,y+38)
  mark(ink,a-24,b-17,a-52-fold,b-69+fold,a-26,b-61+fold,a-4,b-37)
  mark(fur,x-31,y-10,a-37,b-35,a-23-fold,b-66+fold*.65,a-1,b-31,a+26,b-22,a+45,b-1,a+70,b+4,a+46,b+16,a+5,b+24,x+7,y+29)
  mark(ink,a-26,b-39,a-45-fold,b-64+fold,a-25,b-54+fold,a-11,b-32)
  mark(cream,a+62,b+10,a+42,b+6,a+26,b+11,a+1,b-3,a+11,b+11,a-14,b+3,
    x+8,y-4,x+1,y+8,x+16,y+2,x+6,y+24,a+10,b+23,a+48,b+18)
  mark(amber,a-18,b-28,a+9,b-29,a+29,b-19,a+9,b-18,a+13,b-22)
  mark(ink,a+5,b-16,a+28,b-10,a+34,b-14,a+25,b-4,a+17,b-5)
  if(!flat) mark(cream,a+19,b-10,a+25,b-8,a+22,b-6)
  mark(ink,a+60,b,a+79,b+1,a+69,b+11,a+58,b+8)
  return cel(out)
}

function grove(color,x1,y1,x2,y2,height,count) {
  const trees=[]
  for(let i=0;i<count;i++) {
    const x=x1+(x2-x1)*i/count, y=y1+(y2-y1)*i/count+5
    const h=height*(.63+.32*Math.sin(i*31.32+x*1.14)), w=h*.16
    trees.push(polygon(color,x,y-h,x+w*.52,y-h*.64,x+w*.24,y-h*.71,x+w*.76,y-h*.44,
      x+w*.32,y-h*.51,x+w*.9,y-h*.22,x+w*.53,y-h*.3,x+w,y,x-w,y,x-w*.53,y-h*.3,x-w*.9,
      y-h*.22,x-w*.32,y-h*.51,x-w*.76,y-h*.44,x-w*.24,y-h*.71,x-w*.52,y-h*.64))
  }
  return trees
}

function sunset() {
  return cel([
    polygon('#d76b60',0,0,1280,0,1280,190,0,264),
    polygon('#f79363',0,76,426,40,288,69,1280,10,1280,292,0,388),
    polygon('#ffb76f',0,149,491,121,350,152,1280,74,1280,379,0,458),
    polygon('#ffce82',0,221,958,173,783,205,1280,126,1280,497,0,585),
    disc('#fff5c8',664,221,148),
    polygon('#ffe6a1',0,138,361,98,296,116,447,107,244,138,300,125,0,169),
    polygon('#ffe6a1',1280,75,821,106,849,95,594,124,942,108,920,121,1280,88),
    polygon('#ffefbb',19,194,511,152,411,168,467,165,166,193),
    polygon('#ffedad',795,259,1280,198,1280,227,1001,242,1118,223),
    polygon('#ffb068',103,281,574,236,339,268,407,264,0,310)
  ])
}

function gorge() {
  const blue='#536482', fog='#ffbf86',violet='#866681'
  return cel([
    polygon('#c87767',-384,260,108,183,209,254,299,207,432,316,493,301,641,392,784,306,800,316,975,188,1086,263,1262,143,1664,295,1664,720,-384,720),
    polygon(fog,297,207,414,299,382,286,387,299,326,247,327,261),
    polygon(fog,780,313,975,188,938,233,911,239,860,278,883,254),
    polygon('#b47270',124,387,337,319,379,340,432,329,575,396,708,382,876,306,886,326,1024,271,1298,360,1301,542,58,508),
    polygon('#f8ac7b',280,333,496,360,426,354,728,390,956,360,833,402,675,420,247,396),
    polygon(violet,-384,182,51,123,73,144,111,140,140,205,198,222,229,273,244,272,305,348,398,398,562,470,-384,612),
    polygon('#f09969',51,123,71,143,111,138,140,203,200,222,230,276,198,245,210,277,141,228,122,201,136,240,102,186,85,188),
    polygon('#63547a',-38,306,13,178,15,203,54,150,29,241,55,212,98,251,78,243,154,345),
    polygon('#ffd58f',303,214,320,245,296,226,280,244,278,234,254,254,300,207),
    polygon(violet,660,503,889,369,914,369,1009,251,1065,245,1154,139,1212,152,1257,98,1664,284,1664,670),
    polygon('#f59d71',1007,255,1064,245,1155,139,1179,144,1114,195,1117,209,1061,266,1067,256,1034,275),
    polygon('#63547a',1107,329,1166,213,1154,265,1213,187,1201,230,1258,122,1274,216,1340,289),
    polygon('#ffd58f',1257,98,1229,144,1237,121,1162,208,1201,150,1210,153),
    polygon('#b88c8c',153,447,544,413,463,437,982,392,955,438,1112,434,817,598,508,640),
    polygon(blue,-384,358,58,264,287,414,401,445,554,518,734,462,955,446,1154,357,1398,202,1664,188,1664,720,-384,720),
    polygon('#ecac84',340,421,552,505,780,463,712,501,862,475,543,536),
    polygon('#eba988',279,540,459,523,432,532,893,519,685,540,939,539,384,564),
    polygon('#7396a0',-384,553,225,508,545,568,719,555,887,567,1664,456,1664,720,-384,720),
    polygon('#f9bd89',543,567,752,559,633,575,765,581,558,608,675,585,601,585,609,575)
  ],true)
}

function pines() {
  const blue='#364664', jade='#2c495d'
  return cel([
    polygon(blue,-384,256,-98,218,115,392,316,450,540,561,656,640,672,720,-384,720),
    ...grove(blue,-98,218,115,392,93,30),...grove(blue,115,392,316,450,71,29),
    ...grove(blue,316,450,540,561,58,34),
    polygon(blue,638,720,732,586,871,503,1106,366,1352,314,1664,108,1664,720),
    ...grove(blue,736,586,1106,366,81,48),...grove(blue,1106,366,1478,288,120,46),
    polygon('#6592a0',201,568,515,603,466,606,629,642,567,642,396,603,443,602),
    polygon('#6592a0',658,631,932,528,862,571,1236,485,1042,560,811,604,842,589),
    polygon(jade,-384,350,102,450,378,526,607,687,753,653,975,538,1527,379,1664,372,1664,720,-384,720),
    ...grove(jade,378,526,607,687,62,35),...grove(jade,753,653,974,538,65,35),
    polygon('#a0b2ac',491,711,687,649,662,661,870,623,598,710)
  ],true)
}

function ledges() {
  const purple='#31304c', rock='#4f4056', rim='#b94a38'
  return cel([
    ...grove(ink,-384,329,-128,447,326,9),
    ...grove(ink,-123,469,-24,493,181,9),
    ...grove(ink,1370,453,1601,344,298,13),
    polygon(ink,-384,404,-83,477,49,490,94,476,142,497,358,499,384,516,331,539,361,565,336,610,321,596,297,687,258,720,-384,720),
    polygon(purple,-42,503,203,507,248,546,188,661,183,631,110,720,-73,720),
    polygon(purple,228,516,349,510,298,533,335,548,314,573,283,570,227,720,175,720,250,582),
    polygon(rock,288,555,326,556,293,579,273,641,265,601,233,664),
    polygon(rock,133,510,222,523,185,552,199,549,168,590,184,546,129,529),
    polygon(ink,287,535,269,560,278,556,261,583,292,545,280,550),
    polygon(rock,72,642,117,535,111,569,139,553,107,641,108,607),
    polygon(ink,62,600,94,534,72,549,105,512,104,534,83,557,86,566),
    polygon(rock,329,590,305,632,289,679,298,631,328,575),
    polygon(rim,-120,468,87,480,141,496,361,497,379,511,311,513,304,523,182,507,52,515,81,503,-170,497),
    polygon(amber,-90,481,103,482,148,494,362,496,380,511,317,504,272,509,121,503),
    polygon(cream,194,497,364,496,378,507,356,502,283,503),
    polygon(ink,905,494,945,467,1289,466,1347,436,1444,436,1664,386,1664,720,1010,720,956,615,958,584,923,553,944,515),
    polygon(purple,921,492,967,477,1324,475,1230,528,1072,535,1050,645,997,560,1024,696,957,523,948,505),
    polygon(rock,922,492,958,481,1054,501,991,527,987,568,956,508),
    polygon('#94525a',906,494,955,479,999,491,956,495,982,550,945,493),
    polygon(rock,1011,546,1031,516,1090,516,1051,537,1037,612,1036,544),
    polygon(ink,1152,623,1182,549,1150,570,1192,501,1181,542,1194,529),
    polygon(rock,1234,589,1292,481,1292,511,1347,489,1298,573,1308,529),
    polygon(purple,1127,535,1264,545,1164,689,1171,622,1130,655),
    polygon(rim,905,494,944,467,1283,464,1363,432,1468,437,1285,473,1127,500,1043,489,1029,500,968,483),
    polygon(amber,905,494,943,464,1297,463,1197,479,1092,475,1088,482,961,474),
    polygon(cream,905,493,942,464,1194,465,1161,471,945,470),
    ...Array.from({length:40},(_,i)=>{
      const x=i<20?40+i*7:1200+i*4
      const y=i<20?496:468
      return polygon(i%4?amber:ink,x,y,x-20+29*Math.sin(i),y-23-18*Math.cos(i*3),x+7,y+5)
    })
  ],true)
}

function spray(f) {
  const landing=f>=35,t=landing?f-35:f-12,x=landing?1130:330,y=landing?469:497
  return cel(Array.from({length:15},(_,i)=>{
    const dir=landing&&i%2?1:-1
    const px=x+(20+i*(landing?10:8)+t*(9+9*Math.cos(7*i)))*dir
    const py=y-25+21*Math.sin(i*4)-t*(4+i*1.6)+t*t*1.5
    const w=(11-t*.8)*(.65+.35*Math.sin(13*i))
    return polygon(i%3?amber:cream,px,py,px+dir*w*.7,py-w,px+dir*w*2,py-w*1.5,px+dir*w*1.1,py-w*.25)
  }).filter(item=>item.points[0][1]<=y),true)
}

export function ravineDemo() {
  const p=createProject('Across the Ravine',1280,720,48,24,'#ffbf77')
  Object.assign(p.palette[7],{name:'Fox coat',color:fur})
  p.camera.keys={1:pose(-191),10:pose(-176,0,'curve',-88),36:pose(196),48:pose(225)}
  const [dust,animal,rocks,woods,peaks,sky]=p.layers=['Dust','Fox','Ledges','Pines','Gorge','Sky'].map(layer)
  dust.cels={1:blank(),12:spray(12),14:spray(14),16:spray(16),18:spray(18),20:blank(),
    35:spray(35),36:spray(36),38:spray(38),40:spray(40),42:spray(42),44:blank()}
  animal.cels=Object.fromEntries(poses.map(data=>[data[0],fox(data)]))
  animal.pivot={x:640,y:492}
  animal.keys={1:pose(-310,8,'hold'),11:pose(-310,8,'linear',-265),35:pose(490,-22,'hold')}
  rocks.cels[1]=ledges()
  woods.cels[1]=pines()
  woods.depth=62
  peaks.cels[1]=gorge()
  peaks.depth=28
  sky.cels[1]=sunset()
  sky.depth=0
  return p
}
