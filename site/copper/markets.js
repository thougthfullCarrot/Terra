const codes = {Dallas:'DAL',Austin:'AUS',Houston:'HOU','San Antonio':'SAT','College Station':'CLL',Lubbock:'LBB','El Paso':'ELP','Fort Worth':'FTW',Galveston:'GAL',Midland:'MID','New Braunfels':'NB'};
const dollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2});
let totals;
function figures() {
  return totals ??= fetch('filed.json',{cache:'no-cache'}).then(r=>{
    if(!r.ok) throw Error('No public totals');
    return r.json();
  }).catch(()=>{ totals=null; return null; });
}
function node(tag,cls,text) {
  const element=document.createElement(tag);
  element.className=cls;
  if(text!=null) element.textContent=text;
  return element;
}
function skyline(host,city) {
  host.dataset.place=city;
  import('./art.js').then(({marketPanorama})=>{
    if(host.isConnected && host.dataset.place===city) marketPanorama(host,city);
  }).catch(()=>{}); // Keep the data usable without artwork.
}
export function citySky(host,city,tool) {
  const title=tool ? node('div','mk-toolintro') : host;
  if(tool) {
    title.append(node('div','mk-tool-heading',tool));
    host.append(title);
  } else {
    title.classList.add('mk-city');
    const link=node('a','mk-link','Explore map →');
    link.href='#markets&tool=map&city='+encodeURIComponent(city);
    title.append(link);
  }
  skyline(title,city||'All cities');
}
export async function spotlight(host,cities) {
  const box=node('section','mk-hero');
  host.append(box);
  const data=await figures();
  if(!box.isConnected) return;
  const rows=data?.byCity?.filter(r=>cities.includes(r.city)&&Number.isFinite(r.cost)&&Number.isFinite(r.n));
  if(!rows?.length){box.remove();return;}
  const lead=node('div','mk-hl'),chart=node('div','mk-chart'),head=node('div','mk-chartHead');
  const toggle=node('div','mk-seg'),bars=node('div','mk-bars');
  bars.setAttribute('role','group');
  bars.setAttribute('aria-label','Compare Texas markets');
  const table=node('div','mk-table');
  head.append(node('span','mono','Texas · '+rows.length+' markets'),toggle);
  chart.append(head,bars);
  box.append(lead,chart);
  host.append(table);
  let key='cost',selected=rows[0],sort='cost',ascending=false;
  const number=n=>n.toLocaleString('en-US');
  const value=r=>key==='cost'?dollars.format(r.cost):number(r.n);
  function select(row) {
    selected=row;
    const details=node('a','mk-link','City details →');
    details.href='#markets&city='+encodeURIComponent(row.city);
    lead.replaceChildren(node('div','mono','Market spotlight / '+codes[row.city]),node('h2','',row.city),
      node('div','mk-amount',value(row)),node('p','muted',(key==='cost'?number(row.n)+' filings':dollars.format(row.cost)+' estimated')+' · Last '+data.months+' months'),details);
    skyline(box,row.city);
    for(const b of bars.children)b.setAttribute('aria-pressed',String(b.dataset.col===row.city));
  }
  const grid=node('table',''),body=node('tbody',''),header=grid.createTHead().insertRow();
  grid.setAttribute('aria-label','Texas development filings');
  grid.append(body);
  table.append(node('h2','','All markets'),node('small','','Filing estimates through '+data.asOf),grid);
  function list(){
    const sorted=[...rows].sort((a,b)=>(ascending?1:-1)*(sort==='city'?a.city.localeCompare(b.city):a[sort]-b[sort]));
    body.replaceChildren();
    for(const row of sorted){
      const tr=body.insertRow(),a=node('a','',row.city),map=node('a','','Open map ↗');
      a.href='#markets&city='+encodeURIComponent(row.city);
      map.href='#markets&tool=map&city='+encodeURIComponent(row.city);
      map.setAttribute('aria-label','Open '+row.city+' map');
      tr.insertCell().append(a);
      tr.insertCell().textContent=number(row.n);
      const cost=tr.insertCell();
      cost.textContent=dollars.format(row.cost);
      cost.style.setProperty('--share',100*row.cost/Math.max(1,...rows.map(r=>r.cost))+'%');
      tr.insertCell().append(map);
    }
    for(const cell of header.cells)cell.setAttribute('aria-sort',cell.dataset.key===sort?(ascending?'ascending':'descending'):'none');
  }
  for(const [field,label] of [['city','Market'],['n','Filings'],['cost','Estimated cost'],['','Map']]){
    const th=node('th','');
    header.append(th);
    if(!field){th.textContent=label;continue;}
    th.dataset.key=field;
    const b=node('button','',label);
    th.append(b);
    b.onclick=()=>{ascending=field===sort?!ascending:field==='city';sort=field;list();};
  }
  function draw(){
    bars.replaceChildren();
    const sorted=[...rows].sort((a,b)=>b[key]-a[key]);
    bars.style.gridTemplateColumns='repeat('+rows.length+',minmax(0,1fr))';
    sorted.forEach((row,index)=>{
      const b=node('button','mk-col'),bar=node('span','mk-bar');
      b.dataset.col=row.city;
      b.title=row.city+' · '+value(row);
      b.setAttribute('aria-label',b.title);
      b.style.setProperty('--h',100*row[key]/Math.max(1,sorted[0][key])+'%');
      b.style.setProperty('--lag',index*32+'ms');
      bar.append(node('i',''),node('span','',value(row)));
      b.append(bar,node('b','',codes[row.city]||row.city.slice(0,3)));
      b.onclick=()=>select(row);
      bars.append(b);
    });
    for(const b of toggle.children)b.setAttribute('aria-pressed',String(b.dataset.chart===key));
    select(selected);list();
  }
  for(const [field,label] of [['cost','Cost'],['n','Filings']]){
    const b=node('button','',label);
    b.dataset.chart=field;
    b.onclick=()=>{key=sort=field;ascending=false;draw();};
    toggle.append(b);
  }
  draw();
}

export {codes, dollars, figures, node};
