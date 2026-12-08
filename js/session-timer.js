/* QIRA session timer: independent of attendance, schedule and cloud sync. */
(() => {
  'use strict';
  const DEFAULT_KEY = 'qira.timer.minutes.v1', ACTIVE_KEY = 'qira.timer.active.v1';
  const read = (store, key) => { try { return store.getItem(key); } catch { return null; } };
  const write = (store, key, value) => { try { value == null ? store.removeItem(key) : store.setItem(key, value); } catch {} };
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 180;
  let minutes = Number(read(localStorage, DEFAULT_KEY)) || 15;
  if (!valid(minutes)) minutes = 15;
  let active = null, interval = null, drag = null, suppressClick = false;
  try {
    const a = JSON.parse(read(sessionStorage, ACTIVE_KEY));
    if (a && typeof a.key === 'string' && valid(a.total / 60000) && Number.isFinite(a.left) && a.left >= 0 && a.left <= a.total && (a.end === null || Number.isFinite(a.end))) active = a;
  } catch {}
  const remaining = () => active ? Math.max(0, Math.min(active.total, active.end === null ? active.left : active.end - Date.now())) : 0;
  const format = ms => { const s = Math.ceil(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const persist = () => write(sessionStorage, ACTIVE_KEY, active ? JSON.stringify(active) : null);
  const widget = document.createElement('div');
  widget.id = 'qira-timer-widget'; widget.hidden = true;
  widget.innerHTML = '<button type="button" class="qt-grip" aria-label="Pilihan timer, atau seret untuk alih"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14" class="qt-track"/><circle cx="18" cy="18" r="14" class="qt-ring" pathLength="100" transform="rotate(-90 18 18)"/></svg><span class="qt-time">15:00</span></button><button type="button" class="qt-pause" aria-label="Jeda timer"></button>';
  document.body.append(widget);
  const grip = widget.querySelector('.qt-grip'), pause = widget.querySelector('.qt-pause'), ring = widget.querySelector('.qt-ring'), time = widget.querySelector('.qt-time');
  const playIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l12 7-12 7z" fill="currentColor"/></svg>';
  const pauseIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  const loggedIn = () => document.querySelector('#owner-login')?.hidden && document.querySelector('#v')?.hasAttribute('data-t');
  function clampPosition(x, y) {
    const vp = window.visualViewport, l = vp?.offsetLeft || 0, top = vp?.offsetTop || 0;
    const w = vp?.width || innerWidth, h = vp?.height || innerHeight;
    return {x: Math.max(l+8, Math.min(x, l+w-widget.offsetWidth-8)), y: Math.max(top+8, Math.min(y, top+h-widget.offsetHeight-8))};
  }
  function place() {
    if (widget.hidden) return;
    const nav = document.querySelector('#nav')?.getBoundingClientRect();
    const p = clampPosition(active?.x ?? innerWidth-widget.offsetWidth-14, active?.y ?? (innerWidth < 900 && nav?.top > 0 ? nav.top-68 : innerHeight-72));
    widget.style.left = p.x+'px'; widget.style.top = p.y+'px';
  }
  function refresh() {
    const left = remaining(), ended = !!active && left === 0;
    if (ended && active.end !== null) { active.end = null; active.left = 0; persist(); }
    const show = !!active && loggedIn();
    const wasHidden = widget.hidden;
    widget.hidden = !show;
    if (show) {
      time.textContent = format(left);
      time.classList.toggle('qt-long-time', time.textContent.length > 5);
      ring.style.strokeDasharray = (left / active.total * 100) + ' 100';
      widget.classList.toggle('qt-ended', ended);
      widget.classList.toggle('qt-warning', !ended && left <= 30000);
      grip.title = active.name + (ended ? ' — Masa tamat' : ' — Pilihan timer');
      grip.setAttribute('aria-label', grip.title + ', seret untuk alih');
      const icon = active.end === null ? playIcon : pauseIcon;
      if (!ended && pause.innerHTML !== icon) pause.innerHTML = icon;
      pause.setAttribute('aria-label', ended ? 'Tutup timer tamat' : active.end === null ? 'Sambung timer' : 'Jeda timer');
      if (ended) pause.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
      if (wasHidden) place();
    }
    document.querySelectorAll('.qt-start').forEach(b => {
      const same = active?.key === b.dataset.key;
      const label = same ? format(left) : format(minutes*60000);
      if(b.querySelector('span').textContent !== label) b.querySelector('span').textContent = label;
      b.classList.toggle('qt-active', same);
      b.querySelector('svg').style.visibility = same ? 'hidden' : '';
    });
    if (show && active.end !== null && !document.hidden && !interval) interval = setInterval(refresh, 250);
    if ((!show || active.end === null || document.hidden) && interval) { clearInterval(interval); interval = null; }
  }
  function stop() { active = null; persist(); refresh(); }
  function start(key, name, duration) {
    if (active && remaining() > 0 && active.key !== key && !confirm('Tamatkan timer '+active.name+' dan mula sesi '+name+'?')) return;
    const pos = active ? {x:active.x,y:active.y} : {};
    active = {key,name,total:duration*60000,left:duration*60000,end:Date.now()+duration*60000,...pos}; persist(); refresh(); place();
  }
  function toggle() {
    if (!active) return;
    const left = remaining();
    if (!left) return stop();
    if (active.end === null) active.end = Date.now()+left;
    else { active.left = left; active.end = null; }
    persist(); refresh();
  }
  pause.addEventListener('click',toggle);
  function options(title, value, onApply, isActive=false) {
    const d=document.createElement('dialog'); d.className='qt-dialog';
    d.innerHTML='<form><h3></h3><label for="qt-custom">Tempoh (minit)</label><input id="qt-custom" type="number" min="1" max="180" step="1" required><div class="qt-presets"></div><p>Tempoh ini tidak mengubah jadual atau rekod kehadiran.</p><div class="qt-dialog-actions"><button type="button" class="qt-cancel">Kembali</button><button type="submit" class="qt-apply"></button></div></form>';
    d.querySelector('h3').textContent=title;
    const input=d.querySelector('input'); input.value=value;
    d.querySelector('.qt-apply').textContent=isActive?'Mula semula':'Mula timer';
    if(isActive){const end=document.createElement('button');end.type='button';end.className='qt-stop';end.textContent='Tamatkan timer';end.onclick=()=>{stop();d.close()};d.querySelector('form').append(end);}
    presets(d.querySelector('.qt-presets'),input);
    d.querySelector('.qt-cancel').onclick=()=>d.close();
    d.querySelector('form').onsubmit=e=>{e.preventDefault();const n=Number(input.value);if(valid(n)){if(!isActive||confirm('Mula semula timer ini?')){onApply(n);d.close();}}};
    d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
  }
  function presets(el,input) {
    [10,15,20,30].forEach(n=>{const b=document.createElement('button');b.type='button';b.textContent=n+' min';b.onclick=()=>{input.value=n;input.dispatchEvent(new Event('input'))};el.append(b);});
    const paint=()=>[...el.children].forEach((b,i)=>b.classList.toggle('selected',[10,15,20,30][i]===Number(input.value)));
    input.addEventListener('input',paint);paint();
  }
  function activeOptions(){if(active)options('Timer · '+active.name,active.total/60000,n=>start(active.key,active.name,n),true);}
  grip.addEventListener('click',()=>{if(!suppressClick)activeOptions();suppressClick=false;});
  grip.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;const r=widget.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:r.left,t:r.top,moved:false};grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;
    if(drag.moved){const p=clampPosition(drag.l+dx,drag.t+dy);widget.style.left=p.x+'px';widget.style.top=p.y+'px';}
  });
  function release(e){if(!drag||drag.id!==e.pointerId)return;if(drag.moved&&active){const r=widget.getBoundingClientRect();active.x=r.left;active.y=r.top;persist();suppressClick=true;setTimeout(()=>suppressClick=false,350);}drag=null;}
  grip.addEventListener('pointerup',release);grip.addEventListener('pointercancel',release);
  grip.addEventListener('keydown',e=>{if(!active||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const r=widget.getBoundingClientRect(),p=clampPosition(r.left+({ArrowLeft:-20,ArrowRight:20}[e.key]||0),r.top+({ArrowUp:-20,ArrowDown:20}[e.key]||0));active.x=p.x;active.y=p.y;persist();place();});
  function addCard(item) {
    if(item.classList.contains('ab')||item.querySelector('.qt-start'))return;
    const reading=item.querySelector('button[onclick^="go(\'bacaan\'"]');
    const id=reading?.getAttribute('onclick')?.match(/go\('bacaan','([^']+)'/ );if(!id)return;
    const date=item.closest('.dg')?.dataset.ds || item.dataset.r;
    if(!date)return;
    const key=id[1]+'|'+date+(item.dataset.r?'|'+item.dataset.r:''), name=item.querySelector('.nm')?.textContent.trim()||'Pelajar';
    const b=document.createElement('button');b.type='button';b.className='btn s sm qt-start';b.dataset.key=key;
    b.innerHTML=playIcon+'<span></span>';b.title='Mula timer; tekan lama / klik kanan untuk tempoh khas';b.setAttribute('aria-label','Timer '+name+'; tekan lama untuk tempoh khas');
    const row=document.createElement('div');row.className='qt-actions';reading.before(row);row.append(reading,b);
    if(item.classList.contains('agenda-compact')){item.classList.add('qt-card');item.insertBefore(row,item.querySelector('.agenda-compact-right'));const week=item.querySelector('.agenda-compact-left > .mu:not(.agenda-latest)');if(week){week.classList.add('qt-week');item.insertBefore(week,row);}}
    if(item.classList.contains('agenda-session')&&!item.classList.contains('agenda-compact')){item.classList.add('qt-extra-card');item.append(row);}
    let hold=null, long=false, origin=null;
    const custom=()=>options('Tempoh sesi · '+name,minutes,n=>start(key,name,n));
    b.addEventListener('pointerdown',e=>{if(e.button!==0)return;long=false;origin={x:e.clientX,y:e.clientY};hold=setTimeout(()=>{long=true;custom()},550);});
    b.addEventListener('pointermove',e=>{if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>8)clearTimeout(hold);});
    for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,()=>{clearTimeout(hold);origin=null;});
    b.addEventListener('contextmenu',e=>{e.preventDefault();clearTimeout(hold);if(!long){long=true;custom();}});
    b.addEventListener('keydown',e=>{if((e.shiftKey&&e.key==='Enter')||e.key==='ContextMenu'){e.preventDefault();custom();}});
    b.addEventListener('click',()=>{if(long){long=false;return;}if(active?.key===key){if(remaining()===0)start(key,name,minutes);else toggle();}else start(key,name,minutes);});
  }
  function addSettings() {
    const panel=document.querySelector('#tlb');if(!panel||!panel.children.length||panel.querySelector('.qt-settings'))return;
    const section=document.createElement('section');section.className='tg qt-settings';
    section.innerHTML='<b>Tetapan timer</b><label for="qt-default">Tempoh lalai setiap sesi (minit)</label><input id="qt-default" type="number" min="1" max="180" step="1" required><div class="qt-presets"></div><button type="button" class="btn qt-save">Simpan tempoh</button><div class="mu" role="status">Digunakan untuk sesi baharu pada peranti ini. Tekan lama timer untuk tempoh khas.</div>';
    const input=section.querySelector('input');input.value=minutes;presets(section.querySelector('.qt-presets'),input);
    section.querySelector('.qt-save').onclick=()=>{const n=Number(input.value);if(!valid(n)){input.reportValidity();return;}minutes=n;write(localStorage,DEFAULT_KEY,String(n));section.querySelector('.mu').textContent='Tempoh lalai disimpan: '+n+' minit.';refresh();};
    const first=panel.querySelector('.tg');first?first.after(section):panel.prepend(section);
  }
  const view=document.querySelector('#v'), tools=document.querySelector('#tlb');
  new MutationObserver(()=>{if(view.dataset.t==='jadual')view.querySelectorAll('.agenda-session,.gni').forEach(addCard);refresh();}).observe(view,{childList:true,subtree:true,attributes:true,attributeFilter:['data-t']});
  new MutationObserver(addSettings).observe(tools,{childList:true});
  document.querySelector('#owner-login') && new MutationObserver(refresh).observe(document.querySelector('#owner-login'),{attributes:true,attributeFilter:['hidden']});
  document.querySelector('#owner-logout')?.addEventListener('click',stop,true);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);window.addEventListener('resize',place);window.visualViewport?.addEventListener('resize',place);
  if(view.dataset.t==='jadual')view.querySelectorAll('.agenda-session,.gni').forEach(addCard);
  refresh();
})();
