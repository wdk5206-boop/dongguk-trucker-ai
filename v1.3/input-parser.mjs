import {validDate,checkedNumber} from './ledger-core.mjs';
export function todayISO(now=new Date()){return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function parseQuantity(raw) {
 if(typeof raw!=='string')return null;
 for(const m of raw.matchAll(/\d[\d,]*(?:\.\d+)?/g))if(m[0].includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(m[0]))return null;
 const text=raw.replace(/[\s,]/g,'').replace(/공/g,'영');if(!text||!/^[\d.영일이삼사오육칠팔구십백천만억]+$/.test(text))return null;
 // Decimal Arabic terms with explicit units, e.g. 1.5만 or 1억800만.
 if(/\d/.test(text)&&!/[영일이삼사오육칠팔구십]/.test(text)){
  const re=/(\d+(?:\.\d+)?)(억|만|천|백)?/gy;let pos=0,total=0n,last=Infinity;
  while(pos<text.length){re.lastIndex=pos;const m=re.exec(text);if(!m)return null;const mul=({억:100000000n,만:10000n,천:1000n,백:100n})[m[2]]||1n;if(Number(mul)>=last)return null;last=Number(mul);const [whole,fraction='']=m[1].split('.');const divisor=10n**BigInt(fraction.length),value=BigInt(whole+fraction)*mul;if(value%divisor)return null;total+=value/divisor;pos=re.lastIndex;}
  try{return checkedNumber(total);}catch{return null;}
 }
 if(/\d|\./.test(text))return null;
 const digits={영:0,일:1,이:2,삼:3,사:4,오:5,육:6,칠:7,팔:8,구:9};let total=0n,group=0n,digit=null,lastSmall=10000,lastLarge=Infinity;
 for(const c of text){if(c in digits){if(digit!==null)return null;digit=digits[c];continue;}const small=({십:10,백:100,천:1000})[c];if(small){if(small>=lastSmall)return null;group+=BigInt((digit===null?1:digit)*small);digit=null;lastSmall=small;continue;}const large=({만:10000,억:100000000})[c];if(!large||large>=lastLarge)return null;group+=BigInt(digit??0);if(!group)group=1n;total+=group*BigInt(large);group=0n;digit=null;lastSmall=10000;lastLarge=large;}
 try{return checkedNumber(total+group+BigInt(digit??0));}catch{return null;}
}
export function parseDateText(text,today=todayISO()) {
 const dates=[];let invalid=false;const explicit=[...text.matchAll(/(?<!\d)(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})일?(?!\d)/g)];
 for(const m of explicit){const date=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;if(validDate(date))dates.push(date);else invalid=true;}
 for(const [word,days]of [['오늘',0],['어제',-1],['그제',-2]])if(text.includes(word)){if(!validDate(today)){invalid=true;continue;}const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);const date=d.toISOString().slice(0,10);if(validDate(date))dates.push(date);else invalid=true;}
 const distinct=[...new Set(dates)];return invalid?{issue:'날짜를 확인하세요.'}:distinct.length===1?{date:distinct[0]}:{issue:distinct.length?'날짜가 여러 개입니다.':'정비 날짜 미입력'};
}
const quantity='[0-9,.영공일이삼사오육칠팔구십백천만억\\s]+';
function oneQuantity(text,re,label,issues){const matches=[...text.matchAll(re)];if(matches.length!==1){issues.push(matches.length?label+'가 여러 개입니다.':label+' 미입력');return undefined;}const match=matches[0];const signed=/[-−+]\s*$/.test(text.slice(0,match.index));const value=signed?null:parseQuantity(match[1]);if(value===null){issues.push(label+'를 확인하세요.');return undefined;}return value;}
export function parseMaintenance(text,today=todayISO()) {
 const result={values:{},issues:[],found:[]},date=parseDateText(text,today);if(date.date)result.values.date=date.date;else result.issues.push(date.issue);
 const km=oneQuantity(text,new RegExp('(?<![-+\\d가-힣])('+quantity+')\\s*(?:km|킬로미터|키로미터|킬로|키로)(?![가-힣])','gi'),'주행거리',result.issues);if(km!==undefined)result.values.odometer=km;
 const cost=oneQuantity(text,new RegExp('(?<![-+\\d가-힣])('+quantity+')\\s*원(?![가-힣])','g'),'정비비',result.issues);if(cost!==undefined)result.values.cost=cost;
 const items=[['엔진오일 교환',/엔진\s*오일/],['미션오일 교환',/(?:미션|변속기)\s*오일/],['데후오일 교환',/(?:데후|디퍼렌셜)\s*오일/],['타이어 교환',/타이어/],['브레이크 정비',/브레이크/],['판스프링 교환',/판\s*스프링/],['배터리 교환',/배터리/]].filter(([,re])=>re.test(text));
 if(items.length===1)result.values.item=items[0][0];else if(items.length>1)result.issues.push('정비 항목이 여러 개입니다. 비용을 나눠 각 기록으로 입력하세요.');
 else {const m=text.match(/항목\s*[:：]\s*([^,，\n]+)/);if(m)result.values.item=m[1].trim();else result.issues.push('정비 항목 미입력');}
 for(const [key,label]of [['shop','(?:정비업체|업체|정비소)'],['parts','(?:교환부품|부품)']]){const matches=[...text.matchAll(new RegExp(label+'\\s*[:：]\\s*([^,，\\n]+)','g'))];if(matches.length===1)result.values[key]=matches[0][1].trim();else if(matches.length>1)result.issues.push(key==='shop'?'업체가 여러 개입니다.':'부품 정보가 여러 개입니다.');}
 const phones=[...text.matchAll(/(?<!\d)(0\d{1,2}-\d{3,4}-\d{4})(?!\d)/g)];if(phones.length===1)result.values.phone=phones[0][1];else if(phones.length>1)result.issues.push('전화번호가 여러 개입니다.');
 result.found=Object.keys(result.values);return result;
}
export function parseFreightText(text,today=todayISO()) {
 const t=text.replace(/\s+/g,' ').trim(),result={values:{},issues:[],found:[]},date=parseDateText(t,today);
 if(date.date){result.values.date=date.date;result.found.push('날짜');}else result.issues.push(date.issue);
 const route=t.match(/(?:^|[,，\s])([^,，\s]+?)\s*(?:에서|→|->|~)\s*([^,，\s]+?)(?:까지|으로|로)?(?=\s|[,，]|$)/);
 if(route){result.values.routeFrom=route[1].replace(/(?:운송|오늘|어제)$/,'');result.values.routeTo=route[2].replace(/(?:운송|하차|상차)$/,'');result.found.push('상차지·하차지');}else result.issues.push('상차지·하차지를 확인하세요.');
 for(const [key,words,label]of [['fare','운임|매출|운송비','운임'],['fuel','주유비|기름값|유류비','주유비'],['toll','톨비|통행료|톨게이트비','톨비'],['meal','식대|밥값','식대'],['other','기타비용|기타 비용','기타비용']]){
  const matches=[...t.matchAll(new RegExp('(?:'+words+')\\s*[:：]?\\s*('+quantity+'(?:원)?)','g'))];
  const amount=matches.length===1?parseQuantity(matches[0][1].trim().replace(/원$/,'')):null;
  if(amount!==null){result.values[key]=amount;result.found.push(label);}else result.issues.push(matches.length>1?label+'가 여러 개입니다.':label+' 미입력 또는 불명확');
 }
 return result;
}
