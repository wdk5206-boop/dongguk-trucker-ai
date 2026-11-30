import {validDate,validateEntry,checkedNumber,MAX_AMOUNT} from './ledger-core.mjs';
export function amount(value) { if(!Number.isSafeInteger(value)||value<0)throw new Error('금액은 0 이상 안전한 정수여야 합니다.'); return value; }
export function validId(id) { return typeof id==='string' && id.length>0 && id.length<=180 && !id.includes('/'); }
export function validateBroker(b) {
 if(!b || !validId(b.id))throw new Error('알선소 ID를 확인하세요.');
 for(const [key,max] of [['name',80],['contact',80],['phone',30]])if(typeof b[key]!=='string'||!b[key].trim()||b[key].length>max)throw new Error('알선소 이름·담당자·전화번호를 입력하세요.');
 if(!/^[0-9+() -]{3,30}$/.test(b.phone))throw new Error('전화번호 형식을 확인하세요.');
 if(!['general','toplogis'].includes(b.kind))throw new Error('정산 방식을 확인하세요.');
 if(b.name.replace(/\s/g,'')==='탑로지스'&&b.kind!=='toplogis')throw new Error('탑로지스는 월별 정산을 사용합니다.');
 return b;
}
export function emptyBilling(broker) {
 return {brokerId:broker?.id||'',name:broker?.name||'',contact:broker?.contact||'',phone:broker?.phone||'',kind:broker?.kind||'general',receivedAmount:0,receivedDate:''};
}
export function validateBilling(row) {
 validateEntry(row);
 const b=row.billing;if(b===undefined)return row;
 if(!b || typeof b!=='object' || Array.isArray(b) || Object.keys(b).sort().join(',')!==Object.keys(emptyBilling()).sort().join(','))throw new Error('입금 정보 형식을 확인하세요.');
 if(b.brokerId==='') { if(b.name!==''||b.contact!==''||b.phone!==''||b.kind!=='general')throw new Error('알선소 정보를 확인하세요.'); }
 else validateBroker({id:b.brokerId,name:b.name,contact:b.contact,phone:b.phone,kind:b.kind});
 if(b.kind==='toplogis')dueDate(row.date);
 amount(b.receivedAmount);
 if(b.receivedAmount>row.fare)throw new Error('입금액보다 운임을 낮출 수 없으며 초과입금은 저장할 수 없습니다.');
 if(b.receivedAmount===0 ? b.receivedDate!=='' : !validDate(b.receivedDate))throw new Error('입금액이 있으면 실제 입금일을 입력하세요. 0원이면 입금일을 비워 주세요.');
 return row;
}
export function paymentState(row) {
 validateBilling(row);const received=row.billing?.receivedAmount||0,remaining=row.fare-received;
 return {received,remaining,status:row.fare===0?'청구 없음':remaining===0?'입금 완료':received>0?'부분입금':'미입금',actualDate:row.billing?.receivedDate||''};
}
export function withReceipt(row,receivedAmount,receivedDate) { return validateBilling({...row,billing:{...(row.billing||emptyBilling()),receivedAmount,receivedDate}}); }
export function dueDate(date) {
 if(!validDate(date))throw new Error('운송 날짜를 확인하세요.');
 let [y,m]=date.split('-').map(Number);if(m===12){y++;m=1;}else m++;
 if(y>9999)throw new Error('정산 예정일이 지원 날짜 범위를 넘습니다.');
 return `${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-20`;
}
export function receivableTotals(rows) {
 let received=0n,remaining=0n;
 for(const row of rows){const p=paymentState(row);received+=BigInt(p.received);remaining+=BigInt(p.remaining);}
 return {received:checkedNumber(received),remaining:checkedNumber(remaining)};
}
export function monthlySettlements(rows) {
 const groups=new Map();
 for(const row of rows.filter(r=>r.billing?.kind==='toplogis')) {
  validateBilling(row);const month=row.date.slice(0,7);
  if(!groups.has(month))groups.set(month,{month,due:dueDate(row.date),rows:[],fare:0n,received:0n,remaining:0n,actualDates:new Set()});
  const g=groups.get(month),p=paymentState(row);g.rows.push(row);g.fare+=BigInt(row.fare);g.received+=BigInt(p.received);g.remaining+=BigInt(p.remaining);if(p.actualDate)g.actualDates.add(p.actualDate);
 }
 return [...groups.values()].map(g=>({...g,fare:checkedNumber(g.fare),received:checkedNumber(g.received),remaining:checkedNumber(g.remaining),actualDates:[...g.actualDates].sort()})).sort((a,b)=>b.month.localeCompare(a.month));
}
export function settleMonth(rows,month,date) {
 if(!validDate(date))throw new Error('실제 입금일을 입력하세요.');
 const group=monthlySettlements(rows).find(g=>g.month===month);if(!group)throw new Error('정산할 운송분이 없습니다.');
 return group.rows.filter(r=>paymentState(r).remaining>0).map(r=>withReceipt(r,r.fare,date));
}
export function telephone(phone) { return 'tel:'+String(phone).replace(/[^0-9+]/g,''); }

// Firestore may return map fields in a different insertion order.
export function snapshotKey(value) {
 if(Array.isArray(value))return JSON.stringify(value.map(v=>JSON.parse(snapshotKey(v))));
 if(value && typeof value==='object')return JSON.stringify(Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(snapshotKey(value[k]))])));
 return JSON.stringify(value);
}
