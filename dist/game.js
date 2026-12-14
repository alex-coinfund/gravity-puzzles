const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const cos=Math.cos(rotation),sin=Math.sin(rotation)
function rotate(x,y){return {x:x*cos-y*sin,y:y*cos+x*sin}}
let level,current,sim,bodies,mission,targetIndex,assistIndex
let player,running=false,rate=1,planning=false,checkpoint=null
let focus=-1,zoom=1,pan={x:0,y:0},view,targets=[],playerPoint,particles=[],ending=null
let chain=0,lastTap=-Infinity,extended=false
let pending=null
let prediction,dirty=true,previous=performance.now(),carry=0,automatic=true
let tool='',menuResume=false
function fuelUnits(quantity){return formatUnits(quantity*current.player.fuelMass/100)}
function preview(){
 let p={...player},coast=[]
 const delay=planning?params.delay:pending?.remaining??0
 if(delay>0){
  sim.coastToBurn(p,delay,coast)
  if(!coast.length)coast.push({...player})
 }
 const launch={...p}
 params.amount=planning?p.fuel*params.fraction:0
 const burn=planning?params:pending
 if(!p.end&&burn?.amount)sim.impulse(p,burn.heading,Math.min(p.fuel,burn.amount))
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
 if(coast.length){
  coast.push({...launch})
  shadePath(coast)
 }
 shadePath(path)
 return {launch,coast,path,near,last:p,planning,captured,gateMeet}
}
function setPlay(v){
 running=v;previous=performance.now()
 $('play').querySelector('use').setAttribute('href',v?'#pauseIcon':'#playIcon')
 $('play').ariaLabel=v?'Pause and plan a burn':'Resume'
}
function setPlan(v){
 cancelGesture();closeMenus()
 setPlay(false);planning=v
 lastTap=-Infinity
 clearTimeout(costTimer)
 $('spent').style.opacity=0
 resetWheel()
 if(v&&pending){
  // Pausing during a coast reopens the scheduled maneuver for editing.
  const atBurn={...player}
  sim.coastToBurn(atBurn,pending.remaining)
  Object.assign(goal,{delay:pending.remaining,heading:pending.heading,
   fraction:atBurn.fuel?Math.min(1,pending.amount/atBurn.fuel):0})
  Object.assign(params,goal)
  pending=null
 }
 fadeStart=Infinity
 syncDock()
 dirty=true
}
function home(){
 view=null;zoom=1;focus=-1;automatic=true;pan={x:0,y:0};showFrame();dirty=true
}
function reset(){
 pending=null
 player=sim.start();checkpoint=null;extended=false;particles=[];ending=null;carry=0
 setPlan(false);home();setSpeed(0)
}
function restore(){
 pending=null
 player=sim.restoreCheckpoint(checkpoint,player);particles=[];ending=null;carry=0
 setPlan(true);home()
}
function update(){
 const old=prediction
 prediction=preview()
 if(planning&&old?.planning&&view)softenTail(old)
 const {launch,last,near}=prediction
 const destination=bodies[targetIndex].name,helper=bodies[assistIndex]?.name
 updateInstruments(launch)
 $('countdown').hidden=!pending
 if(pending)$('countdown').textContent='Burn in '+pending.remaining.toFixed(2)+' s'
 if(planning){
  let msg
  if(launch.end)msg='Wait limit · '+(launch.t-player.t).toFixed(2)+' s'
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
  if(hit)return name+' fuel · +'+fuelUnits(hit.amount)+' at T + '+hit.t.toFixed(2)+' s'
  if(!last.end)return name+' · '+fuelUnits(launch.fuel)+' fuel available'
 }
 if(!launch.fuel&&next)return 'Wait for fuel · +'+fuelUnits(next.amount)+' at T + '+next.t.toFixed(2)+' s'
 if(last.end==='win')return 'Escape · T + '+last.t.toFixed(2)+' s'
 if(last.end&&last.end!=='lost')return last.end+' contact · T + '+last.t.toFixed(2)+' s'
 const fuel=next?' · +'+fuelUnits(next.amount)+' fuel':''
 if(launch.fuel>player.fuel&&!params.amount)return fuelUnits(launch.fuel)+' fuel at burn'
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
 if(!chain&&!pending)checkpoint={...player}
 lastTap=now
 const angle=Math.atan2(pt.y-origin.y,pt.x-origin.x)
 const fuel=sim.tapKick(player,angle*180/Math.PI-90,chain)
 burst(player,angle-rotation,.35*fuel/.1)
 spent=(chain?spent:0)+fuel
 $('spent').style.color=''
 $('spent').textContent='−'+fuelUnits(spent)
 $('spent').style.opacity=1
 clearTimeout(costTimer)
 costTimer=setTimeout(()=>$('spent').style.opacity=0,1500)
 dirty=true
}
function firePending(){
 const burn=pending
 pending=null
 // A course correction can spend some of the scheduled fuel.
 if(player.end||!player.fuel)return
 burst(player,(burn.heading+90)*Math.PI/180-rotation)
 sim.impulse(player,burn.heading,Math.min(player.fuel,burn.amount))
 dirty=true
}
function advanceFlight(seconds){
 carry+=seconds
 // Match the forecast's full steps and final fractional coast exactly.
 // Keep any time left in this frame for the post-burn trajectory.
 while(!player.end){
  const step=pending?Math.min(dt,pending.remaining):dt
  if(carry+1e-10<step)break
  sim.advance(player,step)
  carry=Math.max(0,carry-step)
  dirty=true
  if(pending){
   pending.remaining-=step
   if(pending.remaining<=1e-10)firePending()
  }
 }
}
$('play').onclick=()=>{
 if(running){setPlan(true);return}
 if(!planning||tool||player.end)return
 if(goal.fraction>0){
  Object.assign(params,goal);settling=false;dirty=true;update()
  if(prediction.launch.end||!params.amount)return
  checkpoint={...player};extended=true
  pending={remaining:params.delay,heading:params.heading,amount:params.amount}
  carry=0
  if(!pending.remaining)firePending()
 }
 setPlan(false);setPlay(true)
}
$('clear').onclick=()=>setPlan(true)
$('undo').onclick=$('retry').onclick=restore
function syncDock(){
 const ended=!!player.end
 $('hud').style.visibility=tool?'hidden':''
 $('readout').hidden=$('delay').hidden=$('amount').hidden=!planning
 $('play').hidden=$('clock').hidden=$('focus').hidden=$('rails').hidden=ended
 $('play').disabled=false
 $('play').classList.remove('burn')
 $('clear').hidden=true
 $('undo').hidden=!planning||!checkpoint
 $('actions').hidden=!ended
 $('retry').hidden=!checkpoint||player.end==='win'
 $('nextLevel').hidden=player.end!=='win'||level>=levels.length
 $('again').textContent=player.end==='win'?'Replay':'Restart'
}
function closeMenus(){
 for(const [button,panel] of [['focus','frames'],['clock','speed']]){
  $(panel).hidden=true;$(button).setAttribute('aria-expanded','false')
 }
}
function toggleMenu(button,panel){
 const open=$(panel).hidden
 closeMenus()
 if(open){$(panel).hidden=false;$(button).setAttribute('aria-expanded','true')}
}
$('focus').onclick=()=>toggleMenu('focus','frames')
function openHome(){
 cancelGesture();closeMenus()
 menuResume=running;setPlay(false)
 tool='menu';$('resume').hidden=!level||!$('brief').hidden
 $('brief').hidden=true;$('menu').hidden=false
 $('hud').style.visibility='hidden'
 dirty=true
}
$('home').onclick=openHome
$('resume').onclick=()=>{
 tool='';$('menu').hidden=true
 setPlay(menuResume);syncDock();dirty=true
}
function chooseLevel(n){
 if(location.hash!=='#'+n)location.hash=String(n)
 else loadLevel()
}
function buildMenu(){
 levels.forEach((entry,i)=>{
  const button=document.createElement('button'),icon=document.createElement('img'),number=document.createElement('small')
  icon.src=worlds[1+i%3].toDataURL();icon.alt=''
  number.textContent=String(i+1).padStart(2,'0')
  button.append(number,icon,entry.title);button.onclick=()=>chooseLevel(i+1)
  $('levels').append(button)
 })
}
function loadLevel(){
 const requested=Number(location.hash.slice(1))
 if(!Number.isInteger(requested)||!levels[requested-1]){openHome();return}
 level=requested
 current=levels[level-1]
 sim=createSimulation(current)
 ;({bodies,targetIndex,assistIndex}=sim)
 mission=current.mission
 document.title=current.title+' · Orbit'
 $('number').textContent='Level '+String(level).padStart(2,'0')
 $('title').textContent=current.title
 $('objective').textContent=current.intro?.join(' ')||'Reach '+bodies[targetIndex].name
 buildFrames()
 tool='brief';$('menu').hidden=true;$('brief').hidden=false
 reset()
}
$('brief').onclick=()=>{
 tool='';$('brief').hidden=true;syncDock();setPlay(true);dirty=true
}
$('restart').onclick=$('again').onclick=loadLevel
$('nextLevel').onclick=()=>chooseLevel(level+1)
addEventListener('hashchange',loadLevel)
function finish(){
 pending=null
 closeMenus();cancelGesture()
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
// Fixed scale across all forecasts: a close encounter farther down the
// path must not recolor the rest of the orbit as the player aims.
function accelerationTint(a){
 const t=a/(a+6)
 const warmth=t*t*(3-2*t)
 const r=Math.round(103+152*warmth)
 const g=Math.round(165+72*(1-(1-t)**3))
 const b=Math.round(255-164*warmth)
 return [r,g,b,.36+.64*(1-(1-t)**2)]
}
function shadePath(path){
 // World velocities keep the colors independent of camera zoom and focus.
 // Smooth neighboring magnitudes, keeping each side of an impulse separate.
 const values=[]
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],seconds=b.t-a.t
  values.push(seconds>1e-9?Math.hypot(b.vx-a.vx,b.vy-a.vy)/seconds:0)
 }
 if(!values.length)return
 const sample=i=>values[clamp(i,0,values.length-1)]
 for(let i=0;i<path.length;i++){
  const a=(sample(i-3)+3*sample(i-2)+5*sample(i-1)+5*sample(i)+3*sample(i+1)+sample(i+2))/18
  path[i].tint=accelerationTint(a)
 }
}
function drawPath(path,dashed=false){
 if(path.length<2)return
 const points=path.map(screen)
 const width=planning||pending?1.7:1.35
 ctx.save()
 ctx.lineJoin='round'
 ctx.lineWidth=width
 if(dashed)ctx.setLineDash([4,4])
 let length=0
 // Short gradients follow the bend of the path. Share the color at each
 // join and carry the dash phase through the entire pre-burn coast.
 for(let i=0;i<path.length-1;){
  const first=points[i]
  let j=i+1
  const dx=points[j].x-first.x,dy=points[j].y-first.y
  while(j+1<path.length&&j-i<12){
   const x=points[j+1].x-points[j].x,y=points[j+1].y-points[j].y
   if(dx*x+dy*y<=Math.abs(dx*y-dy*x))break
   j++
  }
  const last=points[j]
  const gradient=ctx.createLinearGradient(first.x,first.y,last.x,last.y)
  ctx.beginPath()
  ctx.moveTo(first.x,first.y)
  if(dashed)ctx.lineDashOffset=-length
  for(let k=i;k<=j;k++){
   if(k===i||k===j||(k-i)%3===0){
    const [r,g,b,a]=path[k].tint
    gradient.addColorStop((k-i)/(j-i),'rgba('+r+','+g+','+b+','+a*visibility(path[k].t)+')')
   }
   if(k>i){
    const pt=points[k]
    ctx.lineTo(pt.x,pt.y)
    if(dashed)length+=Math.hypot(pt.x-points[k-1].x,pt.y-points[k-1].y)
   }
  }
  ctx.strokeStyle=gradient
  ctx.stroke()
  i=j
 }
 ctx.restore()
}
function draw(){
 if(tool==='menu'){
  const scale=Math.max(W/sky.width,H/sky.height)
  ctx.drawImage(sky,(W-sky.width*scale)/2,(H-sky.height*scale)/2,sky.width*scale,sky.height*scale)
  dirty=false;return
 }
 if(dirty)update()
 camera()
 const {launch,coast,path,near,last}=prediction,t=player.t,s=view.s
 const scale=Math.max(W/sky.width,H/sky.height)
 ctx.drawImage(sky,(W-sky.width*scale)/2,(H-sky.height*scale)/2,sky.width*scale,sky.height*scale)
 targets=bodies.map(b=>{
  const pt=screen({...sim.pos(b,t,player),t,moving:player.moving})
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
 drawPath(coast,true)
 drawPath(path)
 if(!player.end&&last.end&&last.end!=='lost'){
  ctx.globalAlpha=visibility(last.t)
  const q=screen(last);circle(q.x,q.y,5,last.end==='win'?mint:'#fa825e',2);ctx.globalAlpha=1
 }
 targets.forEach(({x,y,r},i)=>{
  world(bodies[i].skin,x,y,r,t,bodies[i])
  if(focus===i)circle(x,y,r+5,'#ffffffaa')
 })
 if(mission.gate)drawGate(t,s,player)
 if(sim.pickups.length)drawFuel(player,last,s)
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 if(!planning)for(const p of particles){
  const q=screen({...p,t,moving:player.moving})
  ctx.globalAlpha=p.life**1.5
  const color=p.life>.78?'#fff5cd':p.life>.54?'#ffbf6a':'#fa785e'
  glow(ctx,q.x,q.y,p.r*4.4,color+'30')
  dot(ctx,q.x,q.y,p.r*(.45+p.life*.55),color)
 }
 ctx.restore()
 const q=playerPoint=screen(player),r=Math.max(5,sim.playerRadius*s)
 if((planning||pending)&&!tool&&!player.end&&!launch.end){
  const marker=screen(launch)
  if(coast.length)circle(marker.x,marker.y,r+4,'#9bdaff',1.5)
  drawVector(marker,r,planning?params:pending)
 }
 if(ending)drawEnding(q,r,Math.max(0,ending.age-ending.delay))
 else if(!player.end){
  // Keep the focus halo visible at system zoom, but draw the contacting core to scale.
  if(player.approach)glow(ctx,q.x,q.y,r*2.6,'#68ffde55')
  world('player',q.x,q.y,player.approach?Math.max(1.5,sim.playerRadius*s):r,t)
  circle(q.x,q.y,r+3,'#9bffda44')
  ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(q.x,q.y,r+3,-Math.PI/2,TAU*player.fuel/100-Math.PI/2);ctx.stroke()
 }
 ctx.font='500 11px system-ui';ctx.textAlign='center';ctx.shadowColor='#020815';ctx.shadowBlur=5
 targets.forEach(({x,y,r},i)=>{
  let dy=bodies[i].skin==='rock'&&q.y>y?-r-11:r+18
  if(bodies[i].skin==='star')dy=-r-12
  if(sim.pickups.length){
   // Keep the label clear of both the orbiting fuel and the player.
   const orbit=sim.pickups.find(item=>item.host===bodies[i]&&!player.collected[item.i])
   if(orbit)dy=Math.max(r+18,orbit.radius*s+18)
   if(bodies[i].skin!=='star'&&Math.abs(q.x-x)<32&&Math.abs(q.y-y-dy)<20)dy=-dy
  }
  if(i===targetIndex&&mission.gate){
   const exit=screen(sim.gate(t,player))
   if(Math.abs(x-exit.x)<27&&Math.abs(y+dy-exit.y)<15)dy=-r-15
  }
  if(!sim.pickups.length&&Math.hypot(q.x-x,q.y-y-dy)<27)dy=dy<0?r+18:-r-12
  if(bodies[i].skin==='rock'&&planning&&Math.abs(q.x-x)<18)return
  if(planning){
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
 if(!player.end&&player.t<1.6&&!planning&&automatic&&!checkpoint){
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
  cancelGesture();closeMenus()
  if(index<0)home()
  else centerBody(index)
 })
}
function showFrame(){
 $('focus').querySelector('span').textContent=focus<0?'System':bodies[focus].name
 frames.forEach(({button,index})=>button.setAttribute('aria-pressed',String(index===focus)))
}
canvas.onwheel=e=>{
 if(tool||player.end)return
 e.preventDefault()
 const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1)
 magnify(Math.exp(-pixels*(e.ctrlKey ? .008 : .0015)),e.clientX,e.clientY)
}
function panBy(dx,dy){
 manual()
 pan.x+=dx;pan.y+=dy
 draw()
}
function mouseAction(pt,forcePan){
 if(forcePan)return 'pan'
 if(!planning)return 'flight'
 const type=instrumentAt(pt)
 return type==='heading'&&dist(pt,mapArea)>dialRadius()+22?'pan':type
}
function cursorAt(e){
 const action=tool||player.end?'':mouseAction({x:e.clientX,y:e.clientY},e.shiftKey)
 canvas.style.cursor=action==='pan'?'grab':action==='flight'||action==='heading'?'crosshair':
  action?'ns-resize':''
}

const tapLimit=450
const pointers=new Map()
canvas.oncontextmenu=e=>e.preventDefault()
function cancelGesture(){
 pointers.clear()
 drag=null;clockDrag=null
 if(canvas.style)canvas.style.cursor=''
}
let drag
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function pair(){
 const [a,b]=pointers.values()
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,dist(a,b))}
}
canvas.onpointerdown=e=>{
 const mouse=e.pointerType==='mouse'
 if(tool||player.end||(!mouse&&e.button!==0))return
 if(mouse&&![0,1,2].includes(e.button))return
 if(mouse)e.preventDefault()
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
  const dismiss=!$('frames').hidden||!$('speed').hidden
  closeMenus()
  const type=dismiss?'dismiss':mouse?mouseAction(pt,e.shiftKey||e.button!==0):planning?instrumentAt(pt):'flight'
  if(type==='pan')canvas.style.cursor='grabbing'
  drag={type,first:pt,last:pt,moved:false,threshold:type==='flight'&&!mouse?12:3,origin:{...playerPoint},start:e.timeStamp,
   before:planning?{...goal}:null}
  if(type==='heading')drag.onDial=dist(pt,mapArea)>dialRadius()*.54
  if(type==='delay'||type==='fraction')beginRail(drag)
 }
}
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId)||!drag){
  if(e.pointerType==='mouse')cursorAt(e)
  return
 }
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
 if(drag.type==='flight'&&e.pointerType==='mouse')drag.type='pan'
 if(drag.type==='pan'){
  canvas.style.cursor='grabbing'
  panBy(pt.x-last.x,pt.y-last.y);drag.last=pt;return
 }
 if(drag.type==='flight'||drag.type==='dismiss')return
 if(drag.type==='heading'){
  if(drag.onDial){
   if(Math.min(dist(last,mapArea),dist(pt,mapArea))>dialRadius()*.25){
    target('heading',goal.heading+wrap(bearing(pt)-bearing(last)+180)-180)
   }
  }else{
   const precision=clamp(Math.abs(pt.y-drag.first.y)/110,0,1)
   target('heading',goal.heading+(pt.x-last.x)*.04*10**(-2*precision))
  }
 }else moveRail(drag,pt)
 drag.last=pt;dirty=true
}
canvas.onpointerup=canvas.onpointercancel=e=>{
 if(!pointers.delete(e.pointerId)||!drag)return
 const g=drag
 if(e.pointerType==='mouse')cursorAt(e)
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
 }else if(g.type==='delay'||g.type==='fraction'){
  target(g.type,railValue(g.first.y,g.box,g.type))
 }else if(g.type==='flight'&&dist(g.first,g.origin)>2)correct(g.first,g.origin)
}
canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancelGesture()}
// Native controls keep their normal Tab and Enter behavior. Space is the
// flight toggle even when a mouse click has left focus on a HUD button.
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey)return
 const key=e.key.toLowerCase()
 if(tool==='menu'){
  if(!e.repeat&&/^[1-9]$/.test(key)&&levels[Number(key)-1])chooseLevel(Number(key))
  if(key==='escape'&&!$('resume').hidden)$('resume').click()
  return
 }
 if(tool==='brief'){
  if(key===' '||key==='enter'){
   e.preventDefault()
   if(!e.repeat)$('brief').click()
  }else if(key==='escape')openHome()
  return
 }
 if(player.end)return
 if(key==='escape'){
  if(e.repeat)return
  if(!$('frames').hidden||!$('speed').hidden)closeMenus()
  else if(planning&&!$('clear').hidden)$('clear').click()
  else openHome()
  return
 }
 if(e.target===$('rate')&&key.startsWith('arrow'))return
 if(key===' '){
  e.preventDefault()
  if(!e.repeat)$('play').click()
  return
 }
 if(drag||clockDrag)return
 if(/^[0-9]$/.test(key)&&frames[Number(key)]){
  if(!e.repeat)frames[Number(key)].button.click()
 }else if(['+','=','-'].includes(key)){
  if(view)magnify(key==='-'?1/1.16:1.16)
 }else if(key==='['||key===']'){
  setSpeed(Math.log2(rate)+(key==='['?-1:1))
 }else if(planning&&['arrowleft','arrowright','arrowdown','arrowup','q','e'].includes(key)){
  const sign=['arrowleft','arrowdown','q'].includes(key)?-1:1
  const fine=e.shiftKey
  if(key==='q'||key==='e')target('delay',goal.delay+sign*(fine ? .001 : .1))
  else if(key==='arrowleft'||key==='arrowright')target('heading',goal.heading+sign*(fine ? .01 : 1))
  else target('fraction',goal.fraction+sign*(fine ? .0001 : .01))
 }else return
 e.preventDefault()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelGesture();if(running)setPlan(true)}})
function loop(now){
 const elapsed=Math.min(.1,(now-previous)/1000);previous=now
 approach(elapsed)
 if(running){
  const lastPickup=player.lastPickup
  advanceFlight(elapsed*rate)
  if(player.lastPickup!==lastPickup){
   $('spent').textContent='+'+fuelUnits(player.lastPickup.amount)
   $('spent').style.color='#ffe297'
   $('spent').style.opacity=1
   clearTimeout(costTimer)
   costTimer=setTimeout(()=>$('spent').style.opacity=0,1700)
  }
  if(player.end)finish()
 }
 if(!tool&&ending&&ending.age<ending.delay+3){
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
addEventListener('DOMContentLoaded',()=>{buildMenu();loadLevel();draw();requestAnimationFrame(loop)})
