const SN="Al-Fatihah|Al-Baqarah|Ali ‘Imran|An-Nisa’|Al-Ma’idah|Al-An‘am|Al-A‘raf|Al-Anfal|At-Taubah|Yunus|Hud|Yusuf|Ar-Ra‘d|Ibrahim|Al-Hijr|An-Nahl|Al-Isra’|Al-Kahfi|Maryam|Taha|Al-Anbiya’|Al-Hajj|Al-Mu’minun|An-Nur|Al-Furqan|Asy-Syu‘ara’|An-Naml|Al-Qasas|Al-‘Ankabut|Ar-Rum|Luqman|As-Sajdah|Al-Ahzab|Saba’|Fatir|Yasin|As-Saffat|Sad|Az-Zumar|Ghafir|Fussilat|Asy-Syura|Az-Zukhruf|Ad-Dukhan|Al-Jathiyah|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Adz-Dzariyat|At-Tur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi‘ah|Al-Hadid|Al-Mujadilah|Al-Hasyr|Al-Mumtahanah|As-Saff|Al-Jumu‘ah|Al-Munafiqun|At-Taghabun|At-Talaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma‘arij|Nuh|Al-Jinn|Al-Muzzammil|Al-Muddaththir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba’|An-Nazi‘at|‘Abasa|At-Takwir|Al-Infitar|Al-Mutaffifin|Al-Insyiqaq|Al-Buruj|At-Tariq|Al-A‘la|Al-Ghasyiyah|Al-Fajr|Al-Balad|Asy-Syams|Al-Layl|Ad-Duha|Asy-Syarh|At-Tin|Al-‘Alaq|Al-Qadr|Al-Bayyinah|Az-Zalzalah|Al-‘Adiyat|Al-Qari‘ah|At-Takathur|Al-‘Asr|Al-Humazah|Al-Fil|Quraisy|Al-Ma‘un|Al-Kawthar|Al-Kafirun|An-Nasr|Al-Masad|Al-Ikhlas|Al-Falaq|An-Nas".split("|");
const AC=[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
const DAYS=["Ahad","Isnin","Selasa","Rabu","Khamis","Jumaat","Sabtu"],ORDER=[1,2,3,4,5,6,0];
let S={students:[],paid:{},fee:100},tab="jadual",sel=null,edit=null,q="",fil="semua",mon="";
let tracker, trackerModules, holidayIndex, saveQueued=false, committedView, saveNumber=0;
let ownerSession, syncWork, ownerId, backupPreview;
const calendarNow=()=>{const p=trackerModules?.partsKL();return p?new Date(p.year,p.month-1,p.day,p.hour,p.minute,p.second):new Date()};
const $=s=>document.querySelector(s),esc=t=>String(t??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const stu=id=>S.students.find(s=>s.id===id),uid=()=>crypto.randomUUID();
const pos0=s=>s.surah?`${SN[s.surah-1]} ayat ${s.ayah}${s.page?`, muka surat ${s.page}`:""}`:"Belum ada tanda";
let statusTimeout;
function stat(t){
  const status=$("#st");
  clearTimeout(statusTimeout);
  status.textContent=t;
  status.classList.add("status-visible");
  if(!t.startsWith("⚠") && t!=="Menyimpan…") statusTimeout=setTimeout(()=>status.classList.remove("status-visible"),2000);
}
function save(){
  if(!tracker||saveQueued)return;
  saveQueued=true;
  queueMicrotask(()=>{
    saveQueued=false;
    const snapshot=structuredClone({state:S,attendance:A});
    const number=++saveNumber;
    stat("Menyimpan…");
    tracker.persist(snapshot).then(()=>{
      committedView=snapshot;
      if(number===saveNumber)stat("✓ Disimpan pada peranti ini");
      void tracker.dailySnapshot(trackerModules.todayKL()).catch(()=>{});
      void syncTracker();
    },error=>{
      if(number!==saveNumber)return;
      const previous=structuredClone(committedView);
      S=previous.state;
      A=previous.attendance;
      render();
      stat("⚠ "+error.message);
      toast(error.message);
    });
  });
}
async function init(){
  try{
    const [storage,time,holidays,auth,sync,outbox,replay,backup,pin]=await Promise.all([
      import("./features/tracker-storage.js"),import("./core/time-kl.js"),import("./core/holidays.js"),
      import("./auth/session.js"),import("./sync/engine.js"),import("./sync/outbox.js"),import("./sync/replay.js"),
      import("./backup/backup.js"),import("./security/pin.js")
    ]);
    trackerModules={...storage,...time,...sync,...outbox,...replay,...backup,...pin};
    mon=time.monthKL();
    ownerSession=auth.createSession();
    ownerSession.onLogout(()=>location.reload());
    const owner=await ownerGate(ownerSession);
    ownerId=owner.user.id;
    tracker=await storage.openTracker({name:"qira-v5-owner-"+ownerId});
    await unlockDevice();
    if(tracker.initial){S=tracker.initial.state;A=tracker.initial.attendance}
    S.fee=100;
    committedView=structuredClone({state:S,attendance:A});
    try{holidayIndex=holidays.buildHolidayIndex(await holidays.loadHolidayData())}
    catch{toast("Data cuti umum tidak dapat dimuat.")}
    stat("Sedia · data pada peranti ini");
    render();
    $("#owner-actions").hidden=false;
    addEventListener("online",syncTracker);
    addEventListener("focus",syncTracker);
    setInterval(syncTracker,30000);
    void syncTracker();
    void tracker.dailySnapshot(time.todayKL()).catch(()=>{});
  }catch(error){stat("⚠ "+error.message);$("#v").textContent="Tracker tidak dapat dibuka. "+error.message}
}
async function unlockDevice(){
  if(!await tracker.readPin())return;
  const gate=$("#pin-gate"), message=$("#pin-message");
  gate.addEventListener("cancel",event=>event.preventDefault());
  gate.showModal();
  await new Promise(resolve=>{
    for(const [selector,action] of [
      ["#pin-unlock-form",async()=>{
        const stored=await tracker.readPin();
        if(!stored)return true;
        const result=await trackerModules.checkPin($("#pin-unlock").value,stored);
        await tracker.writePin(result.stored);
        if(!result.ok)message.textContent=result.stored.until>Date.now()?"Tunggu sebelum cuba lagi.":"PIN tidak sepadan.";
        return result.ok;
      }],
      ["#pin-reset-form",async()=>{
        await ownerSession.reauthenticate($("#pin-reset-password").value);
        await tracker.writePin(null);
        return true;
      }]
    ]){
      const form=$(selector);
      form.onsubmit=async event=>{
        event.preventDefault();
        if(gate.dataset.busy)return;
        gate.dataset.busy="1";
        try{
          const ok=await action();
          form.reset();
          if(ok){gate.close();resolve()}
        }catch{message.textContent="Pengesahan gagal. Semak sambungan atau kata laluan."}
        finally{delete gate.dataset.busy}
      };
    }
  });
}
async function setDevicePin(){
  const message=$("#device-pin-status");
  try{
    const pin=await trackerModules.createPin($("#device-pin-new").value);
    await ownerSession.reauthenticate($("#device-pin-password").value);
    await tracker.writePin(pin);
    $("#device-pin-new").value="";$("#device-pin-password").value="";
    message.textContent="PIN disimpan. Klik Kunci sekarang untuk menguji.";
  }catch(error){message.textContent=error.message}
}
async function lockDevice(){
  if(await tracker.readPin())location.reload();
  else $("#device-pin-status").textContent="Tetapkan PIN dulu.";
}
async function exportBackup(){
  try{
    const current=await tracker.readSync();
    const data=current.value??{state:{students:[],paid:{},fee:100},attendance:{},ledger:[]};
    const report=await trackerModules.createBackup(data,{ownerId,exportedAt:trackerModules.nowKL().iso});
    await dl("QIRA-Sandaran-"+trackerModules.todayKL()+".json",JSON.stringify(report,null,2));
  }catch(error){$("#backup-status").textContent=error.message}
}
async function exportRecoverySnapshot(){
  try{
    const data=await tracker.snapshotForRecovery();
    if(!data)throw new Error("Belum ada salinan pemulihan automatik pada peranti ini.");
    const report=await trackerModules.createBackup(data,{ownerId,exportedAt:trackerModules.nowKL().iso});
    await dl("QIRA-Salinan-Pemulihan-"+trackerModules.todayKL()+".json",JSON.stringify(report,null,2));
  }catch(error){$("#backup-status").textContent=error.message}
}
async function previewBackup(input){
  backupPreview=null;
  $("#backup-restore").hidden=true;
  $("#backup-replace").hidden=true;
  $("#backup-confirm").value="";
  const file=input.files[0];
  if(!file)return;
  try{
    if(file.size>trackerModules.MAX_BACKUP)throw new Error("Fail melebihi had 10 MB.");
    const backup=await trackerModules.readBackup(await file.text(),ownerId);
    const current=await tracker.readSync();
    if(input.files[0]!==file||!input.isConnected)return;
    let value, replacement, mergeError, replaceError;
    try{value=trackerModules.mergeBackup(current.value,backup.data)}catch(error){mergeError=error.message}
    try{replacement=trackerModules.replaceBackup(current.value,backup.data)}catch(error){replaceError=error.message}
    backupPreview={current,value,replacement};
    const ids=new Set(backup.data.state.students.map(student=>student.id));
    const removed=(current.value?.state.students??[]).filter(student=>!ids.has(student.id)).length;
    $("#backup-status").textContent="Sandaran sah: "+backup.counts.students+" pelajar. Ganti penuh akan keluarkan "+removed+" rekod pelajar daripada paparan dan mengekalkan sejarah bayaran."+
      (mergeError?" Gabung disekat: "+mergeError:"")+(replaceError?" Ganti disekat: "+replaceError:"");
    $("#backup-restore").hidden=!value;
    $("#backup-replace").hidden=!replacement;
  }catch(error){$("#backup-status").textContent=error.message}
}
async function restoreBackup(replace=false){
  if(!backupPreview)return;
  const {current,value,replacement}=backupPreview;
  if(replace&&$("#backup-confirm").value.trim()!=="GANTI"){
    $("#backup-status").textContent="Taip GANTI dahulu untuk mengesahkan.";
    return;
  }
  const selected=replace?replacement:value;
  if(!selected)return;
  backupPreview=null;
  $("#backup-restore").hidden=true;
  $("#backup-replace").hidden=true;
  try{
    const next=await tracker.persist(selected,{restore:true,local:current});
    committedView=structuredClone(next);S=next.state;A=next.attendance;edit=null;
    render();
    $("#backup-status").textContent=replace?"Data diganti daripada sandaran pada peranti ini.":"Sandaran dipulihkan pada peranti ini.";
    void syncTracker();
  }catch(error){$("#backup-status").textContent=error.message}
}
async function ownerGate(auth){
  const form=$("#owner-login"), status=$("#owner-message");
  $("#owner-logout").onclick=()=>{
    $("#v").replaceChildren();
    $("#nav").replaceChildren();
    tracker?.close();
    void auth.logout();
    location.reload();
  };
  const prior=auth.restore();
  if(prior)return prior;
  form.hidden=false;
  return new Promise(resolve=>{
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button[type="submit"]');
      if(button.disabled)return;
      button.disabled=true;
      status.textContent="";
      button.setAttribute("aria-busy","true");
      try{
        const session=await auth.login($("#owner-email").value.trim(),$("#owner-password").value);
        form.reset();form.hidden=true;resolve(session);
      }catch(error){
        status.textContent=error.status===400?"E-mel atau kata laluan tidak sepadan.":"Log masuk gagal. Semak sambungan dan cuba lagi.";
      }finally{
        button.removeAttribute("aria-busy");
        button.disabled=false;
      }
    };
  });
}
function syncTracker(){
  if(!tracker||syncWork||saveQueued)return syncWork;
  const indicator=$("#sync-status");
  const cloud=trackerModules.createCloud({session:ownerSession});
  syncWork=trackerModules.flushOutbox({pending:tracker.pendingOperations,acknowledge:tracker.acknowledgeOperation,cloud})
    .then(count=>count===50?"menunggu":trackerModules.syncOnce({
    readLocal:()=>tracker.readSync(),
    cloud,
    pull:trackerModules.pullRevisions,
    adopt:async(remote,local,download)=>{
      const snapshot=await tracker.adoptSync(remote,local,download);
      if(download&&snapshot){
        committedView=structuredClone(snapshot);
        S=snapshot.state;A=snapshot.attendance;edit=null;
        render();
      }
    }
  })).then(result=>{
    indicator.textContent=result==="konflik"?"Konflik sync. Salinan peranti dan awan dikekalkan.":result==="menunggu"?"Outbox sedang dihantar. Tekan Sync sekarang untuk sambung.":"Sync selesai";
  }).catch(()=>{
    indicator.textContent="Sync belum selesai. Rekod tempatan kekal.";
  }).finally(()=>{syncWork=null});
  return syncWork;
}


function tabs(){$("#nav").innerHTML=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["yuran","Yuran"]].map(([k,n])=>`<button class="${tab===k?"on":""}" onclick="go('${k}')">${n}</button>`).join("")}
function go(t,id){tab=t;if(id)sel=id;render()}
function render(){tabs();const n=S.students.length,td=calendarNow().getDay();$("#sum").textContent=`${n} pelajar · ${S.students.filter(s=>s.day==td).length} kelas hari ini`;({jadual,bacaan,pelajar,yuran})[tab]()}
function jadual(){const td=calendarNow().getDay();let h="";if(!S.students.length)h='<div class="card mu">Belum ada pelajar. Tambah di tab Pelajar.</div>';
[td,...ORDER.filter(d=>d!==td)].forEach(d=>{const l=S.students.filter(s=>s.day==d).sort((a,b)=>(a.time||"").localeCompare(b.time||""));if(!l.length)return;
h+=`<div class="day ${d==td?"today":""}">${DAYS[d]}${d==td?" (hari ini)":""} · ${l.length}</div><div class="card">`+l.map(s=>`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div></div><div style="text-align:right"><span class="tag">${esc(tm(s)||"--:--")}</span><br><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka</button></div></div>`).join("")+"</div>"});$("#v").innerHTML=h}
function bacaan(){const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
if(!stu(sel))sel=l[0]?.id||null;const s=stu(sel);
let h=`<div class="card"><label>Cari pelajar</label><input id="q" value="${esc(q)}" oninput="q=this.value;bacaan()" placeholder="Taip nama…"><label>Pelajar</label><select onchange="sel=this.value;bacaan()">${l.map(x=>`<option value="${x.id}" ${x.id===sel?"selected":""}>${esc(x.name)}</option>`).join("")}</select></div>`;
if(!s){$("#v").innerHTML=h+'<div class="card mu">Tiada pelajar. Tambah dahulu di tab Pelajar.</div>';return}
const c=s.surah||1;
h+=`<div class="card"><div class="mu">Tanda terakhir</div><div class="nm">${esc(pos(s))}</div>
<div class="row"><div><label>Surah</label><select id="su" onchange="sy()">${SN.map((n,i)=>`<option value="${i+1}" ${i+1===c?"selected":""}>${i+1}. ${n}</option>`).join("")}</select></div></div>
<div class="row"><div><label>Ayat (<span id="mx">1–${AC[c-1]}</span>)</label><input id="ay" type="number" min="1" max="${AC[c-1]}" value="${s.ayah||1}"></div><div><label>Muka surat</label><input id="pg" type="number" min="1" max="604" value="${s.page||""}"></div></div>
<label>Catatan (tajwid, kesalahan, ulang…)</label><textarea id="nt" rows="2"></textarea>
<button class="btn" onclick="mark()">Simpan tanda</button>
<a class="btn s" target="_blank" rel="noopener" href="https://quran.com/${c}/${s.ayah||1}">Buka Al-Quran</a></div>`;
const lg=(s.log||[]).slice().reverse();
if(lg.length)h+=`<div class="card"><b>Sejarah bacaan</b>`+lg.map(e=>`<div class="item"><div><div>${SN[e.surah-1]} ayat ${e.ayah}${e.page?`, ms ${e.page}`:""}</div>${e.note?`<div class="mu">${esc(e.note)}</div>`:""}</div><div class="mu">${e.date}</div></div>`).join("")+"</div>";
$("#v").innerHTML=h}
function sy(){const c=+$("#su").value;$("#ay").max=AC[c-1];$("#mx").textContent=`1–${AC[c-1]}`;if(+$("#ay").value>AC[c-1])$("#ay").value=AC[c-1]}
function mark(){const s=stu(sel),su=+$("#su").value,ay=Math.min(Math.max(+$("#ay").value||1,1),AC[su-1]);
s.surah=su;s.ayah=ay;s.page=+$("#pg").value||"";s.log=[...(s.log||[]),{surah:su,ayah:ay,page:s.page,note:$("#nt").value.trim(),date:iso(calendarNow())}].slice(-30);save();bacaan();stat("✓ Tanda disimpan")}
function pelajar(){const e=stu(edit)||{};const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
$("#v").innerHTML=`<div class="card"><b>${e.id?"Edit pelajar":"Tambah pelajar"}</b><label>Nama</label><input id="n" value="${esc(e.name)}">
<div class="row"><div><label>Hari kelas</label><select id="d">${ORDER.map(d=>`<option value="${d}" ${e.day==d?"selected":""}>${DAYS[d]}</option>`).join("")}</select></div><div><label>Mula</label><input id="t" type="time" value="${e.time||"20:00"}"></div><div><label>Tamat</label><input id="t2" type="time" value="${e.end||"20:30"}"></div></div>
<button class="btn" onclick="addS()">${e.id?"Kemas kini":"Tambah"}</button>${e.id?' <button class="btn s" onclick="edit=null;pelajar()">Batal</button>':""}</div>
<div class="card"><input value="${esc(q)}" oninput="q=this.value;pelajar()" placeholder="Cari nama… (${S.students.length} pelajar)">`+l.map(s=>`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${DAYS[s.day]}, ${esc(tm(s))}</div></div><div><button class="btn s sm" onclick="edit='${s.id}';pelajar();scrollTo(0,0)">Edit</button> <button class="btn d sm" onclick="del('${s.id}')">Padam</button></div></div>`).join("")+"</div>"}
function addS(){const nm=$("#n").value.trim();if(!nm)return;const o={name:nm,day:+$("#d").value,time:$("#t").value,end:$("#t2").value};const e=stu(edit);if(e)Object.assign(e,o);else S.students.push({id:uid(),...o,log:[]});edit=null;save();pelajar();render()}
function del(id){const s=stu(id);if(confirm(`Padam ${s.name}?`)){S.students=S.students.filter(x=>x.id!==id);save();render()}}
function yuran(){const p=S.paid[mon]||[],ok=S.students.filter(s=>p.includes(s.id)).length,no=S.students.length-ok;
let l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase()));
if(fil==="belum")l=l.filter(s=>!p.includes(s.id));if(fil==="dah")l=l.filter(s=>p.includes(s.id));
$("#v").innerHTML=`<div class="card"><div class="row"><div><label>Bulan</label><input type="month" value="${mon}" onchange="mon=this.value||mon;yuran()"></div><div><label>Yuran sebulan (RM)</label><input type="text" value="100" readonly aria-label="Yuran tetap RM100"></div></div>
<p><span class="tag">Dah bayar ${ok}</span> <span class="tag bad">Belum ${no}</span>${S.fee?` <span class="mu">Kutipan: RM ${(ok*S.fee).toFixed(2)} / RM ${(S.students.length*S.fee).toFixed(2)}</span>`:""}</p>
<div class="row"><select onchange="fil=this.value;yuran()">${[["semua","Semua"],["belum","Belum bayar"],["dah","Dah bayar"]].map(([v,n])=>`<option value="${v}" ${fil===v?"selected":""}>${n}</option>`).join("")}</select><input value="${esc(q)}" oninput="q=this.value;yuran()" placeholder="Cari nama…"></div></div>
<div class="card">`+l.map(s=>{const b=p.includes(s.id);return`<div class="item"><div class="nm">${esc(s.name)}</div><button class="btn sm ${b?"":"d"}" onclick="pay('${s.id}')">${b?"✓ Dah bayar":"Belum bayar"}</button></div>`}).join("")+"</div>"}
function pay(id){const p=S.paid[mon]||(S.paid[mon]=[]);const i=p.indexOf(id);i<0?p.push(id):p.splice(i,1);save();yuran()}
const TYPES=["Pra Tahsin","Tahsin","Sabaq","Pra Sabaq","Sabqi","Mukhtar"];let rt="Tahsin",c0=1,c1=5,sur=null,tmp=0;
const R=(s,t,n)=>((s.rec||{})[t]||{})[n]||0;
const lat=s=>s.latest||(s.surah?{surah:s.surah,ayah:s.ayah,page:s.page}:null);
function pos(s){const l=lat(s);return l?`${SN[l.surah-1]} ayat ${l.ayah}${l.page?`, muka surat ${l.page}`:""}`:"Belum ada tanda"}
function mig(){S.students.forEach(s=>{if(!s.rec){s.rec={};if(s.surah)s.rec.Tahsin={[s.surah]:s.ayah}}})}
function go(t,id){tab=t;sel=id||null;sur=null;render()}
function render(){mig();tabs();const n=S.students.length,td=calendarNow().getDay();$("#sum").textContent=`${n} pelajar · ${S.students.filter(s=>s.day==td).length} kelas hari ini`;({jadual,bacaan,pelajar,yuran})[tab]()}
const tm=s=>s.time?f12(s.time)+(s.end?" – "+f12(s.end):""):"";function chips(){return "";return `<div class="chips">${TYPES.map(t=>`<button class="chip ${t===rt?"on":""}" onclick="rt='${t}';tmp=sur&&stu(sel)?R(stu(sel),rt,sur):0;render()">${t}</button>`).join("")}</div>`}
function bacaan(){const s=stu(sel);if(s)return sur?ayat(s):surahs(s);
const l=S.students.filter(x=>x.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const cs=[];for(let n=c0;n<=Math.min(c1,c0+7,114);n++)cs.push(n);
const op=v=>SN.map((n,i)=>`<option value="${i+1}" ${i+1===v?"selected":""}>${i+1}. ${n}</option>`).join("");
$("#v").innerHTML=`<div class="card">${chips()}<div class="row" style="margin-top:8px"><input value="${esc(q)}" oninput="q=this.value;bacaan()" placeholder="Cari nama…"><select onchange="c0=+this.value;if(c1<c0)c1=c0;bacaan()">${op(c0)}</select><select onchange="c1=+this.value;if(c1<c0)c0=c1;bacaan()">${op(c1)}</select></div><div class="mu">Pilih julat surah (maks. 8 lajur). Tekan nama pelajar untuk senarai surah, atau tekan petak untuk terus ke nombor ayat.</div></div><div class="card" style="padding:0"><div class="sc"><table class="mx"><tr><th>#</th><th>Nama</th>${cs.map(n=>`<th>${n}. ${SN[n-1]}</th>`).join("")}<th>Terkini</th></tr>`+l.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc" onclick="go('bacaan','${s.id}')">${esc(s.name)}</td>${cs.map(n=>{const v=R(s,rt,n);return`<td class="${v>=AC[n-1]?"g":v?"y":""}" onclick="sel='${s.id}';sur=${n};tmp=${v};render()">${v||""}</td>`}).join("")}<td class="mu">${esc(pos(s))}</td></tr>`).join("")+"</table></div></div>"}
function surahs(s){const lg=(s.log||[]).slice(-8).reverse();
$("#v").innerHTML=`<div class="card"><button class="btn s sm" onclick="go('bacaan')">← Kembali</button><div class="nm" style="margin-top:8px">${esc(s.name)}</div><div class="mu reading-session-lines">${(s.reg?.[mkey()] || s.sessions || []).map(session =>
  `<div>${esc(DAYS[session.day] + " " + tm(session))}</div>`
).join("")}${readingHighlight(s)}</div><div style="margin-top:8px">${chips()}</div></div><div class="card"><div class="gr">${SN.map((n,i)=>{const v=R(s,rt,i+1);return`<div class="cl ${v>=AC[i]?"o":v?"y":""}" onclick="sur=${i+1};tmp=${v};render()">${i+1}. ${n}${v?`<small>${v}/${AC[i]}</small>`:""}</div>`}).join("")}</div></div>`+(lg.length?`<div class="card"><b>Sejarah terkini</b>`+lg.map(e=>`<div class="item"><div>${SN[e.surah-1]} ayat ${e.ayah}${e.page?`, ms ${e.page}`:""}${e.note?`<div class="mu">${esc(e.note)}</div>`:""}</div><div class="mu">${e.date}</div></div>`).join("")+"</div>":"")}
function ayat(s){const n=sur,T=AC[n-1],d=iso(calendarNow());let g="";for(let k=1;k<=T;k++)g+=`<div class="ay ${k<=tmp?"g":""}" onclick="tp(${k})">${k}</div>`;
$("#v").innerHTML=`<div class="card"><button class="btn s sm" onclick="sur=null;render()">← Senarai surah</button><div class="nm" style="margin-top:8px">${esc(s.name)}</div><div class="mu">${n}. ${SN[n-1]} · <b id="cnt">${tmp}</b>/${T} ayat. Tekan nombor ayat terakhir yang dibaca.</div><div class="row"><div><label>Tarikh</label><input id="dt" type="date" value="${d}"></div><div><label>Muka surat</label><input id="pg" type="number" min="1" max="604" value="${(lat(s)||{}).page||""}"></div></div><label>Komen</label><input id="nt" placeholder="Komen (pilihan)"><button class="btn" onclick="sv()">Simpan tanda</button> <button class="btn s" onclick="tp(0)">Kosongkan</button> <a id="ql" class="btn s" target="_blank" rel="noopener" href="https://quran.com/${n}/${tmp||1}">Buka Al-Quran</a></div><div class="card"><div class="ag">${g}</div></div>`}
function tp(k){tmp=(k&&k===tmp)?k-1:k;document.querySelectorAll(".ay").forEach((e,i)=>e.classList.toggle("g",i+1<=tmp));$("#cnt").textContent=tmp;$("#ql").href=`https://quran.com/${sur}/${tmp||1}`}
function sv(){const s=stu(sel),n=sur;s.rec=s.rec||{};(s.rec[rt]=s.rec[rt]||{})[n]=tmp;const pg=+$("#pg").value||"",dt=$("#dt").value||iso(calendarNow());
if(tmp){s.latest={t:rt,surah:n,ayah:tmp,page:pg,date:dt};s.log=[...(s.log||[]),{t:rt,surah:n,ayah:tmp,page:pg,note:$("#nt").value.trim(),date:dt}].slice(-40)}
save();sur=null;render()}
function keep(f){return function(){const a=document.activeElement,p=a&&a.tagName==="INPUT"&&a.placeholder,v=a&&a.value;const r=f.apply(this,arguments);if(p){const n=[...document.querySelectorAll("#v input")].find(i=>i.placeholder===p);if(n){n.focus();n.setSelectionRange(v.length,v.length)}}return r}}
let cd=null;
function pelajar(){const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const dopt=v=>ORDER.map(d=>`<option value="${d}" ${v==d?"selected":""}>${DAYS[d]}</option>`).join("");
const row=s=>{if(s.id===edit)return `<div class="item" style="display:block"><label>Nama</label><input id="en" value="${esc(s.name)}"><div class="row"><div><label>Hari</label><select id="ed">${dopt(s.day)}</select></div><div><label>Mula</label><input id="es" type="time" value="${s.time||""}"></div><div><label>Tamat</label><input id="ee" type="time" value="${s.end||""}"></div></div><button class="btn sm" style="margin-top:10px" onclick="saveE('${s.id}')">Simpan</button> <button class="btn s sm" onclick="edit=null;pelajar()">Batal</button></div>`;
return `<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${DAYS[s.day]}, ${esc(tm(s))}</div></div><div>${cd===s.id?`<span class="mu">Pasti padam?</span> <button class="btn d sm" onclick="conf('${s.id}')">Ya, padam</button> <button class="btn s sm" onclick="cd=null;pelajar()">Batal</button>`:`<button class="btn s sm" onclick="edit='${s.id}';cd=null;pelajar()">Edit</button> <button class="btn d sm" onclick="cd='${s.id}';edit=null;pelajar()">Padam</button>`}</div></div>`};
$("#v").innerHTML=`<div class="card"><b>Tambah pelajar</b><label>Nama</label><input id="n"><div class="row"><div><label>Hari kelas</label><select id="d">${dopt(1)}</select></div><div><label>Mula</label><input id="t" type="time" value="20:00"></div><div><label>Tamat</label><input id="t2" type="time" value="20:30"></div></div><button class="btn" onclick="addS()">Tambah</button></div><div class="card"><input value="${esc(q)}" oninput="q=this.value;pelajar()" placeholder="Cari nama… (${S.students.length} pelajar)">`+l.map(row).join("")+"</div>"}
function addS(){const nm=$("#n").value.trim();if(!nm)return;S.students.push({id:uid(),name:nm,day:+$("#d").value,time:$("#t").value,end:$("#t2").value,log:[]});save();render()}
function saveE(id){const s=stu(id),nm=$("#en").value.trim();if(!nm)return;Object.assign(s,{name:nm,day:+$("#ed").value,time:$("#es").value,end:$("#ee").value});edit=null;save();render()}
function conf(id){S.students=S.students.filter(x=>x.id!==id);cd=null;save();render()}
const sj=s=>(s.reg&&s.reg[mkey()]||s.sessions||[]).map(x=>`${DAYS[x.day]} ${tm(x)}`).join(" · ");
const lt=s=>{const l=lat(s);return l?`${SN[l.surah-1]} · ayat ${l.ayah}`:"–"};
function mig(){S.students.forEach(s=>{if(!s.rec){s.rec={};if(s.surah)s.rec.Tahsin={[s.surah]:s.ayah}}if(!s.sessions)s.sessions=[{day:s.day??1,time:s.time||"",end:s.end||""}]})}
function render(){mig();tabs();const n=S.students.length,td=calendarNow().getDay();$("#sum").textContent=`${n} pelajar · ${S.students.filter(s=>s.sessions.some(x=>x.day==td)).length} pelajar ada kelas hari ini`;({jadual,bacaan,pelajar,yuran})[tab]()}
function jadual(){const td=calendarNow().getDay();let h=S.students.length?"":'<div class="card mu">Belum ada pelajar. Tambah di tab Pelajar.</div>';
[td,...ORDER.filter(d=>d!==td)].forEach(d=>{const l=[];S.students.forEach(s=>s.sessions.forEach(x=>{if(x.day==d)l.push({s,x})}));l.sort((a,b)=>(a.x.time||"").localeCompare(b.x.time||""));if(!l.length)return;
h+=`<div class="day ${d==td?"today":""}">${DAYS[d]}${d==td?" (hari ini)":""} · ${l.length}</div><div class="card">`+l.map(({s,x})=>`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div></div><div style="text-align:right"><span class="tag">${esc(tm(x)||"--:--")}</span><br><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka</button></div></div>`).join("")+"</div>"});$("#v").innerHTML=h}
function bacaan(){const s=stu(sel);if(s)return sur?ayat(s):surahs(s);
const l=S.students.filter(x=>x.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
$("#v").innerHTML=`<div class="card"><input value="${esc(q)}" oninput="q=this.value;bacaan()" placeholder="Cari nama… (${S.students.length} pelajar)"><div class="mu" style="margin-top:6px">Tekan nama untuk senarai surah, atau tekan bacaan terkini untuk terus ke nombor ayat.</div></div><div class="card" style="padding:0"><div class="sc"><table class="mx2"><tr><th style="width:56px">Bil</th><th>Nama</th><th style="width:270px">Bacaan terkini</th></tr>`+l.map((s,i)=>{const t=lat(s);return`<tr><td>${i+1}</td><td class="nmc" onclick="go('bacaan','${s.id}')">${esc(s.name)}</td><td onclick="${t?`sel='${s.id}';sur=${t.surah};tmp=${R(s,rt,t.surah)};render()`:`go('bacaan','${s.id}')`}">${esc(lt(s))}</td></tr>`}).join("")+"</table></div></div>"}
let nn="",ns=[{day:1,time:"20:00",end:"20:30"}],xs=[],xn="";
const dflt=()=>({day:1,time:"20:00",end:"20:30"});
function readS(p){return [...document.querySelectorAll(`.ss[data-p="${p}"]`)].map(r=>{const i=r.querySelectorAll("select,input");return{day:+i[0].value,time:i[1].value,end:i[2].value}})}
function snap(){if($("#n"))nn=$("#n").value;const a=readS("a");if(a.length)ns=a;if($("#en"))xn=$("#en").value;const e=readS("e");if(e.length)xs=e}
function sess(arr,p){return `<div class="mu">Hari · Mula · Tamat</div>`+arr.map((x,i)=>`<div class="row ss" data-p="${p}" style="align-items:center;margin-top:6px"><select>${ORDER.map(d=>`<option value="${d}" ${x.day==d?"selected":""}>${DAYS[d]}</option>`).join("")}</select><input type="time" value="${x.time||""}"><input type="time" value="${x.end||""}">${arr.length>1?`<button class="btn d sm" style="flex:0 0 auto" onclick="rs('${p}',${i})">✕</button>`:""}</div>`).join("")+`<button class="btn s sm" style="margin:8px 0 0" onclick="as('${p}')">+ Tambah sesi</button>`}
function as(p){fresh(()=>(p==="a"?ns:xs).push(dflt()))}
function rs(p,i){fresh(()=>(p==="a"?ns:xs).splice(i,1))}
function fresh(f){snap();$("#v").innerHTML="";f();pelajar()}
function bg(id){fresh(()=>{edit=id;cd=null;xs=JSON.parse(JSON.stringify(stu(id).sessions));xn=stu(id).name})}
function pelajar(){snap();const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const row=s=>s.id===edit?`<div class="item" style="display:block"><label>Nama</label><input id="en" value="${esc(xn)}"><label>Sesi kelas</label>${sess(xs,"e")}<div style="margin-top:10px"><button class="btn sm" onclick="saveE('${s.id}')">Simpan</button> <button class="btn s sm" onclick="fresh(()=>{edit=null})">Batal</button></div></div>`:`<div class="item"><div><div class="nm">${esc(s.name)}</div>${s.sessions.map(x=>`<div class="mu">${DAYS[x.day]}, ${esc(tm(x))}</div>`).join("")}</div><div>${cd===s.id?`<span class="mu">Pasti padam?</span> <button class="btn d sm" onclick="conf('${s.id}')">Ya, padam</button> <button class="btn s sm" onclick="fresh(()=>{cd=null})">Batal</button>`:`<button class="btn s sm" onclick="bg('${s.id}')">Edit</button> <button class="btn d sm" onclick="fresh(()=>{cd='${s.id}';edit=null})">Padam</button>`}</div></div>`;
$("#v").innerHTML=`<div class="card"><b>Tambah pelajar</b><label>Nama</label><input id="n" value="${esc(nn)}"><label>Sesi kelas (boleh lebih dari satu hari)</label>${sess(ns,"a")}<button class="btn" onclick="addS()">Tambah pelajar</button></div><div class="card"><input value="${esc(q)}" oninput="q=this.value;pelajar()" placeholder="Cari nama… (${S.students.length} pelajar)">`+l.map(row).join("")+"</div>"}
function addS(){snap();const nm=nn.trim();if(!nm)return;S.students.push({id:uid(),name:nm,sessions:ns.map(x=>({...x})),log:[]});$("#v").innerHTML="";nn="";ns=[dflt()];save();render()}
function saveE(id){snap();const s=stu(id),nm=xn.trim();if(!nm)return;s.name=nm;s.sessions=xs.map(x=>({...x}));$("#v").innerHTML="";edit=null;save();render()}
function conf(id){snap();$("#v").innerHTML="";S.students=S.students.filter(x=>x.id!==id);cd=null;save();render()}
function sess(arr,p){return arr.map((x,i)=>`<div class="ss" data-p="${p}"><select style="grid-column:1/-1">${ORDER.map(d=>`<option value="${d}" ${x.day==d?"selected":""}>${DAYS[d]}</option>`).join("")}</select><label>Mula<input type="time" value="${x.time||""}"></label><label>Tamat<input type="time" value="${x.end||""}"></label>${arr.length>1?`<button class="btn d sm" style="grid-column:1/-1;justify-self:end" onclick="rs('${p}',${i})">Buang sesi</button>`:""}</div>`).join("")+`<button class="btn s sm" style="margin:10px 0 0" onclick="as('${p}')">+ Tambah sesi</button>`}
function f12(v){if(!v)return"--:--";const[h,m]=v.split(":").map(Number);return`${h%12||12}:${String(m).padStart(2,"0")} ${h<12?"AM":"PM"}`}
const tb=v=>`<button type="button" class="tbtn" data-v="${v||""}" onclick="openT(this)">${f12(v)}</button>`;
function readS(p){return [...document.querySelectorAll(`.ss[data-p="${p}"]`)].map(r=>{const b=r.querySelectorAll(".tbtn");return{day:+r.querySelector("select").value,time:b[0].dataset.v,end:b[1].dataset.v}})}
function sess(arr,p){return arr.map((x,i)=>`<div class="ss" data-p="${p}"><select style="grid-column:1/-1">${ORDER.map(d=>`<option value="${d}" ${x.day==d?"selected":""}>${DAYS[d]}</option>`).join("")}</select><div><span>Mula</span>${tb(x.time)}</div><div><span>Tamat</span>${tb(x.end)}</div>${arr.length>1?`<button class="btn d sm" style="grid-column:1/-1;justify-self:end" onclick="rs('${p}',${i})">Buang sesi</button>`:""}</div>`).join("")+`<button class="btn s sm" style="margin:10px 0 0" onclick="as('${p}')">+ Tambah sesi</button>`}
document.body.insertAdjacentHTML("beforeend",`<div id="ov" onclick="if(event.target===this)closeT()"><div class="sh"><h3 id="tt"></h3><div class="wh"><div class="wc" id="wh"></div><div class="wc" id="wm"></div><div class="wc" id="wa"></div></div><div class="row" style="margin-top:12px"><button class="btn s" onclick="closeT()">Batal</button><button class="btn" onclick="setT()">Siap</button></div></div></div>`);
let tT=null;
function col(id,arr,sel){const e=$("#"+id);e.innerHTML=arr.map((t,i)=>`<div onclick="this.parentNode.scrollTo({top:${i*40},behavior:'smooth'})">${t}</div>`).join("");e.scrollTop=sel*40}
function openT(b){tT=b;const[h,m]=(b.dataset.v||"20:00").split(":").map(Number);$("#tt").textContent="Masa "+b.previousElementSibling.textContent;$("#ov").classList.add("on");col("wh",[...Array(12)].map((_,i)=>i+1),(h%12||12)-1);col("wm",[...Array(60)].map((_,i)=>String(i).padStart(2,"0")),m);col("wa",["AM","PM"],h<12?0:1)}
function setT(){const g=id=>Math.round($("#"+id).scrollTop/40);const a=g("wa"),h=((g("wh")+1)%12)+(a?12:0),v=`${String(h).padStart(2,"0")}:${String(g("wm")).padStart(2,"0")}`;tT.dataset.v=v;tT.textContent=f12(v);closeT()}
function closeT(){$("#ov").classList.remove("on")}
let A={};
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const hm=()=>{const d=calendarNow();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const mon0=()=>{const d=calendarNow(),x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addD(x,-((x.getDay()+6)%7))};
const ts=d=>`${d.getDate()} ${["Jan","Feb","Mac","Apr","Mei","Jun","Jul","Ogo","Sep","Okt","Nov","Dis"][d.getMonth()]}`;
const got=(sid,ds)=>((A[ds.slice(0,7)]||{})[ds]||{})[sid]||null;
async function lm(m){A[m]??={}}
async function lms(a,b){const ms=new Set([iso(b).slice(0,7)]);for(let d=a;d<=b;d=addD(d,7))ms.add(iso(d).slice(0,7));for(const m of ms)await lm(m)}
function sa(){save()}
async function tk0(sid,ds){const m=ds.slice(0,7);await lm(m);const o=A[m][ds]=A[m][ds]||{};o[sid]=o[sid]||hm();sa(m)}
async function tk(sid,ds){await tk0(sid,ds);render()}
async function ut(sid,ds){const m=ds.slice(0,7);await lm(m);if(A[m][ds]){delete A[m][ds][sid];if(!Object.keys(A[m][ds]).length)delete A[m][ds]}sa(m);render()}
const wkN=(s,m)=>[0,1,2,3,4,5,6].filter(i=>got(s.id,iso(addD(m,i)))).length;
function tabs(){$("#nav").innerHTML=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["rekod","Rekod"],["yuran","Yuran"]].map(([k,n])=>`<button class="${tab===k?"on":""}" onclick="go('${k}')">${n}</button>`).join("")}
function render(){mig();tabs();const n=S.students.length,td=calendarNow().getDay();$("#sum").textContent=`${n} pelajar · ${S.students.filter(s=>s.sessions.some(x=>x.day==td)).length} pelajar ada kelas hari ini`;({jadual,bacaan,pelajar,rekod,yuran})[tab]()}
async function jadual(){const m=mon0();await lms(m,addD(m,6));if(tab!=="jadual")return;const td=calendarNow().getDay();let h=S.students.length?"":'<div class="card mu">Belum ada pelajar. Tambah di tab Pelajar.</div>';
[td,...ORDER.filter(d=>d!==td)].forEach(d=>{const dt=addD(m,(d+6)%7),ds=iso(dt),l=[];S.students.forEach(s=>s.sessions.forEach(x=>{if(x.day==d)l.push({s,x})}));l.sort((a,b)=>(a.x.time||"").localeCompare(b.x.time||""));if(!l.length)return;
h+=`<div class="day ${d==td?"today":""}">${DAYS[d]}, ${ts(dt)}${d==td?" (hari ini)":""} · ${l.length}</div><div class="card">`+l.map(({s,x})=>{const g=got(s.id,ds);return`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div><div class="mu">Minggu ni: ${wkN(s,m)}/${s.sessions.length} sesi</div><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka bacaan</button></div><div style="text-align:right"><span class="tag">${esc(tm(x)||"--:--")}</span><br>${g?`<span class="tag" style="display:inline-block;margin-top:6px">✓ Dah baca</span><div class="mu">${ts(dt)}, ${f12(g)}</div><button class="btn s sm" style="margin-top:4px" onclick="ut('${s.id}','${ds}')">Batal</button>`:`<button class="btn sm" style="margin-top:6px" onclick="tk('${s.id}','${ds}')">✓ Dah baca</button>`}</div></div>`}).join("")+"</div>"});$("#v").innerHTML=h}
const W=6;
function rtab(){const m=mon0(),st=addD(m,-7*(W-1)),ws=[...Array(W)].map((_,i)=>addD(st,7*i));
const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const wk=(s,w)=>[0,1,2,3,4,5,6].map(i=>iso(addD(w,i))).filter(ds=>got(s.id,ds));
$("#rt").innerHTML=`<table class="mx"><tr><th>#</th><th>Nama</th>${ws.map(w=>`<th>${ts(w)}</th>`).join("")}</tr>`+l.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(s.name)}</td>${ws.map((w,j)=>{const r=wk(s,w);return r.length?`<td class="g">✓ ${r.map(d=>+d.slice(8)).join(", ")}</td>`:j===W-1?"<td>–</td>":'<td class="r">✗</td>'}).join("")}</tr>`).join("")+"</table>"}
async function rekod(){const m=mon0(),st=addD(m,-7*(W-1));await lms(st,addD(m,6));if(tab!=="rekod")return;
const none=S.students.filter(s=>![0,1,2,3,4,5,6].some(i=>got(s.id,iso(addD(m,i)))));
$("#v").innerHTML=`<div class="card"><b>Belum ditanda minggu ni (${none.length})</b><div class="mu">${none.map(s=>esc(s.name)).join(", ")||"Semua dah ditanda"}</div></div><div class="card"><input value="${esc(q)}" oninput="q=this.value;rtab()" placeholder="Cari nama…"><div class="mu" style="margin-top:6px">Lajur = minggu bermula Isnin. ✓ dengan tarikh = dah baca. ✗ = tak baca.</div></div><div class="card" style="padding:0"><div class="sc" id="rt"></div></div>`;rtab()}
const sv0=sv;sv=function(){const sid=sel,d=($("#dt")||{}).value||iso(calendarNow()),ok=tmp>0;sv0();if(ok)tk0(sid,d)};
const MN=["Januari","Februari","Mac","April","Mei","Jun","Julai","Ogos","September","Oktober","November","Disember"];let vy=null,vmn=0,vw=0;
function weeksOf(y,m){let d=new Date(y,m,1);while(d.getDay()!==4)d=addD(d,1);let w=addD(d,-3);const r=[];while(addD(w,3).getMonth()===m){r.push(w);w=addD(w,7)}return r}
function cur(){const w=mon0(),t=addD(w,3);vy=t.getFullYear();vmn=t.getMonth();vw=Math.max(0,weeksOf(vy,vmn).findIndex(x=>iso(x)===iso(w)))}
function vmv(n){vmn+=n;if(vmn<0){vmn=11;vy--}if(vmn>11){vmn=0;vy++}vw=0;render()}
const mnav=()=>`<div class="row" style="align-items:center"><button class="btn s sm" style="flex:0 0 auto" onclick="vmv(-1)">◀</button><b style="text-align:center">${MN[vmn]} ${vy}</b><button class="btn s sm" style="flex:0 0 auto" onclick="vmv(1)">▶</button></div>${["bacaan","pelajar","rekod"].includes(tab) ? "" : `<button class="btn s sm" style="margin-top:8px" onclick="cur();render()">Minggu ini</button>`}`;
async function jadual(){if(vy===null)cur();const ws=weeksOf(vy,vmn);if(vw>=ws.length)vw=0;const m=ws[vw];await lms(m,addD(m,6));if(tab!=="jadual")return;const tdi=iso(calendarNow()),tw=iso(mon0());
let h=`<div class="card">${mnav()}<div class="chips" style="margin-top:10px">${ws.map((w,i)=>`<button class="chip ${i===vw?"on":""}" onclick="vw=${i};render()">Minggu ${i+1}${iso(w)===tw?" •":""}</button>`).join("")}</div><div class="mu" style="margin-top:6px">Minggu ${vw+1}: ${ts(m)} – ${ts(addD(m,6))}</div></div>`;
if(!S.students.length)h+='<div class="card mu">Belum ada pelajar. Tambah di tab Pelajar.</div>';
ORDER.forEach(d=>{const dt=addD(m,(d+6)%7),ds=iso(dt),l=[];S.students.forEach(s=>s.sessions.forEach(x=>{if(x.day==d)l.push({s,x})}));l.sort((a,b)=>(a.x.time||"").localeCompare(b.x.time||""));if(!l.length)return;
h+=`<div class="day ${ds===tdi?"today":""}">${DAYS[d]}, ${ts(dt)}${ds===tdi?" (hari ini)":""} · ${l.length}</div><div class="card">`+l.map(({s,x})=>{const g=got(s.id,ds);return`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div><div class="mu">Minggu ${vw+1}: ${wkN(s,m)}/${s.sessions.length} sesi</div><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka bacaan</button></div><div style="text-align:right"><span class="tag">${esc(tm(x)||"--:--")}</span><br>${g?`<span class="tag" style="display:inline-block;margin-top:6px">✓ Dah baca</span><div class="mu">${ts(dt)}, ${f12(g)}</div><button class="btn s sm" style="margin-top:4px" onclick="ut('${s.id}','${ds}')">Batal</button>`:`<button class="btn sm" style="margin-top:6px" onclick="tk('${s.id}','${ds}')">✓ Dah baca</button>`}</div></div>`}).join("")+"</div>"});$("#v").innerHTML=h}
function rtab(){const ws=weeksOf(vy,vmn),n0=calendarNow(),t0=new Date(n0.getFullYear(),n0.getMonth(),n0.getDate());
const l=S.students.filter(s=>s.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
const wk=(s,w)=>[0,1,2,3,4,5,6].map(i=>iso(addD(w,i))).filter(ds=>got(s.id,ds));
$("#rt").innerHTML=`<table class="mx"><tr><th>Bil</th><th>Nama</th>${ws.map((w,i)=>`<th title="Minggu ${i+1}">M${i+1}<br><small>${w.getDate()}–${addD(w,6).getDate()}</small></th>`).join("")}</tr>`+l.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(s.name)}</td>${ws.map(w=>{const r=wk(s,w);return r.length?`<td class="g">✓ ${r.map(d=>+d.slice(8)).join(", ")}</td>`:addD(w,6)<t0?'<td class="r">✗</td>':"<td>–</td>"}).join("")}</tr>`).join("")+"</table>"}
async function rekod(){if(vy===null)cur();const ws=weeksOf(vy,vmn),cw=mon0();await lms(ws[0],addD(ws[ws.length-1],6));await lms(cw,addD(cw,6));if(tab!=="rekod")return;
const none=S.students.filter(s=>!wkN(s,cw));
$("#v").innerHTML=`<div class="card">${mnav()}</div><div class="card"><b>Belum ditanda (${none.length})</b><div class="mu">${none.map(s=>esc(s.name)).join(", ")||"Semua dah ditanda"}</div></div><div class="card"><input value="${esc(q)}" oninput="q=this.value;rtab()" placeholder="Cari nama…"><div class="mu" style="margin-top:6px">✓ dengan tarikh = dah baca. ✗ = tak baca. Minggu dikira Isnin hingga Ahad.</div></div><div class="card" style="padding:0"><div class="sc" id="rt"></div></div>`;rtab()}
const IC={jadual:'<path d="M7 3v3M17 3v3M4 8.5h16M5.5 5h13a1.5 1.5 0 011.5 1.5v12A1.5 1.5 0 0118.5 20h-13A1.5 1.5 0 014 18.5v-12A1.5 1.5 0 015.5 5z"/>',bacaan:'<path d="M12 6.5C10.5 5.2 8 4.5 4 4.5v13c4 0 6.5.7 8 2 1.5-1.3 4-2 8-2v-13c-4 0-6.5.7-8 2zM12 6.5v13"/>',pelajar:'<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 3-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.4c2.4-.2 4.2 1.3 4.7 4"/>',rekod:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.3l2.5 2.5 4.6-5"/>',yuran:'<rect x="3.5" y="6" width="17" height="12.5" rx="2.5"/><path d="M3.5 10h17"/><circle cx="16.5" cy="14.2" r="1"/>'};
function tabs(){$("#nav").innerHTML=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["rekod","Rekod"],["yuran","Yuran"]].map(([k,n])=>`<button class="${tab===k?"on":""}" onclick="go('${k}')"><svg viewBox="0 0 24 24">${IC[k]}</svg>${n}</button>`).join("")}
function mkey(){if(vy===null)cur();return `${vy}-${String(vmn+1).padStart(2,"0")}`}
const mkd=d=>iso(d).slice(0,7);
const regd=mk=>S.students.filter(s=>s.reg&&s.reg[mk]&&!s.arch).map(s=>({...s,sessions:s.reg[mk]}));
const nsort=()=>0,qm=s=>!s.arch&&s.name.toLowerCase().includes(q.toLowerCase());
const cl=o=>JSON.parse(JSON.stringify(o));
function mig(){S.students.forEach(s=>{if(!s.rec){s.rec={};if(s.surah)s.rec.Tahsin={[s.surah]:s.ayah}}if(!s.sessions)s.sessions=[{day:s.day??1,time:s.time||"",end:s.end||""}];if(!s.reg){s.reg={};s.reg[mkd(calendarNow())]=cl(s.sessions)}if(s.created===undefined)s.created=idDate(s.id);})}
function render(){mig();tabs();const n=regd(mkd(calendarNow())),td=calendarNow().getDay();$("#sum").textContent=`${n.length} pelajar bulan ini · ${n.filter(s=>s.sessions.some(x=>x.day==td)).length} ada kelas hari ini`;({jadual,bacaan,pelajar,rekod,yuran})[tab]()}
async function jadual(){if(vy===null)cur();const ws=weeksOf(vy,vmn);if(vw>=ws.length)vw=0;const m=ws[vw];await lms(m,addD(m,6));if(tab!=="jadual")return;const V=regd(mkey()),tdi=iso(calendarNow()),tw=iso(mon0());
let h=`<div class="card">${mnav()}<div class="chips" style="margin-top:10px">${ws.map((w,i)=>`<button class="chip ${i===vw?"on":""}" onclick="vw=${i};render()">Minggu ${i+1}${iso(w)===tw?" •":""}</button>`).join("")}</div><div class="mu" style="margin-top:6px">Minggu ${vw+1}: ${ts(m)} – ${ts(addD(m,6))} · ${V.length} pelajar berdaftar</div></div>`;
if(!V.length)h+='<div class="card mu">Belum ada pelajar didaftar untuk bulan ini. Daftar dahulu di tab Pelajar.</div>';
ORDER.forEach(d=>{const dt=addD(m,(d+6)%7),ds=iso(dt),l=[];V.forEach(s=>s.sessions.forEach(x=>{if(x.day==d)l.push({s,x})}));l.sort((a,b)=>(a.x.time||"").localeCompare(b.x.time||""));if(!l.length)return;
h+=`<div class="day ${ds===tdi?"today":""}">${DAYS[d]}, ${ts(dt)}${ds===tdi?" (hari ini)":""} · ${l.length}</div><div class="card">`+l.map(({s,x})=>{const g=got(s.id,ds);return`<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div><div class="mu">Minggu ${vw+1}: ${wkN(s,m)}/${s.sessions.length} sesi</div><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka bacaan</button></div><div style="text-align:right"><span class="tag">${esc(tm(x)||"--:--")}</span><br>${g?`<span class="tag" style="display:inline-block;margin-top:6px">✓ Dah baca</span><div class="mu">${ts(dt)}, ${f12(g)}</div><button class="btn s sm" style="margin-top:4px" onclick="ut('${s.id}','${ds}')">Batal</button>`:`<button class="btn sm" style="margin-top:6px" onclick="tk('${s.id}','${ds}')">✓ Dah baca</button>`}</div></div>`}).join("")+"</div>"});$("#v").innerHTML=h}
function bacaan(){const s=stu(sel);if(s)return sur?ayat(s):surahs(s);const V=regd(mkey()).filter(qm).sort(nsort);
$("#v").innerHTML=`<div class="card">${mnav()}</div><div class="card"><input value="${esc(q)}" oninput="q=this.value;bacaan()" placeholder="Cari nama…"><div class="mu" style="margin-top:6px">Pelajar berdaftar bulan ini. Tekan nama untuk senarai surah, atau tekan bacaan terkini untuk terus ke nombor ayat.</div></div>${V.length?"":'<div class="card mu">Belum ada pelajar didaftar untuk bulan ini.</div>'}<div class="card" style="padding:0"><div class="sc"><table class="mx2"><tr><th style="width:56px">Bil</th><th>Nama</th><th style="width:270px">Bacaan terkini</th></tr>`+V.map((s,i)=>{const t=lat(s);return`<tr><td>${i+1}</td><td class="nmc" onclick="go('bacaan','${s.id}')">${esc(s.name)}</td><td onclick="${t?`sel='${s.id}';sur=${t.surah};tmp=${R(s,rt,t.surah)};render()`:`go('bacaan','${s.id}')`}">${esc(lt(s))}</td></tr>`}).join("")+"</table></div></div>"}
function lastS(s){const k=Object.keys(s.reg||{}).sort().pop();return cl(k?s.reg[k]:(s.sessions||[]))}
function rg(id){snap();$("#v").innerHTML="";const s=stu(id);s.reg[mkey()]=lastS(s);s.sessions=s.reg[mkey()];save();render()}
function cp(){snap();$("#v").innerHTML="";const mk=mkey(),pm=vmn?`${vy}-${String(vmn).padStart(2,"0")}`:`${vy-1}-12`;S.students.forEach(s=>{if(s.reg[pm]&&!s.reg[mk])s.reg[mk]=cl(s.reg[pm])});save();render()}
function unreg(id){snap();$("#v").innerHTML="";delete stu(id).reg[mkey()];cd=null;save();render()}
function bg(id){fresh(()=>{edit=id;cd=null;xs=cl(stu(id).reg[mkey()]);xn=stu(id).name})}
function pelajar(){snap();const mk=mkey(),l=S.students.filter(s=>s.reg[mk]&&qm(s)).sort(nsort),un=S.students.filter(s=>!s.reg[mk]&&qm(s)).sort(nsort);
const row=s=>s.id===edit?`<div class="item" style="display:block"><label>Nama</label><input id="en" value="${esc(xn)}"><label>Sesi kelas</label>${sess(xs,"e")}<div style="margin-top:10px"><button class="btn sm" onclick="saveE('${s.id}')">Simpan</button> <button class="btn s sm" onclick="fresh(()=>{edit=null})">Batal</button></div></div>`:`<div class="item"><div><div class="nm">${esc(s.name)}${dt(s)}</div><div class="mu ph">No. Telefon : ${esc(s.phone?fmtPh(s.phone):"—")}</div>${(s.reg[mk]||[]).map(x=>`<div class="mu qira-student-session"><span class="qira-session-day">${esc(DAYS[x.day])}</span> ${esc(tm(x))}</div>`).join("")}</div><div>${cd===s.id?`<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end"><button class="btn d sm" onclick="unreg('${s.id}')">Buang dari bulan ini</button><button class="btn d sm" onclick="conf('${s.id}')">Padam terus (semua rekod)</button><button class="btn s sm" onclick="fresh(()=>{cd=null})">Batal</button></div>`:`<button class="btn s sm" onclick="bg('${s.id}')">Edit</button> <button class="btn d sm" onclick="fresh(()=>{cd='${s.id}';edit=null})">Buang</button>`}</div></div>`;
$("#v").innerHTML=`<div class="card">${mnav()}<div class="mu" style="margin-top:8px">Daftar pelajar untuk ${MN[vmn]} ${vy}. Pelajar yang belum didaftar tak akan keluar di Jadual bulan ni.</div><button class="btn s sm" style="margin-top:8px" onclick="cp()">Salin senarai bulan lepas</button></div><div class="card"><b>Daftar pelajar baru</b><label>Nama</label><input id="n" value="${esc(nn)}"><label>Sesi kelas (boleh lebih dari satu hari)</label>${sess(ns,"a")}<button class="btn" onclick="addS()">Daftar untuk ${MN[vmn]}</button></div><div class="card"><b class="student-directory-title">Berdaftar ${MN[vmn]} (${S.students.filter(s=>s.reg[mk]).length})</b><input style="margin-top:8px" value="${esc(q)}" oninput="q=this.value;pelajar()" placeholder="Cari nama… (${S.students.length} pelajar semua)">`+l.map(row).join("")+"</div>"+(un.length?`<div class="card"><b>Belum didaftar bulan ni (${un.length})</b>`+un.map(s=>`<div class="item"><div><div class="nm">${esc(s.name)}${dt(s)}</div><div class="mu">${lastS(s).map(x=>DAYS[x.day]+" "+tm(x)).join(" · ")}</div></div><button class="btn s sm" onclick="rg('${s.id}')">Daftar</button></div>`).join("")+"</div>":"")}
function addS(){snap();const nm=nn.trim();if(!nm)return;const ss=ns.map(x=>({...x}));S.students.push({id:uid(),name:nm,sessions:ss,created:iso(calendarNow()),reg:{[mkey()]:cl(ss)},log:[]});$("#v").innerHTML="";nn="";ns=[dflt()];save();render()}
function saveE(id){snap();const s=stu(id),nm=xn.trim();if(!nm)return;s.name=nm;s.reg[mkey()]=xs.map(x=>({...x}));s.sessions=cl(s.reg[mkey()]);$("#v").innerHTML="";edit=null;save();render()}
function rtab(){const V=regd(mkey()).filter(qm).sort(nsort),ws=weeksOf(vy,vmn),n0=calendarNow(),t0=new Date(n0.getFullYear(),n0.getMonth(),n0.getDate());
const wk=(s,w)=>[0,1,2,3,4,5,6].map(i=>iso(addD(w,i))).filter(ds=>got(s.id,ds));
$("#rt").innerHTML=`<table class="mx"><tr><th>Bil</th><th>Nama</th>${ws.map((w,i)=>`<th title="Minggu ${i+1}">M${i+1}<br><small>${w.getDate()}–${addD(w,6).getDate()}</small></th>`).join("")}</tr>`+V.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(s.name)}</td>${ws.map(w=>{const r=wk(s,w);return r.length?`<td class="g">✓ ${r.map(d=>+d.slice(8)).join(", ")}</td>`:addD(w,6)<t0?'<td class="r">✗</td>':"<td>–</td>"}).join("")}</tr>`).join("")+"</table>"}
async function rekod(){if(vy===null)cur();const ws=weeksOf(vy,vmn),cw=mon0();await lms(ws[0],addD(ws[ws.length-1],6));await lms(cw,addD(cw,6));if(tab!=="rekod")return;
const none=regd(mkd(addD(cw,3))).filter(s=>!wkN(s,cw));
$("#v").innerHTML=`<div class="card">${mnav()}</div><div class="card"><b>Belum ditanda (${none.length})</b><div class="mu">${none.map(s=>esc(s.name)).join(", ")||"Semua dah ditanda"}</div></div><div class="card"><input value="${esc(q)}" oninput="q=this.value;rtab()" placeholder="Cari nama…"><div class="mu" style="margin-top:6px">Pelajar berdaftar bulan ini sahaja. ✓ dengan tarikh = dah baca. ✗ = tak baca.</div></div><div class="card" style="padding:0"><div class="sc" id="rt"></div></div>`;rtab()}
const yr0=yuran;yuran=function(){const all=S.students;S.students=regd(mon);try{yr0()}finally{S.students=all}};
function ayat(s){const n=sur,T=AC[n-1];let g="";for(let k=1;k<=T;k++)g+=`<div class="ay ${k<=tmp?"g":""}" onclick="tp(${k})">${k}</div>`;
$("#v").innerHTML=`<div class="card"><button class="btn s sm" onclick="sur=null;render()">← Senarai surah</button><div class="nm" style="margin-top:8px">${esc(s.name)}</div><div class="qira-reading-highlight">${n}. ${SN[n-1]} · <strong><span id="cnt">${tmp}</span>/${T}</strong> ayat</div><button class="btn s sm" style="margin-top:8px" onclick="tp(0)">Kosongkan</button> <a id="ql" class="btn s sm" target="_blank" rel="noopener" href="https://quran.com/${n}/${tmp||1}">Buka Al-Quran</a></div><div class="card"><div class="ag">${g}</div></div>`}
function sv1(){const s=stu(sel),n=sur,d=iso(calendarNow());s.rec=s.rec||{};(s.rec[rt]=s.rec[rt]||{})[n]=tmp;
if(tmp){trackerModules.addReading(S,s,rt,n,tmp,trackerModules.nowUtcIso());s.latest={t:rt,surah:n,ayah:tmp,page:"",date:d};const g=s.log=s.log||[],e=g[g.length-1];if(e&&e.surah===n&&e.date===d)e.ayah=tmp;else g.push({t:rt,surah:n,ayah:tmp,page:"",note:"",date:d});tk0(s.id,d)}
save()}
function tp(k){tmp=(k&&k===tmp)?k-1:k;document.querySelectorAll(".ay").forEach((e,i)=>e.classList.toggle("g",i+1<=tmp));$("#cnt").textContent=tmp;$("#ql").href=`https://quran.com/${sur}/${tmp||1}`;sv1()}
function idDate(id){const t=parseInt(String(id).slice(0,8),36);return t>1.6e12&&t<2.6e12?iso(new Date(t)):""}
function dt(s){if(!s.created)return"";const[y,m,d]=s.created.split("-").map(Number);return` <span class="mu" style="font-weight:400">(${ts(new Date(y,m-1,d))} ${y})</span>`}
function tabs(){const nav=$("#nav"),ks=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["rekod","Rekod"],["yuran","Yuran"]];
if(!nav.dataset.b){nav.dataset.b=1;nav.innerHTML='<div class="hl"></div>'+ks.map(([k,n])=>`<button data-k="${k}" aria-label="${n}" title="${n}" onclick="go('${k}')"><svg viewBox="0 0 24 24">${IC[k]}</svg></button>`).join("")}
const i=ks.findIndex(x=>x[0]===tab),p=nav.dataset.i;nav.style.setProperty("--i",i);
nav.querySelectorAll("button").forEach(b=>{const on=b.dataset.k===tab;b.classList.toggle("on",on);on?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current")});
if(p!==undefined&&+p!==i){nav.classList.remove("mv","min");void nav.offsetWidth;nav.classList.add("mv");clearTimeout(nav._t);nav._t=setTimeout(()=>nav.classList.remove("mv"),460)}nav.dataset.i=i}
{let ly=0,ty=0;const mn=m=>$("#nav").classList.toggle("min",m),sc=()=>document.documentElement.scrollHeight>innerHeight+60;
addEventListener("scroll",()=>{const y=scrollY,d=y-ly;if(Math.abs(d)>8){mn(d>0&&y>30);ly=y}if(y<20)mn(false)},{passive:true});
addEventListener("wheel",e=>{if(sc()&&Math.abs(e.deltaY)>6)mn(e.deltaY>0&&scrollY>30||(e.deltaY>0&&scrollY<=30&&sc()))},{passive:true});
addEventListener("touchstart",e=>{ty=e.touches[0].clientY},{passive:true});
addEventListener("touchmove",e=>{const d=ty-e.touches[0].clientY;if(sc()&&Math.abs(d)>14){mn(d>0);ty=e.touches[0].clientY}},{passive:true})}
{const sb=document.createElement("aside");sb.id="sb";document.body.prepend(sb);sb.append($("header"),$("#nav"));const mq=matchMedia("(min-width:900px)"),f=()=>{document.documentElement.dataset.dev=mq.matches?"desk":"mob"};f();mq.addEventListener&&mq.addEventListener("change",f)}
function tabs(){const nav=$("#nav"),ks=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["rekod","Rekod"],["yuran","Yuran"]];
if(!nav.dataset.b){nav.dataset.b=1;nav.innerHTML='<div class="hl"></div>'+ks.map(([k,n])=>`<button data-k="${k}" aria-label="${n}" title="${n}" onclick="go('${k}')"><svg viewBox="0 0 24 24">${IC[k]}</svg><span>${n}</span></button>`).join("")}
$("#v").dataset.t=tab==="bacaan"?(stu(sel)?(sur?"ayat":"surahs"):"bacaan"):tab;
const i=ks.findIndex(x=>x[0]===tab),p=nav.dataset.i;nav.style.setProperty("--i",i);
nav.querySelectorAll("button").forEach(b=>{const on=b.dataset.k===tab;b.classList.toggle("on",on);on?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current")});
if(p!==undefined&&+p!==i){nav.classList.remove("mv","min");void nav.offsetWidth;nav.classList.add("mv");clearTimeout(nav._t);nav._t=setTimeout(()=>nav.classList.remove("mv"),460)}nav.dataset.i=i}
function wrapDays(){const m=$("#v");if(m.dataset.t!=="jadual")return;[...m.querySelectorAll(":scope>.day")].forEach(d=>{const c=d.nextElementSibling,s=document.createElement("section");s.className="dg";d.before(s);s.append(d);if(c&&c.classList.contains("card"))s.append(c)})}
const jd0=jadual;jadual=async function(){await jd0();wrapDays()};
{const nav=$("#nav");let dr=null,sup=false,ht=0;
const geo=()=>{const r=nav.getBoundingClientRect();return{r,bs:[...nav.querySelectorAll("button")].map(b=>{const q=b.getBoundingClientRect();return{k:b.dataset.k,c:q.left+q.width/2-r.left,w:q.width}})}};
const place=x=>{const{bs}=geo(),w=bs[0].w+16;nav.style.setProperty("--bw",w+"px");nav.style.setProperty("--bx",(x-w/2)+"px");nav.querySelectorAll("button svg").forEach((s,i)=>{s.style.transform=`scale(${1+.45*Math.max(0,1-Math.abs(x-bs[i].c)/bs[i].w)})`})};
const start=e=>{if(!dr||dr.on)return;dr.on=true;if(!nav.querySelector(".bb"))nav.insertAdjacentHTML("beforeend",'<div class="bb"></div>');nav.classList.remove("settle");try{nav.setPointerCapture(dr.id)}catch(_){}nav.classList.add("drag");place(dr.x)};
nav.addEventListener("pointerdown",e=>{if(document.documentElement.dataset.dev!=="mob"||(e.pointerType==="mouse"&&e.button!==0))return;const r=nav.getBoundingClientRect();dr={id:e.pointerId,x0:e.clientX,x:e.clientX-r.left,on:false,left:r.left};clearTimeout(ht);ht=setTimeout(()=>start(),170)});
nav.addEventListener("pointermove",e=>{if(!dr)return;const{bs}=geo();dr.x=Math.min(bs[bs.length-1].c+8,Math.max(bs[0].c-8,e.clientX-dr.left));if(!dr.on&&Math.abs(e.clientX-dr.x0)>6)start();if(dr.on)place(dr.x)});
const end=e=>{if(!dr)return;clearTimeout(ht);const d=dr;dr=null;if(!d.on)return;const{bs}=geo();let bi=0;bs.forEach((b,i)=>{if(Math.abs(b.c-d.x)<Math.abs(bs[bi].c-d.x))bi=i});
sup=true;setTimeout(()=>sup=false,80);nav.classList.add("settle");place(bs[bi].c);
setTimeout(()=>{nav.classList.add("nohl");if(bs[bi].k!==tab)go(bs[bi].k);nav.classList.remove("drag");nav.querySelectorAll("button svg").forEach(s=>s.style.transform="");requestAnimationFrame(()=>requestAnimationFrame(()=>nav.classList.remove("nohl")));setTimeout(()=>nav.classList.remove("settle"),400)},330)};
nav.addEventListener("pointerup",end);nav.addEventListener("pointercancel",end);
nav.addEventListener("click",e=>{if(sup){e.stopPropagation();e.preventDefault()}},true)}
let ltk=null;
async function tk(sid,ds){await tk0(sid,ds);ltk=sid+"|"+ds;render()}
function wrapDays(){const m=$("#v");if(m.dataset.t!=="jadual")return;[...m.querySelectorAll(":scope>.day")].forEach(d=>{const c=d.nextElementSibling,s=document.createElement("section");s.className="dg";d.before(s);s.append(d);if(c&&c.classList.contains("card"))s.append(c)});
m.querySelectorAll(".dg .item").forEach(it=>{const r=it.lastElementChild,a=r.querySelector('button[onclick^="tk("]'),u=r.querySelector('button[onclick^="ut("]'),tag=r.querySelector(".tag");if(!tag)return;
if(a)r.innerHTML=`${tag.outerHTML}<br><button class="ck" onclick="${a.getAttribute("onclick")}" aria-label="Tandakan dah baca"><span class="bx"></span></button>`;
else if(u){const o=u.getAttribute("onclick"),k=o.match(/'([^']+)','([^']+)'/),when=(r.querySelector(".mu")||{}).innerHTML||"",pop=k&&ltk===k[1]+"|"+k[2];
r.innerHTML=`${tag.outerHTML}<br><div class="ck on${pop?" pop":""}"><span class="bx"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>Dah baca</span></div><div class="mu">${when}</div><button class="btn s sm" style="margin-top:4px" onclick="${o}">Batal</button>`}});ltk=null}
const CAT="data:image/jpeg;base64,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";
function normPh(v){let d=String(v||"").replace(/\D/g,"");if(d.startsWith("00"))d=d.slice(2);if(d.startsWith("0"))d="6"+d;return d}
const fmtPh=p=>p?"+"+p:"";
let nph="",xph="",ltp=null;
function snap(){if($("#n"))nn=$("#n").value;if($("#ph"))nph=$("#ph").value;const a=readS("a");if(a.length)ns=a;if($("#en"))xn=$("#en").value;if($("#eph"))xph=$("#eph").value;const e=readS("e");if(e.length)xs=e}
const pl1=pelajar;pelajar=function(){pl1();const n=$("#n");if(n&&!$("#ph"))n.insertAdjacentHTML("afterend",`<label>No. telefon (WhatsApp)</label><input id="ph" type="tel" inputmode="tel" placeholder="cth. 0123456789" value="${esc(nph)}">`);
const en=$("#en");if(en&&!$("#eph"))en.insertAdjacentHTML("afterend",`<label>No. telefon (WhatsApp)</label><input id="eph" type="tel" inputmode="tel" placeholder="cth. 0123456789" value="${esc(xph)}">`);
$("#v").querySelectorAll(".item").forEach(it=>{const b=it.querySelector('button[onclick^="bg("],button[onclick^="rg("]');if(!b)return;const s=stu(b.getAttribute("onclick").match(/'([^']+)'/)[1]),nm=it.querySelector(".nm");if(s&&s.phone&&nm&&!it.querySelector(".ph"))nm.insertAdjacentHTML("afterend",`<div class="mu ph">Tel: ${esc(fmtPh(s.phone))}</div>`)})};
const ad0=addS;addS=function(){snap();const n=S.students.length,ph=nph;ad0();if(S.students.length>n){S.students[n].phone=normPh(ph);nph="";save();render()}};
const se0=saveE;saveE=function(id){snap();const ph=xph;se0(id);const s=stu(id);if(s&&edit===null){s.phone=normPh(ph);save();render()}};
const bg0=bg;bg=function(id){bg0(id);const s=stu(id),e=$("#eph");xph=(s&&s.phone)||"";if(e)e.value=xph};
function fmtAt(a){const[d,t]=a.split(" "),[y,m,dd]=d.split("-").map(Number);return ts(new Date(y,m-1,dd))+", "+f12(t)}
function pay(id){const p=S.paid[mon]||(S.paid[mon]=[]),i=p.indexOf(id),k=mon+"|"+id;S.paidAt=S.paidAt||{};
if(i<0){p.push(id);S.paidAt[k]=iso(calendarNow())+" "+hm();ltp=id;save();yuran();sendDlg(id)}else{p.splice(i,1);delete S.paidAt[k];save();yuran()}}
const yr1=yuran;yuran=function(){yr1();yd()};
function yd(){const p=S.paid[mon]||[],at=S.paidAt||{};
$("#v").querySelectorAll(".item").forEach(it=>{const b=it.querySelector('button[onclick^="pay("]');if(!b)return;const id=b.getAttribute("onclick").match(/'([^']+)'/)[1];
if(!p.includes(id))b.outerHTML=`<button class="ck" onclick="pay('${id}')" aria-label="Tandakan dah bayar"><span class="bx"></span></button>`;
else{const a=at[mon+"|"+id];b.outerHTML=`<div style="text-align:right"><div class="ck on${ltp===id?" pop":""}"><span class="bx"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></div>${a?`<div class="mu">${fmtAt(a)}</div>`:""}<button class="btn s sm" style="margin-top:4px" onclick="pay('${id}')">Batal</button></div>`}});ltp=null;
const c=$("#v").querySelector(".card");if(c&&!$("#nt"))c.insertAdjacentHTML("beforeend",`<label class="ntf"><input id="nt" type="checkbox" ${S.notify===false?"":"checked"} onchange="S.notify=this.checked;save()">Tawar hantar gambar ke WhatsApp bila tick bayar</label>`)}
document.body.insertAdjacentHTML("beforeend",`<div id="sd" onclick="if(event.target===this)this.classList.remove('on')"><div class="sh"><h3 id="sdt"></h3><div class="mu" id="sdp" style="text-align:center"></div><img id="sdi" alt="" style="display:block;margin:12px auto;width:120px;border-radius:14px"><div id="sdh" class="mu" style="text-align:center;min-height:1em"></div><button class="btn" style="width:100%;margin-top:8px" onclick="sdShare()">Kongsi gambar</button><a id="sdw" class="btn s" style="display:block;text-align:center;margin-top:8px" target="_blank" rel="noopener">Buka WhatsApp (teks sahaja)</a><button class="btn s" style="width:100%;margin-top:8px" onclick="$('#sd').classList.remove('on')">Tutup</button></div></div>`);
let sdm="";
function sendDlg(id){if(S.notify===false)return;const s=S.students.find(x=>x.id===id);if(!s||!s.phone)return;sdm=`Assalamualaikum. Yuran bulan ${MN[+mon.slice(5)-1]} ${mon.slice(0,4)} bagi ${s.name} telah diterima. Terima kasih.`;
$("#sdt").textContent=`Yuran ${s.name} diterima`;$("#sdp").textContent=`Hantar gambar kepada ${fmtPh(s.phone)}`;$("#sdi").src=CAT;$("#sdh").textContent="";$("#sdw").href=`https://wa.me/${s.phone}?text=${encodeURIComponent(sdm)}`;$("#sd").classList.add("on")}
async function sdShare(){const h=$("#sdh");try{const bin=atob(CAT.split(",")[1]),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const f=new File([u],"yuran.jpg",{type:"image/jpeg"});
if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],text:sdm});$("#sd").classList.remove("on")}else h.textContent="Peranti ini tak boleh kongsi gambar terus. Tekan lama gambar di atas untuk simpan, kemudian hantar sendiri."}catch(e){if(e&&e.name!=="AbortError")h.textContent="Tak dapat buka kongsi. Tekan lama gambar di atas untuk simpan, kemudian hantar sendiri."}}
function pe(t){return String(t==null?"":t).replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,"-").replace(/[^\x20-\x7e\xa0-\xff]/g,"?").replace(/([\\()])/g,"\\$1")}
function mkPdf(ops,image){const ob=["<</Type/Catalog/Pages 2 0 R>>","<</Type/Pages/Kids[3 0 R]/Count 1>>","<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 595]/Resources<</Font<</F1 5 0 R/F2 6 0 R>>"+(image?"/XObject<</Logo 7 0 R>>":"")+">>/Contents 4 0 R>>",`<</Length ${ops.length}>>\nstream\n${ops}\nendstream`,"<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>","<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>"];
if(image)ob.push("<</Type/XObject/Subtype/Image/Width "+image.width+"/Height "+image.height+"/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length "+image.data.length+">>\nstream\n"+image.data+"\nendstream");
let s="%PDF-1.4\n";const of=[];ob.forEach((b,i)=>{of.push(s.length);s+=`${i+1} 0 obj\n${b}\nendobj\n`});const x=s.length;s+=`xref\n0 ${ob.length+1}\n0000000000 65535 f \n`+of.map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<</Size ${ob.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;return u}
function receipt(id,payment){
  const s=S.students.find(x=>x.id===id);
  const [year,month]=payment.month.split("-");
  const bln=MN[+month-1]+" "+year;
  const date=value=>{const [y,m,d]=value.split("-").map(Number);return d+" "+MN[m-1]+" "+y};
  const amount="RM "+(payment.amount_sen/100).toFixed(2);
  const no=payment.receipt_no.replace(/^RY/,"QIRA-RES-");
  const green="0.071 0.235 0.196",gray="0.36 0.40 0.38";
  const ctx=document.createElement("canvas").getContext("2d");
  function T(x,y,size,font,txt,color="0.12 0.16 0.14",align="left",max=Infinity){
    ctx.font=(font==="F2"?"bold ":"")+size+"px Arial";
    let width=ctx.measureText(txt).width;
    if(width>max){size*=max/width;width=max}
    if(align==="right")x-=width;
    if(align==="center")x-=width/2;
    return "BT /"+font+" "+size+" Tf "+color+" rg "+x+" "+y+" Td ("+pe(txt)+") Tj ET\n";
  }
  const line=y=>"0.80 0.82 0.81 RG 0.5 w 28 "+y+" m 392 "+y+" l S\n";
  let o="",image=null;
  const logo=document.querySelector("header .qira-agenda-brand img");
  if(logo?.naturalWidth){
    const c=document.createElement("canvas");c.width=logo.naturalWidth;c.height=logo.naturalHeight;
    const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(logo,0,0);
    image={width:c.width,height:c.height,data:atob(c.toDataURL("image/jpeg",0.95).split(",")[1])};
    o+="q "+35*image.width/image.height+" 0 0 35 28 518 cm /Logo Do Q\n";
  }
  o+=T(62,538,22,"F2","QIRA",green)+T(62,525,8,"F1","Learn. Recite. Grow.","0.48 0.33 0.09");
  o+=T(392,550,16,"F2","RESIT BAYARAN",green,"right");
  o+=T(392,536,8,"F1","No. resit: "+no,gray,"right",185);
  o+=T(392,524,8,"F1","Tarikh dikeluarkan: "+date(iso(calendarNow())),gray,"right");
  o+=T(392,511,9,"F2","Bayaran diterima",green,"right")+line(496);
  o+=T(28,476,9,"F1","Diterima daripada",gray)+T(28,459,11,"F2",s.name,green,"left",190);
  o+=T(242,476,9,"F1","Bulan yuran",gray)+T(242,459,11,"F2",bln,green);
  o+="0.84 0.90 0.87 rg 28 415 364 22 re f\n";
  o+=T(38,423,9,"F2","Keterangan",green)+T(382,423,9,"F2","Jumlah",green,"right");
  o+=T(38,400,10,"F1","Yuran kelas mengaji")+T(382,400,10,"F1",amount,green,"right")+line(388);
  o+=T(392,365,10,"F2","Jumlah bayaran diterima: "+amount,green,"right")+line(348);
  o+=T(28,328,9,"F1","Tarikh bayaran: "+date(payment.paid_local_date));
  o+=line(62)+T(210,46,9,"F2","Terima kasih atas sokongan anda.",green,"center");
  o+=T(210,33,8,"F1","Resit ini dijana oleh komputer dan tidak memerlukan tandatangan.",gray,"center");
  return {u8:mkPdf(o,image),name:"Resit-"+(s.name||"pelajar").replace(/[^A-Za-z0-9]+/g,"-").slice(0,30)+"-"+payment.month+".pdf",txt:"Resit yuran "+bln+" - "+s.name};
}
let sdid=null;
async function rcpt(id){const payment=await tracker.paymentStatus(id,mon);if(!payment.active){toast("Resit tersedia selepas bayaran disimpan.");return}const r=receipt(id,payment.active),f=new File([r.u8],r.name,{type:"application/pdf"});
try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:"Resit Yuran",text:r.txt});return}}catch(e){if(e&&e.name==="AbortError")return}
dl(r.name,r.u8)}
const yd0=yd;yd=function(){yd0();const p=S.paid[mon]||[];$("#v").querySelectorAll(".item").forEach(it=>{const b=it.querySelector('button[onclick^="pay("]');if(!b||it.querySelector(".rcp"))return;const id=b.getAttribute("onclick").match(/'([^']+)'/)[1];if(p.includes(id))b.insertAdjacentHTML("beforebegin",`<button class="btn s sm rcp" style="margin:4px 6px 0 0" onclick="rcpt('${id}')">Resit</button>`)})};
const sd0=sendDlg;sendDlg=function(id){sdid=id;sd0(id)};
{const b=$("#sd .sh button.btn");if(b){b.className="btn s";b.insertAdjacentHTML("beforebegin",'<button class="btn" style="width:100%;margin-top:8px" onclick="rcpt(sdid)">Kongsi resit (PDF)</button>')}}
/* ===== V2 ===== */
const VER="V5";
document.body.insertAdjacentHTML("beforeend",`<div id="toast"></div><div id="lk"></div><div id="tl" onclick="if(event.target===this)closeTl()"><div class="sh tls" role="dialog" aria-labelledby="qira-tools-title"><div class="qira-tools-head"><span class="qira-tools-handle" aria-hidden="true"></span><h3 id="qira-tools-title">Alat &amp; Tetapan</h3><button type="button" class="qira-tools-close" aria-label="Tutup" onclick="closeTl()">&times;</button></div><div id="tlb"></div></div></div><div id="pf" onclick="if(event.target===this)this.classList.remove('on')"><div class="sh tls" id="pfb"></div></div>`);
$("header").insertAdjacentHTML("beforeend",`<span class="ver">${VER}</span><button class="gear" onclick="openTools()" aria-label="Alat dan tetapan"><svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg></button>`);
const hol=ds=>(S.hol||{})[ds];
function feeOf(){return 100}
const AVC=["#12a073","#3a4a86","#d4a73c","#c2547a","#8a5fc9","#e0743a","#2f9bb8","#7a8b2f"];
const avc=n=>{let h=0;for(const c of n)h=(h*31+c.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const ini=n=>n.trim().split(/\s+/).filter(w=>!/^(bin|binti|bt|b\.|bte|al|a\/l|a\/p)$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join("")||"?";
let jcal=false,pend=null,pin="",hidAt=0,avt;
const toast=t=>{const e=$("#toast");e.textContent=t;e.classList.add("on");clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove("on"),2600)};
function confetti(){const c=document.createElement("div");c.className="cf";for(let i=0;i<40;i++){const p=document.createElement("i");p.style.cssText=`left:${Math.random()*100}%;background:${AVC[i%8]};animation-delay:${Math.random()*.3}s;--dx:${(Math.random()-.5)*140}px;--r:${Math.random()*720}deg`;c.append(p)}document.body.append(c);setTimeout(()=>c.remove(),2000)}
/* --- avatar + kad profil (11) --- */
function rid(el){const row=el.closest(".item,tr")||el.closest(".card");if(row)for(const o of row.querySelectorAll("[onclick]"))for(const m of (o.getAttribute("onclick")||"").matchAll(/'([^']+)'/g))if(S.students.some(s=>s.id===m[1]))return m[1];return tab==="bacaan"&&stu(sel)?sel:null}
function avs(){if(["jadual","bacaan","pelajar","yuran","rekod"].includes(tab))return;document.querySelectorAll("#v .nm,#v .nmc").forEach(e=>{if(e.dataset.av)return;e.dataset.av=1;const n=e.textContent.replace(/\([^)]*\)/g,"").replace(/⚠/g,"").trim();if(n)e.insertAdjacentHTML("afterbegin",`<span class="av" style="background:${avc(n)}">${esc(ini(n))}</span>`)})}
new MutationObserver(()=>{clearTimeout(avt);avt=setTimeout(avs,0)}).observe($("#v"),{childList:true,subtree:true});
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest(".av");if(!a||a.classList.contains("big"))return;e.stopPropagation();e.preventDefault();const id=rid(a);if(id)prof(id)},true);
/* --- cuti, tak baca, lencana (2,4,12) --- */
const ses4=(s,w)=>(s.reg&&s.reg[mkd(addD(w,3))])||null;
const wkHas=(s,w)=>[0,1,2,3,4,5,6].some(d=>got(s.id,iso(addD(w,d))));
function exc(s,w){const ss=ses4(s,w);return !!(ss&&ss.length&&ss.every(x=>hol(iso(addD(w,(x.day+6)%7)))))}
function miss(s){const cw=mon0();let n=0;for(let i=1;i<=8;i++){const w=addD(cw,-7*i);if(!ses4(s,w))break;if(s.created&&iso(addD(w,6))<s.created)break;if(wkHas(s,w))break;if(exc(s,w))continue;n++}return n}
function wst(s){const cw=mon0();let n=0;for(let i=0;i<26;i++){const w=addD(cw,-7*i);if(wkHas(s,w))n++;else if(i>0&&!exc(s,w))break}return n}
function addHol(ds,r){if(!ds)return;(S.hol=S.hol||{})[ds]=r||"Cuti";save();render();if($("#tl").classList.contains("on"))openTools()}
function delHol(ds){delete (S.hol||{})[ds];save();render();if($("#tl").classList.contains("on"))openTools()}
async function tickAll(ds){const wd=new Date(ds+"T00:00:00").getDay();for(const s of regd(mkey()))if(s.sessions.some(x=>x.day===wd)&&!absOf(s.id,ds))await tk0(s.id,ds);render()}
function calHtml(){const ws=weeksOf(vy,vmn),V=regd(mkey()),td=iso(calendarNow());let h=`<div class="cal">${["Isn","Sel","Rab","Kha","Jum","Sab","Ahd"].map(d=>`<b>${d}</b>`).join("")}`;
ws.forEach((w,wi)=>{for(let i=0;i<7;i++){const d=addD(w,i),ds=iso(d),wd=d.getDay(),ss=V.filter(s=>s.sessions.some(x=>x.day===wd)),n=ss.length,dn=ss.filter(s=>got(s.id,ds)).length,ho=hol(ds);
h+=`<button class="cd${d.getMonth()!==vmn?" out":""}${ds===td?" td":""}${ho?" ho":""}" onclick="vw=${wi};jcal=false;render()"><span>${d.getDate()}</span>${ho?"<i>Cuti</i>":n?`<i class="${dn===n?"ok":""}">${dn}/${n}</i>`:""}</button>`}});return h+"</div>"}
function jadV2(){const m=$("#v");if(m.dataset.t!=="jadual")return;const c=m.querySelector(".card"),ch=c&&c.querySelector(".chips");
if(ch&&!c.querySelector(".vt"))ch.insertAdjacentHTML("afterend",`<div class="chips vt" style="margin-top:10px"><button class="chip ${jcal||jgn?"":"on"}" onclick="jcal=false;jgn=false;render()">Senarai</button><button class="chip ${jcal?"on":""}" onclick="jcal=true;jgn=false;render()">Kalendar</button><button class="chip ${jgn?"on":""}" onclick="jgn=true;jcal=false;render()">Ganti${(S.mk||[]).filter(r=>!r.rd).length?" ("+(S.mk||[]).filter(r=>!r.rd).length+")":""}</button></div>`);
m.querySelectorAll(".dg").forEach(sec=>{const b=sec.querySelector('button[onclick^="tk("],button[onclick^="ut("]');if(!b)return;const ds=b.getAttribute("onclick").match(/'[^']+','([^']+)'/)[1],hd=sec.querySelector(".day");
if(hol(ds))sec.querySelector(".card").innerHTML=`<div class="item"><div><b>Cuti</b> <span class="mu">${esc(hol(ds))}</span></div><button class="btn s sm" onclick="delHol('${ds}')">Batal cuti</button></div>`;
else if(!hd.querySelector(".dact"))hd.insertAdjacentHTML("beforeend",`<span class="dact"><button class="btn s sm" onclick="tickAll('${ds}')">Tick semua</button><button class="btn s sm" onclick="addHol('${ds}','Cuti')">Cuti</button></span>`)});
if(jcal&&!m.querySelector(".cal")){m.querySelectorAll(".dg").forEach(e=>e.style.display="none");m.insertAdjacentHTML("beforeend",`<div class="card" style="grid-column:1/-1">${calHtml()}</div>`)}}
const jd1=jadual;jadual=async function(){if(vy===null)cur();if(jcal){const ws=weeksOf(vy,vmn);await lms(ws[0],addD(ws[ws.length-1],6))}await jd1();jadV2()};
function rtab(){const V=regd(mkey()).filter(qm).sort(nsort),ws=weeksOf(vy,vmn),n0=calendarNow(),t0=new Date(n0.getFullYear(),n0.getMonth(),n0.getDate());
const wk=(s,w)=>[0,1,2,3,4,5,6].map(i=>iso(addD(w,i))).filter(ds=>got(s.id,ds));
$("#rt").innerHTML=`<table class="mx"><tr><th>Bil</th><th>Nama</th>${ws.map((w,i)=>`<th title="Minggu ${i+1}">M${i+1}<br><small>${w.getDate()}–${addD(w,6).getDate()}</small></th>`).join("")}</tr>`+V.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(s.name)}${miss(s)>=2?` <span title="Tak baca ${miss(s)} minggu berturut-turut">⚠</span>`:""}</td>${ws.map(w=>{const r=wk(s,w);return r.length?`<td class="g">✓ ${r.map(d=>+d.slice(8)).join(", ")}</td>`:exc(s,w)?'<td class="y">Cuti/Ganti</td>':addD(w,6)<t0?'<td class="r">✗</td>':"<td>–</td>"}).join("")}</tr>`).join("")+"</table>"}
const rk0=rekod;rekod=async function(){if(vy===null)cur();const cw=mon0();await lms(addD(cw,-63),addD(cw,6));await rk0();if(tab!=="rekod")return;const c=$("#v").querySelectorAll(".card")[1];if(!c||c.querySelector(".att"))return;
const w=regd(mkd(addD(cw,3))).filter(s=>miss(s)>=2);c.insertAdjacentHTML("beforeend",`<div class="att" style="margin-top:12px"><b>Perhatian (${w.length})</b><div class="mu">${w.map(s=>esc(s.name)+" ("+miss(s)+" minggu)").join(", ")||"Tiada"}</div></div>`)};
/* --- tick banyak: seret / tekan lama (8) --- */
{let pt=null,sup=false;const un=e=>{const b=e&&e.closest&&e.closest("button.ck");return b&&!b.classList.contains("on")&&/^tk\(/.test(b.getAttribute("onclick")||"")?b:null};
const hit=(x,y)=>{const b=un(document.elementFromPoint(x,y));if(b&&pt&&!pt.seen.has(b)){pt.seen.add(b);const m=b.getAttribute("onclick").match(/'([^']+)','([^']+)'/);tk0(m[1],m[2]);b.classList.add("on");b.querySelector(".bx").innerHTML='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'}};
document.addEventListener("pointerdown",e=>{if(!un(e.target))return;const x=e.clientX,y=e.clientY;pt={seen:new Set(),on:false,x,y,t:setTimeout(()=>{if(!pt)return;pt.on=true;hit(x,y);navigator.vibrate&&navigator.vibrate(12)},380)}});
document.addEventListener("pointermove",e=>{if(!pt)return;if(!pt.on&&e.pointerType==="mouse"&&e.buttons===1&&Math.hypot(e.clientX-pt.x,e.clientY-pt.y)>8){clearTimeout(pt.t);pt.on=true;hit(pt.x,pt.y)}if(pt.on&&e.pointerType==="mouse")hit(e.clientX,e.clientY)});
document.addEventListener("touchmove",e=>{if(pt&&pt.on){e.preventDefault();const t=e.touches[0];hit(t.clientX,t.clientY)}},{passive:false});
const fin=()=>{if(!pt)return;clearTimeout(pt.t);const on=pt.on;pt=null;if(on){sup=true;setTimeout(()=>sup=false,150);setTimeout(render,60)}};document.addEventListener("pointerup",fin);document.addEventListener("pointercancel",fin);
document.addEventListener("click",e=>{if(sup){e.stopPropagation();e.preventDefault()}},true)}
/* --- nota, konfeti, kemajuan (7,12,14) --- */
const ay0=ayat;ayat=function(s){ay0(s);$("#v").insertAdjacentHTML("beforeend",`<div class="card"><b>Nota hari ni</b><textarea id="nt2" rows="3" maxlength="2000" placeholder="Tajwid, kesalahan, perkara untuk diulang…" oninput="nt2()" style="margin-top:8px"></textarea><div class="mu" id="nts"></div></div>`);$("#nt2").value=(s.notes||{})[iso(calendarNow())]||""};
let ntt;function nt2(){clearTimeout(ntt);const s=stu(sel),field=$("#nt2");if(!s||!field)return;const d=iso(calendarNow()),v=field.value.trim();s.notes=s.notes||{};v?s.notes[d]=v:delete s.notes[d];save();}
const sh0=surahs;surahs=function(s){sh0(s);const ks=Object.keys(s.notes||{}).sort().reverse().slice(0,6);if(ks.length)$("#v").insertAdjacentHTML("beforeend",`<div class="card"><b>Nota terkini</b>`+ks.map(k=>`<div class="item"><div>${esc(s.notes[k])}</div><div class="mu">${k.slice(8)}/${k.slice(5,7)}</div></div>`).join("")+"</div>")};
const tp0=tp;tp=function(k){const w=tmp;tp0(k);if(tmp>0&&tmp===AC[sur-1]&&w!==tmp){confetti();toast(`Alhamdulillah, khatam surah ${SN[sur-1]}`)}};
const sv2=sv1;sv1=function(){const s=stu(sel),p=R(s,rt,sur);sv2();const d=tmp-p;if(d>0){const k=iso(calendarNow()).slice(0,7);s.mp=s.mp||{};s.mp[k]=(s.mp[k]||0)+d}};
const tk1=tk;tk=async function(sid,ds){await tk1(sid,ds);try{await lms(addD(mon0(),-182),addD(mon0(),6));const s=stu(sid),n=wst(s);for(const m of[26,12,8,4])if(n>=m){if((s.ms||0)<m){s.ms=m;save();confetti();toast(`${s.name}: ${n} minggu berturut-turut!`)}break}}catch(e){}};
function mdel(s){const r=[],d=calendarNow();for(let i=5;i>=0;i--){const k=iso(new Date(d.getFullYear(),d.getMonth()-i,1)).slice(0,7);r.push({m:k,v:(s.mp||{})[k]||0})}return r}
function chart(d){const mx=Math.max(1,...d.map(x=>x.v));return `<svg viewBox="0 0 300 110" style="width:100%;height:auto">${d.map((x,i)=>{const bh=Math.round(x.v/mx*62),bx=14+i*48;return `<rect x="${bx}" y="${84-bh}" width="30" height="${Math.max(bh,2)}" rx="8" fill="var(--ac)" opacity="${x.v?1:.25}"/><text x="${bx+15}" y="${78-bh}" text-anchor="middle" font-size="11" fill="var(--tx)">${x.v||""}</text><text x="${bx+15}" y="102" text-anchor="middle" font-size="10" fill="var(--mu)">${MN[+x.m.slice(5)-1].slice(0,3)}</text>`}).join("")}</svg>`}
async function prof(id){const s=S.students.find(x=>x.id===id);if(!s)return;await lms(addD(mon0(),-182),addD(mon0(),6));
const ss=(s.reg&&s.reg[mkey()])||[],st=wst(s),kh=Object.values(s.rec||{}).reduce((a,t)=>a+Object.keys(t).filter(n=>t[n]>=AC[n-1]).length,0),paid=(S.paid[mon]||[]).includes(id),bd=[];
if(kh)bd.push(`🏅 ${kh} surah khatam`);[4,8,12,26].forEach(n=>{if(st>=n)bd.push(`🔥 ${n} minggu berturut-turut`)});
$("#pfb").innerHTML=`<div style="display:flex;gap:14px;align-items:center"><span class="av big" style="background:${avc(s.name)}">${esc(ini(s.name))}</span><div><b style="font-size:18px">${esc(s.name)}</b><div class="mu">${s.phone?"Tel: "+esc(fmtPh(s.phone)):"Tiada no. telefon"}</div></div></div><div class="pfg"><div><b>${esc(lt(s))}</b><span>Bacaan terkini</span></div><div><b>${st} minggu</b><span>Berturut-turut baca</span></div><div><b>${kh}</b><span>Surah khatam</span></div><div><b>${paid?"Dah bayar":"Belum bayar"}</b><span>Yuran ${MN[+mon.slice(5)-1]}</span></div></div><div class="mu">Sesi ${MN[vmn]}: ${ss.map(x=>DAYS[x.day]+" "+tm(x)).join(" · ")||"belum didaftar"}</div><div style="margin:10px 0">${bd.map(x=>`<span class="tag" style="margin:2px">${x}</span>`).join("")||'<span class="mu">Belum ada lencana. Teruskan!</span>'}</div><b>Ayat baru dibaca setiap bulan</b>${chart(mdel(s))}<button class="btn" style="width:100%;margin-top:8px" onclick="$('#pf').classList.remove('on');go('bacaan','${s.id}')">Buka bacaan</button>${s.phone?`<a class="btn s" style="display:block;text-align:center;margin-top:8px" target="_blank" rel="noopener" href="https://wa.me/${s.phone}">WhatsApp</a>`:""}<button class="btn s" style="width:100%;margin-top:8px" onclick="$('#pf').classList.remove('on')">Tutup</button>`;$("#pf").classList.add("on")}
/* --- yuran: tertunggak + yuran berbeza (1,5) --- */
let nfe="",xfe="";
function snap(){if($("#n"))nn=$("#n").value;if($("#ph"))nph=$("#ph").value;if($("#fe"))nfe=$("#fe").value;const a=readS("a");if(a.length)ns=a;if($("#en"))xn=$("#en").value;if($("#eph"))xph=$("#eph").value;if($("#efe"))xfe=$("#efe").value;const e=readS("e");if(e.length)xs=e}
const pl2=pelajar;pelajar=function(){pl2();const ph=$("#ph"),ep=$("#eph"),fi=v=>`<label>Yuran sebulan (RM), kosong = kadar am</label><input id="${v[0]}" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(v[1])}">`;

$("#v").querySelectorAll('button[onclick^="unreg("]').forEach(b=>{if(b.parentElement.querySelector(".arcb"))return;b.insertAdjacentHTML("beforebegin",`<button class="btn s sm arcb" onclick="arc('${b.getAttribute("onclick").match(/'([^']+)'/)[1]}')">Arkibkan (berhenti)</button>`)});
$("#v").querySelectorAll(".item").forEach(it=>{const b=it.querySelector('button[onclick^="bg("]');if(!b)return;const s=stu(b.getAttribute("onclick").match(/'([^']+)'/)[1]);void 0})};



function arc(id){snap();$("#v").innerHTML="";stu(id).arch=true;stu(id).archivedAt=trackerModules.nowUtcIso();cd=null;save();render()}
function unarc(id){delete stu(id).arch;delete stu(id).archivedAt;save();render();openTools()}
const yd1=yd;yd=function(){yd1();const c=$("#v").querySelector(".card");if(!c)return;const V=regd(mon),p=S.paid[mon]||[],tot=V.reduce((a,s)=>a+feeOf(s),0),gt=V.filter(s=>p.includes(s.id)).reduce((a,s)=>a+feeOf(s),0),un=V.filter(s=>!p.includes(s.id));
const sp=[...c.querySelectorAll("span.mu")].find(x=>/^Kutipan/.test(x.textContent));if(sp)sp.remove();const pp=c.querySelector("p");if(pp&&tot>0)pp.insertAdjacentHTML("beforeend",` <span class="mu">Kutipan: RM ${gt.toFixed(2)} / RM ${tot.toFixed(2)}</span>`);
if(!c.querySelector("details")){const bln=`${MN[+mon.slice(5)-1]} ${mon.slice(0,4)}`;c.insertAdjacentHTML("beforeend",`<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Belum bayar bulan ni (${un.length}) ▾</summary>${un.map(s=>`<div class="item"><div class="nm">${esc(s.name)}</div>${s.phone?`<a class="btn s sm" target="_blank" rel="noopener" href="https://wa.me/${s.phone}?text=${encodeURIComponent(`Assalamualaikum. Peringatan mesra: yuran bulan ${bln} bagi ${s.name} belum diterima. Terima kasih.`)}">Peringatan</a>`:'<span class="mu">Tiada no. telefon</span>'}</div>`).join("")||'<div class="mu">Semua dah bayar.</div>'}</details>`)}};
/* --- alat: eksport, sandaran, cuti, arkib, PIN (3,4,6,9,10) --- */
const csv=r=>"\ufeff"+r.map(x=>x.map(c=>`"${String(c==null?"":c).replace(/"/g,'""')}"`).join(",")).join("\r\n");
async function dl(name,data){
  const type=name.endsWith(".csv")?"text/csv;charset=utf-8":name.endsWith(".json")?"application/json":"application/pdf";
  const url=URL.createObjectURL(new Blob([data],{type}));
  const link=document.createElement("a");link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exY(){const V=regd(mon),p=S.paid[mon]||[],at=S.paidAt||{};dl(`Yuran-${mon}.csv`,csv([["Bil","Nama","No. Telefon","Yuran (RM)","Status","Tarikh & Masa Bayar"],...V.map((s,i)=>[i+1,s.name,fmtPh(s.phone),feeOf(s)||"",p.includes(s.id)?"Dah bayar":"Belum bayar",at[mon+"|"+s.id]||""])]))}
async function exK(){const ws=weeksOf(vy,vmn);await lms(ws[0],addD(ws[ws.length-1],6));const V=regd(mkey()),ds=[];ws.forEach(w=>{for(let i=0;i<7;i++){const d=addD(w,i);if(V.some(s=>s.sessions.some(x=>x.day===d.getDay())))ds.push(d)}});
dl(`Kehadiran-${mkey()}.csv`,csv([["Bil","Nama",...ds.map(d=>`${d.getDate()} ${MN[d.getMonth()].slice(0,3)}`),"Jumlah dah baca"],...V.map((s,i)=>{let n=0;const c=ds.map(d=>{if(!s.sessions.some(x=>x.day===d.getDay()))return"";const k=iso(d),g=got(s.id,k);if(hol(k))return"Cuti";if(g){n++;return"✓ "+f12(g)}return"✗"});return[i+1,s.name,...c,n]})]))}



function closeTl(){const panel=$("#tl");if(!panel.classList.contains("on"))return;panel.classList.remove("on");panel.classList.add("qira-tools-closing");clearTimeout(toolsCloseTimer);toolsCloseTimer=setTimeout(()=>panel.classList.remove("qira-tools-closing"),300)}
function openTools(){const h=S.hol||{},ar=S.students.filter(s=>s.arch);
const accountActions=$("#owner-actions");
$("#tlb").innerHTML=`<div class="tg"><b>Eksport &amp; sandaran</b><button class="btn s sm" onclick="exY()">Yuran ${MN[+mon.slice(5)-1]} (Excel/CSV)</button><button class="btn s sm" onclick="exK()">Kehadiran ${MN[vmn]} (Excel/CSV)</button><button class="btn s sm" onclick="exportBackup()">Muat turun sandaran JSON</button><button class="btn s sm" onclick="exportRecoverySnapshot()">Muat turun salinan pemulihan</button><label for="backup-input">Pilih sandaran</label><input id="backup-input" type="file" accept=".json,application/json" onchange="previewBackup(this)"><button id="backup-restore" class="btn s sm" onclick="restoreBackup()" hidden>Gabung sandaran</button><details id="backup-replace" hidden><summary>Ganti penuh</summary><p>Data yang diganti akan disegerakkan ke peranti lain. Sejarah bayaran dikekalkan.</p><label for="backup-confirm">Taip GANTI untuk mengesahkan</label><input id="backup-confirm" autocomplete="off"><button class="btn d sm" onclick="restoreBackup(true)">Sahkan ganti penuh</button></details><div id="backup-status" class="mu" role="status"></div></div>
<div class="tg"><b>Cuti / tiada kelas</b><div class="row"><input id="class-holiday-date" type="date"><input id="class-holiday-reason" maxlength="100" placeholder="Sebab (cth. Hari Raya)"></div><button class="btn s sm" onclick="addHol($('#class-holiday-date').value,$('#class-holiday-reason').value)">Tambah cuti</button>${Object.keys(h).sort().map(d=>`<div class="item"><div>${esc(d)} <span class="mu">${esc(h[d])}</span></div><button class="btn d sm" onclick="delHol('${d}')">Buang</button></div>`).join("")}</div>
<div class="tg"><b>Arkib pelajar (${ar.length})</b>${ar.map(s=>`<div class="item"><div>${esc(s.name)}</div><button class="btn s sm" onclick="unarc('${s.id}')">Pulihkan</button></div>`).join("")||'<div class="mu">Tiada pelajar diarkibkan.</div>'}</div>
<div class="tg"><b>Kunci PIN</b><label for="device-pin-new">PIN 6 digit</label><input id="device-pin-new" type="password" inputmode="numeric" maxlength="6"><label for="device-pin-password">Kata laluan akaun QIRA</label><input id="device-pin-password" type="password" autocomplete="current-password"><button class="btn s sm" onclick="setDevicePin()">Tetapkan PIN</button> <button class="btn s sm" onclick="lockDevice()">Kunci sekarang</button><div id="device-pin-status" class="mu" role="status"></div></div>
<div class="tg"><b>Pasang di skrin utama</b><div class="mu">iPhone: butang Kongsi → Tambah ke Skrin Utama. Android (Chrome): menu ⋮ → Tambah ke skrin utama / Pasang app.</div></div><div class="mu" style="text-align:center;margin-top:8px">Versi ${VER}</div>`;const account=document.createElement("section");account.className="tg";account.innerHTML="<b>Akaun &amp; penyegerakan</b>";account.append(accountActions);$("#tlb").prepend(account);const panel=$("#tl");clearTimeout(toolsCloseTimer);panel.classList.remove("qira-tools-closing");panel.classList.add("on")}









/* ===== V3: kalendar iOS + cuti Malaysia, yuran RM100 ===== */




const mhol=ds=>holidayIndex?.publicOn(ds).map(entry=>entry.name)??[],sch=ds=>holidayIndex?.schoolOn(ds)??[];
let csel=iso(calendarNow());
function calCard(){const first=new Date(vy,vmn,1),n=new Date(vy,vmn+1,0).getDate(),off=(first.getDay()+6)%7,V=regd(mkey()),td=iso(calendarNow());if(csel.slice(0,7)!==mkey())csel=mkey()+"-01";
let g=["Isn","Sel","Rab","Kha","Jum","Sab","Ahd"].map(d=>`<b>${d}</b>`).join("")+"<span></span>".repeat(off);
for(let d=1;d<=n;d++){const dt=new Date(vy,vmn,d),ds=iso(dt),wd=dt.getDay(),a=V.some(s=>s.sessions.some(x=>x.day===wd)),ho=mhol(ds).length||hol(ds),sc=sch(ds).length;
g+=`<button class="cd${ds===td?" td":""}${ds===csel?" sl":""}${mhol(ds).length?" ph":""}${wd===0||wd===6?" we":""}" data-d="${ds}" onclick="csel='${ds}';calSel()"><span>${d}</span><em>${a?'<u class="a"></u>':""}${ho?'<u class="r"></u>':""}${sc?'<u class="g"></u>':""}${(S.mk||[]).some(r=>r.rd===ds)?'<u class="o"></u>':""}</em></button>`}
return `<div class="calh"><div><small>${vy}</small><h2>${MN[vmn]}</h2></div><div class="calr"><button class="btn s sm" onclick="vmv(-1)" aria-label="Bulan lepas">◀</button><button class="btn s sm" onclick="goToday()">Hari ini</button><button class="btn s sm" onclick="vmv(1)" aria-label="Bulan depan">▶</button></div></div><div class="cal cslide">${g}</div><div class="cag" id="cag"></div><ul class="calendar-legend mu"><li><i class="a" aria-hidden="true"></i>Ada kelas</li><li><i class="r" aria-hidden="true"></i>Cuti umum / cuti kelas</li><li><i class="g" aria-hidden="true"></i>Cuti sekolah (Kump. B)</li></ul><p class="mu">Cuti Johor 2026–2027.</p>`}
function calSel(){document.querySelectorAll(".cd").forEach(b=>b.classList.toggle("sl",b.dataset.d===csel));$("#cag").innerHTML=agenda()}
function agenda(){const d=new Date(csel+"T00:00:00"),wd=d.getDay(),V=regd(mkey()).filter(s=>s.sessions.some(x=>x.day===wd)),ho=mhol(csel),sc=sch(csel),cl=hol(csel);
let h=`<div class="agt">${DAYS[wd]}, ${d.getDate()} ${MN[d.getMonth()]} ${d.getFullYear()}</div>`;
ho.forEach(n=>h+=`<div class="ev r"><i></i>${esc(n)}<small>Cuti umum</small></div>`);sc.forEach(n=>h+=`<div class="ev g"><i></i>${esc(n)}<small>Cuti sekolah</small></div>`);
if(cl)h+=`<div class="ev r"><i></i>Cuti kelas: ${esc(cl)}<button class="btn s sm" style="margin-left:auto" onclick="delHol('${csel}')">Batal</button></div>`;
else if(ho.length)h+=`<div class="ev"><i></i>Tiada kelas?<button class="btn s sm" style="margin-left:auto" onclick="addHol('${csel}',decodeURIComponent('${encodeURIComponent(ho[0])}'))">Jadikan cuti kelas</button></div>`;
V.sort((a,b)=>(a.sessions.find(x=>x.day===wd).time||"").localeCompare(b.sessions.find(x=>x.day===wd).time||"")).forEach(s=>{const x=s.sessions.find(y=>y.day===wd);h+=`<div class="ev a"><i></i>${esc(s.name)}<small>${esc(tm(x))}${got(s.id,csel)?" ✓":""}</small></div>`});
(S.mk||[]).filter(r=>r.rd===csel).forEach(r=>{const s=S.students.find(x=>x.id===r.sid);if(s)h+=`<div class="ev o"><i></i>${esc(s.name)}<small>Ganti ${esc(tm({time:r.rt,end:r.re}))}${got(r.sid,csel)?" ✓":""}</small></div>`});if(h.indexOf('class="ev')<0)h+='<div class="mu">Tiada acara.</div>';
return h+`<button class="btn s sm" style="margin-top:6px" onclick="goWeek()">Buka minggu ni</button>`}
function goToday(){const t=calendarNow();vy=t.getFullYear();vmn=t.getMonth();const i=weeksOf(vy,vmn).findIndex(x=>iso(x)===iso(mon0()));vw=i<0?0:i;csel=iso(t);render()}
function goWeek(){const d=new Date(csel+"T00:00:00"),m=addD(d,-((d.getDay()+6)%7)),i=weeksOf(vy,vmn).findIndex(x=>iso(x)===iso(m));vw=i<0?0:i;jcal=false;render()}
{let sx=0,sy=0;document.addEventListener("touchstart",e=>{if(e.target.closest&&e.target.closest(".calwrap")){sx=e.touches[0].clientX;sy=e.touches[0].clientY}else sx=0},{passive:true});
document.addEventListener("touchend",e=>{if(!sx)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;sx=0;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){document.documentElement.style.setProperty("--sx",dx<0?"28px":"-28px");vmv(dx<0?1:-1)}},{passive:true})}
function jadV2(){const m=$("#v");if(m.dataset.t!=="jadual")return;const c=m.querySelector(".card"),ch=c&&c.querySelector(".chips");
if(ch&&!c.querySelector(".vt"))ch.insertAdjacentHTML("afterend",`<div class="chips vt" style="margin-top:10px"><button class="chip ${jcal||jgn?"":"on"}" onclick="jcal=false;jgn=false;render()">Senarai</button><button class="chip ${jcal?"on":""}" onclick="jcal=true;jgn=false;render()">Kalendar</button><button class="chip ${jgn?"on":""}" onclick="jgn=true;jcal=false;render()">Ganti${(S.mk||[]).filter(r=>!r.rd).length?" ("+(S.mk||[]).filter(r=>!r.rd).length+")":""}</button></div>`);
if(jcal&&c)c.querySelectorAll(".chips:not(.vt),.mu").forEach(e=>e.style.display="none");
m.querySelectorAll(".dg").forEach(sec=>{const b=sec.querySelector('button[onclick^="tk("],button[onclick^="ut("],button[onclick^="delHol("]');if(!b)return;const ds=[...b.getAttribute("onclick").matchAll(/'([^']+)'/g)].map(x=>x[1]).find(x=>/^\d{4}-\d\d-\d\d$/.test(x)),hd=sec.querySelector(".day");if(!ds)return;
if(hol(ds))sec.querySelector(".card").innerHTML=`<div class="item"><div><b>Cuti kelas</b> <span class="mu">${esc(hol(ds))}</span></div><button class="btn s sm" onclick="delHol('${ds}')">Batal cuti</button></div>`;
else if(!hd.querySelector(".dact"))hd.insertAdjacentHTML("beforeend",`<span class="dact"><button class="btn s sm" onclick="tickAll('${ds}')">Tick semua</button><button class="btn s sm" onclick="addHol('${ds}','Cuti')">Cuti</button></span>`);
const hn=mhol(ds);if(hn.length&&!hd.querySelector(".hn")){const a=hd.querySelector(".dact"),t=`<span class="tag bad hn">${esc(hn[0])}</span>`;a?a.insertAdjacentHTML("beforebegin",t):hd.insertAdjacentHTML("beforeend",t)}});
if(jcal&&!m.querySelector(".cal")){m.querySelectorAll(".dg").forEach(e=>e.style.display="none");m.insertAdjacentHTML("beforeend",`<div class="card calwrap" style="grid-column:1/-1">${calCard()}</div>`);calSel()}}
const jd2=jadual;jadual=async function(){if(vy===null)cur();if(jcal)await lm(mkey());await jd2()};
/* --- yuran: RM100 lalai --- */


/* ===== V4: kelas ganti (A+B) + tab Uzur Syar'ie ===== */
let jgn=false,gnr=null,gtk=null,ltz=null,uzr=null;
const absOf=(sid,ds)=>(S.mk||[]).find(r=>r.sid===sid&&r.orig===ds);
const fd=ds=>{const d=new Date(ds+"T00:00:00");return `${DAYS[d.getDay()]}, ${d.getDate()} ${MN[d.getMonth()].slice(0,3)}`};
function exc(s,w){const ss=ses4(s,w);return !!(ss&&ss.length&&ss.every(x=>{const d=iso(addD(w,(x.day+6)%7));return hol(d)||absOf(s.id,d)}))}
document.body.insertAdjacentHTML("beforeend",`<div id="gn" onclick="if(event.target===this)gnClose()"><div class="sh tls"><h3 id="gnt"></h3><div class="mu" id="gnp" style="text-align:center"></div><label>Tarikh ganti</label><input id="gnd" type="date" oninput="gnWarn()"><div class="row" style="margin-top:8px"><div><span class="mu">Mula</span><button type="button" class="tbtn" id="gns" data-v="20:00" onclick="openT(this)">8:00 PM</button></div><div><span class="mu">Tamat</span><button type="button" class="tbtn" id="gne" data-v="20:30" onclick="openT(this)">8:30 PM</button></div></div><div class="mu" id="gnw" style="margin-top:8px;min-height:1em"></div><button class="btn" style="width:100%;margin-top:10px" onclick="gnSave()">Simpan kelas ganti</button><button class="btn s" id="gnl" style="width:100%;margin-top:8px" onclick="gnLater()">Ganti kemudian</button><button class="btn s" style="width:100%;margin-top:8px" onclick="gnClose()">Tutup</button></div></div>
<div id="uz" onclick="if(event.target===this)uzClose()"><div class="sh tls"><h3 id="uzt">Tambah kisah / topik</h3><label>Tajuk</label><input id="uzi" maxlength="120" placeholder="cth. Kisah Nabi Adam a.s."><label>Jenis</label><select id="uzk"><option>Kisah Al-Quran</option><option>Sirah</option><option>Ilmu</option></select><div class="mu" style="margin-top:10px">Cadangan (tekan untuk isi):</div><div class="uzs" id="uzs"></div><button class="btn" style="width:100%;margin-top:12px" onclick="uzSave()">Simpan</button><button class="btn d" id="uzd" style="width:100%;margin-top:8px;display:none" onclick="uzDel()">Padam kisah ini</button><button class="btn s" style="width:100%;margin-top:8px" onclick="uzClose()">Tutup</button></div></div>`);
/* --- A: tak hadir -> ganti --- */
function sesOf(s,ds){const d=new Date(ds+"T00:00:00");return((s.reg&&s.reg[ds.slice(0,7)])||s.sessions||[]).find(x=>x.day===d.getDay())||{time:"20:00",end:"20:30"}}
function absent(sid,ds){const s=S.students.find(x=>x.id===sid),x=sesOf(s,ds),t=iso(calendarNow());gnr={id:null,sid,orig:ds};gnShow(s,ds,addD(new Date((ds>t?ds:t)+"T00:00:00"),1),x.time,x.end)}
function gnOpen(id){const r=S.mk.find(x=>x.id===id),s=S.students.find(x=>x.id===r.sid),x=sesOf(s,r.orig);gnr={id,sid:r.sid,orig:r.orig};gnShow(s,r.orig,r.rd?new Date(r.rd+"T00:00:00"):addD(calendarNow(),1),r.rt||x.time,r.re||x.end)}
function gnShow(s,orig,d,a,b){$("#gnt").textContent="Kelas ganti: "+s.name;$("#gnp").textContent="Tak hadir: "+fd(orig);$("#gnd").value=iso(d);[["gns",a],["gne",b]].forEach(([i,v])=>{const e=$("#"+i);e.dataset.v=v||"";e.textContent=f12(v)});gnWarn();$("#gnl").textContent=gnr.id?"Jadikan belum dijadualkan":"Ganti kemudian";$("#gn").classList.add("on")}
function gnWarn(){const d=$("#gnd").value,w=[...mhol(d),hol(d)?"Cuti kelas: "+hol(d):""].filter(Boolean);$("#gnw").textContent=w.length?"⚠ "+w.join(", "):""}
const gnClose=()=>$("#gn").classList.remove("on");
function gnSave(){const d=$("#gnd").value;if(!d){$("#gnw").textContent="Pilih tarikh ganti.";return}S.mk=S.mk||[];const rec=gnr.id&&S.mk.find(x=>x.id===gnr.id),o={rd:d,rt:$("#gns").dataset.v,re:$("#gne").dataset.v};rec?Object.assign(rec,o):S.mk.push({id:uid(),sid:gnr.sid,orig:gnr.orig,...o});save();gnClose();render();toast("Kelas ganti disimpan")}
function gnLater(){S.mk=S.mk||[];if(gnr.id){const r=S.mk.find(x=>x.id===gnr.id);r.rd=null;r.rt=r.re=""}else S.mk.push({id:uid(),sid:gnr.sid,orig:gnr.orig,rd:null,rt:"",re:""});save();gnClose();render()}
function gnUndo(id){S.mk=(S.mk||[]).filter(x=>x.id!==id);save();render()}
function gnCancel(id){const r=(S.mk||[]).find(x=>x.id===id);if(r){r.rd=null;r.rt=r.re="";save();render()}}
const tk2=tk;tk=async function(sid,ds){gtk=sid+"|"+ds;await tk2(sid,ds)};
const ckT=(sid,ds,g,pop)=>g?`<button type="button" class="ck on${pop?" pop":""}" aria-label="Batal tanda bacaan" aria-pressed="true" onclick="ut('${sid}','${ds}')"><span class="bx"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></button><div class="mu">${ts(new Date(ds+"T00:00:00"))}, ${f12(g)}</div>`:`<button class="ck" onclick="tk('${sid}','${ds}')" aria-label="Tandakan dah baca"><span class="bx"></span></button>`;
function gnItem(r){const s=S.students.find(x=>x.id===r.sid);if(!s)return"";const g=got(r.sid,r.rd),pop=gtk===r.sid+"|"+r.rd;
return `<div class="item gni" data-r="${r.id}"><div><div class="nm">${esc(s.name)}</div><div class="mu">${esc(pos(s))}</div><span class="tag abs" style="display:inline-block;margin-top:6px">Ganti · tak hadir ${fd(r.orig)}</span><br><button class="btn s sm" style="margin-top:6px" onclick="go('bacaan','${s.id}')">Buka bacaan</button> <button class="btn s sm" style="margin-top:6px" onclick="gnOpen('${r.id}')">Ubah</button></div><div style="text-align:right"><span class="tag">${esc(tm({time:r.rt,end:r.re})||"--:--")}</span><br>${ckT(r.sid,r.rd,g,pop)}</div></div>`}
async function gnDec(){const m=$("#v");if(m.dataset.t!=="jadual")return;const c=m.querySelector(".card");
m.querySelectorAll(".dg:not([data-ds])").forEach(sec=>{const mt=sec.innerHTML.match(/'(\d{4}-\d\d-\d\d)'/);if(mt)sec.dataset.ds=mt[1]});
if(jgn){for(const r of S.mk||[])if(r.rd)await lm(r.rd.slice(0,7));if(m.dataset.t!=="jadual")return;m.querySelectorAll(".dg").forEach(e=>e.style.display="none");if(c)c.querySelectorAll(".chips:not(.vt),.mu").forEach(e=>e.style.display="none");if(!m.querySelector(".gnv"))m.insertAdjacentHTML("beforeend",gnView());return}
if(jcal)return;const w0=weeksOf(vy,vmn)[vw];if(!w0)return;
m.querySelectorAll(".dg .item").forEach(it=>{const r=it.lastElementChild,b=r&&r.querySelector('button[onclick^="tk("],button[onclick^="ut("]');if(!b)return;const oc=b.getAttribute("onclick"),k=oc.match(/'([^']+)','([^']+)'/),rec=absOf(k[1],k[2]),tag=r.querySelector(".tag");
if(rec&&tag&&oc.startsWith("tk(")){it.classList.add("ab");r.innerHTML=`${tag.outerHTML}<br><span class="tag abs" style="display:inline-block;margin-top:6px">Tak hadir</span><div class="mu">${rec.rd?`Ganti: ${fd(rec.rd)}, ${esc(tm({time:rec.rt,end:rec.re}))}`:"Belum dijadualkan"}</div><button class="btn s sm" style="margin-top:4px" onclick="gnOpen('${rec.id}')">${rec.rd?"Ubah":"Jadualkan"}</button> <button class="btn d sm" style="margin-top:4px" onclick="gnUndo('${rec.id}')">Batal</button>`}
else if(!rec&&oc.startsWith("tk(")&&!r.querySelector(".abx"))b.insertAdjacentHTML("afterend",`<br><button class="btn s sm abx" style="margin-top:4px" onclick="absent('${k[1]}','${k[2]}')">Tak hadir</button>`)});
for(let i=0;i<7;i++){const ds=iso(addD(w0,i)),rs=(S.mk||[]).filter(x=>x.rd===ds&&!m.querySelector(`.gni[data-r="${x.id}"]`));if(!rs.length)continue;let sec=m.querySelector(`.dg[data-ds="${ds}"]`);
if(!sec){const d=addD(w0,i);sec=document.createElement("section");sec.className="dg";sec.dataset.ds=ds;sec.innerHTML=`<div class="day${ds===iso(calendarNow())?" today":""}">${DAYS[d.getDay()]}, ${ts(d)}</div><div class="card"></div>`;const nx=[...m.querySelectorAll(".dg")].find(e=>e.dataset.ds>ds);nx?nx.before(sec):m.append(sec)}
sec.querySelector(".card").insertAdjacentHTML("beforeend",rs.map(gnItem).join(""))}gtk=null}
function gnView(){const M=S.mk||[],t0=iso(calendarNow()),pend=M.filter(r=>!r.rd),sch=M.filter(r=>r.rd).sort((a,b)=>(a.rd+a.rt).localeCompare(b.rd+b.rt)).slice(-40),owe={};M.forEach(r=>{if(!r.rd||!got(r.sid,r.rd))owe[r.sid]=(owe[r.sid]||0)+1});
let h=`<div class="card gnv"><b>Perlu diganti (${pend.length})</b><div class="mu" style="margin-bottom:6px">Sesi tak hadir yang belum dijadualkan ganti. Baki = sesi yang belum selesai diganti.</div>`;
S.students.filter(s=>!s.arch&&pend.some(r=>r.sid===s.id)).forEach(s=>{h+=`<div class="item" style="display:block"><div class="nm">${esc(s.name)}</div><div class="mu">Baki ganti: ${owe[s.id]} sesi</div>`+pend.filter(r=>r.sid===s.id).map(r=>`<div class="item" style="padding:8px 0"><div>Tak hadir ${fd(r.orig)}</div><div><button class="btn sm" onclick="gnOpen('${r.id}')">Jadualkan</button> <button class="btn d sm" onclick="gnUndo('${r.id}')">Batal</button></div></div>`).join("")+"</div>"});
if(!pend.length)h+='<div class="mu">Tiada. Semua sesi tak hadir dah dijadualkan ganti.</div>';
h+=`</div><div class="card gnv"><b>Ganti dijadualkan (${sch.length})</b>`+(sch.map(r=>{const s=S.students.find(x=>x.id===r.sid);if(!s)return"";const g=got(r.sid,r.rd),st=g?'<span class="tag">✓ Selesai</span>':r.rd<t0?'<span class="tag bad">Belum hadir</span>':'<span class="tag abs">Akan datang</span>';
return `<div class="item"><div><div class="nm">${esc(s.name)}</div><div class="mu">${fd(r.rd)}, ${esc(tm({time:r.rt,end:r.re}))} · ganti ${fd(r.orig)}</div></div><div style="text-align:right">${st}<br><button class="btn s sm" style="margin-top:4px" onclick="gnOpen('${r.id}')">Ubah</button> <button class="btn d sm" style="margin-top:4px" onclick="gnCancel('${r.id}')">Batal ganti</button></div></div>`}).join("")||'<div class="mu">Belum ada.</div>')+"</div>";return h}
// Hias paparan selepas senarai, cuti dan kelas ganti selesai dirender.
let agendaDate = null;

function selectAgendaWeek(offset) {
  const monday = offset === 0 ? mon0() : addD(weeksOf(vy, vmn)[vw], offset * 7);
  const thursday = addD(monday, 3);
  vy = thursday.getFullYear();
  vmn = thursday.getMonth();
  vw = weeksOf(vy, vmn).findIndex(week => iso(week) === iso(monday));
  agendaDate = iso(offset === 0 ? calendarNow() : monday);
  render();
}

function decorateAgenda() {
  const main = $("#v");
  const controls = main.querySelector(":scope > .card:first-child");
  if (main.dataset.t !== "jadual" || !controls || controls.classList.contains("agenda-controls")) return;
  const monday = weeksOf(vy, vmn)[vw];
  if (!monday) return;
  const dates = Array.from({length: 7}, (_, index) => addD(monday, index));
  const today = iso(calendarNow());
  const days = new Map([...main.querySelectorAll(":scope > .dg[data-ds]")].map(day => [day.dataset.ds, day]));
  if (!dates.some(date => iso(date) === agendaDate)) {
    agendaDate = dates.some(date => iso(date) === today) ? today : iso(monday);
  }
  const dateLabel = date => `${DAYS[date.getDay()]}, ${date.getDate()} ${MN[date.getMonth()]} ${date.getFullYear()}`;
  controls.classList.add("agenda-controls");
  controls.insertAdjacentHTML("beforebegin", '<div class="agenda-heading"><h1>Jadual</h1><p></p></div>');
  const subtitle = main.querySelector(".agenda-heading p");
  if (jcal || jgn) {
    controls.classList.add("agenda-calendar-controls");
    subtitle.textContent = `${MN[vmn]} ${vy}`;
    return;
  }

  const week = document.createElement("section");
  week.className = "card agenda-week";
  week.setAttribute("aria-label", "Jadual minggu");
  week.innerHTML = `<div class="agenda-week-top"><strong>${ts(monday)} – ${ts(dates[6])}</strong>
    <div class="agenda-week-actions"><button type="button" onclick="selectAgendaWeek(-1)" aria-label="Minggu sebelumnya">‹</button>
    <button type="button" onclick="selectAgendaWeek(0)">Hari ini</button>
    <button type="button" onclick="selectAgendaWeek(1)" aria-label="Minggu seterusnya">›</button></div></div>
    <div class="agenda-dates">${dates.map(date => {
      const key = iso(date);
      const day = DAYS[date.getDay()];
      return `<button type="button" data-date="${key}" aria-label="${dateLabel(date)}" aria-pressed="false"><span>${day.slice(0,3)}</span><strong>${date.getDate()}</strong>${days.has(key) ? '<i aria-hidden="true"></i>' : ''}</button>`;
    }).join("")}</div>`;
  controls.append(week);

  const grid = document.createElement("div");
  grid.className = "agenda-grid";
  grid.innerHTML = '<section class="agenda-sessions"><div class="agenda-label card"><div class="agenda-session-heading"><h2></h2><div class="agenda-number-line"><span class="agenda-session-number"></span><span class="agenda-session-unit">sesi</span></div></div><div class="agenda-bulk"></div><div class="agenda-session-footer"><span class="agenda-session-status"></span><span class="agenda-session-date"></span></div></div><p class="card agenda-empty"></p></section><section class="agenda-summary"><h2>Ringkasan hari dipilih</h2><dl></dl></section>';
  controls.after(grid);
  const sessions = grid.querySelector(".agenda-sessions");
  days.forEach(day => sessions.append(day));
  const empty = grid.querySelector(".agenda-empty");
  const previousEmpty = [...main.children].find(node => node.classList.contains("card") && node.classList.contains("mu"));
  const emptyText = previousEmpty?.textContent || "Tiada sesi dijadualkan.";
  previousEmpty?.remove();

  sessions.querySelectorAll(".dg .item").forEach(item => {
    const name = item.querySelector(".nm");
    if (!name) return;
    item.classList.add("agenda-session");
    name.classList.add("qira-fit-name");
    name.querySelector(".av")?.remove();
    name.nextElementSibling?.classList.add("agenda-latest");
    const left=name.parentElement, right=item.lastElementChild;
    const checkbox=right.querySelector(".ck");
    if(!checkbox || item.classList.contains("ab") || item.classList.contains("gni")) return;
    const cancel=right.querySelector('button[onclick^="ut("]');
    if(cancel){
      const checked=document.createElement("button");
      checked.type="button";
      checked.className=checkbox.className;
      checked.innerHTML=checkbox.querySelector(".bx").outerHTML;
      checked.setAttribute("aria-label","Batal tanda bacaan");
      checked.setAttribute("aria-pressed","true");
      checked.setAttribute("onclick",cancel.getAttribute("onclick"));
      checkbox.replaceWith(checked);
      cancel.remove();
    }else checkbox.setAttribute("aria-pressed","false");
    const time=right.querySelector(".tag");
    if(time)left.append(time);
    item.classList.add("agenda-compact");
    left.classList.add("agenda-compact-left");
    right.classList.add("agenda-compact-right");
    item.prepend(name);

  });

  const bulk = grid.querySelector(".agenda-bulk");
  const actions = new Map([...days].map(([key, day]) => [key, day.querySelector(".dact")]));

  function showDate(key) {
    const action = actions.get(key);
    bulk.replaceChildren(...(action ? [action] : []));
    bulk.hidden = !action;
    agendaDate = key;
    const day = days.get(key);
    const date = dates.find(candidate => iso(candidate) === key);
    const cards = day ? [...day.querySelectorAll(".agenda-session")] : [];
    const completed = cards.filter(item => item.querySelector(".ck.on")).length;
    const absent = cards.filter(item => item.classList.contains("ab")).length;
    subtitle.textContent = dateLabel(date);
    grid.querySelector(".agenda-label h2").textContent = key === today ? "Sesi hari ini" : `Sesi ${DAYS[date.getDay()]}`;
        const number=grid.querySelector(".agenda-session-number");
    const count=String(cards.length).padStart(2,"0");
    if(number.textContent!==count){
      number.textContent=count;
      number.classList.remove("agenda-number-roll");void number.offsetWidth;number.classList.add("agenda-number-roll");
    }
    grid.querySelector(".agenda-session-status").textContent=cards.length?"Sesi dijadualkan":"Tiada sesi dijadualkan";
    grid.querySelector(".agenda-session-date").textContent=DAYS[date.getDay()]+", "+ts(date);
    for(const button of bulk.querySelectorAll("button")){
      if(button.dataset.iconReady)continue;
      const label=button.textContent.trim(),holiday=label==="Cuti";
      button.dataset.iconReady="1";button.setAttribute("aria-label",label);button.title=label;
      button.innerHTML=holiday?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M3 3l18 18"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 12 5 5L18 6M12 17l10-10"/></svg>';
      button.classList.toggle("agenda-holiday-icon",holiday);
    }
    grid.querySelector("dl").innerHTML = `<div><dt>Dijadualkan</dt><dd>${cards.length}</dd></div>
      <div><dt>Dah baca</dt><dd>${completed}</dd></div>
      <div><dt>Tak hadir</dt><dd>${absent}</dd></div>
      <div><dt>Belum ditanda</dt><dd>${cards.length-completed-absent}</dd></div>`;
    empty.textContent = emptyText;
    empty.hidden = Boolean(day);
    days.forEach((section, dayKey) => { section.hidden = dayKey !== key });
    week.querySelectorAll("[data-date]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.date === key)));
  }
  week.addEventListener("click", event => {
    const button = event.target.closest("[data-date]");
    if (button) showDate(button.dataset.date);
  });
  showDate(agendaDate);
}

const jd4=jadual;jadual=async function(){await jd4();await gnDec();decorateAgenda()};
/* --- tab Uzur Syar'ie --- */
IC.uzur='<path d="M6 4h11a1 1 0 011 1v14a1 1 0 01-1 1H6z"/><path d="M6 4v16M10 8h5M10 12h5"/>';
const UZS=[["Kisah Nabi Adam a.s.","Kisah Al-Quran"],["Kisah Nabi Nuh a.s.","Kisah Al-Quran"],["Kisah Nabi Ibrahim a.s.","Kisah Al-Quran"],["Kisah Nabi Yusuf a.s.","Kisah Al-Quran"],["Kisah Nabi Musa a.s.","Kisah Al-Quran"],["Kisah Ashabul Kahfi","Kisah Al-Quran"],["Kelahiran Nabi Muhammad SAW","Sirah"],["Peristiwa Hijrah","Sirah"]];
function uzur(){const V=regd(mkey()).filter(qm).sort(nsort),U=S.uz||[],C=S.uzc||{};
const hd=U.length?U.map(u=>`<th class="uzh"><div>${esc(u.t)}</div><small>${esc(u.k)}</small><button class="uze" onclick="uzOpen('${u.id}')" aria-label="Edit">✎</button></th>`).join(""):'<th class="uzh mu">Belum ada kisah / topik</th>';
$("#v").innerHTML=`<div class="card">${mnav()}<div class="mu" style="margin:8px 0">Pelajar yang uzur syar'ie diganti dengan ilmu atau sirah. Tekan kotak untuk tanda dah diajar (tekan lagi untuk batal).</div><div class="row"><input value="${esc(q)}" oninput="q=this.value;uzur()" placeholder="Cari nama…"><button class="btn sm" style="flex:0 0 auto" onclick="uzOpen()">+ Tambah kisah</button></div></div><div class="card" style="padding:0"><div class="sc"><table class="mx uz"><thead><tr><th rowspan="2">Bil</th><th rowspan="2">Nama</th><th colspan="${Math.max(U.length,1)}">Inti Pati</th></tr><tr>${hd}</tr></thead><tbody>`+V.map((s,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(s.name)}</td>${(U.length?U:[null]).map(u=>{if(!u)return"<td></td>";const d=(C[s.id]||{})[u.id];return d?`<td class="uzc"><button class="ck on${ltz===s.id+"|"+u.id?" pop":""}" onclick="uzTog('${s.id}','${u.id}')"><span class="bx"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></button><div class="mu" style="font-size:10px">${d.slice(8)}/${d.slice(5,7)}</div></td>`:`<td class="uzc"><button class="ck" onclick="uzTog('${s.id}','${u.id}')" aria-label="Tandakan dah diajar"><span class="bx"></span></button></td>`}).join("")}</tr>`).join("")+"</tbody></table></div></div>";ltz=null}
function uzTog(sid,id){const c=S.uzc=S.uzc||{},o=c[sid]=c[sid]||{};if(o[id])delete o[id];else{o[id]=iso(calendarNow());ltz=sid+"|"+id}save();uzur()}
function uzOpen(id){uzr=id||null;const u=id&&(S.uz||[]).find(x=>x.id===id);$("#uzt").textContent=u?"Edit kisah / topik":"Tambah kisah / topik";$("#uzi").value=u?u.t:"";$("#uzk").value=u?u.k:"Kisah Al-Quran";$("#uzd").style.display=u?"block":"none";$("#uzd").textContent="Padam kisah ini";$("#uzs").innerHTML=u?"":UZS.map((x,i)=>`<button class="chip" onclick="uzFill(${i})">${esc(x[0])}</button>`).join("");$("#uz").classList.add("on")}
function uzFill(i){$("#uzi").value=UZS[i][0];$("#uzk").value=UZS[i][1]}
const uzClose=()=>$("#uz").classList.remove("on");
function uzSave(){const t=$("#uzi").value.trim();if(!t)return;const U=S.uz=S.uz||[],u=uzr&&U.find(x=>x.id===uzr);u?(u.t=t,u.k=$("#uzk").value):U.push({id:uid(),t,k:$("#uzk").value});save();uzClose();uzur()}
function uzDel(){const b=$("#uzd");if(b.dataset.s!==uzr){b.dataset.s=uzr;b.textContent="Pasti? Tekan lagi untuk padam";return}S.uz=S.uz.filter(x=>x.id!==uzr);Object.values(S.uzc||{}).forEach(o=>delete o[uzr]);b.dataset.s="";save();uzClose();uzur()}
window.uzur=keep(window.uzur);
function render(){mig();tabs();const n=regd(mkd(calendarNow())),td=calendarNow().getDay();$("#sum").textContent=`${n.length} pelajar bulan ini · ${n.filter(s=>s.sessions.some(x=>x.day==td)).length} ada kelas hari ini`;({jadual,bacaan,pelajar,rekod,yuran,uzur})[tab]()}
function tabs(){const nav=$("#nav"),ks=[["jadual","Jadual"],["bacaan","Bacaan"],["pelajar","Pelajar"],["rekod","Rekod"],["yuran","Yuran"],["uzur","Uzur Syar'ie"]];
if(!nav.dataset.b){nav.dataset.b=1;nav.innerHTML='<div class="hl"></div>'+ks.map(([k,n])=>`<button data-k="${k}" aria-label="${n}" title="${n}" onclick="go('${k}')"><svg viewBox="0 0 24 24">${IC[k]}</svg><span>${n}</span></button>`).join("")}
nav.style.setProperty("--n",ks.length);$("#v").dataset.t=tab==="bacaan"?(stu(sel)?(sur?"ayat":"surahs"):"bacaan"):tab;
const i=ks.findIndex(x=>x[0]===tab),p=nav.dataset.i;nav.style.setProperty("--i",i);
nav.querySelectorAll("button").forEach(b=>{const on=b.dataset.k===tab;b.classList.toggle("on",on);on?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current")});
if(p!==undefined&&+p!==i){nav.classList.remove("mv","min");void nav.offsetWidth;nav.classList.add("mv");clearTimeout(nav._t);nav._t=setTimeout(()=>nav.classList.remove("mv"),460)}nav.dataset.i=i}
["bacaan","pelajar","yuran"].forEach(k=>window[k]=keep(window[k]));
addEventListener("error",e=>stat("⚠ Ralat: "+e.message));addEventListener("unhandledrejection",e=>stat("⚠ Ralat: "+(e.reason&&e.reason.message||e.reason)));
init();


const renderStudentDirectory = pelajar;
let studentFormOpen = false;
pelajar = function () {
  renderStudentDirectory();
  const view = $("#v");
  const name = view.querySelector("#n");
  if (!name) return;
  const form = name.closest(".card");
  const search = view.querySelector('input[placeholder^="Cari nama"]');
  if (!search) return;
  const directory = search.closest(".card");
  directory.classList.add("student-directory");
  form.id = "student-registration";
  form.hidden = !studentFormOpen;
  const heading = document.createElement("div");
  heading.className = "student-heading";
  heading.innerHTML = '<h1>Pelajar</h1><button type="button" class="btn" aria-controls="student-registration">+ Daftar pelajar</button>';
  view.prepend(heading);
  const toggle = heading.querySelector("button");
  toggle.setAttribute("aria-expanded", String(studentFormOpen));
  toggle.onclick = () => {
    studentFormOpen = !studentFormOpen;
    form.hidden = !studentFormOpen;
    toggle.setAttribute("aria-expanded", String(studentFormOpen));
    if (studentFormOpen) name.focus();
  };
  search.type = "search";
  search.setAttribute("aria-label", "Cari nama pelajar");
};

const renderReadingDetail = bacaan;
bacaan = keep(function () {
  if (stu(sel)) return renderReadingDetail();
  const students = regd(mkey()).filter(qm).sort(nsort);
  const cards = students.map(student => {
    const latest = lat(student);
    const open = `go('bacaan','${student.id}')`;
    return `<article class="reading-card">
      <button type="button" class="reading-student" onclick="${open}">
        <span><strong class="qira-fit-name">${esc(student.name)}</strong><small>${esc(lt(student))}</small></span>
      </button>
      ${latest ? `<button type="button" class="btn s sm qira-surah-primary" onclick="${open}" aria-label="Pilih surah untuk ${esc(student.name)}">Surah</button>` : ""}
    </article>`;
  }).join("");
  $("#v").innerHTML = `<h1 class="reading-title">Bacaan</h1>
    <div class="card">${mnav()}</div>
    <input type="search" aria-label="Cari nama pelajar" placeholder="Cari nama pelajar" value="${esc(q)}" oninput="q=this.value;bacaan()">
    <div class="reading-list">${cards || '<p class="mu">Tiada pelajar sepadan.</p>'}</div>`;
});

const renderMonthlyRecords = rtab;
let recordsWeekOffset = null;
rtab = function () {
  renderMonthlyRecords();
  const target = $("#rt");
  const weeks = weeksOf(vy, vmn);
  const current = weeks.findIndex(week => iso(week) === iso(mon0()));
  const weekIndex = Math.min(recordsWeekOffset ?? Math.max(0, current), weeks.length - 1);
  const monday = weeks[weekIndex];
  const students = regd(mkey()).filter(qm).sort(nsort);
  const totals = [0, 0, 0];
  const cards = students.map(student => {
    const dates = new Set(student.sessions.map(session => (session.day + 6) % 7));
    for (let i = 0; i < 7; i++) {
      const date = iso(addD(monday, i));
      if (got(student.id, date) || (S.mk || []).some(makeup => makeup.sid === student.id && makeup.rd === date)) dates.add(i);
    }
    const sessions = [...dates].sort((a, b) => a - b).map(offset => {
      const date = addD(monday, offset);
      const key = iso(date);
      let status = 2;
      let label = "Belum ditanda";
      if (got(student.id, key)) { status = 0; label = "Dah baca"; }
      else if (hol(key)) { status = 3; label = "Cuti"; }
      else if (absOf(student.id, key)) { status = 1; label = "Tak hadir"; }
      if (status < 3) totals[status]++;
      return `<li><span>${DAYS[date.getDay()]} · ${ts(date)}</span><strong data-status="${status}">${label}</strong></li>`;
    }).join("");
    return sessions ? `<article class="records-student"><h2 class="qira-fit-name">${esc(student.name)}</h2><ul>${sessions}</ul></article>` : "";
  }).join("");
  target.style.overflow = "visible";
  const monthly = document.createElement("details");
  monthly.className = "records-monthly";
  monthly.innerHTML = "<summary>Lihat rekod sebulan</summary>";
  const table = target.querySelector("table");
  if (table) monthly.append(table);
  target.innerHTML = `<div class="records-week">
    <label for="records-week">Minggu</label>
    <select id="records-week">${weeks.map((week, i) => `<option value="${i}" ${i === weekIndex ? "selected" : ""}>${ts(week)} – ${ts(addD(week, 6))}</option>`).join("")}</select>
    </div><dl class="records-totals">${["Dah baca", "Tak hadir", "Belum ditanda"].map((label,i) => `<div><dt>${label}</dt><dd>${totals[i]}</dd></div>`).join("")}</dl>
    <div class="records-list">${cards || '<p class="mu">Tiada sesi sepadan untuk minggu ini.</p>'}</div>`;
  target.append(monthly);
  $("#records-week").onchange = event => {
    recordsWeekOffset = Number(event.target.value);
    rtab();
    $("#records-week").focus();
  };
};

const renderRecordsView = rekod;
rekod = async function () {
  await renderRecordsView();
  if (tab !== "rekod") return;
  const view = $("#v");
  if (!view.querySelector(".records-title")) view.insertAdjacentHTML("afterbegin", '<h1 class="records-title">Rekod</h1>');
  const search = view.querySelector('input[placeholder^="Cari nama"]');
  if (search) {
    search.type = "search";
    search.placeholder = "Cari nama pelajar";
    search.setAttribute("aria-label", "Cari nama pelajar");
    search.parentElement.querySelector(".mu")?.remove();
  }
  const notice = view.querySelector(".att")?.parentElement;
  if (notice && !notice.closest("details")) {
    const details = document.createElement("details");
    details.className = "records-attention";
    details.innerHTML = "<summary>Perhatian minggu ini</summary>";
    notice.before(details);
    details.append(notice);
  }
};

const renderFeeControls = yuran;
yuran = keep(function () {
  renderFeeControls();
  const view = $("#v");
  const month = view.querySelector('input[type="month"]');
  if (!month) return;
  const controls = month.closest(".card");
  const paid = new Set(S.paid[mon] || []);
  const students = regd(mon);
  const collected = students.filter(student => paid.has(student.id)).length * 100;
  const balance = students.length * 100 - collected;
  controls.classList.add("fees-controls");
  controls.insertAdjacentHTML("beforebegin", '<h1 class="reading-title">Yuran</h1>');
  controls.querySelector("p").outerHTML = `<section class="fees-summary" aria-label="Ringkasan kutipan">
    <span>Jumlah dikutip</span><strong>RM ${collected.toFixed(2)}</strong>
    <div><span>Baki belum bayar</span><b>RM ${balance.toFixed(2)}</b></div>
  </section>`;
  const search = controls.querySelector('input[placeholder^="Cari nama"]');
  search.type = "search";
  search.setAttribute("aria-label", "Cari nama pelajar");
  search.placeholder = "Cari nama pelajar";
  controls.querySelector("select").setAttribute("aria-label", "Status bayaran");
  month.setAttribute("aria-label", "Bulan yuran");
  const monthDisplay = document.createElement("span");
  monthDisplay.className = "fees-month-display";
  monthDisplay.setAttribute("aria-hidden", "true");
  monthDisplay.textContent = MN[Number(mon.slice(5)) - 1] + " " + mon.slice(0, 4);
  const monthFrame = document.createElement("div");
  monthFrame.className = "fees-month-frame";
  month.before(monthFrame);
  monthFrame.append(monthDisplay, month);
  const listing = controls.nextElementSibling;
  listing.classList.add("fees-list");
  for (const item of listing.querySelectorAll(".item")) {
    const name = item.querySelector(".nm");
    if (!name) continue;
    const status = item.querySelector(".ck.on") ? "Dah bayar" : "Belum bayar";
    name.insertAdjacentHTML("beforeend", `<small>RM 100.00 · ${status}</small>`);
  }
  if (!listing.children.length) listing.innerHTML = '<p class="mu">Tiada pelajar sepadan.</p>';
});

let uzStudentId = null;
uzur = function () {
  const students = S.students.filter(entry => !entry.arch && Object.keys(entry.reg || {}).length).sort(nsort);
  const student = students.find(entry => entry.id === uzStudentId) || students[0];
  const topics = S.uz || [];
  const progress = student ? S.uzc?.[student.id] || {} : {};
  const completed = topics.filter(topic => progress[topic.id]).length;
  $("#v").innerHTML = `<h1 class="reading-title">Uzur Syar’ie</h1>
    <div class="card">
      <label id="uz-student-label">Pelajar</label>
      <div class="uz-picker">
        <button type="button" id="uz-student" aria-labelledby="uz-student-label uz-selected-name" aria-expanded="false" aria-controls="uz-student-options" ${student?"":"disabled"}><span id="uz-selected-name">${esc(student?.name||"Tiada pelajar berdaftar")}</span><span aria-hidden="true">⌄</span></button>
        <div id="uz-student-options" class="uz-options" hidden>${students.map(entry=>`<button type="button" data-uz-student="${esc(entry.id)}" aria-pressed="${entry===student}">${esc(entry.name)}</button>`).join("")}</div>
      </div>
    </div>
    ${student ? `<p class="uz-progress" role="status"><strong>${completed} / ${topics.length}</strong> topik selesai</p>` : ""}
    <div class="uz-heading"><h2>Kisah &amp; topik</h2><button class="btn sm" onclick="uzOpen()">+ Tambah topik</button></div>
    <div class="uz-list">${topics.map(topic => {
      const date = progress[topic.id];
      return `<article class="uz-topic">
<div class="uz-topic-details"><h3><button type="button" class="uz-topic-title" onclick="uzOpen('${topic.id}')" aria-label="Edit ${esc(topic.t)}">${esc(topic.t)}</button></h3>
<p>${esc(topic.k)}${date ? ` · <span class="uz-date">${esc(date.slice(8)+"/"+date.slice(5,7))}</span>` : ""}</p></div>
${student ? `<button type="button" class="ck uz-check ${date ? "on" : ""}${ltz===student.id+"|"+topic.id?" pop":""}" data-uz-topic="${esc(topic.id)}" aria-label="Tanda selesai ${esc(topic.t)}" aria-pressed="${Boolean(date)}"><span class="bx">${date ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ""}</span></button>` : ""}
</article>`;
    }).join("") || '<p class="mu">Belum ada kisah atau topik.</p>'}</div>`;
  const picker=$("#uz-student"), options=$("#uz-student-options");
  picker.onclick=()=>{
    options.hidden=!options.hidden;
    picker.setAttribute("aria-expanded",String(!options.hidden));
  };
  for(const option of options.querySelectorAll("[data-uz-student]")){
    option.onclick=()=>{
      options.hidden=true;
      picker.setAttribute("aria-expanded","false");
      uzStudentId=option.dataset.uzStudent;
      uzur();
    };
  }

  for (const button of $("#v").querySelectorAll("[data-uz-topic]")) {
    button.onclick = () => {
      const topicId = button.dataset.uzTopic;
      uzTog(student.id, topicId);
      $("#v").querySelector(`[data-uz-topic="${CSS.escape(topicId)}"]`)?.focus();
    };
  }
  ltz = null;
};


function styleReadingDetail(kind) {
  const view = $("#v");
  view.dataset.readingDetail = kind;
  const grid = view.querySelector(kind === "surah" ? ".gr" : ".ag");
  if (!grid) return;
  grid.classList.add("reading-detail-grid");
  for (const cell of [...grid.children]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = cell.className;
    button.innerHTML = cell.innerHTML;
    button.setAttribute("onclick", cell.getAttribute("onclick"));
    cell.replaceWith(button);
  }
  if (kind === "ayat") return;
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Cari nama atau nombor surah";
  search.setAttribute("aria-label", search.placeholder);
  search.oninput = () => {
    const term = search.value.trim().toLowerCase();
    [...grid.children].forEach((button, index) => {
      button.hidden = !SN[index].toLowerCase().includes(term) && String(index + 1) !== term;
    });
  };
  grid.before(search);
}

const showReadingSurahs = surahs;
surahs = function (student) {
  showReadingSurahs(student);
  styleReadingDetail("surah");
};

const showReadingAyat = ayat;
ayat = function (student) {
  showReadingAyat(student);
  styleReadingDetail("ayat");
};

function arrangeStudentCard(item) {
  const name = item.querySelector(".nm");
  if (!name) return;
  const text = [...name.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  if (!text) return;
  const label = document.createElement("span");
  label.className = "qira-card-name qira-fit-name";
  label.textContent = text.textContent.trim();
  label.title = label.textContent;
  text.replaceWith(label);
  for (const detail of [...name.querySelectorAll(":scope > .mu, :scope > small")]) {
    detail.classList.add("qira-card-meta");
    name.after(detail);
  }
  const actions = item.lastElementChild;
  if (!actions.contains(name)) actions.classList.add("qira-card-actions");
}

const renderStudentCardsLayout = pelajar;
pelajar = function () {
  renderStudentCardsLayout();
  for(const item of $("#v").querySelectorAll(".student-directory > .item")){
    arrangeStudentCard(item);
    compactStudentRow(item);
  }

};

const renderFeeCardsLayout = yuran;
yuran = function () {
  renderFeeCardsLayout();
  for(const item of $("#v").querySelectorAll(".fees-list > .item")){
    arrangeStudentCard(item);
    compactFeeRow(item);
  }

};


function readingHighlight(student) {
  const latest = lat(student);
  const text = latest ? SN[latest.surah - 1] + " · Ayat " + latest.ayah : "Belum ada tanda";
  return `<div class="qira-reading-highlight">Terkini: <strong>${esc(text)}</strong></div>`;
}


/* Maintain a single line for names across changing viewport widths. */
function fitStudentNames(){
  document.querySelectorAll("#v .qira-fit-name").forEach(name=>{
    if(!name.clientWidth)return;
    name.style.fontSize="";
    const natural=parseFloat(getComputedStyle(name).fontSize);
    if(name.scrollWidth>name.clientWidth){
      name.style.fontSize=Math.max(10,natural*name.clientWidth/name.scrollWidth)+"px";
    }
    name.title=name.textContent.trim();
  });
}
let nameFrame;
function scheduleNameFit(){
  cancelAnimationFrame(nameFrame);
  nameFrame=requestAnimationFrame(fitStudentNames);
}
new MutationObserver(scheduleNameFit).observe($("#v"),{childList:true,subtree:true});
addEventListener("resize",scheduleNameFit);
document.fonts?.ready.then(scheduleNameFit);

/* Close the keyboard on intentional scrolling or tapping away from text fields. */
const textField=element=>element?.matches?.('textarea,input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="hidden"]):not([type="date"]):not([type="month"]):not([type="time"])');
let touchStartY=null, keyboardBaseline=window.visualViewport?.height||innerHeight;
function updateKeyboard(){
  const viewport=window.visualViewport;
  const height=viewport?.height||innerHeight;
  const focused=textField(document.activeElement);
  if(!focused)keyboardBaseline=Math.max(height,innerHeight);
  const keyboardOpen=focused && (matchMedia("(pointer:coarse)").matches || keyboardBaseline-height>100);
  document.body.classList.toggle("qira-keyboard-open",keyboardOpen);
}
document.addEventListener("focusin",updateKeyboard);
document.addEventListener("focusout",()=>setTimeout(updateKeyboard,0));
window.visualViewport?.addEventListener("resize",updateKeyboard);
window.addEventListener("resize",updateKeyboard);
document.addEventListener("touchstart",event=>{
  touchStartY=event.touches[0]?.clientY??null;
},{passive:true});
document.addEventListener("touchmove",event=>{
  if(touchStartY===null||!textField(document.activeElement)||event.target.closest("input,textarea"))return;
  if(Math.abs(event.touches[0].clientY-touchStartY)>18){
    document.activeElement.blur();
    touchStartY=null;
  }
},{passive:true});
document.addEventListener("pointerdown",event=>{
  if(textField(document.activeElement)&&!event.target.closest("input,textarea,select,label,[contenteditable]"))document.activeElement.blur();
},true);


/* Student and payment details use one accessible, reversible modal. */
const listDialog=document.createElement("dialog");
listDialog.className="qira-list-dialog";
listDialog.setAttribute("aria-labelledby","qira-list-title");
document.body.append(listDialog);
let listDialogKind="";
function closeListDialog(){
  if(listDialog.open)listDialog.close();
  listDialogKind="";
}
function dismissListDialog(){
  const reset=listDialogKind==="student" && cd!==null;
  closeListDialog();
  if(reset){cd=null;pelajar()}
}
listDialog.addEventListener("cancel",event=>{event.preventDefault();dismissListDialog()});
listDialog.addEventListener("click",event=>{if(event.target===listDialog)dismissListDialog()});
function openListDialog(title,body,kind){
  document.activeElement?.blur();
  listDialogKind=kind;
  listDialog.innerHTML='<section class="qira-list-dialog-content"><div class="qira-dialog-heading"><h2 id="qira-list-title"></h2><button type="button" class="qira-dialog-close" aria-label="Tutup">×</button></div><div class="qira-dialog-body"></div></section>';
  listDialog.querySelector("h2").textContent=title;
  listDialog.querySelector(".qira-dialog-close").onclick=dismissListDialog;
  listDialog.querySelector(".qira-dialog-body").append(body);
  if(!listDialog.open)listDialog.showModal();
}
function rowNameButton(name,action,arrow=false){
  const button=document.createElement("button");
  button.type="button";
  button.className="qira-list-name";
  const label=document.createElement("span");
  label.className="qira-fit-name";
  label.textContent=name;
  button.append(label);
  if(arrow){
    const chevron=document.createElement("span");
    chevron.className="qira-list-chevron";
    chevron.setAttribute("aria-hidden","true");
    chevron.textContent="›";
    button.append(chevron);
  }
  button.onclick=action;
  return button;
}
function compactStudentRow(item){
  const name=item.querySelector(".qira-card-name");
  if(!name)return; // An active editing form must remain available.
  const title=name.textContent;
  const body=document.createElement("div");
  body.className="qira-student-info";
  const details=item.firstElementChild.cloneNode(true);
  details.querySelector(".nm")?.remove();
  body.append(details);
  const actions=item.lastElementChild.cloneNode(true);
  actions.classList.add("qira-dialog-actions");
  actions.querySelectorAll("button").forEach(button=>{
    button.addEventListener("click",closeListDialog,true);
  });
  body.append(actions);
  const open=()=>openListDialog(title,body,"student");
  const confirming=Boolean(item.querySelector('button[onclick^="unreg("]'));
  item.classList.add("qira-compact-row");
  item.replaceChildren(rowNameButton(title,open,true));
  if(confirming)open();
}
function feeDetails(student,month,paid){
  const body=document.createElement("div");
  const monthName=MN[+month.slice(5)-1]+" "+month.slice(0,4);
  const timestamp=(S.paidAt||{})[month+"|"+student.id];
  const info=document.createElement("dl");
  info.className="qira-fee-info";
  info.innerHTML=`<div><dt>Bulan yuran</dt><dd>${esc(monthName)}</dd></div><div><dt>Jumlah yuran</dt><dd>RM ${feeOf(student).toFixed(2)}</dd></div><div><dt>Status</dt><dd class="${paid?"qira-paid-status":""}">${paid?"Dah bayar":"Belum bayar"}</dd></div>${paid&&timestamp?`<div><dt>Tarikh bayaran</dt><dd>${esc(fmtAt(timestamp))}</dd></div>`:""}`;
  body.append(info);
  if(paid){
    const actions=document.createElement("div");
    actions.className="qira-dialog-actions";
    actions.innerHTML='<button type="button" class="btn s sm">Resit</button><button type="button" class="btn s sm">Batal</button>';
    actions.children[0].onclick=()=>rcpt(student.id);
    actions.children[1].onclick=()=>confirmFeeCancellation(student,month);
    body.append(actions);
  }
  openListDialog(student.name,body,"fee");
}
function confirmFeeCancellation(student,month){
  const body=document.createElement("div");
  body.innerHTML='<p class="qira-confirm-copy">Batalkan bayaran pelajar ini?</p><p class="mu"></p><div class="qira-dialog-actions"><button type="button" class="btn s sm">Kembali</button><button type="button" class="btn d sm">Ya, batalkan</button></div>';
  body.querySelector(".mu").textContent=student.name+" · "+MN[+month.slice(5)-1]+" "+month.slice(0,4);
  const buttons=body.querySelectorAll("button");
  buttons[0].onclick=()=>feeDetails(student,month,true);
  buttons[1].onclick=()=>{
    closeListDialog();
    if(mon===month && (S.paid[month]||[]).includes(student.id))pay(student.id);
  };
  openListDialog("Pengesahan pembatalan",body,"fee");
}
function compactFeeRow(item){
  const name=item.querySelector(".qira-card-name");
  const mark=item.querySelector(".ck");
  const control=item.querySelector('button[onclick^="pay("]');
  if(!name||!mark||!control)return;
  const id=control.getAttribute("onclick").match(/'([^']+)'/)?.[1];
  const student=stu(id),month=mon;
  if(!student)return;
  const paid=mark.classList.contains("on");
  const checkbox=document.createElement("button");
  checkbox.type="button";
  checkbox.className=mark.className;
  checkbox.innerHTML=mark.innerHTML;
  checkbox.setAttribute("aria-label",(paid?"Batalkan bayaran ":"Tandakan bayaran ")+student.name);
  checkbox.setAttribute("aria-pressed",String(paid));
  checkbox.onclick=()=>paid?confirmFeeCancellation(student,month):pay(id);
  item.classList.add("qira-compact-row","qira-fee-row");
  item.replaceChildren(rowNameButton(student.name,()=>feeDetails(student,month,paid)),checkbox);
}
function closeUzPicker(event){
  const options=$("#uz-student-options");
  if(!options||options.hidden)return;
  if(event.type==="keydown"&&event.key!=="Escape")return;
  if(event.type==="pointerdown"&&event.target.closest(".uz-picker"))return;
  options.hidden=true;
  $("#uz-student").setAttribute("aria-expanded","false");
}
document.addEventListener("pointerdown",closeUzPicker);
document.addEventListener("keydown",closeUzPicker);

/* Settings sheet: dismiss on backdrop tap or gesture, keep native page scrolling. */
let toolsCloseTimer;
const toolsPanel=$("#tl");
let toolsTouch=null;
toolsPanel.addEventListener("touchstart",event=>{
  toolsTouch=event.target===toolsPanel?event.touches[0].clientY:null;
},{passive:true});
toolsPanel.addEventListener("touchmove",event=>{
  if(toolsTouch!==null && Math.abs(event.touches[0].clientY-toolsTouch)>8){toolsTouch=null;closeTl()}
},{passive:true});
toolsPanel.addEventListener("touchend",()=>{toolsTouch=null},{passive:true});
toolsPanel.addEventListener("touchcancel",()=>{toolsTouch=null},{passive:true});
toolsPanel.addEventListener("wheel",event=>{if(event.target===toolsPanel)closeTl()},{passive:true});
window.addEventListener("scroll",()=>{if(toolsPanel.classList.contains("on"))closeTl()},{passive:true});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&toolsPanel.classList.contains("on"))closeTl()});
/* Desktop presentation only. Reuse existing data and actions, never duplicate writes. */
const qiraDesktop=matchMedia("(min-width: 900px)");
let desktopStudentName=null,desktopReadingQuery="";
function desktopSection(cls){const e=document.createElement("section");e.className=cls;return e}
function desktopReadingLayout(){
  if(!qiraDesktop.matches)return;
  const view=$("#v"),student=stu(sel);
  if(!student||view.querySelector(".desktop-reading"))return;
  const detail=desktopSection("desktop-pane desktop-reading-detail");
  detail.append(...view.childNodes); 
  const grid=detail.querySelector(".gr");
  if(grid){
    const head=desktopSection("desktop-surah-head");head.innerHTML="<span>Surah</span><span>Jumlah ayat</span><span>Bacaan (ayat)</span><span>Status</span>";grid.before(head);
    [...grid.children].forEach((button,i)=>{
      const v=R(student,rt,i+1),done=v>=AC[i];
      button.innerHTML="<span>"+esc((i+1)+". "+SN[i])+"</span><span>"+AC[i]+"</span><span>"+v+" / "+AC[i]+"</span><span class=desktop-surah-status>"+(done?"Selesai":v?"Sedang dibaca":"Belum mula")+"</span>";
    });
  }
  const roster=desktopSection("desktop-pane desktop-roster");
  const heading=document.createElement("h1");heading.textContent="Bacaan";
  const month=document.createElement("div");month.className="desktop-month";month.innerHTML=mnav();
  const search=document.createElement("input");search.type="search";search.placeholder="Cari nama pelajar";search.setAttribute("aria-label",search.placeholder);search.value=desktopReadingQuery;
  const list=desktopSection("desktop-name-list");
  for(const entry of regd(mkey()).sort(nsort)){
    const button=rowNameButton(entry.name,()=>{sel=entry.id;sur=null;render()},true);
    button.classList.toggle("selected",entry.id===student.id);button.setAttribute("aria-pressed",String(entry.id===student.id));
    list.append(button);
  }
  function filter(){desktopReadingQuery=search.value;for(const b of list.children)b.hidden=!b.textContent.toLowerCase().includes(search.value.toLowerCase())}
  search.oninput=filter;filter();roster.append(month,search,list);
  const split=desktopSection("desktop-split desktop-reading");split.append(roster,detail);view.append(heading,split);
}
const desktopOriginalSurahs=surahs,desktopOriginalAyat=ayat,desktopOriginalBacaan=bacaan;
surahs=function(student){desktopOriginalSurahs(student);desktopReadingLayout()};
ayat=function(student){desktopOriginalAyat(student);desktopReadingLayout()};
bacaan=function(){
  if(qiraDesktop.matches){const registered=regd(mkey()).sort(nsort);if(!registered.some(s=>s.id===sel)){sel=registered[0]?.id||null;sur=null;tabs()}}
  desktopOriginalBacaan();
};
const desktopOriginalDialog=openListDialog;
openListDialog=function(title,body,kind){
  const pane=$("#v .desktop-student-detail");
  if(qiraDesktop.matches&&kind==="student"&&pane&&!body.querySelector('button[onclick^="unreg("]')){
    desktopStudentName=title;
    const h=document.createElement("h2");h.textContent=title;
    pane.replaceChildren(h,body);
    for(const b of $("#v").querySelectorAll(".student-directory .qira-list-name")){const selected=b.querySelector("span")?.textContent===title;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected))}
    return;
  }
  desktopOriginalDialog(title,body,kind);
};
const desktopOriginalPelajar=pelajar;
pelajar=function(){
  desktopOriginalPelajar();
  if(!qiraDesktop.matches)return;
  const directory=$("#v .student-directory");if(!directory)return;
  const split=desktopSection("desktop-split desktop-students"),pane=desktopSection("desktop-pane desktop-student-detail");
  directory.before(split);split.append(directory,pane);
  const names=[...directory.querySelectorAll(".qira-list-name")];
  const selected=names.find(b=>b.querySelector("span")?.textContent===desktopStudentName)||names[0];
  if(selected)selected.click();else pane.textContent="Tiada pelajar dipilih.";
};
const desktopOriginalFeeRow=compactFeeRow;
compactFeeRow=function(item){
  const control=item.querySelector('button[onclick^="pay("]');
  const id=control?.getAttribute("onclick").match(/'([^']+)'/)?.[1];
  desktopOriginalFeeRow(item);
  if(!qiraDesktop.matches||!id||!item.classList.contains("qira-fee-row"))return;
  const student=stu(id),paid=(S.paid[mon]||[]).includes(id),mark=item.querySelector(".ck"),name=item.querySelector(".qira-list-name");
  const amount=document.createElement("span");amount.textContent="RM "+feeOf(student).toFixed(2);
  const status=document.createElement("span");status.className="desktop-fee-status "+(paid?"paid":"unpaid");status.textContent=paid?"Dah bayar":"Belum bayar";
  const date=document.createElement("span");date.textContent=paid&&S.paidAt?.[mon+"|"+id]?fmtAt(S.paidAt[mon+"|"+id]):"—";
  const receipt=document.createElement("span");
  if(paid){const b=document.createElement("button");b.className="btn s sm";b.textContent="Resit";b.onclick=()=>rcpt(id);receipt.append(b)}else receipt.textContent="—";
  item.replaceChildren(name,amount,status,date,mark,receipt);
};
const desktopOriginalYuran=yuran;
yuran=function(){
  desktopOriginalYuran();
  if(!qiraDesktop.matches)return;
  const list=$("#v .fees-list");if(!list||!list.querySelector(".qira-fee-row"))return;
  const header=desktopSection("desktop-fee-header");
  for(const label of ["Nama pelajar","Yuran","Status","Tarikh bayaran","Bayar","Resit"]){const span=document.createElement("span");span.textContent=label;header.append(span)}
  list.prepend(header);
};
const desktopOriginalRtab=rtab;
rtab=function(){
  desktopOriginalRtab();
  if(!qiraDesktop.matches)return;
  const target=$("#rt"),monthly=target.querySelector(".records-monthly"),week=target.querySelector(".records-week"),list=target.querySelector(".records-list");
  const students=regd(mkey()).filter(qm).sort(nsort),weeks=weeksOf(vy,vmn);
  const table=document.createElement("table");table.className="desktop-record-table";
  table.innerHTML='<thead><tr><th>Nama pelajar</th>'+weeks.map((w,i)=>'<th>M'+(i+1)+'</th>').join("")+'</tr></thead><tbody>'+students.map(s=>'<tr><th scope="row">'+esc(s.name)+'</th>'+weeks.map(w=>{
    const days=Array.from({length:7},(_,i)=>addD(w,i)).filter(d=>got(s.id,iso(d)));
    if(!days.length)return '<td>'+ (exc(s,w)?'<span class="desktop-date single">Cuti/Ganti</span>':'—')+'</td>';
    const complete=days.length>=s.sessions.length;
    return '<td>'+days.map(d=>'<span class="desktop-date '+(complete?"complete":"single")+'">'+esc(ts(d))+'</span>').join("")+'</td>';
  }).join("")+'</tr>').join("")+'</tbody>';
  monthly.open=true;monthly.replaceChildren(document.createElement("summary"),table);
  monthly.firstChild.textContent="Rekod sebulan";
  const legend=desktopSection("desktop-record-legend");legend.innerHTML='<span class="desktop-date complete">Sesi lengkap</span><span class="desktop-date single">Sesi belum lengkap</span><span>— Belum direkodkan</span>';monthly.append(legend);
  const weekly=document.createElement("details");weekly.className="desktop-weekly";weekly.innerHTML="<summary>Lihat rekod mingguan</summary>";weekly.append(week,list);
  target.querySelector(".records-totals")?.remove();
  target.prepend(monthly);target.append(weekly);
};
const desktopOriginalUzur=uzur;
uzur=function(){
  desktopOriginalUzur();
  if(!qiraDesktop.matches)return;
  const view=$("#v"),picker=view.querySelector(".uz-picker");if(!picker)return;
  const roster=desktopSection("desktop-pane desktop-roster"),detail=desktopSection("desktop-pane desktop-uz-detail"),split=desktopSection("desktop-split desktop-uz");
  const search=document.createElement("input");search.type="search";search.placeholder="Cari nama pelajar";search.setAttribute("aria-label",search.placeholder);
  const list=desktopSection("desktop-name-list");
  for(const option of picker.querySelectorAll("[data-uz-student]")){
    const b=rowNameButton(option.textContent,()=>option.click(),true);
    b.classList.toggle("selected",option.getAttribute("aria-pressed")==="true");
    b.setAttribute("aria-pressed",option.getAttribute("aria-pressed"));list.append(b);
  }
  search.oninput=()=>{for(const b of list.children)b.hidden=!b.textContent.toLowerCase().includes(search.value.toLowerCase())};
  const title=document.createElement("h2");title.textContent=$("#uz-selected-name").textContent;
    const label=document.createElement("h2");label.className="desktop-uz-roster-title";label.textContent="Pilih Pelajar";
  roster.append(label,search,list);
  const intro=document.createElement("p");intro.className="desktop-uz-intro";intro.textContent="Urus topik yang dikecualikan atas sebab uzur syar'ie bagi setiap pelajar.";
  view.querySelector("h1")?.after(intro);
  const top=desktopSection("desktop-uz-top"),profile=desktopSection("desktop-uz-profile");
  const identity=desktopSection("desktop-uz-identity");
  const selectedUzId=picker.querySelector('[data-uz-student][aria-pressed="true"]')?.dataset.uzStudent; const hasStudent=Boolean(selectedUzId);
  if(hasStudent){
    const avatar=document.createElement("img");avatar.src="./icons/uz-avatar.png";avatar.alt="";avatar.className="desktop-uz-avatar";
    identity.append(avatar);
  }
  identity.append(title);profile.append(identity);
  if(hasStudent){
    const meta=desktopSection("desktop-uz-meta");
    meta.innerHTML='<span>Topik uzur syar\'ie: <b>Haid</b> <span class="desktop-uz-symbols" aria-hidden="true"><svg viewBox="0 0 28 24" width="23" height="20" fill="#cc303b"><path d="M12 1C9 3 3 6 3 10a4 4 0 0 0 8 0c0-3 0-6 1-9Z"/><path d="M18 6c2 1 8 5 8 9a4 4 0 0 1-8 0c0-3 1-6 0-9Z"/><path d="M12 14c-2 2-5 4-5 7a3 3 0 0 0 6 0c0-2-1-5-1-7Z"/></svg><span>&#128069;</span></span></span><span class="desktop-uz-period">Tempoh: <b>&mdash;</b></span>';
    profile.append(meta);
  }
  const progress=view.querySelector(".uz-progress");
  top.append(profile);
  if(progress){
    const total=(S.uz||[]).length,studentId=picker.querySelector('[data-uz-student][aria-pressed="true"]')?.dataset.uzStudent;
    const done=(S.uz||[]).filter(t=>S.uzc?.[studentId]?.[t.id]).length;
    const pct=total?Math.round(100*done/total):0;
    const meter=document.createElement("progress");meter.max=total||1;meter.value=done;meter.setAttribute("aria-label","Kemajuan topik");
    progress.textContent=done+" / "+total+" topik selesai ("+pct+"%)";
    progress.append(meter);top.append(progress);
  }
  detail.append(top,...[...view.querySelectorAll(".uz-heading,.uz-list")]);
  for(const row of detail.querySelectorAll(".uz-topic")){
    const check=row.querySelector(".uz-check"),date=row.querySelector(".uz-date"),info=row.querySelector(".uz-topic-details");
    if(check)row.prepend(check);
    if(date){
      const day=(S.uzc?.[selectedUzId]||{})[check?.dataset.uzTopic];
      const dateLabel=document.createElement("span");dateLabel.className="desktop-uz-date";dateLabel.textContent="Selesai: "+(day?ts(new Date(day+"T00:00:00")):date.textContent);row.append(dateLabel);
      date.remove();
    }
    if(info){const category=info.querySelector("p");if(category)category.textContent=category.textContent.replace(/\s*[·.]\s*$/,"").trim()}
  }
  picker.closest(".card").remove();
  split.append(roster,detail);view.append(split);
};
qiraDesktop.addEventListener("change",()=>{if($("#owner-login").hidden)render()});

/* A cylindrical projection driven by native inertial scroll. The visible faces
   are stationary DOM nodes on a circular surface, not a translated list. */
function openUzWheel(entries,currentId,choose,anchor){
  if(!entries.length||!anchor||document.querySelector(".uz-wheel-dialog"))return;
  const dialog=document.createElement("div");dialog.className="uz-wheel-dialog";
  dialog.innerHTML='<div class="uz-wheel-window"><div class="uz-wheel-selection"></div><div class="uz-cylinder-stage" aria-hidden="true"></div><div class="uz-wheel-scroll" tabindex="0" role="listbox" aria-label="Senarai pelajar"></div></div>';
  const wheel=dialog.querySelector(".uz-wheel-scroll"),stage=dialog.querySelector(".uz-cylinder-stage");
  const faces=[],slots=[];
  entries.forEach((entry,i)=>{
    const slot=document.createElement("div");slot.className="uz-cylinder-slot";slot.setAttribute("role","option");slot.setAttribute("aria-label",entry.name);slot.id="uz-wheel-option-"+i;wheel.append(slot);slots.push(slot);
    const face=document.createElement("div");face.className="uz-cylinder-face";face.textContent=entry.name;stage.append(face);faces.push(face);
  });
  let active=Math.max(0,entries.findIndex(e=>e.id===currentId)),timer,pressed=false,ready=false,finished=false;
  const height=28,step=Math.PI/6,R=height/Math.sin(step),perspective=250;
  document.body.append(dialog);anchor.setAttribute("aria-expanded","true");
  function position(){
    if(!anchor.isConnected){close(false);return}
    const r=anchor.getBoundingClientRect(),w=Math.min(r.width,innerWidth-16);
    dialog.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+"px";
    dialog.style.top=(r.bottom+5)+"px";dialog.style.width=w+"px";
    faces.forEach(el=>{let size=17;el.style.fontSize=size+"px";while(el.scrollWidth>el.clientWidth&&size>11){size-=.5;el.style.fontSize=size+"px"}});
  }
  function paint(){
    const pos=Math.max(0,Math.min(entries.length-1,wheel.scrollTop/height));
    active=Math.round(pos);
    faces.forEach((el,i)=>{
      const angle=(i-pos)*step;
      const visible=Math.abs(angle)<Math.PI/2;
      el.style.visibility=visible?"visible":"hidden";
      if(visible){
        const cos=Math.cos(angle),z=R*(cos-1),scale=perspective/(perspective-z);
        const y=R*Math.sin(angle)*scale;
        el.style.transform="translate3d(0,"+y+"px,0) scale("+scale+","+(scale*cos)+")";
        el.style.opacity=String(.18+.82*cos*cos);
        el.classList.toggle("selected",i===active);
        el.dataset.projectedY=String(y);
      }
      slots[i].setAttribute("aria-selected",String(i===active));
    });
    wheel.setAttribute("aria-activedescendant",slots[active].id);
  }
  function close(commit){
    if(finished)return;finished=true;clearTimeout(timer);
    anchor.setAttribute("aria-expanded","false");
    window.removeEventListener("resize",position);window.removeEventListener("scroll",position,true);
    document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",escape,true);
    dialog.classList.add("closing");setTimeout(()=>{dialog.remove();if(commit&&anchor.isConnected)choose(entries[active].id)},180);
  }
  function settle(){
    clearTimeout(timer);if(!ready||pressed||finished)return;
    timer=setTimeout(()=>{paint();close(true)},300);
  }
  function outside(e){if(!dialog.contains(e.target)&&!anchor.contains(e.target))close(false)}
  function escape(e){if(e.key==="Escape"){e.preventDefault();close(false)}}
  position();wheel.scrollTop=active*height;paint();
  window.addEventListener("resize",position);window.addEventListener("scroll",position,true);
  document.addEventListener("pointerdown",outside,true);document.addEventListener("keydown",escape,true);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{ready=true}));
  wheel.addEventListener("scroll",()=>{paint();settle()},{passive:true});
  let startY=0,startScroll=0,dragged=false;
  wheel.addEventListener("pointerdown",e=>{pressed=true;dragged=false;startY=e.clientY;startScroll=wheel.scrollTop;clearTimeout(timer);if(e.pointerType==="mouse")wheel.setPointerCapture(e.pointerId)});
  wheel.addEventListener("pointermove",e=>{
    if(!pressed)return;
    if(Math.abs(e.clientY-startY)>5)dragged=true;
    if(e.pointerType==="mouse"&&dragged)wheel.scrollTop=startScroll+startY-e.clientY;
  });
  function release(){if(!pressed)return;pressed=false;settle()}
  wheel.addEventListener("pointerup",e=>{if(e.pointerType!=="touch")release()});
  wheel.addEventListener("pointercancel",e=>{if(e.pointerType!=="touch")release();else dragged=true});
  wheel.addEventListener("touchstart",()=>{pressed=true;clearTimeout(timer)},{passive:true});
  wheel.addEventListener("touchend",release,{passive:true});wheel.addEventListener("touchcancel",release,{passive:true});
  wheel.addEventListener("click",e=>{
    if(dragged||finished)return;
    const y=e.clientY-wheel.getBoundingClientRect().top-wheel.clientHeight/2;
    let best=Infinity,selected=active;
    faces.forEach((face,i)=>{if(face.style.visibility==="hidden")return;const d=Math.abs(Number(face.dataset.projectedY)-y);if(d<best){best=d;selected=i}});
    active=selected;wheel.scrollTop=active*height;paint();close(true);
  });
  wheel.addEventListener("keydown",e=>{
    if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
      e.preventDefault();active=e.key==="Home"?0:e.key==="End"?entries.length-1:Math.max(0,Math.min(entries.length-1,active+(e.key==="ArrowDown"?1:-1)));wheel.scrollTop=active*height;paint();settle();
    }else if(e.key==="Enter"){e.preventDefault();close(true)}
  });
}
const uzBeforeWheel=uzur;
uzur=function(){
  uzBeforeWheel();
  const students=S.students.filter(entry=>!entry.arch&&Object.keys(entry.reg||{}).length).sort(nsort);
  if(!students.length)return;
  const current=students.find(s=>s.id===uzStudentId)||students[0];
  const open=e=>openUzWheel(students,current.id,id=>{uzStudentId=id;uzur()},e.currentTarget);
  const mobile=$("#uz-student");
  if(mobile){mobile.onclick=open;mobile.setAttribute("aria-haspopup","listbox");mobile.removeAttribute("aria-controls");mobile.setAttribute("aria-expanded","false")}
  else{
    const roster=$("#v .desktop-uz .desktop-roster");if(!roster)return;
    const button=rowNameButton(current.name,open,true);button.classList.add("uz-wheel-trigger");button.setAttribute("aria-label","Pilih pelajar: "+current.name);button.setAttribute("aria-haspopup","listbox");button.setAttribute("aria-expanded","false");button.onclick=open;
    roster.querySelector("h2").after(button);
  }
};
