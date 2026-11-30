import {validDate,checkedNumber,ledgerTotals} from './ledger-core.mjs';
import {validId,snapshotKey,telephone} from './billing-core.mjs';
export {telephone};
export const MAJOR_ITEMS=['엔진오일 교환','미션오일 교환','데후오일 교환','타이어 교환','브레이크 정비','판스프링 교환','배터리 교환'];
export const MAINTENANCE_FIELDS=['id','date','odometer','item','parts','shop','phone','cost','memo','cycleMonths','cycleKm'];
export function monthAfter(date,months) {
 if(!validDate(date)||!Number.isInteger(months)||months<0||months>1200)throw Error('날짜와 교환주기를 확인하세요.');
 const [y,m,d]=date.split('-').map(Number),n=(y-1)*12+m-1+months,year=Math.floor(n/12)+1,month=n%12+1;
 if(year>9999)throw Error('예정일이 지원하는 날짜 범위를 넘습니다.');
 const leap=year%4===0&&(year%100!==0||year%400===0),last=month===2?(leap?29:28):[4,6,9,11].includes(month)?30:31;
 return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;
}
export function validateMaintenance(row) {
 if(!row||Object.keys(row).sort().join()!==[...MAINTENANCE_FIELDS].sort().join()||!validId(row.id))throw Error('정비 기록 형식을 확인하세요.');
 if(!validDate(row.date))throw Error('실제로 존재하는 정비 날짜를 입력하세요.');
 for(const [k,max]of [['item',80],['parts',160],['shop',80],['phone',30],['memo',300]])if(typeof row[k]!=='string'||row[k].length>max||(k==='item'&&!row[k].trim()))throw Error('정비 항목 및 입력 길이를 확인하세요.');
 if(row.phone&&!/^(?=.*\d)[0-9+() -]{3,30}$/.test(row.phone))throw Error('정비업체 전화번호를 확인하세요.');
 for(const k of ['odometer','cost','cycleKm'])if(!Number.isSafeInteger(row[k])||row[k]<0)throw Error('주행거리·비용·교환주기는 0 이상 안전한 정수여야 합니다.');
 if(!Number.isInteger(row.cycleMonths)||row.cycleMonths<0||row.cycleMonths>1200)throw Error('개월 주기는 0~1200개월로 입력하세요.');
 if(row.cycleMonths)monthAfter(row.date,row.cycleMonths);
 checkedNumber(BigInt(row.odometer)+BigInt(row.cycleKm));return row;
}
export function uniqueMaintenance(rows) {
 const map=new Map();for(const r of rows){validateMaintenance(r);if(map.has(r.id)&&snapshotKey(map.get(r.id))!==snapshotKey(r))throw Error('같은 ID의 서로 다른 정비 기록이 있습니다.');map.set(r.id,r);}return [...map.values()];
}
export function maintenanceTotal(rows){return checkedNumber(uniqueMaintenance(rows).reduce((sum,r)=>sum+BigInt(r.cost),0n));}
export function maintenanceFingerprint(row){const {id,...content}=validateMaintenance(row);return snapshotKey(content);}
export function itemKey(value){return value.replace(/\s/g,'').replace(/(?:교환|교체|정비)$/,'').toLowerCase();}
export function maintenanceSchedules(rows) {
 const latest=new Map();for(const row of uniqueMaintenance(rows)){const key=itemKey(row.item),old=latest.get(key);if(!old||row.date>old.date||(row.date===old.date&&(row.odometer>old.odometer||(row.odometer===old.odometer&&row.id.localeCompare(old.id)>0))))latest.set(key,row);}
 return [...latest.values()].sort((a,b)=>a.item.localeCompare(b.item)).map(row=>({item:row.item,lastDate:row.date,lastKm:row.odometer,nextDate:row.cycleMonths?monthAfter(row.date,row.cycleMonths):'',nextKm:row.cycleKm?checkedNumber(BigInt(row.odometer)+BigInt(row.cycleKm)):null,cycleMonths:row.cycleMonths,cycleKm:row.cycleKm}));
}
export function businessTotals(entries,maintenance) {
 const t=ledgerTotals(entries),m=maintenanceTotal(maintenance),total=checkedNumber(BigInt(t.cost)+BigInt(m));
 return {fare:t.fare,transport:t.cost,maintenance:m,cost:total,net:checkedNumber(BigInt(t.fare)-BigInt(total))};
}
export function businessMonths(entries,maintenance) {
 const ms=uniqueMaintenance(maintenance),months=new Set([...entries,...ms].map(r=>r.date.slice(0,7)));
 return [...months].sort().reverse().map(month=>({month,...businessTotals(entries.filter(r=>r.date.startsWith(month+'-')),ms.filter(r=>r.date.startsWith(month+'-')))}));
}
