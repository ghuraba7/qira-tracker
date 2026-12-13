/* Read-only Madinah mushaf. Reading progress is owned by the existing QIRA tracker. */
(()=>{
'use strict';
const base=new URL('./',document.baseURI), cacheKey='qira-mushaf-qcf-v2-1';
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
async function build(n,target){
 await loadModel();const data=model.pages[n-1];const families=await Promise.all([font(n),data.some(l=>l[0]==='b')?font(1):null,data.some(l=>l[0]==='h')?font('header'):null]);
 const info=model.pageInfo[n-1],surahs=[...new Set(data.flatMap(l=>l[0]==='w'?l[2].map(w=>w[0]):[]))], dest=target.querySelector('.qm-lines');
 target.querySelector('.qm-juz').textContent='Juzuk '+info[1];target.querySelector('.qm-surah').textContent=surahs.map(s=>model.names[s-1]).join(' / ');target.querySelector('.qm-bottom').textContent=n;
 target.classList.toggle('qm-opening-page',n<=2);dest.replaceChildren();dest.classList.remove('qm-loading');
 for(const l of data){const row=document.createElement('div');row.className='qm-line';if(l[0]==='w'){row.style.fontFamily=families[0];if(l[1]||n<=2)row.classList.add('qm-centered');for(const [s,a,g,t] of l[2]){const span=document.createElement('span');span.dataset.surah=s;span.dataset.ayah=a;span.textContent=g;span.setAttribute('aria-label',t);span.classList.toggle('qm-read',a<=progress(s));row.append(span)}}else if(l[0]==='h'){row.classList.add('qm-surah-head');row.style.fontFamily=families[2];row.textContent=String.fromCodePoint(model.headerCodes[l[1]-1]);row.setAttribute('aria-label',model.names[l[1]-1])}else{row.classList.add('qm-centered','qm-basmala');row.style.fontFamily=families[1];row.textContent=l[1];row.setAttribute('aria-label','Bismillah')};dest.append(row)}
}
function bounds(){ $('.qm-next').disabled=busy||page===total;$('.qm-prev').disabled=busy||page===1 }
function adopt(target,n){page=n;sheet.classList.toggle('qm-opening-page',n<=2);for(const key of ['.qm-juz','.qm-surah','.qm-bottom'])sheet.querySelector(key).textContent=target.querySelector(key).textContent;lines.replaceChildren(...target.querySelector('.qm-lines').childNodes);lines.classList.remove('qm-loading');busy=false;bounds();paintColors();fit()}
async function render(n){const token=++generation;busy=true;page=n;bounds();lines.textContent='Memuatkan halaman.';lines.classList.add('qm-loading');const target=sheet.cloneNode(true);
 try{await build(n,target);if(!opened||token!==generation)return;adopt(target,n)}
 catch(e){if(token!==generation)return;busy=false;bounds();lines.textContent='Halaman belum tersedia. Sambung internet untuk menyediakan mushaf.';status.textContent='Offline belum lengkap';console.warn(e)}
}
let curl=null;
function polygon(points){return points.length>=3?'polygon('+points.map(v=>v.x+'px '+v.y+'px').join(',')+')':'polygon(0 0,0 0,0 0)'}
function half(points,n,k,side){const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],fa=(a.x*n.x+a.y*n.y-k)*side,fb=(b.x*n.x+b.y*n.y-k)*side;if(fa>=0)out.push(a);if((fa>=0)!==(fb>=0)){const q=fa/(fa-fb);out.push({x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q})}}return out}
function cleanupCurl(){if(curl){cancelAnimationFrame(curl.frame);curl.layer?.remove();curl=null}sheet.style.visibility='';}
function drawCurl(c,p){if(curl!==c||!c.layer)return;c.p=Math.max(0,Math.min(1,p));const w=c.w,h=c.h,fold=c.p*w,angle=-c.tilt*Math.sin(Math.PI*c.p)*.32,n={x:Math.cos(angle)*c.d,y:Math.sin(angle)},k=(c.d===1?fold:-(w-fold))*Math.cos(angle)+h*.5*n.y;
 const rect=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}],remain=half(rect,n,k,1),flap=half(rect,n,k,-1),reflect=flap.map(a=>{const f=2*(k-a.x*n.x-a.y*n.y);return{x:a.x+f*n.x,y:a.y+f*n.y}});
 c.front.style.clipPath=polygon(remain);c.flap.style.clipPath=polygon(reflect);c.flap.style.background='linear-gradient('+((c.d===1?90:270)+angle*180/Math.PI)+'deg,#303133,#3d3e40 42%,#303133)';
 c.shade.style.clipPath=polygon(remain);const x=c.d===1?fold:w-fold;const radius=Math.min(24,w*.065);c.shade.style.background='linear-gradient('+(c.d===1?90:270)+'deg,transparent 0,transparent '+Math.max(0,(c.d===1?x:w-x)-radius)+'px,rgba(0,0,0,.13) '+(c.d===1?x:w-x)+'px,transparent '+((c.d===1?x:w-x)+radius)+'px)';
 if(c.p>=.999){c.front.style.visibility='hidden';c.flap.style.visibility='hidden';c.shade.style.visibility='hidden'}else{c.front.style.visibility='';c.flap.style.visibility='';c.shade.style.visibility=''}
}
function finishCurl(c,commit){if(curl!==c)return;c.release=commit;if(!c.layer)return;const from=c.p,to=commit?1:0,start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:420;
 function step(now){if(curl!==c)return;const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);drawCurl(c,from+(to-from)*e);if(t<1)c.frame=requestAnimationFrame(step);else{if(commit)adopt(c.target,c.n);cleanupCurl();busy=false;bounds()}}c.frame=requestAnimationFrame(step)}
function beginCurl(d,tilt=0){if(!opened||busy||page+d<1||page+d>total)return null;busy=true;bounds();const c={d,n:page+d,tilt,p:0,release:null,target:sheet.cloneNode(true)};curl=c;
 build(c.n,c.target).then(()=>{if(curl!==c||!opened)return;if(c.release===false){cleanupCurl();busy=false;bounds();return}
 const r=sheet.getBoundingClientRect(),sr=stage.getBoundingClientRect();c.w=r.width;c.h=r.height;const layer=document.createElement('div');layer.className='qm-curl-layer';layer.setAttribute('aria-hidden','true');layer.style.cssText='left:'+(r.left-sr.left)+'px;top:'+(r.top-sr.top)+'px;width:'+r.width+'px;height:'+r.height+'px;--qm-pad:'+getComputedStyle(sheet).padding;
 c.layer=layer;c.front=sheet.cloneNode(true);c.flap=document.createElement('div');c.flap.className='qm-curl-flap';c.shade=document.createElement('div');c.shade.className='qm-curl-shade';layer.append(c.target,c.front,c.shade,c.flap);stage.append(layer);sheet.style.visibility='hidden';drawCurl(c,c.p);if(c.release!==null)finishCurl(c,c.release)
 }).catch(e=>{if(curl!==c)return;cleanupCurl();busy=false;bounds();status.textContent='Halaman belum tersedia';console.warn(e)});return c}
function turn(d){const c=beginCurl(d,.4);if(c)finishCurl(c,true)}
async function open(){if(opened)return;const id=sel,s=Number(sur),a=Math.max(1,Number(tmp)||1);studentId=id;readingMode=rt;opened=true;lastFocus=document.activeElement;overlay.hidden=false;document.body.classList.add('qm-open');$('.qm-close').focus();lines.textContent='Memuatkan mushaf…';lines.classList.add('qm-loading');const token=++generation;
 try{await loadModel();if(!opened||token!==generation)return;const n=model.ayahPages[s]?.[a-1];if(!n)throw Error('No page mapping');await render(n);if(opened)void prepareOffline()}catch{if(opened){lines.textContent='Mushaf belum tersedia. Sambung internet untuk muat turun awal.';status.textContent='Offline belum lengkap'}}
}
function close(){cleanupCurl();origin=null;opened=false;busy=false;generation++;overlay.hidden=true;document.body.classList.remove('qm-open');lastFocus?.focus?.({preventScroll:true})}
document.addEventListener('click',e=>{if(e.target.closest('#ql')){e.preventDefault();open()}},true);
$('.qm-close').onclick=close;$('.qm-next').onclick=()=>turn(1);$('.qm-prev').onclick=()=>turn(-1);
stage.addEventListener('pointerdown',e=>{if(e.button!==0||busy)return;origin={id:e.pointerId,x:e.clientX,y:e.clientY,c:null};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointermove',e=>{if(!origin||origin.id!==e.pointerId)return;const dx=e.clientX-origin.x,dy=e.clientY-origin.y,r=sheet.getBoundingClientRect();if(!origin.c){if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy))return;origin.c=beginCurl(dx>0?1:-1,Math.max(-1,Math.min(1,(origin.y-r.top-r.height/2)/(r.height/2))))}const c=origin.c;if(!c)return;c.p=Math.max(0,Math.min(.98,dx*c.d/(r.width*.84)));drawCurl(c,c.p)});
stage.addEventListener('pointerup',e=>{if(!origin||origin.id!==e.pointerId)return;const c=origin.c;origin=null;if(c)finishCurl(c,c.p>.26)});
stage.addEventListener('pointercancel',()=>{const c=origin?.c;origin=null;if(c)finishCurl(c,false)});
document.addEventListener('keydown',e=>{if(!opened||document.querySelector('.qt-dialog[open]'))return;if(e.key==='Escape')close();else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(e.key==='ArrowLeft'?1:-1)}});
new ResizeObserver(fit).observe(lines);sheet.addEventListener('animationend',()=>sheet.classList.remove('qm-turn-next','qm-turn-prev'));
window.addEventListener('online',()=>{if(opened){void prepareOffline();if(lines.classList.contains('qm-loading'))render(page)}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&opened)paintColors()});
})();
