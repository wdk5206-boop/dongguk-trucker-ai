// 사용자 지시에 따라 운영 준비본의 음성 입력 보류. 마이크·외부 음성 요청 없음.
export function installSpeechInput({start,stop,status}){start.disabled=true;stop.disabled=true;status.textContent='음성 입력은 보류 중입니다. 문자로 입력해 주세요.';return {dispose(){}};}
