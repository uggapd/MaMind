function loginControl(){
 return btn(loginRequest?'Sedang masuk…':'Masuk dengan Google','launchOnline','primary',loginRequest?'disabled aria-busy="true"':'')+
 btn('Gunakan pemilih akun alternatif','loginAlternative','link',loginRequest?'disabled':'')+
 '<div id="loginFeedback" class="inlineNote" role="status" aria-live="polite" '+(loginStatus?'':'hidden')+'>'+safe(loginStatus)+'</div>'
}
function showLoginStatus(message){
 loginStatus=message;
 const el=$('loginFeedback');
 if(el){el.textContent=message;el.hidden=!message}
 const other=sheet.querySelector('[data-act=loginAlternative]');
 if(other)other.disabled=!!loginRequest;
 const b=sheet.querySelector('[data-act=launchOnline]');
 if(b){
  b.disabled=!!loginRequest;
  b.setAttribute('aria-busy',String(!!loginRequest));
  b.textContent=loginRequest?'Sedang masuk…':'Masuk dengan Google'
 }
}
window.mmLoginStage=(id,stage)=>{
 if(!loginRequest||id!==loginRequest)return;
 const message={G:'G • Menunggu jawaban Google…',G2:'G2 • Menunggu pemilih akun alternatif…',F:'F • Firebase sedang memverifikasi akun…',P:'P • Membuka profil Google…'}[stage];
 if(message)showLoginStatus(message)
};
async function launchOnline(alternate=false){
 if(cloudKey&&!hosted)return notify('Cadangkan data dan putuskan layanan lama lebih dulu.');
 if(loginRequest)return;
 let result='';
 try{
  await nativeCall(alternate?'loginSheet':'login');
  result='Periksa profil melalui ikon awan.'
 }catch(e){result=e.message}
 finally{loginRequest=0;showLoginStatus(result)}
}
function chooseSpace(){
 if(dlg.open||tab!=='home'||hosted)return;
 openSheet('<div class="profileWelcome">'+logo()+'<h2 id="dialogtitle">Selamat datang di MaMinders</h2></div>'+
  '<div class="stack">'+loginControl()+
  hint('Gunakan agenda dan profil yang sama dengan laptop. Hubungkan Drive di Library saat kamu siap.')+'</div>'+
  '<div class="stack">'+btn('Gunakan profil lokal','chooseLocal','secondary')+
  hint('Gunakan data di HP tanpa login. Kamu bisa berganti profil lewat ikon awan.')+'</div>');
}
Object.assign(deskActions,{
 launchOnline:()=>launchOnline(false),loginAlternative:()=>launchOnline(true),chooseLocal:()=>{writeLocal('seenOnlineChoice',true);namePanel(true)},
 offlineToggle:toggleOffline,confirmPin:pinDoc
});
window.filesReady.then(()=>{
 if(!hosted&&!fetchLocal('seenOnlineChoice')&&!cloudKey&&aliasValue()==null&&!tasks.length&&!db.todos.length&&!db.docs.length)chooseSpace()
});
