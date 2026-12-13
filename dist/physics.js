// Each simulation owns its compiled graph and rules. Time and moving bodies
// live in snapshots, so previews and undo can safely share the same engine.
const TAU=2*Math.PI, dt=.02, rotation=114*Math.PI/180
function createSimulation(description){
 const {player:craft,mission,limit}=description
 function check(ok,reason){
  if(!ok)throw new Error((description.title||'System')+' — '+reason)
 }
 check(craft?.start&&mission&&Array.isArray(description.bodies),'Expected player start, bodies and mission')
 const {assist,capture,gate:exit,escape}=mission
 const positive=x=>Number.isFinite(x)&&x>0
 const vector=p=>p&&[p.x,p.y,p.vx,p.vy].every(Number.isFinite)
 check(positive(limit)&&[craft.radius,craft.dryMass,craft.fuelMass,craft.exhaustSpeed].every(positive),'Invalid boundary or player mass, radius or exhaust speed')
 const playerRadius=craft.radius,exhaustSpeed=craft.exhaustSpeed
 const bodies=description.bodies.map(b=>({...b,name:b.name||b.id,skin:b.skin||'rock'}))
 const ids=new Map(),names=new Set(['win','lost'])
 for(const [i,b] of bodies.entries()){
  check(typeof b.id==='string'&&b.id&&b.id!=='player'&&!ids.has(b.id),'Invalid or duplicate body '+b.id)
  check(typeof b.name==='string'&&!names.has(b.name),'Duplicate or reserved display name '+b.name)
  names.add(b.name)
  check(['star','rock','gas','rings'].includes(b.skin),'Unknown skin '+b.skin)
  check(positive(b.size)&&Number.isFinite(b.mu)&&b.mu>=0,'Invalid radius or gravity for '+b.id)
  check(!(b.orbit&&b.start)&&(!b.gravity||b.start),'Only free bodies can receive gravity: '+b.id)
  ids.set(b.id,i)
 }
 function index(id){
  check(ids.has(id),'Unknown body '+id)
  return ids.get(id)
 }
 const free=[],order=[],visiting=new Set(),ready=new Set()
 function resolve(b){
  if(ready.has(b))return
  check(!visiting.has(b),'Circular parent chain at '+b.id)
  visiting.add(b)
  b.a=b.w=b.r=0
  if(b.orbit){
   const {parent,radius,phase=0,direction=1}=b.orbit
   b.parent=index(parent)
   const host=bodies[b.parent]
   resolve(host)
   check(positive(radius)&&host.mu>0&&Number.isFinite(phase)&&Math.abs(direction)===1,'Invalid orbit for '+b.id)
   b.r=radius;b.a=phase;b.w=direction*Math.sqrt(host.mu/radius**3)
  }else if(b.start){
   check(vector(b.start),'Invalid initial motion for '+b.id)
   b.slot=free.length
   free.push(b)
  }else{
   check(Number.isFinite(b.x??0)&&Number.isFinite(b.y??0),'Invalid position for '+b.id)
  }
  b.dynamic=!!b.start||!!bodies[b.parent]?.dynamic
  visiting.delete(b)
  ready.add(b)
  order.push(b)
 }
 bodies.forEach(resolve)
 // Incoming edges are independent. In particular A -> B never implies B -> A.
 function links(receiver){
  check(receiver.gravity===undefined||Array.isArray(receiver.gravity),'Expected a list of gravity sources')
  const seen=new Set()
  return (receiver.gravity||[]).map(({from,strength=1,range,fade=0})=>{
   const source=from==='player'?craft:bodies[index(from)]
   check(source!==receiver&&!seen.has(from),'Self or duplicate gravity edge from '+from)
   seen.add(from)
   check(positive(strength)&&(range===undefined||positive(range))&&Number.isFinite(fade)&&fade>=0&&(!fade||fade<=range),'Invalid gravity edge from '+from)
   return {source,strength,range,fade}
  })
 }
 const incoming=links(craft)
 for(const b of free)b.incoming=links(b)
 const targetIndex=index(mission.target),target=bodies[targetIndex]
 const assistIndex=assist?index(assist.body):-1
 const approachDistance=mission.approach
 const gateRadius=exit?.radius,gateWidth=exit?.width
 const arrival=escape?.radius??capture?.radius??gateRadius+gateWidth+playerRadius
 const arcGoal=(capture?.degrees??0)*Math.PI/180
 const pull=incoming.find(edge=>edge.source===target)
 if(escape)check(!capture&&!exit&&positive(arrival)&&arrival<limit&&pull&&pull.range===undefined&&target.mu>0,'Invalid escape objective')
 else check((capture||exit)&&positive(approachDistance)&&approachDistance>=arrival,'Invalid approach or missing destination objective')
 if(assist)check(assistIndex!==targetIndex&&positive(assist.radius)&&Number.isFinite(assist.work)&&incoming.some(e=>e.source===bodies[assistIndex]),'Invalid assist')
 if(capture){
  const reach=pull?.range===undefined?Infinity:pull.range-pull.fade
  check(positive(arcGoal)&&positive(arrival)&&Math.min(arrival,reach)>target.size+playerRadius&&target.mu&&pull,'Invalid capture or missing target gravity')
 }
 if(exit)check(positive(gateWidth)&&positive(gateRadius)&&gateRadius>target.size&&Number.isFinite(exit.phase??0)&&Math.abs(exit.direction??1)===1,'Invalid gate')
 const gateRate=exit?(exit.direction??1)*Math.sqrt(target.mu/gateRadius**3):0
 const zones=[...(assist?[assistIndex]:[]),...(escape?[]:[targetIndex])]
 const initialFuel=craft.initialFuel??100
 check(Number.isFinite(initialFuel)&&initialFuel>=0&&initialFuel<=100,'Invalid starting fuel')
 const pickups=(description.fuel||[]).map(({body,radius,phase=0,direction=1,width,amount},i)=>{
  const host=bodies[index(body)]
  check(positive(radius)&&radius>host.size&&positive(width)&&positive(amount)&&Number.isFinite(phase)&&Math.abs(direction)===1,'Invalid pickup around '+body)
  return {host,i,radius,phase,width,amount,w:direction*Math.sqrt(host.mu/radius**3)}
 })
 function fuelPosition(item,p){
  const host=pos(item.host,p.t,p),a=item.phase+item.w*p.t
  return {x:host.x+item.radius*Math.cos(a),y:host.y+item.radius*Math.sin(a),t:p.t,moving:p.moving}
 }
 function collect(p,x0,y0,t0,previous){
  for(const item of pickups){
   if(p.collected[item.i])continue
   const a=fuelPosition(item,{t:t0,moving:previous}),b=fuelPosition(item,p)
   if(!contact(x0-a.x,y0-a.y,p.x-b.x,p.y-b.y,item.width+playerRadius))continue
   const amount=Math.min(100-p.fuel,item.amount)
   if(!amount)continue
   p.fuel+=amount
   // Copy on collection so previews cannot consume live fuel.
   p.collected=p.collected.slice()
   p.collected[item.i]={...b,amount}
   p.lastPickup=p.collected[item.i]
  }
 }
 function escapeStatus(p){
  const host=pos(target,p.t,p),x=p.x-host.x,y=p.y-host.y
  const vx=p.vx-host.vx,vy=p.vy-host.vy,r=Math.hypot(x,y)
  const margin=Math.hypot(vx,vy)-Math.sqrt(2*target.mu*pull.strength/r)
  return {r,margin,outward:x*vx+y*vy>0}
 }

 // Prescribed circles can be nested, even around freely moving parents.
 function pos(b,t,state){
  if(b.start)return state.moving[b.slot]
  if(!b.orbit)return {x:b.x??0,y:b.y??0,vx:0,vy:0}
  const host=pos(bodies[b.parent],t,state)
  const angle=b.a+b.w*t,x=b.r*Math.cos(angle),y=b.r*Math.sin(angle)
  return {x:host.x+x,y:host.y+y,vx:host.vx-y*b.w,vy:host.vy+x*b.w}
 }
 function start(){
  const moving=free.map(b=>({...b.start}))
  const s=craft.start
  let v=s
  if(s.around){
   const host=bodies[index(s.around)],origin=pos(host,0,{moving})
   const {radius,phase=0,direction=1}=s
   check(positive(radius)&&Number.isFinite(phase)&&Math.abs(direction)===1&&host.mu>0,'Invalid parking orbit')
   const edge=incoming.find(e=>e.source===host)
   check(edge,'Missing gravity for parking orbit around '+host.id)
   const gravity=force(edge,radius,0)
   check(positive(gravity),'Parking orbit outside gravity range')
   const speed=direction*Math.sqrt(gravity*radius**2)
   const x=Math.cos(phase),y=Math.sin(phase)
   v={x:origin.x+radius*x,y:origin.y+radius*y,vx:origin.vx-speed*y,vy:origin.vy+speed*x}
  }
  check(vector(v),'Invalid player start')
  return {...v,moving,t:0,fuel:initialFuel,collected:[],assist:false,inside:false,arc:0,approach:false,end:''}
 }
 const mass=p=>craft.dryMass+craft.fuelMass*p.fuel/100
 function impulse(p,heading,fuel){
  check(Number.isFinite(heading)&&Number.isFinite(fuel)&&fuel>=0&&fuel<=p.fuel,'Invalid burn')
  const a=heading*Math.PI/180-Math.PI/2-rotation
  const before=mass(p)
  p.fuel-=fuel
  const kick=exhaustSpeed*Math.log(before/mass(p))
  p.vx+=kick*Math.cos(a);p.vy+=kick*Math.sin(a)
 }
 function tapKick(p,angle,chain){
  const fuel=Math.min(p.fuel,(10+Math.min(chain,3))/100)
  impulse(p,angle,fuel)
  return fuel
 }
 // Scratch coordinates are private to a step and never exposed in snapshots.
 // All receivers sample the same midpoint before any velocities change.
 function midpoint(p){
  for(const b of order){
   if(b.orbit){
    const parent=bodies[b.parent],a=b.a+b.w*p.t
    b.mx=parent.mx+b.r*Math.cos(a);b.my=parent.my+b.r*Math.sin(a)
   }else if(b.start){
    const v=p.moving[b.slot]
    b.mx=v.x;b.my=v.y
   }else{b.mx=b.x??0;b.my=b.y??0}
  }
 }
 function force(edge,d,playerMass){
  let weight=edge.strength
  if(edge.range!==undefined){
   if(d>=edge.range)return 0
   if(edge.fade&&d>edge.range-edge.fade){
    const z=(edge.range-d)/edge.fade
    weight*=z*z*(3-2*z)
   }
  }
  return d?weight*(edge.source===craft?playerMass:edge.source.mu)/(d*d*d):0
 }
 function kick(v,edges,p,step,playerMass){
  let ax=0,ay=0
  for(const edge of edges){
   const b=edge.source
   const x=(b===craft?p.x:b.mx)-v.x,y=(b===craft?p.y:b.my)-v.y
   const d=Math.sqrt(x*x+y*y),f=force(edge,d,playerMass)
   if(v===p&&b===bodies[assistIndex])trackAssist(p,d,f*(x*p.vx+y*p.vy)*step)
   ax+=x*f;ay+=y*f
  }
  v.vx+=ax*step;v.vy+=ay*step
 }
 function drift(v,h){v.x+=v.vx*h;v.y+=v.vy*h}
 function advance(p,step=dt){
  if(p.end)return
  const x0=p.x,y0=p.y,t0=p.t,previous=p.moving,h=step/2
  p.t+=h;drift(p,h)
  if(free.length)p.moving=previous.map(v=>{const next={...v};drift(next,h);return next})
  midpoint(p)
  for(const b of bodies){
   const dx=b.mx-p.x,dy=b.my-p.y
   if(dx*dx+dy*dy<(b.size+playerRadius)**2){p.end=b.name;return}
  }
  const m=mass(p)
  kick(p,incoming,p,step,m)
  for(const b of free)kick(p.moving[b.slot],b.incoming,p,step,m)
  drift(p,h);p.t+=h
  for(const v of p.moving)drift(v,h)
  if(pickups.length)collect(p,x0,y0,t0,previous)
  if(!assist||assist.optional||p.assist){
   if(escape){
    const status=escapeStatus(p)
    if(status.r>=arrival&&status.outward&&status.margin>=0)p.end='win'
   }else checkDestination(p,step,x0,y0,t0,previous)
  }
  if(!p.end&&p.x*p.x+p.y*p.y>limit**2)p.end='lost'
 }
 function coastToBurn(p,seconds,track){
  const count=Math.floor(seconds/dt)
  for(let i=0;i<count&&!p.end;i++){
   if(track&&i%4===0)track.push({...p})
   advance(p)
  }
  const rest=seconds-count*dt
  if(!p.end&&rest>1e-10)advance(p,rest)
 }
 function trackAssist(p,d,work){
  if(d<assist.radius){
   if(!p.inside){p.inside=true;p.work=0;p.captured=false}
   if(assist.flyby){
    // A closed orbit inside the assist zone disqualifies this pass.
    const host=bodies[assistIndex],b=pos(host,p.t,p)
    const vx=p.vx-b.vx,vy=p.vy-b.vy
    const mu=host.mu*incoming.find(e=>e.source===host).strength
    const energy=(vx*vx+vy*vy)/2-mu/d
    const h=(p.x-b.x)*vy-(p.y-b.y)*vx
    const e=Math.sqrt(Math.max(0,1+2*energy*h*h/mu**2))
    if(energy<0&&-mu*(1+e)/(2*energy)<assist.radius)p.captured=true
   }
   p.work+=work
  }else if(p.inside){
   p.inside=false
   if(p.captured)return
   p.gain=(assist.cumulative?p.gain||0:0)+p.work
   if(p.gain>assist.work&&!p.assist){p.assist=true;p.assistAt=p.t}
  }
 }
 function gate(t,state){
  const host=pos(target,t,state),a=gateRate*t+(exit.phase??0)
  return {x:host.x+gateRadius*Math.cos(a),y:host.y+gateRadius*Math.sin(a),t,moving:state?.moving??[]}
 }
 function localMotion(p){
  const b=pos(target,p.t,p)
  const x=p.x-b.x,y=p.y-b.y,vx=p.vx-b.vx,vy=p.vy-b.vy
  const r=Math.hypot(x,y),h=x*vy-y*vx
  const mu=target.mu*(pull?.strength??0)
  if(!mu||r>(pull.range??Infinity)-pull.fade)return {r,h,vx,vy,bound:false}
  const energy=(vx*vx+vy*vy)/2-mu/r
  const e=Math.sqrt(Math.max(0,1+2*energy*h*h/mu**2))
  const peri=h*h/(mu*(1+e)),apo=energy<0?-mu*(1+e)/(2*energy):Infinity
  return {r,h,vx,vy,bound:peri>target.size+playerRadius&&apo<Math.min(arrival,(pull.range??Infinity)-pull.fade)}
 }
 // Sweep relative motion, including rim contact between simulation ticks.
 function gateContact(x0,y0,t0,p,moving=p.moving){
  const a=gate(t0,{moving}),b=gate(p.t,p)
  return contact(x0-a.x,y0-a.y,p.x-b.x,p.y-b.y,gateWidth+playerRadius)
 }
 function contact(x,y,endX,endY,radius){
  const u=endX-x,v=endY-y
  const t=Math.max(0,Math.min(1,-(x*u+y*v)/(u*u+v*v||1)))
  return Math.hypot(x+t*u,y+t*v)<=radius+1e-9
 }
 function unlocked(p){
  return (!assist||assist.optional||p.assist)&&Math.abs(p.arc)>=arcGoal
 }
 // Undo changes the trajectory, but an earned exit lasts for the attempt.
 function restoreCheckpoint(checkpoint,current){
  if(!exit||!unlocked(current))return {...checkpoint}
  return {...checkpoint,arc:current.arc,assist:current.assist||checkpoint.assist}
 }
 function checkDestination(p,step,x0,y0,t0,previous){
  const m=localMotion(p)
  if(m.r<=approachDistance)p.approach=true
  const ready=unlocked(p)
  // Only an unfinished orbit can lose progress.
  if(capture&&!ready){
   if(m.r>arrival||!m.bound){p.arc=0;return}
   p.arc=Math.max(-arcGoal,Math.min(arcGoal,p.arc+step*m.h/(m.r*m.r)))
  }
  if(!unlocked(p))return
  if(!exit||(ready?gateContact(x0,y0,t0,p,previous):gateContact(p.x,p.y,p.t,p)))p.end='win'
 }
 start() // Validate the initial state before exposing this simulation.
 return {start,pickups,fuelPosition,escapeStatus,restoreCheckpoint,advance,coastToBurn,impulse,bodies,pos,gate,gateWidth,gateRadius,gateRate,
  playerRadius,gateContact,exhaustSpeed,approachDistance,localMotion,tapKick,unlocked,
  targetIndex,assistIndex,arrival,arcGoal,zones}
}
