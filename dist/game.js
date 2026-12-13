const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const cos=Math.cos(rotation),sin=Math.sin(rotation)
function rotate(x,y){return {x:x*cos-y*sin,y:y*cos+x*sin}}
let player=start(),running=false,rate=1,planning=false,checkpoint=null
let focus=0,zoom=1,pan={x:0,y:0},view,targets=[],playerPoint,particles=[],ending=null
let chain=0,lastTap=-Infinity,extended=false
let prediction,dirty=true,previous=performance.now(),carry=0,automatic=true
function preview(){
 let p={...player},coast=[]
 if(planning)coastToBurn(p,params.delay,coast)
 const launch={...p}
 if(planning&&!p.end)impulse(p,params.heading,params.amount)
 let captured=false,gateMeet=null
 const path=[],near=[null,null,null,null]
 const horizon=planning||extended||p.assist?(level===2&&!p.approach?3800:1800):350
 for(let i=0;i<=horizon;i++){
  if(i%4===0||p.end){
   path.push({...p})
   if(unlocked(p)){
    captured=true
    const g=gate(p.t),d=Math.hypot(p.x-g.x,p.y-g.y)
    if(!gateMeet||d<gateMeet.d)gateMeet={...g,d,at:{...p}}
   }
   for(const j of [2,3]){
    const b=pos(bodies[j],p.t),d=Math.hypot(p.x-b.x,p.y-b.y)
    if((j!==3||p.assist)&&(!near[j]||near[j].d>d))near[j]={...b,d,t:p.t,at:{...p}}
   }
  }
  if(p.end||i===horizon)break
  advance(p)
 }
 return {launch,coast,path,near,last:p,planning,captured,gateMeet}
}
function setPlay(v){
 running=v;previous=performance.now()
 $('play').querySelector('use').setAttribute('href',v?'#pauseIcon':'#playIcon')
 $('play').ariaLabel=v?'Pause':'Play'
}
function setPlan(v){
 cancelGesture()
 setPlay(false);planning=v;syncDock()
 lastTap=-Infinity
 clearTimeout(costTimer)
 $('spent').style.opacity=0
 params.delay=params.amount=params.heading=0
 $('forecast').hidden=!v;document.querySelector('.route').style.visibility=v?'hidden':''
 fadeStart=Infinity;resetWheel()
 dirty=true
}
function home(){
 view=null;zoom=1;focus=0;automatic=true;pan={x:0,y:0};showFrame();dirty=true
}
function reset(){
 player=start();checkpoint=null;extended=false;particles=[];ending=null;carry=0
 setPlan(false);home();rate=1;updateRates()
}
function restore(){
 player={...checkpoint};particles=[];ending=null;carry=0
 setPlan(true);home()
}
function update(){
 const old=prediction
 prediction=preview()
 if(planning&&old?.planning&&view)softenTail(old)
 const {launch,last,near}=prediction
 $('time').textContent='T + '+launch.t.toFixed(2)+' s'
 $('fuelText').textContent='Fuel  '+Number(player.fuel.toFixed(3))+'%'
 $('fill').style.width=(player.fuel-(planning?params.amount:0))+'%'
 $('cost').style.width=(planning?params.amount:0)+'%'
 $('one').classList.toggle('done',player.assist)
 const gateOpen=unlocked(player)
 $('two').classList.toggle('done',gateOpen)
 $('three').classList.toggle('done',player.end==='win')
 $('two').textContent=gateOpen?'Gate open':player.arc?'Orbit '+Math.floor(Math.abs(player.arc)*180/Math.PI)+'° / 90°':player.approach?'Brake at Lyra':'Orbit Lyra'
 $('one').textContent=player.assist?'Vela assist':player.inside?'Passing Vela':'Vela assist'
 $('plan').disabled=player.fuel===0
 if(planning){
  readout()
  $('fire').disabled=!!launch.end||!goal.amount
  let msg
  if(launch.end)msg='Wait limit · '+(launch.t-player.t).toFixed(2)+' s'
  else if(last.end==='win')msg='Gate crossing · T + '+last.t.toFixed(2)+' s'
  else if(last.end&&last.end!=='lost')msg=last.end+' contact · T + '+last.t.toFixed(2)+' s'
  else if(prediction.captured)msg='Orbit · Gate distance '+prediction.gateMeet.d.toFixed(1)
  else if(player.approach)msg=last.arc?'Holding orbit':'Flyby · Aim for a closed orbit'
  else if(last.approach)msg='Lyra approach · Closest radius '+Math.round(near[3].d)
  else if(last.assist&&near[3])msg='Vela assist · Lyra distance '+Math.round(near[3].d)
  else msg='Vela distance '+near[2].d.toFixed(1)
  $('forecast').textContent=msg
  $('forecast').style.color=last.end==='win'||prediction.captured||(!player.approach&&last.approach&&last.end!=='Lyra')?'#9ff6db':'#f3c59a'
 }
 dirty=false
}
function burst(p,a,power=1){
 const size=Math.ceil(48+power*35)
 const r=Math.max(2,5/view.s)
 for(let i=0;i<size;i++){
  const u=Math.random(),spread=(Math.random()+Math.random()-1)
  const theta=a+spread*(.09+.38*u)
  const speed=(18+34*power)*Math.max(1,2.4/view.s)*(.15+u)
  particles.push({x:p.x+r*Math.cos(theta),y:p.y+r*Math.sin(theta),
   vx:p.vx+speed*Math.cos(theta),vy:p.vy+speed*Math.sin(theta),
   life:1,decay:(.62+Math.random()*.49)/(.73+power*.27),r:.45+1.12*Math.random()})
 }
}
let costTimer,spent=0
function correct(pt,origin){
 if(planning||player.end||!player.fuel||!playerPoint)return
 const now=performance.now(),gap=now-lastTap
 chain=gap<460?chain+1:0
 if(!chain)checkpoint={...player}
 lastTap=now
 const angle=Math.atan2(pt.y-origin.y,pt.x-origin.x)
 const fuel=tapKick(player,angle*180/Math.PI-90,chain)
 burst(player,angle-rotation,.35*fuel/.1)
 spent=(chain?spent:0)+fuel
 $('spent').textContent='−'+(spent<.005?'<0.01':spent.toFixed(2))+'%'
 $('spent').style.opacity=1
 clearTimeout(costTimer)
 costTimer=setTimeout(()=>$('spent').style.opacity=0,1500)
 dirty=true
}
$('fire').onclick=()=>{
 if(settling){Object.assign(params,goal);settling=false;dirty=true}
 if(dirty)update()
 if(prediction.launch.end||!params.amount)return
 checkpoint={...player};extended=true;player={...prediction.launch}
 particles=[];burst(player,(params.heading+90)*Math.PI/180-rotation)
 impulse(player,params.heading,params.amount)
 carry=0;setPlan(false);setPlay(true)
}
$('cancel').onclick=()=>setPlan(false)
$('plan').onclick=()=>setPlan(true)
$('play').onclick=()=>setPlay(!running)
const speedButtons=[...$('rates').children]
function updateRates(){speedButtons.forEach((b,i)=>b.classList.toggle('on',[.25,1,4][i]===rate))}
speedButtons.forEach((b,i)=>b.onclick=()=>{rate=[.25,1,4][i];updateRates()})
// Help and navigation share the playback dock. Neither covers the map.
let tool='',resume=false,tip=0
const tips=[
 'Gain speed at Vela, then brake into orbit around Lyra. Use ¼× or pause to plan your approach.',
 'Stay in a closed orbit inside the blue circle for 90°, then meet the violet gate.',
 'Tap to eject toward your finger and recoil away. Cost starts at 0.10%. Quick taps add 0.01% up to 0.13%.',
 'Use two fingers to pan or pinch to zoom. Choose a planet by name. The crosshair restores the system.',
 'Plan burn pauses time. Slide the wheel sideways. Drag up as you slide to make finer changes.',
 'Aim · Turn the compass or tap its rim. Mint points out. Amber points in from the exhaust side.',
 'Fuel · Slide up or down anywhere to change mass. Tap the scale to set it directly.',
 'Combined · Pull from your sphere to eject. Drag elsewhere to move the rod. The wheel trims aim.',
 'Switch frames with the planet buttons while planning. Your timing, aim and fuel stay the same.',
 'Transfer hint · Try a closest radius near 30. Brake against your motion near Lyra.',
 'Example · Wait 4.9 s, aim 10°, fuel 38%. Brake near T + 28 s at 326°, 36%.'
]
const farTips={
 0:'Lyra lies beyond fuel range. Coast alongside Nara, then pass behind Vela inside the amber circle.',
 1:'Vela and Lyra have local gravity fields. Nara is a passive marker. Hold a quarter orbit to open the exit.',
 6:'Aim is recoil clockwise from up. The mint path predicts up to 76 seconds on the long transfer.',
 9:'Start with 70% fuel and 234°. Adjust Wait until the closest Lyra radius is near 26. Save fuel to brake.',
 10:'Example · Wait 3 s, aim 234°, fuel 70%. Brake at T + 63.5 s with 14° and 20%.'
}
function showTip(i){
 tip=i
 $('tip').textContent=(level===2&&farTips[i])||tips[i]
 $('page').textContent=(i+1)+' / '+tips.length
 $('prev').disabled=i===0
 $('next').disabled=i===tips.length-1
}
function syncDock(){
 document.querySelector('.hud').style.visibility=player.end?'hidden':''
 const actions=tool==='actions'||!!player.end
 $('tips').hidden=tool!=='tips'
 $('help').setAttribute('aria-pressed',String(tool==='tips'))
 $('normal').hidden=tool==='tips'||(planning&&!tool)
 $('planner').hidden=!planning||!!tool
 $('playback').hidden=actions
 $('actions').hidden=!actions
 $('back').hidden=!!player.end
 $('undo').hidden=!checkpoint||player.end==='win'
 $('undo').textContent=player.end?'Retry burn':'Undo burn'
 $('again').textContent=player.end==='win'?'Replay':'Restart'
 $('nextLevel').hidden=player.end!=='win'||level!==1
 $('again').classList.toggle('secondary',!$('nextLevel').hidden)
}
function selectTool(name){
 cancelGesture()
 if(!tool)resume=running
 tool=tool===name?'':name
 setPlay(!tool&&resume&&!player.end&&!planning)
 if(tool==='tips')showTip(0)
 syncDock()
}
$('prev').onclick=()=>showTip(tip-1)
$('next').onclick=()=>showTip(tip+1)
$('help').onclick=()=>selectTool('tips')
$('close').onclick=$('back').onclick=()=>selectTool('')
$('restart').onclick=()=>{
 if(player.end){tool='';reset();return}
 selectTool('actions')
}
$('again').onclick=()=>{tool='';reset()}
$('undo').onclick=()=>{tool='';restore()}
function loadLevel(){
 const next=location.hash==='#2'?2:1
 if(next!==level){
  selectLevel(next);tool='';reset()
 }
 $('title').textContent=level===2?'Far Tide':'The Slingshot'
 document.title=$('title').textContent+' · Orbit'
 for(const [i,id] of ['first','second'].entries()){
  if(i+1===level)$(id).setAttribute('aria-current','page')
  else $(id).removeAttribute('aria-current')
 }
}
$('nextLevel').onclick=()=>{location.hash='2'}
addEventListener('hashchange',loadLevel)
function finish(){
 setPlay(false)
 particles=[]
 ending={age:0,delay:0}
 syncDock()
 // Bring an off-screen event into view before the effect starts.
 if(!view)camera()
 const q=screen(player)
 const bottom=document.querySelector('main').getBoundingClientRect().top
 if(q.x<40||q.x>2*view.cx-40||q.y<110||q.y>bottom-30){
  ending.delay=.55
  ending.dx=view.cx-q.x
  ending.dy=view.cy-q.y
  ending.x=view.x
  ending.y=view.y
 }
}
function resize(){
 W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio,2.5)
 canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)
 dirty=true;view=null
}
onresize=resize;resize()
function relative(p){
 const origin=pos(bodies[focus],p.t)
 return rotate(p.x-origin.x,p.y-origin.y)
}
function screen(p){
 const v=relative(p)
 return {x:view.x+v.x*view.s,y:view.y+v.y*view.s}
}
let mapArea
function camera(){
 // Freeze the last rendered framing on pause, including any camera easing.
 if(view&&player.end){
  if(ending?.delay){
   const k=Math.min(1,ending.age/ending.delay)
   const mix=k*k*(3-2*k)
   view.x=ending.x+ending.dx*mix;view.y=ending.y+ending.dy*mix
  }
  return
 }
 if(view&&automatic&&!running)return
 let top=document.querySelector('header').getBoundingClientRect().bottom+14
 let bottom=document.querySelector('main').getBoundingClientRect().top-10,right=W
 if(W>H&&H<=570){bottom=H-8;right=W-315}
 const h=Math.max(100,bottom-top),launch=player
 mapArea={x:right/2,y:top+h/2,w:right,h}
 let points=bodies.map(b=>relative({...pos(b,launch.t),t:launch.t}))
 points.push(relative(launch))
 // Reserve room for Lyra’s motion through a transfer, even before planning.
 // The camera depends on live time only, never on a proposed burn.
 if(level===2&&!launch.approach&&automatic){
  // Include the outward arc of the transfer in the initial view.
  points.push({x:-162,y:-415},{x:360,y:430})
 }
 for(let i=1;i<=6;i++){
  const t=launch.t+i*4
  points.push(relative({...pos(bodies[3],t),t}))
 }
 const xs=points.map(v=>v.x),ys=points.map(v=>v.y)
 let left=Math.min(...xs),up=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-up
 let base=Math.min((right-72)/(width+42),(h-48)/(height+50),1.65)
 if(!automatic&&view)base=view.base
 let s=base*zoom
 const x=right/2+pan.x-(automatic?s*(left+width/2):0),y=top+h/2+pan.y-(automatic?s*(up+height/2):0)
 const now=performance.now()
 if(view&&automatic){
  const k=1-Math.exp(-clamp(now-view.stamp,0,45)/260)
  view.x+=(x-view.x)*k;view.y+=(y-view.y)*k
  view.s+=(s-view.s)*k;view.base=view.s;view.stamp=now
 }else view={x,y,s,base,cx:right/2,cy:top+h/2,stamp:now}
}
const mint='#97ffdc',amber='#ffb178',blue='#89dafa'
function circle(x,y,r,color,w=1,dash=[]){
 ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.setLineDash([])
}
function line(points,color,w,dashes=[]){
 ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dashes);ctx.beginPath()
 points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y))
 ctx.stroke();ctx.setLineDash([])
}
// Hide only the portion that diverges rapidly. Each visible point belongs
// to the actual simulated trajectory, including during the fade back in.
let fadeStart=Infinity,fadeAt=0
function softenTail(old){
 const path=prediction.path
 for(let i=0;i<path.length;i++){
  const a=screen(path[i]),b=old.path[i]&&screen(old.path[i])
  if(!b||Math.hypot(a.x-b.x,a.y-b.y)>12){
   fadeStart=Math.max(0,i*.08-1.6)
   fadeAt=performance.now()
   return
  }
 }
}
function visibility(t){
 if(!planning||fadeStart===Infinity)return 1
 const recovery=clamp((performance.now()-fadeAt)/240,0,1)
 return 1-clamp((t-prediction.launch.t-fadeStart)/1.6,0,1)*(1-recovery)
}
function drawPath(path){
 const points=path.map(screen)
 if(!planning||fadeStart===Infinity){
  line(points,mint+(planning?'cc':'78'),planning?1.6:1.1)
  return
 }
 const start=Math.floor(fadeStart/.08)
 if(start>0)line(points.slice(0,start+1),mint+'cc',1.6)
 for(let i=start;i<points.length-1;i+=2){
  ctx.globalAlpha=visibility(path[i+1].t)
  if(ctx.globalAlpha<.01)break
  line(points.slice(i,i+3),mint+'cc',1.6)
 }
 ctx.globalAlpha=1
}
function draw(){
 if(dirty)update()
 camera()
 const {launch,coast,path,near,last}=prediction,t=launch.t,s=view.s
 const scale=Math.max(W/sky.width,H/sky.height)
 ctx.drawImage(sky,(W-sky.width*scale)/2,(H-sky.height*scale)/2,sky.width*scale,sky.height*scale)
 const center=screen({x:0,y:0,t})
 targets=bodies.map((b,i)=>{
  let pt=screen({...pos(b,t),t})
  if(i&&!focus)circle(center.x,center.y,b.r*s,'#b3cde536',1)
  return {...pt,r:Math.max([12,4,7,6][i],s*b.size)}
 })
 if(focus){
  for(const b of bodies)if(b!==bodies[focus]){
   const samples=[]
   for(let j=0;j<=180;j++){let time=t+j*.08;samples.push(screen({...pos(b,time),t:time}))}
   line(samples,'#bbd5ed52',1)
  }
 }
 for(const i of [2,3]){
  const {x,y}=targets[i],r=(i===2?range:arrival)*s,col=i===2?amber:blue
  dot(ctx,x,y,r,col+'0d');circle(x,y,r,col+'77',1,[3,5])
  if(!player.end&&(planning||checkpoint)&&near[i]&&near[i].d<130&&!(i===3&&player.approach)){
   ctx.globalAlpha=visibility(near[i].t)*clamp((130-near[i].d)/30,0,1)
   const f=screen(near[i]);circle(f.x,f.y,r,col+'aa',1.3,[1,4])
   circle(f.x,f.y,bodies[i].size*s,col+'aa',1)
   const meet=screen(near[i].at)
   line([f,meet],col+'88',1,[2,3])
   dot(ctx,meet.x,meet.y,2.7,col);ctx.globalAlpha=1
  }
 }
 line([...coast,launch].map(screen),'#ffffff9a',1,[3,4])
 drawPath(path)
 if(!player.end&&last.end&&last.end!=='lost'){
  ctx.globalAlpha=visibility(last.t)
  const q=screen(last);circle(q.x,q.y,5,last.end==='win'?mint:'#fa825e',2);ctx.globalAlpha=1
 }
 targets.forEach(({x,y,r},i)=>{
  world(i,x,y,r,t)
  if(focus===i&&focus)circle(x,y,r+5,'#ffffffaa')
 })
 drawGate(t,s,launch)
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 for(const p of particles){
  const q=screen({...p,t})
  ctx.globalAlpha=p.life**1.5
  const color=p.life>.78?'#fff5cd':p.life>.54?'#ffbf6a':'#fa785e'
  glow(ctx,q.x,q.y,p.r*4.4,color+'30')
  dot(ctx,q.x,q.y,p.r*(.45+p.life*.55),color)
 }
 ctx.restore()
 const q=playerPoint=screen(launch),r=Math.max(5,playerRadius*s)
 if(planning&&!tool)drawVector(q,r)
 if(ending)drawEnding(q,r,Math.max(0,ending.age-ending.delay))
 else if(!player.end){
  // Keep the focus halo visible at system zoom, but draw the contacting core to scale.
  if(launch.approach)glow(ctx,q.x,q.y,r*2.6,'#68ffde55')
  world(4,q.x,q.y,launch.approach?Math.max(1.5,playerRadius*s):r,t)
  circle(q.x,q.y,r+3,'#9bffda44')
  ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(q.x,q.y,r+3,-Math.PI/2,TAU*(player.fuel-(planning?params.amount:0))/100-Math.PI/2);ctx.stroke()
 }
 ctx.font='500 11px system-ui';ctx.textAlign='center';ctx.shadowColor='#020815';ctx.shadowBlur=5
 targets.forEach(({x,y,r},i)=>{
  let dy=i===1&&q.y>y?-r-11:r+18
  if(i===0)dy=-r-12
  if(i===3){
   const exit=screen(gate(t))
   if(Math.abs(x-exit.x)<27&&Math.abs(y+dy-exit.y)<15)dy=-r-15
  }
  if(Math.hypot(q.x-x,q.y-y-dy)<27)dy=dy<0?r+18:-r-12
  if(i===1&&planning&&Math.abs(q.x-x)<18)return
  if(planning&&mode==='heading'){
   const dx=Math.abs(x-mapArea.x),dy0=Math.abs(y+dy-mapArea.y)
   const edge=dialRadius()+17
   if((Math.abs(dx-edge)<32&&dy0<15)||(dx<32&&Math.abs(dy0-edge)<15))dy=dy<0?r+18:-r-12
  }
  ctx.fillStyle=['#ecd3ae','#cebee6',amber,blue][i]
  ctx.fillText(bodies[i].name.toUpperCase().split('').join(' '),x,y+dy)
 })
 if(!player.end&&player.assist&&player.assistAt!==undefined&&t-player.assistAt<2){
  const progress=(t-player.assistAt)*.5
  ctx.globalAlpha=1-progress
  circle(q.x,q.y,10+progress*34,amber,1.4)
  ctx.globalAlpha=1
 }
 if(!player.end&&!player.t&&!planning&&automatic&&!checkpoint){
  const a=q.x+30,b=q.y+10
  line([ {x:q.x+11,y:q.y+3},{x:a-7,y:b+4},{x:a+4,y:b+4}],mint+'99',1)
  ctx.fillStyle=mint;ctx.fillText('YOU',a+21,b+8)
 }
 ctx.shadowBlur=0
 if(planning&&!tool)drawInstrument()
}
function manual(){
 if(!view)draw()
 if(automatic){
  pan={x:view.x-view.cx,y:view.y-view.cy}
  automatic=false
 }
}
function magnify(f,x=view.cx,y=view.cy){
 if(player.end)return
 manual()
 const next=clamp(zoom*f,.4,14),ratio=next/zoom
 pan.x+=(x-view.x)*(1-ratio);pan.y+=(y-view.y)*(1-ratio)
 zoom=next;draw()
}
function centerBody(i){
 if(!view)draw()
 focus=i;automatic=false
 zoom=i===3?Math.max(1,Math.min(W,view.cy*2-240)/(155*view.base)):i===1?4:i?2:1
 pan={x:0,y:0}
 showFrame()
 dirty=true
}
const frames=[...document.querySelectorAll('.frames button')]
function showFrame(){
 frames.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===focus)))
}
frames.forEach((button,i)=>button.onclick=()=>{
 cancelGesture()
 if(i)centerBody(i)
 else home()
})
$('plus').onclick=()=>magnify(1.45)
$('minus').onclick=()=>magnify(1/1.45)
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)}
const tapLimit=450
const pointers=new Map()
canvas.oncontextmenu=e=>e.preventDefault()
function cancelGesture(){
 pointers.clear()
 drag=null
}
let drag
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function pair(){
 const [a,b]=pointers.values()
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,dist(a,b))}
}
canvas.onpointerdown=e=>{
 if(player.end||tool||e.button!==0)return
 canvas.setPointerCapture(e.pointerId)
 const pt={x:e.clientX,y:e.clientY}
 pointers.set(e.pointerId,pt)
 if(pointers.size===2){
  // The first finger can move before the second lands. Discard any
  // accidental instrument edits from that same contact.
  if(drag?.before&&drag.moved){
   Object.assign(goal,drag.before)
   settling=true
  }
  drag={type:'pinch',last:pair()}
 }
 if(pointers.size===1){
  const type=planning?mode:'flight'
  const threshold=type==='flight'?12:3
  drag={type,first:pt,last:pt,moved:false,threshold,origin:{...playerPoint},start:e.timeStamp,
   before:planning?{...goal}:null}
  const onPlayer=dist(pt,playerPoint)<24
  if(type==='combined')drag.vector=onPlayer?{x:0,y:0}:ejection(goal)
  if(type==='heading')drag.onDial=dist(pt,mapArea)>dialRadius()*.5
 }
}
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId)||!drag)return
 const pt={x:e.clientX,y:e.clientY},last=drag.last
 pointers.set(e.pointerId,pt)
 if(drag.type==='pinch'){
  if(pointers.size!==2)return
  const p=pair();manual()
  const ratio=clamp(zoom*p.d/last.d,.4,14)/zoom
  pan.x+=p.x-last.x+(last.x-view.x)*(1-ratio)
  pan.y+=p.y-last.y+(last.y-view.y)*(1-ratio)
  zoom*=ratio;draw();drag.last=p;return
 }
 const d=dist(pt,drag.first)
 if(!drag.moved&&d<drag.threshold)return
 drag.moved=true
 if(drag.type==='flight'||drag.type==='delay')return
 if(drag.type==='combined'){
  const v=drag.vector
  v.x+=pt.x-last.x;v.y+=pt.y-last.y
  const length=Math.hypot(v.x,v.y),limit=rodLength()
  if(length>limit){v.x*=limit/length;v.y*=limit/length}
  if(length>1){
   const angle=Math.atan2(-v.x,v.y)*180/Math.PI
   if(!params.amount)params.heading=wrap(angle)
   target('heading',angle)
  }
  target('amount',length>1?length/limit*player.fuel:0)
 }else if(drag.type==='heading'){
  const radius=dialRadius()
  if(drag.onDial){
   if(Math.min(dist(last,mapArea),dist(pt,mapArea))>radius*.3){
    const delta=wrap(bearing(pt)-bearing(last)+180)-180
    target('heading',goal.heading+delta)
   }
  }else target('heading',goal.heading+(pt.x-last.x)*.1)
 }else if(drag.type==='amount'){
  target('amount',goal.amount+(last.y-pt.y)*player.fuel/fuelHeight())
 }
 drag.last=pt;dirty=true
}
canvas.onpointerup=canvas.onpointercancel=e=>{
 if(!pointers.delete(e.pointerId)||!drag)return
 const g=drag
 if(g.type==='pinch'){
  if(pointers.size===2)g.last=pair()
  if(!pointers.size)drag=null
  return
 }
 drag=null
 if(e.type!=='pointerup'||g.moved||e.timeStamp-g.start>=tapLimit||
    dist(g.first,{x:e.clientX,y:e.clientY})>=g.threshold)return
 if(g.type==='heading'&&Math.abs(dist(g.first,mapArea)-dialRadius())<21){
  target('heading',bearing(g.first))
 }else if(g.type==='amount'&&Math.abs(g.first.x-fuelX())<23){
  target('amount',player.fuel*(.5+(mapArea.y-g.first.y)/fuelHeight()))
 }else if(g.type==='flight'&&dist(g.first,g.origin)>2)correct(g.first,g.origin)
}
canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancelGesture()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelGesture();setPlay(false)}})
function loop(now){
 const elapsed=Math.min(.1,(now-previous)/1000);previous=now
 approach(elapsed)
 if(running){
  carry+=elapsed*rate
  while(carry>=dt&&!player.end){
   advance(player);carry-=dt;dirty=true
  }
  if(player.end)finish()
 }
 if(ending&&ending.age<ending.delay+3){
  ending.age+=elapsed;draw()
 }else if(particles.length&&!planning&&!tool){
  for(const p of particles){const drift=running?rate:0
   p.x+=(p.vx-player.vx+player.vx*drift)*elapsed
   p.y+=(p.vy-player.vy+player.vy*drift)*elapsed
   p.life-=p.decay*elapsed}
  particles=particles.filter(p=>p.life>0)
  draw()
 }else if(dirty||planning&&fadeStart!==Infinity){
  if(now-fadeAt>=240)fadeStart=Infinity
  draw()
 }
 requestAnimationFrame(loop)
}
addEventListener('DOMContentLoaded',()=>{loadLevel();draw();requestAnimationFrame(loop)})
