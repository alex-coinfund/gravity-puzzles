// Scaled units. Planets follow prescribed circular stellar orbits.
// The player feels all four fields in an inertial plane.
const TAU=Math.PI*2, dt=.02, range=46, arrival=51
const bodies=[
 {name:'Sol',r:0,a:0,mu:100000,size:28},
 {name:'Nara',r:100,a:0,mu:4600,size:5.5},
 {name:'Vela',r:198,a:1.753,mu:3400,size:15},
 {name:'Lyra',r:322,a:3.333,mu:1800,size:12}
]
for(const b of bodies)b.w=b.r?Math.sqrt(bodies[0].mu/b.r**3):0
function pos(b,t){
 const a=b.a+b.w*t
 return {x:b.r*Math.cos(a),y:b.r*Math.sin(a)}
}
function start(){
 return {x:84,y:0,vx:0,vy:Math.sqrt(1000)+Math.sqrt(4600/16),t:0,fuel:100,assist:false,inside:false,arc:0,approach:false,end:''}
}
// Fixed-step drift / kick / drift, shared by live flight and previews.
function advance(p,step=dt){
 p.t+=step/2
 p.x+=p.vx*step/2;p.y+=p.vy*step/2
 let ax=0,ay=0
 for(let i=0;i<4;i++){
  const b=bodies[i],a=b.a+b.w*p.t,x=b.r*Math.cos(a)-p.x,y=b.r*Math.sin(a)-p.y,d=Math.sqrt(x*x+y*y)
  if(d<b.size+2){p.end=b.name;return}
  // Integrate Vela’s own work per unit mass, excluding player impulses.
  if(i===2){
   if(d<range&&!p.inside){p.inside=true;p.work=0}
   if(d>=range&&p.inside){
    p.inside=false
    if(p.work>10&&!p.assist){p.assist=true;p.assistAt=p.t}
   }
  }

  const f=b.mu/(d*d*d)
  if(i===2&&p.inside)p.work+=f*(x*p.vx+y*p.vy)*step
  ax+=x*f;ay+=y*f
 }
 p.vx+=ax*step;p.vy+=ay*step
 p.x+=p.vx*step/2;p.y+=p.vy*step/2;p.t+=step/2
 if(p.assist)checkOrbit(p,step)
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
 const kick=exhaustSpeed*Math.log((dry+p.fuel)/(dry+p.fuel-fuel))
 p.vx+=kick*Math.cos(a);p.vy+=kick*Math.sin(a);p.fuel-=fuel
}

// Scaled rocket equation. Reserve enough delta-v for braking after Vela.
const dry=25,exhaustSpeed=24.91,gateRadius=30,gateWidth=5,approachDistance=65
const gateRate=-Math.sqrt(bodies[3].mu/gateRadius**3)
function gate(t){
 const b=pos(bodies[3],t),a=gateRate*t+.7
 return {x:b.x+gateRadius*Math.cos(a),y:b.y+gateRadius*Math.sin(a),t}
}
function localMotion(p){
 const l=bodies[3],b=pos(l,p.t)
 const x=p.x-b.x,y=p.y-b.y,vx=p.vx+b.y*l.w,vy=p.vy-b.x*l.w
 const r=Math.hypot(x,y),h=x*vy-y*vx
 const energy=(vx*vx+vy*vy)/2-l.mu/r
 const e=Math.sqrt(Math.max(0,1+2*energy*h*h/l.mu**2))
 const peri=h*h/(l.mu*(1+e)),apo=energy<0?-l.mu*(1+e)/(2*energy):Infinity
 return {r,h,vx,vy,bound:peri>l.size+2&&apo<arrival}
}
function checkOrbit(p,step){
 // Test the instantaneous ellipse in Lyra's inertial frame every step.
 // Require a continuous quarter turn before allowing a gate crossing.
 const m=localMotion(p)
 if(m.r<=approachDistance)p.approach=true
 if(!m.bound){p.arc=0;return}
 p.arc=clampArc(p.arc+step*m.h/(m.r*m.r))
 if(Math.abs(p.arc)>=Math.PI/2){
  const g=gate(p.t)
  if(Math.hypot(p.x-g.x,p.y-g.y)<=gateWidth)p.end='win'
 }
}
function clampArc(a){return Math.max(-Math.PI/2,Math.min(Math.PI/2,a))}
function tapKick(p,angle,chain){
 const dv=.16*(1+.07*chain)
 const fuel=Math.min(p.fuel,(dry+p.fuel)*(-Math.expm1(-dv/exhaustSpeed)))
 impulse(p,angle,fuel)
 return fuel
}
