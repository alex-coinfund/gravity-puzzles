const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
let W,H,dpr
function randomSource(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function sheet(w,h=w){const s=document.createElement('canvas');s.width=w;s.height=h;return s}
function dot(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill()
}
function glow(c,x,y,r,color){
 let g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(c,x,y,r,g)
}
const random=randomSource(678),noiseMap=Float32Array.from({length:65536},random)
function noise(x,y){
 let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
 u*=u*(3-2*u);v*=v*(3-2*v)
 const n=(i+256*j)&65535
 return ((1-u)*noiseMap[n]+u*noiseMap[n+1&65535])*(1-v)+v*((1-u)*noiseMap[n+256&65535]+u*noiseMap[n+257&65535])
}
function cloud(x,y){
 let value=0
 for(let s=.52;s>.014;s*=.5){value+=s*noise(x,y);x=x*2.08+27;y=y*2.08}
 return value
}
const sky=sheet(1100,1400)
function makeSky(){
 const c=sky.getContext('2d'),img=c.createImageData(sky.width,sky.height),data=img.data
 for(let y=0,i=0;y<sky.height;y++)for(let x=0;x<sky.width;x++,i+=4){
  const u=x/410,v=y/410,n=cloud(u+4,v+1),f=cloud(3*u+n,3*v+n)
  const dist=v+1.24*u-3.1+(n-.5)*1.6
  const dust=Math.exp(-dist*dist*4)*Math.max(0,f-.32)*n
  const g=random()*4
  data[i]=3+g+8*n+66*dust;data[i+1]=6+g+14*n+105*dust;data[i+2]=15+g+23*n+135*dust;data[i+3]=255
 }
 c.putImageData(img,0,0)
 for(let i=0;i<6800;i++){
  const x=random()*sky.width,y=random()*sky.height,a=random()**5
  c.globalAlpha=.16+a*.68
  let color=i%4?'#b8dafa':'#ffce98'
  if(a>.95){glow(c,x,y,6,color+'66');dot(c,x,y,1.3,color)}
  dot(c,x,y,.32+a*.52,color)
 }
}
function texture(i){
 const s=sheet(320),c=s.getContext('2d'),img=c.createImageData(320,320)
 const palette=[[255,152,70],[166,144,211],[238,143,80],[82,180,215],[120,255,226]][i]
 for(let j=0;j<320;j++)for(let l=0;l<320;l++){
  let x=(l-159.5)/160,y=(j-159.5)/160,r=x*x+y*y
  if(r>1)continue
  let z=Math.sqrt(1-r),u=x+.17*z,v=y+.21*z
  let n=cloud(u*6,v*6),m=cloud(u*16+n,v*16+n)
  let albedo=i===2?noise(x+n*.3,50*v+1.2*n)+.3*Math.sin(v*18):i===3?cloud(u*4,v*4+n*1.5):n
  let light=Math.pow(Math.max(0,-x*.88+z*.44),.6)
  let b=(.16+light)*(.62+albedo*.62+m*.22)
  let rim=Math.pow(1-z,3)*.65
  for(let k=0;k<3;k++){
   let val=palette[k]*(b+rim)+[7,10,20][k]+light**5*40
   if(i===0)val=palette[k]+(n*.45+m*.55-.38)*[55,210,310][k]+z*36+rim*70+12*random()
   if(i===4)val=palette[k]*(.8+n*.5)+z**9*180
   img.data[(j*320+l)*4+k]=val
  }
  img.data[(j*320+l)*4+3]=255
 }
 c.putImageData(img,0,0);return s
}
const worlds=Array.from({length:5},(_,i)=>texture(i))
const sun=sheet(900),sc=sun.getContext('2d')
sc.translate(450,450)
for(const [r,a] of [[450,'3a'],[290,'56'],[180,'aa'],[130,'ff']])glow(sc,0,0,r,'#ff873d'+a)
for(let i=0;i<13000;i++){
 const a=random()*TAU,r=99+random()**5*(11+56*noise(17*Math.cos(a),17*Math.sin(a)))
 sc.rotate(a);sc.strokeStyle='#ffae5110';sc.beginPath();sc.moveTo(98,0);sc.lineTo(r,(r-98)*.1);sc.stroke();sc.rotate(-a)
}
function world(i,x,y,r,t){
 const c=ctx
 c.save();c.translate(x,y)
 if(!i){c.rotate(t*.018);c.drawImage(sun,-4.5*r,-4.5*r,9*r,9*r)}
 if(i===4)glow(c,0,0,r*3.4,'#61ffdfa8')
 if(i>0&&i<4)c.rotate(bodies[i].a+bodies[i].w*t+rotation)
 function rings(from){
  c.save();c.rotate(-.43);c.scale(1,.32)
  for(let j=0;j<8;j++){c.beginPath();c.arc(0,0,r*(1.28+j*.08),from,from+Math.PI);c.strokeStyle=j===5?'#b8e3ff18':'#b8e3ff91';c.lineWidth=r*.067;c.stroke()}
  c.restore()
 }
 if(i===3)rings(Math.PI)
 c.drawImage(worlds[i],-r,-r,r*2,r*2)
 if(i===3)rings(0)
 c.restore()
}
makeSky()
// Short curved streamers at the limb, drawn only once into the corona.
for(let j=0;j<90;j++){
 const a=random()*TAU,d=4+random()**3*25
 sc.rotate(a)
 for(let i=0;i<24;i++){
  sc.beginPath();sc.moveTo(98,0)
  sc.bezierCurveTo(100+d+random()*5,-d,100+d,d*1.3,96,d*.9)
  sc.strokeStyle='#ffae5513';sc.lineWidth=.68;sc.stroke()
 }
 sc.rotate(-a)
}

function drawGate(t,s,launch){
 const g=screen(gate(t)),l=targets[3],open=Math.abs(launch.arc)>=Math.PI/2
 const radius=Math.max(5,gateWidth*s),violet='#dfaaff'
 circle(l.x,l.y,gateRadius*s,violet+'65',1,[1,4])
 ctx.save()
 ctx.translate(g.x,g.y)
 ctx.rotate(gateRate*t+rotation)
 glow(ctx,0,0,radius*2.7,violet+(open?'88':'50'))
 ctx.shadowBlur=8;ctx.shadowColor=violet
 for(let i=0;i<3;i++){
  ctx.rotate(TAU/3)
  ctx.strokeStyle=open?'#fff2ff':violet
  ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,radius,.21,TAU/3-.21);ctx.stroke()
 }
 if(!open)dot(ctx,0,0,1.8,violet)
 ctx.restore()
 if(focus===3&&player.end!=='win'){
  ctx.save()
  ctx.font='500 11px system-ui';ctx.textAlign='center';ctx.fillStyle=violet
  ctx.fillText('EXIT',g.x,g.y+(g.y>l.y?radius+15:-radius-7))
  ctx.restore()
 }
 const meet=prediction.gateMeet
 if(meet&&!player.end){
  const f=screen(meet)
  ctx.globalAlpha=visibility(meet.t)
  circle(f.x,f.y,radius,violet,1.4,[3,3])
  line([f,screen(meet.at)],violet,.9,[2,4])
  ctx.globalAlpha=1
 }
}

// Stable seeds keep the trajectories independent of frame rate.
const dustSeed=randomSource(813)
const dust=Array.from({length:126},()=>[dustSeed(),dustSeed(),dustSeed()])
function drawEnding(q,r,time){
 const win=player.end==='win',lost=player.end==='lost'
 const center=win?screen(gate(player.t)):q
 const u=Math.min(time/.55,1),ease=u*u*(3-2*u)
 const fade=Math.max(0,1-time/3)
 ctx.save()
 ctx.translate(center.x,center.y)
 if(u<1)world(4,(q.x-center.x)*(1-ease),(q.y-center.y)*(1-ease),r*(1-ease),player.t)
 ctx.globalCompositeOperation='lighter'
 if(win){
  const pulse=Math.sin(Math.PI*Math.min(1,time/2.5))**2
  glow(ctx,0,0,36+80*pulse,'#9860ff59')
  glow(ctx,0,0,12+32*pulse,'#83ffe78c')
  for(const offset of [0,.38,.76]){
   const k=clamp((time-offset)/2.1,0,1)
   ctx.globalAlpha=Math.sin(Math.PI*k)*(1-k)
   circle(0,0,7+125*(1-(1-k)**2),offset?'#c198ff':'#8dffdb',1.45)
  }
  ctx.globalAlpha=1
  for(const [a,b,c] of dust){
   const k=clamp((time-.35*b)/2.45,0,1)
   const d=(42+80*b)*Math.sqrt(k),angle=TAU*a+2.7*k
   ctx.globalAlpha=Math.sin(Math.PI*k)**2
   dot(ctx,Math.cos(angle)*d,Math.sin(angle)*d,.6+c,c>.5?mint:'#ebc6ff')
  }
 }else{
  const body=targets[bodies.findIndex(b=>b.name===player.end)]
  const normal=lost?rotate(player.vx,player.vy):{x:q.x-body.x,y:q.y-body.y}
  ctx.rotate(Math.atan2(normal.y,normal.x))
  if(lost){
   ctx.globalAlpha=fade
   glow(ctx,130*time,0,29,'#7acaff55')
  }else{
   ctx.globalAlpha=fade**4
   glow(ctx,0,0,44+time*24,'#ff9944aa')
   glow(ctx,0,0,16,'#ffedccff')
  }
  for(const [a,b,c] of dust){
   const k=Math.min(1,time/(1.1+b*1.8))
   const d=(lost?240:95)*(.12+c)*k
   const theta=(a-.5)*(lost ? .28 : 2.9)
   const x=d*Math.cos(theta)-(lost?0:68*k*k),y=d*Math.sin(theta)
   ctx.globalAlpha=(1-k)**2*(lost ? .42 : .86)
   const color=lost?'#b4e6ff':c>.5?'#ffc478':'#ff7744'
   if(lost)line([{x,y},{x:x+29*k,y}],color,1)
   else dot(ctx,x,y,.6+1.4*c,color)
  }
 }
 ctx.restore()
}
