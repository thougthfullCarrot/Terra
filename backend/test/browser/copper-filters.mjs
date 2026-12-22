// Run the same six filter changes in the PR check and benchmark.
export async function filterTimes(frame) {
  // Wait for camera travel and initial GPU setup before measuring six
  // consecutive changes. Include all rendering between successive frames.
  await frame.locator('#map[aria-busy="false"]').waitFor({state:'attached',timeout:30000});
  return frame.locator('#limit').evaluate(async select => {
    const samples = [];
    for (const value of ['1','0','100','0','10','0']) {
      const start = performance.now();
      select.value = value;
      if (select.value !== value) throw Error('Cost option missing: '+value);
      select.dispatchEvent(new Event('change', {bubbles:true}));
      await new Promise(requestAnimationFrame);
      samples.push(performance.now()-start);
    }
    return samples;
  });
}

export const copper = page => page.frameLocator('.copper-workspace iframe');
export const full = (page,count,timeout=30000) => copper(page).locator('.stats')
  .filter({hasText:count.toLocaleString('en-US')+' filings'}).waitFor({state:'attached',timeout});

export async function openList(frame) {
  const drawer = frame.locator('#drawer');
  if (await drawer.isVisible() && await drawer.getAttribute('aria-expanded')==='false') await drawer.click();
}

export async function checkMap({page,base,byCity,biggest,log,v,shots}) {
  const frame = copper(page);
  const rows = byCity.get(biggest);
  const valid = p => !p.approximate && p.location?.method!=='none' && p.lng>=-107 && p.lng<=-93 && p.lat>=25 && p.lat<=37;
  const count = async id => Number((await frame.locator(id).textContent()).split(' ')[0].replaceAll(',',''));
  await page.goto(base+'#markets&tool=map&view=classic&city='+encodeURIComponent(biggest)+'&filing='+encodeURIComponent(rows[0].id));
  await full(page,rows.length);
  const hash=new URL(page.url()).hash;
  log(v+' old bookmarks keep city and filing in Copper',hash.includes('view=copper') && hash.includes('filing=') && await frame.locator('#cityLabel').textContent()===biggest);
  await frame.locator('#card').filter({hasText:rows[0].id}).waitFor({timeout:20000});
  log(v+' project detail shows a filing description',Boolean((await frame.locator('#card .project-description').innerText()).trim()));
  await frame.locator('#card .close').click();
  await frame.locator('#metro').click();
  await openList(frame);
  const summaries = frame.locator('#list button .filing-summary');
  log(v+' every rendered result includes a short description',
    await summaries.count() === await frame.locator('#list button').count() &&
    await summaries.evaluateAll(els=>els.length>0 && els.every(el=>el.textContent.trim())));
  const metro=frame.getByLabel('Choose a metro');
  log(v+' picker has only metros and All Texas',await metro.locator('option').count()===new Set([...byCity.keys(),'Galveston']).size+1 && !await metro.locator('option[value="tools"]').count());
  const times=await filterTimes(frame);
  log(v+' cost filter paints within 150 ms',Math.max(...times)<150,times.map(Math.round).join(', ')+' ms');
  for (const limit of [1,10,100,0]) {
    await frame.locator('#limit').selectOption(String(limit));
    const expected=rows.filter(p=>p.cost>=limit*1e6);
    log(v+' cost '+limit+'M',await count('#total')===expected.length);
    log(v+' mapped '+limit+'M',await count('#mapped')===expected.filter(valid).length);
    await frame.locator('#located').click();
    log(v+' mapped only '+limit+'M',await count('#total')===expected.filter(valid).length);
    await frame.locator('#located').click();
  }
  const sectors=await frame.locator('#sector option').allTextContents();
  let sum=0;
  for(const sector of sectors.slice(1)){
    await frame.locator('#sector').selectOption(sector);
    sum+=await count('#total');
    log(v+' sector '+sector,await frame.locator('#list button small').evaluateAll((els,s)=>els.length>0 && els.every(el=>el.textContent.includes(s)),sector));
  }
  log(v+' sectors cover every filing',sum===rows.length);
  await frame.locator('#reset').click();
  log(v+' reset restores full list',await count('#total')===rows.length);
  await frame.locator('#sort').click();
  log(v+' alphabetical order',await frame.locator('#list strong').evaluateAll(els=>els.length>0 && els.every((el,i)=>!i || els[i-1].textContent.localeCompare(el.textContent)<=0)));
  for (const p of [rows.find(valid),rows.find(p=>p.approximate),rows.find(p=>p.lat==null)].filter(Boolean)){
    await openList(frame);
    await frame.locator('#q').fill(p.id);
    const result=frame.locator('#list button').filter({hasText:p.name}).first();
    log(v+' search '+p.id,await result.count()>0);
    await result.press('Enter');
    const card=frame.locator('#card');
    log(v+' project details '+p.id,await card.isVisible() && (await card.textContent()).includes(p.id));
    log(v+' accurate pin eligibility '+p.id,(await count('#mapped')>0)===rows.some(r=>valid(r)&&r.id.toLowerCase().includes(p.id.toLowerCase())));
    await card.locator('.close').click();
  }
  await openList(frame);
  await frame.locator('#reset').click();
  if (shots) await page.screenshot({path:shots+'/'+v+'-copper.png'});
  const sa=byCity.get('San Antonio');
  if(sa){
    const mapTop=()=>page.locator('.copper-workspace iframe').evaluate(el=>el.getBoundingClientRect().top);
    const beforeSwitch=await mapTop();
    await metro.selectOption('Dallas');
    await metro.selectOption('San Antonio');
    await full(page,sa.length);
    await openList(frame);
    await page.locator('#m-body:not([aria-busy]) .copper-workspace').waitFor();
    log(v+' rapid metro changes leave one frame',await page.locator('#m-body iframe').count()===1);
    log(v+' metro picker stays in place under the header',Math.abs(await mapTop()-beforeSwitch)<=1 && await page.evaluate(()=>window.scrollY===0));
    log(v+' metro switch to San Antonio',await metro.inputValue()==='San Antonio');
    const pdl=sa.find(p=>p.id==='TABS2026006871');
    log(v+' PDL Club in the build',Boolean(pdl));
    for(const q of ['PDL Club',pdl?.id,pdl?.address?.split(',')[0]].filter(Boolean)){
      await frame.locator('#q').fill(q);
      log(v+' PDL search '+q,await frame.locator('#list button').filter({hasText:/PDL Club/i}).count()>0);
    }
  }
  await metro.selectOption({label:'All Texas'});
  await page.locator('.tx-list').waitFor();
  log(v+' statewide selector',await page.locator('.tx-row').count()>=byCity.size);
  await page.goto(base+'#markets&city='+encodeURIComponent(biggest));
  await page.locator('.devx-teaser-open').click();
  await full(page,rows.length);
  log(v+' market teaser opens the same city',await metro.inputValue()===biggest);
}
