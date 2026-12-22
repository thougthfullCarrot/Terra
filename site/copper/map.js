function drawProject(ctx,w,h,index,t,x,y,light){
  if(!(w>1&&h>1))return
  const PI=Math.PI, sin=Math.sin, cos=Math.cos, min=Math.min,max=Math.max
  function step(start,end){const p=max(0,min(1,(t-start)/(end-start)));return p*p*(3-2*p)}
  const a=(33+x*24-11*(1-step(0,.91)))*PI/180
  const pitch=(28+y*8+6*(1-step(0,.9)))*PI/180
  const c=cos(a),s=sin(a),f=sin(pitch),u=cos(pitch)
  const W=154,D=108,depth=W*s+D*c
  const scale=min(.927*w/(W*c+D*s),.927*h/(depth*f+([4,5,6].includes(index)?40:13)))
  const ox=w*.5-((W*c-D*s)*.5)*scale,oy=h*.5-(depth*f+([4,5,6].includes(index)?-18:3))*.5*scale
  const half=PI*2
  const sx=(X,Y)=>ox+(X*c-Y*s)*scale,sy=(X,Y,Z)=>oy+((X*s+Y*c)*f-Z*u)*scale
  const path=(pts,fill,stroke,l=.35)=>{
    if(!pts.length)return
    ctx.beginPath()
    for(let i=0;i<pts.length;i++){
      const [X,Y,Z=0]=pts[i],px=sx(X,Y),py=sy(X,Y,Z)
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py)
    }
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=max(.35,l*scale);ctx.stroke()}
  }
  const rect=(X,Y,A,B,Z,col)=>path([[X,Y,Z],[X+A,Y,Z],[X+A,Y+B,Z],[X,Y+B,Z]],col)
  const line=(pts,col,width)=>path(pts,null,col,width)
  const front=(X,Y,Z,A,B,col)=>path([[X,Y,Z],[X+A,Y,Z],[X+A,Y,Z+B],[X,Y,Z+B]],col)
  const side=(X,Y,Z,A,B,col)=>path([[X,Y,Z],[X,Y+A,Z],[X,Y+A,Z+B],[X,Y,Z+B]],col)
  function box(X,Y,Z,A,B,H,top,face,edge){
    if(H<=0)return
    side(X+A,Y,Z,B,H,edge)
    front(X,Y+B,Z,A,H,face)
    rect(X,Y,A,B,Z+H,top)
  }
  const disc=(X,Y,Z,A,B,col)=>{
    ctx.beginPath()
    ctx.save()
    ctx.transform(c*scale,s*f*scale,-s*scale,c*f*scale,sx(X,Y),sy(X,Y,Z))
    ctx.ellipse(0,0,A,B,0,0,half)
    ctx.restore()
    ctx.fillStyle=col;ctx.fill()
  }
  const oval=(X,Y,A,B,col,phase=0)=>{
    const pts=[]
    for(let i=0;i<32;i++){const p=half*i/32,r=1+.12*sin(p*3+phase)+.08*sin(p*2+1.6*phase);pts.push([X+A*r*cos(p),Y+B*r*sin(p)])}
    path(pts,col)
  }
  function blockShadow(X,Y,A,B,l){
    path([[X,Y],[X+A,Y],[X+A+l,Y+l*.48],[X+A+l,Y+B+l*.48],[X+l,Y+B+l*.48],[X,Y+B]],'#142e3042')
    path([[X,Y],[X+A,Y],[X+A+2,Y+1],[X+A+2,Y+B+1],[X+1,Y+B+1],[X,Y+B]],'#021e2930')
  }
  ctx.save()
  ctx.lineJoin='round';ctx.lineCap='round'
  const ground=index?'#8fae8d':'#7cb17a'
  ctx.shadowColor=light?'#1126265a':'#000c'
  ctx.shadowBlur=min(w,h)*.068
  ctx.shadowOffsetY=h*.042
  rect(1,1,W-2,D-2,-7,'#0d2c31')
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.shadowColor='transparent'
  box(0,0,-7,W,D,4.1,'#284b4b','#23474a','#102e34')
  box(0,0,-2.9,W,D,.7,'#728770','#bb995e','#907d4b')
  box(0,0,-2.2,W,D,2.2,ground,'#49796b','#315c53')
  rect(.35,.35,W-.7,D-.7,0,index?'#98b799':'#85b874')
  for(let i=1;i<15;i+=2)rect(i*10,0,5.5,D,0,index?'#e8efde11':'#d8f4a323')
  const scene=[]
  function queue(X,Y,draw){scene.push([s*X+c*Y,draw])}
  function tree(X,Y,H,n=0){
    const k=.19+.81*step(.08+((X*2+Y*7)%11)*.038,.75+((X+Y)%3)*.065)
    H*=k
    const radius=H*(n===2?.23:.31)
    disc(X+H*.19,Y+H*.13,.04,radius*1.32,radius*.81,'#233e383f')
    queue(X,Y,()=>{
      const palettes=[['#8bbf70','#4e945d','#2b7051','#215e49','#16483f'],['#b4cb75','#78ad62','#448951','#37784c','#255942'],['#63ab83','#388268','#216252','#195346','#133e39']]
      const col=palettes[n]
      line([[X,Y,.02],[X,Y,H*.52]],'#654c36',H*.073)
      const turn=(X+Y)%5*.2
      const ring=(z,b)=>Array.from({length:7},(_,i)=>[X+b*radius*cos(half*i/7+turn),Y+b*radius*sin(half*i/7+turn),H*z])
      const lo=ring(.28,.6),mid=ring(n===2?.47:.61,1),cap=ring(n===2?.64:.86,.7)
      for(let j=0;j<7;j++){
        const v=(j+1)%7,p=half*(j+.5)/7+turn
        if(s*cos(p)+c*sin(p)<-.04)continue
        const lightSide=cos(p)<-.15?0:cos(p)<.65?1:2
        path([lo[j],lo[v],mid[v],mid[j]],col[lightSide+2])
        path([mid[j],mid[v],cap[v],cap[j]],col[lightSide+1])
      }
      for(let j=0;j<7;j++)path([cap[j],cap[(j+1)%7],[X,Y,H]],col[cos(half*(j+.5)/7+turn)<-.05?0:1])
    })
  }
  function car(X,Y,col){
    disc(X+2,Y+3,.03,2.4,3.7,'#0d282c75')
    queue(X,Y,()=>{
      box(X,Y,.1,3.4,6,1.05,col,col,'#405457')
      box(X+.24,Y+1.25,1.15,2.92,3.5,.94,col,'#274750','#263f45')
      front(X+.2,Y+6,.6,.62,.32,'#ffe1aa')
      front(X+2.5,Y+6,.6,.62,.32,'#ffe1aa')
    })
  }
  function park(X,Y,n){
    rect(X-.65,Y-.65,n*5+1.3,10.4,0,'#e8e2c8')
    rect(X,Y,n*5,9,0,'#526565')
    for(let i=1;i<n;i++)rect(X+i*5,Y,.26,8.8,0,'#dfdfc6')
    for(let i=0;i<n;i++)if((i+1)%4&&i!==1)car(X+i*5+.7,Y+1,['#efe3c9','#45606a','#f7f3d8','#8aa9a8','#ce6c42','#e9d2ab'][i%6])
  }
  function flag(X,Y,delay){
    const H=11*step(delay,delay+.23)
    if(H<.1)return
    disc(X,Y,.05,1.2,1,'#edfad7')
    queue(X,Y,()=>{
      line([[X,Y,0],[X,Y,H]],'#fffbe5',.5)
      path([[X,Y,H],[X+4.8,Y,H-1.5],[X,Y,H-3.3]],'#f35936')
    })
  }
  function table(X,Y){
    const k=step(.63,.94),z=k*6
    if(k<.02)return
    disc(X+2,Y+2,.1,3.1,3.1,'#54422235')
    queue(X,Y,()=>{
      line([[X,Y,.2],[X,Y,z]],'#66442c',.32)
      disc(X,Y,2*k,1.6*k,1.6*k,'#984d2e')
      for(let r=0;r<8;r++){
        const pt=i=>[X+3.7*k*cos(i*PI/4),Y+3.7*k*sin(i*PI/4),z-k*1.4]
        path([[X,Y,z],pt(r),pt(r+1)],r%2?'#ffedbd':'#ec8950')
      }
    })
  }
// Additional geometry in the same projection as the original District site models.
if(index>=2){
  const hotel=index===4, glass=index===5, apt=index===3, depot=index===2, med=index===6, retail=index===7, edu=index===8
  const summer=light?'#7e9e77':'#607e66'
  rect(.25,.25,153.5,107.5,0,summer)
  const slab=(x,y,w,d)=>{rect(x-1,y-1,w+2,d+2,0,'#ddd5bf');rect(x,y,w,d,0,'#49595b')}
  slab(6,6,142,96)
  for(let j=1;j<15;j++){
    rect(j*9.5,95,4,.38,0,'#ffe8bc')
    tree(j*9.6,3,6+j%4,j%3)
    if(j<6||j>9)tree(j*9.6,104,6+j%4,j%3)
  }
  for(let i=0;i<9;i++){tree(3,12+i*10,7+i%4,2);tree(151,12+i*10,7+i%3,1)}
  rect(65,93,16,15,0,'#455657')
  rect(13,13,128,62,0,'#c7c4b0')
  park(12,82,10);park(87,82,10)
  for(let j=0;j<7;j++)rect(66+j*2,78,1,5,.1,'#f1e8d6')
  for(let j=0;j<5;j++){tree(16+j*10,77,8+j%3,j%3);tree(95+j*10,77,9-j%3,j%3)}
  function wing(X,Y,A,B,floors,kind,delay=0){
    const rise=step(.04+delay,.74+delay),H=rise*(kind==='shed'?17:floors*6.1)
    blockShadow(X,Y,A,B,H*.29)
    queue(X+A/2,Y+B/2,()=>{
      if(H<=.02)return
      const brick=kind==='brick',blue=kind==='glass',unit=H/floors
      box(X,Y,0,A,B,H,'#a3b4b6',brick?'#bb7354':blue?'#a2c6cc':'#f4ecd9',brick?'#754534':blue?'#345260':'#ab9f8b')
      if(kind==='shed'){
        front(X,Y+B,H*.67,A,H*.13,'#425f66')
        for(let i=0;i<A-2;i+=4)front(X+i,Y+B,0,.35,H,'#b9b4a6')
        for(let i=0;i<10;i++){
          const xx=X+25+i*8.6
          front(xx,Y+B,0,5.8,H*.47,'#3b505a')
          front(xx+.4,Y+B,0,5,H*.39,'#8497a0')
          for(let k=1;k<5;k++)front(xx+.4,Y+B,H*.07*k,5,.18,'#55636b')
          front(xx,Y+B,H*.45,5.8,.5,'#ff9a4f')
        }
        for(let j=0;j<4;j++){
          const xx=X+26+j*25.8
          box(xx,Y+B+.3,0,4.1,14,H*.28,'#f4f1db','#ded9cb','#8e9b98')
          box(xx,Y+B+14.5,0,4.1,4,H*.24,'#ff9252','#a44822','#864121')
        }
      }else for(let j=0;j<floors;j++){
        const base=j*unit
        const edge=blue?'#ceebe7':'#ffefcd'
        const n=Math.max(1,Math.floor(A/(blue?4:6.3))),m=Math.max(1,Math.floor(B/(blue?4:6.3)))
        for(let i=0;i<n;i++){
          const ww=A/n,pad=blue?.23:1.1
          front(X+i*ww+pad,Y+B,base+unit*.13,ww-pad*2,unit*.72,(i*9+3*j)%13<2&&!light?'#ffbf72':['#325169','#466b7a','#547b89','#45677a'][(i+Math.floor(j/3))%4])
          if(apt&&j>0&&i%3===1)box(X+i*ww,Y+B,base,ww,1.6,unit*.23,edge,'#daceb0','#a9987d')
        }
        for(let i=0;i<m;i++){
          const ww=B/m,pad=blue?.23:1.2
          side(X+A,Y+i*ww+pad,base+unit*.13,ww-2*pad,unit*.72,(j+7*i)%11===2&&!light?'#fdbe76':i%2?'#284050':'#2f4b5a')
        }
        if(blue||j===0||j===floors-1)box(X-.32,Y-.32,base+unit*.9,A+.64,B+.64,unit*.1,edge,'#e6d7c1','#a8aa9c')
      }
      box(X-.65,Y-.65,H,A+1.3,B+1.3,.95*rise,'#fcf1da','#fff2d7','#968977')
      rect(X+1,Y+1,A-2,B-2,H+.95*rise,'#95a4a1')
      const top=H+.95*rise
      if(kind==='shed')for(let i=0;i<9;i++){
        rect(X+3+12.2*i,Y+2,10,26,top,'#516b7c')
        for(let j=0;j<8;j++)rect(X+3+12.2*i,Y+2+3.2*j,10,.22,top,'#a2bac2')
      }
      for(let j=0;j<Math.min(4,Math.floor(A/9));j++){
        const xx=X+3+j*6
        box(xx,Y+B-8,top,5,5,1.8*rise,'#efe8d4','#c3beb1','#818f8c')
        disc(xx+2.5,Y+B-5.5,top+1.8*rise,1.7,1.7,'#48626a')
      }
      if(blue||hotel){
        box(X+A*.36,Y+3,top,A*.3,7,3*rise,'#efe5d2','#c4c3b4','#80949d')
        for(let i=0;i<3;i++)front(X+A*.71+i*1.7,Y+B,0,1,H,'#e89954')
      }
      if(med&&floors>=5){
        front(X+2,Y+B,H-9*rise,8,8*rise,'#f5efe1')
        front(X+5,Y+B,H-8*rise,2,6*rise,'#bd4235');front(X+3,Y+B,H-6*rise,6,2*rise,'#bd4235')
      }
      if(retail)for(let j=0;j<6;j++)box(X+j*A/6,Y+B,unit*.7,A/6-.7,3,.65,j%2?'#ef8753':'#fdf1d4','#863a30','#744136')
    })
  }
  if(depot){
    wing(18,17,116,36,1,'shed');wing(18,52,23,14,2,'glass',.14)
    for(let i=0;i<11;i++)rect(43+i*8.6,54,.28,18,0,'#fff5ca')
  }else if(apt){
    rect(53,38,48,36,0,'#9cbb87');rect(62,45,26,15,0,'#fff4d6');rect(63,46,24,13,0,'#55bfd3')
    wing(18,16,116,21,5,'brick');wing(18,37,33,33,4,'stone',.12);wing(101,37,33,33,4,'brick',.15)
    for(let j=0;j<3;j++)table(60+10*j,66)
    tree(95,50,10);tree(95,62,9)
  }else if(hotel){
    wing(23,21,94,24,8,'stone');wing(34,45,72,18,2,'glass',.15)
    rect(112,48,24,21,0,'#f7e3bf');rect(115,50,17,16,0,'#68bacc')
    for(let j=0;j<4;j++)table(18+6*j,70)
  }else if(glass){
    wing(21,18,60,36,9,'glass');wing(82,24,45,30,5,'glass',.1);wing(43,54,47,13,2,'stone',.15)
    for(let j=0;j<4;j++)tree(100+8*j,62,9+j%3)
  }else if(med){
    wing(30,17,84,28,7,'stone');wing(64,40,70,24,4,'glass',.12);wing(19,46,42,22,2,'stone',.18)
  }else if(edu){
    wing(18,16,114,26,3,'brick');wing(18,42,28,24,2,'stone',.1);wing(89,42,43,23,3,'brick',.12)
    for(let j=0;j<4;j++)tree(54+j*8,60,8+j)
  }else if(index===9){
    rect(13,13,128,62,0,'#b9bdbb')
    wing(18,17,116,21,3,'glass')
    for(let i=0;i<4;i++){
      const center=31+i*29
      rect(center,41,.45,33,0,'#ffdf70')
      queue(center,44,()=>{
        const scale=step(.48,.9)
        box(center-7,38,4*scale,4,10,3.1*scale,'#fcf6e7','#d7d8cd','#829395')
        box(center-7,46,4*scale,6,3,3.1*scale,'#fcf6e7','#bec9cc','#829395')
        const z=scale*5
        path([[center,48,z],[center+12,60,z],[center+12,62,z],[center,58,z],[center-12,62,z],[center-12,60,z]],'#dfe7eb')
        box(center-1.8,43,2.6*scale,3.6,23,3.6*scale,'#f6f5e9','#aab8c7','#c8d1d7')
        disc(center,43,z,1.8,2.4,'#f7f5e9')
        front(center-1.8,66,3*scale,3.6,2*scale,'#285576')
        path([[center,60,z],[center,67,11*scale],[center,68,z]],'#e47b42')
        path([[center,62,z],[center+5,66,z],[center-5,66,z]],'#f0eeeb')
      })
    }
  }else if(index===10){
    rect(13,13,128,62,0,'#59696b')
    for(const y of [22,68])for(let i=0;i<12;i++)rect(18+i*10,y,4,.42,0,'#f3e7bd')
    rect(30,29,93,33,0,'#ddd3bb')
    wing(48,31,52,21,2,'brick')
    for(let i=0;i<4;i++)table(52+i*12,57)
    for(let i=0;i<3;i++){tree(36,33+i*11,10);tree(115,34+i*11,9)}
    for(let i=0;i<3;i++)car(21,32+10*i,['#ef843e','#fff8ee','#a4b9ba'][i])
  }else if(index===11){
    wing(16,18,120,42,3,'glass');wing(42,60,72,15,2,'stone',.12)
  }else if(index===12){
    rect(26,25,102,46,0,'#537e60')
    rect(76,25,.45,46,.04,'#eee7d5');rect(26,48,102,.45,.04,'#eee7d5')
    wing(24,14,106,10,2,'stone');wing(24,72,106,10,2,'stone',.1)
  }else if(index===13){
    for(let level=0;level<5;level++){
      const z=level*5*step(0,.85);
      box(19,18,z,116,48,.9,'#9a9a92','#d4cfbf','#7f8383')
      for(let x=22;x<133;x+=13)box(x,65,z,1.6,2,4.8,'#cccabf','#d9d7cb','#9b9b93')
    }
  }else if(index===14){
    rect(12,49,130,37,0,'#345865');rect(14,44,126,7,.1,'#b3aa97')
    wing(21,17,72,21,1,'shed')
    for(let x=92;x<127;x+=8)box(x,62,0,4,13,2.8,'#dfdccf','#bc7546','#7e5446')
  }else if(index===17){
    rect(20,16,113,58,0,'#7b8a6b')
    wing(23,19,62,24,3,'glass');wing(90,20,40,22,2,'stone',.12)
    wing(25,54,102,17,2,'stone',.2)
    rect(73,44,7,10,.04,'#d4c9af')
    tree(60,48,8);tree(91,48,8)
  }else{
    wing(18,18,116,34,2,'stone');for(let i=0;i<9;i++)table(24+i*12,65)
  }
  for(let j=0;j<4;j++)car(68+j*5,84,['#f3cb80','#e5e1cc','#bd5736','#324654'][j])
}else
 if(!index){
    // Contoured practice greens, fairway mowing bands and a path between tees.
    for(let i=0;i<10;i++)rect(81+i*7,1,3.5,D-2,0,'#ddee8e26')
    oval(114,33,27,25,'#538f54',.3)
    oval(114,33,25.6,23.7,'#add66c',.3)
    oval(114,33,24.6,22.7,'#a3cd61',.3)
    oval(119,31,13,13,'#bfe179',.1)
    oval(106,78,23.7,19.3,'#4f9258',1.4)
    oval(106,78,22.3,18.1,'#b2d970',1.4)
    oval(106,78,21.4,17.2,'#add066',1.4)
    oval(103,81,11,8.2,'#c1de7b',.32)
    oval(132,50,6,4,'#658657',3.3)
    oval(132.3,50.4,5.6,3.7,'#f3e1ae',3.3)
    oval(93,64,6.6,3.9,'#6b8550',1.8)
    oval(93.1,64.4,6.1,3.6,'#f3e4bc',1.8)
    oval(138,79,8.9,15.2,'#587d55',4)
    oval(138,79,8,14.6,'#426e68',4)
    oval(138,79.7,7.3,13.1,'#61bfc4',4)
    for(let i=0;i<4;i++)line([[135+i%2*2,72+i*4],[139+i%2*2,72+i*4]],'#a9e8d7',.37)
    const walk=[[53,58],[72,58],[81,65],[77,79],[83,94],[104,101],[127,97],[131,88],[125,65],[116,60],[97,55],[85,43],[84,24],[94,9],[115,5]]
    line(walk,'#6e975d',4.7);line(walk,'#eee2ba',3.7)
    flag(117,27,.63);flag(102,78,.73)
    rect(0,89,62,11,0,'#d1d0b5');rect(0,90,61,9,0,'#556769')
    for(let i=0;i<7;i++)rect(i*8,94,4,.36,0,'#e0dcb1')
    rect(56,65,11,34,0,'#556769')
    park(6,81,10)
    rect(13,61,54,8,0,'#f1e2be')
    rect(25,66,5,13,0,'#f1e2be')
    rect(9,10,65,49,0,'#e9dab8')
    rect(9,55,63,7,0,'#dcbd8f')
    rect(11,14,61,31,0,'#a17e55')
    const rise=step(.12,.64),cap=step(.46,.81),roof=step(.59,.91)
    function wing(X,Y,A,B,H,k){
      const Z=H*k,T=Z+cap
      if(k<=.001)return
      box(X,Y,0,A,B,Z,'#b4a47f','#faf0cf','#d2ae81')
      front(X+1,Y+B,Z*.11,A-2,Z*.74,'#294a4d')
      side(X+A,Y+1,Z*.11,B-2,Z*.74,'#23414a')
      const panes=Math.floor(A/5)
      for(let i=0;i<panes;i++){
        const px=X+1+(A-2)*i/panes,ww=(A-2)/panes
        front(px,Y+B,Z*.13,ww-.28,Z*.63,i%3?'#4d7774':'#5c8c88')
        front(px,Y+B,Z*.135,ww-.3,Z*.26,i%4?'#d69d64':'#f6cf81')
        front(px+.35,Y+B,Z*.12,.45,Z*.48,'#faeab449')
        front(px+ww-.3,Y+B,0,.56,Z*.93,i%2?'#e2bb84':'#f4e3bf')
      }
      for(let i=0;i<B-2;i+=3.4)side(X+A,Y+1+i,Z*.14,2.65,Z*.54,i%2?'#407174':'#366365')
      box(X-.9,Y-.9,Z,A+1.8,B+2.4,cap*1.5,'#f9eecb','#824e31','#663e2b')
      rect(X+.4,Y+.4,A,B,Z+cap*1.5,'#decfbb')
      rect(X+.65,Y+.7,A-.7,B-.8,Z+cap*1.5,'#91a8a1')
      for(let i=0;i<Math.floor((A-1)/3);i++)rect(X+1.2+i*3,Y+.8,.22,B-1.2,Z+cap*1.5,'#cddcd1')
      box(X-1,Y-1,Z+cap*1.5,1,B+2.6,.5*roof,'#fcf3cd','#ebe0b9','#b68a66')
      box(X-1,Y+B+.6,Z+cap*1.5,A+2,.95,.5*roof,'#f9eccd','#e2c392','#b68a66')
      for(let i=0;i<2;i++)box(X+3.5+i*5,Y+2,Z+cap*1.5,4,3,1.3*roof,'#f5f2da','#8b9693','#536970')
    }
    blockShadow(11,13,60,33,rise*7)
    queue(40,31,()=>{
      wing(11,13,58,22,12,rise)
      wing(17,25,26,20,15.3,step(.19,.65))
      wing(43,30,26,15,11.9,step(.22,.69))
      if(cap>.01){
        for(let i=0;i<=5;i++)box(17+i*10.4,53,0,.72,.72,9.7*cap,'#fad793','#966342','#73422f')
        box(16,45,9.7*cap,54,9.5,.72*cap,'#f3d99f','#a76c44','#724330')
        for(let i=0;i<25;i++)rect(16.7+i*2.15,45,1.14,9.3,10.42*cap,'#bc8554')
      }
    })
    for(let i=0;i<5;i++)table(19+i*10.5,58)
    for(let i=0;i<8;i++)tree(6+i*9,6,8+(i*5)%7,i%3)
    for(let i=0;i<6;i++)tree(5,19+i*9,9+i%3*2,(i+1)%3)
    for(let i=0;i<5;i++)tree(73,10+i*9,10+(3*i)%5,i%3)
    for(let i=0;i<5;i++)tree(131+i*4,5+i*3,7+(i%3)*2,i%3)
    for(let i=0;i<4;i++)tree(149,33+i*8,8+i%3*2,(i+2)%3)
    for(let i=0;i<9;i++)tree(73+i*9,102+(i%2)*2,7+i%3*2,i%3)
    ;[[11,75,10],[20,74,8],[36,74,12],[46,74,8],[70,85,13],[70,75,9],[130,66,8],[143,99,12],[53,103,7],[33,103,9],[12,103,7],[141,58,10]].forEach(([X,Y,H],i)=>tree(X,Y,H,i%3))
  }else{
    rect(6,6,142,96,0,'#e3ddc8')
    rect(7,7,140,94,0,'#5a7071')
    rect(14,14,111,34,0,'#e3deca')
    rect(14,56,111,34,0,'#e3deca')
    rect(132,14,8,77,0,'#b3bea8')
    for(let i=0;i<16;i++){rect(12+i*8.5,51.7,4,.33,0,'#d9d9b9');rect(12+i*8.5,95.6,4,.33,0,'#e4deb4')}
    rect(43,98,14,10,0,'#5a7071')
    rect(27,91,14,2,0,'#e3e2ce')
    for(let i=0;i<7;i++)rect(28+1.82*i,89.9,1,4,0,'#eeeecc')
    for(let i=0;i<18;i++)tree(6+8.3*i,4,7+i%3*1.4,i%3)
    for(let i=0;i<9;i++)tree(3,14+i*10,6+i%4,2)
    for(let i=0;i<9;i++)tree(151,14+i*10,7+i%4,i%2)
    for(let i=0;i<16;i++)if(i<4||i>5)tree(7+i*9.3,104,5.6+i%4,(i+1)%3)
    for(let row=0;row<2;row++){
      const X=17,Y=16+row*42,A=101,B=28
      const z=step(.06+.2*row,.49+.2*row)*16,R=step(.36+.16*row,.76+.16*row),top=z+.9*R
      blockShadow(X,Y,A,B,z*.48)
      queue(X+A*.43,Y+B*.46,()=>{
        box(X,Y,0,A,B,z,'#e7e9dc','#cfdbd8','#869da3')
        if(z<.01)return
        front(X,Y+B,0,A,z*.19,'#506c72')
        front(X,Y+B,z*.67,A,z*.16,'#365964')
        for(let j=0;j<25;j++){
          front(X+j*4,Y+B,z*.18,.25,z*.8,'#839ea6')
          front(X+j*4+.36,Y+B,z*.18,.35,z*.8,'#eef2df')
          if(j%4===1)front(X+j*4,Y+B,z*.69,3.8,z*.1,'#86aeaf')
        }
        for(let i=0;i<9;i++)side(X+A,Y+1+i*3,0,.45,z*.98,'#698992')
        for(let i=0;i<3;i++){
          side(X+A,Y+3+i*8,.25,4,z*.52,'#405960')
          side(X+A,Y+3.4+i*8,.35,3.25,z*.45,'#315162')
          side(X+A,Y+3+i*8,z*.48,4,z*.04,'#ffc879')
        }
        box(X+4,Y+B,0,18,2.7,z*.97,'#ebe9df','#527e88','#2d5055')
        for(let i=0;i<5;i++)front(X+4+i*3.6,Y+B+2.7,0,.37,z*.92,'#b2cbbf')
        box(X+3.4,Y+B-.5,0,2.4,3.9,z,'#ffc38b','#e3884b','#ab4f32')
        box(X+21.5,Y+B-.5,0,2.4,3.9,z,'#ffc38b','#e3884b','#ab4f32')
        box(X+3.4,Y+B-.5,z*.93,20.5,4,z*.077,'#fec07f','#ff9f5f','#bc693c')
        box(X-.4,Y-.35,z,A+.8,B+.7,R*.9,'#f6f4e4','#eff1dc','#b6c4bc')
        rect(X+1,Y+1,A-2,B-2,top,'#c4d2ce')
        for(let i=1;i<20;i++)rect(X+i*5,Y+1,.22,B-2,top,'#a3b0a9')
        for(let r=0;r<2;r++){
          const yy=Y+3+r*13
          for(let j=0;j<6;j++){
            const xx=X+5+j*15.5,hh=(2.6+j%2*.45)*R,zz=top+hh
            rect(xx+1,yy+1.1,12,8,top,'#668681')
            box(xx,yy,top,12,8,hh,'#f0f1e8','#819b9d','#587880')
            for(let k=0;k<2;k++){
              disc(xx+3.3+k*5.45,yy+4,zz,2.25,2.25,'#748b8b')
              disc(xx+3.3+k*5.45,yy+4,zz,1.75,1.75,'#385b63')
              disc(xx+3.3+k*5.45,yy+4,zz,.5,.5,'#9aada8')
            }
          }
        }
      })
      for(let i=0;i<4;i++){
        const xx=132.5, yy=15+row*42+i*9
        queue(xx,yy,()=>{
          box(xx,yy,0,6.5,6.5,6*R,'#f2eed2','#66868b','#415e68')
          for(let j=0;j<3;j++)front(xx+.5,yy+6.5,(1+j)*1.25*R,5.5,.4,'#1a3e49')
        })
      }
    }
    for(let i=0;i<7;i++)car(63+i*6.3,91.9,['#d6885e','#c0d5be','#325574','#e0d2b3'][i%4])
    for(let i=0;i<3;i++)car(69+i*7,46,'#d8dece')
  }
  scene.sort((m,n)=>m[0]-n[0])
  for(const piece of scene)piece[1]()
  ctx.restore()
}

const style={"version":8,"sources":{"ne2_shaded":{"maxzoom":6,"tileSize":256,"tiles":["https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png"],"type":"raster"},"openmaptiles":{"type":"vector","url":"https://tiles.openfreemap.org/planet"}},"sprite":"https://tiles.openfreemap.org/sprites/ofm_f384/ofm","glyphs":"https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf","layers":[{"id":"background","type":"background","paint":{"background-color":"rgb(12,12,12)"}},{"id":"water","type":"fill","source":"openmaptiles","source-layer":"water","filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["!=",["get","brunnel"],"tunnel"]],"paint":{"fill-antialias":false,"fill-color":"rgb(27 ,27 ,29)"}},{"id":"landcover_ice_shelf","type":"fill","source":"openmaptiles","source-layer":"landcover","maxzoom":8,"filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","subclass"],"ice_shelf"]],"paint":{"fill-color":"rgb(12,12,12)","fill-opacity":0.7}},{"id":"landcover_glacier","type":"fill","source":"openmaptiles","source-layer":"landcover","maxzoom":8,"filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","subclass"],"glacier"]],"paint":{"fill-color":"hsl(0,1%,2%)","fill-opacity":["interpolate",["linear"],["zoom"],0,1,8,0.5]}},{"id":"landuse_residential","type":"fill","source":"openmaptiles","source-layer":"landuse","maxzoom":9,"filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","class"],"residential"]],"paint":{"fill-color":"hsl(0,2%,5%)","fill-opacity":0.4}},{"id":"landcover_wood","type":"fill","source":"openmaptiles","source-layer":"landcover","minzoom":10,"filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","class"],"wood"]],"paint":{"fill-color":"rgb(32,32,32)","fill-opacity":["interpolate",["exponential",0.3],["zoom"],8,0,10,0.8,13,0.4],"fill-translate":[0,0]}},{"id":"landuse_park","type":"fill","source":"openmaptiles","source-layer":"landuse","filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","class"],"park"]],"paint":{"fill-color":"rgb(32,32,32)"}},{"id":"waterway","type":"line","source":"openmaptiles","source-layer":"waterway","filter":["match",["geometry-type"],["LineString","MultiLineString"],true,false],"paint":{"line-color":"rgb(27 ,27 ,29)"}},{"id":"water_name","type":"symbol","source":"openmaptiles","source-layer":"water_name","filter":["match",["geometry-type"],["LineString","MultiLineString"],true,false],"layout":{"symbol-placement":"line","symbol-spacing":500,"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-rotation-alignment":"map","text-size":12},"paint":{"text-color":"hsla(0,0%,0%,0.7)","text-halo-color":"hsl(0,0%,27%)"}},{"id":"building","type":"fill","source":"openmaptiles","source-layer":"building","minzoom":12,"filter":["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],"paint":{"fill-antialias":true,"fill-color":"rgb(10,10,10)","fill-outline-color":"rgb(27 ,27 ,29)"}},{"id":"aeroway-taxiway","type":"line","source":"openmaptiles","source-layer":"aeroway","minzoom":12,"filter":["match",["get","class"],["taxiway"],true,false],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"#181818","line-opacity":1,"line-width":["interpolate",["exponential",1.55],["zoom"],13,1.8,20,20]}},{"id":"aeroway-runway-casing","type":"line","source":"openmaptiles","source-layer":"aeroway","minzoom":11,"filter":["match",["get","class"],["runway"],true,false],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"rgba(60,60,60,0.8)","line-opacity":1,"line-width":["interpolate",["exponential",1.5],["zoom"],11,5,17,55]}},{"id":"aeroway-area","type":"fill","source":"openmaptiles","source-layer":"aeroway","minzoom":4,"filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["match",["get","class"],["runway","taxiway"],true,false]],"paint":{"fill-color":"#000","fill-opacity":1}},{"id":"aeroway-runway","type":"line","source":"openmaptiles","source-layer":"aeroway","minzoom":11,"filter":["all",["match",["get","class"],["runway"],true,false],["match",["geometry-type"],["LineString","MultiLineString"],true,false]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"#000","line-opacity":1,"line-width":["interpolate",["exponential",1.5],["zoom"],11,4,17,50]}},{"id":"road_area_pier","type":"fill","source":"openmaptiles","source-layer":"transportation","filter":["all",["match",["geometry-type"],["MultiPolygon","Polygon"],true,false],["==",["get","class"],"pier"]],"paint":{"fill-antialias":true,"fill-color":"rgb(12,12,12)"}},{"id":"road_pier","type":"line","source":"openmaptiles","source-layer":"transportation","filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["match",["get","class"],["pier"],true,false]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"rgb(12,12,12)","line-width":["interpolate",["exponential",1.2],["zoom"],15,1,17,4]}},{"id":"highway_path","type":"line","source":"openmaptiles","source-layer":"transportation","filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"path"]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"rgb(27 ,27 ,29)","line-dasharray":[1.5,1.5],"line-opacity":0.9,"line-width":["interpolate",["exponential",1.2],["zoom"],13,1,20,10]}},{"id":"highway_minor","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":8,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["match",["get","class"],["minor","service","track"],true,false]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"#181818","line-opacity":0.9,"line-width":["interpolate",["exponential",1.55],["zoom"],13,1.8,20,20]}},{"id":"highway_major_casing","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":11,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["match",["get","class"],["primary","secondary","tertiary","trunk"],true,false]],"layout":{"line-cap":"butt","line-join":"miter"},"paint":{"line-color":"rgba(60,60,60,0.8)","line-dasharray":[12,0],"line-width":["interpolate",["exponential",1.3],["zoom"],10,3,20,23]}},{"id":"highway_major_inner","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":11,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["match",["get","class"],["primary","secondary","tertiary","trunk"],true,false]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"hsl(0,0%,7%)","line-width":["interpolate",["exponential",1.3],["zoom"],10,2,20,20]}},{"id":"highway_major_subtle","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":6,"maxzoom":11,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["match",["get","class"],["primary","secondary","tertiary","trunk"],true,false]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"#2a2a2a","line-width":["interpolate",["linear"],["zoom"],6,0,8,2]}},{"id":"highway_motorway_casing","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":6,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"motorway"]],"layout":{"line-cap":"butt","line-join":"miter"},"paint":{"line-color":"rgba(60,60,60,0.8)","line-dasharray":[2,0],"line-opacity":1,"line-width":["interpolate",["exponential",1.4],["zoom"],5.8,0,6,3,20,40]}},{"id":"highway_motorway_inner","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":6,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"motorway"]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":["interpolate",["linear"],["zoom"],5.8,"hsla(0,0%,85%,0.53)",6,"#000"],"line-width":["interpolate",["exponential",1.4],["zoom"],4,2,6,1.3,20,30]}},{"id":"road_oneway","type":"symbol","source":"openmaptiles","source-layer":"transportation","minzoom":15,"filter":["==",["get","oneway"],1],"layout":{"icon-image":"oneway","icon-padding":2,"icon-rotate":90,"icon-rotation-alignment":"map","icon-size":["interpolate",["linear"],["zoom"],15,0.5,19,1],"symbol-placement":"line","symbol-spacing":200},"paint":{"icon-opacity":0.5}},{"id":"road_oneway_opposite","type":"symbol","source":"openmaptiles","source-layer":"transportation","minzoom":15,"filter":["==",["get","oneway"],-1],"layout":{"icon-image":"oneway","icon-padding":2,"icon-rotate":-90,"icon-rotation-alignment":"map","icon-size":["interpolate",["linear"],["zoom"],15,0.5,19,1],"symbol-placement":"line","symbol-spacing":200},"paint":{"icon-opacity":0.5}},{"id":"highway_motorway_subtle","type":"line","source":"openmaptiles","source-layer":"transportation","maxzoom":6,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"motorway"]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-color":"#181818","line-width":["interpolate",["exponential",1.4],["zoom"],4,2,6,1.3]}},{"id":"railway_transit","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":16,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["all",["==",["get","class"],"transit"],["match",["get","brunnel"],["tunnel"],false,true]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(35,35,35)","line-width":3}},{"id":"railway_transit_dashline","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":16,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["all",["==",["get","class"],"transit"],["match",["get","brunnel"],["tunnel"],false,true]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(12,12,12)","line-dasharray":[3,3],"line-width":2}},{"id":"railway_minor","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":16,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["all",["==",["get","class"],"rail"],["has","service"]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(35,35,35)","line-width":3}},{"id":"railway_minor_dashline","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":16,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["all",["==",["get","class"],"rail"],["has","service"]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(12,12,12)","line-dasharray":[3,3],"line-width":2}},{"id":"railway","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":13,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"rail"],["!",["has","service"]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(35,35,35)","line-width":["interpolate",["exponential",1.3],["zoom"],16,3,20,7]}},{"id":"railway_dashline","type":"line","source":"openmaptiles","source-layer":"transportation","minzoom":13,"filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"rail"],["!",["has","service"]]],"layout":{"line-join":"round"},"paint":{"line-color":"rgb(12,12,12)","line-dasharray":[3,3],"line-width":["interpolate",["exponential",1.3],["zoom"],16,2,20,6]}},{"id":"highway_name_other","type":"symbol","source":"openmaptiles","source-layer":"transportation_name","filter":["all",["!=",["get","class"],"motorway"],["match",["geometry-type"],["LineString","MultiLineString"],true,false]],"layout":{"symbol-placement":"line","symbol-spacing":350,"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"]," ",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-max-angle":30,"text-pitch-alignment":"viewport","text-rotation-alignment":"map","text-size":10,"text-transform":"uppercase"},"paint":{"text-color":"rgba(80, 78, 78, 1)","text-halo-blur":0,"text-halo-color":"rgba(0, 0, 0, 1)","text-halo-width":1,"text-translate":[0,0]}},{"id":"highway_name_motorway","type":"symbol","source":"openmaptiles","source-layer":"transportation_name","filter":["all",["match",["geometry-type"],["LineString","MultiLineString"],true,false],["==",["get","class"],"motorway"]],"layout":{"symbol-placement":"line","symbol-spacing":350,"text-field":["to-string",["get","ref"]],"text-font":["Noto Sans Regular"],"text-pitch-alignment":"viewport","text-rotation-alignment":"viewport","text-size":10},"paint":{"text-color":"hsl(0,0%,37%)","text-translate":[0,2]}},{"id":"boundary_state","type":"line","source":"openmaptiles","source-layer":"boundary","filter":["==",["get","admin_level"],4],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-blur":0.4,"line-color":"hsl(0,0%,21%)","line-dasharray":[2,2],"line-opacity":1,"line-width":["interpolate",["exponential",1.3],["zoom"],3,1,22,15]}},{"id":"boundary_country_z0-4","type":"line","source":"openmaptiles","source-layer":"boundary","maxzoom":5,"filter":["all",["==",["get","admin_level"],2],["!",["has","claimed_by"]]],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-blur":["interpolate",["linear"],["zoom"],0,0.4,22,4],"line-color":"hsl(0,0%,23%)","line-opacity":1,"line-width":["interpolate",["exponential",1.1],["zoom"],3,1,22,20]}},{"id":"boundary_country_z5-","type":"line","source":"openmaptiles","source-layer":"boundary","minzoom":5,"filter":["==",["get","admin_level"],2],"layout":{"line-cap":"round","line-join":"round"},"paint":{"line-blur":["interpolate",["linear"],["zoom"],0,0.4,22,4],"line-color":"hsl(0,0%,23%)","line-opacity":1,"line-width":["interpolate",["exponential",1.1],["zoom"],3,1,22,20]}},{"id":"place_other","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":14,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["match",["get","class"],["hamlet","isolated_dwelling","neighbourhood"],true,false]],"layout":{"text-anchor":"center","text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"center","text-offset":[0.5,0],"text-size":10,"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_suburb","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":15,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"suburb"]],"layout":{"text-anchor":"center","text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"center","text-offset":[0.5,0],"text-size":10,"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_village","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":14,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"village"]],"layout":{"icon-size":0.4,"text-anchor":"left","text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"left","text-offset":[0.5,0.2],"text-size":10,"text-transform":"uppercase"},"paint":{"icon-opacity":0.7,"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_town","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":15,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"town"]],"layout":{"icon-image":["step",["zoom"],"circle-11",9,""],"icon-size":0.4,"text-anchor":["step",["zoom"],"left",8,"center"],"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"left","text-offset":[0.5,0.2],"text-size":10,"text-transform":"uppercase"},"paint":{"icon-opacity":0.7,"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_city","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":14,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"city"],[">",["get","rank"],3]],"layout":{"icon-image":["step",["zoom"],"circle-11",9,""],"icon-size":0.4,"text-anchor":["step",["zoom"],"left",8,"center"],"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"left","text-offset":[0.5,0.2],"text-size":10,"text-transform":"uppercase"},"paint":{"icon-opacity":0.7,"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_city_large","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":12,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["<=",["get","rank"],3],["==",["get","class"],"city"]],"layout":{"icon-image":["step",["zoom"],"circle-11",9,""],"icon-size":0.4,"text-anchor":["step",["zoom"],"left",8,"center"],"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-justify":"left","text-offset":[0.5,0.2],"text-size":14,"text-transform":"uppercase"},"paint":{"icon-opacity":0.7,"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_state","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":12,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"state"]],"layout":{"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-size":10,"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-blur":1,"text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1}},{"id":"place_country_other","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":8,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"country"],["!",["has","iso_a2"]]],"layout":{"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],0,9,1,11],"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1.4}},{"id":"place_country_minor","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":8,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["==",["get","class"],"country"],[">=",["get","rank"],2],["has","iso_a2"]],"layout":{"text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],0,10,6,12],"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1.4}},{"id":"place_country_major","type":"symbol","source":"openmaptiles","source-layer":"place","maxzoom":6,"filter":["all",["match",["geometry-type"],["MultiPoint","Point"],true,false],["<=",["get","rank"],1],["==",["get","class"],"country"],["has","iso_a2"]],"layout":{"text-anchor":"center","text-field":["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n",["get","name:nonlatin"]],["coalesce",["get","name_en"],["get","name"]]],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["exponential",1.4],["zoom"],0,10,3,12,4,14],"text-transform":"uppercase"},"paint":{"text-color":"rgb(101,101,101)","text-halo-color":"rgba(0,0,0,0.7)","text-halo-width":1.4}}]};
const cfg=window.frameElement.market, {city,rows}=cfg;
const $=s=>document.getElementById(s),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const home=cfg.home,pitch=44,reduce=matchMedia('(prefers-reduced-motion:reduce)')
let chosen=null,filtered=[],base=[],only=false,alpha=false,day=false,heat=false,cost=false,cut=24,timer=0,stopNumber=-1,ready=false,flat=false
const stops=[]
const month=i=>i<0?'Outside chart':new Date(cfg.year,cfg.start+i,1).toLocaleString('en-US',{month:'short',year:'numeric'}); document.querySelectorAll('.axis span').forEach((el,i)=>el.textContent=month(Math.min(23,i*6)))
const {modelNames=[]}=cfg
for(const r of rows){r.v=r.amount/1e6;r.type??=-1;r.text=(r.addr+' '+r.id+' '+r.n+' '+r.m+' '+(modelNames[r.type]||'')).toLowerCase()}
for(const k of [...new Set(rows.map(r=>r.k))].sort())$('sector').add(new Option(k,k))
const palettes=[{background:'#111419',water:'#183443',waterway:'#234158',landuse_residential:'#1e2228',landcover_wood:'#1c2b29',landuse_park:'#21312c',highway_major_inner:'#53565b',highway_motorway_inner:'#82807a',highway_minor:'#373c42',building:'#737d87'},
{background:'#e8e7df',water:'#9dc9d8',waterway:'#98c3d2',landuse_residential:'#f5f2ea',landcover_wood:'#bfd4bd',landuse_park:'#c3dabd',highway_major_inner:'#ffffff',highway_motorway_inner:'#fffaf4',highway_minor:'#fff',building:'#bdc2c1'}]
const original=JSON.parse(JSON.stringify(style.layers))
function paintLayer(l){
 let prop=l.type==='symbol'?'text-color':l.type+'-color'
 const color=palettes[+day][l.id]
 if(l.type==='symbol'){
  if(!l.layout?.['text-field'])return {}
  return {'text-color':day?'#4f565b':'#a0a6ad','text-halo-color':day?'#fffffff0':'#111419ee','text-halo-width':1.3}
 }
 if(color)return {[prop]:color}
 if(!day)return l.paint?.[prop]?{[prop]:l.paint[prop]}:{}
 return {[prop]:l.id.includes('casing')?'#b6b4ac':l.id.includes('rail')?'#929ca2':l.type==='fill'?'#d9dad3':'#bbbdbb'}
}
for(const l of style.layers){
 if(l.id==='building'){l.type='fill-extrusion';l.paint={'fill-extrusion-height':['coalesce',['get','render_height'],6],'fill-extrusion-opacity':.94,'fill-extrusion-base':['coalesce',['get','render_min_height'],0]}}
 if(l.type!=='raster')l.paint={...l.paint,...paintLayer(l)}
}
// Bound the base tile buffer on high-DPI monitors. Labels and architectural
// models have independent renderers, so stay sharp at the display resolution.
const tileRatio=()=>Math.min(devicePixelRatio,Math.max(1,Math.sqrt(1450000/Math.max(1,$('map').clientWidth*$('map').clientHeight))))
const map=new maplibregl.Map({container:'map',style,pixelRatio:tileRatio(),center:home,zoom:9.68,pitch,bearing:-12,minZoom:6,maxZoom:17,attributionControl:false})
addEventListener('resize',()=>{const ratio=tileRatio();if(ratio!==map.getPixelRatio())map.setPixelRatio(ratio)})
map.on('movestart',()=>$('map').setAttribute('aria-busy','true'))
map.on('idle',()=>$('map').setAttribute('aria-busy','false'))
map.addControl(new maplibregl.AttributionControl({compact:true})).addControl(new maplibregl.NavigationControl({visualizePitch:true}),'bottom-right')
const geo=()=>({type:'FeatureCollection',features:filtered.filter(r=>r.ll).map(r=>({type:'Feature',geometry:{type:'Point',coordinates:r.ll},properties:{i:r.i,v:r.v,m:r.month}}))})
// Overview filters only change the project overlay. Keep the vector tiles
// untouched until heat mode or street-level areas need the GeoJSON source.
const dots=document.createElement('canvas')
dots.style.cssText='position:absolute;inset:0;pointer-events:none;width:100%;height:100%'
$('map').append(dots)
const ink=dots.getContext('2d')
let visibleDots=[],pendingPoints=true
const overviewDots=()=>ink&&!heat&&map.getZoom()<12
function syncPoints(){
 if(!ready)return
 visibleDots=[]
 dots.hidden=!overviewDots()
 if(dots.hidden){
  if(pendingPoints){
   map.getSource('activity').setData(geo())
   map.setFilter('recent',['==','m',cut<24?cut:-10])
   pendingPoints=false
  }
  return
 }
 const w=dots.clientWidth,h=dots.clientHeight,dpr=Math.min(devicePixelRatio,1.5)
 if(dots.width!==Math.round(w*dpr)||dots.height!==Math.round(h*dpr)){
  dots.width=Math.round(w*dpr);dots.height=Math.round(h*dpr)
 }
 ink.setTransform(dpr,0,0,dpr,0,0)
 ink.clearRect(0,0,w,h)
 const paths=[new Path2D(),new Path2D(),new Path2D()]
 for(const r of filtered){
  if(!r.ll)continue
  const {x,y}=map.project(r.ll)
  if(x<-16||x>w+16||y<-16||y>h+16)continue
  const radius=1.65+Math.min(3.85,Math.sqrt(r.v)*.17)
  visibleDots.push({x,y,r,radius})
  const recent=cut<24&&r.month===cut
  const dot=paths[recent?2:1],sz=radius+(recent?1.2:0)
  dot.moveTo(x+sz,y);dot.arc(x,y,sz,0,Math.PI*2)
  paths[0].moveTo(x+radius*2.5,y);paths[0].arc(x,y,radius*2.5,0,Math.PI*2)
 }
 ink.fillStyle=day?'#db480d22':'#ff782029';ink.fill(paths[0])
 ink.fillStyle=day?'#db480d':'#ff8036df';ink.fill(paths[1])
 ink.lineWidth=.4;ink.strokeStyle=day?'#fff':'#ffcf99';ink.stroke(paths[1])
 ink.fillStyle='#fff1bd';ink.fill(paths[2]);ink.lineWidth=1.4;ink.strokeStyle='#ff6219';ink.stroke(paths[2])
}
function pointAt(p){
 if(heat)return null
 if(!overviewDots()){
  const feature=map.queryRenderedFeatures(p,{layers:['point','area']})[0]
  return feature&&rows[feature.properties.i]
 }
 let nearest=null,best=Infinity
 for(const a of visibleDots){
  const dist=(a.x-p.x)**2+(a.y-p.y)**2
  if(dist<best&&dist<Math.max(6,a.radius+2)**2){nearest=a.r;best=dist}
 }
 return nearest
}
map.on('move',syncPoints)
map.on('resize',syncPoints)
const size=['interpolate',['linear'],['get','v'],0,1.65,10,2.45,100,4,765,5.5]
map.on('load',()=>{
 map.addSource('activity',{type:'geojson',data:geo()})
 map.addLayer({id:'heat',type:'heatmap',source:'activity',layout:{visibility:'none'},paint:{
 'heatmap-radius':['interpolate',['linear'],['zoom'],8,19,10,36,14,82,17,180],
 'heatmap-opacity':.86,'heatmap-intensity':.34,
 'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(65,51,140,0)',.07,'rgba(82,73,153,.5)',.24,'#b74681',.47,'#f33630',.72,'#ff8e23',1,'#ffe780']}})
 map.addLayer({id:'glow',minzoom:ink?12:0,type:'circle',source:'activity',paint:{'circle-color':'#ff6219','circle-radius':['*',size,3],'circle-opacity':.22,'circle-blur':1}})
 map.addLayer({id:'point',minzoom:ink?12:0,type:'circle',source:'activity',paint:{'circle-color':'#ff8036','circle-radius':size,'circle-stroke-color':'#ffcf99','circle-stroke-width':.4,'circle-opacity':['interpolate',['linear'],['zoom'],8,.68,12,1,14,.3]}})
 map.addLayer({id:'area',type:'circle',source:'activity',minzoom:12,paint:{'circle-radius':['interpolate',['exponential',2],['zoom'],12,12,17,384],'circle-color':'#ff8529','circle-opacity':.095,'circle-stroke-width':1,'circle-stroke-color':'#ff904875','circle-pitch-alignment':'map'}})
 map.addLayer({id:'recent',minzoom:ink?12:0,type:'circle',source:'activity',filter:['==','m',-10],paint:{'circle-color':'#fff1bd','circle-radius':['+',size,1.2],'circle-stroke-color':'#ff6219','circle-stroke-width':1.4}})
 overview();ready=true;theme();layers()
 map.once('render',()=>{
   window.copperPainted=true
   window.dispatchEvent(new Event('copper-painted'))
 })
 map.on('click',e=>{if(window.inspectArea?.(e))return;const hit=buildingAt(e.point);if(hit){show(hit);return}const f=pointAt(e.point);if(f)show(f);else if(chosen)closeCard()})
 map.on('mousemove',e=>map.getCanvas().style.cursor=buildingAt(e.point)||pointAt(e.point)?'pointer':'')
})
function theme(){
 document.body.classList.toggle('day',day)
 $('light').innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">'+(day?'<path d="M21 14A9.5 9.5 0 0 1 10 3 9.4 9.4 0 1 0 21 14Z"/>':'<circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M20 4l-3 3M7 17l-3 3"/>')+'</svg>'+(day?'Night':'Day')
 if(!ready)return
 for(const layer of original){
  if(layer.type==='raster')continue
  const l=layer.id==='building'?{...layer,type:'fill-extrusion'}:layer
  for(const [k,v] of Object.entries(paintLayer(l)))map.setPaintProperty(layer.id,k,v)
 }
 map.setPaintProperty('point','circle-color',day?'#db480d':'#ff8036')
 map.setPaintProperty('point','circle-stroke-color',day?'#fff':'#ffcf99')
 map.setPaintProperty('glow','circle-opacity',day?.17:.36)
 map.setLight({anchor:'viewport',color:day?'#fff9ed':'#dbe5ff',intensity:day?.41:.48,position:[1.4,215,38]})
 cache.clear();syncPoints();labels();if(chosen)animateModel(chosen,true)
}
function layers(){
 $('heat').setAttribute('aria-pressed',String(heat));$('heat').classList.toggle('on',heat)
 $('legend').hidden=!heat
 $('byCount').classList.toggle('on',!cost);$('byCost').classList.toggle('on',cost)
 if(ready){
  for(const id of ['point','area','glow','recent','heat'])map.setLayoutProperty(id,'visibility',heat===(id==='heat')?'visible':'none')
  map.setPaintProperty('heat','heatmap-weight',cost?['/', ['get','v'],100]:1)
  map.setPaintProperty('heat','heatmap-intensity',cost?1:.34)
  syncPoints()
 }
 labels()
}
$('heat').onclick=()=>{closeCard();heat=!heat;layers()}
$('byCost').onclick=()=>{cost=true;layers()}
$('byCount').onclick=()=>{cost=false;layers()}
$('light').onclick=()=>{day=!day;theme()}
const cache=new Map()
function mini(type,large){
 const key=type+'-'+large+'-'+day+'-'+Math.round(map.getBearing()/20)
 if(!cache.has(key)){
  const c=document.createElement('canvas');c.width=large?630:225;c.height=large?428:153
  drawProject(c.getContext('2d'),c.width,c.height,type,1,Math.sin(map.getBearing()*Math.PI/180)*.55,.4,day)
  if(cache.size>64)cache.clear();cache.set(key,c)
 }
 return cache.get(key)
}
const tags=new Map()
let displayModel=null
const glLayer=window.houGL,priceLayer=document.createElement('div'),spinTarget=document.createElement('div')
let glUsable=false,denseModels=false,hideModels=false,instances=[],lastSite,rotation=0,grip=null
function buildingAt(p){
 return instances.find(a=>Math.abs(p.x-a.x)<a.size*.45&&Math.abs(p.y-a.y+a.size*.09)<a.size*.32)?.r
}
if(glLayer){
 $('labels').before(glLayer.canvas)
 $('labels').append(priceLayer,spinTarget)
 spinTarget.tabIndex=0
 spinTarget.setAttribute('aria-label','Rotate building with left and right arrow keys')
 spinTarget.style.cssText='position:absolute;pointer-events:auto;cursor:ew-resize;touch-action:none;transform:translate(-50%,-60%)'
 spinTarget.hidden=true
 spinTarget.onpointerdown=e=>{grip=[rotation,e.clientX];spinTarget.setPointerCapture(e.pointerId)}
 spinTarget.onpointermove=e=>{if(grip){rotation=grip[0]+(e.clientX-grip[1])/105;labels()}}
 spinTarget.onlostpointercapture=()=>grip=null
 spinTarget.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rotation+=e.key==='ArrowRight'?.24:-.24;labels()}}
 const enable=()=>{sprites=null;paintedScene=null;glUsable=glLayer.bank.size>0;labels()}
 glLayer.ready.then(enable)
 glLayer.canvas.addEventListener('webglcontextrestored',enable)
 glLayer.canvas.addEventListener('webglcontextlost',()=>{glUsable=false;labels()})
 $('density').onclick=()=>{denseModels=!denseModels;$('density').textContent=denseModels?'Fewer models':'More models';labels()}
 $('toggleModels').onclick=()=>{hideModels=!hideModels;$('toggleModels').textContent=hideModels?'Show models':'Hide models';labels()}
}
// At metro scale every building of a given type has the same camera angle.
// Render the actual meshes once into an atlas. Filter changes can then reuse
// those pixels. Moving, selecting and rotating still use the full 3D scene.
const overviewCanvas=document.createElement('canvas')
overviewCanvas.style.cssText='position:absolute;inset:0;pointer-events:none;width:100%;height:100%'
overviewCanvas.hidden=true
$('labels').before(overviewCanvas)
let sprites=null,paintedScene=null
function drawOverview(w,h,angle,bearing){
 const ctx=overviewCanvas.getContext('2d')
 if(!ctx)return false
 const cell=240,cols=4,key=[angle,bearing,glLayer.bank.size].join()
 if(sprites?.key!==key){
  const types=[...glLayer.bank.keys()]
  const batch=types.map((t,i)=>({t,x:(i%cols+.5)*cell,y:(Math.floor(i/cols)+.69)*cell,size:cell*.55}))
  const width=cell*cols,height=cell*Math.ceil(types.length/cols)
  const sheet=document.createElement('canvas'),copy=sheet.getContext('2d')
  if(!copy||!height)return false
  glLayer.paint(batch,width,height,angle,bearing)
  sheet.width=glLayer.canvas.width
  sheet.height=glLayer.canvas.height
  copy.drawImage(glLayer.canvas,0,0)
  sprites={key,sheet,batch:new Map(batch.map(a=>[a.t,a])),scale:sheet.width/width}
  paintedScene=null
 }
 const ratio=Math.min(devicePixelRatio,1.6)
 if(overviewCanvas.width!==Math.round(w*ratio)||overviewCanvas.height!==Math.round(h*ratio)){
  overviewCanvas.width=Math.round(w*ratio);overviewCanvas.height=Math.round(h*ratio)
 }
 ctx.setTransform(ratio,0,0,ratio,0,0)
 ctx.clearRect(0,0,w,h)
 for(const a of instances){
  const b=sprites.batch.get(a.t),s=sprites.scale,d=a.size/.55
  if(!b)continue
  ctx.drawImage(sprites.sheet,(b.x-.5*cell)*s,(b.y-.69*cell)*s,cell*s,cell*s,a.x-.5*d,a.y-.69*d,d,d)
 }
 return true
}
function paintMetros(){
 overviewCanvas.hidden=true
 if(!glLayer)return false
 const enabled=glUsable&&!flat&&!heat
 $('archTools').hidden=!enabled
 $('density').hidden=hideModels||!!chosen
 const active=enabled&&!hideModels&&map.getPitch()>4
 glLayer.canvas.hidden=!active
 spinTarget.hidden=true
 priceLayer.replaceChildren()
 if(chosen?.ll&&glUsable&&glLayer.bank.has(chosen.type)){
  if(displayModel){cancelAnimationFrame(frame);displayModel.remove();displayModel=null}
  const note=$('card').querySelector('.model')
  if(note)note.style.display=active?'':'none'
 }
 if(!active){instances=[];return false}
 const w=$('map').clientWidth,h=$('map').clientHeight,edge=h-$('bottom').offsetHeight-32
 const top=$('tools').offsetTop+$('tools').offsetHeight+8
 const zoom=map.getZoom(),dense=denseModels,standard=(dense?52:Math.min(156,Math.max(108,w/7.1)))+Math.min(1,Math.max(0,(zoom-9)/5))*(dense?24:44)
 const same=lastSite===chosen
 if(!same)rotation=0
 lastSite=chosen
 if(map.isMoving()&&same&&instances.length){
  for(const a of instances)Object.assign(a,map.project(a.r.ll))
 }else{
  instances=[]
  for(const r of chosen?[chosen]:filtered){
   if(!dense&&!chosen&&zoom<11&&instances.filter(a=>a.t===r.type).length>=Math.max(2,Math.floor(w*h/272000)))continue; if(!r.ll||!glLayer.bank.has(r.type)||/demolition|roadway|site work only/i.test(r.n))continue
   const {x,y}=map.project(r.ll)
   const size=chosen?innerWidth<=760?Math.min(168,w*.42):Math.max(70,Math.min(425,(w-$('card').offsetWidth-23)*.91,(edge-top)*.93)):standard*(.83+.08*Math.min(3,Math.log10(1+r.v)))
   if(!chosen&&(x<size*.49||x>w-size*.49||y<top+size*.74||y>edge-size*.38||instances.some(a=>Math.abs(a.x-x)<(a.size+size)*.51&&Math.abs(a.y-y)<(a.size+size)*(dense?.415:.62))))continue
   instances.push({x,y,t:r.type,size,r,turn:chosen?rotation:0})
   if(instances.length>=(dense?108:Math.max(6,Math.min(18,Math.round(w*h/68000)))))break
  }
 }
 // Filtering thousands of filings often leaves the same few models in view.
 // Keep their canvas until the placement, selection or camera changes.
 const angle=Math.max(.38,Math.min(1.3,(90-map.getPitch())*Math.PI/180-.13))
 const bearing=(-map.getBearing()+13)*Math.PI/180
 const cached=!chosen&&!map.isMoving()&&zoom<12&&instances.length&&drawOverview(w,h,angle,bearing)
 if(cached){
  glLayer.canvas.hidden=true
  overviewCanvas.hidden=false
 }else{
  const signature=[w,h,angle,bearing,day,chosen?.i,glLayer.level?.value,...instances.flatMap(a=>[a.r.i,a.x,a.y,a.size,a.turn])].join('|')
  if(signature!==paintedScene){
   glLayer.paint(instances,w,h,angle,bearing)
   paintedScene=signature
  }
 }
 if(!instances.length)return false
 for(const t of tags.values())t.remove()
 tags.clear()
 if(!map.isMoving()){
  if(chosen){
   const {x,y,size}=instances[0]
   Object.assign(spinTarget.style,{left:x+'px',top:y+'px',width:size+'px',height:size*.84+'px'})
   spinTarget.hidden=false
  }else{
   const spots=[]
   for(const a of instances){
    const {x,y,size,r}=a,Y=y-size*([4,5].includes(a.t)?.66:.52)
    if(Y<top+28||x<40||x>w-40||spots.some(p=>Math.abs(p.x-x)<84&&Math.abs(p.Y-Y)<32)||instances.some(b=>b!==a&&Math.abs(b.x-x)<b.size*.43+30&&Math.abs(b.y-Y)<b.size*.39))continue
    const tag=document.createElement('button')
    tag.dataset.i=r.i;tag.textContent=r.c;tag.dataset.project=r.n;tag.setAttribute("aria-label",r.n+" · "+r.c);tag.style.left=x+'px';tag.style.top=Y+'px'
    priceLayer.append(tag);spots.push({x,Y})
    if(spots.length>=(dense?5:8))break
   }
  }
 }
 $('hint').textContent=chosen?'Illustrative model · Drag to turn':instances.length+' concept models · Illustrative scale'
 return true
}

function labels(){
 if(paintMetros())return

 const w=$('map').clientWidth,h=$('map').clientHeight,taken=[],used=new Set(),zoom=map.getZoom()
 const edge=h-$('bottom').offsetHeight-32
 const space=chosen?w-$('card').offsetWidth-22:w
 if(heat)taken.push([w-245,62,w,191])
 if(!heat){
 let n=0
 const models=!glUsable&&zoom>=12&&!flat, visible=chosen?[chosen,...filtered]:filtered
 for(const r of visible){
  if(!r.ll||used.has(r.i))continue
  const {x,y}=map.project(r.ll),hero=chosen===r,model=!!(models&&r.type>=0)
  const mw=hero&&model?Math.min(space*.78,Math.max(180,Math.min(385,(edge-110)*.62))):model?100:76
  const H=model?mw*.63+46:38
  const box=[x-mw/2-4,y-H-4,x+mw/2+4,y+7]
  if(box[0]<0||box[2]>space||box[1]<(hero?56:70)||box[3]>edge||taken.some(b=>b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue
  taken.push(box);used.add(r.i)
  let tag=tags.get(r.i)
  if(!tag){
    tag=document.createElement('button');tag.dataset.i=r.i;tag.title=r.n+' · '+r.c;tag.setAttribute('aria-label',tag.title)
    tags.set(r.i,tag);$('labels').append(tag)
  }
  tag.style.left=x+'px';tag.style.top=(y-(model?4:11))+'px'
  const key=[model,hero,day,Math.round(map.getBearing()/20),hero?mw:0].join()
  if(key!==tag.dataset.key){
    tag.dataset.key=key
    tag.className=(hero?'active hero ':'')+(model?'mini':'')
    tag.replaceChildren()
    if(model){
      let c
      if(hero&&displayModel){
       c=displayModel;c.style.width=mw+'px'
      }else{
        let tmp=mini(r.type,hero);c=document.createElement('canvas');c.width=tmp.width;c.height=tmp.height;c.getContext('2d').drawImage(tmp,0,0)
      }
      let e=document.createElement('em');e.textContent=r.c;tag.append(e,c)
    }else tag.textContent=r.c
  }
  if(++n>=Math.max(9,Math.min(25,w*h/39000)))break
 }
 }
 for(const [i,t] of tags)if(!used.has(i)){t.remove();tags.delete(i)}
 if(displayModel&&!displayModel.isConnected){
   displayModel.style.width=''
   $('card').querySelector('.model')?.prepend(displayModel)
 }
 $('hint').textContent=heat?(cost?'Relative density · Weighted by estimated cost':'Relative density · One count per mapped filing'):glUsable?(flat?'2D · Project markers':hideModels?'Models hidden · Project markers':'No mapped concept models in view'):zoom>=12?'Illustrative models · Approximate areas · 160 m radius':'Street matches and permit points · Zoom in for 3D models'
}
map.on('move',labels);map.on('resize',labels)
let frame=0
function animateModel(r,immediate=false){
 cancelAnimationFrame(frame)
 const canvas=displayModel
 if(!canvas)return
 const ctx=canvas.getContext('2d'),start=performance.now()
 let x=0,drag=null,manual=false
 function draw(t){
  if(!canvas.isConnected||$('card').hidden)return
  let dt=t-start
  if(!reduce.matches&&!manual)x=Math.sin(dt/2450)*.48
  ctx.clearRect(0,0,canvas.width,canvas.height)
  drawProject(ctx,canvas.width,canvas.height,r.type,immediate||reduce.matches?1:Math.min(1,dt/850),x,0,day)
  if(!reduce.matches&&(!manual||dt<850))frame=requestAnimationFrame(draw)
 }
 canvas.onpointerdown=e=>{drag=[e.clientX,x];manual=true;canvas.setPointerCapture(e.pointerId)}
 const turn=value=>{x=Math.max(-.8,Math.min(1.2,value));manual=true;cancelAnimationFrame(frame);draw(performance.now())}
 canvas.onpointermove=e=>{if(drag)turn(drag[1]+(e.clientX-drag[0])/95)}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();turn(x+(e.key==='ArrowRight'?.2:-.2))}}
 frame=requestAnimationFrame(draw)
}


const mapped=rows.filter(r=>r.ll)
for(let unique of [true,false])for(let r of mapped)if(r.type>=0&&stops.length<6&&!stops.includes(r.i)&&(!unique||!stops.some(i=>rows[i].type===r.type)))stops.push(r.i)
$('cityLabel').textContent=city
document.title=city+' · TERRA'
const vista=document.createElement('div');vista.className='mapVista';document.querySelector('aside section').prepend(vista);marketPanorama(vista,city);
document.querySelector('.stats').innerHTML='<b>'+cfg.total+'</b> '+rows.length.toLocaleString('en-US')+' filings'+(cfg.subset?'<br><small>Galveston city · included in Houston totals</small>':'')
$('tour').hidden=!stops.length
$('tour').querySelector('span').textContent=stops.length+(stops.length===1?' stop →':' stops →')
function overview(){
 if(!mapped.length)return;const bounds=new maplibregl.LngLatBounds()
 mapped.forEach(r=>bounds.extend(r.ll))
 map.fitBounds(bounds,{padding:{top:75,right:50,left:50,bottom:160},maxZoom:12,duration:0,bearing:0,pitch:flat?0:35})
}


let resultRows=[],rendered=0
function resultItem(r){
 const location=r.a===1?' · ZIP only':r.a?' · Unmapped':''
 const badge=r.type>=0?'<span class="badge">3D</span>':''
 return '<button data-i="'+r.i+'"><b>'+esc(r.c)+'</b><strong>'+esc(r.n)+'</strong>'+
  '<small>'+esc(r.m.split(' · ')[0])+' · '+esc(r.k)+location+badge+'</small>'+
  '<span class="filing-summary">'+esc(r.description||'No scope description provided.')+'</span></button>'
}
function growList(){
 const panel=$('list'),end=Math.min(rendered+60,resultRows.length)
 if(end<=rendered)return
 const pinned=panel.querySelector('[data-extra]');if(pinned&&resultRows.slice(rendered,end).some(r=>r.i===+pinned.dataset.i))pinned.remove();panel.insertAdjacentHTML('beforeend',resultRows.slice(rendered,end).map(resultItem).join(''))
 rendered=end
}
function populateList(list){
 resultRows=list;rendered=0;const panel=$('list');panel.replaceChildren();panel.scrollTop=0
 if(!list.length){panel.innerHTML='<p style="padding:20px">No matches. Try all dates or reset the filters.</p>';return}
 growList()
}
$('list').addEventListener('scroll',e=>{let p=e.currentTarget;if(p.scrollTop+p.clientHeight>=p.scrollHeight-480)growList()},{passive:true})
$('list').addEventListener('focusin',e=>{if(e.target===$('list').lastElementChild)growList()})
function highlight(r){
 let panel=$('list'),b=panel.querySelector('[data-i="'+r.i+'"]')
 if(!b&&resultRows.includes(r)){panel.insertAdjacentHTML('afterbegin',resultItem(r));b=panel.firstElementChild;b.dataset.extra='true'}
 return b
}
const count=n=>n.toLocaleString('en-US')
function closeCard(){
 $('list').querySelector('[data-extra]')?.remove();window.stageSite?.(null);chosen=null;stopNumber=-1;displayModel=null
 cancelAnimationFrame(frame)
 $('card').hidden=true;$('card').replaceChildren()
 $('list').querySelector('.active')?.classList.remove('active')
 labels()
}
function drawer(open){
  document.querySelector('main').classList.toggle('open',open)
  $('drawer').setAttribute('aria-expanded', String(open))
  $('drawer').textContent=open?'← Map':city+' · Projects'
}
drawer(false)
$('drawer').onclick=()=>drawer($('drawer').getAttribute('aria-expanded')!=='true')
function show(r,tourIndex=-1){
 drawer(false)
 const targetFlat=flat
 map.stop()
 flat=targetFlat;mode()
 pause()
 if(heat){heat=false;layers()}
 closeCard();chosen=r;window.stageSite?.(r);stopNumber=tourIndex
 const b=highlight(r)
 if(b){b.classList.add('active');b.scrollIntoView({block:'nearest'})}
 const card=$('card')
 const nav=stopNumber>=0?'<div class="controls"><span>Model tour &nbsp; '+(stopNumber+1)+' / '+stops.length+'</span><button aria-label="Previous model" id="prev">←</button><button aria-label="Next model" id="next">→</button><button aria-label="End tour" id="end">×</button></div>':'<button class="close" aria-label="Close details">×</button>'
 card.innerHTML=nav+'<div class="mono">'+esc(r.k)+'</div><h2>'+esc(r.n)+'</h2><p>'+esc(r.m)+'</p>'+
 (r.description?'<p class="project-description">'+esc(r.description)+'</p>':'')+
 (r.type>=0?'<div class="model"><canvas width="656" height="400" tabindex="0" aria-label="Illustrative '+modelNames[r.type]+' model. Drag or use arrow keys to rotate."></canvas><small>'+modelNames[r.type]+' concept · Drag to turn</small></div>':'')+
 '<div class="measure"><div><small>Estimated cost</small><b>'+esc(r.c)+'</b></div><div><small>Filed</small><b>'+(r.month<0?'See source':month(r.month))+'</b></div></div>'+
 '<p>'+esc(r.addr)+'</p><p>'+esc(r.note)+'</p><p>'+esc(r.id)+' · '+esc(r.s)+'</p><a href="'+esc(r.source)+'" target="_blank" rel="noopener">'+(r.cityPermit?'City records':'State filing')+' ↗</a>'
 const follow=cfg.follow?.(r)
 if(follow)card.append(follow)
 if(!r.source)card.querySelector("a")?.remove();
 card.hidden=false;card.scrollTop=0;displayModel=card.querySelector('canvas')
 if(stopNumber>=0){
  $('prev').onclick=()=>tour(stopNumber+stops.length-1);$('next').onclick=()=>tour(stopNumber+1)
  $('end').onclick=()=>$('metro').click()
 }else card.querySelector('.close').onclick=closeCard
 animateModel(r)
 if(r.ll){
  const w=$('map').clientWidth,h=$('map').clientHeight,available=h-$('bottom').offsetHeight-32
  const destX=innerWidth<=760?w/2:(w-card.offsetWidth-18)/2,destY=innerWidth<=760?Math.max(135,(h-card.offsetHeight+128)/2):(available+70)*.5+(flat?0:r.type>=0?Math.min(50,(available-70)*.105):12)
  map.flyTo({center:r.ll,zoom:r.type>=0?14.76:14.05,pitch:flat?0:53,bearing:flat?0:tourIndex<0?-24:[-28,18,-18,16,-24,12][tourIndex],offset:[destX-w/2,destY-h/2],duration:reduce.matches?0:1740,curve:1.34})
 }
 labels()
}
function tour(i){
 if(stopNumber===-1){reset();flat=false;mode()}
 let nd=i%stops.length
 show(rows[stops[nd]],nd)
}
$('tour').onclick=()=>tour(0)
$('list').onclick=$('labels').onclick=e=>{if(e.target===displayModel)return;const b=e.target.closest('button');if(b)show(rows[+b.dataset.i])}
function mode(){
 $('tilt').classList.toggle('on',!flat);$('plan').classList.toggle('on',flat)
 for(const k of ['tilt','plan'])$(k).setAttribute('aria-pressed',String($(k).classList.contains('on')))
}
for(const [key,center,zoom] of [['metro',home,9.68],['downtown',home,14.75],['utsa',mapped[0]?.ll||home,14.3]])$(key).onclick=()=>{
 closeCard()
 if(key==="metro")return overview();map.stop();map.flyTo({center,zoom,duration:reduce.matches?0:1580,pitch:flat?0:zoom>12?56:pitch,bearing:flat?0:key==='metro'?-12:-23,offset:[0,-36]})
}
function angle(value){
 map.stop()
 flat=value;mode()
 if(chosen?.ll)show(chosen,stopNumber)
 else map.easeTo({pitch:flat?0:54,bearing:flat?0:-18,duration:reduce.matches?0:800})
}
$('tilt').onclick=()=>angle(false)
$('plan').onclick=()=>angle(true)
map.on('moveend',event=>{if(event.originalEvent)flat=map.getPitch()<4;mode();labels()})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){pause();closeCard()}
 if(stopNumber<0||e.target.closest('input,canvas,select'))return
 if(e.key==='ArrowRight')tour(stopNumber+1)
 if(e.key==='ArrowLeft')tour(stopNumber+stops.length-1)
})
function filter(){
 // A filter closes the selection. Do not keep flying to a discarded result.
 if(chosen && map.isMoving())map.stop()
 pause()
 const q=$('q').value.trim().toLowerCase()
 base=rows.filter(r=>(!only||r.ll)&&(!$('sector').value||r.k===$('sector').value)&&r.v>=+$('limit').value&&r.text.includes(q))
 const hist=Array(24).fill(0)
 for(const r of base)if(r.month>=0)hist[r.month]++
 const max=Math.max(1,...hist)
 $('bars').innerHTML=hist.map((v,i)=>'<button data-month="'+i+'" title="'+month(i)+' · '+v+' filings" aria-label="Show through '+month(i)+', '+v+' filings this month"><i style="height:'+Math.max(3,100*v/max)+'%;'+(v?'':'background:var(--sub)')+'"></i></button>').join('')
 render()
}
function render(){
 filtered=cut===24?base:base.filter(r=>r.month>=0&&r.month<=cut)
 const total=filtered.length,located=filtered.filter(r=>r.ll).length,zip=filtered.filter(r=>r.a===1).length
 $('total').textContent=count(total)+(total===1?' filing':' filings')
 $('mapped').textContent=count(located)+' mapped · '+count(zip)+' ZIP only · '+count(total-located-zip)+' unavailable'
 $('details').textContent='Estimated filing costs'
 const list=alpha?filtered.slice().sort((a,b)=>a.n.localeCompare(b.n)):filtered
 populateList(list)
 $('list').scrollTop=0
 const extra=base.filter(r=>r.month<0).length
 $('status').textContent=cut===24?month(0)+' – '+month(23)+(extra?' · '+extra+' outside chart or undated':''):'Through '+month(cut)+' · '+count(total)+' filed'
 $('bars').querySelectorAll('button').forEach((b,i)=>{b.className=i===cut?'current':i>cut?'later':'';b.setAttribute('aria-pressed',String(i===cut))})
 pendingPoints=true
 syncPoints()
 closeCard()
}
function icon(){
 const text=timer?'Pause filing history':'Play filing history'
 $('play').innerHTML='<svg width="16" height="16" viewBox="0 0 18 18" fill="currentColor"><path d="'+(timer?'M4 3h4v12H4zM11 3h4v12h-4z':'M5 2 16 9 5 16Z')+'"/></svg>'
 $('play').setAttribute('aria-label',text);$('play').title=text
}
function pause(){clearInterval(timer);timer=0;icon()}
$('play').onclick=()=>{
 if(timer){pause();return}
 if(cut>=23)cut=-1
 function step(){
  cut++;render()
  if(cut===23)pause()
 }
 timer=setInterval(step,1050);icon();step()
}
$('bars').onclick=e=>{const bar=e.target.closest('button');if(!bar)return;pause();cut=+bar.dataset.month;render()}
$('all').onclick=()=>{pause();cut=24;render()}
$('q').oninput=$('sector').onchange=$('limit').onchange=filter
$('located').onclick=()=>{only=!only;$('located').classList.toggle('on',only);$('located').setAttribute('aria-pressed',String(only));filter()}
$('sort').onclick=()=>{alpha=!alpha;$('sort').textContent=alpha?'Name A–Z':'Cost ↓';pause();render()}
function reset(){
 only=alpha=false;cut=24;$('sort').textContent='Cost ↓';$('located').classList.remove('on');$('located').setAttribute('aria-pressed','false')
 $('q').value=$('sector').value='';$('limit').value='0';filter()
}
$('reset').onclick=reset
theme();mode();filter()

;addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||!Number.isInteger(e.data?.site))return;const r=rows[e.data.site];if(r){if(ready)show(r);else map.once('load',()=>show(r))}})
if(cfg.filing){
 const target=rows.find(r=>r.id===cfg.filing)
 if(target)map.once('load',()=>show(target))
}
window.copperStarted=true;
