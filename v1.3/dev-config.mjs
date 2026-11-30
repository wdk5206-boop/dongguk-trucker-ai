// 승인된 운영 구성의 적용본. 미배포. 기존 개발 파일은 변경하지 않음.
export const firebaseConfig=Object.freeze({"apiKey":"AIzaSyB9o_edcZPgEdXG3aBZ0XOG5RnKjw9oYq8","authDomain":"dongguk-trucker-ai.firebaseapp.com","projectId":"dongguk-trucker-ai","appId":"1:768804518685:web:b538c4c557db603184bff4","messagingSenderId":"768804518685","storageBucket":"dongguk-trucker-ai.firebasestorage.app"});
const expected=Object.freeze({"apiKey":"AIzaSyB9o_edcZPgEdXG3aBZ0XOG5RnKjw9oYq8","authDomain":"dongguk-trucker-ai.firebaseapp.com","projectId":"dongguk-trucker-ai","appId":"1:768804518685:web:b538c4c557db603184bff4","messagingSenderId":"768804518685","storageBucket":"dongguk-trucker-ai.firebasestorage.app"});
export function assertDevelopmentConfig(candidate,hostname,port,pathname=globalThis.location?.pathname||''){
 if(hostname!=='wdk5206-boop.github.io'||port!==''||!pathname.startsWith('/dongguk-trucker-ai/v1.3/'))throw new Error('승인된 운영 1.3 주소에서만 연결할 수 있습니다.');
 if(candidate?.projectId!=='dongguk-trucker-ai'||Object.keys(expected).some(k=>candidate?.[k]!==expected[k]))throw new Error('승인된 운영 프로젝트 설정과 다릅니다. 연결을 차단했습니다.');
 return true;
}
export const CLOUD_CONNECTION_APPROVED=true;
