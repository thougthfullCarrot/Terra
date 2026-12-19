window.terraArtBase=new URL('./',import.meta.url).href;
await import('./home-buildings.js');
function copperScene(el,city,theme,height){
 const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d'),tags=[...el.querySelectorAll('.beacon')]
 const hash=[...city].reduce((a,b)=>a*23%100003+b.charCodeAt(),0);let seed=hash
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 const towers=[],blocks=[]
 for(let u=-16;u<17;u++)for(let v=-16;v<17;v++){
   const x=(u-v)*41,y=(u+v)*22
   if(Math.abs(x)>820||y<-445||y>440)continue
   const key=u+','+v,spot=-1
   const scale=Math.max(0,1-Math.hypot(x/340,(y+56)/158))
   const stream=theme==='coast'?x+y*.35>136:theme==='lake'?Math.abs(y-13+.32*x)<51:theme==='river'?Math.abs(x-85*Math.sin(y/92+hash)-y*.42)<32:theme==='bayou'?Math.abs(y-45*Math.cos(x/88)+x*.19)<27:false
   const park=theme==='park'&&Math.abs(u)<2||theme==='ridge'&&y<-135||rnd()<.064
   const rail=theme==='rail'&&Math.abs(v)<1
   blocks.push({u,v,x,y,stream,park,rail})
   if(stream||park||rail)continue
   let h=7+rnd()*18+Math.pow(rnd(),1.6)*scale*145*height
   if(spot>=0)h=[68,129,49][spot]
   if(spot<0&&y>0)h=Math.min(h,30+rnd()*40)
   if(spot<0&&rnd()<.53&&h<56){
    for(let du of [-.205,.205])for(let dv of [-.205,.205])if(rnd()>.1)towers.push([u+du,v+dv,.30+rnd()*.07,.30+rnd()*.07,h*(.25+rnd()*.7),-1,rnd()])
   }else towers.push([u,v,.50+rnd()*.26,.51+rnd()*.24,h,spot,rnd()])
 }
 towers.sort((a,b)=>a[0]+a[1]-b[0]-b[1])
 function paint(){
  const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
  if(!w||!h)return
  canvas.width=w*dpr;canvas.height=h*dpr
  const sc=Math.min(w/640,h/363)
  ctx.setTransform(sc*dpr,0,0,sc*dpr,w*dpr*.51,h*dpr*.643)
  seed=hash+4
  const P=(u,v,z=0)=>[(u-v)*41,(u+v)*22-z]
  function line(pts,c,l=.6,fill=null){
    ctx.beginPath();for(let p of pts)ctx.lineTo(...p)
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(c){ctx.strokeStyle=c;ctx.lineWidth=l;ctx.stroke()}
  }
  function square(u,v,a,b,z){
    return [P(u-a/2,v-b/2,z),P(u+a/2,v-b/2,z),P(u+a/2,v+b/2,z),P(u-a/2,v+b/2,z)]
  }
  function glow(x,y,r,c){
   let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'#f9641500');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  ctx.fillStyle='#11161c';ctx.fillRect(-850,-480,1700,1000)
  for(let {u,v,x,y,stream,park,rail} of blocks){
   if(stream){line(square(u,v,.5*2.02,1.01,0),null,0,'#164254');for(let i=0;i<8;i++){let X=x+rnd()*35-18,Y=y+rnd()*16-8;line([[X,Y],[X+5,Y-1]],'#9ae9f366',.8)}continue}
   if(park){line(square(u,v,.93,.93,0),'#556e5b',.6,theme==='ridge'?'#725340':'#284938');for(let i=0;i<12;i++){const p=P(u+rnd()*.7-.35,v+rnd()*.7-.35);line([p,[p[0],p[1]-6]],'#76ac72',3)}continue}
   if(rail){for(let i=-2;i<=2;i++)line([P(u-.5,v+i*.18),P(u+.5,v+i*.18)],'#e7a871',1);continue}
   line(square(u,v,.88,.88,0),'#677777',.55,'#252c31')
   for(let j=0;j<3;j++){
    const p=P(u+rnd()-.5,v+.495)
    line([p,[p[0]+2,p[1]+1]],rnd()<.32?'#ed9957':'#85939e',.7)
   }
  }
  function solid(u,v,a,b,z,t,hot,lite,glass=true){
   const [q,r,s,l]=square(u,v,a,b,z),[Q,R,S,L]=square(u,v,a,b,t)
   let edge=hot?'#ffae69':'#72808c9c'
   line([l,s,S,L],edge,.55,hot?'#a84619':lite?'#262f38':'#1c232c')
   line([s,r,R,S],edge,.55,hot?'#813213':lite?'#161c23':'#10151b')
   if(glass){
    for(let j=z+2;j<t-1;j+=3.4){
     let [,br,bs,bl]=square(u,v,a,b,j)
     line([bl,bs,br],hot?'#ffae5b':lite?'#556574':'#414c59',hot?1.25:.65)
     for(let k=0;k<(hot?5:2);k++){
      let f=rnd(),d=rnd()<.5?br:bl
      let x=bs[0]*(1-f)+f*d[0],y=bs[1]*(1-f)+f*d[1]
      line([[x,y],[x+1.3,y+(d===bl?.7:-.7)]],hot?'#ffe3a3':rnd()<.22?'#ffbb7f':'#8a959f',.92)
     }
    }
    for(let j=.1;j<1;j+=.15)for(let [a1,a2] of [[l,L],[r,R]]){
      const x=s[0]+(a1[0]-s[0])*j,y=s[1]+(a1[1]-s[1])*j
      line([[x,y],[x,y-t+z]],hot?'#632e1877':'#02081088',.8)
    }
   }
   line([Q,R,S,L],hot?'#ffe1aa':'#8c98a2',.65,hot?'#ff9345':lite?'#46515d':'#323e4a')
   line(square(u,v,a*.88,b*.88,t+.1),edge,.45,hot?'#f57c29':'#161e2745')
  }
  for(let [u,v,a,b,h1,s,r] of towers){
   let hot=s>=0,light=r>.5,x=(u-v)*41,y=(u+v)*22
   if(hot)glow(x,y,68,'#ff6912bf')
   if(h1>40){
    solid(u,v,.81,.81,0,10,hot,light)
    if(r<.43||hot){
     solid(u,v,a,b,10,h1*.79,hot,light)
     a*=.8;b*=.83;solid(u,v,a,b,h1*.79,h1,hot,light)
    }else solid(u,v,a,b,10,h1,hot,light)
   }else solid(u,v,a,b,0,h1,hot,light)
   solid(u,v,a*.39,b*.42,h1,h1+2.5,hot,false,false)
   if(h1>75&&r>.45)line([[x,y-h1],[x,y-h1-13]],'#bbc5d3',.7)
   if(hot){
     glow(x,y-h1*.55,h1*.65,'#ff701c70')
     const tag=tags[s];if(!tag)continue;tag.style.left=w*.51+x*sc+'px';tag.style.top=h*.643+(y-h1-6)*sc+'px'
   }
  }
 }
 const obs=new ResizeObserver(paint);obs.observe(el);paint()
 const off=matchMedia('(prefers-reduced-motion:reduce)').matches
 if(!off){
 el.onpointermove=e=>{const r=el.getBoundingClientRect();el.style.translate=(.5-(e.clientX-r.left)/r.width)*15+'px '+(.5-(e.clientY-r.top)/r.height)*10+'px'}
 el.onpointerleave=()=>el.style.translate=''
 }
 return ()=>obs.disconnect()
}


function drawBldgs(c,items,w,h,tilt,angle){
 const g=window.houGL
 g.paint(items,w,h,tilt,angle)
 c.width=g.canvas.width;c.height=g.canvas.height
 c.getContext('2d').drawImage(g.canvas,0,0)
}
function showcaseNews(c,id){
 const deal=id==='deal',g=window.houGL,type={lake:15,power:2,center:1,lee:3,hess:5,deal:5,oro:7,retail:7}[id]
 let angle=.53,drag
 c.style.filter='drop-shadow(0 14px 12px #0009)'
 const paint=()=>{
  if(!c.isConnected){ro.disconnect();return}
  const w=c.clientWidth,h=c.clientHeight
  if(!w||!h)return
  const tall=type===5||type===3
  const size=deal?Math.min(w*.57,h*1.09):Math.min(w*.94,h*(tall?1.18:1.42))
  drawBldgs(c,[{x:w*(deal?.75:.5),y:h*(tall?.61:.54),size,t:type}],w,h,tall?.49:.58,angle)
 }
 const ro=new ResizeObserver(paint)
 g.ready.then(()=>{ro.observe(c);paint()})
 if(!deal){
  c.tabIndex=0;c.style.cursor='grab';c.style.touchAction='pan-y'
  c.setAttribute('aria-label','Illustrative model. Drag or use arrow keys to rotate.')
  c.onpointerdown=e=>{drag=[e.clientX,angle];c.setPointerCapture(e.pointerId)}
  c.onpointermove=e=>{if(drag){angle=drag[1]+(e.clientX-drag[0])/115;paint()}}
  c.onlostpointercapture=()=>drag=null
  c.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();angle+=e.key==='ArrowRight'?.23:-.23;paint()}}
 }
}
function marketArt(el,city){
 const presets={
  'San Antonio':[9,1,16],
  Houston:[3,4,11],
  Dallas:[6,1,16],
  Austin:[11,3,5],
  'Fort Worth':[6,9,18],
  'College Station':[8,3,1],
  'El Paso':[2,8,17],
  Galveston:[13,8,14],
  Midland:[4,12,8],
  'New Braunfels':[5,8,17],
  Lubbock:[6,3,2]
 }
 const types=presets[city],g=window.houGL
 el.dataset.types=types.join(',')

 if(!g?.district)return fallbackCity(el,city)
 return renderMarket(el,city,types,g.district,g.bank)
}

function fallbackCity(el,city){
 el.classList.add('is-built')
 const stop=copperScene(el,city,'river',.8)
 el.querySelectorAll('.beacon').forEach((tag,j)=>{tag.style.left=(24+27*j)+'%';tag.style.top=(j===1?40:66)+'%'})
 return stop
}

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
function renderMarket(el,city,types,district,bank){
 const c=el.querySelector('canvas'),ctx=c.getContext('2d')
 const lights=document.createElement('canvas'),ink=lights.getContext('2d')
 lights.setAttribute('aria-hidden','true');el.append(lights)
 const tags=[...el.querySelectorAll('.beacon')]
 const reduce=matchMedia('(prefers-reduced-motion:reduce)')
 const seed=[...city].reduce((a,b)=>a*31%104729+b.charCodeAt(0),17)
 let fallback,alive=true,sky=null,visible=true,raf=0,last=0,w,h,P,project
 const cars=Array.from({length:21},(_,i)=>({offset:(seed+i*41.79)%94,dir:i%2?1:-1,speed:1.2+(i%5)*.3,z:[5.04,5.74,-8.56,-7.59,13.76,14.85][i%6]}))
 function move(now){
  raf=0
  if(!alive||!project||!visible||reduce.matches)return
  if(now-last>48){
   last=now;ink.clearRect(0,0,w,h)
   for(const car of cars){
    const X=(car.offset+now*.001*car.speed)%94-47
    if(Math.abs(X)>43)continue
    const [x,y]=project(X*car.dir,car.z,.13)
    ink.fillStyle=car.dir===1?'#ffbb75':'#ff7555'
    ink.shadowColor=ink.fillStyle;ink.shadowBlur=4
    ink.fillRect(x,y,P*.33,1.32)
   }
  }
  raf=requestAnimationFrame(move)
 }
 function restart(){
  cancelAnimationFrame(raf);raf=0
  if(!reduce.matches&&visible&&alive)raf=requestAnimationFrame(move)
  else if(w)ink.clearRect(0,0,w,h)
 }
 function draw(){
  if(!alive||!sky||!el.isConnected)return
  w=el.clientWidth;h=el.clientHeight
  if(!w||!h)return
  const dpr=Math.min(devicePixelRatio||1,1.6)
  for(const node of [c,lights]){
   node.width=Math.round(w*dpr);node.height=Math.round(h*dpr)
   node.getContext('2d').setTransform(dpr,0,0,dpr,0,0)
  }
  paintHorizon(ctx,city,w,h,seed)
  ctx.drawImage(district.skyline(sky,w,h,0),0,0,w,h)
  paintWater(ctx,w,h,city,seed)
  const street=district.street(types,w,h,seed)
  P=street.P;project=street.project
  const land=document.createElement('canvas')
  land.width=c.width;land.height=c.height
  const a=land.getContext('2d')
  a.drawImage(street.image,0,0,c.width,c.height)
  a.globalCompositeOperation='destination-in'
  const fade=a.createLinearGradient(0,c.height*.478,0,c.height*.59)
  fade.addColorStop(0,'transparent');fade.addColorStop(1,'black')
  a.fillStyle=fade;a.fillRect(0,0,c.width,c.height)
  ctx.drawImage(land,0,0,w,h)
  const haze=ctx.createLinearGradient(0,h*.35,0,h*.69)
  haze.addColorStop(0,'#0a0e1500');haze.addColorStop(.37,'#18212d21');haze.addColorStop(.61,'#29334455');haze.addColorStop(1,'#00000000')
  ctx.fillStyle=haze;ctx.fillRect(0,0,w,h)
  for(const z of [-7,6.65,12.54])for(const X of [-44,-22,0,22,44])for(const i of [-8,0,8]){
   const [x,y]=project(X+i,z-.23,1.63)
   const lamp=ctx.createRadialGradient(x,y,0,x,y,P*.8)
   lamp.addColorStop(0,'#ffdfa1ec');lamp.addColorStop(.14,'#ffb25e77');lamp.addColorStop(1,'#ff945200')
   ctx.fillStyle=lamp;ctx.fillRect(x-P,y-P,2*P,2*P)
  }
  const shade=ctx.createLinearGradient(0,h*.8,0,h)
  shade.addColorStop(0,'transparent');shade.addColorStop(1,'#090b0ef0')
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  tags.forEach((tag,j)=>{
   const t=types[j],mesh=bank.get(t)
   if(mesh&&!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
   const height=mesh?.geometry.boundingBox?.max.y||3.3
   const [x,y]=project((j-1)*22+(t===4?-1.3:t===5?-2.7:0),t===4?-2:-1,height)
   const [cx,cy]=project((j-1)*22,0,0)
   const hit=tag.querySelector('i')||tag.appendChild(document.createElement('i'))
   hit.setAttribute('aria-hidden','true')
   Object.assign(hit.style,{left:'calc(50% + '+(cx-x)+'px)',width:17.4*P+'px',height:cy-y+P*3.5+'px'})
   tag.style.left=x+'px';tag.style.top=(y-1)+'px'
   tag.style.setProperty('--leader',Math.max(11,Math.min(27,y-h*.474-24))+'px')
  })
  el.classList.add('is-built')
  restart()
 }
 const obs=new ResizeObserver(draw)
 const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;restart()})
 Promise.all([district.sky(city),window.houGL.ready]).then(([s])=>{
  if(!alive)return
  sky=s;obs.observe(el);io.observe(el);reduce.addEventListener('change',restart)
 }).catch(err=>{if(alive){console.warn('Could not load skyline',err);fallback=fallbackCity(el,city)}})
 return ()=>{alive=false;fallback?.();cancelAnimationFrame(raf);obs.disconnect();io.disconnect();reduce.removeEventListener('change',restart)}
}

const scenes=new WeakMap()
function marketPanorama(host,city){
 scenes.get(host)?.()
 const g=window.houGL?.district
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
 scenes.set(host,()=>{alive=false;ro.disconnect()})
 if(!g){ro.observe(c);return}
 (statewide?Promise.all([g.sky('Dallas'),g.sky('San Antonio')]):g.sky(city)).then(s=>{
  if(!alive||!host.isConnected)return
  sky=s;ro.observe(c)
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)c.animate([{opacity:.3},{opacity:1}],{duration:360})
 }).catch(()=>{if(alive)ro.observe(c)})
}

export {marketArt,drawBldgs,showcaseNews,marketPanorama};
