// =====================================================================
//  v1.58: 움직이는 그림 이모티콘 — 그림 파일은 stickers/<묶음>/<번호>.webp (v1.59: AI 영상 움직임은 .f.webp/.a.webp)
//  메시지에는 이름(id)만 저장돼요. 예: k1_05 = 1번 묶음의 5번째
//  움직임(m)은 css/style.css 의 .ist 애니메이션, 효과(fx)는 하트·반짝이 등이 함께 움직여요.
//  한 줄 = '이름|움직임|효과'  (효과가 없으면 비워 둠)
// =====================================================================
const RAW = [
  { id: 'k1', name: '알콩달콩', items: [
    '안녕!|wave|', '안녕~|wave|hearts', '좋은 아침!|jump|sparkles', '좋은 아침~|jump|sparkles', '고마워!|pulse|hearts', '고마워~|pulse|hearts',
    '미안해…|bow|drops', '미안해요…|tremble|drops', '괜찮아!|nod|', '괜찮아~|nod|hearts', '최고야!|bounce|sparkles', '최고야~!|bounce|sparkles',
    '힘내!|jump|', '힘내~!|wiggle|confetti', '열일 중!|bob|', '집중 중!|bob|sparkles', '잘 자~|breathe|zzz', '잘 자|breathe|zzz',
    '사랑해|pulse|hearts', '화이팅!|jump|confetti', '맛있다!|nom|hearts', '냠냠~|nom|hearts', '잘 다녀와!|wave|', '조심히 다녀와~!|wave|sparkles',
  ] },
  { id: 'k2', name: '일상', items: [
    '밥 먹었어?|nom|hearts', '커피 한 잔|float|notes', '잠깐만|jolt|', '운동 가자|jump|sparkles', '집이 최고|breathe|hearts', '비 온다|sway|drops', '곧 도착|bob|', '응원할게|wiggle|confetti',
    '대박|jump|sparkles', '헉|jolt|', '왜?|tilt|', '속상해|tremble|drops', '졸려|breathe|zzz', '신난다|jump|confetti', '걱정 마|sway|hearts', '감동이야|tremble|sparkles',
  ] },
  { id: 'k3', name: '러브러브', items: [
    '안녕!|wave|', '굿모닝!|wave|sparkles', '좋은 아침!|jump|', '고마워!|nod|hearts', '최고야!|bounce|sparkles', '사랑해!|pulse|hearts',
    '나도 사랑해!|pulse|hearts', '보고 싶어…|float|hearts', '또 보고 싶어!|float|hearts', '생각나…|float|hearts', '보고 싶다!|pulse|hearts', '쪽!|pulse|hearts',
    '삐졌어…!|shake|anger', '미안해…|tremble|drops', '화해하자!|sway|hearts', '약속!|nod|hearts', '화이팅!|jump|sparkles', '힘내!|bounce|sparkles',
    '수고했어!|nod|hearts', '푹 쉬어~|breathe|hearts', '항상 고마워!|pulse|hearts', '같이 보자!|bob|', '맛있는 거 먹자!|nom|hearts', '같이 놀러 가자!|sway|',
    '잘 자~|breathe|zzz', '굿나잇!|breathe|zzz', '좋은 꿈 꿔!|breathe|zzz', '아프지 마…|tremble|drops', '빨리 나아!|nod|hearts', '항상 네 곁에 있을게!|float|hearts',
  ] },
  { id: 'k4', name: '둘이서', items: [
    '안녕!|wave|', '안녕~!|wave|', '우리 만나요!|bounce|hearts', '고마워!|nod|hearts', '최고야!|bounce|sparkles', '사랑해~!|pulse|hearts',
    'ㅋㅋㅋㅋ|giggle|', '너무 웃겨!|giggle|', '밥 먹자!|nom|', '맛있다!|nom|hearts', '같이 먹을래?|tilt|hearts', '커피 한잔?|float|notes',
    '헐!|jolt|', '진짜?!|jolt|', '그게 뭐야?|tilt|', '음…|tilt|', '화이팅!|jump|sparkles', '응원해!|wiggle|confetti',
    '너무 피곤해…|droop|', '조금만 잘게~|breathe|zzz', '일이 많아…|tremble|drops', '집중 중!|bob|', '힘내~!|sway|hearts', '다 잘될 거야!|sway|hearts',
    '아파…ㅠㅠ|tremble|drops', '배고파…|droop|', '생일 축하해!|jump|confetti', '선물이에요!|bounce|hearts', '잘 가~!|wave|', '다음에 또 보자!|wave|sparkles',
  ] },
  { id: 'k5', name: '오피스', items: [
    '안녕하세요!|wave|', '좋은 하루예요!|wave|hearts', '업무 중이에요!|bob|', '열심히 처리 중!|bob|', '확인할게요!|nod|', '좋은 아이디어예요!|jolt|sparkles',
    '좋아요!|bounce|sparkles', '확인 완료!|nod|', '처리 완료!|nod|sparkles', '성공이에요!|jump|confetti', '수고하셨어요!|nod|sparkles', '잠깐만요~|float|',
    '죄송해요..|bow|drops', '이 부분 확인 부탁드려요!|tilt|', '조금 지연될 것 같아요!|tremble|drops', '조금 지쳤어요..|breathe|zzz', '휴~|breathe|', '조금 바빠요 ㅠ|tremble|',
    '감사해요!|pulse|hearts', '화이팅!|jump|sparkles', '회의 때 뵐게요!|nod|', '일정 확인 부탁드려요!|tilt|', '곧 연락드릴게요!|nod|', '좋은 하루 보내세요~!|wave|sparkles',
    '안녕하세요!|wave|', '잘 부탁드립니다!|bow|', '좋아요!|bounce|sparkles', '감사합니다!|pulse|hearts', '화이팅!|jump|sparkles',
    '업무 중입니다!|bob|', '확인해볼게요!|tilt|', '좋은 아이디어예요!|jolt|sparkles', '네, 확인했습니다!|nod|', '조금만 더 확인하고 답드릴게요!|nod|',
    '바쁘네요…!|tremble|drops', '너무 피곤해요…ㅠ|droop|', '잠깐 쉬어갈게요!|breathe|', '완료했습니다!|jump|confetti', '정상 처리됐어요!|nod|sparkles',
    '죄송합니다!|bow|drops', '감사해요!|pulse|hearts', '수고하셨습니다!|nod|', '퇴근합니다!|wave|', '내일 봐요!|wave|sparkles',
  ] },
  { id: 'k6', name: '애교', items: [
    '화나!|shake|', '삐졌어…|shake|', '실망이야…|droop|', '짜증나…|shake|', '보고 싶어|pulse|hearts', '꼬옥|sway|hearts',
    '쪽!|pulse|hearts', '좀 더 같이 있자~|float|hearts', '장난이지~?|giggle|', '사랑해|pulse|hearts', '너무 좋아|pulse|hearts', '항상 내 옆에 있어 줘|float|hearts',
    '화났어!|shake|', '삐졌어…|shake|', '실망했어…|droop|', '짜증나…|shake|',
    '너 정말 좋아|float|hearts', '사랑해|pulse|hearts', '보고 싶어|pulse|hearts', '안아 줘|bounce|hearts',
    '우리 데이트할까?|tilt|hearts', '장난이야~|giggle|', '뽀뽀해 줘|pulse|hearts', '같이 자자|breathe|zzz',
    '괜찮아? 걱정돼|tremble|drops', '수고했어|nod|hearts', '항상 내가 응원할게!|bounce|sparkles', '늘 네 곁에 있을게|float|hearts',
  ] },
  { id: 'k7', name: '초록이', items: [
    '안녕!|wave|', '고마워!|bow|', '사랑해!|pulse|hearts', '좋아!|jump|sparkles', 'ㅋㅋㅋ|giggle|',
    '부끄러워|sway|hearts', '음…|tilt|', '응응!|nod|', '아니야|shake|', '헉!|jolt|',
    'ㅠㅠ|tremble|drops', '화나!|shake|', '하… (한숨)|droop|', '잘 자!|breathe|zzz', '수고했어!|nod|',
    '화이팅!|wiggle|confetti', '아파…ㅠ|tremble|drops', '축하해!|jump|confetti', '배고파…|droop|', '지금 일하는 중!|bob|',
  ] },
  { id: 'k8', name: '커플', items: [
    '꼬옥 안아 줘|sway|hearts', '볼 뽀뽀|pulse|hearts', '하트 뿅|bounce|hearts', '업어 줘|bounce|', '같이 마셔요|float|hearts', '이불 속 꿀잠|breathe|zzz',
    '쓰담쓰담|sway|hearts', '영화 보자|bob|', '깜짝 선물|jolt|sparkles', '같이 셀카|bounce|hearts', '사랑해|pulse|hearts', '건배|nod|hearts',
  ] },
  { id: 'k9', name: '표정', items: [
    '안녕|wave|', '히히|sway|hearts', '손하트|pulse|hearts', '깔깔|giggle|', '좋아|nod|sparkles',
    '헉|jolt|', '음?|tilt|', '멋짐|bounce|sparkles', '화나|shake|', '엉엉|tremble|drops',
    '커피 타임|float|', '사랑해|pulse|hearts', '꿀잠|breathe|zzz', '업무 중|bob|', '뽀뽀 날리기|pulse|hearts',
    '안녕|wave|', '하하|giggle|', '손하트|pulse|hearts', '좋아|nod|sparkles', '멋짐|bounce|sparkles',
    '헉|jolt|', '음?|tilt|', '화나|shake|', '아이고|droop|', '엉엉|tremble|drops',
    '커피 타임|float|', '사랑해|pulse|hearts', '꿀잠|breathe|zzz', '업무 중|bob|', '여유|sway|',
  ] },
];

// v1.59: AI 영상으로 캐릭터가 직접 움직이는 이모티콘 — 한 번 재생 시간(ms), 0이면 AI 움직임 없음(지금 방식으로 움직임)
//   그림: <번호>.f.webp(멈춤) · <번호>.a.webp(움직임)
const AI_MS = {
  k1: [830, 1328, 1494, 1494, 1494, 1494, 1162, 1494, 1162, 1494, 1494, 1494, 1494, 1162, 1494, 1494, 1494, 1494, 1494, 1494, 996, 1494, 1494, 1494],
  k2: [1494, 1494, 830, 996, 1494, 996, 1494, 1162, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494],
  k3: [1494, 1494, 1494, 1494, 996, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 996, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494],
  k4: [1494, 1494, 1494, 1494, 996, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494],
  k5: [1494, 1162, 1494, 1494, 1494, 1162, 1494, 996, 1494, 0, 830, 1494, 1494, 1494, 1162, 1494, 830, 1494, 1494, 1494, 1494, 1494, 1494, 1328, 1494, 1494, 1328, 1494, 1494, 1328, 1494, 1494, 1494, 1494, 1494, 1494, 1328, 1494, 1494, 1494, 1162, 1494, 1494, 1494],
  k6: [1494, 1328, 1494, 996, 1494, 1494, 1162, 1494, 1162, 1494, 1494, 1494, 1494, 1162, 1162, 1494, 1494, 1494, 1162, 1328, 1494, 1494, 1328, 1494, 1494, 1494, 1494, 1494],
  k7: [830, 1494, 1494, 1328, 830, 1494, 996, 1494, 830, 830, 996, 1494, 996, 1494, 1494, 0, 1494, 1494, 1494, 1494],
  k8: [1494, 1494, 830, 996, 1494, 1494, 1494, 1494, 1494, 1494, 1494, 1494],
  k9: [830, 0, 996, 1162, 996, 1494, 1162, 830, 1494, 996, 1328, 1328, 996, 0, 830, 0, 1328, 830, 0, 0, 830, 1494, 830, 830, 1494, 996, 1494, 1494, 1494, 1494],
};

export const IMG_MOTIONS = ['wave', 'sway', 'bounce', 'jump', 'pulse', 'shake', 'tremble', 'nod', 'bow', 'tilt', 'jolt', 'breathe', 'giggle', 'float', 'wiggle', 'bob', 'nom', 'droop'];
export const IMG_FX = ['', 'hearts', 'sparkles', 'zzz', 'drops', 'confetti', 'anger', 'notes'];

export const IMG_PACKS = RAW.map((p) => ({
  id: p.id,
  name: p.name,
  list: p.items.map((s, i) => {
    const [label, m, fx] = s.split('|');
    const n = String(i + 1).padStart(2, '0');
    const ai = (AI_MS[p.id] || [])[i] || 0;
    return ai
      ? { id: `${p.id}_${n}`, label, img: `stickers/${p.id}/${n}.f.webp`, anim: `stickers/${p.id}/${n}.a.webp`, ms: ai, m, fx: '' }
      : { id: `${p.id}_${n}`, label, img: `stickers/${p.id}/${n}.webp`, m, fx: fx || '' };
  }),
}));
