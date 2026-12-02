// Keep desktop input unchanged; Fold6 may report Android mobile:false on both screens.
export function installSpeechInput(options) {
 const {start,stop,status}=options,nav=globalThis.navigator,ua=nav?.userAgent||'',hints=nav?.userAgentData;
 const phone=!/iPad/i.test(ua)&&(hints?.mobile===true||/Android.*Mobile|iPhone|iPod/i.test(ua));
 if(phone)return installPhoneSpeech(options);
 const block=()=>{start.disabled=true;stop.disabled=true;status.textContent='음성 입력은 휴대폰에서만 사용할 수 있습니다. PC에서는 문자로 입력하세요.';};
 if(!/iPad/i.test(ua)&&/Android/i.test(ua)&&hints?.platform==='Android'&&typeof hints.getHighEntropyValues==='function'){
  let disposed=false,session=null;start.disabled=true;stop.disabled=true;status.textContent='휴대폰 환경을 확인하고 있습니다.';
  Promise.resolve().then(()=>hints.getHighEntropyValues(['model'])).then(value=>{
   if(disposed)return;
   if(typeof value?.model==='string'&&/^SM-F956[A-Z0-9]*$/i.test(value.model))session=installPhoneSpeech(options);else block();
  }).catch(()=>{if(!disposed)block();});
  return {dispose(){disposed=true;session?.dispose();}};
 }
 block();return {dispose(){}};
}
// Browser Web Speech only. No API key, subscription or automatic language-pack install.
let cancelActive=null;
function installPhoneSpeech({start,stop,status,target,onFinal,Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition}) {
 let recognition=null,timer=null,active=false,transcript='',before='';
 const cancel=()=>{if(recognition){const current=recognition;reset();current.abort();status.textContent='다른 음성 입력을 시작해 이전 입력을 중단했습니다.';}};
 const reset=()=>{active=false;clearTimeout(timer);start.disabled=!Recognition;stop.disabled=true;recognition=null;if(cancelActive===cancel)cancelActive=null;};
 if(!Recognition){start.disabled=true;stop.disabled=true;status.textContent='이 브라우저는 음성 인식을 지원하지 않습니다. 아래에 텍스트를 입력하세요.';return {dispose(){}};}
 start.disabled=false;status.textContent='정차 상태에서 음성 입력을 누르세요. 인식 결과는 저장 전 수정할 수 있습니다.';stop.disabled=true;
 start.addEventListener('click',()=>{
  if(active)return;if(cancelActive)cancelActive();cancelActive=cancel;recognition=new Recognition();recognition.lang='ko-KR';recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;transcript='';before=target.value;active=true;start.disabled=true;stop.disabled=false;
  status.textContent='듣는 중입니다. 정차 상태에서 말씀하세요. 최대 30초 후 종료합니다.';
  const current=recognition;
  current.onresult=e=>{if(!active||recognition!==current)return;for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)transcript+=e.results[i][0].transcript+' ';target.value=[before.trim(),transcript.trim()].filter(Boolean).join(' ');};
  current.onerror=e=>{if(recognition!==current)return;status.textContent=({'not-allowed':'마이크 권한이 거부되었습니다. 텍스트로 입력하세요.','service-not-allowed':'이 환경에서 음성 서비스를 사용할 수 없습니다. 텍스트로 입력하세요.','audio-capture':'마이크를 찾을 수 없습니다. 텍스트로 입력하세요.','no-speech':'음성이 인식되지 않았습니다. 다시 누르거나 텍스트를 입력하세요.','network':'음성 서비스 연결에 실패했습니다. 텍스트로 입력하세요.'})[e.error]||'음성 인식이 중단되었습니다. 텍스트로 입력하세요.';reset();};
  current.onend=()=>{if(recognition!==current)return;const final=transcript.trim();reset();if(final){status.textContent='음성 인식 완료. 분류된 입력칸을 확인·수정한 뒤 저장하세요.';onFinal();}else status.textContent='인식된 내용이 없습니다. 텍스트 입력을 사용할 수 있습니다.';};
  try{current.start();timer=setTimeout(()=>current.stop(),30000);}catch{status.textContent='음성 인식을 시작할 수 없습니다. 텍스트로 입력하세요.';reset();}
 });
 stop.addEventListener('click',()=>recognition?.stop());
 const hidden=()=>{if(document.hidden&&recognition){const current=recognition;reset();current.abort();status.textContent='화면을 벗어나 음성 입력을 중단했습니다.';}};document.addEventListener('visibilitychange',hidden);
 return {dispose(){if(recognition){const current=recognition;reset();current.abort();}document.removeEventListener('visibilitychange',hidden);}};
}
