import {PREVIEW,BILLING_CLOUD_APPROVED,collection,doc,onSnapshot,runTransaction} from './data-api.mjs';
import {validateBroker,validateBilling,emptyBilling,paymentState,receivableTotals,monthlySettlements,settleMonth,telephone,snapshotKey} from './billing-core.mjs';
export function createBillingUI({$,safe,won,normalized,getState,setBusy}) {
 const enabled=PREVIEW||BILLING_CLOUD_APPROVED;
 let brokers=[],brokerLoaded=false,stop=null,brokerEditing=null,brokerOriginal=null,entryOriginal=null,selectedMonth=null,monthOriginal=null,receiptOriginal=null;
 const usable=()=>{const s=getState();return enabled&&s.user&&s.loaded&&brokerLoaded&&!s.busy;};
 const ref=(kind,id)=>doc(getState().db,'users',getState().user.uid,kind,id);
 const currentReceipt=()=>getState().records.find(r=>r.id===$('receiptEntry').value);
 const brokerPhone=()=>{const b=brokers.find(b=>b.id===$('entryBroker').value)||($('entryBroker').value===entryOriginal?.billing?.brokerId?entryOriginal.billing:null);$('entryBrokerPhone').innerHTML=b?.phone?`${safe(b.contact)} · <a href="${safe(telephone(b.phone))}">${safe(b.phone)}</a>`:'알선소를 선택하세요.';};
 // Refresh the read-only detail without resetting a draft or its conflict baseline.
 function renderReceiptSummary(r){if(!r){$('receiptSummary').textContent='운송 기록을 선택하세요.';return;}const p=paymentState(r);$('receiptSummary').textContent=`${r.billing?.name||'알선소 미지정'} · 운임 ${won(r.fare)} · ${p.status} · 잔여 ${won(p.remaining)}`;}
 function loadReceipt(){const r=currentReceipt();receiptOriginal=r?snapshotKey(r):null;renderReceiptSummary(r);if(!r)return;const p=paymentState(r);$('receiptAmount').value=p.received;$('receiptDate').value=p.actualDate;}
 function render(){
  const {records,user}=getState(),ready=usable();
  $('billingNotice').textContent=!enabled?'신규 기능은 가상 미리보기(/preview)에서 시험할 수 있습니다. 개발 Firebase 규칙 게시 승인 전까지 클라우드 알선소·입금 저장은 잠겨 있습니다.':!user?'가상 장부 시작 또는 로그인 후 사용하세요.':!brokerLoaded?'알선소 자료를 확인하는 중입니다.':PREVIEW?'가상 데이터만 입력하세요. Firebase 연결 없이 이 브라우저에 저장됩니다.':'운영 장부 전용';
  for(const id of ['brokerSave','receiptSave','settlementSave','entryBroker'])$(id).disabled=!ready;
  const selected=$('entryBroker').value;
  $('entryBroker').innerHTML='<option value="">미지정</option>'+brokers.map(b=>`<option value="${safe(b.id)}">${safe(b.name)}</option>`).join('');
  if(selected&&!brokers.some(b=>b.id===selected)&&entryOriginal?.billing?.brokerId===selected)$('entryBroker').add(new Option(entryOriginal.billing.name+' (기존 정보)',selected));
  $('entryBroker').value=selected;brokerPhone();
  $('brokers').innerHTML=brokers.length?brokers.map(b=>`<tr><td data-label="알선소">${safe(b.name)}</td><td data-label="담당자">${safe(b.contact)}</td><td data-label="전화 연결"><a href="${safe(telephone(b.phone))}">${safe(b.phone)}</a></td><td data-label="정산 방식">${b.kind==='toplogis'?'다음 달 20일':'건별'}</td><td data-label="관리"><button type="button" class="small secondary" data-broker-edit="${safe(b.id)}" ${ready?'':'disabled'}>수정</button></td></tr>`).join(''):'<tr><td colspan="5">등록된 알선소가 없습니다.</td></tr>';
  const choice=$('receiptEntry').value;
  $('receiptEntry').innerHTML='<option value="">운송 기록 선택</option>'+[...records].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<option value="${safe(r.id)}">${safe(r.date)} ${safe(r.from)} → ${safe(r.to)} · ${safe(r.billing?.name||'미지정')}</option>`).join('');
  $('receiptEntry').value=choice;$('receiptEntry').disabled=!ready;renderReceiptSummary(currentReceipt());
  try{const p=receivableTotals(records);$('receivedTotal').textContent=won(p.received);$('remainingTotal').textContent=won(p.remaining);
   $('settlements').innerHTML=monthlySettlements(records).map(g=>`<tr><td data-label="운송월">${safe(g.month)}</td><td data-label="건수">${g.rows.length}</td><td data-label="예정일">${g.due}</td><td data-label="운임 합계">${won(g.fare)}</td><td data-label="실제 입금">${won(g.received)}</td><td data-label="미수금">${won(g.remaining)}</td><td data-label="실제 입금일">${g.actualDates.join(', ')||'미확인'}</td><td data-label="관리"><button type="button" class="small" data-month="${g.month}" ${ready&&g.remaining?'':'disabled'}>잔액 입금 확인</button></td></tr>`).join('')||'<tr><td colspan="8">탑로지스 운송분이 없습니다.</td></tr>';
  }catch(e){$('receivedTotal').textContent='계산 확인 필요';$('remainingTotal').textContent='계산 확인 필요';$('settlements').innerHTML='<tr><td colspan="8">'+safe(e.message)+'</td></tr>';}
 }
 async function saveEntries(next,originals){
  next.forEach(validateBilling);
  const targetDb=getState().db,refs=new Map(next.map(row=>[row.id,ref('entries',row.id)]));
  await runTransaction(targetDb,async tx=>{
   for(const row of next){const snap=await tx.get(refs.get(row.id));if(!snap.exists()||snapshotKey(normalized({...snap.data(),id:snap.id}))!==originals.get(row.id))throw new Error('다른 화면에서 기록이 변경되었습니다. 다시 선택하세요.');}
   next.forEach(row=>tx.update(refs.get(row.id),row));
  });
 }
 async function perform(fn){if(!usable())return;setBusy(true);try{await fn();}catch(e){alert('저장 실패: '+e.message);}finally{setBusy(false);}}
 $('brokerName').addEventListener('input',()=>{if($('brokerName').value.replace(/\s/g,'')==='탑로지스')$('brokerKind').value='toplogis';});
 $('brokerForm').addEventListener('reset',()=>{brokerEditing=null;brokerOriginal=null;$('brokerSave').textContent='알선소 등록';});
 $('brokers').addEventListener('click',e=>{const btn=e.target.closest('[data-broker-edit]');if(!btn||!usable())return;const b=brokers.find(b=>b.id===btn.dataset.brokerEdit);brokerEditing=b.id;brokerOriginal=snapshotKey(b);for(const [field,key] of [['brokerName','name'],['brokerContact','contact'],['brokerPhone','phone'],['brokerKind','kind']])$(field).value=b[key];$('brokerSave').textContent='알선소 수정 저장';$('brokerForm').scrollIntoView({block:'center'});});
 $('brokerForm').addEventListener('submit',e=>{e.preventDefault();if(!usable())return;const row={id:brokerEditing||crypto.randomUUID(),name:$('brokerName').value.trim(),contact:$('brokerContact').value.trim(),phone:$('brokerPhone').value.trim(),kind:$('brokerKind').value};if(row.name.replace(/\s/g,'')==='탑로지스')row.kind='toplogis';try{validateBroker(row);}catch(e){alert(e.message);return;}const original=brokerOriginal,target=ref('brokers',row.id),targetDb=getState().db;
  perform(async()=>{await runTransaction(targetDb,async tx=>{const snap=await tx.get(target);if(original?(!snap.exists()||snapshotKey({...snap.data(),id:snap.id})!==original):snap.exists())throw new Error('알선소 정보가 변경되었습니다. 다시 선택하세요.');tx.set(target,row);});$('brokerForm').reset();alert('알선소 정보를 저장했습니다. 기존 운송 기록의 정산 정보는 보존됩니다.');});
 });
 $('entryBroker').addEventListener('change',brokerPhone);
 $('receiptEntry').addEventListener('change',loadReceipt);
 $('entries').addEventListener('click',e=>{const b=e.target.closest('[data-receipt]');if(!b||!usable())return;$('receiptEntry').value=b.dataset.receipt;loadReceipt();$('receiptForm').scrollIntoView({block:'center'});});
 $('receiptForm').addEventListener('submit',e=>{e.preventDefault();const row=currentReceipt();if(!row||!usable())return;let next;try{if($('receiptAmount').value.trim()==='')throw new Error('입금액을 입력하세요.');next=validateBilling({...row,billing:{...(row.billing||emptyBilling()),receivedAmount:Number($('receiptAmount').value),receivedDate:$('receiptDate').value}});}catch(e){alert(e.message);return;}
  perform(async()=>{await saveEntries([next],new Map([[row.id,receiptOriginal]]));receiptOriginal=snapshotKey(next);if($('receiptEntry').value===next.id)renderReceiptSummary(next);alert('입금 정보를 저장했습니다.');});
 });
 $('settlements').addEventListener('click',e=>{const b=e.target.closest('[data-month]');if(!b||!usable())return;const g=monthlySettlements(getState().records).find(g=>g.month===b.dataset.month);selectedMonth=g.month;monthOriginal=g.rows;const remaining=g.rows.filter(r=>paymentState(r).remaining>0);if(remaining.length>100){alert('한 번에 최대 100건까지 처리할 수 있습니다. 건별 입금 관리로 나누어 처리하세요.');return;}$('settlementSummary').textContent=`${g.month} 운송분 ${g.rows.length}건 · 이번 잔액 입금 ${won(g.remaining)}`;$('settlementDate').value='';$('settlementForm').classList.remove('hidden');});
 $('settlementCancel').addEventListener('click',()=>{$('settlementForm').classList.add('hidden');selectedMonth=null;monthOriginal=null;});
 $('settlementForm').addEventListener('submit',e=>{e.preventDefault();if(!usable()||!selectedMonth)return;let next;try{next=settleMonth(monthOriginal,selectedMonth,$('settlementDate').value);}catch(e){alert(e.message);return;}if(!confirm(`${selectedMonth} 운송분 ${next.length}건의 잔액이 실제 입금된 것을 확인했습니까?`))return;perform(async()=>{await saveEntries(next,new Map(monthOriginal.map(r=>[r.id,snapshotKey(r)])));$('settlementCancel').click();alert('월별 실제 입금 확인을 저장했습니다.');});});
 return {render,
  watch(){if(stop){stop();stop=null;}brokers=[];brokerLoaded=false;brokerEditing=null;entryOriginal=null;receiptOriginal=null;selectedMonth=null;monthOriginal=null;$('brokerForm').reset();$('settlementForm').classList.add('hidden');$('receiptAmount').value='';$('receiptDate').value='';$('receiptSummary').textContent='운송 기록을 선택하세요.';const {user,db}=getState();if(!enabled||!user)return;const uid=user.uid;stop=onSnapshot(collection(db,'users',uid,'brokers'),snap=>{if(getState().user?.uid!==uid)return;try{brokers=snap.docs.map(d=>validateBroker({...d.data(),id:d.id})).sort((a,b)=>a.name.localeCompare(b.name));brokerLoaded=true;render();}catch(e){brokerLoaded=false;$('billingNotice').textContent='알선소 데이터 확인 실패: '+e.message;}},e=>{brokerLoaded=false;render();$('billingNotice').textContent='알선소 조회 실패: '+e.message;});},
  editEntry(row){entryOriginal=row;const b=row.billing;if(b?.brokerId&&!brokers.some(x=>x.id===b.brokerId))$('entryBroker').add(new Option(b.name+' (기존 정보)',b.brokerId));$('entryBroker').value=b?.brokerId||'';brokerPhone();},
  resetEntry(){entryOriginal=null;$('entryBroker').value='';brokerPhone();},
  attachEntry(row,old){if(!enabled){if(old?.billing)row.billing=old.billing;return;}if(!brokerLoaded)throw new Error('알선소 정보를 먼저 확인하세요.');const id=$('entryBroker').value;if(old?.billing?.brokerId===id){row.billing=old.billing;return;}if(old?.billing?.receivedAmount>0)throw new Error('입금된 기록의 알선소는 변경할 수 없습니다.');const b=brokers.find(b=>b.id===id);if(id&&!b)throw new Error('알선소를 다시 선택하세요.');row.billing=emptyBilling(b);},
  entryDetail(row){const b=row.billing,p=paymentState(row);const current=brokers.find(x=>x.id===b?.brokerId);return `<br><span class="muted">${safe(b?.name||'알선소 미지정')} · ${safe(p.status)} · 입금 ${won(p.received)} · 미수 ${won(p.remaining)}${p.actualDate?' · 실제 '+safe(p.actualDate):''}${b?.kind==='toplogis'?' · 월별 정산':''}</span>${(current||b)?.phone?`<br><a href="${safe(telephone((current||b).phone))}">${safe((current||b).contact)} ${safe((current||b).phone)}</a>`:''} <button type="button" class="small secondary" data-receipt="${safe(row.id)}" ${usable()?'':'disabled'}>입금 관리</button>`;}
 };
}
