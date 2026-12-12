// Inputs are continuous. Round only the displayed values.
const params={delay:0,heading:0,amount:60}
const goal={...params}
const fields={
 delay:{label:'Wait',unit:' s',scale:.035,max:12},
 heading:{label:'Aim',unit:'°',scale:.65,max:360},
 amount:{label:'Fuel',unit:'%',scale:.48,get max(){return player.fuel}}
}
const wheel=$('wheel'),choices=[...document.querySelectorAll('[data-field]')]
let active='delay',scrub=null,tickOffset=0,settling=false
function wrap(n){return (n%360+360)%360}
function target(key,n){
 goal[key]=key==='heading'?wrap(n):clamp(n,0,fields[key].max)
 settling=true
}
function approach(elapsed){
 if(!settling||!planning)return
 const alpha=1-Math.exp(-elapsed/.055)
 settling=false
 for(const key in params){
  let d=goal[key]-params[key]
  if(key==='heading')d=wrap(d+180)-180
  if(Math.abs(d)<.00001){params[key]=goal[key];continue}
  params[key]+=d*alpha
  if(key==='heading')params[key]=wrap(params[key])
  settling=true
 }
 dirty=true
}
function choose(key){
 active=key
 for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.field===key))
 wheel.setAttribute('aria-label',fields[key].label)
 wheel.setAttribute('aria-valuemin',0)
 wheel.setAttribute('aria-valuemax',fields[key].max)
 hint()
 dirty=true
}
function resetWheel(){
 scrub=null;settling=false;Object.assign(goal,params)
 choose('delay')
}
function hint(){
 $('gesture').textContent=active==='delay'&&goal.delay===0?'Slide right to add time · Drag up for precision':'Slide sideways · Drag upward for finer control'
}
function readout(){
 for(const b of choices){
  const k=b.dataset.field,v=k==='delay'&&params[k]>0&&params[k]<.0005?'<0.001':params[k].toFixed(3)
  b.firstElementChild.textContent=(k==='heading'&&v==='360.000'?'0.000':v)+fields[k].unit
 }
 wheel.setAttribute('aria-valuenow',params[active].toFixed(3))
}
function exact(){
 const f=fields[active],key=active
 modal(f.label+' · '+f.unit,'<p>Enter a value between 0 and '+Number(f.max.toFixed(5))+'.</p><input id="exact" inputmode="decimal" aria-label="'+f.label+'"><button id="discard">Cancel</button>','Apply',()=>{
  const text=$('exact').value.trim().replace(',','.')
  if(text&&Number.isFinite(+text)){target(key,+text);hint()}
 })
 const input=$('exact')
 input.value=Number(goal[key].toFixed(6));input.focus();input.select()
 input.onkeydown=e=>{if(e.key==='Enter')$('close').click()}
 $('discard').onclick=()=>$('modal').close()
 $('modal').oncancel=null
}
for(const button of choices)button.onclick=()=>{
 const key=button.dataset.field
 if(active===key)exact()
 else choose(key)
}
// Perturb the chosen variable and measure screen displacement at matching
// flight times. Comparing end points alone fails when one flight hits a body.
function sensitivity(){
 const field=fields[active],eps=field.scale*.002
 const probe={...params}
 probe[active]+=params[active]+eps>field.max?-eps:eps
 const p={...player}
 coastToBurn(p,probe.delay)
 if(p.end)return 1
 impulse(p,probe.heading,probe.amount)
 let travel=0
 for(let i=0;i<prediction.path.length&&!p.end;i++){
  if(i%3===0){
   const a=screen(p),b=screen(prediction.path[i])
   travel=Math.max(travel,Math.hypot(a.x-b.x,a.y-b.y))
  }
  for(let j=0;j<4&&!p.end;j++)advance(p)
 }
 return clamp(.002*1.25/Math.max(.0001,travel),.0001,1)
}
// A fixed curve per drag makes backtracking independent of event rate.
// Keep short corrections precise, then ramp up over a longer sweep.
function waitDistance(pixels,rate){
 const d=Math.abs(pixels),ramp=clamp(d-30,0,80)
 const extra=ramp*ramp/160+Math.max(0,d-110)
 return Math.sign(pixels)*(rate*d+(fields.delay.scale-rate)*extra)
}
wheel.onpointerdown=e=>{
 if(scrub)return
 wheel.setPointerCapture(e.pointerId)
 const gain=sensitivity()
 scrub={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,gain,sample:e.timeStamp,
        startX:e.clientX,waitRate:clamp(fields.delay.scale*gain,.001,.004)}
}
wheel.onpointermove=e=>{
 const g=scrub
 if(!g||e.pointerId!==g.id)return
 const dx=e.clientX-g.x,ms=Math.max(8,e.timeStamp-g.time)
 const height=clamp((g.y-e.clientY-10)/Math.min(190,H*.32),0,1)
 const fine=10**(-3*height)
 if(active==='delay'){
  const from=waitDistance(g.x-g.startX,g.waitRate)
  const to=waitDistance(e.clientX-g.startX,g.waitRate)
  const last=goal.delay
  target('delay',last+(to-from)*fine)
  // Discard overscroll. Reversing by one pixel must move off the stop.
  if(goal.delay===0||goal.delay===fields.delay.max)g.startX=e.clientX
  if(last===goal.delay){
   g.x=e.clientX;g.time=e.timeStamp
   $('gesture').textContent=last===0?'Slide right to add time':'Slide left to reduce time'
   return
  }
 }else{
  if(e.timeStamp-g.sample>30){
   const next=sensitivity()
   g.gain=Math.min(next,g.gain*1.35)
   g.sample=e.timeStamp
  }
  // A deliberate sweep can cross a highly sensitive region. Small
  // movements retain the measured precision, even at high refresh rates.
  const sweep=clamp((Math.abs(dx)/ms-.2)/.52,0,1)**2*(1-height)**3
  const gain=fine*(g.gain+(1-g.gain)*sweep)
  target(active,goal[active]+dx*fields[active].scale*gain)
 }
 tickOffset=(tickOffset+dx)%45
 $('ticks').style.backgroundPosition='calc(50% + '+tickOffset+'px) center'
 $('gesture').textContent=height>.02?'Fine control · 1/'+Math.round(1/fine)+' speed':'Drag upward for finer control'
 g.x=e.clientX;g.time=e.timeStamp
}
wheel.onlostpointercapture=wheel.onpointercancel=wheel.onpointerup=e=>{
 if(scrub?.id===e.pointerId){scrub=null;hint()}
}
wheel.onkeydown=e=>{
 if(e.key==='Enter'){exact();return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 target(active,goal[active]+(e.shiftKey ? .1 : .001)*(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1))
}
