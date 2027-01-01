async function legacyAPI(path,opts={}){
 const controller=new AbortController(),stop=setTimeout(()=>controller.abort(),opts.body instanceof Blob?150000:25000);
 try{
  const r=await fetch('/api'+path,{...opts,headers:{'X-MaMinders':cloudKey,...opts.headers},credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
  if(!r.ok)throw Object.assign(Error('HTTP '+r.status),{status:r.status});
  return r
 }finally{clearTimeout(stop)}
}
async function syncLegacy(force=false){
 if(!cloudKey||syncingNow)return;
 if(busyApp()){if(force)notify('Selesaikan isian terlebih dahulu.');scheduleSync(5000);return}
 syncingNow=true;clearTimeout(syncDelay);syncText('Menyinkronkan…');
 const owner=cloudKey,tag=keyForSnap();
 try{
  await window.filesReady;
  if(!snap)snap=await transaction('meta','readonly',s=>s.get(tag))||null;
  const server=await (await api('/state',{headers:snap?.hash?{'X-Revision':snap.hash}:{}})).json();
  if(owner!==cloudKey)return;
  const remote=server.unchanged?snap.data:server.data;
  const old=baseline,local=cleanState(db);
  const result=mergeState(snap?.data,local,remote);
  let hash=server.hash;
  const known=new Set((remote?.docs||[]).map(d=>d.id));
  for(const d of result.docs){
   if(known.has(d.id))continue;
   const blob=await transaction('bytes','readonly',s=>s.get(d.id));
   if(!blob)throw Error('Salinan lokal tidak ditemukan.');
   await api('/files/'+d.id,{method:'PUT',body:blob});
  }
  if(owner!==cloudKey)return;
  if(old!==baseline||old!==Device.load()||busyApp()){queued=true;return}
  const next=restorePrivateFields({...result},db,true);
  if(!same(result,local)){
   const saved=Device.save(baseline,JSON.stringify(next));
   if(!saved||saved==='STALE')throw Error('Perubahan lokal belum disimpan.');
   load(saved);render();
  }
  if(!same(result,remote)){
   hash=(await (await api('/state',{method:'PUT',headers:{'X-Revision':hash||'new','Content-Type':'application/json'},body:JSON.stringify(result)})).json()).hash;
  }
  const uploaded=new Set(result.docs.map(f=>f.id));
  const removed=(remote?.docs||[]).filter(d=>!uploaded.has(d.id)).map(d=>d.id);
  const stale=local.docs.filter(d=>!uploaded.has(d.id)).map(d=>d.id);
  const updated={hash,data:result};
  await transaction('meta','readwrite',s=>s.put(updated,tag));snap=updated;
  for(const id of removed)await api('/files/'+id,{method:'DELETE'});
  if(stale.length)await discardBytes(stale);
  syncText('Tersinkron');if(force)notify('Data sudah tersinkron.');
 }catch(e){
  if(e.status===409)queued=true;
  syncText(e.status===413?'Ukuran melebihi kapasitas sinkronisasi':e.status===403||e.status===401?'Masuk kembali untuk menyinkronkan':'Belum tersinkron · perubahan tersimpan lokal');
  if(force)notify('Sinkronisasi tertunda. Periksa koneksi dan sesi akun.')
 }finally{syncingNow=false;if(queued){queued=false;scheduleSync(2200)}}
}
window.connectedAccount=async()=>{
 try{
  const r=await (await api('/me')).json();
  if(!/^[0-9a-f]{64}$/.test(r.account))throw Error();
  if(fetchLocal('owner')&&fetchLocal('owner')!==r.account)return notify('Akun berbeda. Gunakan akun asal untuk menjaga data tetap terpisah.');
  loginKey=r.account;
  openSheet(sheetTitle('Sinkronkan perangkat ini?')+hint('Agenda, to-do, pengaturan dan berkas lokal akan digabungkan dengan data akun web yang baru dibuka. Jika aplikasi masih kosong, susunan beranda mengikuti akun web.')+btn('Hubungkan dan sinkronkan','acceptCloud','primary')+btn('Batal','close'));
 }catch{notify('Sesi belum terhubung. Gunakan web lewat browser atau pindahkan cadangan.')}
};
Object.assign(deskActions,{
 openSite:()=>Device.open(SITE_HOME),
 cloudLogin:()=>{if(nativeMode)Device.connect()},
 acceptCloud:()=>{
  if(!loginKey)return;
  if(!writeLocal('owner',loginKey)||!writeLocal('linked',loginKey))return notify('Penyimpanan lokal tidak tersedia.');
  cloudKey=loginKey;loginKey='';snap=null;accountPanel();syncCloud(true)
 },
 leaveCloud:()=>{
  if(syncingNow)return notify('Tunggu sampai sinkronisasi selesai.');
  openSheet(sheetTitle('Putuskan sinkronisasi?')+hint('Data lokal tetap ada di HP. Unduh berkas yang diperlukan sebelum memutuskan koneksi.')+btn('Putuskan','disconnect','primary')+btn('Batal','close'))
 },
 disconnect:()=>{if(syncingNow)return;cloudKey='';snap=null;writeLocal('linked','');if(nativeMode)Device.disconnect();render();accountPanel()},
 deleteFile:askDeleteFile,confirmDeleteFile:deleteFile
});
