const defaults='All cities';

export async function panorama(page, city) {
  const title=document.getElementById(page+'-title');
  const label=city || defaults;
  if (!title || title.dataset.place===label) return;
  title.dataset.place=label;
  title.classList.add('copper-sky');
  title.replaceChildren();
  const caption=document.createElement('small');
  caption.textContent=label;
  const text=document.createElement('span');
  text.textContent=page==='news'?'News':'Events';
  title.append(caption,text);
  const art=await import('./art.js').catch(()=>null);
  if(art && title.dataset.place===label)art.marketPanorama(title,label==='Online'?defaults:label);
}

export async function illustration(lead,headline) {
  const wrap=document.createElement('div');
  wrap.className='copper-model';
  const canvas=document.createElement('canvas');
  wrap.append(canvas);
  lead.prepend(wrap);
  const text=[headline.title,...(headline.topics||[])].join(' ');
  const id=/data cent/i.test(text)?'center':/apartments?|multifamily|housing/i.test(text)?'lee':
    /office|tower/i.test(text)?'hess':/industrial|warehouse|manufactur/i.test(text)?'power':
    /retail|shop|store/i.test(text)?'retail':/development|deals/i.test(text)?'oro':null;
  if(!id){wrap.remove();return}
  const art=await import('./art.js').catch(()=>null);
  if(art && window.houGL && canvas.isConnected)art.showcaseNews(canvas,id);
  else wrap.remove();
}
