import {codes, dollars, figures, node} from './markets.js';

// Label anchors in the atlas' 800 x 620 coordinate system, separate from the
// projected metro centers so that neighboring markets can be selected easily.
const labels = {
  Dallas:[616,66], 'Fort Worth':[395,117], Houston:[703,208], Galveston:[705,410],
  Austin:[343,292], 'San Antonio':[350,434], 'New Braunfels':[563,462],
  'El Paso':[88,232], Lubbock:[176,135], Midland:[175,333], 'College Station':[553,244]
};

export function texasOverview(cities, href) {
  const root=node('section','copper-workspace tx-overview');
  root.setAttribute('aria-label','All Texas');
  const panel=node('div','tx-panel');
  const headline=node('h1','', 'Texas');
  headline.append(node('span','','.'));
  const note=node('p','tx-note','Select a metro to open its development map.');
  const list=node('nav','tx-list');
  list.setAttribute('aria-label','Metro maps');
  const stage=node('div','tx-stage');
  panel.append(node('div','tx-tag','Development map  /  All metros'),headline,note);
  root.append(panel,stage,list);
  const rows=new Map();
  for(const city of cities){
    const link=node('a','tx-row');
    link.href=href(city);
    link.append(node('strong','',city),node('small','',''),node('b','',''),node('span','','\u2197'));
    list.append(link);
    rows.set(city,link);
  }
  figures().then(async data=>{
    if(!root.isConnected) return;
    if(!data?.byCity?.length) {
      stage.append(node('p','tx-note','Filing totals unavailable. Choose a metro from the list.'));
      return;
    }
    const byCity=data.byCity.filter(d=>rows.has(d.city) && Object.hasOwn(labels,d.city));
    note.textContent=dollars.format(data.cost)+' estimated cost across '+data.n.toLocaleString('en-US')+
      ' filings in the last '+data.months+' months. Choose a metro to explore.';
    for(const d of byCity){
      const row=rows.get(d.city);
      row.querySelector('small').textContent=d.n.toLocaleString('en-US')+' filings';
      row.querySelector('b').textContent=dollars.format(d.cost);
      list.append(row);
    }
    // A shared market has no independent published total. Draw only a
    // locator, with no cost tower, and keep the statewide sum unchanged.
    for(const city of cities){
      if(!Object.hasOwn(labels,city)||byCity.some(d=>d.city===city))continue;
      const row=rows.get(city);
      row.querySelector('small').textContent=city==='Galveston'?'Included in Houston':'No separate total';
      list.append(row);
      byCity.push({city,cost:null});
    }
    try {
      await import('./texas-art.js');
      if(!root.isConnected) return;
      const canvas=node('canvas','');
      canvas.width=1600;
      canvas.height=1240;
      canvas.setAttribute('aria-hidden','true');
      const art=node('div','tx-art');
      art.append(canvas);
      const draw=window.terraTexas(canvas,{byCity},(d,x,y)=>{
        const pin=node('a','tx-pin');
        pin.href=href(d.city);
        pin.setAttribute('aria-label',d.city+' development map');
        pin.style.left=x/8+'%';
        pin.style.top=y/6.2+'%';
        pin.append(node('span','',d.city),node('b','',codes[d.city]));
        art.append(pin);
        const row=rows.get(d.city);
        for(const [from,to] of [[row,pin],[pin,row]]){
          for(const event of ['mouseenter','focus','mouseleave','blur']){
            from.addEventListener(event,()=>to.classList.toggle('lit',event==='mouseenter'||event==='focus'));
          }
        }
      },labels);
      stage.append(art);
      const start=performance.now();
      function grow(now){
        if(!root.isConnected) return;
        const t=Math.max(0,Math.min(1,(now-start)/930));
        draw(1-(1-t)**3);
        if(t<1) requestAnimationFrame(grow);
      }
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) draw(1);
      else requestAnimationFrame(grow);
    } catch {
      stage.replaceChildren(node('p','tx-note','Atlas unavailable. Choose a metro from the list.'));
    }
  });
  return root;
}
