import {filedTotals} from '../../../site/filed.js';
import {marketData} from '../../../site/copper.js';

// Exercise both account states offline. No auth credentials or emails leave the test.
export async function checkCopperPages(browser,base,data,log) {
  const totals = filedTotals(data.projects,data.asOf);
  const errors=[];
  async function open(member, offline=false) {
    const page=await browser.newPage({viewport:{width:1440,height:960}});
    page.on('pageerror', error=>errors.push(error.message));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r=>r.abort());
    await page.route('**/filed.json', r=>offline?r.abort():r.fulfill({json:totals}));
    if (!member) await page.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:
      "export const CONFIG={supabaseUrl:'https://fake.supabase.co',supabaseAnonKey:'anon',watchlists:false,developmentReports:false}"}));
    await page.goto(base+'#news');
    return page;
  }
  const visitor=await open(false);
  const tour=visitor.frameLocator('.copper-intro-frame');
  await tour.locator('#pSkip').click({timeout:15000});
  await tour.locator('.login').click();
  await visitor.locator('#signin-email').waitFor({timeout:5000});
  log('Copper tour hands off to sign-in',await visitor.locator('#mode-signin').getAttribute('aria-pressed')==='true');
  await visitor.locator('.copper-auth-close').click();
  await tour.locator('a[href="#access-news"]').click();
  log('News keeps the Copper intro behind the account dialog', await visitor.locator('.copper-auth').isVisible() && await visitor.locator('.copper-intro-frame').isVisible());
  await visitor.close();
  const fallback=await open(false,true);
  await fallback.locator('#welcome-signin').click();
  log('Offline public totals still allow Copper sign-in',await fallback.locator('.copper-auth #signin-email').isVisible() && await fallback.locator('#welcome,#pitch,.hz-hero').count()===0);
  await fallback.close();
  const interrupted=await open(true,true);
  await interrupted.waitForFunction(()=>!document.querySelector('#feed').hidden);
  await interrupted.evaluate(async ()=>{
    const home=await import('./home-view.js');
    home.setHomeAccount({});
    location.hash='#home';
  });
  const retry=interrupted.locator('#copper-home .homeStatus button');
  await retry.waitFor({timeout:20000});
  log('Home stays in Copper without totals',await interrupted.locator('#home-sky,#home-jobs-count,.hd-hero').count()===0 &&
    await interrupted.locator('#copper-home .homeStatus a[href*="view=copper"]').isVisible());
  await interrupted.route('**/filed.json',r=>r.fulfill({json:totals}));
  await retry.click();
  await interrupted.locator('#copper-home #switchH').waitFor({timeout:30000});
  log('Home retry restores the market dashboard',!(await retry.isVisible()));
  await interrupted.close();
  const member=await open(true);
  await member.waitForFunction(()=>!document.querySelector('#feed').hidden);
  await member.evaluate(async ()=>{
    const home=await import('./home-view.js');
    home.setHomeAccount({});
    location.hash='#home';
  });
  await member.locator('#copper-home .artH.is-built').waitFor({timeout:30000});
  log('Copper Home displays a city and live filing links',await member.locator('#copper-home .beacon').count()>0);
  const homeCity = totals.byCity[0].city;
  const ranked = marketData(data,homeCity).rows.sort((a,b)=>b.amount-a.amount);
  const featured = ranked.filter((row,i)=>ranked.findIndex(other=>other.n===row.n)===i).slice(0,3);
  log('Home models follow the featured filings',await member.locator('#copper-home .artH').getAttribute('data-types')===featured.map(r=>r.type).join(','));
  log('Home shows a short filing description',Boolean((await member.locator('#copper-home .projectDescription').first().innerText()).trim()));
  log('Home switcher stays centered',await member.locator('#switchH').evaluate(b=>{
    const arrow=b.querySelector('svg').getBoundingClientRect(),box=b.getBoundingClientRect();
    return Math.abs(arrow.y+arrow.height/2-box.y-box.height/2)<2;
  }));
  log('Home has no horizontal scrollbar',await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await member.locator('#switchH').click();
  const second=member.locator('#chooseH a[href^="#home"]').nth(1);
  const city=await second.innerText();
  await second.click();
  await member.locator('#copper-home h1').filter({hasText:city.replace('✓','').trim()}).waitFor();
  await member.locator('#copper-home:not([aria-busy]) .artH.is-built').waitFor();
  await member.evaluate(()=>{
    location.hash='home&city=Houston';
    setTimeout(()=>{location.hash='home&city=Austin'},25);
  });
  await member.locator('#copper-home:not([aria-busy]) h1').filter({hasText:'Austin'}).waitFor();
  log('Rapid Home changes leave one active skyline',await member.locator('#copper-home .homeDash').count()===1);
  for (const section of ['news','events']){
    await member.goto(base+'#'+section);
    const canvas=member.locator('#'+section+'-title canvas[data-market]');
    await canvas.waitFor({timeout:15000});
    log('Copper '+section+' panorama renders',await canvas.evaluate(c=>c.width>0 && c.height>0));
  }
  await member.goto(base+'#markets');
  const markets = member.locator('#copper-markets');
  await markets.locator('.mk-hero').waitFor();
  const copperTab=await member.locator('#m-tool-data').evaluate(el=>{
    const style=getComputedStyle(el);
    return [style.backgroundColor,style.borderBottomColor];
  });
  log('Selected Markets tab has a copper underline and no legacy white fill',copperTab[0]==='rgba(0, 0, 0, 0)' && copperTab[1]==='rgb(255, 147, 86)',copperTab.join(' / '));
  await markets.locator('.mk-col').first().waitFor();
  log('Markets compares every published metro', await markets.locator('.mk-col').count()===totals.byCity.length);
  await member.setViewportSize({width:390,height:844});
  log('Markets chart and table fit on a phone',await markets.evaluate(m=>[...m.querySelectorAll('.mk-bars,table')].every(el=>el.getBoundingClientRect().right<=innerWidth+1)));
  await member.setViewportSize({width:1440,height:960});
  await markets.locator('[data-chart="n"]').click();
  const bar=markets.locator('.mk-col').nth(1);
  const picked=await bar.getAttribute('data-col');
  await bar.click();
  await markets.locator('canvas[data-market="'+picked+'"]').waitFor();
  log('Market spotlight changes skyline and filings',await markets.locator('.mk-amount').innerText()===totals.byCity.find(d=>d.city===picked).n.toLocaleString('en-US'));
  await markets.locator('.mk-link').click();
  await member.locator('.city-head canvas[data-market="'+picked+'"]').waitFor();
  log('City details carry the selected skyline',await member.locator('.city-picker select').inputValue()===picked);
  log('No legacy animated contours',await member.locator('canvas.page-topo,canvas.topo').count()===0);
  await member.goto(base+'#markets&tool=map&view=overview');
  const atlas=member.locator('.tx-overview');
  await atlas.locator('.tx-pin').first().waitFor({timeout:12000});
  const names=(await atlas.locator('.tx-row strong').allTextContents()).sort();
  log('Texas map links every published metro',JSON.stringify((await atlas.locator('.tx-pin span').allTextContents()).sort())===JSON.stringify(names));
  for(const width of [1440,390]){
    await member.setViewportSize({width,height:844});
    log('Metro labels stay separate at '+width,await atlas.evaluate(el=>{
      const boxes=[...el.querySelectorAll('.tx-pin')].map(a=>a.getBoundingClientRect());
      return boxes.every((a,i)=>a.width>0 && a.left>=0 && a.right<=innerWidth && boxes.slice(i+1).every(b=>
        a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom));
    }));
  }
  await member.setViewportSize({width:1440,height:960});
  await atlas.locator('.tx-pin').filter({hasText:'Galveston'}).click();
  const coast=member.frameLocator('.copper-workspace iframe');
  await coast.locator('#cityLabel').filter({hasText:'Galveston'}).waitFor({timeout:30000});
  await coast.locator('#list button').first().waitFor({timeout:30000});
  log('Galveston opens its own project list',await coast.getByLabel('Choose a metro').inputValue()==='Galveston');
  await coast.getByLabel('Choose a metro').selectOption({label:'All Texas'});
  await atlas.locator('.tx-pin').filter({hasText:'Houston'}).click();
  await member.locator('.copper-workspace iframe[title="Houston development map"]').waitFor({timeout:15000});
  log('Houston opens in Copper',member.url().includes('view=copper'));
  await member.close();
  log('No Copper page errors',!errors.length,errors.join(' | '));
}
