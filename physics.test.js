const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=fs.existsSync(__dirname+'/dist/index.html')?__dirname+'/dist':__dirname
const vm=require('node:vm')
const {levels,createSimulation,dt}=vm.runInNewContext(
 ['levels.js','physics.js'].map(file=>fs.readFileSync(source+'/'+file,'utf8')).join('\n')+
 '\n;({levels,createSimulation,dt})')
const first=createSimulation(levels[0])
const {start,advance,coastToBurn,impulse,bodies,pos,gate,gateWidth,playerRadius,gateContact,localMotion}=first
function coast(p,seconds){
 for(let i=0;i<Math.round(seconds/dt)&&!p.end;i++)advance(p)
 return p
}
const orbit=coast(start(),400)
assert.equal(orbit.end,'')
const nara=pos(bodies[1],orbit.t)
assert.ok(Math.hypot(nara.x-orbit.x,nara.y-orbit.y)<30)
const launch=start()
coastToBurn(launch,5.201)
assert.ok(Math.abs(launch.t-5.201)<1e-10)
const shift=coast(start(),5.2)
assert.ok(Math.hypot(launch.x-shift.x,launch.y-shift.y)>.001)

const approach=start()
coastToBurn(approach,4.9)
impulse(approach,10,38)
for(let i=0;i<1800&&!approach.approach&&!approach.end;i++)advance(approach)
assert.ok(approach.assist&&approach.approach&&!approach.end)
const flyby=coast({...approach},3)
assert.ok(localMotion(flyby).r<51)
assert.ok(!flyby.arc&&!flyby.end)
assert.notEqual(coast(flyby,35).end,'win')
for(const [wait,angle,cost] of [[3.4,326,36],[3.6,327,35],[3.2,325,35]]){
 const p={...approach}
 coastToBurn(p,wait)
 impulse(p,angle,cost)
 coast(p,36)
 assert.equal(p.end,'win')
 assert.ok(Math.abs(p.arc)>=Math.PI/2&&localMotion(p).bound)
 const g=gate(p.t)
 assert.ok(Math.hypot(g.x-p.x,g.y-p.y)<=gateWidth+playerRadius)
 assert.equal(p.fuel,62-cost)
}
// Starting exactly in the gate on its own orbit cannot skip capture.
const g=gate(0),later=gate(.0001)
const fresh={...start(),...g,assist:true,vx:(later.x-g.x)*1e4,vy:(later.y-g.y)*1e4}
advance(fresh)
assert.ok(fresh.arc&&!fresh.end)
// Grazing contact with a moving rim, and a crossing between samples.
const rim={...fresh,arc:Math.PI/2,x:g.x+6}
advance(rim)
assert.equal(rim.end,'win')
const next=gate(dt)
assert.ok(gateContact(g.x-10,g.y,0,{x:next.x+10,y:next.y,t:dt}))
assert.ok(!gateContact(g.x-10,g.y+7.1,0,{x:next.x+10,y:next.y+7.1,t:dt}))
const outer=pos(bodies[3],0)
const corrected={...fresh,x:outer.x+40,y:outer.y,arc:Math.PI/2,vx:20}
advance(corrected)
assert.equal(corrected.arc,Math.PI/2)
const escape={...corrected,x:outer.x+52}
advance(escape)
assert.ok(first.unlocked(escape)&&!escape.end)

// Complete the last fraction of a real capture, leave the entire field,
// then cross the moving gate without establishing a second orbit.
for(const description of levels.filter(l=>l.mission.capture&&l.mission.gate)){
 const sim=createSimulation(description)
 const initial=sim.start(),host=sim.pos(sim.bodies[sim.targetIndex],0,initial)
 const radius=25,speed=Math.sqrt(sim.bodies[sim.targetIndex].mu/radius)
 const p={...initial,assist:true,arc:sim.arcGoal-.0001,
  x:host.x-radius,y:host.y,vx:host.vx,vy:host.vy-speed}
 const interrupted={...p,x:host.x+sim.approachDistance+5}
 sim.advance(interrupted)
 assert.equal(interrupted.arc,0)
 sim.advance(p)
 assert.ok(sim.unlocked(p)&&!p.end)
 assert.ok(!sim.unlocked(initial))
 p.x=host.x+sim.approachDistance+5
 sim.coastToBurn(p,.5)
 assert.ok(sim.unlocked(p)&&!p.end)
 const retry=sim.restoreCheckpoint(initial,p)
 assert.ok(sim.unlocked(retry)&&!sim.unlocked(initial))
 sim.advance(retry)
 assert.ok(sim.unlocked(retry))
 Object.assign(p,sim.gate(p.t,p))
 sim.advance(p)
 assert.equal(p.end,'win')
 assert.ok(!sim.unlocked(sim.start()))
}
const bypass={...fresh,assist:false,arc:0}
assert.notEqual(coast(bypass,8).end,'win')

const a=start(),b=start()
impulse(a,15,60)
impulse(b,15,45)
impulse(b,15,15)
assert.ok(Math.hypot(a.vx-b.vx,a.vy-b.vy)<1e-10)
function testTaps({start,tapKick}){
 const p=start()
 for(let n=0;n<=5;n++){
  const before={...p}
  const cost=tapKick(p,90,n)
  assert.equal(cost,[.1,.11,.12,.13,.13,.13][n])
  const delta=Math.hypot(p.vx-before.vx,p.vy-before.vy)
  assert.ok(delta>0&&delta<.04)
  assert.equal(p.fuel,before.fuel-cost)
 }
 p.fuel=.01
 assert.equal(tapKick(p,90,4),.01)
 assert.equal(p.fuel,0)
}
testTaps(first)
console.log('Passed: parking, sub-tick timing, assist, flyby, capture, gate, three routes and tap propulsion')

{
const second=createSimulation(levels[1])
const {start,advance,coastToBurn,impulse,bodies:farSystem,exhaustSpeed,approachDistance}=second
function coast(p,seconds){
 for(let i=0;i<Math.round(seconds/dt)&&!p.end;i++)advance(p)
 return p
}
testTaps(second)
const start2=start()
const [star,inner,middle,outer2]=farSystem
// Even allowing every impulse at the fastest safe radius, a flight with
// only the star's gravity cannot get to the edge of Lyra's field.
// E = v²/2 - mu/r. Each impulse increases sqrt(2*(E + mu/rMin))
// by at most its delta-v, whose total is fixed by the rocket equation.
const maxPotential=star.mu/(star.size+playerRadius)
const initialEnergy=-star.mu/(2*inner.r)
const dv=exhaustSpeed*Math.log((levels[1].player.dryMass+start2.fuel)/levels[1].player.dryMass)
const maxEnergy=(Math.sqrt(2*(initialEnergy+maxPotential))+dv)**2/2-maxPotential
const reach=-star.mu/maxEnergy
assert.ok(reach<outer2.r-approachDistance)
function outbound(){
 const p=start()
 coastToBurn(p,3)
 impulse(p,234,70)
 return p
}
const route=outbound()
coast(route,60.5)
assert.ok(route.approach&&route.assist)
impulse(route,14,20)
coast(route,36)
assert.equal(route.end,'win')
assert.equal(route.fuel,10)
const mass=middle.mu
middle.mu=0
const control=coast(outbound(),160)
assert.ok(!control.assist&&!control.approach)
for(let a=0;a<360;a+=5){
 const full=start()
 impulse(full,a,100)
 for(let i=0;i<5000&&!full.end;i++){
  advance(full)
  assert.ok(Math.hypot(full.x,full.y)<reach+1&&!full.approach)
 }
}
middle.mu=mass
console.log('Far Tide: won with 10% remaining. Without Vela, radius bound',reach.toFixed(2),'vs Lyra field at',outer2.r-approachDistance)
}

// A freely drifting primary, its prescribed moon and a twenty-revolution
// parking orbit. The moon's local field never reaches the parking orbit.
const example=require('./orbit.example.json')
const long=createSimulation(example)
const parked=long.start()
let maxDrift=0
for(let i=0;i<41000&&!parked.end;i++){
 long.advance(parked)
 maxDrift=Math.max(maxDrift,Math.abs(long.localMotion(parked).r-40))
}
assert.equal(parked.end,'win')
assert.ok(maxDrift<.001)
assert.ok(Math.abs(parked.t-20*2*Math.PI*Math.sqrt(40**3/1600))<.03)
console.log('20 circuits around a moving primary. Maximum radius deviation',maxDrift)

// Shallow copies used by the planner must leave all live positions intact.
const live=long.start(),preview={...live}
long.coastToBurn(preview,2.411)
assert.deepEqual(live,long.start())
long.coastToBurn(live,2.411)
assert.deepEqual(structuredClone(live),structuredClone(preview))
const flipped=structuredClone(example)
flipped.bodies.reverse()
const reversed=createSimulation(flipped)
const other=reversed.start()
reversed.coastToBurn(other,2.411)
assert.deepEqual(other,live)
assert.deepEqual(long.pos(long.bodies[0],live.t,live),reversed.pos(reversed.bodies[1],other.t,other))

// Two free bodies. Only the receiver accelerates. The smooth edge at
// half fade has half strength. The player independently feels neither.
const lab={
 title:'Lab',limit:500,
 bodies:[
  {id:'a',mu:400,size:2,start:{x:0,y:0,vx:0,vy:0}},
  {id:'b',mu:100,size:2,start:{x:20,y:0,vx:0,vy:0},gravity:[{from:'a',range:22,fade:4,strength:3}]}
 ],
 player:{...example.player,start:{x:0,y:50,vx:0,vy:0},gravity:[]},
 mission:{target:'a',approach:30,gate:{radius:12,width:2}}
}
function tick(config){
 const engine=createSimulation(config),p=engine.start()
 engine.advance(p)
 return p
}
const sample=tick(lab)
assert.equal(sample.moving[0].vx,0)
assert.equal(sample.moving[1].vx,-1.5*dt)
assert.equal(sample.vy,0)
lab.bodies[0].gravity=[{from:'b'}]
assert.equal(tick(lab).moving[0].vx,.25*dt)
lab.bodies[0].gravity=[{from:'player'}]
const attraction=createSimulation(lab),light=attraction.start()
light.fuel=0
attraction.advance(light)
assert.ok(Math.abs(light.moving[0].vy/tick(lab).moving[0].vy-.6)<1e-10)
const gateOnly=createSimulation(lab),contact=gateOnly.start()
Object.assign(contact,gateOnly.gate(0,contact))
gateOnly.advance(contact)
assert.equal(contact.end,'win')
assert.throws(()=>createSimulation({...lab,bodies:[...lab.bodies,lab.bodies[0]]}),/duplicate/)
assert.throws(()=>createSimulation({...lab,player:{...lab.player,gravity:[{from:'missing'}]}}),/Unknown/)
const cycle=structuredClone(example)
cycle.bodies[0].orbit.parent='moon'
assert.throws(()=>createSimulation(cycle),/parent chain/)
console.log('Passed: data-only systems, snapshot isolation, order independence, directed forces, fade, mass, gate-only and validation')

// Breakaway. Passive flight must never intercept the inner fuel.
{
 const sim=createSimulation(levels[2])
 const initial=sim.start()
 assert.equal(initial.fuel,5)
 const parked=sim.start(),item=sim.pickups[0]
 for(let i=0;i<50000;i++){
  sim.advance(parked)
  const host=sim.pos(item.host,parked.t,parked)
  assert.ok(Math.hypot(parked.x-host.x,parked.y-host.y)+sim.playerRadius+item.width<item.radius)
 }
 assert.equal(parked.fuel,5)
 assert.equal(parked.collected.length,0)
 assert.equal(parked.end,'')
 const departure={...initial}
 sim.coastToBurn(departure,2.5)
 sim.impulse(departure,135,5)
 assert.equal(departure.fuel,0)
 const preview={...departure}
 sim.coastToBurn(preview,3)
 assert.equal(preview.fuel,40)
 assert.equal(preview.collected[0].amount,40)
 assert.equal(departure.collected.length,0)
 assert.equal(initial.fuel,5)
 function transfer(wait,aim,flight){
  const p={...departure}
  sim.coastToBurn(p,wait)
  assert.equal(p.fuel,40)
  sim.impulse(p,aim,40)
  sim.coastToBurn(p,flight)
  assert.ok(p.assist&&!p.captured&&!p.inside&&p.gain>25)
  return p
 }
 const wide=transfer(5.3,175,13.2)
 assert.equal(wide.fuel,32)
 const bound={...wide}
 sim.coastToBurn(bound,5)
 assert.ok(sim.escapeStatus(bound).r>335&&sim.escapeStatus(bound).margin<0&&!bound.end)
 sim.impulse(wide,200,20)
 sim.coastToBurn(wide,10)
 assert.equal(wide.end,'win')
 assert.ok(sim.escapeStatus(wide).margin>0&&sim.escapeStatus(wide).outward)
 assert.equal(wide.fuel,12)
 const close=transfer(4.9,185,16)
 assert.equal(close.fuel,0)
 sim.coastToBurn(close,10)
 assert.equal(close.end,'win')
 const noAssist={...close,end:'',assist:false}
 sim.advance(noAssist)
 assert.equal(noAssist.end,'')
 const inward={...close,end:'',vx:-close.vx,vy:-close.vy}
 sim.advance(inward)
 assert.equal(inward.end,'')
 const b=sim.bodies[sim.assistIndex],host=sim.pos(b,0,initial)
 const orbit={...initial,x:host.x+25,y:host.y,vx:host.vx,vy:host.vy+Math.sqrt(b.mu/25)}
 sim.advance(orbit)
 assert.ok(orbit.captured)
 orbit.x=host.x+68
 orbit.work=1000
 sim.advance(orbit)
 assert.ok(!orbit.assist)
 console.log('Breakaway: initial fuel, one-time pickups, isolated forecasts, two escape routes, bound crossing, inward crossing, no assist and closed orbit passed')
}
