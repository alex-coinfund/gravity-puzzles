// Run the browser controller with a deterministic clock and no rendering.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const root=fs.existsSync(__dirname+'/dist/index.html')?__dirname+'/dist':__dirname
const ui={}
function element(id){
 return ui[id]??={style:{setProperty(){}},classList:{toggle(){},remove(){}},
  setAttribute(){},querySelector(){return this}}
}
const code=['levels','physics','game','wheel'].map(name=>fs.readFileSync(root+'/'+name+'.js','utf8')).join('\n')
vm.runInNewContext(code+`
function setup(index){
 current=levels[index];mission=current.mission;sim=createSimulation(current)
 ;({bodies,targetIndex,assistIndex}=sim)
 reset();view={s:1,x:0,y:0};setPlan(true)
}
function plan(delay,heading,fraction){
 Object.assign(goal,{delay,heading,fraction});Object.assign(params,goal)
 const forecast=preview()
 $('play').onclick()
 return forecast
}
function match(expected){
 for(const key of ['t','x','y','vx','vy','fuel']){
  assert.ok(Math.abs(player[key]-expected[key])<1e-8,key+' diverged')
 }
}
setup(1)
const predicted=plan(3.013,234,.7)
match(sim.start())
assert.equal(particles.length,0)
advanceFlight(1.2)
const unpowered=sim.start()
sim.coastToBurn(unpowered,1.2)
match(unpowered)
assert.equal(particles.length,0)
assert.ok(preview().coast.length>0)
$('play').onclick()
assert.ok(planning&&Math.abs(goal.delay-1.813)<1e-9)
assert.equal(goal.heading,234)
$('play').onclick()
advanceFlight(1.812)
assert.equal(player.fuel,100)
assert.equal(particles.length,0)
advanceFlight(.001)
match(predicted.path[0])
assert.ok(particles.length>0&&!pending)
const plume=particles.length
advanceFlight(.8)
match(predicted.path[10])
assert.equal(particles.length,plume)
setup(2)
plan(2.5,135,1)
advanceFlight(2.5)
assert.equal(player.fuel,0)
setPlan(true)
const second=plan(5.3,175,1)
assert.equal(player.fuel,0)
advanceFlight(3)
assert.equal(player.fuel,40)
advanceFlight(2.3)
match(second.path[0])
assert.equal(player.fuel,0)
setup(0)
plan(4.9,10,.38)
advanceFlight(.55)
$('play').onclick();$('clear').onclick();$('play').onclick()
advanceFlight(5)
assert.ok(!pending&&!particles.length&&player.fuel===100)
setup(0)
const immediate=plan(0,90,.1)
match(immediate.path[0])
assert.ok(!pending&&particles.length)
setup(0)
plan(4.9,10,.38);reset()
assert.ok(!pending&&!particles.length)
`,{assert,document:{getElementById:element,addEventListener(){}},canvas:{},ctx:{setTransform(){}},
 innerWidth:390,innerHeight:844,devicePixelRatio:1,performance,clearTimeout,addEventListener(){}})
console.log('Passed: delayed burns, fractional ticks, preview agreement, pause, pickups, cancel, immediate ignition and reset')
