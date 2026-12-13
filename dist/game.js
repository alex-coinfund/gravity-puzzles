const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const cos=Math.cos(rotation),sin=Math.sin(rotation)
function rotate(x,y){return {x:x*cos-y*sin,y:y*cos+x*sin}}
let level,current,sim,bodies,mission,targetIndex,assistIndex
let player,running=false,rate=1,planning=false,checkpoint=null
let focus=-1,zoom=1,pan={x:0,y:0},view,targets=[],playerPoint,particles=[],ending=null
let chain=0,lastTap=-Infinity,extended=false
let prediction,dirty=true,previous=performance.now(),carry=0,automatic=true
function availableFuel(){
 return planning&&prediction?.planning?prediction.launch.fuel:player.fuel
}
function preview(){
 let p={...player},coast=[]
 if(planning)sim.coastToBurn(p,params.delay,coast)
 const launch={...p}
 if(planning&&!p.end&&params.amount<=p.fuel)sim.impulse(p,params.heading,params.amount)
 let captured=false,gateMeet=null
 const path=[],near=[]
 const seekingFuel=sim.pickups.length&&!launch.collected[0]
 const seconds=seekingFuel?12:p.approach?36:(current.previewSeconds??36)
 const horizon=planning||extended||p.assist?Math.ceil(seconds/dt):350
 for(let i=0;i<=horizon;i++){
  if(i%4===0||p.end){
   path.push({...p})
   if(mission.gate&&sim.unlocked(p)){
    captured=true
    const g=sim.gate(p.t,p),d=Math.hypot(p.x-g.x,p.y-g.y)
    if(!gateMeet||d<gateMeet.d)gateMeet={...g,d,at:{...p}}
   }
   for(const j of sim.zones){
    const b=sim.pos(bodies[j],p.t,p),d=Math.hypot(p.x-b.x,p.y-b.y)
    if(!near[j]||near[j].d>d)near[j]={...b,d,t:p.t,moving:p.moving,at:{...p}}
   }
  }
  if(p.end||i===horizon)break
  sim.advance(p)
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
 view=null;zoom=1;focus=-1;automatic=true;pan={x:0,y:0};showFrame();dirty=true
}
function reset(){
 player=sim.start();checkpoint=null;extended=false;particles=[];ending=null;carry=0
 setPlan(false);home();rate=1;updateRates()
}
function restore(){
 player=sim.restoreCheckpoint(checkpoint,player);particles=[];ending=null;carry=0
 setPlan(true);home()
}
function update(){
 const old=prediction
 prediction=preview()
 if(planning&&old?.planning&&view)softenTail(old)
 const {launch,last,near}=prediction
 $('time').textContent='T + '+launch.t.toFixed(2)+' s'
 $('fuelText').textContent='Fuel  '+Number(player.fuel.toFixed(3))+'%'
 if(!player.fuel&&!player.t&&last.lastPickup)$('fuelText').textContent='Coast for fuel'
 $('fill').style.width=Math.max(0,launch.fuel-(planning?params.amount:0))+'%'
 $('cost').style.width=(planning?params.amount:0)+'%'
 const destination=bodies[targetIndex].name,helper=bodies[assistIndex]?.name
 const gateOpen=sim.unlocked(player)
 $('one').classList.toggle('done',player.assist)
 $('two').classList.toggle('done',gateOpen)
 $('three').classList.toggle('done',player.end==='win')
 if(mission.capture){
  const progress=Math.floor(Math.abs(player.arc)*180/Math.PI)
  $('two').textContent=gateOpen?(mission.gate?'Gate open':'In orbit'):player.arc?'Orbit '+progress+'° / '+mission.capture.degrees+'°':(player.approach?'Brake at ':'Orbit ')+destination
 }
 if(helper)$('one').textContent=player.inside&&!player.assist?'Passing '+helper:helper+' assist'
 if(mission.escape){
  const first=sim.pickups[0]
  $('one').textContent=first?first.host.name+' fuel':''
  $('one').classList.toggle('done',!!player.collected[0])
  $('two').textContent=player.inside?(player.captured?'Bound':'Flyby'):helper+' assist'
  $('two').classList.toggle('done',player.assist)
  const status=sim.escapeStatus(player)
  $('three').textContent=player.assist&&status.margin<0?'Need '+(-status.margin).toFixed(1)+' Δv':'Escape'
 }
 $('plan').disabled=!player.fuel&&!sim.pickups.some(item=>!player.collected[item.i])
 if(planning){
  readout()
  $('fire').disabled=!!launch.end||!goal.amount||goal.amount>launch.fuel
  let msg
  if(launch.end)msg='Wait limit · '+(launch.t-player.t).toFixed(2)+' s'
  else if(params.amount>launch.fuel)msg='Wait for fuel · '+(+launch.fuel.toFixed(2))+'% available'
  else if(mission.escape)msg=escapeForecast(launch,last,near)
  else if(last.end==='win')msg=mission.gate?'Gate crossing · T + '+last.t.toFixed(2)+' s':'Orbit complete'
  else if(last.end&&last.end!=='lost')msg=last.end+' contact · T + '+last.t.toFixed(2)+' s'
  else if(prediction.captured&&mission.capture)msg='Orbit · Gate distance '+prediction.gateMeet.d.toFixed(1)
  else if(player.approach&&mission.capture)msg=last.arc?'Holding orbit':'Flyby · Aim for a closed orbit'
  else if(helper&&!last.assist&&!last.approach)msg=helper+' distance '+near[assistIndex].d.toFixed(1)
  else msg=(last.assist?helper+' assist · ':'')+destination+' distance '+Math.round(near[targetIndex].d)
  $('forecast').textContent=msg
  $('forecast').style.color=last.end==='win'||(!launch.collected[0]&&last.collected[0])||(prediction.captured&&mission.capture)||(!player.approach&&last.approach&&last.end!==destination)?'#9ff6db':'#f3c59a'
 }
 dirty=false
}
function escapeForecast(launch,last,near){
 const next=last.collected.find((hit,i)=>hit&&!launch.collected[i])
 if(sim.pickups.length&&!launch.collected[0]){
  const name=sim.pickups[0].host.name
  const hit=last.collected[0]
  if(hit)return name+' fuel · +'+hit.amount+'% at T + '+hit.t.toFixed(2)+' s'
  if(!last.end)return 'Raise your orbit to catch '+name+' fuel'
 }
 if(!launch.fuel&&next)return 'Wait for fuel · +'+next.amount+'% at T + '+next.t.toFixed(2)+' s'
 if(last.end==='win')return 'Escape · T + '+last.t.toFixed(2)+' s'
 if(last.end&&last.end!=='lost')return last.end+' contact · T + '+last.t.toFixed(2)+' s'
 const fuel=next?' · +'+next.amount+'% fuel':''
 if(launch.fuel>player.fuel&&!params.amount)return (+launch.fuel.toFixed(2))+'% fuel at burn · Set aim and fuel'
 if(last.assist){
  const status=sim.escapeStatus(launch.assist?prediction.path[0]:last)
  if(status.margin<0)return 'Assist · Need '+(-status.margin).toFixed(1)+' Δv'+fuel
  return 'Assist · '+(status.outward?'Outbound':'Inbound')+fuel
 }
 if(last.captured)return 'Closed orbit · Aim for a flyby'
 if(assistIndex<0)return 'Reach escape speed'
 return bodies[assistIndex].name+' distance '+near[assistIndex].d.toFixed(1)+fuel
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
 const fuel=sim.tapKick(player,angle*180/Math.PI-90,chain)
 burst(player,angle-rotation,.35*fuel/.1)
 spent=(chain?spent:0)+fuel
 $('spent').style.color=''
 $('spent').textContent='−'+(spent<.005?'<0.01':spent.toFixed(2))+'%'
 $('spent').style.opacity=1
 clearTimeout(costTimer)
 costTimer=setTimeout(()=>$('spent').style.opacity=0,1500)
 dirty=true
}
$('fire').onclick=()=>{
 if(settling){Object.assign(params,goal);settling=false;dirty=true}
 if(dirty)update()
 if(prediction.launch.end||!params.amount||params.amount>prediction.launch.fuel)return
 checkpoint={...player};extended=true;player={...prediction.launch}
 particles=[];burst(player,(params.heading+90)*Math.PI/180-rotation)
 sim.impulse(player,params.heading,params.amount)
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
let tips
const controlTips=[
 'Tap to eject toward your finger and recoil away. Cost starts at 0.10%. Quick taps add 0.01% up to 0.13%.',
 'Use two fingers to pan or pinch to zoom. Choose a planet by name. The crosshair restores the system.',
 'Plan burn pauses time. Slide the wheel sideways. Drag up as you slide to make finer changes.',
 'Aim · Turn the compass or tap its rim. Mint points out. Amber points in from the exhaust side.',
 'Fuel · Slide up or down anywhere to change mass. Tap the scale to set it directly.',
 'Combined · Pull from your sphere to eject. Drag elsewhere to move the rod. The wheel trims aim.',
 'Switch frames with the planet buttons while planning. Your timing, aim and fuel stay the same.',
]
function showTip(i){
 tip=i
 $('tip').textContent=tips[i]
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
 $('nextLevel').hidden=player.end!=='win'||level>=levels.length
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
 const requested=Number(location.hash.slice(1))
 const next=Number.isInteger(requested)&&levels[requested-1]?requested:1
 if(next===level)return
 level=next
 current=levels[level-1]
 sim=createSimulation(current)
 ;({bodies,targetIndex,assistIndex}=sim)
 mission=current.mission
 document.querySelector('.route').classList.toggle('escape',!!mission.escape)
 tips=[...(current.intro||[]),...controlTips,...(current.hints||[])]
 $('title').textContent=current.title
 document.title=current.title+' · Orbit'
 const nav=document.querySelector('nav.eyebrow')
 nav.textContent='LEVEL '
 levels.forEach((entry,i)=>{
  const link=document.createElement('a')
  link.href='#'+(i+1)
  link.textContent=String(i+1).padStart(2,'0')
  link.ariaLabel=entry.title
  if(i+1===level)link.setAttribute('aria-current','page')
  nav.append(link)
 })
 $('one').hidden=!mission.assist
 $('one').nextElementSibling.hidden=!mission.assist
 $('two').hidden=!mission.capture
 $('two').nextElementSibling.hidden=!mission.capture||!mission.gate
 $('three').hidden=!mission.gate
 $('three').textContent=mission.capture?'Exit':'Exit at '+bodies[targetIndex].name
 if(mission.escape){
  $('one').hidden=$('one').nextElementSibling.hidden=!sim.pickups.length
  $('two').hidden=$('two').nextElementSibling.hidden=!mission.assist
  $('three').hidden=false
 }
 buildFrames()
 tool='';reset()
}
$('nextLevel').onclick=()=>{location.hash=String(level+1)}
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
 if(focus<0)return rotate(p.x,p.y)
 const origin=sim.pos(bodies[focus],p.t,p)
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
 let points=bodies.map(b=>relative({...sim.pos(b,launch.t,launch),t:launch.t,moving:launch.moving}))
 points.push(relative(launch))
 if(!launch.approach&&automatic){
  const scale=mission.escape?Math.min(1,h/430):1
  for(const p of current.framing||[])points.push({x:p.x*scale,y:p.y*scale})
 }
 if(automatic&&!bodies[targetIndex].dynamic)for(let i=1;i<=6;i++){
  const t=launch.t+i*4
  const subject=mission.escape&&assistIndex>=0?assistIndex:targetIndex
  points.push(relative({...sim.pos(bodies[subject],t,launch),t}))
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
 targets=bodies.map(b=>{
  const pt=screen({...sim.pos(b,t,launch),t,moving:launch.moving})
  const min={star:12,gas:7,rings:6,rock:4}[b.skin]??4
  return {...pt,r:Math.max(min,s*b.size)}
 })
 for(const b of bodies){
  if(focus<0&&b.orbit&&!b.dynamic){
   const center=targets[b.parent]
   circle(center.x,center.y,b.r*s,'#b3cde536',1)
  }else if((focus>=0||b.dynamic)&&b!==bodies[focus]){
   const samples=[]
   if(b.dynamic||bodies[focus]?.dynamic){
    for(const state of path.slice(0,181))samples.push(screen({...sim.pos(b,state.t,state),t:state.t,moving:state.moving}))
   }else{
    for(let j=0;j<=180;j++){const time=t+j*.08;samples.push(screen({...sim.pos(b,time,launch),t:time}))}
   }
   line(samples,'#bbd5ed52',1)
  }
 }
 if(mission.escape)drawEscape(s)
 for(const i of sim.zones){
  const {x,y}=targets[i],r=(i===assistIndex?mission.assist.radius:sim.arrival)*s,col=i===assistIndex?amber:blue
  dot(ctx,x,y,r,col+'0d');circle(x,y,r,col+'77',1,[3,5])
  if(!player.end&&(planning||checkpoint)&&near[i]&&near[i].d<130&&!(i===targetIndex&&player.approach)){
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
  world(bodies[i].skin,x,y,r,t,bodies[i])
  if(focus===i)circle(x,y,r+5,'#ffffffaa')
 })
 if(mission.gate)drawGate(t,s,launch)
 if(sim.pickups.length)drawFuel(launch,last,s)
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 for(const p of particles){
  const q=screen({...p,t,moving:launch.moving})
  ctx.globalAlpha=p.life**1.5
  const color=p.life>.78?'#fff5cd':p.life>.54?'#ffbf6a':'#fa785e'
  glow(ctx,q.x,q.y,p.r*4.4,color+'30')
  dot(ctx,q.x,q.y,p.r*(.45+p.life*.55),color)
 }
 ctx.restore()
 const q=playerPoint=screen(launch),r=Math.max(5,sim.playerRadius*s)
 if(planning&&!tool)drawVector(q,r)
 if(ending)drawEnding(q,r,Math.max(0,ending.age-ending.delay))
 else if(!player.end){
  // Keep the focus halo visible at system zoom, but draw the contacting core to scale.
  if(launch.approach)glow(ctx,q.x,q.y,r*2.6,'#68ffde55')
  world('player',q.x,q.y,launch.approach?Math.max(1.5,sim.playerRadius*s):r,t)
  circle(q.x,q.y,r+3,'#9bffda44')
  ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(q.x,q.y,r+3,-Math.PI/2,TAU*Math.max(0,launch.fuel-(planning?params.amount:0))/100-Math.PI/2);ctx.stroke()
 }
 ctx.font='500 11px system-ui';ctx.textAlign='center';ctx.shadowColor='#020815';ctx.shadowBlur=5
 targets.forEach(({x,y,r},i)=>{
  let dy=bodies[i].skin==='rock'&&q.y>y?-r-11:r+18
  if(bodies[i].skin==='star')dy=-r-12
  if(sim.pickups.length){
   // Keep the label clear of both the orbiting fuel and the player.
   const orbit=sim.pickups.find(item=>item.host===bodies[i]&&!launch.collected[item.i])
   if(orbit)dy=Math.max(r+18,orbit.radius*s+18)
   if(bodies[i].skin!=='star'&&Math.abs(q.x-x)<32&&Math.abs(q.y-y-dy)<20)dy=-dy
  }
  if(i===targetIndex&&mission.gate){
   const exit=screen(sim.gate(t,launch))
   if(Math.abs(x-exit.x)<27&&Math.abs(y+dy-exit.y)<15)dy=-r-15
  }
  if(!sim.pickups.length&&Math.hypot(q.x-x,q.y-y-dy)<27)dy=dy<0?r+18:-r-12
  if(bodies[i].skin==='rock'&&planning&&Math.abs(q.x-x)<18)return
  if(planning&&mode==='heading'){
   const dx=Math.abs(x-mapArea.x),dy0=Math.abs(y+dy-mapArea.y)
   const edge=dialRadius()+17
   if((Math.abs(dx-edge)<32&&dy0<15)||(dx<32&&Math.abs(dy0-edge)<15))dy=dy<0?r+18:-r-12
  }
  ctx.fillStyle=({star:'#ecd3ae',rock:'#cebee6',gas:amber,rings:blue})[bodies[i].skin]||blue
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
 zoom=i===targetIndex?clamp(Math.min(W,view.cy*2-240)/(3*sim.arrival*view.base),1,14):i===assistIndex?2:4
 pan={x:0,y:0}
 showFrame()
 dirty=true
}
const frames=[]
function buildFrames(){
 const bar=document.querySelector('.frames')
 bar.replaceChildren($('frame'))
 frames.length=0
 frames.push({button:$('frame'),index:-1})
 bodies.forEach((b,index)=>{
  if(!b.start&&!b.orbit&&!b.x&&!b.y)return
  const button=document.createElement('button')
  button.textContent=b.name
  bar.append(button)
  frames.push({button,index})
 })
 frames.forEach(({button,index})=>button.onclick=()=>{
  cancelGesture()
  if(index<0)home()
  else centerBody(index)
 })
}
function showFrame(){
 frames.forEach(({button,index})=>button.setAttribute('aria-pressed',String(index===focus)))
}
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
  target('amount',length>1?length/limit*availableFuel():0)
 }else if(drag.type==='heading'){
  const radius=dialRadius()
  if(drag.onDial){
   if(Math.min(dist(last,mapArea),dist(pt,mapArea))>radius*.3){
    const delta=wrap(bearing(pt)-bearing(last)+180)-180
    target('heading',goal.heading+delta)
   }
  }else target('heading',goal.heading+(pt.x-last.x)*.1)
 }else if(drag.type==='amount'){
  target('amount',goal.amount+(last.y-pt.y)*availableFuel()/fuelHeight())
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
  target('amount',availableFuel()*(.5+(mapArea.y-g.first.y)/fuelHeight()))
 }else if(g.type==='flight'&&dist(g.first,g.origin)>2)correct(g.first,g.origin)
}
canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancelGesture()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelGesture();setPlay(false)}})
function loop(now){
 const elapsed=Math.min(.1,(now-previous)/1000);previous=now
 approach(elapsed)
 if(running){
  carry+=elapsed*rate
  const lastPickup=player.lastPickup
  while(carry>=dt&&!player.end){
   sim.advance(player);carry-=dt;dirty=true
  }
  if(player.lastPickup!==lastPickup){
   $('spent').textContent='+'+(+player.lastPickup.amount.toFixed(2))+'%'
   $('spent').style.color='#ffe297'
   $('spent').style.opacity=1
   clearTimeout(costTimer)
   costTimer=setTimeout(()=>$('spent').style.opacity=0,1700)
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
