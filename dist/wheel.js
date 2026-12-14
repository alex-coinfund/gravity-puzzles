// The two vertical sliders and compass share one continuously eased plan.
// Fuel selection follows changes to the available supply during a wait.
const goal={delay:0,heading:0,fraction:0}
const params={...goal,amount:0}
let settling=false,clockDrag=null
function wrap(n){return (n%360+360)%360}
function resetWheel(){
 goal.delay=goal.heading=goal.fraction=0
 Object.assign(params,goal);params.amount=0;settling=false
}
function ceiling(key){return key==='delay'?12:1}
function target(key,n){
 goal[key]=key==='heading'?wrap(n):clamp(n,0,ceiling(key))
 settling=true
}
function approach(elapsed){
 if(!settling||!planning||tool)return
 const alpha=1-Math.exp(-elapsed/.055)
 settling=false
 for(const key in goal){
  let d=goal[key]-params[key]
  if(key==='heading')d=wrap(d+180)-180
  if(Math.abs(d)<.000001){params[key]=goal[key];continue}
  params[key]+=d*alpha
  if(key==='heading')params[key]=wrap(params[key])
  settling=true
 }
 dirty=true
}
function railValue(y,box,key){
 return ceiling(key)*clamp((box.bottom-y)/box.height,0,1)
}
function rail(key){return $(key==='fraction'?'amount':key)}
function instrumentAt(pt){
 for(const key of ['delay','fraction']){
  const box=rail(key).getBoundingClientRect()
  if(pt.y<box.top-22||pt.y>box.bottom+22)continue
  if(key==='delay'?pt.x<=box.right+24:pt.x>=box.left-22)return key
 }
 return 'heading'
}
function beginRail(g){
 g.box=rail(g.type).getBoundingClientRect()
 const y=g.box.bottom-g.box.height*goal[g.type]/ceiling(g.type)
 g.offset=Math.abs(g.first.y-y)<20?y-g.first.y:0
}
function moveRail(g,pt){
 // A sideways excursion brings the same control into fine adjustment.
 const reach=Math.abs(pt.x-g.first.x)
 const gain=10**(-3*clamp((reach-15)/Math.min(W*.4,165),0,1))
 if(g.fine||gain<1){
  g.fine=true
  target(g.type,goal[g.type]+(g.last.y-pt.y)*gain*ceiling(g.type)/g.box.height)
 }else target(g.type,railValue(pt.y+g.offset,g.box,g.type))
}
function formatUnits(value){
 return String(+value.toFixed(3))
}
function showGauge(id,fraction,text){
 const bar=$(id)
 bar.style.setProperty('--value',(100*fraction)+'%')
 bar.querySelector('output').textContent=text
}
function updateInstruments(launch){
 showGauge('reserve',launch.fuel/100,fuelUnits(launch.fuel))
 if(!planning)return
 showGauge('delay',params.delay/12,formatUnits(params.delay)+' s')
 showGauge('amount',params.fraction,fuelUnits(params.amount))
 $('angle').textContent=wrap(+params.heading.toFixed(3)).toFixed(3)+'°'
 $('angle').setAttribute('aria-valuenow',params.heading)
 $('delay').setAttribute('aria-valuenow',params.delay)
 $('amount').setAttribute('aria-valuemax',fuelUnits(launch.fuel))
 $('amount').setAttribute('aria-valuenow',fuelUnits(params.amount))
 $('amount').setAttribute('aria-valuetext',fuelUnits(params.amount)+' fuel units')
 const burn=goal.fraction>0
 $('play').classList.toggle('burn',burn)
 $('play').disabled=burn&&(!!launch.end||!launch.fuel)
 $('play').ariaLabel=burn?'Fire planned burn':'Resume'
 $('clear').hidden=!(burn||goal.delay||goal.heading)
 $('undo').hidden=!checkpoint||!$('clear').hidden
}
for(const [id,key] of [['angle','heading'],['delay','delay'],['amount','fraction']]){
 $(id).onkeydown=e=>{
  if(!planning||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault()
  const step=(e.shiftKey ? .1 : .001)*(key==='fraction' ? .01 : 1)
  if(e.key==='Home')target(key,0)
  else if(e.key==='End')target(key,key==='heading'?359.999:ceiling(key))
  else target(key,goal[key]+(['ArrowDown','ArrowLeft'].includes(e.key)?-step:step))
 }
}
// Equal distances on the clock represent equal speed ratios.
function speedAt(power){
 const n=clamp(power,-4,3)
 return 2**(Math.abs(n-Math.round(n))<.055?Math.round(n):n)
}
function setSpeed(power){
 rate=speedAt(power)
 const label=({0.0625:'¹⁄₁₆',0.125:'⅛',0.25:'¼',0.5:'½'})[rate]??Number(rate.toFixed(2))
 $('clock').querySelector('span').textContent=label+'×'
 $('rate').value=Math.log2(rate)
 $('rate').setAttribute('aria-valuetext',label+' times')
}
$('rate').oninput=e=>setSpeed(Number(e.target.value))
$('clock').onpointerdown=e=>{
 if(clockDrag||e.button!==0)return
 $('clock').setPointerCapture(e.pointerId)
 clockDrag={id:e.pointerId,x:e.clientX,power:Math.log2(rate),moved:false}
}
$('clock').onpointermove=e=>{
 const g=clockDrag
 if(!g||e.pointerId!==g.id)return
 const dx=e.clientX-g.x
 if(!g.moved&&Math.abs(dx)<6)return
 if(!g.moved)closeMenus()
 g.moved=true
 setSpeed(g.power+dx/Math.min(W/9,55))
}
$('clock').onpointerup=e=>{
 if(clockDrag?.id!==e.pointerId)return
 if(!clockDrag.moved)toggleMenu('clock','speed')
 clockDrag=null
}
$('clock').onpointercancel=$('clock').onlostpointercapture=e=>{
 if(clockDrag?.id===e.pointerId)clockDrag=null
}
$('clock').onclick=e=>{if(e.detail===0)toggleMenu('clock','speed')}
