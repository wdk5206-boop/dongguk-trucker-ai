import {firebaseConfig,assertDevelopmentConfig,CLOUD_CONNECTION_APPROVED} from './dev-config.mjs';
import {validDate,validateEntry,entryCost,ledgerTotals,proposedRows} from './ledger-core.mjs';

import {PREVIEW,BILLING_CLOUD_APPROVED,initializeApp,getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,getFirestore,collection,doc,setDoc,deleteDoc,getDoc,getDocs,onSnapshot,writeBatch,runTransaction} from './data-api.mjs';
import {validateBilling,paymentState,snapshotKey} from './billing-core.mjs';
import {createBillingUI} from './billing-ui.mjs';
import {createMaintenanceUI} from './maintenance-ui.mjs';
import {installSpeechInput} from './speech-input.mjs';
import {parseFreightText as parseFreight} from './input-parser.mjs';
// Firebase 콘솔 > 프로젝트 설정 > 내 앱 > 웹 앱 SDK 설정에서 아래 값을 복사하세요.
// 이 웹 앱 설정은 공개 클라이언트 설정이며, 데이터 보호는 Firestore 보안 규칙으로 합니다.
const LOCAL_KEY='dongguk-trucker-ledger-v1';
const $=id=>document.getElementById(id);
const won=n=>Number(n).toLocaleString('ko-KR')+'원';
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cost=entryCost;
let records=[],user=null,unsubscribe=null,db=null,auth=null,loaded=false,busy=false,editingId=null,editingOriginal=null;
function status(s){$('authStatus').textContent=s}
function localRecords(){try{const a=JSON.parse(localStorage.getItem(LOCAL_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function normalized(r){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id||r.id.includes('/'))return null;
 const nums=['fare','fuel','toll','meal','other'];if(nums.some(k=>!Number.isSafeInteger(Number(r[k]))||Number(r[k])<0))return null;
 if(!validDate(r.date))return null;
 try{return validateBilling({...(r.billing!==undefined?{billing:r.billing}:{}),id:r.id,date:r.date,from:String(r.from||''),to:String(r.to||''),fare:Number(r.fare),fuel:Number(r.fuel),toll:Number(r.toll),meal:Number(r.meal),other:Number(r.other),memo:String(r.memo||'')});}catch{return null;}
}
function render(){
 const sorted=[...records].sort((a,b)=>b.date.localeCompare(a.date));
 $('entries').innerHTML=!user?'<tr><td colspan="7">로그인 후 기록이 표시됩니다.</td></tr>':!loaded?'<tr><td colspan="7">클라우드 기록을 불러오는 중입니다.</td></tr>':sorted.length?sorted.map(r=>`<tr><td>${safe(r.date)}</td><td>${safe(r.from)} → ${safe(r.to)}</td><td class="num">${won(r.fare)}</td><td class="num">${won(cost(r))}</td><td class="num ${r.fare-cost(r)<0?'negative':'positive'}">${won(r.fare-cost(r))}</td><td>${safe(r.memo)}${billingUI.entryDetail(r)}</td><td><button class="small secondary" data-edit="${safe(r.id)}" type="button" ${busy?'disabled':''}>수정</button> <button class="small danger" data-delete="${safe(r.id)}" type="button" ${busy?'disabled':''}>삭제</button></td></tr>`).join(''):'<tr><td colspan="7">아직 저장한 기록이 없습니다.</td></tr>';
 let totals=null,rangeError='';
 try{totals=ledgerTotals(records);}catch(error){rangeError=error.message;}
 $('totalFare').textContent=totals?won(totals.fare):'범위 초과';$('totalCost').textContent=totals?won(totals.cost):'범위 초과';$('totalNet').textContent=totals?won(totals.net):'범위 초과';
 $('dataWarning').textContent=rangeError;$('dataWarning').classList.toggle('hidden',!rangeError);
 $('saveBtn').textContent=editingId?'수정 내용 저장':'기록 저장하기';
 $('formHeading').textContent=editingId?'운송 기록 수정':'운송 기록 입력';
 $('cancelEditBtn').classList.toggle('hidden',!editingId);$('cancelEditBtn').disabled=busy;$('resetBtn').disabled=busy;$('logoutBtn').disabled=busy;
 $('saveBtn').disabled=!user||!loaded||busy;$('exportCsv').disabled=!user||!loaded||!records.length;
 $('clearAll').disabled=!user||!loaded||!records.length||busy;
 billingUI.render();maintenanceUI.render();
 const local=PREVIEW?[]:localRecords();$('migrationPanel').classList.toggle('hidden',!user||!loaded||!local.length);
 $('migrationText').textContent=`이 브라우저에 기존 기록 ${local.length}건이 있습니다. 클라우드에 복사할 수 있습니다.`;
 $('importBtn').disabled=true;
}
function setToday(){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),part=type=>parts.find(value=>value.type===type).value;$('date').value=`${part('year')}-${part('month')}-${part('day')}`}
function exportRows(rows,prefix){
 if(!rows.length){alert('백업할 기록이 없습니다.');return}
 const cols=['날짜','상차지','하차지','운임','주유비','톨비','식대','기타비용','총지출','운행수익','메모','알선소','담당자','전화번호','정산방식','입금상태','누적입금액','잔여미수금','최근실제입금일'];
 const escapeCsv=v=>'"'+String(v).replace(/"/g,'""')+'"';
 const safeCsv=v=>{const s=String(v);return /^[\s]*[=+\-@]/.test(s)?"'"+s:s};
 const lines=rows.map(r=>[r.date,r.from,r.to,r.fare,r.fuel,r.toll,r.meal,r.other,cost(r),r.fare-cost(r),r.memo,r.billing?.name||'',r.billing?.contact||'',r.billing?.phone||'',r.billing?.kind==='toplogis'?'탑로지스 월별':'건별',paymentState(r).status,paymentState(r).received,paymentState(r).remaining,paymentState(r).actualDate].map(v=>escapeCsv(safeCsv(v))).join(','));
 const blob=new Blob(['\uFEFF'+[cols.map(escapeCsv).join(','),...lines].join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=prefix+'_'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function entryCollection(){return collection(db,'users',user.uid,'entries')}
function beginWatch(){
 if(unsubscribe){unsubscribe();unsubscribe=null}
 loaded=false;records=[];render();
 const watchedUid=user.uid;
 unsubscribe=onSnapshot(entryCollection(),snap=>{
  if(user?.uid!==watchedUid)return;
  const loadedRows=snap.docs.map(d=>normalized({...d.data(),id:d.id}));
  if(loadedRows.some(row=>!row)){loaded=false;status('유효하지 않은 기록이 있습니다. 원본은 보존했으며 저장을 잠갔습니다.');render();return;}
  records=loadedRows;loaded=true;
  status(`연결됨 · ${user.email||'구글 계정'} · ${PREVIEW?'가상 운송 기록':'클라우드 기록'} ${records.length}건`);render();
 },err=>{loaded=false;status((PREVIEW?'가상 기록':'클라우드 기록')+' 읽기 실패: '+err.message);render()});
}
const billingUI=createBillingUI({$,safe,won,normalized,getState:()=>({records,user,loaded,busy,db}),setBusy:value=>{busy=value;render();}});
const maintenanceUI=createMaintenanceUI({$,safe,won,getState:()=>({records,user,loaded,busy,db}),setBusy:value=>{busy=value;render();},refresh:render});
installSpeechInput({start:$('freightVoiceStart'),stop:$('freightVoiceStop'),status:$('freightVoiceStatus'),target:$('chatEntry'),onFinal:()=>$('parseEntry').click()});
if(PREVIEW){
 $('loginBtn').textContent='가상 장부 시작';$('logoutBtn').textContent='가상 장부 닫기';$('environmentNote').textContent='가상 데이터 미리보기 · Firebase 통신 없음 · 이 브라우저에만 저장';
 document.title='동국 트럭커 AI 1.3 | 가상 운송장부';
 $('connectionHeading').textContent='가상 장부 · 이 브라우저에서만 사용';
 $('connectionNote').textContent='이 브라우저의 가상 기록만 표시합니다. 실제 계정 로그인이나 Firebase 연결은 사용하지 않습니다.';
 $('totalsNote').textContent='이 브라우저의 가상 운송 기록 전체 합계입니다. 정비비는 위 사업 수익·지출에서 별도로 반영합니다.';
 $('businessNote').textContent='사업 수익 = 운임 합계 − 운송 지출 − 정비 지출. 정비비는 한 번만 집계하며 입금·미수금 계산과는 별개입니다.';
 $('storageNote').textContent='가상 시험 기록은 이 브라우저에만 저장됩니다. 브라우저 데이터 삭제 시 사라질 수 있으므로 중요한 실제 자료는 입력하지 마세요.';
 $('versionNote').textContent='동국 트럭커 AI 1.3 · 가상 장부 미리보기';
}
setToday();render();
// Safety lock: keep disabled until the development project is reviewed.
let configured=false;
try{configured=(PREVIEW||CLOUD_CONNECTION_APPROVED)&&assertDevelopmentConfig(firebaseConfig,location.hostname,location.port);}catch(error){status(error.message);}
if(!configured){status('운영 주소 또는 프로젝트 확인 실패: Firebase 연결을 차단했습니다. 로그인·클라우드 조회·저장은 사용할 수 없습니다.');}
else{
 try{
  const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  $('loginBtn').disabled=false;status(PREVIEW?'가상 장부 시작을 누르면 이 브라우저의 가상 기록을 확인할 수 있습니다.':'구글 로그인 후 클라우드 장부를 사용할 수 있습니다.');
  onAuthStateChanged(auth,u=>{
   if(unsubscribe){unsubscribe();unsubscribe=null}
   user=u;loaded=false;records=[];cancelEditing();billingUI.watch();maintenanceUI.watch();
   $('loginBtn').classList.toggle('hidden',!!u);$('logoutBtn').classList.toggle('hidden',!u);
   if(u){status(PREVIEW?'가상 기록을 불러오는 중…':'클라우드 연결 중…');beginWatch()}else{status(PREVIEW?'가상 장부를 시작하지 않았습니다.':'로그인하지 않았습니다.');render()}
  });
 }catch(err){status((PREVIEW?'가상 장부':'Firebase')+' 초기화 실패: '+err.message)}
}
$('loginBtn').addEventListener('click',async()=>{
 if(!auth)return;
 try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){alert('로그인 실패: '+e.message+'\n팝업 차단 여부와 Firebase 승인 도메인을 확인하세요.')}
});
$('logoutBtn').addEventListener('click',async()=>{try{await signOut(auth)}catch(e){alert('로그아웃 실패: '+e.message)}});
// Offline phrase parser. This is not a connection to ChatGPT or an AI service.
$('parseEntry').addEventListener('click',()=>{
 const text=$('chatEntry').value.trim();if(!text){$('parseStatus').textContent='운송 내용을 먼저 입력해 주세요.';return}
 const parsed=parseFreight(text);
 for(const [key,value] of Object.entries(parsed.values))$(key).value=value;
 // Never silently convert an unspecified expense into a recorded zero.
 for(const key of ['fuel','toll','meal','other'])if(parsed.values[key]===undefined)$(key).value='';
 if(parsed.values.fare===undefined)$('fare').value='';
 if(!parsed.values.date)$('date').value='';
 if(!parsed.values.routeFrom){$('routeFrom').value='';$('routeTo').value=''}
 $('memo').value='';
 $('parseStatus').textContent='인식: '+(parsed.found.join(', ')||'없음')+' | 확인 필요: '+(parsed.issues.join('; ')||'없음')+'. 아래 입력칸을 확인하고 저장 버튼을 눌러주세요.';
 $('entryForm').scrollIntoView({behavior:'smooth',block:'start'});
});


function cancelEditing(){editingId=null;editingOriginal=null;billingUI.resetEntry();}
$('entryForm').addEventListener('reset',()=>{cancelEditing();setTimeout(()=>{setToday();render();},0);});
$('cancelEditBtn').addEventListener('click',()=>{$('entryForm').reset();});
$('entries').addEventListener('click',e=>{
 const button=e.target.closest('[data-edit]');if(!button||!user||!loaded||busy)return;
 const row=records.find(r=>r.id===button.dataset.edit);if(!row)return;
 editingId=row.id;editingOriginal=snapshotKey(row);billingUI.editEntry(row);
 for(const [field,key] of [['date','date'],['routeFrom','from'],['routeTo','to'],['fare','fare'],['fuel','fuel'],['toll','toll'],['meal','meal'],['other','other'],['memo','memo']])$(field).value=row[key];
 render();$('entryForm').scrollIntoView({behavior:'smooth',block:'start'});
});
$('entryForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!user||!loaded||busy)return;
 const get=id=>$(id).value.trim(),num=id=>Number(get(id));
 if(['fare','fuel','toll','meal','other'].some(id=>get(id)==='')){alert('입력하지 않은 금액을 확인해 주세요.');return;}
 const row={id:editingId||crypto.randomUUID(),date:get('date'),from:get('routeFrom'),to:get('routeTo'),fare:num('fare'),fuel:num('fuel'),toll:num('toll'),meal:num('meal'),other:num('other'),memo:get('memo')};
 try{billingUI.attachEntry(row,editingId?records.find(r=>r.id===editingId):null);validateBilling(row);ledgerTotals(proposedRows(records,row));}catch(error){alert(error.message);return;}
 const uid=user.uid,ref=doc(db,'users',uid,'entries',row.id),wasEditing=!!editingId,original=editingOriginal;
 busy=true;render();
 try{
  await runTransaction(db,async transaction=>{
   const snapshot=await transaction.get(ref);
   if(wasEditing){
    if(!snapshot.exists())throw new Error('이 기록은 다른 기기에서 삭제되었습니다.');
    if(snapshotKey(normalized({...snapshot.data(),id:snapshot.id}))!==original)throw new Error('다른 기기에서 수정한 기록입니다. 목록에서 다시 수정해 주세요.');
    transaction.update(ref,row);
   }else{
    if(snapshot.exists())throw new Error('중복 기록 ID입니다. 다시 시도해 주세요.');
    transaction.set(ref,row);
   }
  });
  if(user?.uid===uid){$('entryForm').reset();alert(wasEditing?'수정 내용이 저장되었습니다.':PREVIEW?'가상 운송 기록을 이 브라우저에 저장했습니다.':'운송 기록을 운영 장부에 저장했습니다.');}
 }catch(error){alert('저장 실패: '+error.message);}finally{busy=false;render();}
});
$('entries').addEventListener('click',async e=>{
 const btn=e.target.closest('[data-delete]');if(!btn||!user||!loaded||busy)return;
 const id=btn.dataset.delete;if(!confirm('이 클라우드 기록을 삭제하시겠습니까?'))return;
 const ref=doc(entryCollection(),id);busy=true;render();try{await deleteDoc(ref);if(editingId===id)$('entryForm').reset();}catch(err){alert('삭제 실패: '+err.message)}finally{busy=false;render()}
});
$('clearAll').addEventListener('click',async()=>{
 if(!user||!loaded||busy||!records.length)return;
 if(!confirm(`클라우드 기록 ${records.length}건을 모두 삭제하시겠습니까? 복구할 수 없습니다. 먼저 CSV 백업을 권장합니다.`))return;
 if(prompt('삭제를 확정하려면 "전체삭제"라고 입력하세요.')!=='전체삭제')return;
 busy=true;render();try{
  const ids=records.map(r=>r.id);
  for(let i=0;i<ids.length;i+=400){const batch=writeBatch(db);ids.slice(i,i+400).forEach(id=>batch.delete(doc(entryCollection(),id)));await batch.commit()}
  alert('클라우드 기록 삭제가 완료되었습니다.');
 }catch(err){alert('일부 기록 삭제에 실패했을 수 있습니다. 현재 목록을 확인하세요: '+err.message)}finally{busy=false;render()}
});
$('exportCsv').addEventListener('click',()=>exportRows(records,'동국트럭커_클라우드장부'));
$('localBackupBtn').addEventListener('click',()=>exportRows(localRecords().map(normalized).filter(Boolean),'동국트럭커_기존장부'));
$('importBtn').addEventListener('click',async()=>{
 alert('기존 로컬 장부의 클라우드 복사는 별도 승인 후 진행합니다.');return;
 if(!user||!loaded||busy)return;
 const old=localRecords().map(normalized).filter(Boolean);
 if(!old.length){alert('가져올 기존 기록이 없습니다.');return}
 try{const merged=new Map(records.map(row=>[row.id,row]));for(const row of old)if(!merged.has(row.id))merged.set(row.id,row);ledgerTotals([...merged.values()]);}catch(error){alert(error.message);return;}
 if(!confirm(`기존 장부 ${old.length}건을 현재 로그인 계정의 클라우드로 복사하시겠습니까? 기존 브라우저 기록은 그대로 보존됩니다.`))return;
 busy=true;render();let copied=0,skipped=0;
 try{
  // Firestore batch는 최대 500개 쓰기이므로 200건씩 처리합니다.
  for(let i=0;i<old.length;i+=200){
   const chunk=old.slice(i,i+200),batch=writeBatch(db);let count=0;
   for(const r of chunk){const ref=doc(entryCollection(),r.id),existing=await getDoc(ref);if(existing.exists()){skipped++;continue}batch.set(ref,r);count++}
   if(count){await batch.commit();copied+=count}
  }
  alert(`클라우드 복사 완료: ${copied}건 추가, ${skipped}건 중복 제외. 기존 브라우저 기록은 유지됩니다.`);
 }catch(err){alert(`복사 중 오류: ${err.message}\n현재까지 ${copied}건이 복사됐을 수 있습니다. 목록을 확인하세요.`)}finally{busy=false;render()}
});

$('checkIsolation').addEventListener('click',()=>{try{assertDevelopmentConfig(firebaseConfig,location.hostname,location.port);$('isolationResult').textContent='확인됨: dongguk-trucker-ai 운영 프로젝트와 승인된 운영 주소만 허용합니다.';}catch(error){$('isolationResult').textContent=error.message;}});
