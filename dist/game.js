const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const cos=Math.cos(rotation),sin=Math.sin(rotation)
function rotate(x,y){return {x:x*cos-y*sin,y:y*cos+x*sin}}
let player=start(),running=false,rate=1,planning=false,checkpoint=null
let focus=0,zoom=1,pan={x:0,y:0},view,targets=[],playerPoint,particles=[],endTime=0
let prediction,dirty=true,previous=performance.now(),carry=0,automatic=true
const params={delay:0,heading:0,amount:60}
const fields=[['delay','Wait',600],['heading','Aim',179],['amount','Fuel',100]]
for(const [id,label,max] of fields){
 const row=document.createElement('div')
 row.className='field'
 row.innerHTML='<label for="'+id+'">'+label+'</label><button aria-label="Decrease '+label+'">−</button><input id="'+id+'" type="range" min="0" max="'+max+'"><button aria-label="Increase '+label+'">+</button><output></output>'
 $('inputs').append(row)
 const slider=$(id)
 if(id==='heading')slider.min=-180
 slider.oninput=()=>{params[id]=id==='heading'?(+slider.value+360)%360:+slider.value;dirty=true}
 row.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{
  const n=params[id]+(i?1:-1)
  params[id]=id==='heading'?(n+360)%360:clamp(n,0,+slider.max);dirty=true
 })
}
function preview(){
 let p={...player},coast=[]
 if(planning)for(let i=0;i<params.delay&&!p.end;i++){if(i%4===0)coast.push({...p});advance(p)}
 const launch={...p}
 if(planning&&!p.end)impulse(p,params.heading,params.amount)
 const path=[],near=[null,null,null,null]
 const horizon=planning||checkpoint?1800:350
 for(let i=0;i<=horizon;i++){
  if(i%4===0||p.end){
   path.push({...p})
   for(const j of [2,3]){
    const b=pos(bodies[j],p.t),d=Math.hypot(p.x-b.x,p.y-b.y)
    if((j!==3||p.assist)&&(!near[j]||near[j].d>d))near[j]={...b,d,t:p.t,at:{...p}}
   }
  }
  if(p.end||i===horizon)break
  advance(p)
 }
 return {launch,coast,path,near,last:p}
}
function setPlay(v){
 running=v;previous=performance.now()
 $('play').querySelector('use').setAttribute('href',v?'#pauseIcon':'#playIcon')
 $('play').ariaLabel=v?'Pause':'Play'
}
function setPlan(v){
 setPlay(false);planning=v;$('normal').hidden=v;$('planner').hidden=!v
 params.delay=0;params.amount=Math.min(60,player.fuel);params.heading=0
 $('amount').max=player.fuel
 dirty=true
}
function home(){
 zoom=1;focus=0;automatic=true;pan={x:0,y:0};$('frame').querySelector('span').textContent='System';dirty=true
}
function reset(){
 player=start();checkpoint=null;particles=[];endTime=0;carry=0
 setPlan(false);home();rate=1;updateRates()
}
function restore(){
 player={...checkpoint};particles=[];endTime=0;carry=0
 setPlan(true);home()
}
function update(){
 prediction=preview()
 const {launch,last,near}=prediction
 $('time').textContent='T + '+launch.t.toFixed(2)+' s'
 $('fuelText').textContent='Fuel  '+player.fuel+'%'+(planning?' → '+(player.fuel-params.amount)+'%':'')
 $('fill').style.width=(player.fuel-(planning?params.amount:0))+'%'
 $('cost').style.width=(planning?params.amount:0)+'%'
 $('one').classList.toggle('done',player.assist)
 $('two').classList.toggle('done',player.end==='win')
 $('one').textContent=player.assist?'Vela assist':player.inside?'Passing Vela':'Ride Vela’s pull'
 $('plan').disabled=player.fuel===0
 if(planning){
  for(const [id] of fields){
   $(id).value=id==='heading'&&params[id]>=180?params[id]-360:params[id]
   $(id).parentNode.lastChild.textContent=id==='delay'?(params.delay*dt).toFixed(2)+' s':params[id]+(id==='heading'?'°':'%')
  }
  $('fire').disabled=!!launch.end||!params.amount
  let msg=last.end==='win'?'✓  Vela assist  ·  Lyra reached':last.end&&last.end!=='lost'?'Collision with '+last.end:
   last.assist&&near[3]?'Vela assist  ·  Miss Lyra by '+Math.max(1,Math.ceil(near[3].d-arrival)):
   near[2]?.d<range?'Flyby without a boost':'Miss Vela by '+Math.ceil(near[2].d-range)
  if(last.end==='lost')msg=last.assist?'Vela assist  ·  Leaves system':'Leaves the system'
  if(launch.end)msg='Journey ends before burn'
  $('forecast').textContent=msg
  $('forecast').style.color=last.end==='win'?'#9ff6db':'#f3c59a'
 }
 dirty=false
}
function burst(p,a,impact=false){
 for(let i=0;i<(impact?170:85);i++){
  let theta=a+(Math.random()-.5)*(impact?TAU:.56),v=(impact?15:31)*(Math.random()+.2)
  particles.push({x:p.x,y:p.y,vx:(impact?0:p.vx*rate)+v*Math.cos(theta),vy:(impact?0:p.vy*rate)+v*Math.sin(theta),life:1,decay:.35+Math.random()*.6,r:.4+Math.random()*1.45})
 }
}
$('fire').onclick=()=>{
 if(dirty)update()
 if(prediction.launch.end||!params.amount)return
 checkpoint={...player};player={...prediction.launch}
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
function modal(title,content,action,fn){
 const resume=running
 setPlay(false)
 $('info').innerHTML='<h2>'+title+'</h2>'+content
 $('close').textContent=action
 $('close').onclick=()=>{$('modal').close();fn?fn():setPlay(resume)}
 $('modal').oncancel=e=>{e.preventDefault();$('close').click()}
 $('modal').showModal()
}
$('help').onclick=()=>modal('The Slingshot',`<p>You’re the mint sphere orbiting Nara. Pass through Vela’s amber circle and leave with a gravity boost. Then enter Lyra’s blue circle.</p>
<p><b>Plan burn</b> pauses time. Scrub Wait to move to a future launch point. Drag your sphere backwards, or adjust Aim and Fuel. Aim is the direction of recoil, clockwise from up. Use − and + for fine control.</p>
<p>The mint curve forecasts 36 seconds. Dotted circles show future encounters. Launch skips the wait and ejects mass. You can burn again with the fuel left.</p>
<p>Pinch to zoom. Drag space to pan. Tap a body to see paths relative to it. The crosshair restores the system view.</p>
<details><summary>Timing hint</summary><p>From the start, try a wait of about five seconds. Aim nearly straight up with most of your fuel. Look for an amber flyby on Vela’s trailing side.</p>
<details><summary>Show one solution</summary><p>Restart, then plan a burn with Wait 5.20 s, Aim 0°, Fuel 88%. Launch and coast.</p></details></details>`,'Continue')
$('restart').onclick=()=>{
 if(!player.t&&!planning&&automatic)return reset()
 modal('Restart orbit?',(checkpoint?'<button id="undo">Undo last burn</button>':'')+'<button id="again">Restart level</button>','Keep playing')
 $('again').onclick=()=>{$('modal').close();reset()}
 if(checkpoint)$('undo').onclick=()=>{$('modal').close();restore()}
}
function finish(){
 document.querySelector('main').inert=false;document.querySelector('header').inert=false
 const win=player.end==='win'
 modal(win?'Lyra reached':player.end==='lost'?'Left the system':'Impact on '+player.end,
 win?'<p>Vela’s gravity carried you to Lyra in '+player.t.toFixed(2)+' s with '+player.fuel+'% fuel remaining.</p>':
 '<p>Try a different launch time or adjust the burn. The + and − controls move time in steps of 0.02 seconds.</p>',
 win||!checkpoint?'Restart level':'Retry last burn',win||!checkpoint?reset:restore)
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
function camera(){
 let top=document.querySelector('header').getBoundingClientRect().bottom+14
 let bottom=document.querySelector('main').getBoundingClientRect().top-10,right=W
 if(W>H&&H<=570){bottom=H-8;right=W-315}
 const h=Math.max(100,bottom-top),launch=prediction.launch
 let points=bodies.map(b=>relative({...pos(b,launch.t),t:launch.t}))
 points.push(relative(launch))
 // Keep the scale fixed as the user turns or varies the impulse.
 if(planning){
  const at=launch.t+20
  points.push(relative({...pos(bodies[3],at),t:at}))
 }
 const xs=points.map(v=>v.x),ys=points.map(v=>v.y)
 let left=Math.min(...xs),up=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-up
 let base=Math.min((right-72)/(width+42),(h-48)/(height+50),1.65)
 if(!automatic&&view)base=view.base
 let s=base*zoom
 const x=right/2+pan.x-(automatic?s*(left+width/2):0),y=top+h/2+pan.y-(automatic?s*(up+height/2):0)
 view={x,y,s,base,cx:right/2,cy:top+h/2}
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
  if((planning||checkpoint)&&near[i]&&near[i].d<130){
   const f=screen(near[i]);circle(f.x,f.y,r,col+'aa',1.3,[1,4])
   circle(f.x,f.y,bodies[i].size*s,col+'aa',1)
   const meet=screen(near[i].at)
   line([f,meet],col+'88',1,[2,3])
   dot(ctx,meet.x,meet.y,2.7,col)
  }
 }
 line([...coast,launch].map(screen),'#ffffff9a',1,[3,4])
 line(path.map(screen),mint+(planning?'cc':'78'),planning?1.6:1.1)
 if(last.end&&last.end!=='lost'){
  const q=screen(last);circle(q.x,q.y,5,last.end==='win'?mint:'#fa825e',2)
 }
 targets.forEach(({x,y,r},i)=>{
  world(i,x,y,r,t)
  if(focus===i&&focus)circle(x,y,r+5,'#ffffffaa')
 })
 for(const p of particles){
  const q=screen({...p,t})
  ctx.globalAlpha=p.life;dot(ctx,q.x,q.y,p.r,'#ffcb94')
 }
 ctx.globalAlpha=1
 const q=playerPoint=screen(launch),r=Math.max(5,2*s)
 if(planning&&params.amount){
  const a=params.heading*Math.PI/180,d=18+params.amount*.66
  let to={x:q.x-Math.sin(a)*d,y:q.y+Math.cos(a)*d}
  line([q,to],amber,1.5,[4,3]);circle(to.x,to.y,5,amber,1.5)
 }
 if(!player.end||player.end==='win'){
  world(4,q.x,q.y,r,t)
  circle(q.x,q.y,r+3,'#9bffda44')
  ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(q.x,q.y,r+3,-Math.PI/2,TAU*(player.fuel-(planning?params.amount:0))/100-Math.PI/2);ctx.stroke()
 }
 ctx.font='500 11px system-ui';ctx.textAlign='center';ctx.shadowColor='#020815';ctx.shadowBlur=5
 targets.forEach(({x,y,r},i)=>{
  let dy=i===1&&q.y>y?-r-11:r+18
  if(i===0)dy=-r-12
  if(Math.hypot(q.x-x,q.y-y-dy)<27)dy=dy<0?r+18:-r-12
  if(i===1&&planning&&s<.65)return
  ctx.fillStyle=['#ecd3ae','#cebee6',amber,blue][i]
  ctx.fillText(bodies[i].name.toUpperCase().split('').join(' '),x,y+dy)
 })
 if(player.assist&&player.assistAt!==undefined&&t-player.assistAt<2){
  const progress=(t-player.assistAt)*.5
  ctx.globalAlpha=1-progress
  circle(q.x,q.y,10+progress*34,amber,1.4)
  ctx.globalAlpha=1
 }
 if(!player.t&&!planning&&automatic){
  const a=q.x+30,b=q.y+10
  line([ {x:q.x+11,y:q.y+3},{x:a-7,y:b+4},{x:a+4,y:b+4}],mint+'99',1)
  ctx.fillStyle=mint;ctx.fillText('YOU',a+21,b+8)
 }
 ctx.shadowBlur=0
}
function manual(){
 if(automatic){
  pan={x:view.x-view.cx,y:view.y-view.cy}
  automatic=false
 }
}
function magnify(f,x=view.cx,y=view.cy){
 manual()
 const next=clamp(zoom*f,.4,14),ratio=next/zoom
 pan.x+=(x-view.x)*(1-ratio);pan.y+=(y-view.y)*(1-ratio)
 zoom=next;draw()
}
$('frame').onclick=home
$('plus').onclick=()=>magnify(1.45)
$('minus').onclick=()=>magnify(1/1.45)
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)}
const pointers=new Map()
let drag
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function pair(){
 const [a,b]=pointers.values()
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,dist(a,b))}
}
canvas.onpointerdown=e=>{
 if(player.end)return
 canvas.setPointerCapture(e.pointerId)
 const pt={x:e.clientX,y:e.clientY}
 pointers.set(e.pointerId,pt)
 if(pointers.size===2)drag={type:'pinch',last:pair()}
 if(pointers.size===1){
  const ds=dist(pt,playerPoint)
  const target=targets.map((p,i)=>({i,d:dist(pt,p),r:p.r})).filter(v=>v.d<Math.max(22,v.r)).sort((a,b)=>a.d-b.d)[0]
  drag={type:ds<24&&player.fuel&&(!target||target.d>=ds)?'aim':'pan',target,first:pt,last:pt,moved:false}
 }
}
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId)||!drag)return
 const pt={x:e.clientX,y:e.clientY},last=drag.last
 pointers.set(e.pointerId,pt)
 if(drag.type==='pinch'){
  const p=pair();manual();pan.x+=p.x-last.x;pan.y+=p.y-last.y
  magnify(p.d/last.d,last.x,last.y);drag.last=p;return
 }
 const d=dist(pt,drag.first)
 if(!drag.moved&&d<5)return
 drag.moved=true
 if(drag.type==='aim'){
  if(!planning){
   drag.snap=automatic
   manual()
   const cy=view.cy
   setPlan(true);draw()
   pan.y+=cy-view.cy
  }
  params.heading=(Math.round(Math.atan2(drag.first.x-pt.x,pt.y-drag.first.y)*180/Math.PI)+360)%360
  params.amount=clamp(Math.round((d-6)/1.15),0,player.fuel)
 }else{manual();pan.x+=pt.x-last.x;pan.y+=pt.y-last.y}
 drag.last=pt;dirty=true
}
canvas.onpointerup=canvas.onpointercancel=e=>{
 pointers.delete(e.pointerId)
 if(!drag)return
 if(drag.type==='aim'&&drag.moved&&drag.snap)home()
 if(e.type==='pointerup'&&!drag.moved&&drag.type!=='pinch'){
  if(drag.type==='aim'&&!planning)setPlan(true)
  else if(drag.target){
   focus=drag.target.i;automatic=false;zoom=focus===1?4:focus?2:1;pan={x:0,y:0}
   $('frame').querySelector('span').textContent=bodies[focus].name
   dirty=true
  }
 }
 drag=null
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlay(false)})
function loop(now){
 const elapsed=Math.min(.1,(now-previous)/1000);previous=now
 if(running){
  carry+=elapsed*rate
  while(carry>=dt&&!player.end){advance(player);carry-=dt;dirty=true}
  if(player.end){
   document.querySelector('main').inert=true;document.querySelector('header').inert=true
   setPlay(false);endTime=now+1200
   if(player.end!=='win'&&player.end!=='lost')burst(player,0,true)
  }
 }
 if(endTime&&now>endTime){endTime=0;if(!$('modal').open)finish()}
 if(particles.length&&!planning&&!$('modal').open&&(running||player.end)){
  for(const p of particles){p.x+=p.vx*elapsed;p.y+=p.vy*elapsed;p.life-=p.decay*elapsed}
  particles=particles.filter(p=>p.life>0)
  draw()
 }else if(dirty)draw()
 requestAnimationFrame(loop)
}
draw();requestAnimationFrame(loop)
