// Run with node wheel.test.js. Simulate both sparse and coalesced pointer events.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=fs.existsSync(__dirname+'/dist/index.html')?__dirname+'/dist':__dirname
const vm=require('node:vm')
function gesture(moves,{start=0,gain=.085}={}){
 const el={style:{},setAttribute(){},setPointerCapture(){}}
 const script=fs.readFileSync(source+'/wheel.js','utf8')
 const api=vm.runInNewContext(script+`
 sensitivity=()=>gain
 goal.delay=params.delay=start
 ;({wheel,goal})`,{gain,start,H:844,document:{querySelectorAll:()=>[]},$:()=>el,
  clamp:(v,a,b)=>Math.max(a,Math.min(v,b))})
 let x=100,time=0
 const point=(dx,ms=16,up=0)=>({clientX:x+=dx,clientY:750-up,timeStamp:time+=ms,pointerId:1})
 api.wheel.onpointerdown(point(0))
 for(const m of moves)api.wheel.onpointermove(Array.isArray(m)?point(...m):point(m))
 api.wheel.onpointerup(point(0))
 return api.goal.delay
}
const slow=n=>Array(n).fill(1)
const corrected=gesture([...slow(60),[-10,8]])
assert.ok(corrected>0)
assert.ok(Math.abs(corrected-gesture(slow(50)))<1e-10)
assert.ok(Math.abs(gesture([120])-gesture(slow(120)))<1e-10)
assert.ok(gesture([-80,1],{gain:.0001})>=.001)
assert.ok(gesture([80,-1],{start:12})<12)
assert.ok(gesture([[20,16,200]])<gesture([20])/900)
assert.equal(gesture([0,[0,16,190]],{start:5.2}),5.2)
console.log('Passed: backtracking, event batching, both stops, precision and vertical movement')

// Switching instruments keeps the burn and remaps only the shared wheel.
const choices=['delay','heading','amount','combined'].map(field=>({
 dataset:{field},setAttribute(){},firstElementChild:{}
}))
const planner=vm.runInNewContext(fs.readFileSync(source+'/wheel.js','utf8')+`
 ;({wheel,params,goal,choose,readout,mode:()=>mode,active:()=>active})`,{
 H:844,availableFuel:()=>100,player:{fuel:100},document:{querySelectorAll:()=>choices},
 $:()=>({setAttribute(){}}),clamp:(v,a,b)=>Math.max(a,Math.min(v,b))
})
const before=JSON.stringify(planner.goal)
for(const button of choices){
 button.onclick();planner.readout()
 assert.equal(planner.mode(),button.dataset.field)
 assert.equal(JSON.stringify(planner.goal),before)
}
assert.equal(planner.active(),'heading')
planner.wheel.onkeydown({key:'ArrowRight',preventDefault(){}})
assert.ok(Math.abs(planner.goal.heading-.001)<1e-8)
assert.equal(planner.goal.amount,0)
console.log('Passed: four mode selection, shared values, combined trim')
