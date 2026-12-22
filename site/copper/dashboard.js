import {marketArt,drawBldgs} from './art.js';
import { marketData } from '../copper.js';
import { dateParts,zoneOf } from '../events.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';');
const D={esc},i=key=>({down:'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 7l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',upRight:'↗',arrow:'→',right:'›',check:'✓',map:'◫'}[key]||'');
export function dashboard(host,city,files,projects,headlines,events,select){
 const shadow=host.shadowRoot||host.attachShadow({mode:'open'});
 const css=document.createElement('link');css.rel='stylesheet';css.href='./copper/home.css';
 const root=document.createElement('div'), $=s=>root.querySelector(s)
 if(!shadow.querySelector('link'))shadow.append(css)
 shadow.querySelector('.homeStatus')?.remove()
 if(shadow.querySelector('.homeDash')){
   root.inert=true
   root.style.cssText='position:absolute;inset:0;opacity:0;pointer-events:none'
 }
 shadow.append(root)
 const stats=files.filed.byCity.find(row=>row.city===city)
 const metros=files.filed.byCity.map(row=>row.city)
 const data=marketData({asOf:files.filed.asOf,projects},city)
 const filingCount=data.rows.length || stats.n
 const estimatedCost=stats.cost ?? (data.rows.length ? data.rows.reduce((sum,row)=>sum+row.amount,0) : null)
 data.rows.sort((a,b)=>b.amount-a.amount)
 const unique=new Map()
 for(const row of data.rows)if(!unique.has(row.n))unique.set(row.n,row)
 const highlights=[...unique.values()].slice(0,3)
 const labels=highlights.map(r=>esc(r.n.length>25?r.n.slice(0,24)+"…":r.n))
 const mapLink='#markets&view=copper&tool=map&city='+encodeURIComponent(city)
 const link=r=>mapLink+'&filing='+encodeURIComponent(r.id)
 data.bins=Array(24).fill(0)
 for(const row of data.rows)if(row.month>=0)data.bins[row.month]++
 data.recent=data.rows.filter(r=>r.month>=0).sort((a,b)=>b.month-a.month).slice(0,4)
 const safe=url=>/^https?:\/\//i.test(url)?esc(url):'#'
 root.className='homeDash'
 root.innerHTML=`<section class="overview"><div class="innerH"><div class="introH">
 <div class="dateline"><span></span>Market overview <em>/</em> ${esc(files.filed.asOf)}</div>
 <h1>${esc(city)}<button id="switchH" aria-label="Switch metro" aria-expanded="false">${i('down',23)}</button></h1>
 <div id="chooseH" hidden>${metros.map(n=>'<a href="#home&city='+encodeURIComponent(n)+'">'+esc(n)+(city===n?i('check',16):'')+'</a>').join('')}<a href="#markets">All Texas markets ${i('upRight',16)}</a></div>
 <div class="pairsH"><div><b>${estimatedCost==null?'—':'$'+(estimatedCost/1e9).toFixed(1)+'B'}</b>Estimated cost</div><div><b>${filingCount?.toLocaleString('en-US')??'—'}</b>Project filings</div></div>
 <p>Last 24 months · ${esc(city)} metro</p>
 <div class="actionsH"><a class="mapCta" href="${mapLink}">${i('map')} Open map ${i('arrow',17)}</a><a href="#markets&city=${encodeURIComponent(city)}">Market data ${i('upRight',16)}</a></div>
 </div>
 <div class="artH"><canvas aria-hidden="true"></canvas>${highlights.map((r,j)=>`<a href="${link(r)}" class="beacon" title="View ${D.esc(r.n)}" aria-label="View ${D.esc(r.n)} · ${r.c}"><span>${labels[j]}</span><b>${r.c}</b></a>`).join('')}</div>
 <small class="captionH">Illustrative skyline · Select a price to view the filing</small></div></section>
 <div class="innerH gridH"><section class="boardH"><div class="rowH"><h2>Development watch</h2><div class="tabsH"><button data-list="0">Featured</button><button data-list="1">Recent</button></div></div><div id="feedH"></div><a class="endH" href="${mapLink}">Explore all filings ${i('arrow',16)}</a></section>
 <section class="boardH"><div class="rowH"><h2>Filing activity</h2><div class="tabsH"><button data-range="6">6M</button><button data-range="12">1Y</button><button data-range="24">2Y</button></div></div><div id="chartH"></div></section>
 <section class="boardH"><div class="rowH"><h2>Market news</h2><a href="#news&city=${encodeURIComponent(city)}">All news →</a></div>
 ${headlines.slice(0,3).map(h=>`<a class="storyH" href="${safe(h.url)}" target="_blank" rel="noopener"><small>${esc(h.source)}</small>${esc(h.title)}</a>`).join('')||'<p>No recent headlines.</p>'}</section>
 <section class="boardH"><div class="rowH"><h2>Texas events</h2><a href="#events">All events →</a></div>
 ${events.slice(0,3).map(e=>{const d=dateParts(e.start,zoneOf(e));return `<a class="eventH" href="${safe(e.url)}" target="_blank" rel="noopener"><time>${esc(d?.month)}<b>${esc(d?.day)}</b></time><div>${esc(e.title)}<small>${esc(e.city)}</small></div></a>`}).join('')||'<p>No upcoming events.</p>'}</section>
 </div>`
 const cleanHome=marketArt(root.querySelector('.artH'),city,highlights.map(r=>r.type))
 const picker=$('#chooseH'),toggle=$('#switchH')
 function open(v){picker.hidden=!v;toggle.setAttribute('aria-expanded',v)}
 toggle.onclick=()=>open(picker.hidden)
 root.onclick=e=>{if(!toggle.contains(e.target))open(false)}
 root.onkeydown=e=>{if(e.key==='Escape'&&!picker.hidden){open(false);toggle.focus()}}
 picker.querySelectorAll('a[href^="#home"]').forEach((a,j)=>a.onclick=e=>{e.preventDefault();select(metros[j])})
 const display=n=>n===n.toUpperCase()?n.toLowerCase().replace(/\b\w/g,s=>s.toUpperCase()):n
 function showList(t){
  root.querySelectorAll('[data-list]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.list===t))
  let list=t===0?data.rows.slice(0,4):data.recent

  $('#feedH').innerHTML=list.map(r=>`<a class="projectH" href="${link(r)}">
    <canvas width="176" height="124" aria-hidden="true"></canvas>
    <div><strong>${D.esc(display(r.n))}</strong><small>${D.esc(r.m.split(' · ')[0])} · ${D.esc(r.k==='Other / unclassified'?r.s:r.k)}</small>
    <p class="projectDescription">${D.esc(r.description)}</p></div>
    <b>${r.c}</b>${i('right',16)}</a>`).join('')||'<p class="emptyH">No filings for this period.</p>'
  root.querySelectorAll('.projectH canvas').forEach((c,j)=>{const g=window.houGL
    const type=list[j].type
    if(g&&type>=0)g.ready.then(()=>{if(c.isConnected)drawBldgs(c,[{x:88,y:72,t:type,size:158}],176,124,.48,.54)})
    else c.hidden=true})
 }
 function chart(n){
  root.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.range===n))
  const bins=data.bins.slice(-n),peak=Math.ceil(Math.max(1,...bins)/20)*20
  const pts=bins.map((v,j)=>[j*400/(n-1),150-v*142/peak])
  const d='M'+pts.map(p=>p.join(',')).join(' L')
  const month=j=>new Date(data.year,data.start+24-n+j,1).toLocaleString('en-US',{month:'short',year:'numeric'})
  $('#chartH').innerHTML=`<div class="statH"></div><div class="plotH"><svg viewBox="0 0 400 156" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sh" x2="0" y2="1"><stop stop-color="#ff873e" stop-opacity=".39"/><stop offset="1" stop-color="#ff873e" stop-opacity=".01"/></linearGradient></defs>${[8,55,102,150].map(y=>'<path d="M0 '+y+'h400" stroke="#ffffff1f" stroke-dasharray="3 4"/>').join('')}<path d="${d} V151 H0Z" fill="url(#sh)"/><path d="${d}" stroke="#ff904b" vector-effect="non-scaling-stroke" stroke-width="2.3" stroke-linejoin="round" fill="none"/></svg>${bins.map((v,j)=>`<button style="left:${100*j/(n-1)}%;width:${100/(n-1)}%;--top:${pts[j][1]/1.56}%" aria-label="${month(j)}, ${v} filings"></button>`).join('')}</div><div class="axisH">${[0,.33,.67,1].map(k=>'<span>'+month(Math.round((n-1)*k))+'</span>').join('')}</div><small>Latest month includes filings through ${esc(files.filed.asOf)}.</small>`
  const bars=root.querySelectorAll('.plotH button')
  function mark(j){bars.forEach((b,k)=>b.classList.toggle('mark',k===j));root.querySelector('.statH').innerHTML='<b>'+bins[j]+'</b> filings in '+month(j)}
  bars.forEach((b,j)=>b.onpointerenter=b.onfocus=b.onclick=()=>mark(j))
  root.querySelector('.plotH').onpointerleave=()=>mark(n-1)
  mark(n-1)
 }
 root.querySelectorAll('[data-list]').forEach(b=>b.onclick=()=>showList(+b.dataset.list))
 root.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>chart(+b.dataset.range))
 if(data.rows.length){
   showList(0);chart(12)
 }else{
   root.querySelectorAll('.tabsH,.captionH').forEach(el=>el.remove())
   $('#feedH').textContent='Project details are unavailable.'
   $('#chartH').textContent='Filing history is unavailable.'
 }
 return cleanHome
}
