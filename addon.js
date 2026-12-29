(()=>{
const COLS=['santri','setoran','ujianTahfidz','ujianTertulis','adab','pengumuman','presensi'];
const AKT=['Subuh','Dzuhur','Ashar','Maghrib','Isya','Halaqoh','Tahsin','Tahfidz','Tadarus'];
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const S=()=>window.appState;
let token=sessionStorage.getItem('tk'), me=null, snap={}, users=[], ready=false, chain=Promise.resolve();

async function api(body){
  const r=await fetch(CONFIG.API_URL,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({token,...body})});
  const j=await r.json();
  if(!j.ok){ if(j.error==='SESI_HABIS') logout(); throw new Error(j.error); }
  return j;
}
function logout(){ sessionStorage.removeItem('tk'); location.reload(); }

async function load(){
  const j=await api({action:'load'}); me=j.user; users=j.users; ready=false;
  const st=S();
  COLS.forEach(c=>{ st[c]=j.data[c]; snap[c]=new Map(j.data[c].map(o=>[o.id,JSON.stringify(o)])); });
  st.mursyidAccounts=j.mursyid;
  if(j.config){ Object.assign(st.settings,j.config.settings); Object.assign(st.raporConfig,j.config.raporConfig); }
  Object.assign(st.settings,{role:me.role==='mursyid'?'mursyid':'mudir',guruNama:me.nama,dataMode:'terpisah',mudirFilter:'semua'});
  document.body.dataset.role=me.role;
  $('#login').style.display='none';
  applySettingsToUI(); renderPengumuman(); renderAll(); extras(); ready=true;
}

// Kirim hanya data yang berubah (tambah / edit / hapus) ke Google Sheets
function sync(){
  if(!ready||me.role==='ortu') return;
  const ops=[];
  COLS.forEach(c=>{
    const now=new Map(S()[c].map(o=>[o.id,JSON.stringify(o)]));
    now.forEach((v,id)=>{ if(snap[c].get(id)!==v) ops.push({col:c,obj:JSON.parse(v)}); });
    snap[c].forEach((v,id)=>{ if(!now.has(id)) ops.push({col:c,id,remove:true}); });
    snap[c]=now;
  });
  if(!ops.length) return;
  chain=chain.then(async()=>{
    const j=await api({action:'sync',ops});
    if(j.errors.length){ alert(j.errors.join('\n')); await load(); }
    else if(ops.some(o=>o.col==='santri')) await load();
  }).catch(e=>{ alert('Gagal menyimpan: '+e.message); });
}
['renderAll','renderPengumuman'].forEach(n=>{ const f=window[n]; window[n]=(...a)=>{ f(...a); decorate(); sync(); }; });

// ---- Data santri tambahan ----
function decorate(){
  document.querySelectorAll('#list-santri [onclick^="openSantriModal("]').forEach(b=>{
    const id=(b.getAttribute('onclick').match(/'(.+?)'/)||[])[1], s=S().santri.find(x=>x.id===id);
    const card=b.closest('#list-santri>*');
    if(s&&card&&!card.querySelector('.bio')) card.insertAdjacentHTML('beforeend',
      `<p class="bio text-[11px] text-slate-500 pt-1">ID ${esc(s.id)} · Angkatan ${esc(s.angkatan||'-')}<br>${esc(s.tempatLahir||'-')}, ${esc(s.tanggalLahir||'-')}</p>`);
  });
}
const XF=[['angkatan','Angkatan ke berapa','number'],['tempatLahir','Tempat lahir','text'],['tanggalLahir','Tanggal lahir','date']];
$('#btn-submit-santri').insertAdjacentHTML('beforebegin','<div class="xf">'+XF.map(f=>`<label class="text-xs">${f[1]}<input id="x-${f[0]}" type="${f[2]}" required></label>`).join('')+'</div>');
const openS=window.openSantriModal;
window.openSantriModal=(id='')=>{ openS(id); const s=S().santri.find(x=>x.id===id)||{}; XF.forEach(f=>$('#x-'+f[0]).value=s[f[0]]??''); };
const saveS=window.handleSaveSantri;
const formS=$('form[onsubmit^="handleSaveSantri"]');
formS.removeAttribute('onsubmit');
formS.onsubmit=e=>{
  e.preventDefault();
  const id=$('#edit-santri-id').value, extra=Object.fromEntries(XF.map(f=>[f[0],$('#x-'+f[0]).value]));
  const keep=ready; ready=false; saveS(e); ready=keep;
  const s=id?S().santri.find(x=>x.id===id):S().santri[0];
  Object.assign(s,extra); renderAll();
};
$('#datalist-mapel').insertAdjacentHTML('beforeend','<option value="Tahsin Al-Qur\'an"></option>');

// ---- Presensi harian ----
const today=()=>new Date().toLocaleDateString('sv-SE');
function sheet(id,html){
  $('#'+id)?.remove();
  document.body.insertAdjacentHTML('beforeend',`<div class="sheet" id="${id}"><div>${html}<button class="btn" data-x>Tutup</button></div></div>`);
  $('#'+id+' [data-x]').onclick=()=>$('#'+id).remove();
}
window.openPresensi=(tgl=today(),akt=AKT[0])=>{
  const ro=me.role!=='mursyid'&&me.role!=='admin';
  sheet('pres',`<h3 class="font-bold">Presensi kehadiran</h3>
   <input type="date" id="p-tgl" value="${tgl}"><select id="p-akt">${AKT.map(a=>`<option ${a===akt?'selected':''}>${a}</option>`).join('')}</select>
   ${S().santri.map(s=>{const r=S().presensi.find(p=>p.id===tgl+'|'+s.id)||{};
     return `<label class="flex items-center gap-2 text-sm"><span class="flex-1">${esc(s.nama)}</span><select data-s="${esc(s.id)}" style="width:110px" ${ro?'disabled':''}>${['','Hadir','Izin','Sakit','Alpa'].map(v=>`<option value="${v}" ${r[akt]===v?'selected':''}>${v||'-'}</option>`).join('')}</select></label>`}).join('')||'<p>Belum ada santri.</p>'}
   ${ro?'':'<button class="btn" id="p-save">Simpan presensi</button>'}<button class="btn" id="p-hasil">Lihat hasil presensi</button>`);
  $('#p-hasil').onclick=()=>{ $('#pres').remove(); openHasilPresensi(); };
  $('#p-tgl').onchange=$('#p-akt').onchange=()=>openPresensi($('#p-tgl').value,$('#p-akt').value);
  if(!ro) $('#p-save').onclick=()=>{
    document.querySelectorAll('#pres [data-s]').forEach(el=>{
      const s=S().santri.find(x=>x.id===el.dataset.s), id=tgl+'|'+s.id;
      let r=S().presensi.find(p=>p.id===id);
      if(!r){ if(!el.value) return; S().presensi.push(r={id,santriNama:s.nama,mursyid:s.mursyid,tanggal:tgl}); }
      r[akt]=el.value;
    });
    $('#pres').remove(); renderAll(); showToast('Presensi disimpan');
  };
};

// ---- Halaman hasil presensi ----
const STAT=['Hadir','Izin','Sakit','Alpa'];
const periode={dari:today().slice(0,4)+(+today().slice(5,7)<7?'-01-01':'-07-01'),sampai:today()};
const rowsOf=nama=>S().presensi.filter(p=>p.santriNama===nama&&p.tanggal>=periode.dari&&p.tanggal<=periode.sampai).sort((a,b)=>b.tanggal.localeCompare(a.tanggal));
const td='style="border:1px solid #94a3b8;padding:3px 6px;text-align:center"';
const tabel=rows=>`<table style="width:100%;border-collapse:collapse"><tr>${['Kegiatan',...STAT].map(h=>`<th ${td}>${h}</th>`).join('')}</tr>${AKT.map(a=>`<tr><td ${td}>${a}</td>${STAT.map(v=>`<td ${td}>${rows.filter(r=>r[a]===v).length}</td>`).join('')}</tr>`).join('')}</table>`;
window.openHasilPresensi=(id=S().santri[0]?.id)=>{
  const s=S().santri.find(x=>x.id===id);
  if(!s) return showToast('Belum ada data santri');
  const rows=rowsOf(s.nama);
  sheet('hasil',`<div class="xf text-sm"><h3 class="font-bold text-base">Hasil presensi</h3>
   <select id="h-s">${S().santri.map(x=>`<option value="${esc(x.id)}" ${x.id===id?'selected':''}>${esc(x.nama)}</option>`).join('')}</select>
   <div class="flex gap-2"><label class="flex-1">Dari<input type="date" id="h-d" value="${periode.dari}"></label><label class="flex-1">Sampai<input type="date" id="h-e" value="${periode.sampai}"></label></div>
   ${tabel(rows)}<h4 class="font-bold mt-3">Rincian harian</h4>
   ${rows.map(r=>`<p class="border-b py-1"><b>${esc(r.tanggal)}</b><br>${AKT.filter(a=>r[a]).map(a=>a+': '+esc(r[a])).join(', ')}</p>`).join('')||'<p>Belum ada presensi pada periode ini.</p>'}
   <button class="btn" id="h-cetak">Cetak lewat E-Rapor</button></div>`);
  $('#h-s').onchange=e=>openHasilPresensi(e.target.value);
  $('#h-d').onchange=$('#h-e').onchange=()=>{ periode.dari=$('#h-d').value; periode.sampai=$('#h-e').value; openHasilPresensi($('#h-s').value); };
  $('#h-cetak').onclick=()=>{ $('#hasil').remove(); openRaporModal(s.nama); $('#rapor-select-santri').value=s.nama; onChangeRaporSantri(); };
};

// Rekap presensi ikut di E-Rapor (angka bagian D diambil dari Halaqoh)
const build=window.buildRaporHTML;
window.buildRaporHTML=ctx=>{
  const rows=rowsOf($('#rapor-select-santri').value);
  if(!rows.length) return build(ctx);
  const n=v=>rows.filter(r=>r.Halaqoh===v).length;
  return build({...ctx,hadir:n('Hadir'),izin:n('Izin'),sakit:n('Sakit'),alpa:n('Alpa')}).replace('<!-- TANDA TANGAN',
    `<div class="rapor-page-break-avoid" style="font-size:10px;margin-bottom:12px"><b>Rekap Kehadiran ${periode.dari} s.d. ${periode.sampai}</b>${tabel(rows)}</div><!-- TANDA TANGAN`);
};

// ---- Panel Admin ----
function config(){
  const {role,guruNama,mudirFilter,dataMode,...settings}=S().settings;
  return {settings,raporConfig:S().raporConfig};
}
async function adm(body,msg){
  try{ const j=await api({action:'admin',...body}); await load(); if(msg) showToast(msg); return j; }
  catch(e){ alert(e.message); }
}
function openAdmin(){
  const st=S().settings;
  sheet('admin',`<div class="adm"><h3 class="font-bold">Identitas pesantren</h3>
  <input id="a-nama" value="${esc(st.pesantrenNama)}" placeholder="Nama pesantren"><input id="a-alamat" value="${esc(st.pesantrenAlamat)}" placeholder="Alamat"><input id="a-mudir" value="${esc(st.mudirNama)}" placeholder="Nama Mudir">
  <label class="text-xs">Logo<input type="file" id="a-logo" accept="image/*"></label><button class="btn" id="a-save">Simpan identitas</button>
  <h3 class="font-bold mt-4">Akun Mursyid dan Mudir</h3>
  <input id="u-nama" placeholder="Nama"><input id="u-email" type="email" placeholder="Email Google"><select id="u-role"><option value="mursyid">Mursyid</option><option value="mudir">Mudir</option></select><button class="btn" id="u-add">Simpan akun</button>
  ${users.map((u,i)=>`<p class="text-xs py-2 border-b">${esc(u.nama)} (${esc(u.role)}, ${esc(u.status)})<br>${esc(u.email)} <button data-ok="${i}" class="text-green-700 font-bold">Verifikasi</button> <button data-del="${i}" class="text-rose-600 font-bold">Hapus</button></p>`).join('')}
  <h3 class="font-bold mt-4">Akun orang tua</h3><select id="o-s">${S().santri.map(s=>`<option value="${esc(s.id)}">${esc(s.nama)} (${esc(s.id)})</option>`).join('')}</select>
  <button class="btn" id="o-add">Buat atau reset password</button><textarea id="o-out" readonly class="w-full text-sm mt-2" rows="3"></textarea></div>`);
  $('#a-save').onclick=()=>{
    const v={pesantrenNama:$('#a-nama').value,pesantrenAlamat:$('#a-alamat').value,mudirNama:$('#a-mudir').value};
    Object.assign(S().settings,v); Object.assign(S().raporConfig,v);
    adm({op:'config',config:config()},'Identitas disimpan');
  };
  $('#a-logo').onchange=e=>{ const img=new Image(); img.onload=()=>{
    const c=document.createElement('canvas'), k=Math.min(1,160/Math.max(img.width,img.height));
    c.width=img.width*k; c.height=img.height*k; c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const d=c.toDataURL('image/png'); if(d.length>40000) return alert('Logo terlalu rumit, pakai gambar yang lebih sederhana');
    S().raporConfig.customLogoDataUrl=d; showToast('Logo siap, tekan Simpan identitas'); }; img.src=URL.createObjectURL(e.target.files[0]); };
  $('#u-add').onclick=()=>adm({op:'user',user:{nama:$('#u-nama').value.trim(),email:$('#u-email').value,role:$('#u-role').value,status:'aktif'}},'Akun disimpan').then(openAdmin);
  document.querySelectorAll('[data-ok]').forEach(b=>b.onclick=()=>adm({op:'user',user:{...users[b.dataset.ok],status:'aktif'}}).then(openAdmin));
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>confirm('Hapus akun ini?')&&adm({op:'delUser',id:users[b.dataset.del].id}).then(openAdmin));
  $('#o-add').onclick=async()=>{ const j=await api({action:'admin',op:'ortu',santriId:$('#o-s').value});
    $('#o-out').value=`${j.akun.nama}\nID Santri: ${j.akun.id}\nPassword: ${j.akun.password}`; };
}
const open0=window.openModal;
window.openModal=id=>{ if(id==='modal-absensi') return me.role==='ortu'||me.role==='mudir'?openHasilPresensi():openPresensi(); if(id==='modal-akun'||id==='modal-settings') return me.role==='admin'?openAdmin():showToast('Khusus Admin'); open0(id); };

let installEvt;
window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); installEvt=e; });
function extras(){
  $('#x-tools')?.remove();
  $('#tab-profil').insertAdjacentHTML('beforeend',`<div id="x-tools">${me.role==='admin'?'<button class="btn" id="t-adm">Panel Admin</button>':''}<button class="btn" id="t-pres">Isi presensi</button><button class="btn" id="t-hasil">Hasil presensi</button><button class="btn" id="t-ins">Pasang aplikasi</button><button class="btn" id="t-out">Keluar</button></div>`);
  if($('#t-adm')) $('#t-adm').onclick=openAdmin;
  $('#t-pres').onclick=()=>openPresensi(); $('#t-hasil').onclick=()=>openHasilPresensi();
  if(me.role==='ortu'||me.role==='mudir') $('#t-pres').remove(); $('#t-out').onclick=logout;
  $('#t-ins').onclick=()=>installEvt?installEvt.prompt():alert('Buka menu browser lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama".');
}

// ---- Halaman login ----
document.body.insertAdjacentHTML('beforeend',`<div id="login"><div class="lbox">
<div class="lside"><h2 class="text-2xl font-extrabold">Pesantren Nurul Iman</h2><p class="mt-2 text-sm">Portal Mursyid, Mudir, dan wali santri.</p></div>
<div class="lpanel"><svg viewBox="0 0 64 64"><path pathLength="1" d="M32 4C40 12 50 18 50 30H14C14 18 24 12 32 4ZM10 34H54V60H38V50C38 42 26 42 26 50V60H10Z"/></svg>
<h1 class="text-2xl font-extrabold mt-3">Assalamu’alaikum</h1><p class="text-xs mb-4">Admin, Mudir, dan Mursyid masuk dengan Google</p><div id="gbtn"></div>
<p class="text-xs mt-5">Orang tua masuk dengan akun dari Admin</p><form id="f-ortu"><input id="l-id" placeholder="ID Santri (NI-…)" required><input id="l-pw" type="password" placeholder="Password" required><button class="btn">Masuk sebagai orang tua</button></form>
<p id="l-msg" class="text-xs text-rose-600 mt-2" role="alert"></p></div></div></div>`);
async function enter(body){
  $('#l-msg').textContent='Memeriksa…';
  try{ const j=await api(body); token=j.token; sessionStorage.setItem('tk',token); await load(); }
  catch(e){ $('#l-msg').textContent=e.message; }
}
$('#f-ortu').onsubmit=e=>{ e.preventDefault(); enter({action:'loginOrtu',santriId:$('#l-id').value,password:$('#l-pw').value}); };
window.addEventListener('load',()=>{
  if(window.google){ google.accounts.id.initialize({client_id:CONFIG.CLIENT_ID,callback:r=>enter({action:'loginGoogle',idToken:r.credential})});
    google.accounts.id.renderButton($('#gbtn'),{theme:'outline',size:'large',shape:'pill'}); }
  if(token) load().catch(e=>$('#l-msg').textContent=e.message);
});
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
