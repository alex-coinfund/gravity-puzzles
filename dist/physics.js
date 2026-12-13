// Scaled units. Planets follow prescribed circular stellar orbits.
// The far system uses local planetary fields and a low-mass starting companion.
const playerRadius=2
const TAU=Math.PI*2, dt=.02, range=46, arrival=51
const homeSystem=[
 {name:'Sol',r:0,a:0,mu:100000,size:28},
 {name:'Nara',r:100,a:0,mu:4600,size:5.5},
 {name:'Vela',r:198,a:1.753,mu:3400,size:15},
 {name:'Lyra',r:322,a:3.333,mu:1800,size:12}
]
const farSystem=[
 {name:'Sol',r:0,a:0,mu:100000,size:60},
 {name:'Nara',r:100,a:-.36,mu:0,size:6},
 {name:'Vela',r:162,a:1.118,mu:350,size:11},
 {name:'Lyra',r:450,a:-1.93,mu:1800,size:12}
]
let level=1,bodies=homeSystem
for(const system of [homeSystem,farSystem]){
 for(const b of system)b.w=b.r?Math.sqrt(system[0].mu/b.r**3):0
}
const farTilt=-Math.PI/3
for(const b of farSystem)b.a+=farTilt-3*b.w
function selectLevel(n){
 level=n
 bodies=n===2?farSystem:homeSystem
}
function pos(b,t){
 const a=b.a+b.w*t
 return {x:b.r*Math.cos(a),y:b.r*Math.sin(a)}
}
function start(){
 const a=farTilt-3*farSystem[1].w,v=Math.sqrt(1000)
 const orbit=level===2?{x:100*Math.cos(a),y:100*Math.sin(a),vx:-v*Math.sin(a),vy:v*Math.cos(a)}
  :{x:84,y:0,vx:0,vy:v+Math.sqrt(4600/16)}
 return {...orbit,t:0,fuel:100,assist:false,inside:false,arc:0,approach:false,end:''}
}
// Fixed-step drift / kick / drift, shared by live flight and previews.
function advance(p,step=dt){
 const x0=p.x,y0=p.y,t0=p.t
 p.t+=step/2
 p.x+=p.vx*step/2;p.y+=p.vy*step/2
 let ax=0,ay=0
 for(let i=0;i<4;i++){
  const b=bodies[i],a=b.a+b.w*p.t,x=b.r*Math.cos(a)-p.x,y=b.r*Math.sin(a)-p.y,d=Math.sqrt(x*x+y*y)
  if(d<b.size+playerRadius){p.end=b.name;return}
  // Integrate Vela’s own work per unit mass, excluding player impulses.
  if(i===2){
   if(d<range&&!p.inside){p.inside=true;p.work=0}
   if(d>=range&&p.inside){
    p.inside=false
    if(level===2)p.gain=(p.gain||0)+p.work
    if((level===2?p.gain:p.work)>10&&!p.assist){p.assist=true;p.assistAt=p.t}
   }
  }

  // Taper the local wells smoothly so an infinitesimal timing change
  // doesn't introduce a whole step of acceleration at a field boundary.
  let weight=1
  if(level===2&&i>=2){
   const z=Math.min(1,((i===2?range:approachDistance)-d)/3)
   if(z<=0)continue
   weight=z*z*(3-2*z)
  }
  const f=weight*b.mu/(d*d*d)
  if(i===2&&p.inside)p.work+=f*(x*p.vx+y*p.vy)*step
  ax+=x*f;ay+=y*f
 }
 p.vx+=ax*step;p.vy+=ay*step
 p.x+=p.vx*step/2;p.y+=p.vy*step/2;p.t+=step/2
 if(level===2||p.assist)checkOrbit(p,step,x0,y0,t0)
 if(p.x*p.x+p.y*p.y>620**2)p.end='lost'
}
// A fractional coast step lands between ticks without quantizing the burn.
function coastToBurn(p,seconds,track){
 const count=Math.floor(seconds/dt)
 for(let i=0;i<count&&!p.end;i++){
  if(track&&i%4===0)track.push({...p})
  advance(p)
 }
 const rest=seconds-count*dt
 if(!p.end&&rest>1e-10)advance(p,rest)
}
const rotation=114*Math.PI/180
function impulse(p,heading,fuel){
 const a=heading*Math.PI/180-Math.PI/2-rotation
 const mass=dryMass()+p.fuel
 const kick=exhaustSpeed*Math.log(mass/(mass-fuel))
 p.vx+=kick*Math.cos(a);p.vy+=kick*Math.sin(a);p.fuel-=fuel
}

// Scaled rocket equation. Reserve enough delta-v for braking after Vela.
function dryMass(){return level===2?510:25}
const exhaustSpeed=24.91,gateRadius=30,gateWidth=5,approachDistance=65
const gateRate=-Math.sqrt(bodies[3].mu/gateRadius**3)
function gate(t){
 const b=pos(bodies[3],t),a=gateRate*t+.7+(level===2?farTilt:0)
 return {x:b.x+gateRadius*Math.cos(a),y:b.y+gateRadius*Math.sin(a),t}
}
function localMotion(p){
 const l=bodies[3],b=pos(l,p.t)
 const x=p.x-b.x,y=p.y-b.y,vx=p.vx+b.y*l.w,vy=p.vy-b.x*l.w
 const r=Math.hypot(x,y),h=x*vy-y*vx
 const energy=(vx*vx+vy*vy)/2-l.mu/r
 const e=Math.sqrt(Math.max(0,1+2*energy*h*h/l.mu**2))
 const peri=h*h/(l.mu*(1+e)),apo=energy<0?-l.mu*(1+e)/(2*energy):Infinity
 return {r,h,vx,vy,bound:peri>l.size+playerRadius&&apo<arrival}
}
// Sweep the two moving discs in relative coordinates, including rim contact.
// World units keep the outcome independent of camera zoom and device scale.
function gateContact(x0,y0,t0,p){
 const a=gate(t0),b=gate(p.t)
 const x=x0-a.x,y=y0-a.y,u=p.x-b.x-x,v=p.y-b.y-y
 const t=Math.max(0,Math.min(1,-(x*u+y*v)/(u*u+v*v||1)))
 return Math.hypot(x+t*u,y+t*v)<=gateWidth+playerRadius+1e-9
}
function unlocked(p){return Math.abs(p.arc)>=Math.PI/2}
function checkOrbit(p,step,x0,y0,t0){
 const m=localMotion(p)
 if(m.r<=approachDistance)p.approach=true
 // Retain a completed orbit during final corrections inside Lyra's zone.
 if(m.r>arrival){p.arc=0;return}
 const ready=unlocked(p)
 if(!ready){
  if(!m.bound){p.arc=0;return}
  p.arc=clampArc(p.arc+step*m.h/(m.r*m.r))
 }
 if(unlocked(p)&&gateContact(ready?x0:p.x,ready?y0:p.y,ready?t0:p.t,p))p.end='win'
}
function clampArc(a){return Math.max(-Math.PI/2,Math.min(Math.PI/2,a))}
function tapKick(p,angle,chain){
 // Hundredths of the original supply, independent of body mass.
 const fuel=Math.min(p.fuel,(10+Math.min(chain,3))/100)
 impulse(p,angle,fuel)
 return fuel
}
