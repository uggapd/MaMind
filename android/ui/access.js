const accessReady=true,loggedIn=true,byline="Developed By Ugga TM'25053";
const localFiles=new Set();
const isPinned=id=>localFiles.has(id),isDisconnected=()=>false;
let storageReady=false;
function openStorage(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(scopeKey+'library',1);
  request.onupgradeneeded=()=>{request.result.createObjectStore('bytes');request.result.createObjectStore('meta')};
  request.onblocked=()=>reject(new Error('Penyimpanan sedang dipakai.'));
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 })
}
const fileDb=openStorage();
async function transaction(table,mode,fn){
 const db=await fileDb;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(table,mode),st=tx.objectStore(table);
  let result;try{result=fn(st)}catch(e){tx.abort();reject(e);return}
  tx.oncomplete=()=>resolve(result?.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Penyimpanan tidak tersedia.'))
 })
}
async function storeFiles(files){
 for(const f of files)if(!(f.bytes instanceof Blob)||!validId(f.id))throw Error('Berkas tidak valid.');
 await transaction('bytes','readwrite',st=>{for(const f of files)st.put(f.bytes,f.id)});
 for(const f of files)localFiles.add(f.id);
}
async function discardBytes(ids){
 if(!ids.length)return;
 await transaction('bytes','readwrite',st=>{for(const id of ids)st.delete(id)});
 for(const id of ids)localFiles.delete(id);
}
async function fileBytes(id){
 const f=doc(id);if(!f)return;
 try{
  let blob=await transaction('bytes','readonly',st=>st.get(id));
  if(!blob&&cloudKey&&!hosted){
   notify('Mengambil berkas…');
   const response=await api('/files/'+id);
   const bytes=await response.blob();
   if(bytes.size!==f.size)throw Error('Ukuran berkas tidak cocok.');
   blob=bytes.slice(0,bytes.size,f.type||'application/octet-stream');
   await storeFiles([{id,bytes:blob}]);toast.innerHTML='';render()
  }
  if(blob)return blob;
  notify('Salinan belum tersedia. Hubungkan perangkat ke akun yang sama.');
 }catch(e){notify('Berkas belum bisa dibuka. Periksa koneksi dan ruang penyimpanan.')}
}
async function restoreStored(){
 try{
  const ids=await transaction('bytes','readonly',s=>s.getAllKeys());storageReady=true;
  for(const id of ids)localFiles.add(id);
  render();
 }catch{notify('Penyimpanan berkas tidak tersedia. Izinkan data situs di browser.')}
}
function updatePinnedPage(){}
async function toggleOffline(id){
 if(isPinned(id)){
  if(!snap?.data?.docs?.some(f=>f.id===id)||!cloudKey)return notify('Tunggu hingga berkas tersinkron sebelum melepas salinan.');
  openSheet(sheetTitle('Lepas salinan lokal?')+hint('Berkas tetap ada di akun. Untuk membuka kembali kamu perlu internet.')+
   btn('Lepas salinan','confirmPin','primary',valAttr(id))+btn('Batal','close'));
 }else if(await fileBytes(id)){closeSheet();render();notify('Tersedia offline di perangkat ini.')}
}
async function pinDoc(id){
 try{await discardBytes([id]);closeSheet();render();notify('Salinan lokal dilepas.')}catch{notify('Salinan gagal dilepas.')}
}
function showAbout(){
 openSheet(sheetTitle('Tentang MaMinders')+'<div class="brandIntro">'+logo()+'<h2>MaMinders</h2>'+hint('Manage &amp; Reminders')+'<span class="byline">'+byline+'</span></div>'+
 hint('MaMinders · 0.7.0 alfa 4 · '+(nativeMode?'Android':hosted?'Web pribadi':'Web lokal'))+hint('Pembaca PDF menggunakan Mozilla PDF.js, Apache License 2.0.')+btn('Tutup','close','primary'));
}
function syncAppearance(){
 const b=document.querySelector('.tools [data-act=account]');
 if(b){b.setAttribute('aria-label','Akun dan perangkat');b.title='Akun dan perangkat';b.classList.toggle('pendingSync',!!cloudKey&&syncStatus!=='Tersinkron')}
}
function accountPanel(){
 const count=libraryFiles().filter(d=>isPinned(d.id)).length;
 openSheet(sheetTitle('Akun & perangkat')+'<div id="connection" class="accountBox">'+ic('Phone')+
  '<div class="grow"><b>'+safe(shownName()||(hosted?firebaseSession.name:'Profil lokal'))+'</b>'+hint('<span id="syncMessage">'+safe(cloudKey?syncStatus:'Disimpan di HP ini')+'</span>')+'</div></div>'+
  (hosted?hint(safe(firebaseSession.name))+btn('Sinkronkan agenda','syncNow','primary')+btn('Keluar ke profil lokal','signOutHere','link'):
  !cloudKey?loginControl()+hint('Profil lokal tetap di HP. Gunakan cadangan untuk menyalin agenda ke akunmu.'):'')+
  menuRow('Person',hosted?'Nama akun':'Nama profil lokal',shownName()||'Tambahkan nama','renameMe')+
  menuRow('Download','Tersedia offline',count+' berkas di HP ini','openOffline')+
  menuRow('BriefcaseBusiness','Cadangan & pemulihan','Pindahkan agenda, to-do, dan berkas','backup')+
  (cloudKey&&!hosted?hint('Terhubung ke penyimpanan lama 0.5.0. Buat cadangan lengkap sebelum memutuskan koneksi.')+
   btn('Sinkronkan akun lama','syncNow','secondary')+btn('Masuk ulang akun lama','cloudLogin','link')+btn('Putuskan akun lama','leaveCloud','link danger'):''));
}
