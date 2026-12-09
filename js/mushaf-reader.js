/* Read-only Madinah mushaf. Reading progress is owned by the existing QIRA tracker. */
(()=>{
'use strict';
const base=new URL('data/mushaf/',document.baseURI), cacheKey='qira-mushaf-qcf-v2-1';
const total=604, packCount=21;
let model, pendingModel, page=1, studentId=null, readingMode=null, generation=0, opened=false, busy=false, prefetching=false, origin=null, lastFocus=null;
const fonts=new Map(), packs=new Map();
const overlay=document.createElement('section');overlay.id='qira-mushaf';overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Mushaf Al-Quran');
overlay.innerHTML='<div class="qm-chrome"><button type="button" class="qm-close" aria-label="Tutup Al-Quran">×</button><span>Al-Quran</span><span class="qm-status" role="status"></span></div><div class="qm-stage"><div class="qm-page"><div class="qm-top"><span class="qm-juz"></span><span class="qm-surah"></span></div><div class="qm-lines" dir="rtl" lang="ar"></div><div class="qm-bottom"></div></div></div><div class="qm-nav"><button type="button" class="qm-next" aria-label="Muka surat seterusnya">‹</button><span class="qm-hint">Selak halaman</span><button type="button" class="qm-prev" aria-label="Muka surat sebelumnya">›</button></div>';
document.body.append(overlay);
const $=s=>overlay.querySelector(s),sheet=$('.qm-page'),lines=$('.qm-lines'),status=$('.qm-status'),stage=$('.qm-stage');
async function cachedFile(name){
 const url=new URL(name,base).href;let cache;
 try{cache=await caches.open(cacheKey);const r=await cache.match(url);if(r)return r}catch{}
 const r=await fetch(url);if(!r.ok)throw Error('Mushaf asset '+name+' HTTP '+r.status);
 if(cache)try{await cache.put(url,r.clone())}catch{}
 return r;
}
function loadModel(){if(!pendingModel)pendingModel=cachedFile('pages.json').then(r=>r.json()).then(x=>{if(x.pages.length!==604||x.fontIndex.length!==604)throw Error('Incomplete mushaf');model=x;return x}).catch(e=>{pendingModel=null;throw e});return pendingModel}
function pack(n){if(!packs.has(n)){if(packs.size>=2)packs.delete(packs.keys().next().value);packs.set(n,cachedFile('fonts-'+n+'.bin').then(r=>r.arrayBuffer()).catch(e=>{packs.delete(n);throw e}))}return packs.get(n)}
async function font(n){const key=n==='header'?'qm-header':'qm-page-'+n;if(fonts.has(key)){const entry=fonts.get(key);fonts.delete(key);fonts.set(key,entry);return key}
 let bytes;if(n==='header')bytes=await (await cachedFile('surah-header.woff2')).arrayBuffer();else{const [p,o,len]=model.fontIndex[n-1];bytes=(await pack(p)).slice(o,o+len);if(bytes.byteLength!==len)throw Error('Incomplete font')}
 const face=await new FontFace(key,bytes,{display:'block'}).load();if(fonts.has(key))return key;document.fonts.add(face);fonts.set(key,face);
 while(fonts.size>12){const first=fonts.keys().next().value;document.fonts.delete(fonts.get(first));fonts.delete(first)}return key;
}
async function prepareOffline(){if(prefetching)return;prefetching=true;
 try{const c=await caches.open(cacheKey);const names=['pages.json','surah-header.woff2',...Array.from({length:packCount},(_,i)=>'fonts-'+(i+1)+'.bin')];let done=0;
 for(const name of names){const url=new URL(name,base).href;if(!await c.match(url)){if(!navigator.onLine)throw Error('offline');await cachedFile(name);if(!await c.match(url))throw Error('storage unavailable')}done++;status.textContent='Offline '+Math.round(done/names.length*100)+'%'}
 status.textContent='Offline sedia';
 }catch{status.textContent='Offline belum lengkap'}finally{prefetching=false}
}
function progress(surah){try{const student=stu(studentId);return Math.max(0,Number(student?.rec?.[readingMode]?.[surah])||0)}catch{return 0}}
function fit(){if(!opened||busy||!lines.clientWidth)return;const width=lines.clientWidth;
 for(const row of lines.querySelectorAll('.qm-line')){if(row.classList.contains('qm-surah-head'))continue;row.style.fontSize='';const available=row.clientWidth;if(!available)continue;const wordWidths=[...row.children].reduce((s,w)=>s+w.getBoundingClientRect().width,0);const gap=row.classList.contains('qm-centered')?Math.max(0,row.children.length-1)*parseFloat(getComputedStyle(row).columnGap||0):0;const ratio=(wordWidths+gap)/available;if(ratio>0.985)row.style.fontSize=(parseFloat(getComputedStyle(row).fontSize)*.985/ratio)+'px';}
}
function paintColors(){if(!opened)return;const counts=new Map();for(const w of lines.querySelectorAll('[data-ayah]')){const s=Number(w.dataset.surah);if(!counts.has(s))counts.set(s,progress(s));w.classList.toggle('qm-read',Number(w.dataset.ayah)<=counts.get(s))}}
async function render(n,dir=0){
 const token=++generation;page=n;busy=true;lines.replaceChildren();lines.textContent='Memuatkan halaman…';lines.classList.add('qm-loading');$('.qm-bottom').textContent=n;$('.qm-next').disabled=n===total;$('.qm-prev').disabled=n===1;
 try{await loadModel();const data=model.pages[n-1];const families=await Promise.all([font(n),data.some(l=>l[0]==='b')?font(1):null,data.some(l=>l[0]==='h')?font('header'):null]);if(!opened||token!==generation)return;
 page=n;const info=model.pageInfo[n-1],surahs=[...new Set(data.flatMap(l=>l[0]==='w'?l[2].map(w=>w[0]):[]))];$('.qm-juz').textContent='Juzuk '+info[1];$('.qm-surah').textContent=surahs.map(s=>model.names[s-1]).join(' / ');
 sheet.classList.toggle('qm-opening-page',n<=2);lines.replaceChildren();lines.classList.remove('qm-loading');
 for(const l of data){const row=document.createElement('div');row.className='qm-line';if(l[0]==='w'){row.style.fontFamily=families[0];if(l[1]||n<=2)row.classList.add('qm-centered');for(const [s,a,g,t] of l[2]){const span=document.createElement('span');span.dataset.surah=s;span.dataset.ayah=a;span.textContent=g;span.setAttribute('aria-label',t);row.append(span)}}else if(l[0]==='h'){row.classList.add('qm-surah-head');row.style.fontFamily=families[2];row.textContent=String.fromCodePoint(model.headerCodes[l[1]-1]);row.setAttribute('aria-label',model.names[l[1]-1])}else{row.classList.add('qm-centered','qm-basmala');row.style.fontFamily=families[1];row.textContent=l[1];row.setAttribute('aria-label','Bismillah')};lines.append(row)}
 busy=false;paintColors();fit();if(dir){sheet.classList.remove('qm-turn-next','qm-turn-prev');void sheet.offsetWidth;sheet.classList.add(dir>0?'qm-turn-next':'qm-turn-prev')}
 }catch(e){if(token!==generation)return;busy=false;lines.classList.add('qm-loading');lines.textContent='Halaman belum tersedia. Sambung internet untuk menyediakan mushaf.';status.textContent='Offline belum lengkap';console.warn(e)}
}
function turn(d){if(!opened||busy)return;const n=Math.max(1,Math.min(total,page+d));if(n!==page)render(n,d)}
async function open(){if(opened)return;const id=sel,s=Number(sur),a=Math.max(1,Number(tmp)||1);studentId=id;readingMode=rt;opened=true;lastFocus=document.activeElement;overlay.hidden=false;document.body.classList.add('qm-open');$('.qm-close').focus();lines.textContent='Memuatkan mushaf…';lines.classList.add('qm-loading');const token=++generation;
 try{await loadModel();if(!opened||token!==generation)return;const n=model.ayahPages[s]?.[a-1];if(!n)throw Error('No page mapping');await render(n);if(opened)void prepareOffline()}catch{if(opened){lines.textContent='Mushaf belum tersedia. Sambung internet untuk muat turun awal.';status.textContent='Offline belum lengkap'}}
}
function close(){opened=false;busy=false;generation++;overlay.hidden=true;document.body.classList.remove('qm-open');lastFocus?.focus?.({preventScroll:true})}
document.addEventListener('click',e=>{if(e.target.closest('#ql')){e.preventDefault();open()}},true);
$('.qm-close').onclick=close;$('.qm-next').onclick=()=>turn(1);$('.qm-prev').onclick=()=>turn(-1);
stage.addEventListener('pointerdown',e=>{if(e.button!==0)return;origin={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointerup',e=>{if(!origin||origin.id!==e.pointerId)return;const dx=e.clientX-origin.x,dy=e.clientY-origin.y;origin=null;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy))turn(dx>0?1:-1)});
stage.addEventListener('pointercancel',()=>origin=null);
document.addEventListener('keydown',e=>{if(!opened||document.querySelector('.qt-dialog[open]'))return;if(e.key==='Escape')close();else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(e.key==='ArrowLeft'?1:-1)}});
new ResizeObserver(fit).observe(lines);sheet.addEventListener('animationend',()=>sheet.classList.remove('qm-turn-next','qm-turn-prev'));
window.addEventListener('online',()=>{if(opened){void prepareOffline();if(lines.classList.contains('qm-loading'))render(page)}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&opened)paintColors()});
})();
