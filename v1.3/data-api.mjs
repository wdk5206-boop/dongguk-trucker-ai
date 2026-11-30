// Preview never imports a remote SDK and uses a separate local, fictitious ledger.
export const PREVIEW=location.pathname==='/preview';
// Turn on only after explicit approval and publication of the tested dev rules.
export const BILLING_CLOUD_APPROVED=true;
// New maintenance rules require separate publication approval.
export const MAINTENANCE_CLOUD_APPROVED=true;
let api;
if(PREVIEW) {
 const key='dongguk-ai13-fictional-preview-20261125';
 let data={};try{data=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
 const listeners=new Set();let signedIn=false,authListener;
 const snapshot=(ref)=>({id:ref.path.split('/').at(-1),exists:()=>Object.hasOwn(data,ref.path),data:()=>structuredClone(data[ref.path])});
 const emit=()=>{for(const l of listeners){const docs=Object.keys(data).filter(p=>p.startsWith(l.ref.path+'/')&&p.split('/').length===l.ref.path.split('/').length+1).map(p=>snapshot({path:p}));queueMicrotask(()=>l.fn({docs}));}};
 const persist=()=>{localStorage.setItem(key,JSON.stringify(data));emit();};
 const coll=(_db,...parts)=>({path:parts.join('/')});
 const doc=(_db,...parts)=>({path:_db?.path?[_db.path,...parts].join('/'):parts.join('/')});
 let serial=Promise.resolve();
 api={initializeApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),GoogleAuthProvider:class{},
 onAuthStateChanged:(_a,fn)=>{authListener=fn;queueMicrotask(()=>fn(signedIn?{uid:'fictional-preview',email:'가상 데이터 · 이 브라우저에만 저장'}:null));},
 signInWithPopup:async()=>{signedIn=true;authListener({uid:'fictional-preview',email:'가상 데이터 · 이 브라우저에만 저장'});},signOut:async()=>{signedIn=false;authListener(null);},
 collection:coll,doc,getDoc:async ref=>snapshot(ref),getDocs:async ref=>({docs:Object.keys(data).filter(p=>p.startsWith(ref.path+'/')).map(p=>snapshot({path:p}))}),
 onSnapshot:(ref,fn)=>{const listener={ref,fn};listeners.add(listener);emit();return ()=>listeners.delete(listener);},
 setDoc:async(ref,row)=>{data[ref.path]=structuredClone(row);persist();},deleteDoc:async ref=>{delete data[ref.path];persist();},
 writeBatch:()=>{const actions=[];return {set:(ref,row)=>actions.push(()=>data[ref.path]=structuredClone(row)),delete:ref=>actions.push(()=>delete data[ref.path]),commit:async()=>{actions.forEach(fn=>fn());persist();}};},
 runTransaction:(_db,fn)=>{const task=serial.then(async()=>{const actions=[];await fn({get:async ref=>snapshot(ref),delete:ref=>actions.push(()=>delete data[ref.path]),set:(ref,row)=>actions.push(()=>data[ref.path]=structuredClone(row)),update:(ref,row)=>actions.push(()=>data[ref.path]={...data[ref.path],...structuredClone(row)})});actions.forEach(fn=>fn());persist();});serial=task.catch(()=>{});return task;}
 };
} else {
 const base='https://www.gstatic.com/firebasejs/13.4.0/';
 api={...await import(base+'firebase-app.js'),...await import(base+'firebase-auth.js'),...await import(base+'firebase-firestore.js')};
}
export const {initializeApp,getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,getFirestore,collection,doc,setDoc,deleteDoc,getDoc,getDocs,onSnapshot,writeBatch,runTransaction}=api;
