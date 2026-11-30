export const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;
const MAX_BIG = BigInt(MAX_AMOUNT);
export const AMOUNT_FIELDS = ['fare','fuel','toll','meal','other'];
export function validDate(value) {
 if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
 const [year,month,day] = value.split('-').map(Number);
 if(year<1 || year>9999 || month<1 || month>12) return false;
 const leap=year%4===0 && (year%100!==0 || year%400===0);
 const days=month===2?(leap?29:28):([4,6,9,11].includes(month)?30:31);
 return day>=1 && day<=days;
}
export function checkedNumber(value) {
 if(value>MAX_BIG || value< -MAX_BIG) throw new RangeError('합계가 정확히 계산할 수 있는 금액 범위를 넘었습니다. 기록 금액을 확인해 주세요.');
 return Number(value);
}
export function entryCost(row) { return checkedNumber(['fuel','toll','meal','other'].reduce((sum,key)=>sum+BigInt(row[key]),0n)); }
export function validateEntry(row) {
 if(!row || typeof row.id!=='string' || !row.id || row.id.length>180 || row.id.includes('/')) throw new Error('기록 ID를 확인해 주세요.');
 if(!validDate(row.date)) throw new Error('실제로 존재하는 운송 날짜를 입력해 주세요.');
 for(const [key,max] of [['from',80],['to',80],['memo',160]]) {
  if(typeof row[key]!=='string' || row[key].length>max || (key!=='memo'&&!row[key].trim())) throw new Error('상차지·하차지와 메모 길이를 확인해 주세요.');
 }
 for(const key of AMOUNT_FIELDS) if(!Number.isSafeInteger(row[key])||row[key]<0) throw new Error('금액은 0 이상, '+MAX_AMOUNT.toLocaleString('ko-KR')+'원 이하의 정수로 입력해 주세요.');
 entryCost(row); return row;
}
export function ledgerTotals(rows) {
 let fare=0n,cost=0n;
 for(const row of rows){validateEntry(row);fare+=BigInt(row.fare);cost+=BigInt(entryCost(row));}
 return {fare:checkedNumber(fare),cost:checkedNumber(cost),net:checkedNumber(fare-cost)};
}
export function proposedRows(rows,next) { return [...rows.filter(row=>row.id!==next.id),next]; }