const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const source=fs.existsSync(__dirname+'/dist/index.html')?__dirname+'/dist':__dirname
const box={top:100,bottom:700,height:600}
const elements={}
function $(id){
 return elements[id]??={style:{setProperty(){}},classList:{toggle(){}},setAttribute(){},querySelector(){return this},
 getBoundingClientRect(){const left=id==='delay'?24:348;return {...box,left,right:left+3}}}
}
const api=vm.runInNewContext(fs.readFileSync(source+'/wheel.js','utf8')+
 '\n;({goal,params,resetWheel,moveRail,beginRail,railValue,speedAt,approach,target,instrumentAt,updateInstruments})',{
 $,clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),W:390,player:{fuel:5},planning:true,tool:'',checkpoint:null,
 fuelUnits:x=>String(x)
})
const {goal,params,resetWheel,moveRail,beginRail,railValue,speedAt,approach,target,instrumentAt,updateInstruments}=api
assert.equal(instrumentAt({x:25,y:250}),'delay')
assert.equal(instrumentAt({x:355,y:250}),'fraction')
assert.equal(instrumentAt({x:195,y:250}),'heading')
for(const [type,max,x] of [['delay',12,24],['fraction',1,348]]){
 assert.equal(railValue(0,box,type),max)
 assert.equal(railValue(400,box,type),max/2)
 assert.equal(railValue(770,box,type),0)
 const g={type,first:{x,y:700},last:{x,y:700}}
 beginRail(g)
 function move(x,y){moveRail(g,{x,y});g.last={x,y}}
 move(x,200);move(x,400)
 assert.equal(goal[type],max/2)
 move(195,400);move(195,300)
 assert.ok(goal[type]>max/2&&goal[type]<max*.501)
 move(195,400)
 assert.ok(Math.abs(goal[type]-max/2)<1e-10)
}
target('heading',359)
approach(.01)
assert.ok(params.heading>359)
resetWheel()
assert.equal(goal.delay+goal.fraction+goal.heading,0)
for(const [n,s] of [[-5,1/16],[-2,.25],[0,1],[2,4],[4,8]])assert.equal(speedAt(n),s)
assert.ok(Math.abs(speedAt(.5)-Math.SQRT2)<1e-10)
params.amount=2.5;params.fraction=.5
updateInstruments({fuel:5})
assert.equal($('reserve').textContent,'5')
assert.equal($('amount').textContent,'2.5')
console.log('Passed: vertical controls, fine adjustment, compass wrap, exponential clock and absolute fuel')
