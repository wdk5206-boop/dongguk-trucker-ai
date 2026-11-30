import {PREVIEW,MAINTENANCE_CLOUD_APPROVED,collection,doc,onSnapshot,runTransaction} from './data-api.mjs';
import {snapshotKey} from './billing-core.mjs';
import {MAJOR_ITEMS,validateMaintenance,maintenanceFingerprint,maintenanceTotal,maintenanceSchedules,businessTotals,businessMonths,telephone} from './maintenance-core.mjs';
import {parseMaintenance,todayISO} from './input-parser.mjs';
import {installSpeechInput} from './speech-input.mjs';
export function createMaintenanceUI({$,safe,won,getState,setBusy,refresh}) {
 const enabled=PREVIEW||MAINTENANCE_CLOUD_APPROVED;
 let rows=[],loaded=false,stop=null,error='',editing=null,original=null,draftId=crypto.randomUUID();
 const ready=()=>{const s=getState();return enabled&&loaded&&s.user&&s.loaded&&!s.busy;};
 const fields={maintenanceDate:'date',maintenanceKm:'odometer',maintenanceItem:'item',maintenanceParts:'parts',maintenanceShop:'shop',maintenancePhone:'phone',maintenanceCost:'cost',maintenanceMemo:'memo',maintenanceCycleMonths:'cycleMonths',maintenanceCycleKm:'cycleKm'};
 $('maintenanceItems').innerHTML=MAJOR_ITEMS.map(x=>`<option value="${safe(x)}"></option>`).join('');
 $('maintenanceMonth').value=todayISO().slice(0,7);$('maintenanceYear').value=todayISO().slice(0,4);$('maintenanceDate').value=todayISO();
 function reset(){editing=null;original=null;draftId=crypto.randomUUID();$('maintenanceConfirmed').checked=false;}
 function render(){
  const s=getState(),usable=ready(),visible=s.user&&loaded?rows:[];
  $('maintenanceNotice').textContent=!enabled?'정비 기능은 가상 미리보기에서 먼저 사용할 수 있습니다. 신규 개발 Firebase 규칙 게시 승인 전까지 정비 클라우드 연결·저장은 잠겨 있습니다.':!s.user?'가상 장부 시작 또는 로그인 후 정비 기능을 사용할 수 있습니다.':error?'정비 조회 실패: '+error:!loaded?'정비 기록 조회 중입니다.':'정비 기록은 해당 월의 사업 지출에 한 번만 합산됩니다.';
  $('maintenanceSave').disabled=!usable||!$('maintenanceConfirmed').checked;$('maintenanceSave').textContent=editing?'확인 후 정비 수정 저장':'확인 후 정비 기록 저장';$('maintenanceReset').disabled=s.busy;$('maintenanceCancel').classList.toggle('hidden',!editing);
  const search=$('maintenanceSearch').value.replace(/\s/g,'').toLowerCase();
  const filtered=[...visible].filter(r=>r.item.replace(/\s/g,'').toLowerCase().includes(search)).sort((a,b)=>b.date.localeCompare(a.date)||b.odometer-a.odometer);
  $('maintenanceEntries').innerHTML=filtered.map(r=>`<tr><td data-label="날짜">${safe(r.date)}</td><td data-label="주행거리">${r.odometer.toLocaleString('ko-KR')}km</td><td data-label="정비 항목">${safe(r.item)}</td><td data-label="교환 부품">${safe(r.parts)||'—'}</td><td data-label="업체·전화">${safe(r.shop)||'—'}${r.phone?`<br><a href="${safe(telephone(r.phone))}">${safe(r.phone)}</a>`:''}</td><td data-label="비용">${won(r.cost)}</td><td data-label="메모">${safe(r.memo)||'—'}</td><td data-label="관리"><button class="small secondary" type="button" data-maintenance-edit="${safe(r.id)}" ${usable?'':'disabled'}>수정</button> <button class="small danger" type="button" data-maintenance-delete="${safe(r.id)}" ${usable?'':'disabled'}>삭제</button></td></tr>`).join('')||'<tr><td colspan="8">'+(!s.user?'로그인 후 기록이 표시됩니다.':!loaded?'정비 기록 확인 대기 중입니다.':'검색한 정비 기록이 없습니다.')+'</td></tr>';
  try{
   const month=$('maintenanceMonth').value,year=$('maintenanceYear').value;
   $('maintenanceMonthlyTotal').textContent=loaded?won(maintenanceTotal(visible.filter(r=>r.date.startsWith(month+'-')))):'확인 대기';
   $('maintenanceYearlyTotal').textContent=loaded?won(maintenanceTotal(visible.filter(r=>r.date.slice(0,4)===String(year).padStart(4,'0')))):'확인 대기';
   $('maintenanceSchedule').innerHTML=maintenanceSchedules(visible).map(r=>`<tr><td data-label="항목">${safe(r.item)}</td><td data-label="최근 날짜">${r.lastDate}</td><td data-label="최근 거리">${r.lastKm.toLocaleString('ko-KR')}km</td><td data-label="다음 날짜">${r.nextDate||'개월 주기 미설정'}</td><td data-label="다음 거리">${r.nextKm===null?'거리 주기 미설정':r.nextKm.toLocaleString('ko-KR')+'km'}</td></tr>`).join('')||'<tr><td colspan="5">정비 기록과 교환주기를 입력하면 표시됩니다.</td></tr>';
   if(!loaded||!s.loaded){for(const id of ['businessMaintenanceCost','businessTotalCost','businessNet'])$(id).textContent=s.user?'정비 확인 대기':'로그인 필요';$('businessMonthly').innerHTML='<tr><td colspan="6">정비 데이터 확인 후 사업 합계를 표시합니다.</td></tr>';}
   else{const totals=businessTotals(s.records,visible);$('businessMaintenanceCost').textContent=won(totals.maintenance);$('businessTotalCost').textContent=won(totals.cost);$('businessNet').textContent=won(totals.net);$('businessMonthly').innerHTML=businessMonths(s.records,visible).map(t=>`<tr><td data-label="월">${t.month}</td><td data-label="운임">${won(t.fare)}</td><td data-label="운송 지출">${won(t.transport)}</td><td data-label="정비 지출">${won(t.maintenance)}</td><td data-label="사업 총지출">${won(t.cost)}</td><td data-label="사업 수익">${won(t.net)}</td></tr>`).join('')||'<tr><td colspan="6">사업 기록이 없습니다.</td></tr>';}
   $('maintenanceError').textContent='';
  }catch(e){$('maintenanceError').textContent=e.message;for(const id of ['businessMaintenanceCost','businessTotalCost','businessNet','maintenanceMonthlyTotal','maintenanceYearlyTotal'])$(id).textContent='계산 확인 필요';$('businessMonthly').innerHTML='<tr><td colspan="6">합계 범위를 확인하세요.</td></tr>';}
 }
 $('maintenanceSearch').addEventListener('input',render);for(const id of ['maintenanceMonth','maintenanceYear'])$(id).addEventListener('change',render);
 $('maintenanceForm').addEventListener('input',e=>{if(e.target.id!=='maintenanceConfirmed')$('maintenanceConfirmed').checked=false;$('maintenanceSave').disabled=!ready()||!$('maintenanceConfirmed').checked;});
 $('maintenanceForm').addEventListener('reset',()=>{reset();setTimeout(()=>{$('maintenanceDate').value=todayISO();render();},0);});
 $('maintenanceCancel').addEventListener('click',()=>{$('maintenanceForm').reset();});
 $('maintenanceParse').addEventListener('click',()=>{
  const text=$('maintenanceText').value.trim();if(!text){$('maintenanceParseStatus').textContent='정비 내용을 입력하세요.';return;}
  const parsed=parseMaintenance(text);for(const [id,key]of Object.entries(fields))$(id).value=parsed.values[key]??'';
  const labels={date:'날짜',odometer:'누적 주행거리',cost:'정비 비용',item:'정비 항목',shop:'정비업체',parts:'교환 부품',phone:'전화번호'};
  $('maintenanceConfirmed').checked=false;render();$('maintenanceParseStatus').textContent='분류: '+(parsed.found.map(key=>labels[key]||key).join(', ')||'없음')+' · 확인 필요: '+(parsed.issues.join('; ')||'필수 항목과 금액을 확인하세요.')+' · 누락된 업체·부품·교환주기는 자동으로 만들지 않습니다.';
  $('maintenanceForm').scrollIntoView({block:'start',behavior:'smooth'});
 });
 installSpeechInput({start:$('maintenanceVoiceStart'),stop:$('maintenanceVoiceStop'),status:$('maintenanceVoiceStatus'),target:$('maintenanceText'),onFinal:()=>$('maintenanceParse').click()});
 $('maintenanceEntries').addEventListener('click',async e=>{
  if(!ready())return;const edit=e.target.closest('[data-maintenance-edit]'),del=e.target.closest('[data-maintenance-delete]');if(!edit&&!del)return;
  const row=rows.find(r=>r.id===(edit?.dataset.maintenanceEdit||del?.dataset.maintenanceDelete));if(!row)return;
  if(edit){editing=row.id;original=snapshotKey(row);for(const [id,key]of Object.entries(fields))$(id).value=key.startsWith('cycle')&&!row[key]?'':row[key];$('maintenanceConfirmed').checked=false;render();$('maintenanceForm').scrollIntoView({block:'start'});return;}
  if(!confirm(`${row.date} ${row.item} 정비 기록 ${won(row.cost)}을 삭제하시겠습니까? 사업 지출 합계에서도 제외됩니다.`))return;
  const {db,user}=getState(),ref=doc(db,'users',user.uid,'maintenance',row.id),expected=snapshotKey(row);setBusy(true);
  try{await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snapshotKey(snap.data())!==expected)throw Error('정비 기록이 다른 화면에서 변경되었습니다. 다시 확인하세요.');tx.delete(ref);});if(editing===row.id)$('maintenanceForm').reset();}catch(e){alert('정비 삭제 실패: '+e.message);}finally{setBusy(false);}
 });
 $('maintenanceForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!ready())return;if(!$('maintenanceConfirmed').checked){alert('분류 결과와 입력 내용을 확인한 뒤 확인란을 선택하세요.');return;}
  const row={id:editing||draftId};for(const [id,key]of Object.entries(fields)){const value=$(id).value.trim();if(['odometer','cost'].includes(key)&&!value){alert('주행거리와 정비비를 직접 확인하세요.');return;}row[key]=['odometer','cost','cycleMonths','cycleKm'].includes(key)?Number(value):value;}
  try{validateMaintenance(row);if(rows.some(r=>r.id!==row.id&&maintenanceFingerprint(r)===maintenanceFingerprint(row)))throw Error('같은 내용의 정비 기록이 이미 있습니다. 기존 기록을 확인하세요.');businessTotals(getState().records,[...rows.filter(r=>r.id!==row.id),row]);}catch(e){alert(e.message);return;}
  const {db,user}=getState(),uid=user.uid,ref=doc(db,'users',uid,'maintenance',row.id),editingThis=!!editing,expected=original;setBusy(true);
  try{await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(editingThis){if(!snap.exists()||snapshotKey(snap.data())!==expected)throw Error('정비 기록이 다른 화면에서 변경되었습니다. 다시 선택하세요.');tx.update(ref,row);}else{if(snap.exists()){if(snapshotKey(snap.data())===snapshotKey(row))return;throw Error('이미 사용 중인 정비 ID입니다.');}tx.set(ref,row);}});if(getState().user?.uid===uid){$('maintenanceForm').reset();alert('정비 기록을 저장했습니다. 사업 지출 합계를 갱신했습니다.');}}catch(e){alert('정비 저장 실패: '+e.message);}finally{setBusy(false);}
 });
 return {render,watch(){if(stop)stop();stop=null;rows=[];loaded=false;error='';$('maintenanceForm').reset();const {user,db}=getState();if(!enabled||!user)return;const uid=user.uid;stop=onSnapshot(collection(db,'users',uid,'maintenance'),snapshot=>{if(getState().user?.uid!==uid)return;try{rows=snapshot.docs.map(d=>validateMaintenance({...d.data(),id:d.id}));loaded=true;error='';}catch(e){rows=[];loaded=false;error=e.message;}refresh();},e=>{if(getState().user?.uid!==uid)return;rows=[];loaded=false;error=e.message;refresh();});}};
}
