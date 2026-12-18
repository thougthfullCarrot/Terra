// Panorama, distant buildings, then the lit foreground. All geometry is rendered
// on demand, so only the tiny traffic canvas needs to animate after loading.
function paintHorizon(ctx,city,w,h,seed){
 let value=seed
 const rnd=()=>((value=value*16807%2147483647)/2147483647)
 const grad=ctx.createLinearGradient(0,0,0,h*.51)
 const blue=['Houston','Galveston','Dallas','Austin'].includes(city)
 const sky=blue?['#0a101c','#19283f','#3c516e','#956565','#efa161']:['#0b101b','#20293e','#664958','#cc7451','#ffb95f']
 sky.forEach((c,i)=>grad.addColorStop([0,.3,.57,.78,1][i],c))
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h*.52)
 const x=w*(city==='San Antonio'?.69:.3+rnd()*.46),y=h*.41
 const glow=ctx.createRadialGradient(x,y,0,x,y,h*.58)
 glow.addColorStop(0,'#ffcc79');glow.addColorStop(.23,'#ff9c4e88');glow.addColorStop(.74,'#ff74350e');glow.addColorStop(1,'#ff793900')
 ctx.fillStyle=glow;ctx.fillRect(0,0,w,h*.5)
 for(let i=0;i<96;i++){
  const s=rnd()*.96+.15
  ctx.fillStyle='rgba(228,238,255,'+rnd()*.62+')';ctx.fillRect(w*rnd(),h*rnd()*.26,s,s)
 }
 for(let i=0;i<110;i++){
  const X=rnd()*w,Y=(.125+rnd()*.251)*h
  ctx.fillStyle=i%3?'#ffc9a510':'#39293617'
  ctx.beginPath();ctx.ellipse(X,Y,4+rnd()*w*.1,.23+rnd()*.95,-.036,0,Math.PI*2);ctx.fill()
 }
 if(city==='El Paso'||city==='Austin'||city==='San Antonio'||city==='New Braunfels'){
  const pass=city==='El Paso'
  for(let l=0;l<3;l++){
   ctx.beginPath();ctx.moveTo(0,h*.5)
   for(let k=0;k<=160;k++){
    const f=k/160
    const ridge=pass?.12+.105*Math.sin(f*6.8-.44)+.06*Math.sin(f*14)+.03*Math.sin(f*33)+rnd()*.018:.052+.025*Math.sin(f*16+seed)+.012*Math.sin(f*40)+rnd()*.007
    ctx.lineTo(f*w,h*(.416-ridge*(1-l*.29)+l*.015))
   }
   ctx.lineTo(w,h*.5);ctx.closePath();ctx.fillStyle=['#48354795','#4c3949c0','#272330'][l];ctx.fill()
  }
  if(pass)for(let i=0;i<10;i++){
   const a=-Math.PI*.5+i*Math.PI/5
   ctx.fillStyle='#fff2b4';ctx.fillRect(.254*w+Math.cos(a)*(i%2?3:7),h*.27+Math.sin(a)*(i%2?3:7),1.5,1.5)
  }
 }
}
function paintWater(ctx,w,h,city,seed){
 const wet=['Galveston','Austin','Houston','San Antonio','New Braunfels'].includes(city)
 const y=.452*h
 let val=seed
 const rnd=()=>((val=val*16807%2147483647)/2147483647)
 ctx.fillStyle=wet?'#223545':'#152130';ctx.fillRect(0,y,w,h-y)
 if(wet){
  ctx.save()
  ctx.translate(0,2*y);ctx.scale(1,-1);ctx.globalAlpha=.34
  ctx.drawImage(ctx.canvas,0,0,ctx.canvas.width,ctx.canvas.height*.452,0,0,w,y)
  ctx.restore()
 }
 for(let j=0;j<167;j++){
  const x=w*rnd(),d=rnd(),c=j%4?'#ffc379':'#a2d8f4'
  ctx.fillStyle=c;ctx.fillRect(x,y-1-rnd()*5,.65+rnd()*1.6,1)
  for(let i=0;i<9;i++){
   ctx.globalAlpha=.54*(1-i/10)*rnd()
   ctx.fillRect(x+rnd()*5-3,y+i*d*h*.014,1+rnd()*(wet?5:2),.77)
  }
 }
 ctx.globalAlpha=1
 if(city==='Austin'||city==='Houston'||city==='San Antonio'||city==='Dallas'){
  const Y=y+h*.036
  ctx.fillStyle='#111921';ctx.fillRect(0,Y,w,3.7)
  for(let k=0;k<w;k+=w/17){
   ctx.fillRect(k,Y,4,h*.04)
   ctx.fillStyle='#ffcb81';ctx.fillRect(k,Y-3,2,1.4)
   ctx.fillStyle='#111921';ctx.fillRect(k,Y-2,1,3)
   ctx.beginPath();ctx.moveTo(k,Y+16);ctx.quadraticCurveTo(k+w/34,Y-7,k+w/17,Y+16);ctx.lineTo(k+w/17,Y+2);ctx.lineTo(k,Y+2);ctx.fill()
  }
 }
}
let stopMarketScene
function marketPanorama(host,city){
 stopMarketScene?.()
 const g=window.cityRenderer?.district
 const c=host.querySelector('canvas')||document.createElement('canvas')
 if(!c.parentNode)host.prepend(c)
 c.className='mk-panorama'
 c.setAttribute('aria-hidden','true')
 const statewide=city==='All cities'
 let alive=true,sky
 const seed=[...city].reduce((a,b)=>a*31%104729+b.charCodeAt(0),17)
 const ctx=c.getContext('2d')
 function draw(){
  if(!alive||!host.isConnected)return
  const w=c.clientWidth,h=c.clientHeight,d=Math.min(1.6,devicePixelRatio||1)
  if(!(w&&h))return
  c.width=w*d;c.height=h*d
  const V=h/.558,W=Math.max(w,V*1.35)
  const compact=host.classList.contains('mk-toolintro')
  const center=compact?.61:w<560?.60:.685
  const area=Math.min(w*(w<560?.96:.77),h*3.25)
  const x=w*center-area*.53
  ctx.setTransform(d,0,0,d,0,0)
  paintHorizon(ctx,city,w,V,seed)
  if(sky){
   if(statewide){
    const split=x+area*.52
    for(let i=0;i<2;i++){
     const span=area*.86
     const img=g.skyline(sky[i],span,V,0)
     ctx.save()
     ctx.beginPath()
     ctx.rect(i?split:0,0,i?w-split:split,h)
     ctx.clip()
     ctx.drawImage(img,split-span*(i?.46:.65),0,span,V)
     ctx.restore()
    }
   }else ctx.drawImage(g.skyline(sky,area,V,0),x,0,area,V)
  }
  paintWater(ctx,w,V,city,seed)
  const shade=ctx.createLinearGradient(0,h*.84,0,h)
  shade.addColorStop(0,'transparent');shade.addColorStop(1,'#090d15c9')
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  c.dataset.market=city
  if(sky)c.dataset.render='skyline'
 }
 const ro=new ResizeObserver(draw)
 stopMarketScene=()=>{alive=false;ro.disconnect()}
 if(!g){ro.observe(c);return}
 (statewide?Promise.all([g.sky('Dallas'),g.sky('San Antonio')]):g.sky(city)).then(s=>{
  if(!alive||!host.isConnected)return
  sky=s;ro.observe(c)
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)c.animate([{opacity:.3},{opacity:1}],{duration:360})
 }).catch(()=>{if(alive)ro.observe(c)})
}
