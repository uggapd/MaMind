let loginRequest=0,loginStatus="";
const mobileProfile=JSON.parse(Device.googleProfile?.()||'{}');
const HOST_ACCOUNT=mobileProfile.owner||'';
const SITE_HOME='https://maminders.vercel.app/index.html';
let requestNumber=0;
const nativeJobs=new Map();
window.mmResult=(id,code,value)=>{
 const job=nativeJobs.get(id);if(!job)return;
 nativeJobs.delete(id);clearTimeout(job.timer);if(job.watch!=null)clearInterval(job.watch);
 if(code===200)job.resolve(value);
 else job.reject(Object.assign(Error(value),{status:code}))
};
function nativeCall(action,previous='',body=''){
 return new Promise((resolve,reject)=>{
  const id=++requestNumber;
  const login=action==='login'||action==='loginSheet';
  const timer=setTimeout(()=>window.mmResult(id,408,login?'UI-TIME • Layar belum menerima hasil. Tutup dan buka ulang MaMinders.':'Waktu tunggu habis. Coba lagi.'),login?115000:120000);
  const job={resolve,reject,timer};
  nativeJobs.set(id,job);
  if(login){
   loginRequest=id;
   showLoginStatus('Menunggu Android membuka pemilih akun…');
   if(typeof Device.loginReport==='function'){
    let last='';
    job.watch=setInterval(()=>{
     if(!nativeJobs.has(id)||id!==loginRequest)return;
     try{
      const report=Device.loginReport();
      if(!report||report===last)return;
      const [request,kind,value]=report.split('|');
      if(request!==String(id))return;
      last=report;
      if(kind==='error')window.mmResult(id,401,value);
      else if(kind==='stage')window.mmLoginStage(id,value);
     }catch{/* Android may be replacing the active profile. */}
    },1000)
   }
  }
  try{Device.googleAction(id,action,previous,body)}
  catch{window.mmResult(id,500,'UI • MaMinders gagal menghubungi Android. Buka ulang aplikasi.')}
 })
}
const firebaseSession=HOST_ACCOUNT?{...mobileProfile,
 read:async()=>JSON.parse(await nativeCall('read')),
 write:async(old,data)=>({hash:await nativeCall('write',old,data)}),
 signOut:()=>nativeCall('logout'),driveToken:()=>nativeCall('drive')
}:null;
