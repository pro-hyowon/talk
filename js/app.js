// =====================================================================
//  끼리톡 — 화면과 동작 (디자인: 클로드디자인 "끼리톡 UI 디자인 v1")
// =====================================================================
import { CONFIG } from './config.js';
import { SPRITE } from './icons.js';
import { STICKERS, STICKER_PACKS, stickerSvg } from './stickers.js';
import { qrSvg } from './qr.js';
import { holidayToday, holidayName, decoSvg, HOLIDAYS, startFx, stopFx, weatherKind, weatherLabel, fetchWeatherCode, REGIONS, roundCoord } from './season.js';   // v1.63

const VERSION = '1.63';
const READ_LIVE_MAX = 20;   // 이 인원 이하 방은 읽음 표시를 실시간으로, 넘으면 5초마다 확인 (schema.sql 과 같은 값)
// v1.17: 앱 이름이 끼리톡으로 바뀜 — 설정 파일에 예전 이름(미니톡)이 그대로 있으면 새 이름으로 표시
const APP = !CONFIG.APP_NAME || CONFIG.APP_NAME === '\uBBF8\uB2C8\uD1A1' ? '끼리톡' : CONFIG.APP_NAME;
const CONTACT = String(CONFIG.CONTACT_EMAIL || '').trim();
const app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isNum = (v) => typeof v === 'number';
// v1.34: 끼리톡 앱 2.0(하이브리드 앱) 안에서 열렸는지 — 앱이 화면에 넣어 주는 window.Capacitor 로 알아봄
//   브라우저·예전 스토어 앱(크롬을 빌려 쓰는 방식)에서는 항상 false 라서 지금 동작은 그대로
const CAP = window.Capacitor;
const IN_APP = !!(CAP && typeof CAP.isNativePlatform === 'function' && CAP.isNativePlatform());
const capPlugin = (name) => (IN_APP && CAP.Plugins && CAP.Plugins[name]) || null;
// v1.46: PC(컴퓨터)에서 쓰는지 — 휴대폰·태블릿·끼리톡 앱은 아님 (알림 서비스 워커와 같은 기준)
const IS_PC = !IN_APP && (() => {
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return false;   // 아이패드
  // 휴대폰 브라우저의 '데스크톱 사이트로 보기' (주소는 PC처럼 보이지만 손가락 화면뿐) → 휴대폰으로
  try { if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) return false; } catch { /* 판단 못 함 → PC */ }
  return true;
})();
// v1.46: PC 대화방 창 — 주소가 ./?w=room&r=<방ID>#/room/<방ID> 인 창은 그 대화방만 보여 줌 (카카오톡 PC처럼)
const ROOM_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let WIN_ROOM = (() => {
  try { const q = new URLSearchParams(location.search); return q.get('w') === 'room' && ROOM_RE.test(q.get('r') || '') ? q.get('r').toLowerCase() : null; } catch { return null; }
})();
document.documentElement.classList.toggle('pc', IS_PC);
document.documentElement.classList.toggle('win-room', !!WIN_ROOM);
if (IS_PC && !WIN_ROOM) { try { if (!window.name) window.name = 'kkiri-main'; } catch { /* 없음 */ } }
// v1.56: PC — 끼리톡이 이미 열려 있으면 아이콘을 눌러도 새 창을 또 열지 않고 열린 창을 앞으로 (manifest 의 launch_handler: focus-existing)
//   브라우저가 고른 창이 대화방 창이면 끼리톡(목록) 창을 앞으로 보이려 해 봄
try {
  if (IS_PC && window.launchQueue && typeof window.launchQueue.setConsumer === 'function') {
    window.launchQueue.setConsumer(() => {
      if (!WIN_ROOM) return;
      try { const o = window.opener; if (o && !o.closed && o.location.origin === location.origin) o.focus(); } catch { /* 없음 */ }
    });
  }
} catch { /* 지원 안 함 */ }
// v1.55: 알림을 눌러 열린 대화방 창(PC)은 크게 열리므로 대화방 창 크기로 줄임 (안 되는 브라우저는 그대로)
if (WIN_ROOM && IS_PC && !window.opener) {
  try {
    if ((window.outerWidth || 0) > 720) {
      const sh = (window.screen && (screen.availHeight || screen.height)) || 800; const sw = (window.screen && (screen.availWidth || screen.width)) || 1280;
      const H = Math.min(760, Math.max(480, sh - 80)); const Wd = Math.min(460, sw);
      window.resizeTo(Wd, H);
      window.moveTo(Math.max(0, sw - Wd - 40), Math.max(0, Math.round((sh - H) / 3)));
    }
  } catch { /* 크기를 바꿀 수 없음 */ }
}

// 아이콘 모음을 한 번만 문서에 넣고 <use>로 불러 씀
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SPRITE}</defs></svg>`);
// v1.43: 글씨체 (이 기기에만 저장)
const FONT_KEY = 'kkiri-font';
const DEV_WORD = IS_PC ? '컴퓨터' : '휴대폰';   // v1.47: 안내 문구 — PC에서는 '컴퓨터'
const FONTS = [['gmarket', '기본', ''], ['system', `${DEV_WORD} 글씨체`, `${DEV_WORD}에 설정된 글꼴`]];
const fontPref = () => { try { return localStorage.getItem(FONT_KEY) === 'system' ? 'system' : 'gmarket'; } catch { return 'gmarket'; } };
function applyFont(v = fontPref()) {
  if (v === 'system') document.documentElement.setAttribute('data-font', 'system');
  else document.documentElement.removeAttribute('data-font');
}
applyFont();
// v1.44: 글자 크기 — '보통'은 휴대폰 글자 크기 설정과 상관없이 원래 크기, 고르면 그 배율 (이 기기에만 저장)
const FSIZE_KEY = 'kkiri-fsize';
const FSIZES = [['xs', '아주 작게', 0.8], ['s', '작게', 0.9], ['m', '보통', 1], ['l', '크게', 1.15], ['xl', '아주 크게', 1.3]];   // v1.55: '아주 작게' 추가
const FSIZE_M = FSIZES.find((x) => x[0] === 'm');
const fsizePref = () => { let v = null; try { v = localStorage.getItem(FSIZE_KEY); } catch { /* 없음 */ } return FSIZES.some((x) => x[0] === v) ? v : 'm'; };
// 휴대폰 글자 크기 설정 때문에 앱 글자가 몇 배 커졌는지 (같은 글자를 화면과 그림판(캔버스)에서 재서 비교 — 그림판은 그 설정을 안 따름)
function phoneTextZoom() {
  try {
    const sp = document.createElement('span'); sp.textContent = 'MMMMMMMMMM';
    sp.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font:400 100px monospace;letter-spacing:0';
    document.body.appendChild(sp); const w = sp.getBoundingClientRect().width; sp.remove();
    const c = document.createElement('canvas').getContext('2d'); c.font = '400 100px monospace'; const cw = c.measureText('MMMMMMMMMM').width;
    const f = cw > 0 ? w / cw : 1;
    return f > 0.5 && f < 3 && Math.abs(f - 1) >= 0.04 ? f : 1;
  } catch { return 1; }
}
function applyFontSize(k = fsizePref()) {
  const f = phoneTextZoom(); const m = (FSIZES.find((x) => x[0] === k) || FSIZE_M)[2];
  document.documentElement.style.setProperty('--fz', String(1 / f));
  document.documentElement.style.setProperty('--fs', String(m / f));
}
applyFontSize();
document.addEventListener('visibilitychange', () => { if (!document.hidden) applyFontSize(); });   // 휴대폰 글자 크기를 바꾸고 돌아왔을 때
// v1.51: PC — 다른 창(끼리톡 창)에서 글자 크기·글씨체를 바꾸면 이미 열려 있는 대화방 창에도 바로 적용
window.addEventListener('storage', (e) => {
  if (e.key === FSIZE_KEY) applyFontSize();
  else if (e.key === FONT_KEY) applyFont();
  else if (e.key === null) { applyFontSize(); applyFont(); }   // 저장소를 통째로 지움
});
const ic = (name, size = 24, style = '') => `<svg width="${size}" height="${size}" aria-hidden="true"${style ? ` style="${style}"` : ''}><use href="#mt-${name}"></use></svg>`;

// v1.26: 새 주소로 이사 — 예전 주소(vercel.app)로 열면 안내 화면을 보여 주고 새 주소로 보냄
//  · 예전 주소의 알림 구독·오프라인 저장을 정리해서, 같은 알림이 두 번 오지 않게 함
//  · 초대 링크 등 주소 뒤에 붙은 내용(?…, #…)은 그대로 새 주소로 넘김
const HOME_URL = String(window.__moveTo || CONFIG.HOME_URL || 'https://kkiritalk.com').replace(/\/+$/, '');
if (window.__moveTo || /(^|\.)vercel\.app$/i.test(location.hostname)) {
  await moveToNewHome();
}
async function moveToNewHome() {
  const target = HOME_URL + location.pathname + location.search + location.hash;
  const host = HOME_URL.replace(/^https?:\/\//, '');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  app.innerHTML = `<div class="screen blocked"><div class="center">
      <div class="big-icon mint">${ic('share', 44)}</div>
      <h2>${esc(APP)} 주소가 바뀌었어요</h2>
      <p>이제 <b>${esc(host)}</b> 에서 만나요.<br>친구와 대화는 그대로예요.</p>
      <div class="info-card move-card">
        <div>${ic('check', 18, 'flex:none;color:var(--mint-text)')}<span>새 주소에서 <b>한 번만 다시 로그인</b>해 주세요.</span></div>
        <div>${ic('check', 18, 'flex:none;color:var(--mint-text)')}<span>홈 화면에 추가해 둔 앱은 <b>예전 아이콘을 지우고</b>, 새 주소에서 다시 '홈 화면에 추가' 해 주세요.</span></div>
        <div>${ic('check', 18, 'flex:none;color:var(--mint-text)')}<span>알림도 새 주소에서 다시 켜 주세요.</span></div>
      </div>
    </div>
    <div class="btn-col"><a class="btn" id="moveGo" href="${esc(target)}">새 주소로 가기</a>
      <div class="foot-note" id="moveNote">${standalone ? '' : '잠시 뒤 자동으로 이동해요'}</div></div></div>`;
  // 예전 주소의 알림 구독을 끊고(서버는 다음 발송 때 자동으로 지움), 서비스 워커·저장된 파일을 정리
  const cleanup = (async () => {
    try {
      const regs = (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? await navigator.serviceWorker.getRegistrations() : [];
      for (const r of regs) {
        try { const sub = r.pushManager && await r.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch {}
        try { await r.unregister(); } catch {}
      }
    } catch {}
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch {}
  })();
  const go = async () => {
    await Promise.race([cleanup, new Promise((r) => setTimeout(r, 2500))]);
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch { /* 없음 */ }   // 그사이 다시 저장된 파일(글꼴 등)도 지움
    location.replace(target);
  };
  $('#moveGo').onclick = (e) => { e.preventDefault(); go(); };
  if (!standalone) setTimeout(go, 4000);
  await new Promise(() => {});   // 여기서 멈춤 — 예전 주소에서는 앱을 시작하지 않음
}

let api = null;
try {
  api = window.__MINITALK_API__ || (await import('./api.js')).createApi();
} catch (e) {
  console.error(e);
}

// ---------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------
const S = {
  cst: new Map(), cstAt: 0,   // v1.28: 추가 이모티콘 ('c_번호' → { url, title, active })
  uid: null,
  entered: false,
  me: null,
  tab: 'friends',
  friends: [],
  rooms: [],
  roomsLoaded: false,
  room: null,
  roomToken: 0,
  fromList: false,
  profiles: new Map(),
  imgUrls: new Map(),
  muted: new Map(),   // v1.15: 방 ID → 알림 꺼 둠
  fileUrls: new Map(),
  unsub: null,
  wasSubscribed: false,
  installEvt: null,
  tmpSeq: 0,
  pushOn: false,
  keepDays: 0,   // v1.19: 채팅 사진·파일 보관 기간(일). 0 = 계속 보관 (또는 데이터베이스가 예전 버전)
  keepFrom: 0,   // v1.19: 보관 기간을 적용하기 시작한 때(ms). 그 전에 올린 파일도 이때부터 보관 기간만큼은 남음
  dbVersion: null,   // v1.20.2: 설치된 데이터베이스(schema.sql) 버전 — 앱보다 예전이면 관리자에게 안내
  msgKeepDays: 0,    // v1.21: 대화(글) 보관 기간(일). 0 = 계속 보관
  msgKeepFrom: 0,    // v1.21: 대화 보관 기간을 적용하기 시작한 때(ms)
  admin: null,
  adminFromMore: false,
  lastTouch: 0,
  pending: 0,
  suggestions: [],
  phone: undefined,
  listSeen: new Set(),   // 채팅 목록에 이미 반영한 메시지 번호
  requests: [],          // 받은 친구 요청
  blocks: new Set(),     // v1.17: 내가 차단한 회원 ID
  chatFilter: 'all',     // 채팅 목록: all / dm / group   // undefined = 아직 모름, null = 등록 안 함, { phone, findable }
};

function cacheProfile(p) {
  if (p && p.id) S.profiles.set(p.id, { ...(S.profiles.get(p.id) || {}), ...p });
}
const profileOf = (id) => S.profiles.get(id) || null;

// ---------------------------------------------------------------------
// 날짜·시간 표시
// ---------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
function fmtTime(iso) {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(d.getMinutes())}`;
}
const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const minuteKey = (iso) => { const d = new Date(iso); return `${dayKey(iso)}-${d.getHours()}-${d.getMinutes()}`; };
function fmtDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
}
function fmtListTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (dayKey(iso) === dayKey(now.toISOString())) return fmtTime(iso);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(y.toISOString())) return '어제';
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}
const fmtDay = (iso) => { if (!iso) return '-'; const d = new Date(iso); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`; };
function fmtAgo(iso) {
  if (!iso) return '기록 없음';
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return '방금 전';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = new Date(iso);
  if (h < 48) return '어제';
  return d.getFullYear() === new Date().getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : fmtDay(iso);
}

// ---------------------------------------------------------------------
// 공통 UI 조각
// ---------------------------------------------------------------------
const AV = ['#FFD9CC', '#E6DEFF', '#D3ECFF', '#FFF0B8', '#CDF3E5', '#FFD9E6'];
function avColor(id) {
  let h = 0;
  for (const c of String(id || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AV[h % AV.length];
}
function initials(name) {
  const n = String(name || '?').trim() || '?';
  if (/^[가-힣]+$/.test(n)) return n.length <= 2 ? n : n.slice(-2);
  return n.slice(0, 2).toUpperCase();
}
// v1.27: 프로필 사진은 우리 저장소 주소(또는 이 기기에서 방금 고른 사진)만 보여 줌 — 남의 서버 주소로 접속 기록을 모으는 것 막기
const AV_PREFIX = String(CONFIG.SUPABASE_URL || '').replace(/\/+$/, '') + '/storage/v1/object/public/avatars/';
const okAvatar = (u) => typeof u === 'string' && (u.startsWith(AV_PREFIX) || /^(blob:|data:image\/)/.test(u));
function av(p, size = 48) {
  const st = `width:${size}px;height:${size}px`;
  if (p && p.avatar_url && okAvatar(p.avatar_url)) return `<span class="av" style="${st}"><img src="${esc(p.avatar_url)}" alt="" loading="lazy"></span>`;
  const fs = Math.max(10, Math.round(size * 0.3));
  return `<span class="av" style="${st};background:${avColor(p && p.id)};font-size:calc(${fs}px * var(--fz, 1))">${esc(initials(p ? p.display_name : '?'))}</span>`;
}
function roomAv(r) {
  if (r.is_notice) return `<span class="av notice" style="width:52px;height:52px">${ic('mega', 26)}</span>`;
  const ms = r.members || [];
  if (!r.is_group || ms.length <= 1) return av(ms[0] || { id: r.room_id, display_name: '?' }, 52);
  const pos = ms.length >= 3 ? [[9, 0, 32], [0, 20, 32], [20, 20, 32]] : [[0, 0, 34], [18, 18, 34]];
  return `<span class="av-group">${ms.slice(0, pos.length).map((m, i) => `<span class="av-pos" style="left:${pos[i][0]}px;top:${pos[i][1]}px">${av(m, pos[i][2])}</span>`).join('')}</span>`;
}
function roomName(r, others) {
  if (r.is_notice) return `${APP} 공지사항`;
  if (r.title) return r.title;
  if (!others.length) return '대화 상대 없음';
  const names = others.map((p) => p.display_name || '(알 수 없음)').join(', ');
  const rest = (r.member_count || 0) - 1 - others.length;
  return rest > 0 ? `${names} 외 ${rest}명` : names;
}
// 휴대폰 번호 (숫자만, +82 → 0)
function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('8201')) d = d.slice(2); else if (d.startsWith('821')) d = '0' + d.slice(2);
  return /^01[016789]\d{7,8}$/.test(d) ? d : null;
}
const fmtPhone = (d) => (!d ? '' : d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`);
const maskPhone = (d) => (d ? `${d.slice(0, 3)}-****-${d.slice(-4)}` : '');
const PREVIEW = { 사진: '사진을 보냈어요', 이모티콘: '이모티콘을 보냈어요', 파일: '파일을 보냈어요', 연락처: '연락처를 보냈어요' };
const previewText = (t) => PREVIEW[t] || (t || '대화를 시작해 보세요').split('\n')[0];
const KIND_LABEL = { image: '사진', sticker: '이모티콘', file: '파일', contact: '연락처' };
function linkify(text) {
  return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}

// 위에서 내려오는 알림 (정보·오류·메시지)
let toastTimer = null;
function showToast(html, { onClick = null, ms = 2600, cls = '' } = {}) {
  const old = $('.toast'); if (old) old.remove();
  clearTimeout(toastTimer);
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.setAttribute('role', 'status');
  el.innerHTML = onClick ? `<button type="button">${html}</button>` : `<div>${html}</div>`;
  if (onClick) el.firstElementChild.addEventListener('click', () => { el.remove(); onClick(); });
  app.appendChild(el);
  toastTimer = setTimeout(() => el.remove(), ms);
}
function toast(text, { onClick = null, ms = 2600, error = false } = {}) {
  showToast(`<span class="t-ico ${error ? 'err' : ''}">${ic(error ? 'alert' : 'check', 18)}</span><span class="t-body"><span class="t-title">${esc(text)}</span></span>`,
    { onClick, ms: error ? Math.max(ms, 3600) : ms, cls: 'info' });
}
function toastMsg({ person, title, body, onClick }) {
  showToast(`${person ? av(person, 40) : `<span class="av notice" style="width:40px;height:40px">${ic('mega', 20)}</span>`}
    <span class="t-body"><span class="t-from">${ic('logo', 12)}${esc(APP)} · 지금</span><span class="t-title">${esc(title)}</span>${body ? `<span class="t-text">${esc(body)}</span>` : ''}</span>`,
  { onClick, ms: 3200, cls: 'msg' });
}
const showErr = (e) => toast(e && e.message ? e.message : '오류가 발생했어요.', { error: true });

// 아래에서 올라오는 시트
// v1.28: 휴대폰 '뒤로' 버튼으로 열린 창(아래에서 올라오는 창·사진 보기)부터 닫기
//   창을 열 때 기록을 하나 쌓고, 뒤로 가기를 누르면 그 창을 닫음. 버튼으로 닫으면 쌓은 기록도 되돌림
//   (화면 이동과 함께 닫힌 창의 기록은 다음 뒤로 가기 때 건너뜀)
let ovSeq = 0;
const ovOpen = new Map();   // 번호 → 닫기 함수
let backPending = false; const pushQueue = []; let backTimer = null;
function ovPush(close, el) {
  const id = ++ovSeq; ovOpen.set(id, close); if (el) close.el = el;
  const doPush = () => { try { history.pushState({ kkOv: id }, ''); } catch { /* 없음 */ } };
  if (backPending) pushQueue.push(doPush); else doPush();   // 되돌리는 중이면 끝난 뒤에 쌓음
  return id;
}
// 화면에서 이미 사라진 창은 목록에서 뺌
function ovPrune() { for (const [id, c] of ovOpen) if (c.el && !c.el.isConnected) ovOpen.delete(id); }
// 앱 안의 '뒤로' 버튼: 지금 기록이 이미 닫힌 창의 것이면 한 번 더 되돌림
let leaveAfterSkip = false;
function appBack() {
  ovPrune();
  const st = history.state || {};
  const stale = st.kkDead || (st.kkOv && !ovOpen.has(st.kkOv));
  const run = () => { if (stale) leaveAfterSkip = true; history.back(); };   // 닫힌 창 기록들을 건너뛴 뒤 한 번 더
  if (backPending) pushQueue.push(run); else run();
}
// 창 기록을 되돌리는 중이면 화면 이동은 그다음에 (순서가 꼬여 방이 다시 열리는 것 막기)
function afterBack(fn) { if (backPending) pushQueue.push(fn); else fn(); }
function flushBack() { backPending = false; clearTimeout(backTimer); pushQueue.splice(0).forEach((f) => f()); }
function ovDone(id, nav = false) {
  if (!ovOpen.delete(id)) return;
  try {
    if (!(history.state && history.state.kkOv === id)) return;
    if (nav) { history.replaceState({ kkDead: 1 }, ''); return; }
    backPending = true; history.back();
    backTimer = setTimeout(flushBack, 400);   // 되돌리기가 취소돼도 화면 이동이 오래 기다리지 않게
  } catch { /* 없음 */ }
}
window.addEventListener('popstate', (e) => {
  if (backPending) { flushBack(); return; }   // 버튼으로 닫으며 되돌린 것
  ovPrune();
  const st = e.state || {};
  const keep = st.kkOv && ovOpen.has(st.kkOv) ? st.kkOv : 0;
  [...ovOpen.keys()].filter((id) => id > keep).sort((x, y) => y - x).forEach((id) => {
    const c = ovOpen.get(id); ovOpen.delete(id); try { c(true); } catch { /* 없음 */ }
  });
  if (st.kkDead || (st.kkOv && !keep)) { try { history.back(); } catch { /* 없음 */ } return; }   // 이미 닫힌 창의 기록은 건너뜀
  if (leaveAfterSkip) { leaveAfterSkip = false; try { history.back(); } catch { /* 없음 */ } }
});

function openSheet({ title = '', body = '', bare = false, closeOnly = false, onMount, onClose }) {
  const layer = $('#layer') || app;
  const back = document.createElement('div');
  back.className = 'sheet-back';
  const head = bare ? '' : closeOnly
    ? `<div class="sheet-close-only"><button class="ibtn" data-close aria-label="닫기">${ic('x', 22)}</button></div>`
    : `<div class="sheet-head"><h3>${esc(title)}</h3><button class="ibtn" data-close aria-label="닫기">${ic('x', 22)}</button></div>`;
  back.innerHTML = `<div class="sheet-dim" data-close></div><div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="handle"></div>${head}${body}</div>`;
  let ovId = 0;
  let closed = false;
  const close = (fromPop) => { if (closed) return; closed = true; back.remove(); document.removeEventListener('keydown', onKey); if (fromPop !== true) ovDone(ovId); if (onClose) { try { onClose(); } catch { /* 없음 */ } } };   // v1.63: onClose
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  layer.appendChild(back);
  ovId = ovPush(close, back); back.dataset.ov = ovId;
  const sheet = $('.sheet', back);
  if (onMount) onMount(sheet, close);
  return { el: sheet, close };
}
const closeAllSheets = () => $$('.sheet-back').forEach((x) => { ovDone(Number(x.dataset.ov), true); x.remove(); });   // 화면 이동과 함께 닫음
function onSheetGone(sheet, fn) {
  new MutationObserver((_, obs) => { if (!sheet.isConnected) { obs.disconnect(); fn(); } })
    .observe($('#layer') || app, { childList: true });
}

// 확인 팝업 (취소 / 확인)
function ask(title, message, okLabel = '확인', danger = false, noLabel = '취소') {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title, bare: true,
      body: `<div class="confirm"><h3>${esc(title)}</h3>${message ? `<p>${esc(message)}</p>` : ''}</div>
        <div class="two"><button class="btn gray" data-no>${esc(noLabel)}</button><button class="btn ${danger ? 'danger' : ''}" data-yes>${esc(okLabel)}</button></div>`,
      onMount(sheet, close) {
        $('[data-yes]', sheet).onclick = () => { done = true; close(); resolve(true); };
        $('[data-no]', sheet).onclick = () => { done = true; close(); resolve(false); };
        onSheetGone(sheet, () => { if (!done) resolve(false); });
      },
    });
  });
}

// 이미지 줄이기 (용량 절약)
async function loadBitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    return await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('사진을 읽을 수 없어요.'));
      img.src = URL.createObjectURL(file);
    });
  }
}
async function resizeImage(file, max, square = false) {
  const src = await loadBitmap(file);
  const w0 = src.width; const h0 = src.height;
  let sx = 0; let sy = 0; let sw = w0; let sh = h0;
  if (square) { const s = Math.min(w0, h0); sx = (w0 - s) / 2; sy = (h0 - s) / 2; sw = sh = s; }
  const scale = Math.min(1, max / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('사진 변환에 실패했어요.'))), 'image/jpeg', 0.85));
}
async function prepareChatImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('사진 파일만 보낼 수 있어요.');
  if (file.type === 'image/gif') {
    if (file.size > 5 * 1024 * 1024) throw new Error('GIF는 5MB 이하만 보낼 수 있어요.');
    return { blob: file, ext: 'gif' };
  }
  return { blob: await resizeImage(file, 1280), ext: 'jpg' };   // v1.27: 1600 → 1280px (휴대폰 화면에는 충분, 데이터 약 35% 절약)
}

// ---------------------------------------------------------------------
// 앱을 닫아도 오는 알림 (Web Push)
// ---------------------------------------------------------------------
const PUSH_KEY = (CONFIG.VAPID_PUBLIC_KEY || '').trim();
function b64urlToBytes(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('알림 기능을 준비하지 못했어요. 새로고침 후 다시 시도해 주세요.')), ms))]);
const swReady = () => withTimeout(navigator.serviceWorker.ready, 10000);
const push = window.__MINITALK_PUSH__ || {
  supported: () => !!PUSH_KEY && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  async current() { return (await swReady()).pushManager.getSubscription(); },
  async subscribe() {
    return (await swReady()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(PUSH_KEY) });
  },
};
function sameServerKey(sub) {
  try {
    const k = sub.options && sub.options.applicationServerKey;
    if (!k) return true;
    const a = new Uint8Array(k); const b = b64urlToBytes(PUSH_KEY);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  } catch { return true; }
}
// v1.18.2: 알림은 기본으로 켜져 있고, 사용자가 직접 끈 경우에만 이 기기에서 꺼 둠
const NOTIF_OFF_KEY = 'kkiri-notif-off';
const NOTIF_ASK_KEY = 'kkiri-notif-asked';
function notifOffPref() {
  try { return localStorage.getItem(NOTIF_OFF_KEY) === '1'; } catch { return S.notifOff === true; }
}
function setNotifOff(off) {
  S.notifOff = off;
  try { if (off) localStorage.setItem(NOTIF_OFF_KEY, '1'); else localStorage.removeItem(NOTIF_OFF_KEY); } catch { /* 저장 안 됨 */ }
}
// 앱이 열려 있지만 화면이 꺼져 있을 때 기기 알림을 띄워도 되는지
const localNotifOk = () => !notifOffPref() && 'Notification' in window && Notification.permission === 'granted' && !!navigator.serviceWorker;
async function enablePush({ silent = false, granted = false } = {}) {
  if (IN_APP) return enableAppPush({ silent });   // v1.35: 끼리톡 앱 2.0
  if (!push.supported()) return false;
  if (silent && notifOffPref()) return false;
  if (!granted && Notification.permission !== 'granted') {
    // v1.32: 권한 값이 늦게 바뀌는 휴대폰 — 이미 알림 구독이 있으면 허용된 것으로 보고 이어서 진행 (차단은 제외)
    if (silent) { if (Notification.permission === 'denied') return false; try { if (!(await push.current())) return false; } catch { return false; } }
    else if ((await Notification.requestPermission()) !== 'granted') return false;
  }
  // v1.31: 어느 단계에서 멈췄는지 알 수 있게(stage) + 끝없이 기다리지 않게(시간 초과)
  let sub;
  try {
    sub = await push.current();
    if (sub && !sameServerKey(sub)) { try { await sub.unsubscribe(); } catch { /* 무시 */ } sub = null; }
    if (!sub) sub = await limitTime(push.subscribe(), 20000, '휴대폰의 알림 서비스가 응답하지 않아요');
  } catch (e) { throw stageErr(e, 'push'); }
  try { await limitTime(api.savePush(sub, inKkiriStoreApp() ? 'store' : '', dispSave()), 15000, '서버에 연결하지 못했어요'); } catch (e) { throw stageErr(e, 'save'); }
  S.pushOn = true;
  S.pushEp = sub.endpoint;   // v1.39: 알림 표시는 위 저장에 함께 들어감
  return true;
}
function limitTime(p, ms, msg) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(t));
}
function stageErr(e, stage) {
  const err = new Error((e && (e.message || e.name)) || String(e || '알 수 없는 오류'));
  err.stage = stage; err.errName = (e && e.name) || '';
  return err;
}
async function disablePush() {
  if (IN_APP) return disableAppPush();
  const sub = await push.current();
  if (sub) {
    try { await api.deletePush(sub.endpoint); } catch (e) { console.warn(e); }
    try { await sub.unsubscribe(); } catch { /* 무시 */ }
  }
  S.pushOn = false; S.pushEp = '';
}
async function detachPush() {
  if (IN_APP) return disableAppPush({ logout: true });
  if (!push.supported()) return;
  try { const sub = await push.current(); if (sub) await api.deletePush(sub.endpoint); } catch (e) { console.warn(e); }
  S.pushOn = false; S.pushEp = '';
}
function notifOn() {
  if (notifOffPref()) return false;
  if (IN_APP) return !!S.pushOn && !appNotifBlocked() && nat.perm === 'granted';   // v1.35
  if (!('Notification' in window)) return false;
  // v1.32: 일부 휴대폰·스토어 앱은 허용한 뒤에도 권한 값이 바로 바뀌지 않음 → 알림 구독이 끝났으면 켜짐으로 봄 (차단만 아니면)
  // v1.47: PC — 알림 서비스(구독)에 연결하지 못해도 허용만 됐으면 켜짐 (끼리톡 창이 켜져 있는 동안 컴퓨터가 직접 알림)
  if (IS_PC && Notification.permission === 'granted') return true;
  if (push.supported()) return !!S.pushOn && Notification.permission !== 'denied';
  return Notification.permission === 'granted';
}

// ---------------------------------------------------------------------
// v1.35: 끼리톡 앱 2.0 알림 — 앱 화면(웹뷰)에는 웹 알림이 없어서 앱의 알림 부품(구글 알림 서비스 FCM)으로 받아요.
//   서버에는 'fcm:<토큰>' 으로 저장되고, send-push 함수가 구글 알림 서비스로 보내요.
//   앱을 보고 있을 때 온 알림은 알림창에 띄우지 않아요 (웹과 같음 — 앱 안에서 바로 보이니까).
// ---------------------------------------------------------------------
const PN = () => capPlugin('PushNotifications');
const KN = () => capPlugin('KkiriNative');
const nat = { perm: '', enabled: true, chan: -1, token: '', saved: '', dead: '', gen: 0, wait: null, inflight: null, listening: false, test: null, testing: false };
const appPushReady = () => !!(IN_APP && PN() && api.saveAppPush && !dbOutdated());
// 휴대폰 설정에서 끼리톡 알림(또는 '새 메시지 알림' 채널)을 꺼 둠
const appNotifBlocked = () => nat.perm === 'denied' || (nat.perm === 'granted' && (nat.enabled === false || nat.chan === 0));
async function appNotifStatus() {
  const P = PN();
  if (!P) return { perm: '', blocked: false };
  let perm = 'prompt';
  try { perm = ((await limitTime(P.checkPermissions(), 5000, 'perm')) || {}).receive || 'prompt'; } catch { /* 모름 */ }
  let enabled = true; let chan = -1;
  const k = KN();
  if (k) {
    try { const r = await limitTime(k.notifStatus(), 5000, 'status'); enabled = !r || r.enabled !== false; chan = r && typeof r.channel === 'number' ? r.channel : -1; } catch { /* 모름 */ }
  }
  nat.perm = perm; nat.enabled = enabled; nat.chan = chan;
  return { perm, blocked: appNotifBlocked() };
}
function appPushListen() {
  const P = PN();
  if (!P || nat.listening) return;
  nat.listening = true;
  try {
    P.addListener('registration', (t) => {
      const v = t && t.value;
      if (!v) return;
      nat.token = v;
      if (nat.wait) { nat.wait.res(v); return; }
      // 앱이 켜져 있는 동안 구글이 토큰을 바꿔 줌 → 알림을 켜 둔 상태면 서버에도 새로 저장
      if (S.entered && S.pushOn && !notifOffPref() && nat.saved !== v && appPushReady()) {
        const old = nat.saved;
        api.saveAppPush(v, appSoundKey(), dispSave()).then(() => {   // v1.39: 새 등록 정보에도 표시 설정 (함께 저장)
          nat.saved = v;
          if (old) api.deletePush('fcm:' + old).catch(() => {});   // 예전 토큰은 더 이상 안 쓰임
        }).catch((e) => console.warn('push token', e));
      }
    });
    P.addListener('registrationError', (e) => { if (nat.wait) nat.wait.rej(new Error((e && e.error) || '알림 등록에 실패했어요')); });
    // 알림을 눌러 앱이 열림 (앱이 꺼져 있었어도 이 이벤트가 옴)
    P.addListener('pushNotificationActionPerformed', (a) => { const n = (a && a.notification) || {}; openFromAppNotif(n.data, n.id); });
    // 앱을 보고 있을 때 도착한 알림 — '알림 테스트' 확인용
    P.addListener('pushNotificationReceived', (n) => { const d = (n && n.data) || {}; if (d.tag === 'kkiri-test' && nat.test) nat.test(); else onPushArrived(); });
  } catch (e) { console.warn('push listen', e); }
}
const TAPPED_KEY = 'kkiri-tapped';
function openFromAppNotif(d, id) {
  if (!d || d.tag === 'kkiri-test') return;
  // 최근 앱 목록에서 다시 열면 예전에 누른 알림이 한 번 더 전달됨 → 이미 처리한 알림은 무시
  if (id) {
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem(TAPPED_KEY) || localStorage.getItem(TAPPED_KEY) || '[]'); } catch { /* 없음 */ }
    if (!Array.isArray(seen)) seen = [];
    if (seen.includes(String(id))) return;
    seen = [...seen, String(id)].slice(-30);
    try { localStorage.setItem(TAPPED_KEY, JSON.stringify(seen)); } catch { /* 저장 안 됨 */ }
  }
  const m = /^\.\/#\/room\/([0-9a-f-]{36})$/i.exec(typeof d.url === 'string' ? d.url : '');
  if (!m) return;   // 친구 요청·문의 등: 앱만 열면 됨
  const hash = '#/room/' + m[1];
  if (S.entered) { go(hash); return; }
  S.pendingNotifHash = hash;   // 아직 여는 중·로그인 전 → 들어오면 그 대화방으로
  try { location.hash = hash; } catch { /* 무시 */ }
}
async function appRegister() {
  if (nat.inflight) return nat.inflight;
  appPushListen();
  const P = PN();
  const MSG = '휴대폰의 알림 서비스가 응답하지 않아요';
  nat.inflight = (async () => {
    try {
      let v = '';
      for (let i = 0; i < 3; i++) {
        const got = new Promise((res, rej) => { nat.wait = { res, rej }; });
        await limitTime(P.register(), 10000, MSG);
        v = await limitTime(got, 20000, MSG);
        nat.wait = null;
        if (!nat.dead || v !== nat.dead) break;
        await new Promise((r) => setTimeout(r, 1500));   // 방금 지운 토큰이 아직 돌아옴 → 새 토큰이 나올 때까지 잠깐 뒤 다시
      }
      if (v !== nat.dead) nat.dead = '';
      return v;
    } finally { nat.wait = null; nat.inflight = null; }
  })();
  return nat.inflight;
}
// 휴대폰 쪽 등록(토큰)을 없앰 → 서버에 남은 등록이 있어도 더 이상 이 휴대폰으로 오지 않음 (서버는 다음 발송 때 스스로 정리)
function appUnregister() {
  const P = PN(); if (!P) return;
  if (nat.token || nat.saved) nat.dead = nat.token || nat.saved;
  nat.token = ''; nat.saved = '';
  try { Promise.resolve(P.unregister()).catch(() => {}); } catch { /* 무시 */ }
}
async function enableAppPush({ silent = false } = {}) {
  if (!appPushReady()) return false;
  if (silent && notifOffPref()) return false;
  const st = await appNotifStatus();
  if (st.perm !== 'granted') {
    if (silent) return false;
    let r = null;
    try { r = await PN().requestPermissions(); } catch { /* 아래에서 다시 확인 */ }
    if (!r || r.receive !== 'granted') { await appNotifStatus(); return false; }
    await appNotifStatus();
  }
  // 켜는 동안 사용자가 끄거나 로그아웃하면 되살리지 않음
  const gen = nat.gen; const who = S.uid;
  const changed = () => gen !== nat.gen || who !== S.uid || notifOffPref();
  let tok;
  try { tok = await appRegister(); } catch (e) { throw stageErr(e, 'push'); }
  if (changed()) return false;
  if (popupSupported() && nat.ready) await limitTime(nat.ready, 6000, 'ready').catch(() => {});   // v1.39: 휴대폰의 알림 종류 준비가 끝난 뒤 (팝업 값을 정확히)
  try { await limitTime(api.saveAppPush(tok, appSoundKey(), dispSave()), 15000, '서버에 연결하지 못했어요'); } catch (e) { throw stageErr(e, 'save'); }
  if (changed()) {
    if (who === S.uid) api.deletePush('fcm:' + tok).catch(() => appUnregister());
    else appUnregister();
    return false;
  }
  nat.saved = tok;
  S.pushOn = true;
  return true;
}
// logout: 로그아웃·탈퇴 — 휴대폰 쪽 토큰도 항상 없앰 (다음 로그인 때 새로 받음)
async function disableAppPush({ logout = false } = {}) {
  nat.gen++;
  let tok = nat.saved || nat.token;
  if (!tok && !logout && PN()) {   // 이 화면에서 아직 등록 정보를 못 받았으면 휴대폰에 물어봄
    try { await appNotifStatus(); if (nat.perm === 'granted') tok = await limitTime(appRegister(), 12000, 'reg'); } catch { /* 등록 정보 없음 */ }
  }
  let removed = !tok;
  if (tok) { try { await limitTime(api.deletePush('fcm:' + tok), 8000, '서버에 연결하지 못했어요'); removed = true; } catch (e) { console.warn(e); } }
  if (logout || !removed) appUnregister();   // 서버에서 못 지웠으면 휴대폰 쪽을 끊어서 확실히 안 오게
  nat.saved = '';
  S.pushOn = false;
}
const APP_UPDATE_NEEDED = '플레이 스토어에서 끼리톡을 최신 버전으로 업데이트하면 알림을 켤 수 있어요';
const APP_SERVER_WAIT = '알림 서버를 준비하고 있어요. 잠시 뒤 다시 해 주세요';
async function turnOnAppNotif() {
  if (notifWorking) return;
  if (!appPushReady()) { toast(PN() ? APP_SERVER_WAIT : APP_UPDATE_NEEDED, { ms: 4000 }); return; }
  setNotifOff(false);
  notifWorking = true;
  notifBusy(true, '알림을 켜는 중이에요…');
  try {
    let st = await appNotifStatus();
    if (st.blocked) { notifDone(); showNotifHelp('denied'); return; }
    if (st.perm !== 'granted') {
      try { await PN().requestPermissions(); } catch { /* 아래에서 다시 확인 */ }
      st = await appNotifStatus();
      if (st.perm !== 'granted') { notifDone(); showNotifHelp(st.perm === 'denied' ? 'denied' : 'dismissed'); return; }
      if (st.blocked) { notifDone(); showNotifHelp('denied'); return; }
    }
    notifBusy(true, '휴대폰 알림 서비스에 연결하는 중이에요…');
    await enableAppPush();
  } catch (ex) {
    notifDone();
    showNotifHelp(ex.stage === 'save' ? 'save' : 'push', ex);
    return;
  }
  notifDone();
  if (notifOn()) { toast('알림을 켰어요'); return; }
  const why = new Error(`켜기를 마쳤지만 꺼진 상태로 보여요 (권한 ${nat.perm}, 휴대폰 설정 ${nat.enabled ? '켜짐' : '꺼짐'}, 채널 ${nat.chan}, 등록 ${S.pushOn ? '됨' : '안 됨'})`);
  why.stage = 'perm';
  showNotifHelp(appNotifBlocked() ? 'denied' : 'push', why);
}
// 앱 알림 테스트 — 앱을 보고 있으면 알림창에는 안 뜨므로, 휴대폰에 '도착했는지'로 확인
async function runAppNotifTest() {
  if (!api.sendTestPush || $('#ntBody') || nat.testing) return;   // 두 번 눌러도 한 번만
  if (!appPushReady()) { toast(PN() ? APP_SERVER_WAIT : APP_UPDATE_NEEDED, { ms: 4000 }); return; }
  nat.testing = true;
  try { await runAppNotifTestInner(); } finally { nat.testing = false; }
}
async function runAppNotifTestInner() {
  const st0 = await appNotifStatus();
  if (!notifOn()) {
    if (st0.blocked) { showNotifHelp('denied'); return; }
    if (await ask('먼저 알림을 켜 주세요', '알림이 꺼져 있어서 테스트할 수 없어요. 지금 알림을 켤까요?', '알림 켜기')) turnOnNotif();
    return;
  }
  let sheet = null; let closeIt = () => {};
  openSheet({ title: '알림 테스트', body: '<div class="notif-help" id="ntBody"><div class="spinner" style="margin:18px auto"></div><p style="text-align:center">테스트 알림을 보내는 중이에요…</p></div>',
    onMount(sh, close) { sheet = sh; closeIt = close; } });
  const alive = () => !!(sheet && sheet.isConnected);
  const set = (h) => { const el = alive() && $('#ntBody', sheet); if (el) el.innerHTML = h; };
  try { await enableAppPush({ silent: true }); } catch (e) { if (alive()) { closeIt(); showNotifHelp(e.stage === 'save' ? 'save' : 'push', e); } return; }
  if (!alive()) return;
  let arrived = false; let wake = () => {};
  const arrivedP = new Promise((res) => { wake = res; });
  nat.test = () => { arrived = true; wake(); };
  const stopWait = () => { nat.test = null; };
  let r;
  try { r = await api.sendTestPush(); } catch (e) { stopWait(); if (alive()) closeIt(); showErr(e); return; }
  if (!alive()) { stopWait(); return; }
  if (r.status === 'not_setup' || r.status === 'error') { stopWait(); closeIt(); showNotifHelp('server', Object.assign(new Error(`서버 알림 설정 문제 (${r.status}${r.error ? ` · ${r.error}` : ''})`), { stage: 'server' })); return; }
  if (r.status === 'no_device') { stopWait(); closeIt(); showNotifHelp('save', Object.assign(new Error('서버에 이 회원의 알림 기기가 없어요 (no_device)'), { stage: 'save' })); return; }
  set(`<h3>테스트 알림을 보냈어요</h3><p>휴대폰에 도착하는지 확인하고 있어요. 잠시만 기다려 주세요…</p><p class="nh-note" id="ntSrv">${esc(testResultText(null, r.devices))}</p>`);
  let res = null;
  const pollP = pollTestResult(r.test_id).then((x) => { res = x; return x; });
  pollP.then(() => { const ln = alive() && $('#ntSrv', sheet); if (ln && !arrived) ln.textContent = testResultText(res, r.devices); });
  await Promise.race([arrivedP, new Promise((ok) => setTimeout(ok, 15000))]);
  if (!arrived) await pollP;
  stopWait();
  if (!alive()) return;
  if (arrived) {
    const st = await appNotifStatus();
    if (!alive()) return;
    if (st.blocked) { closeIt(); showNotifHelp('denied', Object.assign(new Error('테스트 알림은 도착했지만 휴대폰 설정에서 알림이 꺼져 있음'), { stage: 'phone' })); return; }
    set(`<h3>알림이 잘 도착했어요 👍</h3><p>서버에서 이 휴대폰까지 알림이 정상으로 와요.</p><p class="nh-note">지금은 ${esc(APP)}을 보고 있어서 알림창에는 띄우지 않았어요. 앱을 닫아 두거나 다른 앱을 쓰는 동안에는 ${!knHas('setSound') ? `'끼톡!' 소리와 함께 알림이 떠요.` : soundPref() === 'none' ? '<b>소리 없이</b> 알림이 떠요(더보기 → 알림 소리에서 바꿀 수 있어요).' : `<b>더보기 → 알림 소리</b>에서 고른 소리(${esc(soundLabel(soundPref()).replace(' (기본)', ''))})와 함께 알림이 떠요.`}</p>
      <button class="btn" data-nt="ok" style="margin-top:14px">확인</button>`);
    const b = $('[data-nt="ok"]', sheet); if (b) b.onclick = () => closeIt();
    return;
  }
  const done = res && res.state === 'done';
  const info = testResultText(res, r.devices);
  if (done && !testOkHttp(res)) { closeIt(); showNotifHelp('server', Object.assign(new Error(`테스트 알림 서버 오류 · ${info}`), { stage: 'server' })); return; }
  // 서버 응답은 정상인데 1대도 못 보냄 + 만료 정리됨 → 이 휴대폰 등록이 만료된 것: 새로 등록하고 다시 테스트하게 함
  if (done && res.sent === 0 && res.removed > 0) {
    let repaired = false;
    const oldTok = nat.saved;
    try {
      appUnregister();   // 휴대폰 쪽 등록을 새로 (새 토큰이 나올 때까지 기다림)
      repaired = await enableAppPush({ silent: true }) && nat.saved !== oldTok;
      if (repaired && oldTok) api.deletePush('fcm:' + oldTok).catch(() => {});
    } catch (e) { console.warn('re-register', e); }
    if (!alive()) return;
    if (repaired) {
      set(`<h3>알림 등록을 새로 했어요</h3><p>이 휴대폰의 알림 등록이 만료돼 있어서 <b>새로 등록</b>했어요. 아래 <b>다시 테스트</b>를 눌러 알림이 오는지 확인해 주세요.</p>
        <div class="two" style="margin-top:14px"><button class="btn gray" data-nt="no">닫기</button><button class="btn" data-nt="again">다시 테스트</button></div>`);
      const no = $('[data-nt="no"]', sheet); if (no) no.onclick = () => closeIt();
      const again = $('[data-nt="again"]', sheet); if (again) again.onclick = () => { closeIt(); setTimeout(runNotifTest, 250); };
      return;
    }
  }
  closeIt();
  // 서버가 1대도 못 보냈는데 만료 정리도 없음 → 서버의 구글 알림 설정(비밀값) 문제일 가능성이 큼
  if (done && res.sent === 0 && res.failed > 0 && !res.removed) { showNotifHelp('server', Object.assign(new Error(`앱 알림 발송 실패 (서버 설정 확인 필요) · ${info}`), { stage: 'server' })); return; }
  if (done && res.sent === 0) { showNotifHelp('push', Object.assign(new Error(`서버가 보내지 못함 · ${info}`), { stage: 'push' })); return; }
  // 앱을 보고 있을 때는 휴대폰 알림 설정과 상관없이 도착해야 함 → 전달(인터넷·구글 서비스) 문제
  showNotifHelp(done ? 'notarrive' : 'unsure', Object.assign(new Error(`테스트 알림이 휴대폰에 도착하지 않음 · ${info}`), { stage: 'phone' }));
}

// ---------------------------------------------------------------------
// v1.31: 알림이 안 켜질 때 — 어디서 쓰는지 알아내 원인별로 푸는 방법을 안내하고, 운영자에게 진단 정보를 보낼 수 있게
// ---------------------------------------------------------------------
const STORE_APP_KEY = 'kkiri-store-app';
try { if (document.referrer.startsWith('android-app://com.kkiritalk.app')) sessionStorage.setItem(STORE_APP_KEY, '1'); } catch { /* 저장 안 됨 */ }
// v1.35: 정말 끼리톡 스토어 앱(예전 방식)에서 열렸는지 (다른 앱에서 링크로 연 크롬은 제외)
const inKkiriStoreApp = () => { try { if (sessionStorage.getItem(STORE_APP_KEY) === '1') return true; } catch { /* 없음 */ } return document.referrer.startsWith('android-app://com.kkiritalk.app'); };
const inStoreApp = () => { try { if (sessionStorage.getItem(STORE_APP_KEY) === '1') return true; } catch { /* 없음 */ } return document.referrer.startsWith('android-app://'); };
// 플레이 스토어 앱(store) · 다른 앱 안의 브라우저(inapp) · 아이폰 홈 화면 앱(ios-app) / 사파리(ios-tab) · 홈 화면 앱(home) · 브라우저(browser)
function envKind() {
  const ua = navigator.userAgent || '';
  if (IN_APP) return 'native';   // v1.34: 끼리톡 앱 2.0
  if (inStoreApp()) return 'store';
  if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|DaumApps|Line\/|everytimeApp|BAND\/|; wv\)/i.test(ua)) return 'inapp';
  if (phoneKind() === 'ios') return isStandalone() ? 'ios-app' : 'ios-tab';
  return isStandalone() ? 'home' : 'browser';
}
const ENV_NAME = { native: '끼리톡 앱 2.0', store: '플레이 스토어 앱', inapp: '다른 앱 안의 브라우저', 'ios-app': '아이폰 홈 화면 앱', 'ios-tab': '아이폰 사파리', home: '홈 화면 앱', browser: '인터넷 브라우저' };
function browserName(ua = navigator.userAgent || '') {
  if (/^KkiriEnv\/store /.test(ua)) return '플레이 스토어 앱 (예전 방식)';   // v1.35
  const pick = [[/KkiriTalkApp\/([\d.]+)/, '끼리톡 앱'], [/SamsungBrowser\/([\d.]+)/, '삼성 인터넷'], [/Whale\/([\d.]+)/, '네이버 웨일'], [/EdgA?\/([\d.]+)/, '엣지'], [/(?:Firefox|FxiOS)\/([\d.]+)/, '파이어폭스'], [/CriOS\/([\d.]+)/, '크롬'], [/Chrome\/([\d.]+)/, '크롬'], [/Version\/([\d.]+).*Safari/, '사파리']];
  for (const [re, n] of pick) { const m = ua.match(re); if (m) return `${n} ${m[1].split('.')[0]}`; }
  return '알 수 없음';
}
const isSamsungNet = () => /SamsungBrowser/i.test(navigator.userAgent || '');
function deviceName(ua = navigator.userAgent || '') {
  if (ua === (navigator.userAgent || '') && phoneKind() === 'ios' && !/iPhone|iPad|iPod/i.test(ua)) return '아이패드';
  const a = ua.match(/Android (\d+)/); if (a) return `${/SM-|Samsung/i.test(ua) ? '갤럭시' : '안드로이드'} (안드로이드 ${a[1]})`;
  const i = ua.match(/OS (\d+)[_.](\d+)/); if (/iPhone|iPad|iPod/i.test(ua)) return `아이폰 (iOS ${i ? `${i[1]}.${i[2]}` : '?'})`;
  return /Macintosh|Windows|Linux|CrOS/i.test(ua) ? '컴퓨터' : '알 수 없는 기기';
}
function notifDiag(reason, err) {
  const perm = IN_APP
    ? `${{ granted: '허용', denied: '차단', prompt: '아직 안 물어봄', 'prompt-with-rationale': '한 번 거절함' }[nat.perm] || nat.perm || '모름'}${nat.enabled === false ? ' · 휴대폰 설정에서 꺼짐' : ''}${nat.chan === 0 ? " · '새 메시지 알림' 꺼짐" : ''}`
    : 'Notification' in window ? ({ granted: '허용', denied: '차단', default: '아직 안 물어봄' }[Notification.permission] || Notification.permission) : '알림 기능 없음';
  const stage = { perm: '알림 권한', push: '휴대폰 알림 서비스 연결', save: '서버에 저장', phone: '휴대폰에 표시(테스트 알림)', server: '서버 발송' }[err && err.stage] || '';
  return ['[알림 진단 정보 — 자동으로 적었어요]', `앱 버전: ${VERSION}`, `사용 환경: ${ENV_NAME[envKind()]}`, `기기: ${deviceName()}`, `브라우저: ${browserName()}`,
    `알림 권한: ${perm}`, `알림 서비스: ${IN_APP ? (PN() ? '앱 알림(구글 알림 서비스)' : '앱에 알림 기능 없음 (예전 버전)') : push.supported() ? '지원' : '지원 안 함'}`, `원인 분류: ${reason}`,
    stage ? `멈춘 단계: ${stage}` : '', err ? `오류: ${String((err.errName ? err.errName + ' — ' : '') + err.message).slice(0, 300)}` : '',
    `브라우저 정보: ${(navigator.userAgent || '').slice(0, 400)}`].filter(Boolean).join('\n');
}
// 알림을 막아 둔 경우 — 쓰는 곳마다 푸는 곳이 달라요
function unblockSteps(env) {
  if (env === 'native') return `<ol><li>아래 <b>휴대폰 알림 설정 열기</b>를 누름 (또는 휴대폰 <b>설정</b> → <b>애플리케이션</b> → <b>${esc(APP)}</b> → <b>알림</b>)</li><li><b>알림 허용</b>을 켜고, 그 아래 <b>새 메시지 알림</b>도 켬</li><li>앱으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol>`;
  if (env === 'store') return `<ol><li>휴대폰 <b>설정</b> → <b>애플리케이션</b>(또는 '앱') → <b>${esc(APP)}</b></li><li><b>알림</b> → <b>알림 허용</b>을 켬</li><li>${esc(APP)}으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol>`;
  if (env === 'ios-app') return `<ol><li>아이폰 <b>설정</b> → <b>알림</b> → <b>${esc(APP)}</b></li><li><b>알림 허용</b>을 켬</li><li>${esc(APP)}으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol>`;
  if (isSamsungNet()) return `<ol><li>삼성 인터넷 아래쪽 <b>≡(메뉴)</b> → <b>설정</b> → <b>사이트 및 다운로드</b> → <b>알림</b></li><li><b>kkiritalk.com</b>을 찾아 <b>허용</b>으로 바꿈</li><li>${esc(APP)}으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol>`;
  const home = env === 'home' ? `<li>홈 화면의 <b>${esc(APP)} 아이콘을 길게</b> 누르고 <b>ⓘ(앱 정보)</b> → <b>알림</b> → <b>알림 허용</b>을 켬</li><li>그래도 안 되면: <b>크롬</b> 앱 → 오른쪽 위 <b>⋮</b> → <b>설정</b> → <b>사이트 설정</b> → <b>알림</b> → <b>kkiritalk.com</b> → <b>허용</b></li>`
    : `<li>주소창 왼쪽의 <b>아이콘</b>(자물쇠·조절 모양)을 누름 → <b>권한</b>(또는 '알림')을 <b>허용</b>으로 바꿈</li><li>안 보이면: 크롬 오른쪽 위 <b>⋮</b> → <b>설정</b> → <b>사이트 설정</b> → <b>알림</b> → <b>kkiritalk.com</b> → <b>허용</b></li>`;
  return `<ol>${home}<li>${esc(APP)}으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol><p class="nh-note">휴대폰 <b>설정 → 애플리케이션 → 크롬</b> → 알림이 꺼져 있어도 알림이 오지 않아요.</p>`;
}
// v1.33: 서버는 보냈는데 휴대폰에 안 뜰 때 — 갤럭시 절전(잠자는 앱)·앱 알림·방해 금지
function phoneBlockSteps(env, sure = true) {
  const lead = sure ? '서버는 알림을 보냈는데 휴대폰이 보여 주지 않았어요.' : '서버 발송 결과를 확인하지 못했어요. 먼저 아래 설정을 확인해 주세요.';
  if (phoneKind() === 'pc') return `<p>${lead}</p><ol><li><b>윈도우</b>: 설정 → 시스템 → 알림 → 알림 켜기, 목록에서 <b>${esc(isSamsungNet() ? '브라우저' : 'Chrome(또는 사용하는 브라우저)')}</b> 켜기, <b>방해 금지</b> 끄기</li><li><b>맥</b>: 시스템 설정 → 알림 → 사용하는 브라우저 → 알림 허용, <b>집중 모드</b> 끄기</li><li>브라우저 주소창 왼쪽 아이콘 → <b>알림 허용</b></li><li>바꾼 뒤 아래 <b>다시 테스트</b>를 눌러 확인</li></ol>`;
  const appName = env === 'store' || env === 'native' ? APP : isSamsungNet() ? '삼성 인터넷' : env === 'ios-app' ? APP : 'Chrome(크롬)';
  if (env === 'ios-app' || phoneKind() === 'ios') return `<p>${sure ? '서버는 알림을 보냈는데 아이폰에 뜨지 않았어요.' : lead}</p><ol><li><b>설정</b> → <b>알림</b> → <b>${esc(APP)}</b> → <b>알림 허용</b> 켜기, '잠금 화면·알림 센터·배너' 모두 켜기</li><li><b>집중 모드</b>(방해 금지·수면)가 켜져 있으면 끄거나 ${esc(APP)}을 허용 앱에 추가</li></ol>`;
  return `<p>${lead} 아래를 차례로 확인해 주세요.</p><ol>
    ${phoneKind() === 'samsung' ? `<li>휴대폰 <b>설정</b> → <b>배터리</b> → <b>백그라운드 사용 제한</b> → <b>잠자는 앱</b>·<b>딥 슬리핑 앱</b> 목록에서 <b>${esc(appName)}</b>${env === 'store' ? ' 와 <b>Chrome</b>' : ''}을 빼기</li><li>같은 화면의 <b>사용하지 않는 앱을 절전 상태로 전환</b> 끄기</li>`
      : `<li>휴대폰 <b>설정</b> → <b>애플리케이션</b> → <b>${esc(appName)}</b> → <b>배터리</b> → <b>제한 없음</b>(또는 '최적화 안 함')으로 바꾸기</li>`}
    <li>휴대폰 <b>설정</b> → <b>애플리케이션</b> → <b>${esc(appName)}</b> → <b>알림</b>에서 알림 허용, 그 아래 항목들도 모두 켜기</li>
    <li><b>방해 금지 모드</b>가 켜져 있으면 끄기</li>
    <li>바꾼 뒤 아래 <b>다시 테스트</b>를 눌러 확인</li></ol>`;
}
const NOT_ARRIVE_HTML = (sure) => `<p>${sure ? '서버는 알림을 보냈는데 이 휴대폰까지 도착하지 않았어요.' : '서버 발송 결과를 확인하지 못했어요.'} 아래를 차례로 해 보세요.</p><ol><li>와이파이·데이터가 잘 되는지 확인</li><li><b>절전 모드</b>·<b>데이터 절약</b>을 잠깐 끄기</li><li>플레이 스토어에서 <b>Google Play 서비스</b>를 최신으로 업데이트</li><li>잠시 뒤 아래 <b>다시 테스트</b></li></ol>`;
// v1.47: PC — 알림을 막아 둔 경우 푸는 곳
function pcUnblockSteps() {
  return `<ol><li><b>${esc(APP)} 창(설치한 앱)</b>: 창 맨 위 오른쪽 <b>⋮</b>(또는 <b>···</b>) → <b>앱 정보</b>(또는 '사이트 설정') → <b>알림</b> → <b>허용</b></li>
    <li><b>브라우저에서 쓰는 중</b>: 주소창 왼쪽의 <b>자물쇠·조절 모양</b> 아이콘 → <b>알림</b> → <b>허용</b></li>
    <li>그래도 안 되면 <b>크롬</b>: ⋮ → 설정 → 개인정보 보호 및 보안 → 사이트 설정 → 알림 → <b>kkiritalk.com</b> 허용 · <b>엣지</b>: ··· → 설정 → 쿠키 및 사이트 권한 → 알림</li>
    <li>${esc(APP)}으로 돌아와 아래 <b>다시 켜기</b>를 누름</li></ol>
    <p class="nh-note"><b>윈도우</b> 설정 → 시스템 → 알림에서 알림과 <b>Chrome(또는 Edge)</b>이 켜져 있는지, <b>방해 금지</b>가 꺼져 있는지도 확인해 주세요.</p>`;
}
function notifHelpBody(reason, env) {
  if (IS_PC && reason === 'denied') return { t: '알림이 막혀 있어요', h: `<p>이 컴퓨터의 브라우저에서 ${esc(APP)} 알림을 <b>차단</b>해 두어서 지금은 켤 수 없어요. 아래 순서로 풀어 주세요.</p>${pcUnblockSteps()}`, retry: true };
  if (IS_PC && reason === 'dismissed') return { t: '알림 허용을 누르지 않았어요', h: `<p>알림을 켜려면 창 맨 위쪽에 뜨는 작은 창에서 <b>허용</b>을 눌러야 해요. 아래 <b>다시 켜기</b>를 누르고 <b>허용</b>을 눌러 주세요.</p><p class="nh-note">작은 창이 안 뜨면 창 맨 위의 <b>종(🔔) 모양</b>이나 <b>자물쇠·조절 모양</b> 아이콘을 눌러 알림을 <b>허용</b>으로 바꿔 주세요.</p>`, retry: true };
  switch (reason) {
    case 'inapp': return { t: '다른 앱 안에서 열려 있어요', h: `<p>카카오톡·네이버 같은 다른 앱 안의 화면에서는 알림을 켤 수 없어요.</p><ol><li>오른쪽 위 <b>⋮</b> 또는 <b>공유</b> → <b>다른 브라우저로 열기</b>(크롬)를 누름</li><li>열린 크롬에서 로그인하고 더보기 → 알림을 켬</li></ol>${phoneKind() === 'ios' ? '' : `<p class="nh-note">플레이 스토어에서 <b>${esc(APP)}</b> 앱을 설치하면 더 편해요.</p>`}`, retry: false };
    case 'ios-tab': return { t: '아이폰은 홈 화면에 추가해야 해요', h: '<p>아이폰은 사파리 화면에서는 알림을 받을 수 없어요. <b>홈 화면에 추가한 끼리톡</b>에서만 알림이 와요. (iOS 16.4 이상)</p><ol><li>사파리 아래쪽 <b>공유(□↑)</b> → <b>홈 화면에 추가</b></li><li>홈 화면에 생긴 끼리톡 아이콘으로 열고 로그인</li><li>더보기 → 알림을 켬</li></ol>', retry: false, install: true };
    case 'unsupported': return { t: '이 브라우저에서는 알림을 쓸 수 없어요', h: `<p><b>크롬</b>이나 <b>삼성 인터넷</b>으로 kkiritalk.com 을 열어 주세요.${phoneKind() === 'ios' ? '' : ` 플레이 스토어에서 <b>${esc(APP)}</b> 앱을 설치해도 돼요.`}</p>`, retry: false };
    case 'denied': return { t: '알림이 막혀 있어요', h: `<p>예전에 알림을 <b>차단</b>해서 지금은 켤 수 없어요. 아래 순서로 풀어 주세요.</p>${unblockSteps(env)}`, retry: true };
    case 'dismissed': return { t: '알림 허용을 누르지 않았어요', h: `<p>알림을 켜려면 휴대폰이 묻는 창에서 <b>허용</b>을 눌러야 해요. 아래 <b>다시 켜기</b>를 누르고 <b>허용</b>을 눌러 주세요.</p>${env === 'native' ? '' : '<p class="nh-note">묻는 창이 안 보이면 주소창의 <b>종(🔔) 모양</b>이나 <b>자물쇠</b> 아이콘을 눌러 알림을 허용해 주세요.</p>'}`, retry: true };
    case 'phone': return { t: '휴대폰이 알림을 막고 있어요', h: phoneBlockSteps(env), retry: false };
    case 'unsure': return { t: '알림이 오지 않았어요', h: env === 'native' ? NOT_ARRIVE_HTML(false) : phoneBlockSteps(env, false), retry: false };
    case 'notarrive': return { t: '테스트 알림이 도착하지 않았어요', h: NOT_ARRIVE_HTML(true), retry: false };   // v1.35: 앱
    case 'server': return { t: '서버 알림 설정을 확인해야 해요', h: '<p>서버에서 알림을 보내지 못했어요. 회원님 휴대폰 문제가 아니에요. 아래 <b>운영자에게 알리기</b>를 눌러 주세요.</p>', retry: false };
    case 'save': return { t: '서버에 저장하지 못했어요', h: '<p>인터넷 연결이 잠깐 끊겼을 수 있어요. 와이파이나 데이터를 확인하고 <b>다시 켜기</b>를 눌러 주세요.</p>', retry: true };
    default: if (env === 'native') return { t: '휴대폰 알림 서비스에 연결하지 못했어요', h: '<p>알림 권한은 허용됐는데, 휴대폰의 알림 서비스(구글)가 응답하지 않았어요. 아래를 차례로 해 보세요.</p><ol><li>인터넷(와이파이·데이터)을 확인하고 <b>다시 켜기</b></li><li>플레이 스토어에서 <b>Google Play 서비스</b>를 최신으로 업데이트</li><li><b>절전 모드</b>나 <b>데이터 절약</b>을 잠깐 끄고 다시 켜기</li><li>휴대폰을 껐다 켠 뒤 다시 켜기</li></ol><p class="nh-note">구글 서비스가 없는 휴대폰(일부 화웨이 등)은 앱을 닫았을 때 오는 알림을 받을 수 없어요.</p>', retry: true };
      return { t: '휴대폰 알림 서비스에 연결하지 못했어요', h: `<p>알림 권한은 허용됐는데, 휴대폰의 알림 서비스가 응답하지 않았어요. 아래를 차례로 해 보세요.</p><ol><li>인터넷(와이파이·데이터)을 확인하고 <b>다시 켜기</b></li><li>플레이 스토어에서 <b>${env === 'store' || !isSamsungNet() ? '크롬(Chrome)' : '삼성 인터넷'}</b>과 <b>Google Play 서비스</b>를 최신으로 업데이트</li><li><b>절전 모드</b>나 <b>데이터 절약</b>을 잠깐 끄고 다시 켜기</li><li>휴대폰을 껐다 켠 뒤 다시 켜기</li></ol><p class="nh-note">구글 서비스가 없는 휴대폰(일부 화웨이 등)은 앱을 닫았을 때 오는 알림을 받을 수 없어요.</p>`, retry: true };
  }
}
function showNotifHelp(reason, err) {
  const env = envKind();
  const { t, h, retry, install } = notifHelpBody(reason, env);
  const retest = reason === 'phone' || reason === 'unsure' || reason === 'notarrive';
  const diag = notifDiag(reason, err);
  console.warn('notif-help', reason, err);
  openSheet({
    title: reason === 'phone' || reason === 'server' || reason === 'unsure' || reason === 'notarrive' ? '알림 테스트' : '알림 켜기',
    body: `<div class="notif-help"><h3>${esc(t)}</h3>${h}</div>
      <div class="btn-col" style="gap:8px">${env === 'native' && KN() && (reason === 'denied' || reason === 'phone' || reason === 'unsure') ? '<button class="btn" data-opennotif>휴대폰 알림 설정 열기</button>' : ''}${retest ? '<button class="btn" data-retest>다시 테스트</button>' : ''}${retry ? '<button class="btn" data-retry>다시 켜기</button>' : ''}${install ? '<button class="btn" data-install>홈 화면 추가 방법 보기</button>' : ''}
        <button class="btn line" data-report>그래도 안 되면 운영자에게 알리기</button></div>
      <p class="sheet-desc nh-foot">운영자에게 알리면 쓰는 휴대폰·브라우저 종류와 오류 내용이 1:1 문의로 전달돼요. 답변은 더보기 → 1:1 문의에서 볼 수 있어요.</p>`,
    onMount(sheet, close) {
      const r = $('[data-retry]', sheet);
      if (r) r.onclick = () => { close(); turnOnNotif(); };   // 누른 그 순간에 권한 창을 띄워야 하므로 바로 호출
      const rt = $('[data-retest]', sheet);
      if (rt) rt.onclick = () => { close(); setTimeout(runNotifTest, 250); };
      const i = $('[data-install]', sheet);
      if (i) i.onclick = () => { close(); setTimeout(showInstall, 250); };
      const on = $('[data-opennotif]', sheet);   // v1.35: 앱 — 휴대폰의 끼리톡 알림 설정 화면 바로 열기
      if (on) on.onclick = () => { const k = KN(); if (k) k.openNotifSettings({ channel: nat.perm === 'granted' && nat.enabled !== false && nat.chan === 0 }).catch(() => toast('휴대폰 설정 → 애플리케이션 → 끼리톡 → 알림에서 바꿀 수 있어요', { ms: 4500 })); };
      const rp = $('[data-report]', sheet);
      rp.onclick = async () => {
        rp.disabled = true; rp.textContent = '보내는 중…';
        try {
          await api.createInquiry({ category: 'bug', title: '알림이 켜지지 않아요', body: `알림을 켜려고 했는데 켜지지 않아요.\n\n${diag}` });
          rp.textContent = '운영자에게 보냈어요 ✓';
          toast('운영자에게 알렸어요. 답변은 더보기 → 1:1 문의에서 볼 수 있어요', { ms: 4500 });
          loadMyInquiries().then(() => { const b = $('#inqBadge'); if (b) b.innerHTML = inqBadgeHtml(); }).catch(() => {});
        } catch (ex) { rp.disabled = false; rp.textContent = '그래도 안 되면 운영자에게 알리기'; showErr(ex); }
      };
    },
  });
}
// 알림 줄의 스위치를 '켜는 중' 으로 바로 바꿔 보여 줌 (권한 창·알림 서비스 연결이 몇 초 걸려도 눌린 걸 알 수 있게)
function notifBusy(on, text) {
  S.notifBusy = text ? { on, text } : null;   // v1.32: 도중에 화면을 다시 그려도 '켜는 중' 유지
  const sw = $('.switch[data-act=notif]');
  if (!sw) return;
  sw.classList.toggle('busy', !!text); sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on));
  sw.setAttribute('aria-busy', text ? 'true' : 'false');
  const sub = sw.parentElement && $('.sub', sw.parentElement);
  if (sub && text) sub.textContent = text;
}
let notifWorking = false;
function notifDone() { notifWorking = false; S.notifBusy = null; renderMain(); }
// v1.47: PC — 알림 허용을 묻는 작은 창이 어디 있는지 안내 (허용·차단을 고르면 저절로 닫힘)
function showPcPermGuide() {
  let closeIt = null;
  openSheet({
    title: '알림 허용을 눌러 주세요',
    body: `<div class="notif-help"><p>${esc(APP)} 창 <b>맨 위쪽</b>(제목줄 또는 주소창 아래)에 <b>'알림 표시 — 허용 / 차단'</b> 작은 창이 떠 있어요. <b>허용</b>을 누르면 끝이에요.</p>
      <p><b>작은 창이 안 보이면</b></p>
      <ol><li>창 맨 위의 <b>종(🔔) 모양</b>(줄이 그어져 있을 수 있음) 또는 <b>자물쇠·조절 모양</b> 아이콘을 누름</li><li>알림을 <b>허용</b>으로 바꿈</li></ol>
      <p class="nh-note">허용하면 이 안내는 저절로 닫혀요. 그다음부터 새 메시지가 오면 컴퓨터 화면 <b>오른쪽 아래</b>에 작은 알림 창이 떠요.</p></div>
      <button class="btn line" data-close style="margin-top:12px">닫기</button>`,
    onMount(sh, close) { closeIt = close; },
  });
  return () => { try { if (closeIt) closeIt(); } catch { /* 이미 닫힘 */ } };
}
// v1.47: PC 직접 알림 테스트 — 오른쪽 아래에 띄우고 보였는지 묻기
function showPcLocalTest() {
  if (!localNotifOk()) { showNotifHelp(Notification.permission === 'denied' ? 'denied' : 'dismissed'); return; }
  navigator.serviceWorker.ready.then((reg) => reg.showNotification(`${APP} 테스트 알림`, {
    body: '이 알림이 보이면 잘 되고 있어요', tag: 'kkiri-local-test', icon: './icons/icon-192.png', badge: './icons/badge-72.png', data: { url: './' },
  })).catch(() => {});
  openSheet({
    title: '알림 테스트',
    body: `<div class="notif-help"><h3>화면 오른쪽 아래를 확인해 주세요</h3><p>테스트 알림을 띄웠어요. 보이면 잘 되고 있어요.</p>
      <p class="nh-note">지금은 알림 서비스에 연결하지 못해서(회사 인터넷 등) <b>${esc(APP)} 창이 켜져 있을 때</b>(작업 표시줄로 내려 둬도 됨) 알려 드려요. 창을 완전히 닫으면 알림이 오지 않아요.</p>
      <p><b>알림이 안 보이면</b></p><ol><li><b>윈도우</b>: 설정 → 시스템 → 알림 → 알림 켜기, 목록에서 <b>Chrome</b>(또는 Edge) 켜기, <b>방해 금지</b> 끄기</li><li><b>맥</b>: 시스템 설정 → 알림 → 사용하는 브라우저 → 알림 허용, <b>집중 모드</b> 끄기</li></ol></div>
      <button class="btn" data-close style="margin-top:12px">확인</button>`,
  });
}
// v1.47: PC — 알림을 켜자마자 오른쪽 아래에 예시 알림을 한 번 보여 줌
function showPcHello() {
  if (!localNotifOk()) return;
  navigator.serviceWorker.ready.then((reg) => reg.showNotification(`${APP} 알림이 켜졌어요`, {
    body: '새 메시지가 오면 이렇게 화면 오른쪽 아래에 알려 드려요', tag: 'kkiri-hello',
    icon: './icons/icon-192.png', badge: './icons/badge-72.png', data: { url: './' },
  })).catch(() => {});
}
async function turnOnNotif() {
  if (notifWorking) return;
  if (IN_APP) { turnOnAppNotif(); return; }   // v1.35: 끼리톡 앱 2.0 — 앱 알림(구글 알림 서비스)
  const env = envKind();
  if (!('Notification' in window)) { showNotifHelp(env === 'inapp' ? 'inapp' : env === 'ios-tab' ? 'ios-tab' : 'unsupported'); return; }
  setNotifOff(false);
  if (Notification.permission === 'denied') { renderMain(); showNotifHelp('denied'); return; }
  notifWorking = true;
  notifBusy(true, IS_PC ? "창 위쪽에 뜬 작은 창에서 '허용'을 눌러 주세요" : '알림을 켜는 중이에요…');
  let ok = false; let perm = Notification.permission;
  try {
    if (perm !== 'granted') {
      // v1.47: PC — 묻는 창이 창 맨 위(제목줄·주소창)에 작게 떠서 놓치기 쉬움 → 어디를 누르면 되는지 바로 안내
      let guide = null;
      const gT = IS_PC ? setTimeout(() => { guide = showPcPermGuide(); }, 1500) : 0;
      // 첫 번째 기다림이어야 아이폰에서도 권한 창이 열림. v1.33: 크롬이 주소창의 작은 종 모양으로만 묻는 경우 답이 안 올 수 있어 60초까지만 기다림
      try { perm = await Promise.race([Promise.resolve(Notification.requestPermission()), new Promise((res) => setTimeout(() => res('timeout'), IS_PC ? 120000 : 60000))]); }
      finally { clearTimeout(gT); if (guide) guide(); }
      if (perm !== 'granted') { notifDone(); showNotifHelp(perm === 'denied' ? 'denied' : 'dismissed'); return; }
    }
    if (push.supported()) {
      notifBusy(true, IS_PC ? '알림 서비스에 연결하는 중이에요…' : '휴대폰 알림 서비스에 연결하는 중이에요…');
      try { ok = await enablePush({ granted: true }); }
      catch (pe) {   // v1.47: PC — 회사 인터넷 등에서 알림 서비스에 연결하지 못해도, 끼리톡 창이 켜져 있는 동안은 컴퓨터가 직접 알림
        if (!IS_PC || pe.stage === 'save' || Notification.permission !== 'granted') throw pe;
        console.warn('push (PC → 직접 알림)', pe); ok = true;
      }
    } else ok = true;
  } catch (ex) {
    notifDone();
    showNotifHelp(env === 'inapp' ? 'inapp' : ex.stage === 'save' ? 'save' : 'push', ex);
    return;
  }
  notifDone();
  if (ok && notifOn() && IS_PC) {   // v1.47: PC — 어떻게 뜨는지 바로 보여 줌
    toast(S.pushOn ? '알림을 켰어요. 화면 오른쪽 아래를 확인해 보세요' : '알림을 켰어요. 끼리톡 창이 켜져 있으면(내려 둬도) 알려 드려요', { ms: 4500 });
    showPcHello();
    return;
  }
  if (ok && notifOn()) { toast('알림을 켰어요'); maybeSoundTip(); return; }
  // 켜졌어야 하는데 꺼져 보이면 — 원인을 남기고 안내 (운영자에게 알리기로 진단 정보 전달)
  const why = new Error(`켜기를 마쳤지만 꺼진 상태로 보여요 (요청 결과 ${perm}, 현재 권한 ${Notification.permission}, 구독 ${S.pushOn ? '됨' : '안 됨'})`);
  why.stage = 'perm';
  showNotifHelp(Notification.permission === 'denied' ? 'denied' : ok ? 'push' : 'dismissed', why);
}
// ---------------------------------------------------------------------
// v1.33: 알림 테스트 — 내 휴대폰으로 테스트 알림을 보내 보고, 안 오면 원인(서버/등록/휴대폰)을 알려 줌
// ---------------------------------------------------------------------
async function pollTestResult(id, ms = 10000) {
  const end = Date.now() + ms; let last = null;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 1200));
    try { last = await api.testPushResult(id); } catch (e) { console.warn('test result', e); break; }
    if (last && last.state !== 'pending') break;
  }
  return last;
}
const testOkHttp = (r) => r && r.state === 'done' && r.http >= 200 && r.http < 300;
function testResultText(r, devices) {
  if (!r || r.state === 'pending') return `서버에 보냈어요 (기기 ${devices}대) · 결과를 기다리는 중이에요`;
  if (r.state === 'unknown') return `서버에 보냈어요 (기기 ${devices}대)`;
  if (!testOkHttp(r)) return `서버에서 보내지 못했어요 (오류 ${r.http || '-'}${r.error ? ` · ${r.error}` : ''})`;
  return `서버에서 ${r.sent}대에 보냈어요${r.failed ? ` · 실패 ${r.failed}대` : ''}${r.removed ? ` · 만료된 기기 ${r.removed}대 정리` : ''}`;
}
async function runNotifTest() {
  if (IN_APP) return runAppNotifTest();   // v1.35
  const env = envKind();
  if (!('Notification' in window)) { showNotifHelp(env === 'inapp' ? 'inapp' : env === 'ios-tab' ? 'ios-tab' : 'unsupported'); return; }
  if (!api.sendTestPush || $('#ntBody')) return;   // 두 번 눌러도 한 번만
  // v1.47: PC — 알림 서비스에 연결되지 않은 상태(직접 알림)면 이 컴퓨터에서 바로 테스트 알림을 띄워 봄
  if (IS_PC && !S.pushOn && notifOn()) {
    if (push.supported()) { try { await enablePush({ silent: true }); } catch (e) { console.warn('push', e); } }
    if (!S.pushOn) { showPcLocalTest(); return; }
  }
  if (!notifOn()) {
    if (Notification.permission === 'denied') { showNotifHelp('denied'); return; }
    if (await ask('먼저 알림을 켜 주세요', '알림이 꺼져 있어서 테스트할 수 없어요. 지금 알림을 켤까요?', '알림 켜기')) turnOnNotif();
    return;
  }
  let sheet = null; let closeIt = () => {};
  openSheet({ title: '알림 테스트', body: '<div class="notif-help" id="ntBody"><div class="spinner" style="margin:18px auto"></div><p style="text-align:center">테스트 알림을 보내는 중이에요…</p></div>',
    onMount(sh, close) { sheet = sh; closeIt = close; } });
  const alive = () => !!(sheet && sheet.isConnected);
  const set = (h) => { const el = alive() && $('#ntBody', sheet); if (el) el.innerHTML = h; };
  // 이 휴대폰의 등록을 서버에 한 번 더 저장 (빠졌거나 바뀐 경우 대비)
  try { if (push.supported()) await enablePush({ silent: true }); } catch (e) { if (alive()) { closeIt(); showNotifHelp(e.stage === 'save' ? 'save' : 'push', e); } return; }
  if (!alive()) return;   // 그사이 창을 닫았으면 보내지 않음
  let r;
  try { r = await api.sendTestPush(); } catch (e) { if (alive()) closeIt(); showErr(e); return; }
  if (!alive()) return;
  if (r.status === 'not_setup' || r.status === 'error') { closeIt(); showNotifHelp('server', Object.assign(new Error(`서버 알림 설정 문제 (${r.status}${r.error ? ` · ${r.error}` : ''})`), { stage: 'server' })); return; }
  if (r.status === 'no_device') { closeIt(); showNotifHelp('save', Object.assign(new Error('서버에 이 회원의 알림 기기가 없어요 (no_device)'), { stage: 'save' })); return; }
  set(`<h3>테스트 알림을 보냈어요</h3><p>몇 초 안에 휴대폰 위쪽에 <b>'끼리톡 알림 테스트'</b> 알림이 떠요. 떴는지 알려 주세요.</p>
    <p class="nh-note" id="ntSrv">${esc(testResultText(null, r.devices))}</p>
    <div class="two" style="margin-top:14px"><button class="btn gray" data-nt="no">안 왔어요</button><button class="btn" data-nt="yes">왔어요 👍</button></div>`);
  let res = null; let repaired = false;
  const pollP = pollTestResult(r.test_id).then((x) => { res = x; return x; });
  sheet.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-nt]'); if (!btn || btn.disabled) return;
    if (btn.dataset.nt === 'yes') { closeIt(); toast('알림이 잘 오고 있어요 👍'); return; }
    if (btn.dataset.nt === 'again') { closeIt(); setTimeout(runNotifTest, 250); return; }
    // '안 왔어요' — 서버 결과를 받은 뒤에 원인을 판단 (결과 전에 휴대폰 탓으로 돌리지 않음)
    if (!res || res.state === 'pending') {
      $$('[data-nt]', sheet).forEach((x) => { x.disabled = true; });
      const ln = $('#ntSrv', sheet); if (ln) ln.textContent = '서버 결과를 확인하는 중이에요…';
      await pollP;
    }
    if (!alive()) return;
    closeIt();
    const done = res && res.state === 'done';
    const info = testResultText(res, r.devices);
    if (repaired) return;   // '닫기'
    if (done && !testOkHttp(res)) { showNotifHelp('server', Object.assign(new Error(`테스트 알림 서버 오류 · ${info}`), { stage: 'server' })); return; }
    if (done && res.sent === 0) { showNotifHelp('push', Object.assign(new Error(`서버가 보내지 못함 · ${info}`), { stage: 'push' })); return; }
    showNotifHelp(done ? 'phone' : 'unsure', Object.assign(new Error(`테스트 알림이 휴대폰에 뜨지 않음 · ${info}`), { stage: 'phone' }));
  });
  await pollP;
  if (!alive()) return;
  // 서버 응답은 정상인데 1대도 못 보냄 + 만료 정리됨 → 이 휴대폰 등록이 만료된 것: 새로 등록하고 다시 테스트하게 함
  if (res && res.state === 'done' && testOkHttp(res) && res.sent === 0 && res.removed > 0 && push.supported()) {
    try {
      const old = await push.current(); if (old) { try { await old.unsubscribe(); } catch { /* 무시 */ } }
      await enablePush({ silent: true });
      repaired = true;
    } catch (e) { console.warn('re-register', e); }
    if (!alive()) return;
    if (repaired) {
      set(`<h3>알림 등록을 새로 했어요</h3><p>이 휴대폰의 알림 등록이 만료돼 있어서 <b>새로 등록</b>했어요. 아래 <b>다시 테스트</b>를 눌러 알림이 오는지 확인해 주세요.</p>
        <div class="two" style="margin-top:14px"><button class="btn gray" data-nt="no">닫기</button><button class="btn" data-nt="again">다시 테스트</button></div>`);
      return;
    }
  }
  const line = $('#ntSrv', sheet);
  if (line) line.textContent = testResultText(res, r.devices);
}

async function turnOffNotif() {
  if (notifWorking) return;
  notifWorking = true;
  notifBusy(false, '알림을 끄는 중이에요…');
  setNotifOff(true);   // 이 기기에서 꺼 둔 것을 기억 → 앱을 다시 열어도 저절로 켜지지 않음
  try { if (IN_APP || push.supported()) await limitTime(disablePush(), 10000, '시간이 오래 걸려요'); } catch (ex) { console.warn('push off', ex); S.pushOn = false; }
  notifDone();
  toast('알림을 껐어요. 언제든 다시 켤 수 있어요');
}

// ---------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------
const splashHtml = () => `<div class="splash">${ic('appicon', 96)}<div class="splash-title">${esc(APP)}</div>
  <div class="dots"><span></span><span></span><span></span></div><div class="splash-sub">대화를 불러오고 있어요</div></div>`;

async function boot() {
  document.title = APP;
  captureInviteFromUrl();
  app.innerHTML = splashHtml();
  setOffline(!navigator.onLine);
  if (!api) return renderFatal('서버 연결 모듈을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
  if (!api.configured) return renderSetup();
  api.onAuthChange((id) => { if (id) enterApp(id); else leaveApp(); });
  // v1.42: 카카오톡처럼 — 이 기기에 저장해 둔 지난 화면(친구·채팅 목록)을 바로 보여 주고, 서버 확인은 뒤에서
  const peek = api.peekUid ? api.peekUid() : null;
  const snap = peek ? readSnap(peek) : null;
  if (snap) { enterApp(peek, { snap }); return; }
  let id = null;
  try { id = await api.getSession(); } catch (e) { console.warn(e); }
  if (id) await enterApp(id); else renderAuth();
}

function setOffline(off) {
  app.classList.toggle('offline', off);
  let bar = $('#offlineBar');
  if (off && !bar) {
    app.insertAdjacentHTML('beforeend', `<div class="offline-bar" id="offlineBar">${ic('wifioff', 18, 'flex:none')}<span style="flex:1">인터넷 연결이 끊겼어요. 다시 연결하는 중…</span><span class="spin-sm"></span></div>`);
  } else if (!off && bar) bar.remove();
}

function authShell(inner) {
  return `<div class="screen auth"><div class="scroll">
    <div class="auth-top">${ic('logo', 76)}<h1>${esc(APP)}</h1><p>친구끼리, 가볍게 대화해요</p></div>
    <div class="auth-card">${inner}</div></div></div>`;
}

// v1.17: 이용약관 · 개인정보처리방침 링크 (로그인 화면 아래)
const legalLinksHtml = () => `<div class="legal-links"><a href="./terms.html" target="_blank" rel="noopener">이용약관</a><span aria-hidden="true">·</span><a href="./privacy.html" target="_blank" rel="noopener"><b>개인정보처리방침</b></a>${CONTACT ? `<span aria-hidden="true">·</span><a href="mailto:${esc(CONTACT)}">문의</a>` : ''}</div>`;

function renderFatal(msg) {
  app.innerHTML = authShell(`<div class="setup-box">${esc(msg)}</div><button class="btn" onclick="location.reload()">새로고침</button>`);
  setOffline(!navigator.onLine);
}

function renderSetup() {
  app.innerHTML = authShell(`<div class="setup-box"><b>서버 연결 정보가 아직 입력되지 않았어요.</b>
      <ol>
        <li>Supabase 프로젝트를 만들고 <code>supabase/schema.sql</code>을 SQL Editor에서 실행합니다.</li>
        <li><code>js/config.js</code> 파일을 열어 <code>SUPABASE_URL</code>과 <code>SUPABASE_ANON_KEY</code>를 입력합니다.</li>
        <li>파일을 다시 올린 뒤 이 페이지를 새로고침합니다.</li>
      </ol>
      <p style="margin:12px 0 0;font-size:calc(13px * var(--fs, 1))">자세한 순서는 설치 가이드(README.md)를 참고하세요.</p></div>`);
  setOffline(!navigator.onLine);
}

function fieldHtml(name, label, { type = 'text', ph = '', help = '', auto = '', max = '' } = {}) {
  return `<div class="field" data-field="${name}"><label for="f-${name}">${label}</label>
    <input class="input" id="f-${name}" name="${name}" type="${type}" placeholder="${esc(ph)}" ${auto ? `autocomplete="${auto}"` : ''} ${max ? `maxlength="${max}"` : ''} autocapitalize="off" spellcheck="false">
    <div class="field-err" id="err-${name}"></div>${help ? `<div class="help">${esc(help)}</div>` : ''}</div>`;
}
function setFieldErr(root, name, msg) {
  const f = $(`[data-field="${name}"]`, root); if (!f) return;
  f.classList.toggle('err', !!msg);
  const e = $(`#err-${name}`, f);
  e.innerHTML = msg ? `${ic('alert', 16, 'flex:none')}${esc(msg)}` : '';
}

// v1.28: 로봇(자동 가입 프로그램) 막기 — Cloudflare Turnstile (js/config.js 에 CAPTCHA_SITE_KEY 를 넣었을 때만)
//   평소에는 아무것도 안 보이고, 의심스러울 때만 '사람인지 확인' 상자가 잠깐 뜸
const CAPTCHA_KEY = String(window.__captchaKey || CONFIG.CAPTCHA_SITE_KEY || '').trim();
let tsLoad = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!tsLoad) {
    tsLoad = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true;
      sc.onload = () => res(); sc.onerror = () => { tsLoad = null; rej(new Error('로봇 확인 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요')); };
      document.head.appendChild(sc);
    });
  }
  return tsLoad;
}
async function getCaptchaToken() {
  if (!CAPTCHA_KEY) return null;
  await loadTurnstile();
  let box = $('#capBox');
  if (!box) { document.body.insertAdjacentHTML('beforeend', '<div id="capBox" class="cap-box" hidden><div class="cap-card"><b>사람인지 확인할게요</b><div id="capWidget"></div></div></div>'); box = $('#capBox'); }
  return new Promise((resolve, reject) => {
    let wid = null; let done = false;
    const end = (fn, v) => { if (done) return; done = true; clearTimeout(tm); box.hidden = true; try { if (wid != null) window.turnstile.remove(wid); } catch { /* 없음 */ } fn(v); };
    const tm = setTimeout(() => end(reject, new Error('로봇 확인 시간이 지났어요. 다시 시도해 주세요')), 90000);
    wid = window.turnstile.render('#capWidget', {
      sitekey: CAPTCHA_KEY, appearance: 'interaction-only', language: 'ko',
      callback: (t) => end(resolve, t),
      'error-callback': () => end(reject, new Error('로봇이 아닌지 확인하지 못했어요. 다시 시도해 주세요')),
      'before-interactive-callback': () => { box.hidden = false; },
    });
  });
}

function renderAuth(mode = 'login') {
  clearLockState();   // v1.46: 로그인 화면에서는 잠금이 필요 없음
  document.documentElement.classList.remove('priv-away');   // v1.52
  const signup = mode === 'signup';
  app.innerHTML = authShell(`
    <div class="seg"><button type="button" data-mode="login" class="${signup ? '' : 'on'}">로그인</button><button type="button" data-mode="signup" class="${signup ? 'on' : ''}">회원가입</button></div>
    <form id="authForm" novalidate style="display:flex;flex-direction:column;gap:20px">
      <div class="auth-fields">
        ${signup ? fieldHtml('displayName', '이름', { ph: '친구에게 보일 이름', max: 20 }) : ''}
        ${fieldHtml('username', '아이디', { ph: signup ? '영문 소문자·숫자' : '아이디', help: signup ? '영문 소문자·숫자·밑줄(_) 3~20자' : '', auto: 'username', max: 20 })}
        ${fieldHtml('password', '비밀번호', { type: 'password', ph: signup ? '6자 이상' : '비밀번호', auto: signup ? 'new-password' : 'current-password' })}
        ${signup ? fieldHtml('password2', '비밀번호 확인', { type: 'password', ph: '한 번 더 입력', auto: 'new-password' }) : ''}
        ${signup ? fieldHtml('phone', '휴대폰 번호 <span class="rec-tag">권장</span>', { type: 'tel', ph: '010-1234-5678', help: '번호를 넣으면 친구가 내 휴대폰 번호로 나를 바로 찾아 추가할 수 있어요. 번호는 다른 회원에게 보이지 않아요', auto: 'tel', max: 16 }) : ''}
        ${signup ? `<label class="agree sub-agree" id="phoneAgreeRow" hidden><input type="checkbox" name="phoneAgree" value="yes"><span><b>[선택]</b> 휴대폰 번호 수집·이용에 동의해요<span class="agree-note">목적: 번호로 친구 찾기 · 보관: 직접 지우거나 탈퇴할 때까지 · 동의하지 않으면 번호 없이 가입돼요</span></span></label>` : ''}
      </div>
      ${signup ? `<div class="field agree-field" data-field="agree"><label class="agree"><input type="checkbox" name="agree" value="yes" id="f-agree">
        <span><a href="./terms.html" target="_blank" rel="noopener">이용약관</a>과 <a href="./privacy.html" target="_blank" rel="noopener">개인정보처리방침</a>에 동의하며, 만 14세 이상이에요 <b>(필수)</b></span></label>
        <div class="field-err" id="err-agree"></div></div>` : ''}
      <button class="btn" type="submit" id="authBtn">${signup ? '가입 신청하기' : '로그인'}</button>
    </form>
    ${signup ? `<div class="note-mint">${ic('shield', 18)}아이디는 가입 후 바꿀 수 없어요. 관리자 설정에 따라 승인 후 이용할 수 있어요.</div>`
    : `<div id="pwTicket" hidden></div><div class="foot-note">${api.resetWithCode ? '<button type="button" class="forgot-btn" id="forgotBtn">비밀번호를 잊었어요</button>' : '비밀번호를 잊었다면 관리자에게 초기화를 요청하세요.'}</div>`}
    ${legalLinksHtml()}`);

  setOffline(!navigator.onLine);
  showInviteBanner();
  $$('.seg button').forEach((b) => (b.onclick = () => renderAuth(b.dataset.mode)));
  const form = $('#authForm');
  const fb = $('#forgotBtn'); if (fb) fb.onclick = () => showForgotPassword((($('#f-username') || {}).value || '').trim().toLowerCase());
  if (!signup) checkPwTicket();   // v1.42: 비밀번호 찾기 요청이 승인됐는지
  form.addEventListener('input', (e) => {
    if (e.target.name) setFieldErr(form, e.target.name, '');
    if (e.target.name === 'phone') { const row = $('#phoneAgreeRow', form); if (row) row.hidden = !e.target.value.trim(); }   // v1.28: 번호를 넣을 때만 [선택] 동의
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'phoneAgree') setFieldErr(form, 'phone', ''); });
  form.addEventListener('change', (e) => { if (e.target.name === 'agree') setFieldErr(form, 'agree', ''); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const username = (f.username || '').trim().toLowerCase();
    const errs = {};
    if (signup && !(f.displayName || '').trim()) errs.displayName = '이름을 입력해 주세요';
    if (!username) errs.username = '아이디를 입력해 주세요';
    else if (!/^[a-z0-9_]{3,20}$/.test(username)) errs.username = '영문 소문자·숫자·밑줄(_) 3~20자로 입력해 주세요';
    if (!f.password) errs.password = '비밀번호를 입력해 주세요';
    else if (signup && f.password.length < 6) errs.password = '6자 이상 입력해 주세요';
    if (signup && (!f.password2 || f.password2 !== f.password)) errs.password2 = '비밀번호가 일치하지 않아요';
    const phone = signup ? (f.phone || '').trim() : '';
    if (phone && !normPhone(phone)) errs.phone = '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)';
    else if (phone && f.phoneAgree !== 'yes') errs.phone = "번호를 등록하려면 아래 '[선택] 휴대폰 번호 수집·이용'에 동의해 주세요 (원하지 않으면 번호 칸을 비워 주세요)";
    if (signup && f.agree !== 'yes') errs.agree = '약관에 동의해야 가입할 수 있어요';
    ['displayName', 'username', 'password', 'password2', 'phone', 'agree'].forEach((k) => setFieldErr(form, k, errs[k] || ''));
    if (Object.keys(errs).length) return;
    // v1.25: 휴대폰 번호는 권장 — 비워 두면 한 번만 안내하고, 그래도 원하면 번호 없이 가입
    if (signup && !phone && !form.dataset.noPhoneOk) {
      const skip = await ask('휴대폰 번호 없이 가입할까요?', '번호를 넣으면 친구가 내 휴대폰 번호로 나를 쉽게 찾을 수 있어요. 번호는 나중에 더보기 → 휴대폰 번호에서 등록할 수도 있어요.', '번호 없이 가입', false, '번호 넣기');
      if (!skip) { const pi = $('#f-phone'); if (pi) pi.focus(); return; }
      form.dataset.noPhoneOk = '1';
    }
    const btn = $('#authBtn');
    btn.disabled = true; btn.innerHTML = '<span class="spin-sm" style="width:18px;height:18px;border-width:2.5px;border-color:rgba(12,59,48,.25);border-top-color:#0C3B30"></span>';
    try {
      const captchaToken = await getCaptchaToken();
      const id = signup
        ? await api.signUp({ username, password: f.password, displayName: f.displayName, captchaToken })
        : await api.signIn({ username, password: f.password, captchaToken });
      S.freshLogin = !signup;   // v1.48: 방금 비밀번호로 로그인함 → 새 PC면 휴대폰에 알림
      if (!signup) { const pw = f.password; S.loginPw = pw; setTimeout(() => { if (S.loginPw === pw) S.loginPw = ''; }, 10 * 60e3); }   // v1.41: 임시 비밀번호 바꾸기 창에만 (저장 안 함)
      let phoneErr = null;
      if (phone && api.setMyPhone) {
        try { const v = await api.setMyPhone(phone, true); S.phone = { phone: v, findable: true }; } catch (pe) { phoneErr = pe; }
      }
      await enterApp(id);
      if (signup && api.createRecoveryCode && !window.__noRcOffer) { const pw = f.password; setTimeout(() => offerRecoveryAfterReset(pw, { signup: true }), 1200); }   // v1.42: 가입하자마자 복구 코드 (휴대폰을 바꿔도 혼자 찾게)
      if (phoneErr) toast(`가입은 됐지만 휴대폰 번호는 저장하지 못했어요. ${phoneErr.message} (더보기 → 휴대폰 번호에서 다시 등록하거나 확인을 요청할 수 있어요)`, { error: true, ms: 7000 });
    } catch (ex) {
      const msg = ex.message || '오류가 발생했어요.';
      setFieldErr(form, /아이디/.test(msg) && signup ? 'username' : 'password', msg);
      btn.disabled = false; btn.textContent = signup ? '가입 신청하기' : '로그인';
    }
  };
}

// ---------------------------------------------------------------------
// v1.42: 빠른 시작 — 지난번 친구·채팅 목록을 이 기기에만 저장해 두었다가 켤 때 바로 보여 줌 (로그아웃하면 지움)
// ---------------------------------------------------------------------
const SNAP_PREFIX = 'kkiri-snap-';
function readSnap(uid) {
  try {
    const v = JSON.parse(localStorage.getItem(SNAP_PREFIX + uid) || 'null');
    if (!v || v.v !== 1 || v.ver !== VERSION || !v.me || v.me.id !== uid || (v.me.status && v.me.status !== 'active')) return null;
    if ('terms_agreed_at' in v.me && !v.me.terms_agreed_at) return null;
    if (!Array.isArray(v.friends) || !Array.isArray(v.rooms) || Date.now() - (v.at || 0) > 30 * 864e5) return null;
    return v;
  } catch { return null; }
}
let snapT = null;
function saveSnapSoon() {
  clearTimeout(snapT);
  const uid = S.uid;
  snapT = setTimeout(() => {
    if (!S.entered || S.uid !== uid || !S.me || S.me.id !== uid || (S.me.status && S.me.status !== 'active') || !S.roomsLoaded || S.fromSnap || !S.snapOk) return;
    const v = { v: 1, ver: VERSION, at: Date.now(), me: S.me, friends: S.friends, rooms: S.rooms, blocks: [...(S.blocks || [])],
      info: { keepDays: S.keepDays, keepFrom: S.keepFrom, dbVersion: S.dbVersion, msgKeepDays: S.msgKeepDays, msgKeepFrom: S.msgKeepFrom } };
    try { localStorage.setItem(SNAP_PREFIX + uid, JSON.stringify(v)); }
    catch { try { localStorage.removeItem(SNAP_PREFIX + uid); } catch { /* 저장 공간 없음 */ } }
  }, 1200);
}
function clearSnaps() {
  clearTimeout(snapT);
  try { Object.keys(localStorage).filter((k) => k.startsWith(SNAP_PREFIX)).forEach((k) => localStorage.removeItem(k)); } catch { /* 없음 */ }
}
function applySnap(v) {
  S.me = v.me; cacheProfile(S.me);
  S.friends = v.friends; S.friends.forEach(cacheProfile);
  S.rooms = v.rooms.slice().sort(roomOrder); S.roomsLoaded = true;
  S.muted = new Map(S.rooms.map((r) => [r.room_id, !!r.muted]));
  S.rooms.forEach((r) => (r.members || []).forEach(cacheProfile));
  S.blocks = new Set(v.blocks || []);
  const i = v.info || {};
  S.keepDays = i.keepDays || 0; S.keepFrom = i.keepFrom || 0; S.dbVersion = i.dbVersion || null; S.msgKeepDays = i.msgKeepDays || 0; S.msgKeepFrom = i.msgKeepFrom || 0;
}

// v1.37: 켤 때 내 정보와 친구·채팅 목록을 기다리지 않고 한꺼번에 요청 (서버 왕복 한 번 줄임)
//   내 정보를 확인한 뒤(정지·약관 등) 받아 둔 목록을 그대로 씀. 각 목록은 한 번만 쓰고, 그다음부터는 새로 받음
function prefetchLists() {
  const q = (fn) => { if (typeof fn !== 'function') return null; const p = Promise.resolve().then(fn); p.catch(() => {}); return p; };
  S.pre = { friends: q(() => api.listFriends()), rooms: q(() => api.listRooms()), blocks: api.myBlocks ? q(() => api.myBlocks()) : null, info: api.appInfo ? q(() => api.appInfo()) : null, uid: S.uid };
}
function takePre(k) {
  const pre = S.pre;
  if (!pre || pre.uid !== S.uid || !pre[k]) return null;
  const p = pre[k]; pre[k] = null;
  return p;
}
async function enterApp(id, { snap = null } = {}) {
  if (S.entered && S.uid === id) { if (S.snapWait) resumeSnap(id); return; }   // 기다리던 중 로그인 확인이 됨 → 바로 이어서
  S.uid = id; S.entered = true; S.snapOk = false; S.friendsOk = false; S.roomsOk = false;
  checkLock();   // v1.46: 쉬는 사이 잠길 시간이 지났으면 화면을 보여 주기 전에 잠금
  updatePrivacyBlur();   // v1.52
  if (snap) {   // v1.42: 지난 화면을 바로
    try {
      S.fromSnap = true;
      loadImgCache(); applySnap(snap); updateLockWho(); buildShell(); updateBadges(); route();
      if (!location.hash || location.hash === '#/') renderMain();
    } catch (e) {   // 저장해 둔 화면이 맞지 않음 → 버리고 평소대로 (매번 막히지 않게)
      console.warn('snap', e); clearSnaps(); S.fromSnap = false; S.entered = false; S.uid = null;
      if (S.room) { try { closeRoom(); } catch { /* 무시 */ } }
      app.innerHTML = splashHtml();
      return api.getSession().then((sid) => (sid ? enterApp(sid) : renderAuth())).catch(() => renderAuth());
    }
    return resumeSnap(id);
  }
  app.innerHTML = splashHtml();
  return enterRest(id);
}
// 지난 화면을 보여 주는 동안 로그인 확인 → 됐으면 이어서, 아직 모르면(인터넷·잠깐 오류) 기다렸다 다시, 정말 풀렸으면 로그인 화면
async function resumeSnap(id) {
  stopSnapWait();
  let sid = null;
  try { sid = await api.getSession(); } catch (e) { console.warn(e); }
  if (!S.entered || S.uid !== id) return;
  if (sid === id) return enterRest(id, true);
  if (api.peekUid() === id) { waitSnap(id); return; }   // 로그인 정보는 그대로 있음 → 확인을 못 했을 뿐 (로그아웃이 아님)
  S.fromSnap = false; clearSnaps();
  leaveApp();   // 로그인이 풀림 → 로그인 화면
  if (sid) enterApp(sid);
}
const SNAP_RETRY = [5, 15, 30, 60];
function waitSnap(id) {
  stopSnapWait();
  const n = S.snapTries = (S.snapTries || 0) + 1;
  const go = () => { if (S.entered && S.uid === id && S.snapWait) resumeSnap(id); };
  const onVis = () => { if (!document.hidden) go(); };
  const t = setTimeout(go, SNAP_RETRY[Math.min(n - 1, SNAP_RETRY.length - 1)] * 1000);
  window.addEventListener('online', go); document.addEventListener('visibilitychange', onVis);
  S.snapWait = () => { clearTimeout(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', onVis); };
  setOffline(!navigator.onLine);
}
function stopSnapWait() { if (S.snapWait) { S.snapWait(); S.snapWait = null; } }
async function enterRest(id, snapMode = false) {
  setOffline(!navigator.onLine);
  prefetchLists();
  try {
    S.me = await api.getMyProfile();
  } catch (e) {
    S.pre = null;
    if (!S.entered || S.uid !== id) return;
    if (snapMode && S.fromSnap && (!navigator.onLine || /인터넷 연결|Failed to fetch|NetworkError|Load failed|timeout|시간|5\d\d|서버/i.test(e.message || ''))) {   // 지난 화면을 둔 채로 잠시 뒤 다시
      waitSnap(id);
      return;
    }
    if (snapMode) S.fromSnap = false;
    S.entered = false; S.uid = null;
    // v1.27: 인터넷이 안 될 때는 로그인 화면 대신 '연결되면 다시 시도' 화면 (로그인은 그대로 유지)
    if (!navigator.onLine || /인터넷 연결|Failed to fetch|NetworkError|Load failed/i.test(e.message || '')) { renderOfflineStart(id); return; }
    renderAuth();
    showErr(e);
    return;
  }
  if (!S.entered || S.uid !== id) return;   // 기다리는 사이 로그아웃함
  S.snapTries = 0;
  if (!snapMode) loadImgCache();
  // v1.37: 정지·승인 대기 상태에서 미리 받은 목록은 비어 있음 → 쓰지 않고 새로 받음
  if (S.me.status && S.me.status !== 'active') S.pre = null;
  // v1.18: 정지 기간이 끝났으면 풀고 들어감
  if (S.me.status === 'suspended' && api.refreshMyStatus) {
    try { if ((await api.refreshMyStatus()) === 'active') S.me = await api.getMyProfile(); } catch { /* 예전 데이터베이스 */ }
  }
  if (S.me.status && S.me.status !== 'active') { S.pre = null; S.fromSnap = false; clearSnaps(); renderBlocked(S.me.status); return; }
  // v1.17: 약관 동의 전에 가입한 회원은 한 번 동의를 받음 (데이터베이스가 예전 버전이면 건너뜀)
  if ('terms_agreed_at' in S.me && !S.me.terms_agreed_at && api.agreeTerms) {
    S.fromSnap = false; clearSnaps();
    if (!(await askTerms())) return;
    S.pre = null;   // v1.37: 동의 화면에 머문 사이 바뀌었을 수 있어서 새로 받음
  }
  cacheProfile(S.me);
  updateLockWho();   // v1.46
  const wasSnap = S.fromSnap && $('#main');
  if (!wasSnap) buildShell();   // 지난 화면을 보여 주고 있으면 그대로 두고 내용만 바꿈
  else if (S.tab === 'more' && !S.room) renderMain();
  if (wasSnap && !S.me.is_admin && /^#\/admin/.test(location.hash)) go('#/friends');   // 지난 화면에선 관리자였지만 지금은 아님
  if (S.unsub) { try { S.unsub(); } catch { /* 무시 */ } }
  S.unsub = api.subscribe(rtHandlers());
  let loadsOk = true;
  await Promise.all([loadFriends(), loadRooms(), loadBlocks(), loadAppInfo()]).catch((e) => { loadsOk = false; showErr(e); });
  if (!S.entered || S.uid !== id) return;
  S.fromSnap = false; S.snapOk = loadsOk;   // 다 받았을 때만 저장 (예전 내용에 새 날짜가 붙지 않게)
  if (wasSnap && S.room) catchUp({ force: true });   // 지난 화면에서 바로 연 대화방: 그 사이 온 메시지
  loadCustomStickers();   // v1.28
  loadSuggestions();
  loadRequests();
  loadMyInquiries().then(() => { const b = $('#inqBadge'); if (b) b.innerHTML = inqBadgeHtml(); });   // v1.18
  if (wasSnap) { if (!S.room) renderMain(); } else route();
  saveSnapSoon();   // 다음에 켤 때 바로 보여 줄 화면
  handlePendingInvite();
  if (S.pendingNotifHash) { const h = S.pendingNotifHash; S.pendingNotifHash = null; if (location.hash !== h) go(h); }   // v1.35: 알림을 눌러 앱이 켜짐
  touchLastSeen();
  const pushP = enablePush({ silent: true }).then(() => { if (S.tab === 'more' && !S.room) renderMain(); }).catch((e) => console.warn('push', e));
  if (WIN_ROOM) { /* v1.46: PC 대화방 창에서는 알림 켜기 안내·정리 작업을 하지 않음 (끼리톡 창이 함) */ }
  else if (IN_APP) pushP.finally(() => maybeAskNotif()); else maybeAskNotif();   // v1.35: 앱은 권한 상태를 먼저 확인한 뒤
  if (!WIN_ROOM) setTimeout(sweepExpired, 8000);   // v1.19: 화면이 다 뜬 뒤 천천히
  loadSecurity();   // v1.41: 임시 비밀번호로 들어왔는지, 복구 코드가 있는지
  // v1.42: 비밀번호 찾기 요청이 '전에 쓰던 기기'에서 왔는지 알 수 있게 · v1.48: 방금 로그인했으면 새 PC인지 확인해 다른 기기에 알림
  if (api.noteDevice && !dbOutdated()) {
    if (S.freshLogin && api.noteLogin) {   // v1.49: PC는 로그인할 때마다 다른 기기에 알림 (이 PC 자신에게는 안 보내게 알림 등록이 끝난 뒤)
      const kind = IS_PC ? 'pc' : IN_APP ? 'app' : 'phone';
      Promise.race([pushP, new Promise((r) => setTimeout(r, 6000))]).catch(() => {})
        .then(() => { if (S.entered && S.uid === id) return api.noteLogin(devId(), loginLabel(), kind, pushEndpoint()); }).catch(() => {});
    }
    else api.noteDevice(devId()).catch(() => {});
  }
  S.freshLogin = false;
  if (!WIN_ROOM) setTimeout(() => checkLoginAlerts(true), 2500);   // v1.48: 다른 기기(새 PC)에서 로그인한 것을 알려 줌
  { const tk = getTicket(); if (tk && S.me && tk.u === S.me.username) cancelTicket(); }   // 비밀번호가 생각나서 로그인함 → 요청도 취소
  if (S.me && S.me.is_admin) setTimeout(() => notePwReqs(true), 2500);   // v1.42: 관리자 — 알림을 눌러 들어왔으면 바로 알 수 있게
}

// v1.19: 사진·파일 보관 기간 (데이터베이스가 예전 버전이면 0 → '보관 기간 지남' 표시 안 함)
async function loadAppInfo() {
  if (!api.appInfo) return;
  try {
    const i = await (takePre('info') || api.appInfo());
    S.keepDays = i && Number(i.media_keep_days) > 0 ? Number(i.media_keep_days) : 0;
    S.keepFrom = i && i.media_keep_from ? Date.parse(i.media_keep_from) || 0 : 0;
    S.dbVersion = i && i.db_version ? String(i.db_version) : null;
    S.msgKeepDays = i && Number(i.msg_keep_days) > 0 ? Number(i.msg_keep_days) : 0;
    S.msgKeepFrom = i && i.msg_keep_from ? Date.parse(i.msg_keep_from) || 0 : 0;
  } catch { S.keepDays = 0; S.keepFrom = 0; S.dbVersion = null; S.msgKeepDays = 0; S.msgKeepFrom = 0; }
}
// v1.21: 보관 기간 안내 (v1.22: 대화방 메뉴(삼선)에서 보여 줌)
function keepNoteText() {
  if (!S.room || isNoticeRoom() || (!S.msgKeepDays && !S.keepDays)) return '';
  const parts = [];
  if (S.msgKeepDays) parts.push(`대화는 ${S.msgKeepDays}일`);
  if (S.keepDays) parts.push(`사진·파일은 ${S.keepDays}일`);
  return `${parts.join(', ')} 동안 보관되고, 지나면 서버에서 자동으로 지워져요. 중요한 내용은 따로 저장해 두세요`;
}
// 보관 기간이 지나 저장 공간에서 지워진(또는 곧 지워질) 사진·파일인가?
function mediaExpired(m) {
  if (!m || !isNum(m.id) || (m.kind !== 'image' && m.kind !== 'file')) return false;
  if (m.media_gone_at) return true;
  if (!S.keepDays) return false;
  const t = Date.parse(m.created_at);
  return Number.isFinite(t) && Date.now() - Math.max(t, S.keepFrom) > S.keepDays * 864e5;
}
// 지워지기까지 남은 날 (보관 기간이 없으면 null)
function mediaDaysLeft(m) {
  if (!S.keepDays || !m || !isNum(m.id)) return null;
  const t = Date.parse(m.created_at); if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((Math.max(t, S.keepFrom) + S.keepDays * 864e5 - Date.now()) / 864e5));
}
// v1.19: 보관 기간이 지난 사진·파일을 저장 공간에서 지움 — 회원 앱은 내 방 것을 6시간에 한 번 조금씩,
//        관리자 앱은 아무도 안 여는 방에 남은 것까지 12시간에 한 번 (서버 비용 없이 앱들이 나눠서 정리)
function sweepDue(key, ms) {
  try {
    const last = Number(localStorage.getItem(key)) || 0;
    if (Date.now() - last < ms) return false;
    localStorage.setItem(key, String(Date.now()));
    return true;
  } catch { if (S[key]) return false; S[key] = true; return true; }
}
async function sweepExpired() {
  if (!S.entered || !S.keepDays || !api.sweepExpiredMedia) return;
  if (sweepDue('kkiri-sweep:' + S.uid, 6 * 3600e3)) {
    try { await api.sweepExpiredMedia(); } catch (e) { console.warn('sweep', e); }
  }
  if (S.entered && S.me && S.me.is_admin && api.adminExpiredMedia && sweepDue('kkiri-sweep-admin:' + S.uid, 12 * 3600e3)) {
    cleanExpired(true);
  }
}

// ---------------------------------------------------------------------
// v1.22: 알림 소리 — 앱을 보고 있을 때 울릴 소리를 고름 (기기마다 저장)
//   앱을 닫아 두었을 때 오는 휴대폰 알림의 소리는 웹앱이 정할 수 없어 휴대폰 설정에서 고르도록 안내
// ---------------------------------------------------------------------
// v1.38: 기본을 '끼톡 멜로디'로, 끼리톡 전용 소리 10가지 추가 (앱 2.0 의 KkiriSounds·서버 send-push 의 APP_SOUNDS 와 같은 목록)
const DEFAULT_SOUND = 'kkitok2';
const SOUNDS = [['kkitok2', '끼톡 멜로디 (기본)'], ['kkitok', '끼톡!'],
  ['kkiriring', '끼리링'], ['drops', '퐁퐁퐁'], ['marimba', '마림바'], ['boing', '뾰롱'], ['knock', '똑똑'],
  ['sparkle', '별빛'], ['dingdongdaeng', '딩동댕'], ['whistle', '휘릭'], ['harp', '하프'], ['musicbox', '오르골'],
  ['dingdong', '띵동'], ['pop', '뽁'], ['chime', '차임벨'], ['tok', '톡톡'], ['bell', '맑은 종'], ['none', '소리 없음']];
// v1.23: 끼리톡 전용 알림음 (파일) — 휴대폰 알림음으로도 쓸 수 있게 내려받기 제공
const SOUND_FILES = { kkitok: ['./sounds/kkitok.mp3', 'kkitok.mp3'], kkitok2: ['./sounds/kkitok-melody.mp3', 'kkitok-melody.mp3'],
  ...Object.fromEntries(['kkiriring', 'drops', 'marimba', 'boing', 'knock', 'sparkle', 'dingdongdaeng', 'whistle', 'harp', 'musicbox'].map((k) => [k, [`./sounds/${k}.mp3`, `kkiritalk-${k}.mp3`]])) };
const soundBufs = new Map();
async function loadSoundBuf(name) {
  if (soundBufs.has(name)) return soundBufs.get(name);
  const ctx = getAudio(); if (!ctx || !SOUND_FILES[name]) return null;
  const p = fetch(SOUND_FILES[name][0]).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('sound'))))
    .then((ab) => new Promise((res, rej) => { const q = ctx.decodeAudioData(ab, res, rej); if (q && q.then) q.then(res, rej); }))
    .catch(() => { soundBufs.delete(name); return null; });
  soundBufs.set(name, p);
  return p;
}
const SOUND_KEY = 'kkiri-sound'; const VIB_KEY = 'kkiri-vibrate';
const soundLabel = (k) => (SOUNDS.find((x) => x[0] === k) || SOUNDS[0])[1];
function soundPref() { try { const v = localStorage.getItem(SOUND_KEY); return SOUNDS.some((x) => x[0] === v) ? v : DEFAULT_SOUND; } catch { return S.sound || DEFAULT_SOUND; } }
function vibratePref() { try { return localStorage.getItem(VIB_KEY) !== '0'; } catch { return S.vibrate !== false; } }
function setSoundPref(k) { S.sound = k; try { localStorage.setItem(SOUND_KEY, k); } catch { /* 저장 안 됨 */ } }
// v1.38: 끼리톡 앱 2.0 — 고른 소리를 앱을 닫아 두었을 때 오는 알림에도 (휴대폰에 그 소리 알림 종류를 만들고, 서버에도 저장)
// 휴대폰(알림 종류)과 서버(보낼 소리)에 같은 소리를 저장 — 미리 듣기로 여러 개를 빠르게 눌러도 마지막 것만, 차례대로, 실패하면 다시
const sndQ = { want: null, busy: false, timer: 0 };
function applyAppSound(k = soundPref()) {
  if (!IN_APP || !knHas('setSound')) return false;
  sndQ.want = `${k}|${popupSupported() ? dispPref().popup : true}`;   // v1.39: 소리 + 알림 팝업
  clearTimeout(sndQ.timer);
  sndQ.timer = setTimeout(runAppSound, 400);
  return true;
}
async function runAppSound() {
  if (sndQ.busy) return;   // 돌고 있는 쪽이 바뀐 소리(sndQ.want)를 이어서 처리
  sndQ.busy = true;
  try {
    let fails = 0;
    for (;;) {
      const want = sndQ.want; const [k, pop] = want.split('|');
      try { notePopup(await limitTime(KN().setSound(popupSupported() ? { key: k, popup: pop !== 'false' } : { key: k }), 5000, 'sound')); } catch (e) { console.warn('sound', e); }
      let ok = true;
      if (S.pushOn && nat.saved && appPushReady()) { try { await limitTime(api.saveAppPush(nat.saved, k), 15000, 'sound save'); } catch (e) { ok = false; console.warn('sound save', e); } }
      syncDisplay();   // v1.39: 팝업을 바꿨으면 서버도 (그 채널로 보내게)
      appNotifStatus().catch(() => {});   // 새 알림 종류의 켜짐/꺼짐
      if (sndQ.want !== want) { fails = 0; continue; }   // 그 사이에 또 바꿈 → 마지막 것으로 한 번 더
      if (ok || ++fails >= 3) break;                  // 서버 저장 실패는 3번까지 (그래도 안 되면 다음에 앱을 켤 때 다시 저장돼요)
      await new Promise((r) => setTimeout(r, 3000 * fails));
    }
  } finally { sndQ.busy = false; }
}
// 서버에 저장할 소리 — 소리 고르기를 모르는 예전 앱이면 보내지 않음(서버는 기본 소리로)
const appSoundKey = () => (knHas('setSound') ? soundPref() : null);
// v1.39: 휴대폰이 알려 준 지금의 알림 팝업 (setSound 결과)
function notePopup(r) { if (r && typeof r.popup === 'boolean') nat.popup = r.popup; return r; }

// ---------------------------------------------------------------------
// v1.39: 알림 표시 — 이 휴대폰(기기)마다: 알림 내용(이름 + 메시지 / 이름 / 표시 안 함), 끼리톡 앱은 알림 팝업(받기 / 사용 안 함)
//   서버의 기기 정보(push_subscriptions.preview·popup)에 저장 → send-push 가 기기마다 내용을 바꿔서 보냄
// ---------------------------------------------------------------------
const DISP_KEY = 'kkiri-notif-disp';
const PREVIEWS = [['full', '이름 + 메시지'], ['name', '이름'], ['none', '표시 안 함']];
function dispPref() {
  let j = S.disp || {};
  try { j = JSON.parse(localStorage.getItem(DISP_KEY) || 'null') || j; } catch { /* 저장 안 됨 */ }
  return { preview: PREVIEWS.some((x) => x[0] === j.preview) ? j.preview : 'full', popup: j.popup !== false, at: Number(j.at) > 0 ? Number(j.at) : 0 };
}
function setDispPref(d) { d = { ...d, at: Math.max(Date.now(), (d.at || 0) + 1) }; S.disp = d; try { localStorage.setItem(DISP_KEY, JSON.stringify(d)); } catch { /* 저장 안 됨 */ } }
// 서버에 보낼 표시 설정 — 팝업은 휴대폰이 실제로 적용했다고 알려 준 값 (그래야 서버가 휴대폰에 있는 알림 종류로 보냄)
function dispForServer() {
  const d = dispPref();
  const popup = popupSupported() ? (typeof nat.popup === 'boolean' ? nat.popup : d.popup) : true;
  return { preview: d.preview, popup, at: d.at };
}
// 서버 저장에 표시 설정도 함께 보낼 수 있는지 (데이터베이스 1.28 이상)
const dispSave = () => (api.setPushPrefs && !dbOutdated() ? dispForServer() : undefined);
const popupSupported = () => IN_APP && knHas('setPopup');   // 팝업 끄기는 이 기능이 들어간 끼리톡 앱에서만
const previewLabel = (k) => (PREVIEWS.find((x) => x[0] === k) || PREVIEWS[0])[1];
const pushEndpoint = () => (IN_APP ? (nat.saved ? 'fcm:' + nat.saved : '') : (S.pushEp || ''));
// 이 기기의 알림 표시를 서버에 맞춤 — 기기 등록(저장) 뒤와 설정을 바꿀 때. 차례대로, 실패하면 2번 더
const dispQ = { busy: false, again: false };
async function syncDisplay() {
  if (dispQ.busy) { dispQ.again = true; return; }
  dispQ.busy = true;
  try {
    let fails = 0;
    do {
      dispQ.again = false;
      const ep = pushEndpoint();
      if (!S.pushOn || !ep || !api.setPushPrefs || dbOutdated()) return;
      if (popupSupported() && nat.ready) await limitTime(nat.ready, 6000, 'ready').catch(() => {});
      const d = dispForServer();
      try { await limitTime(api.setPushPrefs(ep, d.preview, d.popup, d.at), 15000, 'display'); fails = 0; } catch (e) {
        console.warn('display', e);
        if (++fails < 3) { await new Promise((r) => setTimeout(r, 3000 * fails)); dispQ.again = true; }
      }
    } while (dispQ.again);
  } finally { dispQ.busy = false; }
}
// 앱이 열려 있지만 화면을 내려 둔 동안 직접 띄우는 알림도 같은 규칙으로 (kind: msg · friend · conn)
function notifContent(title, body, kind = 'msg') {
  const p = dispPref().preview;
  const hidden = kind === 'msg' ? '새 메시지가 도착했어요.' : kind === 'friend' ? '새 친구 요청이 있어요.' : '새 친구가 생겼어요.';
  if (p === 'name') return [title, kind === 'msg' ? hidden : body];
  if (p === 'none') return [APP, hidden];
  return [title, body];
}
function setVibratePref(on) { S.vibrate = on; try { localStorage.setItem(VIB_KEY, on ? '1' : '0'); } catch { /* 저장 안 됨 */ } }
let audioCtx = null;
function getAudio() {
  if (!audioCtx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { audioCtx = new C(); } catch { return null; } }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
// 휴대폰은 화면을 한 번 눌러야 소리를 낼 수 있어서, 처음 누를 때 미리 준비해 둠
document.addEventListener('pointerdown', () => { if (!audioCtx) getAudio(); const k = soundPref(); if (SOUND_FILES[k]) loadSoundBuf(k); }, { once: true, capture: true });
// 소리를 파일 없이 만들어 냄 (음 높이·길이·파형)
function tone(ctx, freq, start, dur, { type = 'sine', vol = 0.22, to = null } = {}) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, start);
  if (to) o.frequency.exponentialRampToValueAtTime(to, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(start); o.stop(start + dur + 0.02);
}
function playSound(name) {
  document.documentElement.dataset.lastSound = name;   // (테스트 확인용)
  if (name === 'none') return;
  if (SOUND_FILES[name]) {   // 끼톡: 녹음 파일 재생 (못 불러오면 '띵동' 으로 대신)
    const ctx = getAudio();
    if (!ctx) { try { const a = new Audio(SOUND_FILES[name][0]); a.volume = 0.9; a.play().catch(() => {}); } catch { /* 없음 */ } return; }
    loadSoundBuf(name).then((buf) => {
      if (!buf) { playSound('dingdong'); document.documentElement.dataset.lastSound = name; return; }
      try { const src = ctx.createBufferSource(); const g = ctx.createGain(); g.gain.value = 0.9; src.buffer = buf; src.connect(g).connect(ctx.destination); src.start(); } catch { /* 없음 */ }
    });
    return;
  }
  const ctx = getAudio(); if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  try {
    if (name === 'pop') tone(ctx, 1400, t, 0.09, { to: 380, vol: 0.3 });
    else if (name === 'chime') { [1047, 1319, 1568].forEach((f, i) => tone(ctx, f, t + i * 0.11, 0.45, { type: 'triangle', vol: 0.18 })); }
    else if (name === 'tok') { tone(ctx, 1800, t, 0.05, { type: 'square', vol: 0.08 }); tone(ctx, 1800, t + 0.12, 0.05, { type: 'square', vol: 0.08 }); }
    else if (name === 'bell') { tone(ctx, 1568, t, 0.9, { vol: 0.2 }); tone(ctx, 3136, t, 0.5, { vol: 0.05 }); }
    else { tone(ctx, 880, t, 0.22, { vol: 0.22 }); tone(ctx, 660, t + 0.18, 0.32, { vol: 0.22 }); }   // 띵동
  } catch { /* 소리를 못 내는 기기 */ }
}
let lastAlertAt = 0;
function alertFeedback() {
  if (Date.now() - lastAlertAt < 1200) return;   // 한꺼번에 여러 개 와도 한 번만
  lastAlertAt = Date.now();
  playSound(soundPref());
  if (vibratePref() && navigator.vibrate) { try { navigator.vibrate([60, 50, 60]); } catch { /* 없음 */ } }
}
function phoneKind() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return /SM-|Samsung/i.test(ua) ? 'samsung' : 'android';
  return 'pc';
}
const PHONE_GUIDE = {
  samsung: ['갤럭시', `<ol><li>${esc(APP)} 알림을 <b>한 번 이상 받은 뒤</b>에 할 수 있어요 (알림을 받아야 소리 항목이 생겨요)</li><li>휴대폰 <b>설정</b> → <b>알림</b> → <b>고급 설정</b> → <b>알림 카테고리 관리</b>(또는 '앱별 알림 카테고리 관리')를 <b>켬</b></li><li><b>설정</b> → <b>애플리케이션</b> → <b>${esc(APP)}</b> → <b>알림</b> → 맨 아래 <b>알림 카테고리</b>에서 항목(예: '일반')을 누름</li><li><b>소리</b>를 눌러 휴대폰 기본 알림음이나 원하는 소리를 고름 (진동도 여기서)</li></ol><p>빠른 방법: 홈 화면의 ${esc(APP)} 아이콘을 길게 누르고 <b>ⓘ(앱 정보)</b> → <b>알림</b></p>`],
  android: ['안드로이드', `<ol><li>휴대폰 <b>설정</b> → <b>앱</b> → <b>${esc(APP)}</b></li><li><b>알림</b> → 알림 종류(예: '일반')를 누름</li><li><b>소리</b>에서 휴대폰 기본 알림음이나 원하는 소리를 고름</li></ol><p>홈 화면에 설치하지 않고 크롬에서 쓰는 중이면: 설정 → 앱 → <b>Chrome</b> → 알림 → 사이트 목록에서 ${esc(APP)} 주소 → 소리</p>`],
  ios: ['아이폰', `<p>아이폰은 홈 화면에 추가한 앱의 알림 소리를 따로 고를 수 없고, 아이폰 기본 알림음이 울려요.</p><ol><li><b>설정</b> → <b>알림</b> → <b>${esc(APP)}</b></li><li><b>사운드</b>를 켜거나 끌 수 있어요</li></ol>`],
  pc: ['컴퓨터', '<p>컴퓨터는 운영체제(윈도우·맥) 알림 설정에서 브라우저 알림 소리를 바꿀 수 있어요.</p>'],
};
// v1.39: 알림 표시 (알림 팝업 · 알림 내용)
const dispSub = () => { const d = dispPref(); return `알림 내용: ${previewLabel(d.preview)}${popupSupported() ? ` · 팝업 ${d.popup ? '받기' : '사용 안 함'}` : ''}`; };
// v1.43: 글씨체 고르기 — 고르는 즉시 앱 전체에 적용, 이 휴대폰에만 저장
function showFontSettings() {
  const DEMO = '안녕하세요! 오늘 저녁에 만나요 😊 가나다 ABC 123';
  const row = ([k, name, sub]) => `<button class="snd-row font-row ${k === 'system' ? 'sys' : 'gm'} ${fontPref() === k ? 'on' : ''}" data-font="${k}" role="radio" aria-checked="${fontPref() === k}">
      <span class="fr-top"><span class="fr-name">${esc(name)}${sub ? ` <small style="color:var(--ink3)">${esc(sub)}</small>` : ''}</span><span class="ck">${ic('check', 16)}</span></span>
      <span class="fr-demo">${esc(DEMO)}</span></button>`;
  openSheet({
    title: '글씨체',
    body: `<p class="sheet-desc" style="margin-top:0">${esc(APP)}에서 쓰는 글씨체를 골라요. 고르는 즉시 바뀌고, 이 ${DEV_WORD}에만 적용돼요.</p>
      <div class="card snd-list" role="radiogroup" aria-label="글씨체">${FONTS.map(row).join('')}</div>
      <p class="sheet-desc">${IS_PC ? "'컴퓨터 글씨체'는 컴퓨터에 설정된 기본 글꼴(윈도우는 맑은 고딕 등)로 보여요." : "'휴대폰 글씨체'는 휴대폰 설정의 글꼴을 따라가요. 따로 내려받은 꾸밈 글꼴은 휴대폰에 따라 적용되지 않을 수 있어요."} 이모티콘 속 글자는 바뀌지 않아요.</p>
      <button class="btn" data-close style="margin-top:6px">확인</button>`,
    onMount(sheet) {
      sheet.addEventListener('click', (e) => {
        const b = e.target.closest('[data-font]'); if (!b) return;
        const v = b.dataset.font === 'system' ? 'system' : 'gmarket';
        try { if (v === 'system') localStorage.setItem(FONT_KEY, 'system'); else localStorage.removeItem(FONT_KEY); }
        catch { toast('이 브라우저에서는 저장되지 않아 다시 열면 원래대로 돌아가요', { error: true }); }
        applyFont(v);
        $$('[data-font]', sheet).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        if (S.tab === 'more' && !S.room) renderMain();
      });
    },
  });
}

// v1.44: 글자 크기 고르기 — 각 줄을 그 크기로 미리 보여 줌, 고르는 즉시 앱 전체에 적용
function showFontSizeSettings() {
  const DEMO = '안녕하세요! 오늘 저녁에 만나요 😊';
  const row = ([k, name, m]) => `<button class="snd-row font-row ${fsizePref() === k ? 'on' : ''}" data-fsize="${k}" role="radio" aria-checked="${fsizePref() === k}">
      <span class="fr-top"><span class="fr-name">${esc(name)}${k === 'm' ? ' <small style="color:var(--ink3)">기본</small>' : ''}</span><span class="ck">${ic('check', 16)}</span></span>
      <span class="fr-demo" style="font-size:calc(15px * ${m} * var(--fz, 1))">${esc(DEMO)}</span></button>`;
  openSheet({
    title: '글자 크기',
    body: `<p class="sheet-desc" style="margin-top:0">${esc(APP)} 안의 글자 크기를 골라요. 고르는 즉시 바뀌고, 이 ${DEV_WORD}에만 적용돼요.</p>
      <div class="card snd-list" role="radiogroup" aria-label="글자 크기">${FSIZES.map(row).join('')}</div>
      <p class="sheet-desc">'보통'은 ${IS_PC ? '화면 배율' : '휴대폰의 글자 크기'} 설정과 상관없이 ${esc(APP)}의 원래 크기예요.</p>
      <button class="btn" data-close style="margin-top:6px">확인</button>`,
    onMount(sheet) {
      sheet.addEventListener('click', (e) => {
        const b = e.target.closest('[data-fsize]'); if (!b) return;
        const k = FSIZES.some((x) => x[0] === b.dataset.fsize) ? b.dataset.fsize : 'm';
        try { if (k === 'm') localStorage.removeItem(FSIZE_KEY); else localStorage.setItem(FSIZE_KEY, k); }
        catch { toast('이 브라우저에서는 저장되지 않아 다시 열면 원래대로 돌아가요', { error: true }); }
        applyFontSize(k);
        $$('[data-fsize]', sheet).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        if (S.tab === 'more' && !S.room) renderMain();
      });
    },
  });
}

// ---------------------------------------------------------------------
// v1.46: 자동 잠금 — 정해 둔 시간 동안 쓰지 않으면 화면을 잠그고, 로그인 비밀번호로 풂
//   PC는 처음부터 10분, 휴대폰은 꺼져 있음 (이 기기에만 저장). 같은 PC의 끼리톡 창·대화방 창은 함께 잠기고 함께 풀림
// ---------------------------------------------------------------------
const LOCK_KEY = 'kkiri-lock';            // 'off' | '5' | '10' | '30' | '60' (없으면 기본값)
const LOCK_ACT_KEY = 'kkiri-lock-act';    // 마지막으로 쓴 시각 (창끼리 함께 씀)
const LOCKED_KEY = 'kkiri-locked';        // '1' = 잠겨 있음
const UNLOCK_KEY = 'kkiri-unlock';        // 풀린 시각 (다른 창도 풀리게)
const LOCK_FAIL_KEY = 'kkiri-lock-fail';  // 비밀번호를 틀린 횟수
const LOCK_MAX_FAIL = 5;
const LOCK_OPTS = [[0, '사용 안 함'], [5, '5분'], [10, '10분'], [30, '30분'], [60, '1시간']];
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
const lockDefault = () => (IS_PC ? 10 : 0);
function lockMins() {
  if (!IS_PC) return 0;   // v1.47: 자동 잠금은 PC 전용
  const v = lsGet(LOCK_KEY);
  if (v === 'off') return 0;
  const n = Number(v);
  return [5, 10, 30, 60].includes(n) ? n : lockDefault();
}
function lockSub() {
  const n = lockMins();
  return n ? `${(LOCK_OPTS.find((x) => x[0] === n) || [n, `${n}분`])[1]} 동안 쓰지 않으면 잠가요` : '사용 안 함';
}
let lockAct = 0; let lockActSaved = 0;
// 창끼리 함께 쓰는 기록이 기준 (저장이 안 되는 브라우저면 이 창의 기록)
function lastActivity() { const v = lsGet(LOCK_ACT_KEY); return v != null && Number(v) > 0 ? Number(v) : lockAct; }
function markActivityNow() { lockAct = lockActSaved = Date.now(); lsSet(LOCK_ACT_KEY, String(lockAct)); }
function lockReady() { return !!(S.entered && S.uid && api && api.verifyPassword); }
function lockDue() {
  const mins = lockMins(); if (!mins) return false;
  const last = lastActivity();
  return last > 0 && Date.now() - last > mins * 60000;
}
// 잠가야 하면 잠그고 true
function checkLock() {
  if (S.locked) return true;
  if (!lockReady()) return false;
  if (lsGet(LOCKED_KEY) === '1') { lockNow(); return true; }
  if (!lockMins()) return false;
  if (!lastActivity()) { markActivityNow(); return false; }   // 처음 켬 → 지금부터 셈
  if (lockDue()) { lockNow(); return true; }
  return false;
}
// 쓰는 중 (누르기·키보드·스크롤) — 오래 쉬었다가 돌아온 첫 동작이면 먼저 잠금
function noteActivity(e) {
  if (S.locked) return;
  if (checkLock()) { if (e && e.cancelable) { try { e.preventDefault(); e.stopPropagation(); } catch { /* 없음 */ } } return; }
  lockAct = Date.now();
  if (lockAct - lockActSaved > 5000) { lockActSaved = lockAct; lsSet(LOCK_ACT_KEY, String(lockAct)); }
}
['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, noteActivity, { capture: true }));
['wheel', 'touchstart'].forEach((t) => window.addEventListener(t, noteActivity, { capture: true, passive: true }));
{ let mm = 0; window.addEventListener('mousemove', () => { const t = Date.now(); if (t - mm > 5000) { mm = t; noteActivity(); } }, { passive: true }); }
setInterval(checkLock, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLock(); });
window.addEventListener('focus', () => checkLock());
window.addEventListener('storage', (e) => {
  if (e.key === LOCKED_KEY && e.newValue === '1') { if (lockReady()) lockNow(); return; }
  if (e.key === UNLOCK_KEY && e.newValue) { if (S.locked && lsGet(LOCKED_KEY) !== '1') unlockHere(); return; }
  if (e.key === LOCK_KEY && S.entered && S.tab === 'more' && !S.room && $('#main')) { renderMain(); return; }
  // 다른 창에서 로그아웃함 → 이 창도
  if (e.key && /^sb-.+-auth-token$/.test(e.key) && !e.newValue && S.entered && api && api.peekUid && !api.peekUid()) leaveApp();
});

function lockNow() {
  if (S.locked) return;
  S.locked = true; S.lockNew = 0;
  lsSet(LOCKED_KEY, '1');
  try { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); } catch { /* 없음 */ }
  try { app.inert = true; } catch { /* 지원 안 함 */ }
  app.setAttribute('aria-hidden', 'true');
  refreshTitle();
  renderLock();
}
function lockWhoHtml() { return S.me ? `${esc(S.me.display_name)} <span>@${esc(S.me.username)}</span>` : ''; }
function updateLockWho() { const el = $('#lockWho'); if (el) el.innerHTML = lockWhoHtml(); }
function updateLockNew() {
  const el = $('#lockNew'); if (!el) return;
  const n = S.lockNew || 0;
  el.hidden = !n;
  el.innerHTML = n ? `${ic('chat', 16)}잠겨 있는 동안 새 메시지 ${n > 99 ? '99+' : n}개가 왔어요` : '';
}
function renderLock() {
  let el = $('#lockScr');
  if (!el) { el = document.createElement('div'); el.id = 'lockScr'; el.className = 'lock-scr'; document.body.appendChild(el); }
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `${APP} 잠금`);
  // 비밀번호 칸: 브라우저에 저장된 비밀번호가 저절로 채워지지 않게 (회사 PC 등) — 한글 입력도 저절로 꺼짐
  const ac = /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg/.test(navigator.userAgent) ? 'one-time-code' : 'new-password';
  el.innerHTML = `<div class="lock-card">
      <div class="lock-ic">${ic('lock', 30)}</div>
      <h2>${esc(APP)}이 잠겨 있어요</h2>
      <p class="lock-who" id="lockWho">${lockWhoHtml()}</p>
      <div class="lock-main" id="lockMain">
        <div class="field" data-field="lockpw"><label for="lockPw">로그인 비밀번호</label>
          <input class="input" id="lockPw" name="kk-lock-${Date.now().toString(36)}" type="password" autocomplete="${ac}" placeholder="비밀번호를 입력하세요" autocapitalize="off" spellcheck="false">
          <div class="field-err" id="lockErr"></div></div>
        <button type="button" class="btn" id="lockBtn">잠금 풀기</button>
        <div class="lock-new" id="lockNew" hidden></div>
        <button type="button" class="forgot-btn lock-out" id="lockForgot">비밀번호가 생각나지 않아요</button>
      </div>
      <div class="lock-main" id="lockAsk" hidden>
        <p class="lock-desc">로그아웃한 뒤 로그인 화면의 <b>'비밀번호를 잊었어요'</b>에서 비밀번호를 다시 정할 수 있어요. 대화 내용은 그대로 남아 있어요.</p>
        <div class="two"><button type="button" class="btn gray" id="lockAskNo">취소</button><button type="button" class="btn" id="lockAskYes">로그아웃</button></div>
      </div>
    </div>`;
  const inp = $('#lockPw', el);
  $('#lockBtn', el).onclick = () => tryUnlock();
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); tryUnlock(); } });
  inp.addEventListener('input', () => setLockErr(''));
  $('#lockForgot', el).onclick = () => { $('#lockMain', el).hidden = true; $('#lockAsk', el).hidden = false; };
  $('#lockAskNo', el).onclick = () => { $('#lockAsk', el).hidden = true; $('#lockMain', el).hidden = false; };
  $('#lockAskYes', el).onclick = (ev) => { ev.currentTarget.disabled = true; lockLogout(); };
  updateLockNew();
  if (IS_PC && !document.hidden) setTimeout(() => { if (S.locked && inp.isConnected) { try { inp.focus(); } catch { /* 없음 */ } } }, 60);
}
function setLockErr(msg) {
  const f = $('#lockScr [data-field="lockpw"]'); const e = $('#lockErr');
  if (f) f.classList.toggle('err', !!msg);
  if (e) e.innerHTML = msg ? `${ic('alert', 16, 'flex:none')}${esc(msg)}` : '';
}
let unlocking = false;
async function tryUnlock() {
  if (unlocking || !S.locked) return;
  const inp = $('#lockPw'); const btn = $('#lockBtn');
  if (!inp || !btn) return;
  const pw = inp.value;
  if (!pw) { setLockErr('비밀번호를 입력해 주세요'); inp.focus(); return; }
  if (!navigator.onLine) { setLockErr('인터넷에 연결된 뒤 다시 시도해 주세요'); return; }
  unlocking = true; btn.disabled = true; btn.innerHTML = '<span class="spin-sm" style="width:18px;height:18px;border-width:2.5px;border-color:rgba(12,59,48,.25);border-top-color:#0C3B30"></span>';
  let ok = false; let err = null;
  try { ok = await api.verifyPassword(pw, await getCaptchaToken()); } catch (e) { err = e; }
  unlocking = false;
  if (!S.locked) return;   // 그사이 다른 창에서 풀었거나 로그아웃됨
  const b = $('#lockBtn'); if (b) { b.disabled = false; b.textContent = '잠금 풀기'; }
  if (err) { setLockErr(err.message || '확인하지 못했어요. 잠시 뒤 다시 시도해 주세요'); return; }
  if (ok) {
    lsSet(LOCK_FAIL_KEY, null); unlockAll();
    if (IS_PC && unlockAlertOn() && api.noteLogin && !dbOutdated()) api.noteLogin(devId(), loginLabel(), 'pc-unlock', pushEndpoint()).catch(() => {});   // v1.49: 회원이 고르면 잠금 풀 때도 휴대폰에 알림
    return;
  }
  const n = (Number(lsGet(LOCK_FAIL_KEY)) || 0) + 1;
  lsSet(LOCK_FAIL_KEY, String(n));
  const i2 = $('#lockPw'); if (i2) i2.value = '';
  if (n >= LOCK_MAX_FAIL) {
    await lockLogout();
    toast(`비밀번호를 ${LOCK_MAX_FAIL}번 틀려서 로그아웃했어요. 다시 로그인해 주세요`, { error: true, ms: 6000 });
    return;
  }
  setLockErr(`비밀번호가 맞지 않아요. ${LOCK_MAX_FAIL - n}번 더 틀리면 로그아웃돼요`);
  if (i2) i2.focus();
}
function unlockAll() {
  lsSet(LOCKED_KEY, null);
  lsSet(UNLOCK_KEY, String(Date.now()));
  unlockHere();
}
// ---------------------------------------------------------------------
// v1.48: 새 PC 로그인 알림 — 다른 기기에서 확인 ('네, 저예요' / '아니에요 → 다른 기기 모두 로그아웃')
// ---------------------------------------------------------------------
function loginLabel() {
  const ua = navigator.userAgent || '';
  const os = /Windows/i.test(ua) ? '윈도우' : /CrOS/.test(ua) ? '크롬북' : /Macintosh|Mac OS X/.test(ua) ? '맥' : /Linux/i.test(ua) ? '리눅스' : IN_APP ? '끼리톡 앱' : '';
  const br = browserName(ua).replace(/\s*\d+$/, '');
  return [os, br === '알 수 없음' ? '' : br].filter(Boolean).join(' · ');
}
let loginAlertAt = 0; let loginAlertBusy = false;
async function checkLoginAlerts(force = false) {
  if (!S.entered || WIN_ROOM || S.locked || loginAlertBusy || !api.myLoginAlerts || dbOutdated() || $('#loginAlert')) return;
  if (!force && Date.now() - loginAlertAt < 20000) return;
  loginAlertAt = Date.now(); loginAlertBusy = true;
  let list = [];
  try { list = await api.myLoginAlerts(devId()); } catch (e) { console.warn('login alerts', e); } finally { loginAlertBusy = false; }
  if (!Array.isArray(list) || !list.length || !S.entered || S.locked || $('#loginAlert')) return;
  showLoginAlert(list);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => checkLoginAlerts(), 800); });
function showLoginAlert(list) {
  const a = list[0];
  let when = '';
  try { when = new Date(a.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' }); } catch { when = ''; }
  const more = list.length > 1 ? ` (확인하지 않은 알림 ${list.length}개)` : '';
  const unlock = a.kind === 'unlock';   // v1.49: 로그인할 때마다 · 잠금 풀기(선택)
  const where = `${a.is_new ? '처음 로그인한 PC' : 'PC'}${a.label ? `(${a.label})` : ''}`;
  openSheet({
    title: 'PC 로그인 알림', bare: true,
    body: `<div id="loginAlert"><div class="confirm notif-ask"><span class="notif-ask-ic">${ic('shield', 30)}</span><h3>${unlock ? 'PC에서 잠금을 풀었어요' : 'PC에서 로그인했어요'}</h3>
        <p>${esc(when)}${when ? '에 ' : ''}<b>${esc(where)}</b>에서 ${esc(APP)}${unlock ? ' 잠금을 풀었어요' : '에 로그인했어요'}${esc(more)}.<br>본인이 맞나요?</p></div>
        <div class="two" id="laMain"><button class="btn gray" data-la="no">아니에요</button><button class="btn" data-la="yes">네, 저예요</button></div>
        <div id="laAsk" hidden><p class="sheet-desc" style="margin:4px 0 0">이 ${esc(DEV_WORD)}만 로그인된 채로 남고, <b>다른 PC·휴대폰은 모두 로그아웃</b>돼요. 그 기기로 가던 알림도 멈춰요.<br>비밀번호가 새어 나갔을 수 있으니 <b>비밀번호도 바꿔 주세요.</b></p>
          <div class="two"><button class="btn gray" data-la="back">취소</button><button class="btn danger" data-la="out">모두 로그아웃</button></div></div></div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-la]'); if (!b) return;
        const act = b.dataset.la;
        if (act === 'yes') { close(); try { await api.ackLoginAlerts(); } catch (ex) { console.warn(ex); } toast('확인했어요'); return; }
        if (act === 'no') { $('#laMain', sheet).hidden = true; $('#laAsk', sheet).hidden = false; return; }
        if (act === 'back') { $('#laAsk', sheet).hidden = true; $('#laMain', sheet).hidden = false; return; }
        if (act === 'out') {
          b.disabled = true;
          try {
            await api.logoutOtherDevices(devId(), pushEndpoint());
            close();
            toast('다른 기기를 모두 로그아웃했어요. 비밀번호도 바꿔 주세요', { ms: 4500 });
            setTimeout(() => { if (S.entered && !$('.sheet-back')) showChangePassword(); }, 600);
          } catch (ex) { b.disabled = false; showErr(ex); }
        }
      });
    },
  });
}
// 실시간: 다른 기기에서 '모두 로그아웃'을 함 → 그 기기(창 포함)가 아니면 여기서 로그아웃
async function sha256Hex(s) {
  try { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); } catch { return null; }
}
async function onForceLogout(p) {
  if (!S.entered || !p) return;
  const mine = devId();
  if (mine && p.keep && (await sha256Hex(mine)) === p.keep) return;   // 요청한 바로 그 기기
  if (!S.entered) return;
  try { await api.signOut(); } catch { /* 무시 */ }
  leaveApp();
  toast('다른 기기에서 “모두 로그아웃”을 해서 로그아웃됐어요', { error: true, ms: 6000 });
}
function unlockHere() {
  if (!S.locked) return;
  S.locked = false; S.lockNew = 0;
  try { app.inert = false; } catch { /* 지원 안 함 */ }
  app.removeAttribute('aria-hidden');
  const el = $('#lockScr'); if (el) el.remove();
  markActivityNow();
  refreshTitle();
  if (S.room && !document.hidden) markReadSoon();
  setTimeout(() => checkLoginAlerts(true), 600);   // v1.48
}
// 잠금 화면에서 로그아웃 (비밀번호를 잊음 · 여러 번 틀림)
async function lockLogout() {
  lsSet(LOCK_FAIL_KEY, null);
  try { await detachPush(); } catch { /* 무시 */ }
  try { await api.signOut(); } catch { /* 무시 */ }
  leaveApp();
}
// 로그인 화면이 됨 → 잠금 기록을 모두 지움
function clearLockState() {
  S.locked = false; S.lockNew = 0;
  try { app.inert = false; } catch { /* 지원 안 함 */ }
  app.removeAttribute('aria-hidden');
  const el = $('#lockScr'); if (el) el.remove();
  lockAct = lockActSaved = 0;
  lsSet(LOCKED_KEY, null); lsSet(LOCK_ACT_KEY, null); lsSet(LOCK_FAIL_KEY, null);
}
// v1.49: 잠금을 풀 때도 다른 기기(휴대폰)에 알림 — 회원이 고름 (이 PC에만 저장, 기본은 끔)
const UNLOCK_ALERT_KEY = 'kkiri-unlock-alert';
const unlockAlertOn = () => lsGet(UNLOCK_ALERT_KEY) === '1';
function showLockSettings() {
  const cur = lockMins();
  const row = ([n, label]) => `<button class="snd-row ${cur === n ? 'on' : ''}" data-lockm="${n}" role="radio" aria-checked="${cur === n}"><span>${esc(n ? `${label} 동안 쓰지 않으면` : label)}${n === lockDefault() ? ' <small style="color:var(--ink3)">기본</small>' : ''}</span><span class="ck">${ic('check', 16)}</span></button>`;
  openSheet({
    title: '자동 잠금',
    body: `<p class="sheet-desc" style="margin-top:0">정해 둔 시간 동안 ${esc(APP)}을 쓰지 않으면 화면을 잠가요. 다시 열 때는 <b>로그인 비밀번호</b>를 입력해요. 회사처럼 여럿이 쓰는 컴퓨터에서 대화를 지켜 줘요.</p>
      <div class="card snd-list" role="radiogroup" aria-label="자동 잠금">${LOCK_OPTS.map(row).join('')}</div>
      <p class="sheet-desc">이 ${IS_PC ? '컴퓨터' : '휴대폰'}에만 적용돼요.${IS_PC ? ' 끼리톡 창과 대화방 창이 함께 잠겨요.' : ''} 잠겨 있는 동안 온 메시지는 내용 없이 개수만 보여요.</p>
      ${IS_PC && api.noteLogin && !dbOutdated() ? `<div class="card snd-list"><div class="snd-row vib"><span>잠금을 풀 때도 휴대폰에 알림<small style="display:block;color:var(--ink3);font-weight:400;margin-top:2px">로그인할 때는 항상 휴대폰에 알림이 가요</small></span><button class="switch ${unlockAlertOn() ? 'on' : ''}" data-x="unlock-alert" role="switch" aria-checked="${unlockAlertOn()}" aria-label="잠금을 풀 때도 휴대폰에 알림"></button></div></div>` : ''}
      <div class="two" style="margin-top:6px"><button class="btn gray" data-x="lock-now">${ic('lock', 18)}지금 잠그기</button><button class="btn" data-close>확인</button></div>`,
    onMount(sheet) {
      sheet.addEventListener('click', (e) => {
        if (e.target.closest('[data-x="lock-now"]')) { closeAllSheets(); markActivityNow(); lockNow(); return; }
        const ua = e.target.closest('[data-x="unlock-alert"]');
        if (ua) {
          const on = !unlockAlertOn();
          if (!lsSet(UNLOCK_ALERT_KEY, on ? '1' : null)) { toast('이 브라우저에서는 저장되지 않아요', { error: true }); return; }
          ua.classList.toggle('on', on); ua.setAttribute('aria-checked', String(on));
          toast(on ? '잠금을 풀 때도 휴대폰에 알림이 가요' : '잠금을 풀 때는 알림이 가지 않아요');
          return;
        }
        const b = e.target.closest('[data-lockm]'); if (!b) return;
        const n = Number(b.dataset.lockm);
        if (!LOCK_OPTS.some((x) => x[0] === n)) return;
        const ok = n === lockDefault() ? lsSet(LOCK_KEY, null) : lsSet(LOCK_KEY, n ? String(n) : 'off');
        if (!ok) toast('이 브라우저에서는 저장되지 않아 다시 열면 원래대로 돌아가요', { error: true });
        markActivityNow();   // 바꾼 때부터 다시 셈
        $$('[data-lockm]', sheet).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        if (S.tab === 'more' && !S.room) renderMain();
      });
    },
  });
}

// ---------------------------------------------------------------------
// v1.52: PC 화면 가리기 — 다른 프로그램을 쓰는 동안 대화 내용을 흐리게 (회사 PC에서 옆 사람이 보지 못하게)
//   마우스를 끼리톡 창 위에 올리면 보이고, 창을 누르면(쓰기 시작하면) 그대로 보임. 이 PC에만 저장
// ---------------------------------------------------------------------
const PRIV_KEY = 'kkiri-privacy';
const privacyOn = () => IS_PC && lsGet(PRIV_KEY) === '1';
// v1.57: 흐림 정도 0~100 (0 = 끔). 이 PC에만 저장, 기본 60 (= 예전과 같은 흐림)
const PRIV_LEVEL_KEY = 'kkiri-privacy-level';
function privLevel() { const n = Math.round(Number(lsGet(PRIV_LEVEL_KEY))); return n >= 1 && n <= 100 ? n : 60; }
function privShownLevel() { return privacyOn() ? privLevel() : 0; }   // 슬라이더에 보이는 값 (꺼져 있으면 0)
function applyPrivLevel(v = privLevel()) {
  const px = Math.round(Math.max(0, Math.min(100, v)) * 0.3);   // 100 → 30px
  document.documentElement.style.setProperty('--priv-blur', `${px}px`);
}
applyPrivLevel();
// 슬라이더를 움직임: 0이면 끄고, 1~100이면 그 정도로 켬
function setPrivLevel(v) {
  v = Math.round(Math.max(0, Math.min(100, Number(v) || 0)));
  const ok = v > 0 ? lsSet(PRIV_LEVEL_KEY, String(v)) && lsSet(PRIV_KEY, '1') : lsSet(PRIV_KEY, null);
  if (!ok) { toast('이 브라우저에서는 저장되지 않아요', { error: true }); return false; }
  applyPrivLevel(v > 0 ? v : privLevel());
  updatePrivacyBlur();
  return true;
}
const privLevelText = (v) => (v > 0 ? String(v) : '끔');
function privSliderHtml(id) {
  const v = privShownLevel();
  return `<div class="pp-slider"><div class="pp-head"><span>흐림 정도</span><b data-ppval>${privLevelText(v)}</b></div>
    <input type="range" class="pp-range" id="${id}" min="0" max="100" step="1" value="${v}" aria-label="화면 가리기 흐림 정도 (0은 끔)">
    <div class="pp-scale"><span>0 (끔)</span><span>100 (가장 흐리게)</span></div></div>`;
}
// 슬라이더 연결 — 움직이는 동안 대화가 그만큼 흐려져서 미리 볼 수 있음
let privPreviewT = 0;
function wirePrivSlider(root, onChange) {
  const r = root.querySelector('.pp-range'); if (!r) return;
  const label = root.querySelector('[data-ppval]');
  const preview = (v) => {
    applyPrivLevel(v);
    document.documentElement.classList.toggle('priv-preview', v > 0);
    clearTimeout(privPreviewT);
    privPreviewT = setTimeout(() => document.documentElement.classList.remove('priv-preview'), 1200);
  };
  r.addEventListener('input', () => { const v = Number(r.value); if (label) label.textContent = privLevelText(v); preview(v); });
  r.addEventListener('change', () => { const v = Number(r.value); if (setPrivLevel(v) && onChange) onChange(v); });
}
function syncPrivSliders() {
  const v = privShownLevel();
  $$('.pp-range').forEach((r) => { if (document.activeElement !== r) r.value = String(v); });
  $$('[data-ppval]').forEach((x) => { x.textContent = privLevelText(v); });
  $$('[data-x="priv"]').forEach((sw) => { sw.classList.toggle('on', v > 0); sw.setAttribute('aria-checked', String(v > 0)); });
}
// 대화방 위쪽의 가리기 버튼 → 흐림 정도 조절 창
function closePrivPop() { const p = $('#privPop'); if (p) p.remove(); document.documentElement.classList.remove('priv-preview'); }
function togglePrivPop() {
  if ($('#privPop')) { closePrivPop(); return; }
  const room = $('#room'); if (!room || !IS_PC) return;
  const pop = document.createElement('div');
  pop.id = 'privPop'; pop.className = 'priv-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '화면 가리기');
  pop.innerHTML = `<div class="pp-title">${ic('shield', 18)}<b>화면 가리기</b><button class="ibtn pp-x" data-pp="close" aria-label="닫기">${ic('x', 18)}</button></div>
    ${privSliderHtml('ppRange')}
    <p class="pp-note">다른 프로그램을 쓰는 동안 이만큼 흐려져요. 움직이는 동안 대화에 미리 보여 드려요. 마우스를 창 위에 올리면 보여요.</p>`;
  room.appendChild(pop);
  wirePrivSlider(pop, () => syncPrivSliders());   // 값은 창 안에 크게 보이므로 따로 알림은 띄우지 않음
  pop.addEventListener('click', (e) => { if (e.target.closest('[data-pp="close"]')) closePrivPop(); });
  setTimeout(() => { const r = $('#ppRange', pop); if (r) r.focus(); }, 30);
}
document.addEventListener('pointerdown', (e) => {   // 창 밖을 누르면 닫힘
  const p = $('#privPop'); if (!p) return;
  if (p.contains(e.target) || (e.target.closest && e.target.closest('[data-act="priv-pop"]'))) return;
  closePrivPop();
}, true);
function updatePrivacyBlur() {
  let away = false;
  if (privacyOn() && S.entered && !S.locked) { try { away = document.hidden || !document.hasFocus(); } catch { away = false; } }
  const was = document.documentElement.classList.contains('priv-away');
  document.documentElement.classList.toggle('priv-away', away);
  if (was !== away) refreshTitle();
}
window.addEventListener('blur', () => setTimeout(updatePrivacyBlur, 0));
window.addEventListener('focus', () => updatePrivacyBlur());
document.addEventListener('visibilitychange', () => updatePrivacyBlur());
window.addEventListener('storage', (e) => {
  if (e.key !== PRIV_KEY && e.key !== PRIV_LEVEL_KEY) return;
  applyPrivLevel(); syncPrivSliders();   // v1.57: 다른 창에서 바꾼 흐림 정도도 바로
  updatePrivacyBlur();
  if (S.entered && S.tab === 'more' && !S.room && $('#main')) renderMain();
});
setInterval(() => { if (privacyOn()) updatePrivacyBlur(); }, 2000);   // 창 전환을 놓친 경우 대비
function setPrivacy(on) {
  if (!lsSet(PRIV_KEY, on ? '1' : null)) { toast('이 브라우저에서는 저장되지 않아요', { error: true }); return false; }
  applyPrivLevel();
  updatePrivacyBlur();
  return true;
}
function showPrivacySettings() {
  openSheet({
    title: '화면 가리기',
    body: `<p class="sheet-desc" style="margin-top:0">회사처럼 여럿이 있는 곳에서 옆 사람이 대화를 보지 못하게 해요. 켜 두면 <b>다른 프로그램(엑셀 등)을 쓰는 동안</b> ${esc(APP)} 창의 대화 내용이 <b>흐리게</b> 가려져요.</p>
      <div class="card snd-list"><div class="snd-row vib"><span>화면 가리기 사용</span><button class="switch ${privacyOn() ? 'on' : ''}" data-x="priv" role="switch" aria-checked="${privacyOn()}" aria-label="화면 가리기"></button></div></div>
      <div class="card pp-card">${privSliderHtml('privRangeSheet')}</div>
      <ul class="sheet-list"><li><b>잠깐 보기</b>: 마우스를 ${esc(APP)} 창 위에 올리면 보여요</li><li><b>쓰기</b>: 창을 누르면 그대로 보여요</li><li>자리를 비울 때는 <b>자동 잠금</b>(또는 '지금 잠그기')을 함께 쓰면 더 안전해요</li></ul>
      ${api.setPushPrefs && !dbOutdated() && push.supported() ? `<p class="sheet-desc">화면 오른쪽 아래에 뜨는 <b>알림에도 내용이 보여요.</b> 알림에 이름만 보이게 하거나 숨기려면 아래를 눌러 주세요.</p>
      <button class="btn line" data-x="disp" style="margin-top:4px">${ic('chat', 18)}알림에 보이는 내용 바꾸기</button>` : ''}
      <button class="btn" data-close style="margin-top:10px">확인</button>`,
    onMount(sheet, close) {
      wirePrivSlider(sheet, () => { syncPrivSliders(); if (S.tab === 'more' && !S.room) renderMain(); });   // v1.57
      sheet.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-x="priv"]');
        if (sw) {
          const on = !privacyOn();
          if (!setPrivacy(on)) return;
          sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on));
          syncPrivSliders();
          toast(on ? '다른 프로그램을 쓰는 동안 대화 내용을 가려요' : '화면 가리기를 껐어요');
          if (S.tab === 'more' && !S.room) renderMain();
          return;
        }
        if (e.target.closest('[data-x="disp"]')) { close(); setTimeout(() => showDisplaySettings(), 0); }
      });
    },
  });
}
function showDisplaySettings() {
  const row = (attr, k, label, on) => `<button class="snd-row ${on ? 'on' : ''}" ${attr}="${k}" role="radio" aria-checked="${on}"><span>${esc(label)}</span><span class="ck">${ic('check', 16)}</span></button>`;
  const demo = () => {
    const [t, b] = notifContent('앨리스', '내일 몇 시에 볼까? 😀');
    return `<img class="dd-ic" src="./icons/icon-192.png" alt="" width="28" height="28"><span class="dd-tx"><b>${esc(t)}</b><span>${esc(b)}</span></span>`;
  };
  const d0 = dispPref();
  openSheet({
    title: '알림 표시',
    body: `${popupSupported() ? `<div class="snd-sec">알림 팝업</div>
      <p class="sheet-desc" style="margin-top:0">새 메시지가 오면 화면 위쪽에 잠깐 띄워 보여 줘요. 사용 안 함을 고르면 소리만 나고 알림창에 조용히 쌓여요.</p>
      <div class="card snd-list" role="radiogroup" aria-label="알림 팝업">${row('data-pop', 'on', '받기', d0.popup)}${row('data-pop', 'off', '사용 안 함', !d0.popup)}</div>` : ''}
      <div class="snd-sec">알림 내용</div>
      <p class="sheet-desc" style="margin-top:0">휴대폰 알림창과 잠금 화면에 보이는 내용이에요. 다른 사람이 볼까 걱정되면 '이름'이나 '표시 안 함'을 골라 주세요.</p>
      <div class="card snd-list" role="radiogroup" aria-label="알림 내용">${PREVIEWS.map(([k, l]) => row('data-prev', k, l, d0.preview === k)).join('')}</div>
      <div class="disp-demo" id="dispDemo" aria-label="알림 미리 보기">${demo()}</div>
      <p class="sheet-desc">이 휴대폰에만 적용돼요. 다른 기기는 그 기기에서 따로 골라 주세요.</p>
      ${S.pushOn ? '' : `<p class="sheet-desc">지금은 알림이 꺼져 있어요. 알림을 켜면 이 설정대로 보여 드려요.</p>`}
      <button class="btn" data-close style="margin-top:6px">확인</button>`,
    onMount(sheet) {
      sheet.addEventListener('click', (e) => {
        const pv = e.target.closest('[data-prev]');
        const pp = e.target.closest('[data-pop]');
        if (!pv && !pp) return;
        const d = dispPref();
        if (pv) d.preview = pv.dataset.prev; else d.popup = pp.dataset.pop === 'on';
        setDispPref(d);
        $$(pv ? '[data-prev]' : '[data-pop]', sheet).forEach((b) => { const on = b === (pv || pp); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
        const dm = $('#dispDemo', sheet); if (dm) dm.innerHTML = demo();
        if (pp) applyAppSound(); else syncDisplay();   // 팝업은 휴대폰 알림 종류도 바꿈 (그 뒤 서버도 맞춤)
        if (S.tab === 'more' && !S.room) renderMain();
      });
    },
  });
}

function showSoundSettings() {
  const kind = phoneKind();
  const canVib = 'vibrate' in navigator && kind !== 'ios' && kind !== 'pc';
  openSheet({
    title: '알림 소리',
    body: `<div class="snd-sec">앱을 보고 있을 때</div>
      <p class="sheet-desc" style="margin-top:0">${esc(APP)}을 켜 둔 채 다른 화면을 보고 있을 때 새 메시지가 오면 울려요. 눌러서 들어 보세요.</p>
      <div class="card snd-list">${SOUNDS.map(([k, l]) => `<button class="snd-row ${soundPref() === k ? 'on' : ''}" data-snd="${k}" role="radio" aria-checked="${soundPref() === k}"><span>${esc(l)}</span><span class="ck">${ic('check', 16)}</span></button>`).join('')}
        ${canVib ? `<div class="snd-row vib"><span>진동도 함께</span><button class="switch ${vibratePref() ? 'on' : ''}" data-vib role="switch" aria-checked="${vibratePref()}" aria-label="진동"></button></div>` : ''}</div>
      ${IS_PC ? `<div class="snd-sec">다른 프로그램을 쓰는 중일 때 (컴퓨터 알림)</div>
      <p class="sheet-desc" style="margin-top:0">화면 오른쪽 아래에 뜨는 알림의 소리는 컴퓨터 설정을 따라요. <b>윈도우</b>: 설정 → 시스템 → 알림 → <b>Chrome</b>(또는 Edge) → 소리 · <b>맥</b>: 시스템 설정 → 알림 → 사용하는 브라우저</p>` : `
      <div class="snd-sec">앱을 닫아 두었을 때 (휴대폰 알림)</div>
      ${IN_APP ? (knHas('setSound') ? `<p class="sheet-desc" style="margin-top:0">위에서 고른 소리가 <b>앱을 닫아 두었을 때 오는 알림</b>에도 똑같이 울려요. 기본은 <b>'끼톡 멜로디'</b>예요.</p>`
        : `<p class="sheet-desc" style="margin-top:0">${esc(APP)} 앱의 기본 알림 소리는 <b>'끼톡!'</b>이에요. 다른 소리로 바꾸려면 휴대폰 <b>설정 → 애플리케이션 → ${esc(APP)} → 알림 → 새 메시지 알림 → 소리</b>에서 바꿀 수 있어요.</p>`) : `
      <p class="sheet-desc" style="margin-top:0">휴대폰에 뜨는 알림의 소리는 <b>휴대폰 설정</b>에서 바꿀 수 있어요. 휴대폰 기본 알림음이나 다른 소리를 고를 수 있어요.</p>
      <div class="snd-guide"><b>${PHONE_GUIDE[kind][0]}</b>${PHONE_GUIDE[kind][1]}</div>
      ${kind === 'ios' ? '' : `<div class="snd-sec">휴대폰 알림음을 끼리톡 소리로 바꾸기</div>
      <p class="sheet-desc" style="margin-top:0">소리 파일을 받아 두면 위 방법의 <b>소리</b> 화면에서 고를 수 있어요. (목록 맨 위의 <b>+</b> 또는 <b>내 소리 추가</b>를 누르고 '다운로드(Download)' 폴더의 kkitok 파일 선택)</p>
      <div class="snd-dl">${['kkitok2', 'kkitok'].map((k) => [k, SOUND_FILES[k]]).map(([k, [u, fn]]) => `<a class="btn line sm" href="${u}" download="${fn}" data-dl="${k}">${ic('download', 16)}${esc(soundLabel(k).replace(' (기본)', ''))} 받기</a>`).join('')}<a class="btn line sm" id="sndDlPick" href="#" hidden>${ic('download', 16)}<span></span></a></div>`}
      <details class="snd-other"><summary>다른 휴대폰은?</summary>${Object.entries(PHONE_GUIDE).filter(([k]) => k !== kind && k !== 'pc').map(([, [n, h]]) => `<div class="snd-guide"><b>${n}</b>${h}</div>`).join('')}</details>`}`}
      <button class="btn" data-close style="margin-top:14px">확인</button>`,
    onMount(sheet) {
      // v1.38: 브라우저 — 지금 고른 끼리톡 소리 파일도 받을 수 있게 (휴대폰 알림음으로 쓰려면)
      const sndDlUpdate = () => {
        const a = $('#sndDlPick', sheet); if (!a) return;
        const k = soundPref(); const f = SOUND_FILES[k];
        a.hidden = !f || k === 'kkitok' || k === 'kkitok2';
        if (f) { a.href = f[0]; a.setAttribute('download', f[1]); a.dataset.dl = k; $('span', a).textContent = `${soundLabel(k)} 받기`; }
      };
      sndDlUpdate();
      sheet.addEventListener('click', (e) => {
        const r = e.target.closest('[data-snd]');
        if (r) {
          setSoundPref(r.dataset.snd);
          $$('[data-snd]', sheet).forEach((b) => { const on = b === r; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
          playSound(r.dataset.snd);
          applyAppSound(r.dataset.snd);   // v1.38: 앱 — 휴대폰 알림 소리도
          sndDlUpdate();
          if (S.tab === 'more' && !S.room) renderMain();
          return;
        }
        const v = e.target.closest('[data-vib]');
        if (v) {
          const on = !vibratePref(); setVibratePref(on);
          v.classList.toggle('on', on); v.setAttribute('aria-checked', on);
          if (on && navigator.vibrate) { try { navigator.vibrate([60, 50, 60]); } catch { /* 없음 */ } }
          if (S.tab === 'more' && !S.room) renderMain();
        }
      });
    },
  });
}

// v1.18.2: 아직 알림 권한을 묻지 않은 기기면 들어오자마자 한 번 안내 → "알림 받기" 한 번이면 켜짐
//   (브라우저는 사용자가 버튼을 눌러야 권한 창을 띄울 수 있어서 안내 창을 거침. "나중에"를 누르면 3일 뒤 다시 물어봄)
function maybeAskNotif(tries = 0) {
  const want = () => S.entered && !notifOffPref() && !S.pushOn && (IN_APP ? appPushReady() && /^prompt/.test(nat.perm) : 'Notification' in window && Notification.permission === 'default');
  if (!want()) return;
  let last = 0;
  try { last = Number(localStorage.getItem(NOTIF_ASK_KEY)) || 0; } catch { if (S.notifAsked) return; }
  if (Date.now() - last < 3 * 864e5) return;
  setTimeout(() => {
    if (!want()) return;
    if ($('.sheet-back')) { if (tries < 10) maybeAskNotif(tries + 1); return; }   // 다른 창이 떠 있으면 닫힌 뒤에
    S.notifAsked = true;
    try { localStorage.setItem(NOTIF_ASK_KEY, String(Date.now())); } catch { /* 저장 안 됨 */ }
    openSheet({
      title: '알림 받기', bare: true,
      body: `<div class="confirm notif-ask"><span class="notif-ask-ic">${ic('bell', 30)}</span><h3>새 메시지 알림을 켜 둘게요</h3>
        <p>${IS_PC ? '친구가 메시지를 보내면 다른 프로그램을 쓰는 중에도 <b>화면 오른쪽 아래</b>에 작은 알림 창으로 알려 드려요. 이어서 창 위쪽에 뜨는 작은 창에서 <b>허용</b>을 눌러 주세요.' : '친구가 메시지를 보내면 앱을 닫아 두어도 바로 알려 드려요. 다음 화면에서 <b>허용</b>을 눌러 주세요.'}<br>원하지 않으면 더보기 → 알림에서 언제든 끌 수 있어요.</p></div>
        <div class="two"><button class="btn gray" data-no>나중에</button><button class="btn" data-yes>알림 받기</button></div>`,
      onMount(sheet, close) {
        $('[data-no]', sheet).onclick = () => { close(); toast('더보기 → 알림에서 언제든 켤 수 있어요'); };
        $('[data-yes]', sheet).onclick = () => {
          close();
          if (IN_APP || IS_PC) { turnOnNotif(); return; }   // v1.35: 앱은 앱의 권한 창으로 · v1.47: PC는 허용 창 안내·직접 알림까지 하는 켜기로
          // 버튼을 누른 바로 그 순간에 권한 창을 띄워야 아이폰에서도 열림
          let req;
          try { req = Promise.resolve(Notification.requestPermission()); } catch (e) { req = Promise.reject(e); }
          req.then(async (p) => {
            if (p !== 'granted') { toast('알림이 허용되지 않았어요. 나중에 더보기 → 알림에서 켤 수 있어요', { error: true, ms: 4500 }); return; }
            if (push.supported()) await enablePush({ silent: true });
            toast('알림을 켰어요');
            maybeSoundTip();
          }).catch((e) => { console.warn('push', e); showNotifHelp(e && e.stage === 'save' ? 'save' : 'push', e); })   // v1.31: 원인별 안내
            .finally(() => { if (S.tab === 'more' && !S.room) renderMain(); });
        };
      },
    });
  }, 1500);
}

// v1.27: 알림을 켠 안드로이드 휴대폰에 한 번만 — 앱을 닫아 두었을 때도 끼리톡 소리(v1.38: 기본 '끼톡 멜로디')로 울리게 하는 방법 안내
//   (앱을 닫았을 때 오는 알림의 소리는 웹앱이 정할 수 없고, 휴대폰 설정에서 소리 파일을 골라야 함)
const SND_TIP_KEY = 'kkiri-snd-tip';
function maybeSoundTip() {
  const kind = phoneKind();
  if (kind !== 'samsung' && kind !== 'android') return;
  try { if (localStorage.getItem(SND_TIP_KEY)) return; localStorage.setItem(SND_TIP_KEY, '1'); } catch { if (S.sndTip) return; }
  S.sndTip = true;
  setTimeout(() => {
    if ($('.sheet-back')) return;
    openSheet({
      title: '끼톡 알림음', bare: true,
      body: `<div class="confirm notif-ask"><span class="notif-ask-ic">${ic('bell', 30)}</span><h3>앱을 닫아도 끼톡 소리로 울리게 할까요?</h3>
        <p>앱을 보고 있을 때는 '끼톡 멜로디'가 울리지만, <b>앱을 닫아 두었을 때 오는 알림 소리는 휴대폰이 정해요.</b><br>소리 파일을 받아 휴대폰 설정에서 ${esc(APP)} 알림음으로 한 번만 골라 두면 늘 끼톡 소리로 울려요.</p></div>
        <div class="btn-col" style="gap:8px"><a class="btn" href="${SOUND_FILES.kkitok2[0]}" download="${SOUND_FILES.kkitok2[1]}" data-tip-dl>${ic('download', 18)}끼톡 멜로디 받기</a>
          <button class="btn line" data-tip-how>설정 방법 보기</button>
          <button class="btn text" data-no>다음에</button></div>`,
      onMount(sheet, close) {
        $('[data-no]', sheet).onclick = () => { close(); toast('더보기 → 알림 소리에서 언제든 할 수 있어요'); };
        $('[data-tip-how]', sheet).onclick = () => { close(); setTimeout(showSoundSettings, 250); };
        $('[data-tip-dl]', sheet).addEventListener('click', () => { setTimeout(() => { close(); setTimeout(showSoundSettings, 250); toast("받은 파일(kkitok-melody)을 휴대폰 알림 소리에서 골라 주세요", { ms: 4500 }); }, 400); });
      },
    });
  }, 1800);
}

function touchLastSeen() {
  if (!api.touchLastSeen || Date.now() - S.lastTouch < 5 * 60 * 1000) return;
  S.lastTouch = Date.now();
  api.touchLastSeen().catch(() => {});
}

// 승인 대기·정지 계정 안내 화면
function renderBlocked(status) {
  const pending = status === 'pending';
  app.innerHTML = `<div class="screen blocked"><div class="center">
      <div class="big-icon ${pending ? 'lemon' : 'pink'}">${ic(pending ? 'clock' : 'ban', 44)}</div>
      <h2>${pending ? '가입 승인을 기다리고 있어요' : '이용이 정지된 계정이에요'}</h2>
      ${!pending && S.me.suspended_until ? `<p class="until">${esc(fmtDT(S.me.suspended_until))}까지 정지돼요</p>` : !pending ? '<p class="until">기간을 정하지 않은 정지예요</p>' : ''}
      ${!pending ? '<p class="susp-reason" id="suspReason" hidden></p>' : ''}
      <p>${pending ? `관리자가 확인한 뒤 ${esc(APP)}을 쓸 수 있어요. 승인 소식을 들으면 아래 버튼을 눌러 주세요.` : `정지 기간에는 친구 추가와 대화를 할 수 없어요. 정지에 이의가 있으면 30일 안에 ${CONTACT ? `<b>${esc(CONTACT)}</b> 로` : '운영자에게'} 알려 주세요. 검토 결과를 알려 드려요.`}</p>
      <div class="info-card"><div class="kv"><span>아이디</span><span>@${esc(S.me.username)}</span></div>
        <div class="kv"><span>${pending ? '신청일' : '이름'}</span><span>${pending ? fmtDay(S.me.created_at) : esc(S.me.display_name)}</span></div></div>
    </div>
    <div class="btn-col">${pending ? '<button class="btn" id="recheckBtn">승인 상태 새로고침</button><button class="btn text" id="blockedLogout">로그아웃</button><button class="btn text danger-text" id="blockedWithdraw" style="font-size:calc(14px * var(--fs, 1))">가입 취소 (회원 탈퇴)</button>'
    : '<button class="btn line" id="blockedLogout" style="font-weight:700">로그아웃</button><button class="btn text danger-text" id="blockedWithdraw" style="font-size:calc(14px * var(--fs, 1))">회원 탈퇴</button>'}</div>${legalLinksHtml()}</div>`;
  if (!pending && api.mySuspension) api.mySuspension().then((x) => { const el = $('#suspReason'); if (el && x && x.reason) { el.textContent = '사유: ' + x.reason; el.hidden = false; } });
  setOffline(!navigator.onLine);
  const re = $('#recheckBtn');
  if (re) re.onclick = async () => {
    re.disabled = true;
    try {
      const me = await api.getMyProfile();
      if (me.status === 'active') { S.entered = false; await enterApp(S.uid); return; }
      toast('아직 승인 대기 중이에요');
    } catch (e) { showErr(e); }
    re.disabled = false;
  };
  $('#blockedLogout').onclick = async () => { await api.signOut(); leaveApp(); };
  const wd = $('#blockedWithdraw');
  if (wd) wd.onclick = () => showWithdraw();
}

// v1.17: 약관 동의 (동의하면 true, 로그아웃하면 false)
function askTerms() {
  return new Promise((resolve) => {
    app.innerHTML = `<div class="screen blocked"><div class="center">
        <div class="big-icon mint">${ic('doc', 44)}</div>
        <h2>약관 동의가 필요해요</h2>
        <p>${esc(APP)}을 계속 이용하려면 아래 내용을 확인하고 동의해 주세요.</p>
        <div class="info-card terms-card">
          <a href="./terms.html" target="_blank" rel="noopener">이용약관 보기</a>
          <a href="./privacy.html" target="_blank" rel="noopener">개인정보처리방침 보기</a>
          <label class="agree"><input type="checkbox" id="termsChk"><span>이용약관과 개인정보처리방침에 동의하며, 만 14세 이상이에요 (필수)</span></label>
        </div>
      </div>
      <div class="btn-col"><button class="btn" id="termsOk" disabled>동의하고 계속하기</button><button class="btn text" id="termsLogout">로그아웃</button></div></div>`;
    setOffline(!navigator.onLine);
    const chk = $('#termsChk'); const okBtn = $('#termsOk');
    chk.onchange = () => { okBtn.disabled = !chk.checked; };
    okBtn.onclick = async () => {
      okBtn.disabled = true;
      try { await api.agreeTerms(); S.me.terms_agreed_at = new Date().toISOString(); app.innerHTML = splashHtml(); resolve(true); }
      catch (e) { okBtn.disabled = false; showErr(e); }
    };
    $('#termsLogout').onclick = async () => { await api.signOut(); leaveApp(); resolve(false); };
  });
}

const rtHandlers = () => ({ onMessage, onMemberUpdate, onStatus, onFriend, onKicked, onDeleted, onReaction, onConnected, onReport, onInquiry, onInquiryAdmin, onUnfriended, onEdited, onRoomTitle, onForceLogout });
// v1.27: 앱을 1분 넘게 안 보고 있고 알림(푸시)이 켜져 있으면 실시간 연결을 잠시 끊음
//   → 휴대폰 데이터·배터리와 서버 동시 연결 수 절약 (그동안 새 메시지는 휴대폰 알림으로 옴). 다시 보면 바로 연결하고 놓친 것을 받아 옴
let rtPauseT = null;
document.addEventListener('visibilitychange', () => {
  if (!S.entered) return;
  clearTimeout(rtPauseT);
  if (document.hidden) {
    rtPauseT = setTimeout(() => {
      if (!document.hidden || !S.entered || !S.pushOn || !S.unsub) return;
      try { S.unsub(); } catch { /* 무시 */ }
      S.unsub = null; S.rtPaused = true; S.rtUp = false;
    }, 60000);
  } else if (S.rtPaused) {
    S.rtPaused = false;
    S.unsub = api.subscribe(rtHandlers());   // 연결되면 onStatus 가 놓친 것을 받아 옴
  }
});

function renderOfflineStart(id) {
  app.innerHTML = `<div class="screen blocked"><div class="center">
      <div class="big-icon lemon">${ic('alert', 44)}</div>
      <h2>인터넷에 연결되지 않았어요</h2>
      <p>와이파이나 모바일 데이터를 확인해 주세요.<br>연결되면 자동으로 다시 시도해요.</p></div>
    <div class="btn-col"><button class="btn" id="netRetry">다시 시도</button></div></div>`;
  const retry = () => { window.removeEventListener('online', retry); if (!S.entered) enterApp(id); };
  $('#netRetry').onclick = retry;
  window.addEventListener('online', retry);
}

function leaveApp() {
  if (!S.entered) return;
  if (backPending) flushBack();   // v1.28: 창 기록 되돌리기를 기다리지 않음
  if (S.room) closeRoom();   // v1.27: 방 타이머·감시 정리
  if (S.unsub) { try { S.unsub(); } catch { /* 무시 */ } }
  S.pre = null;
  if (IN_APP && (S.pushOn || nat.saved)) { nat.gen++; appUnregister(); }   // v1.35: 로그인이 풀림(세션 만료 등) → 이 휴대폰으로 알림이 더 오지 않게
  clearImgCache();
  clearSnaps();   // v1.42: 저장해 둔 지난 화면도 지움
  stopSnapWait();
  Object.assign(S, {
    uid: null, entered: false, fromSnap: false, snapOk: false, snapTries: 0, friendsOk: false, roomsOk: false, me: null, friends: [], rooms: [], roomsLoaded: false, room: null,
    fromList: false, unsub: null, wasSubscribed: false, rtPaused: false, rtUp: false, tab: 'friends', pushOn: false, friendQuery: '',
    admin: null, adminFromMore: false, lastTouch: 0, pending: 0, suggestions: [], phone: undefined, sec: null, loginPw: '', pwReqs: 0,
    requests: [], chatFilter: 'all', blocks: new Set(), myInq: [], inqUnread: 0, openReports: 0, openInquiries: 0,
  });
  S.profiles.clear(); S.imgUrls.clear();
  setBadge(0);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  renderAuth();
  setOffline(!navigator.onLine);
  if (WIN_ROOM) { try { window.close(); } catch { /* 없음 */ } }   // v1.46: 로그아웃됨 → PC 대화방 창은 닫음
}

// ---------------------------------------------------------------------
// v1.63: 채팅방 꾸미기 — 날씨에 따라 눈·비, 기념일에는 톡이 그림 배경
//   날씨를 켜면(처음 한 번 묻고, 더보기 → 화면 → 채팅방 꾸미기에서 바꿈) 휴대폰 위치(약 10km 단위) 또는 고른 지역으로
//   Open-Meteo에서 지금 날씨만 받음. 위치·날씨는 이 기기에만 저장(위치 6시간, 날씨 30분)하고 서버로 보내지 않음
// ---------------------------------------------------------------------
const WX_KEY = 'kkiri-wx';          // 'on' | 'off' | 없음(아직 안 물어봄)
const WX_SRC = 'kkiri-wx-src';      // 'gps' | 지역 이름(REGIONS)
const WX_LOC = 'kkiri-wx-loc';      // {lat, lon, t} (반올림한 좌표)
const WX_CACHE = 'kkiri-wx-cache';  // {at, code, t}
const DECO_OFF = 'kkiri-deco-off';  // '1' 이면 기념일 배경 끔
const DECO = { token: 0, geoFail: false, asked: false };
const wxOn = () => lsGet(WX_KEY) === 'on';
const decoOn = () => lsGet(DECO_OFF) !== '1';
const wxSrc = () => lsGet(WX_SRC) || 'gps';
const wxSrcLabel = () => (wxSrc() === 'gps' ? '내 위치' : ((REGIONS.find((r) => r[0] === wxSrc()) || REGIONS[0])[1]));
const jget = (k) => { try { return JSON.parse(lsGet(k) || 'null'); } catch { return null; } };
function decoSub() {
  const h = holidayToday();
  return `날씨 ${wxOn() ? `켜짐(${wxSrcLabel()})` : '꺼짐'} · 기념일 배경 ${decoOn() ? (h ? `오늘은 ${holidayName(h)}` : '켜짐') : '꺼짐'}`;
}
function geoOnce() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) { reject(new Error('no geolocation')); return; }
    navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), reject, { enableHighAccuracy: false, timeout: 10000, maximumAge: 6 * 3600e3 });
  });
}
async function wxLocation(ask = false) {
  if (wxSrc() !== 'gps') { const r = REGIONS.find((x) => x[0] === wxSrc()) || REGIONS[0]; return [r[2], r[3]]; }
  const saved = jget(WX_LOC);
  if (saved && Date.now() - saved.t < 6 * 3600e3 && !ask) return [saved.lat, saved.lon];
  try {
    const c = await geoOnce();
    const [lat, lon] = roundCoord(c.latitude, c.longitude);
    lsSet(WX_LOC, JSON.stringify({ lat, lon, t: Date.now() })); DECO.geoFail = false;
    return [lat, lon];
  } catch {
    DECO.geoFail = true;
    return saved ? [saved.lat, saved.lon] : null;
  }
}
async function currentWeather(ask = false) {
  if (!wxOn()) return null;
  const loc = await wxLocation(ask); if (!loc) return null;
  const at = loc.join(',');
  const c = jget(WX_CACHE);
  if (c && c.at === at && Date.now() - c.t < 30 * 60e3) return { kind: weatherKind(c.code), code: c.code };
  const code = await fetchWeatherCode(loc[0], loc[1]);
  lsSet(WX_CACHE, JSON.stringify({ at, code, t: Date.now() }));
  return { kind: weatherKind(code), code };
}
function decoHtml(hol) { return hol ? `<div class="room-deco" data-hol="${hol}"><div class="rd-art">${decoSvg(hol)}</div></div>` : ''; }
async function applyRoomDeco() {
  const wrap = $('#room .msgs-wrap'); if (!wrap) return;
  const tok = ++DECO.token;
  wrap.querySelectorAll('.room-deco').forEach((x) => x.remove());
  stopFx();
  const hol = decoOn() ? holidayToday() : null;
  if (hol) wrap.insertAdjacentHTML('afterbegin', decoHtml(hol));
  if (lsGet(WX_KEY) == null && !DECO.asked && !WIN_ROOM_LOCKED()) { DECO.asked = true; setTimeout(() => { const typing = document.activeElement && document.activeElement.id === 'msgInput' && document.activeElement.value; if (S.room && tok === DECO.token && !$('.sheet-back') && !$('#privPop') && !$('#stkPreview:not([hidden])') && !typing) showWxIntro(); }, 1200); }   // 다른 창을 쓰는 중이거나 글을 쓰는 중이면 이번엔 묻지 않음
  const w = await currentWeather().catch(() => null);
  if (tok !== DECO.token || !S.room) return;
  const now = $('#room .msgs-wrap');
  if (w && w.kind && now) startFx(now, w.kind);
}
const WIN_ROOM_LOCKED = () => !!$('#lockScr');
// 처음 대화방에 들어왔을 때 한 번만 물어봄
function showWxIntro() {
  openSheet({
    title: '채팅방에 눈·비가 내려요',
    body: `<p class="sheet-desc" style="margin-top:0">눈이나 비가 오는 날에는 대화방에도 눈·비가 내리게 할까요?</p>
      <p class="sheet-desc">날씨를 알기 위해 ${DEV_WORD} 위치를 <b>약 10km 단위로 줄여</b> 날씨 서비스(Open-Meteo)에 보내요. 위치는 이 ${DEV_WORD}에만 잠깐 저장하고 ${esc(APP)} 서버로는 보내지 않아요.</p>
      <button class="btn" data-wx="gps">${ic('check', 20)}내 위치로 켜기</button>
      <button class="btn line" data-wx="pick" style="margin-top:8px">지역을 직접 고를게요</button>
      <button class="btn text" data-wx="no" style="margin-top:4px">나중에 할게요</button>
      <p class="sheet-desc" style="margin-top:10px">나중에 <b>더보기 → 채팅방 꾸미기</b>에서 언제든 바꿀 수 있어요.</p>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-wx]'); if (!b) return;
        if (b.dataset.wx === 'no') { lsSet(WX_KEY, 'off'); close(); return; }
        if (b.dataset.wx === 'pick') { close(); showWxRegion(true); return; }
        lsSet(WX_KEY, 'on'); lsSet(WX_SRC, 'gps'); close();
        const loc = await wxLocation(true);
        if (!loc) { toast('위치를 알 수 없어서 지역을 골라 주세요'); showWxRegion(true); return; }
        toast('날씨 효과를 켰어요'); if (S.room) applyRoomDeco();
      });
    },
    onClose() { if (lsGet(WX_KEY) == null) lsSet(WX_KEY, 'off'); },
  });
}
// 지역 고르기 (내 위치 포함)
function showWxRegion(turnOn = false) {
  const cur = wxSrc();
  const rows = [['gps', `내 위치 (${DEV_WORD} 위치)`]].concat(REGIONS.map((r) => [r[0], r[1]]));
  openSheet({
    title: '날씨 지역',
    body: `<p class="sheet-desc" style="margin-top:0">어느 곳의 날씨로 눈·비를 내릴지 골라요.</p>
      <div class="card snd-list wx-regions" role="radiogroup" aria-label="날씨 지역">${rows.map(([k, l]) => `<button class="snd-row ${cur === k ? 'on' : ''}" data-reg="${k}" role="radio" aria-checked="${cur === k}"><span>${esc(l)}</span><span class="ck">${ic('check', 16)}</span></button>`).join('')}</div>
      <button class="btn" data-close style="margin-top:6px">확인</button>`,
    onMount(sheet) {
      sheet.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-reg]'); if (!b) return;
        const k = b.dataset.reg;
        $$('[data-reg]', sheet).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        lsSet(WX_SRC, k); lsSet(WX_CACHE, null);
        if (turnOn || !wxOn()) lsSet(WX_KEY, 'on');
        if (k === 'gps') {
          const loc = await wxLocation(true);
          if (!loc) { toast('위치를 알 수 없어요. 휴대폰 위치 권한을 켜거나 지역을 골라 주세요', { error: true }); return; }
        }
        refreshDecoUi();
      });
    },
    onClose() { refreshDecoUi(); if (S.room) applyRoomDeco(); },
  });
}
function refreshDecoUi() {
  if (S.tab === 'more' && !S.room) renderMain();
  const sh = $('#decoSheet'); if (sh) sh.dispatchEvent(new CustomEvent('deco-refresh'));
}
// 더보기 → 채팅방 꾸미기
function showDecoSettings() {
  const today = holidayToday();
  const chips = [['snow', '눈'], ['rain', '비'], ['storm', '천둥번개']].map(([k, l]) => `<button class="chip" data-pv="wx:${k}">${l}</button>`).join('')
    + HOLIDAYS.map(([k, l]) => `<button class="chip" data-pv="hol:${k}">${esc(l)}</button>`).join('');
  openSheet({
    title: '채팅방 꾸미기',
    body: `<div id="decoSheet">
      <div class="card snd-list">
        <div class="snd-row vib"><span>날씨에 따라 눈·비 내리기<small class="wx-now" id="wxNow"></small></span><button class="switch ${wxOn() ? 'on' : ''}" data-x="wx" role="switch" aria-checked="${wxOn()}" aria-label="날씨 효과"></button></div>
        <button class="snd-row" data-x="region"><span>날씨 지역<small id="wxSrcLbl">${esc(wxSrcLabel())}</small></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
        <div class="snd-row vib"><span>기념일 배경<small>${today ? `오늘은 ${esc(holidayName(today))}이에요` : '크리스마스·새해·설날·추석 등'}</small></span><button class="switch ${decoOn() ? 'on' : ''}" data-x="deco" role="switch" aria-checked="${decoOn()}" aria-label="기념일 배경"></button></div>
      </div>
      <div class="card-head" style="margin:14px 2px 6px">미리 보기</div>
      <div class="deco-demo" id="decoDemo"><div class="dd-msgs"><div class="dd-b l">오늘 날씨 어때?</div><div class="dd-b r">눈 온대! ☃️</div><div class="dd-b l">와 신난다</div></div></div>
      <div class="chips deco-chips">${chips}</div>
      <p class="sheet-desc">날씨를 켜면 ${DEV_WORD} 위치를 약 10km 단위로 줄여 날씨 서비스(Open-Meteo)에 보내 지금 날씨만 받아와요. 위치는 이 ${DEV_WORD}에만 잠깐 저장해요.</p>
      <button class="btn" data-close style="margin-top:6px">확인</button></div>`,
    onMount(sheet) {
      const demo = $('#decoDemo', sheet);
      const showNow = async () => {
        const el = $('#wxNow', sheet); if (!el) return;
        $('#wxSrcLbl', sheet).textContent = wxSrcLabel();
        if (!wxOn()) { el.textContent = '꺼짐'; return; }
        el.textContent = '날씨 확인 중…';
        const w = await currentWeather().catch(() => null);
        if (!el.isConnected) return;
        el.textContent = w ? `지금 ${wxSrcLabel()} 날씨: ${weatherLabel(w.kind)}` : (DECO.geoFail ? '위치를 알 수 없어요 · 지역을 골라 주세요' : '날씨를 불러오지 못했어요');
      };
      const preview = (v) => {
        stopFx(); demo.querySelectorAll('.room-deco').forEach((x) => x.remove());
        $$('[data-pv]', sheet).forEach((c) => c.classList.toggle('on', c.dataset.pv === v));
        if (!v) return;
        const [t, k] = v.split(':');
        if (t === 'wx') startFx(demo, k); else demo.insertAdjacentHTML('afterbegin', decoHtml(k));
      };
      preview(today ? `hol:${today}` : 'wx:snow');
      showNow();
      $('#decoSheet', sheet).addEventListener('deco-refresh', showNow);
      sheet.addEventListener('click', async (e) => {
        const pv = e.target.closest('[data-pv]'); if (pv) { preview(pv.dataset.pv); return; }
        const sw = e.target.closest('[data-x]'); if (!sw) return;
        if (sw.dataset.x === 'region') { showWxRegion(); return; }
        if (sw.dataset.x === 'deco') {
          const on = !decoOn(); lsSet(DECO_OFF, on ? null : '1');
          sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on)); refreshDecoUi(); return;
        }
        if (sw.dataset.x === 'wx') {
          const on = !wxOn(); lsSet(WX_KEY, on ? 'on' : 'off');
          sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on));
          if (on && wxSrc() === 'gps') {
            const loc = await wxLocation(true);
            if (!loc) { toast('위치를 알 수 없어서 지역을 골라 주세요'); showWxRegion(); }
          }
          showNow(); refreshDecoUi();
        }
      });
    },
  });
  const sh = $('#decoSheet'); if (sh) onSheetGone(sh.closest('.sheet'), () => { stopFx(); if (S.room) applyRoomDeco(); });
}

// v1.62: 플레이 비공개 테스트 기간 — 안드로이드 휴대폰에서 웹(인터넷 창·홈 화면 웹앱)으로 들어온 사람에게
//   "플레이에서 받은 끼리톡 앱으로 접속해 주세요" 안내 (플레이 앱 안·아이폰·PC에서는 안 보임)
//   테스트가 끝나면 PLAY_TEST.until 날짜를 지난 날로 바꾸거나 on: false 로 끄면 됨. [닫기]를 누르면 그날 하루는 안 보임
const PLAY_TEST = { on: true, until: '2027-02-28', join: 'https://play.google.com/apps/testing/com.kkiritalk.app' };
const PLAY_BAR_KEY = 'kkiri-playbar-closed';
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function playBarWanted() {
  if (!PLAY_TEST.on || IN_APP) return false;
  const k = phoneKind(); if (k !== 'android' && k !== 'samsung') return false;
  if (new Date() > new Date(`${PLAY_TEST.until}T23:59:59+09:00`)) return false;
  return lsGet(PLAY_BAR_KEY) !== todayKey();
}
function playBarHtml() {
  if (!playBarWanted()) return '';
  return `<div class="play-bar" id="playBar" role="region" aria-label="플레이 앱 안내">
      <div class="pb-tx"><b>플레이 앱으로 접속해 주세요</b><span>지금은 웹으로 보고 있어요. 테스트 기간에는 플레이 스토어에서 받은 끼리톡 앱으로 대화해 주세요.</span></div>
      <div class="pb-btns"><a class="mini-btn pb-go" href="${PLAY_TEST.join}" target="_blank" rel="noopener" data-pb="go">플레이 앱 받기</a><button class="ibtn sm" data-pb="close" aria-label="오늘은 그만 보기">${ic('x', 18)}</button></div>
    </div>`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-pb]'); if (!t) return;
  if (t.dataset.pb === 'close') { lsSet(PLAY_BAR_KEY, todayKey()); const b = $('#playBar'); if (b) b.remove(); toast('오늘은 더 안 보여 드릴게요'); }
});

function buildShell() {
  const tabs = [['friends', '친구', 'user'], ['chats', '채팅', 'chat'], ['ads', '광고', 'gift'], ['more', '더보기', 'more']];
  app.innerHTML = `
  <div id="main" class="screen main">
    <div class="top" id="mainHeader"></div>
    <div class="scroll" id="mainBody"></div>
    <div class="idx-bar" id="idxBar" hidden aria-label="이름 색인"></div>
    ${playBarHtml()}
    <nav class="tabbar">${tabs.map(([k, l, i]) => `<button data-act="tab" data-tab="${k}" aria-label="${l}"><span class="pill">${ic(i, 24)}${k === 'chats' ? '<span class="tab-badge" id="chatBadge"></span>' : k === 'friends' ? '<span class="tab-badge" id="friendBadge"></span>' : ''}</span><span class="lbl">${l}</span></button>`).join('')}</nav>
  </div>
  <div id="admin" class="screen admin" hidden></div>
  <div id="room" class="screen room" hidden></div>
  <div id="layer"></div>`;
  setOffline(!navigator.onLine);
  wireFriendIndex();
}

// ---------------------------------------------------------------------
// 화면 이동 (주소 #/friends, #/chats, #/more, #/admin, #/room/<id>)
// ---------------------------------------------------------------------
function route() {
  if (captureInviteFromUrl() && S.entered && $('#main')) setTimeout(handlePendingInvite, 0);
  if (!S.entered || !$('#main')) return;
  const h = location.hash;
  const m = h.match(/^#\/room\/([0-9a-f-]{36})$/i);
  if (WIN_ROOM && !m) {   // v1.46: PC 대화방 창 — 대화방이 아닌 곳으로 가면 창을 닫음 (주소가 비었으면 그 방으로)
    if (!h || h === '#' || h === '#/') { try { history.replaceState(history.state, '', '#/room/' + WIN_ROOM); } catch { /* 없음 */ } route(); return; }
    leaveRoomWindow(h);
    return;
  }
  if (m) {
    if (!S.room || S.room.id !== m[1]) openRoom(m[1]);
    return;
  }
  if (S.room) closeRoom();
  const am = h.match(/^#\/admin(?:\/(home|members|reports|inquiries|ops))?$/);   // v1.18: 관리자 메뉴
  if (am) {
    const sec = am[1] || 'home';
    if ($('#admin').hidden || !S.admin || S.admin.sec !== sec) openAdmin(sec);
    return;
  }
  closeAdmin();
  const t = (h.match(/^#\/(friends|chats|ads|more)$/) || [])[1];
  if (t) S.tab = t;
  renderMain();
  if (S.tab === 'friends') { loadFriends().catch(() => {}); loadSuggestions(); loadRequests(); }
  if (S.tab === 'ads') loadAds();   // v1.16: 광고 탭을 열 때마다 새로 불러옴
}
window.addEventListener('hashchange', route);
function go(hash) {
  const rm = /^#\/room\/([0-9a-f-]{36})$/i.exec(hash || '');
  if (rm && IS_PC && rm[1].toLowerCase() !== WIN_ROOM) { goRoom(rm[1]); return; }   // v1.46: PC는 대화방을 새 창으로
  if (WIN_ROOM && !rm && showMainWindow(hash)) return;   // v1.46: 대화방 창에서 목록·더보기 등으로 → 끼리톡 창을 보여 줌
  afterBack(() => { if (location.hash !== hash) location.hash = hash; else route(); });
}
function goRoom(id) {
  closeAllSheets();
  id = String(id || '').toLowerCase();
  if (IS_PC && id !== WIN_ROOM && openRoomWindow(id)) return;   // v1.46: 카카오톡 PC처럼 별도의 창으로
  if (WIN_ROOM && id !== WIN_ROOM) { switchRoomWindow(id); return; }   // 새 창이 막힘 → 이 대화방 창에서 그 방으로
  S.fromList = !(S.room);
  afterBack(() => { const hash = '#/room/' + id; if (location.hash !== hash) location.hash = hash; else route(); });
}
// ---------------------------------------------------------------------
// v1.46: PC — 대화방을 별도의 창으로 (카카오톡 PC처럼). 같은 방을 다시 누르면 열린 창을 앞으로
// ---------------------------------------------------------------------
const roomWins = new Map();   // 방ID → 연 창
function roomWinUrl(id) { return `./?w=room&r=${id}#/room/${id}`; }
function openRoomWindow(id) {
  if (!ROOM_RE.test(id)) return false;
  const old = roomWins.get(id);
  if (old && !old.closed) { try { old.focus(); return true; } catch { roomWins.delete(id); } }
  // 사용자가 직접 누른 때만 (알림 등으로 저절로 열면 '팝업 차단'이 뜸 → 이 창에서 열기)
  if (navigator.userActivation && !navigator.userActivation.isActive) return false;
  let w = null;
  try {
    const sw = (window.screen && (screen.availWidth || screen.width)) || 1280;
    const sh = (window.screen && (screen.availHeight || screen.height)) || 800;
    const W = Math.min(440, sw); const H = Math.min(740, Math.max(480, sh - 80));
    const n = [...roomWins.values()].filter((x) => x && !x.closed).length % 6;   // 여러 개를 열면 조금씩 비켜서
    const sx = Number(window.screenX) || 0; const ow = Number(window.outerWidth) || 0;
    let left = sx + ow + 12 + n * 28;
    if (left + W > sw) left = Math.max(0, Math.min(sw - W, sx + 60 + n * 28));
    const top = Math.max(0, Math.min(sh - H, (Number(window.screenY) || 0) + 20 + n * 28));
    winSync({ t: 'room-reopen', room: id });   // v1.55: 알림으로 따로 열린 같은 방 창이 있으면 그 창은 닫힘 (창이 두 개 생기지 않게)
    w = window.open(roomWinUrl(id), 'kkiri-room-' + id, `popup=yes,width=${W},height=${H},left=${Math.round(left)},top=${Math.round(top)}`);
  } catch { w = null; }
  if (!w) return false;   // 팝업이 막힘 → 이 창에서 열기
  roomWins.set(id, w);
  try { w.focus(); } catch { /* 없음 */ }
  return true;
}
// 대화방 창이 다른 방을 보여 주게 (새 창을 열 수 없을 때)
function switchRoomWindow(id) {
  WIN_ROOM = id;
  try { history.replaceState(null, '', `${location.pathname}?w=room&r=${id}#/room/${id}`); } catch { /* 없음 */ }
  S.fromList = false;
  route();
}
// 대화방 창 닫기 — 닫히지 않으면(직접 주소로 연 창 등) 이 창을 보통 끼리톡 화면으로 바꿈
function leaveRoomWindow(hash) {
  try { window.close(); } catch { /* 없음 */ }
  setTimeout(() => {
    if (!WIN_ROOM) return;
    WIN_ROOM = null;
    document.documentElement.classList.remove('win-room');
    const to = /^#\/(friends|chats|ads|more|admin)/.test(hash || '') ? hash : '#/chats';
    try { history.replaceState(null, '', location.pathname + to); } catch { /* 없음 */ }
    if (S.room) closeRoom();
    refreshTitle();
    if (S.entered && $('#main')) route();
  }, 300);
}
// 대화방 창에서 목록·더보기 등으로 가려고 함 → 끼리톡(목록) 창을 앞으로 보여 주고 그 화면으로
function showMainWindow(hash) {
  try {
    const o = window.opener;
    if (o && !o.closed && o.location.origin === location.origin && typeof o.__kkiriGo === 'function') { o.__kkiriGo(hash); o.focus(); return true; }
  } catch { /* 다른 창에 접근 못 함 */ }
  try { const w = window.open('./' + hash, 'kkiri-main'); if (w) { try { w.focus(); } catch { /* 없음 */ } return true; } } catch { /* 없음 */ }
  return false;
}
// 같은 PC의 끼리톡 창끼리 알림 (읽음 등)
let winCh = null;
try { if (window.BroadcastChannel) winCh = new BroadcastChannel('kkiri-win'); } catch { winCh = null; }
function winSync(msg) { if (winCh && S.uid) { try { winCh.postMessage({ ...msg, uid: S.uid }); } catch { /* 없음 */ } } }
if (winCh) {
  winCh.onmessage = (e) => {
    const d = e.data || {};
    if (!S.entered || d.uid !== S.uid) return;
    if (d.t === 'read' && typeof d.room === 'string') {
      const r = S.rooms.find((x) => x.room_id === d.room);
      if (r && r.unread) { r.unread = 0; updateBadges(); scheduleMain(); }
    }
    if (d.t === 'room-reopen' && WIN_ROOM && WIN_ROOM === d.room && !window.opener) { try { window.close(); } catch { /* 닫을 수 없으면 그대로 둠 */ } return; }
    if (d.t === 'gone' && typeof d.room === 'string' && S.rooms.some((x) => x.room_id === d.room)) {
      S.rooms = S.rooms.filter((x) => x.room_id !== d.room);
      updateBadges(); scheduleMain();
      if (WIN_ROOM && WIN_ROOM === d.room) leaveRoomWindow('#/chats');
      else if (S.room && S.room.id === d.room && !WIN_ROOM) { closeRoom(); S.fromList = false; afterBack(() => location.replace('#/chats')); }
    }
  };
}
window.__kkiriGo = (hash) => { if (!WIN_ROOM && S.entered && typeof hash === 'string' && /^#\//.test(hash)) go(hash); };
function backFromRoom() {
  if (WIN_ROOM) { leaveRoomWindow('#/chats'); return; }   // v1.46: PC 대화방 창은 닫기
  if (S.fromList) { S.fromList = false; appBack(); }   // v1.28: 닫힌 창의 기록은 건너뛰고 되돌림
  else afterBack(() => location.replace('#/' + (S.tab || 'chats')));
}

// ---------------------------------------------------------------------
// 데이터 불러오기
// ---------------------------------------------------------------------
async function loadFriends() {
  S.friends = await (takePre('friends') || api.listFriends());
  S.friendsOk = true; if (S.roomsOk && !S.fromSnap) S.snapOk = true;   // v1.42: 한 번 실패해도 나중에 잘 받으면 다시 저장
  S.friends.forEach(cacheProfile);
  if (S.tab === 'friends' && !S.room) renderMain();
  saveSnapSoon();
}
async function loadSuggestions() {
  if (!api.listSuggestions) return;
  try {
    S.suggestions = await api.listSuggestions();
    S.suggestions.forEach((p) => cacheProfile({ id: p.id, username: p.username, display_name: p.display_name, status_message: p.status_message, avatar_url: p.avatar_url }));
  } catch (e) { console.warn('suggestions', e); S.suggestions = []; }
  if (S.tab === 'friends' && !S.room && $('#main')) renderMain();
}
async function loadRequests() {
  if (!api.listRequests) return;
  try {
    S.requests = await api.listRequests();
    S.requests.forEach((p) => cacheProfile({ id: p.id, username: p.username, display_name: p.display_name, status_message: p.status_message, avatar_url: p.avatar_url }));
  } catch (e) { console.warn('requests', e); S.requests = []; }
  updateFriendBadge();
  if (S.tab === 'friends' && !S.room && $('#main')) renderMain();
}
function updateFriendBadge() {
  const b = $('#friendBadge');
  if (b) b.innerHTML = S.requests.length ? `<span class="badge">${badgeTxt(S.requests.length)}</span>` : '';
}
async function loadPhone() {
  if (!api.getMyPhone) { S.phone = null; return; }
  try { S.phone = (await api.getMyPhone()) || null; } catch (e) { console.warn('phone', e); S.phone = null; }
}
// v1.30: 공지사항 방은 항상 맨 위, 나머지는 최근 대화 순
const roomTime = (r) => Date.parse(r && r.last_message_at) || 0;
const roomOrder = (a, b) => (b.is_notice ? 1 : 0) - (a.is_notice ? 1 : 0) || roomTime(b) - roomTime(a);
async function loadRooms() {
  S.rooms = (await (takePre('rooms') || api.listRooms())).sort(roomOrder);
  S.roomsOk = true; if (S.friendsOk && !S.fromSnap) S.snapOk = true;
  S.roomsLoaded = true;
  S.muted = new Map(S.rooms.map((r) => [r.room_id, !!r.muted]));
  // 보고 있던 단체방에서 내보내졌으면 닫기 (실시간 알림을 못 받은 경우 대비)
  if (S.room && S.room.info && S.room.info.is_group && !S.room.info.is_notice && !S.rooms.some((r) => r.room_id === S.room.id)) {
    kickedOut(S.room.id, S.room.info.title);
  }
  S.rooms.forEach((r) => (r.members || []).forEach(cacheProfile));
  updateBadges();
  if (S.tab === 'chats' && $('#main')) renderMain();
  saveSnapSoon();
}
let roomsPromise = null;
function refreshRoomsSoon() {
  if (!roomsPromise) {
    roomsPromise = new Promise((res) => setTimeout(async () => {
      roomsPromise = null;
      try { await loadRooms(); } catch (e) { console.warn(e); }
      res();
    }, 250));
  }
  return roomsPromise;
}
const badgeTxt = (n) => (n > 99 ? '99+' : String(n));
const isMuted = (roomId) => S.muted.get(roomId) === true;
function updateBadges() {
  // 알림을 꺼 둔 방은 전체 숫자(탭·앱 아이콘)에 넣지 않음
  const total = S.rooms.reduce((s, r) => s + (isMuted(r.room_id) ? 0 : r.unread || 0), 0);
  const b = $('#chatBadge');
  if (b) b.innerHTML = total ? `<span class="badge">${badgeTxt(total)}</span>` : '';
  setBadge(total);
}
function setBadge(n) {
  S.badgeN = n; refreshTitle();
  try { if (n) navigator.setAppBadge?.(n); else navigator.clearAppBadge?.(); } catch { /* 지원 안 함 */ }
  // v1.32.2: 다 읽었으면 휴대폰 알림창에 남은 끼리톡 알림도 지움 → 갤럭시 앱 아이콘의 숫자도 함께 사라짐
  if (!n && S.roomsLoaded && !document.hidden) clearShownNotifs();
}
// v1.32.2: 휴대폰 알림창의 끼리톡 알림 지우기 (roomId 를 주면 그 방 알림만)
//   갤럭시 등은 알림창에 남은 알림 수를 앱 아이콘 숫자로 보여 줘서, 앱을 직접 열어 읽어도 숫자가 남아 있었음
async function clearShownNotifs(roomId) {
  try {
    if (IN_APP) {   // v1.35: 앱 알림
      const P = PN(); if (!P) return;
      if (!roomId) { await P.removeAllDeliveredNotifications(); return; }
      const r = await P.getDeliveredNotifications();
      const list = ((r && r.notifications) || []).filter((x) => x && x.tag === roomId);
      if (list.length) await P.removeDeliveredNotifications({ notifications: list.map((x) => ({ id: x.id, tag: x.tag })) });
      return;
    }
    if (!('serviceWorker' in navigator)) return;
    const reg = await limitTime(navigator.serviceWorker.ready, 3000, 'sw');
    if (!reg || !reg.getNotifications) return;
    const list = await reg.getNotifications(roomId ? { tag: roomId } : undefined);
    list.forEach((x) => { try { x.close(); } catch { /* 무시 */ } });
  } catch { /* 지원 안 함 */ }
}

// ---------------------------------------------------------------------
// 메인 탭 화면
// ---------------------------------------------------------------------
// v1.28: 친구 목록 ㄱㄴㄷ 순 정렬 · 색인(오른쪽 ㄱ~ㅎ 막대) · 이름/초성 검색 (예: ㄱㅁㅅ → 김민수)
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const CHO_BASE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
const IDX_ORDER = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎABCDEFGHIJKLMNOPQRSTUVWXYZ#'];
const IDX_MIN_HEADERS = 10;   // 친구가 이만큼 넘으면 ㄱ·ㄴ… 머리글
const IDX_MIN_BAR = 15;       // 이만큼 넘으면 오른쪽 색인 막대
const SEARCH_MIN = 5;         // 이만큼 넘으면 친구 검색 칸
function choOf(ch) {
  const c = ch ? ch.charCodeAt(0) : 0;
  if (c >= 0xAC00 && c <= 0xD7A3) return CHO[Math.floor((c - 0xAC00) / 588)];
  return CHO.includes(ch) ? ch : null;
}
function idxKey(name) {
  const ch = [...String(name || '').trim()][0] || '';
  const k = choOf(ch); if (k) return CHO_BASE[k] || k;
  const u = ch.toUpperCase(); return /^[A-Z]$/.test(u) ? u : '#';
}
const idxRank = (k) => { const i = IDX_ORDER.indexOf(k); return i < 0 ? IDX_ORDER.length : i; };
function sortFriends(list) {
  return list.slice().sort((a, b) => idxRank(idxKey(a.display_name)) - idxRank(idxKey(b.display_name))
    || String(a.display_name || '').localeCompare(String(b.display_name || ''), 'ko'));
}
// 이름(띄어쓰기 무시)·아이디에 들어 있거나, 자음만 쓴 글자는 초성으로 비교 (ㄱㅁ, 김ㅁ 모두 '김민수' 찾음)
function matchFriend(f, raw) {
  const q = String(raw || '').toLowerCase().replace(/\s+/g, '');
  if (!q) return true;
  const name = [...String(f.display_name || '').toLowerCase().replace(/\s+/g, '')];
  if (String(f.username || '').toLowerCase().includes(q.replace(/^@/, ''))) return true;
  const qs = [...q];
  for (let i = 0; i + qs.length <= name.length; i++) {
    if (qs.every((c, j) => c === name[i + j] || (CHO.includes(c) && choOf(name[i + j]) === c))) return true;
  }
  return false;
}
function friendRowHtml(f) {
  return `<button class="row" data-act="profile" data-id="${esc(f.id)}">${av(f, 48)}
          <div class="meta"><div class="name">${esc(f.display_name)}</div>${f.mutual === false ? '<div class="desc">아직 상대방이 나를 추가하지 않았어요</div>' : f.status_message ? `<div class="desc">${esc(f.status_message)}</div>` : ''}</div></button>`;
}
function friendListHtml() {
  const q = S.friendQuery || '';
  const list = sortFriends(S.friends).filter((f) => matchFriend(f, q));
  if (!list.length) return `<div class="empty-line">‘${esc(q)}’ 에 맞는 친구가 없어요</div>`;
  const heads = !q && S.friends.length >= IDX_MIN_HEADERS;
  let out = ''; let last = null;
  for (const f of list) {
    const k = idxKey(f.display_name);
    if (heads && k !== last) { out += `<div class="idx-sec" data-k="${esc(k)}">${esc(k)}</div>`; last = k; }
    out += friendRowHtml(f);
  }
  return out;
}
function updateIdxBar() {
  const bar = $('#idxBar'); const body = $('#mainBody');
  if (!bar || !body) return;
  const show = S.tab === 'friends' && !S.room && !S.friendQuery && S.friends.length >= IDX_MIN_BAR;
  bar.hidden = !show;
  if (!show) { bar.innerHTML = ''; return; }
  const have = new Set(S.friends.map((f) => idxKey(f.display_name)));
  const keys = IDX_ORDER.filter((k) => /[ㄱ-ㅎ]/.test(k) || have.has(k));   // ㄱ~ㅎ 은 늘 보이고, 영문·# 은 있을 때만
  bar.innerHTML = keys.map((k) => `<span data-k="${esc(k)}" class="${have.has(k) ? '' : 'off'}">${esc(k)}</span>`).join('');
  bar.style.top = body.offsetTop + 'px'; bar.style.height = body.clientHeight + 'px';
}
function jumpToIdx(k) {
  const body = $('#mainBody'); if (!body) return;
  const secs = $$('.idx-sec', body);
  const target = secs.find((x) => x.dataset.k === k) || secs.find((x) => idxRank(x.dataset.k) > idxRank(k)) || secs[secs.length - 1];
  if (target) body.scrollTop = target.offsetTop - body.offsetTop - 4;
  let bub = $('#idxBubble');
  if (!bub) { $('#main').insertAdjacentHTML('beforeend', '<div class="idx-bubble" id="idxBubble"></div>'); bub = $('#idxBubble'); }
  bub.textContent = k; bub.classList.add('on');
  clearTimeout(bub._t); bub._t = setTimeout(() => bub.classList.remove('on'), 600);
}
function wireFriendIndex() {
  const body = $('#mainBody'); const bar = $('#idxBar');
  body.addEventListener('input', (e) => {
    if (e.target.id !== 'friendQ') return;
    S.friendQuery = e.target.value;
    const box = $('#friendList'); if (box) box.innerHTML = friendListHtml();
    const x = $('#friendQClear'); if (x) x.hidden = !S.friendQuery;
    updateIdxBar();
  });
  let dragging = false;
  const pick = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); const k = el && el.closest && el.closest('#idxBar [data-k]'); if (k) jumpToIdx(k.dataset.k); };
  bar.addEventListener('pointerdown', (e) => { dragging = true; try { bar.setPointerCapture(e.pointerId); } catch { /* 없음 */ } pick(e); e.preventDefault(); });
  bar.addEventListener('pointermove', (e) => { if (dragging) pick(e); });
  const stop = () => { dragging = false; };
  bar.addEventListener('pointerup', stop); bar.addEventListener('pointercancel', stop);
  window.addEventListener('resize', () => updateIdxBar());
}

function renderMain() {
  const head = $('#mainHeader'); const body = $('#mainBody');
  if (!head) return;
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  $('#main').classList.toggle('gray', S.tab === 'more');
  const qFocus = document.activeElement && document.activeElement.id === 'friendQ' ? document.activeElement.selectionStart : null;
  if (S.tab !== 'friends' && S.friendQuery) S.friendQuery = '';
  if (S.tab === 'friends') {
    head.innerHTML = `<h1>친구</h1><button class="ibtn" data-act="add-friend" aria-label="친구 추가">${ic('userplus', 24)}</button>`;
    const me = S.me;
    body.innerHTML = `
      <button class="me-card me" data-act="profile" data-id="${esc(me.id)}">${av(me, 60)}
        <div class="meta"><div class="name">${esc(me.display_name)}</div><div class="desc">${esc(me.status_message || '상태메시지를 입력해 보세요')}</div></div>
        <span class="chip-mine">내 프로필</span></button>
      ${S.requests.length ? `<div class="sec">받은 친구 요청 ${S.requests.length}</div>${S.requests.map((g) => `
        <div class="row sug req"><button class="sug-main" data-act="profile" data-id="${esc(g.id)}">${av(g, 48)}
          <span class="meta"><span class="name">${esc(g.display_name)}</span><span class="desc">@${esc(g.username)} · 나를 친구로 추가했어요</span></span></button>
          <button class="mini-btn" data-act="req-accept" data-id="${esc(g.id)}">수락</button>
          <button class="ibtn sm" data-act="req-hide" data-id="${esc(g.id)}" aria-label="요청 숨기기">${ic('x', 18)}</button></div>`).join('')}` : ''}
      ${sugList().length ? `<div class="sec">추천 친구 ${sugList().length}</div>${sugList().map((g) => `
        <div class="row sug"><button class="sug-main" data-act="profile" data-id="${esc(g.id)}">${av(g, 48)}
          <span class="meta"><span class="name">${esc(g.display_name)}</span><span class="desc">${esc([g.contact_name ? `내 연락처: ${g.contact_name}` : '내 연락처에 있는 친구', g.added_me ? '나를 친구로 추가했어요' : ''].filter(Boolean).join(' · '))}</span></span></button>
          <button class="mini-btn" data-act="sug-add" data-id="${esc(g.id)}">추가</button>
          <button class="ibtn sm" data-act="sug-hide" data-id="${esc(g.id)}" aria-label="추천에서 숨기기">${ic('x', 18)}</button></div>`).join('')}` : ''}
      ${S.friends.length ? `<div class="sec">친구 ${S.friends.length}</div>
        ${S.friends.length >= SEARCH_MIN ? `<div class="f-search">${ic('search', 18, 'flex:none;color:var(--ink3)')}<input id="friendQ" type="search" placeholder="이름·초성으로 찾기 (예: ㄱㅁㅅ)" value="${esc(S.friendQuery || '')}" autocomplete="off" aria-label="친구 검색"><button class="ibtn sm" id="friendQClear" data-act="friend-q-clear" aria-label="검색어 지우기" ${S.friendQuery ? '' : 'hidden'}>${ic('x', 16)}</button></div>` : ''}
        <div id="friendList">${friendListHtml()}</div>`
    : (sugList().length || S.requests.length) ? '<div class="empty-line" style="padding-top:20px">아직 친구가 없어요. 받은 요청이나 추천 친구를 추가하거나 아이디·휴대폰 번호로 찾아보세요.</div>'
    : `<div class="empty-state" style="padding-top:28px"><div class="es-icon lav">${ic('logo', 64)}</div><b>아직 친구가 없어요</b><p>친구의 아이디나 휴대폰 번호로 찾아서 추가해 보세요.</p>
        <button class="btn sm" data-act="invite">${ic('share', 20)}친구 초대하기</button></div>`}`;
    if (qFocus != null) { const qi = $('#friendQ'); if (qi) { qi.focus(); try { qi.setSelectionRange(qFocus, qFocus); } catch { /* 없음 */ } } }
    requestAnimationFrame(updateIdxBar);
  } else if (S.tab === 'chats') {
    updateIdxBar();
    head.innerHTML = `<h1>채팅</h1><button class="ibtn" data-act="new-chat" aria-label="새 채팅">${ic('chatplus', 24)}</button>`;
    if (!S.roomsLoaded) { body.innerHTML = '<div class="spinner"></div>'; return; }
    if (S.rooms.length) {
      let list = $('#chatList', body);
      if (!list) { body.innerHTML = '<div class="chat-filter" id="chatFilter"></div><div id="chatList"></div>'; list = $('#chatList', body); }
      const dms = S.rooms.filter((r) => !r.is_group); const groups = S.rooms.filter((r) => r.is_group && !r.is_notice);
      const unread = (arr) => arr.some((r) => r.unread && !isMuted(r.room_id));   // 알림 꺼 둔 방은 빨간 점 없음
      $('#chatFilter', body).innerHTML = [['all', '전체', S.rooms], ['dm', '1:1', dms], ['group', '단체', groups]]
        .map(([k, l, arr]) => `<button data-act="chat-filter" data-f="${k}" class="${S.chatFilter === k ? 'on' : ''}">${l}<span class="n">${arr.length}</span>${unread(arr) ? '<i class="dot"></i>' : ''}</button>`).join('');
      const shown = S.chatFilter === 'dm' ? dms : S.chatFilter === 'group' ? groups : S.rooms;
      if (shown.length) patchList(list, shown.map((r) => [r.room_id, chatRowHtml(r)]), 'cw');
      else list.innerHTML = `<div class="empty-line">${S.chatFilter === 'dm' ? '1:1 대화방이 없어요' : '단체방이 없어요'}</div>`;
      return;
    }
    body.innerHTML = `<div class="empty-state" style="padding-top:72px"><div class="es-icon sky">${ic('chat', 52)}</div><b>대화 중인 채팅방이 없어요</b><p>친구를 골라 첫 대화를 시작해 보세요.</p>
        <button class="btn sm" data-act="new-chat">${ic('chatplus', 20)}새 채팅</button></div>`;
  } else if (S.tab === 'ads') {
    updateIdxBar();
    renderAds(head, body);
  } else {
    updateIdxBar();
    renderMore(head, body);
  }
}

const PIN_IC = '<svg class="pin-ic" width="14" height="14" viewBox="0 0 24 24" role="img" aria-label="맨 위 고정"><path d="M15 3l6 6-3 1-3.5 3.5L14 18l-2 2-3.5-3.5L4 21l-1-1 4.5-4.5L4 12l2-2 4.5-.5L14 6z" fill="currentColor"/></svg>';
function chatRowHtml(r) {
  return `<button class="row chat" data-act="open-room" data-id="${esc(r.room_id)}">${roomAv(r)}
    <div class="meta"><div class="title-line">${r.is_group && !r.is_notice ? '<span class="tag-group">단체</span>' : ''}<span class="name">${esc(roomName(r, r.members || []))}</span>${r.is_notice ? PIN_IC : ''}${r.is_group && !r.is_notice ? `<span class="cnt">${r.member_count}</span>` : ''}${isMuted(r.room_id) ? `<span class="mute-ic" aria-label="알림 꺼짐">${ic('belloff', 15)}</span>` : ''}</div>
    <div class="desc">${esc(previewText(r.last_message))}</div></div>
    <div class="side"><span class="time">${esc(fmtListTime(r.last_message_at))}</span>${r.unread ? `<span class="badge ${isMuted(r.room_id) ? 'muted' : ''}">${badgeTxt(r.unread)}</span>` : ''}</div></button>`;
}

function notifSub(on) {
  if (on && IS_PC) return S.pushOn ? '새 메시지가 오면 컴퓨터 화면 오른쪽 아래에 알려 드려요' : '끼리톡 창이 켜져 있으면(내려 둬도) 화면 오른쪽 아래에 알려 드려요';   // v1.47
  if (on) return '새 메시지·친구 소식을 알려 드려요';
  if (IN_APP) {   // v1.35
    if (!PN()) return APP_UPDATE_NEEDED;
    if (appNotifBlocked() && !notifOffPref()) return '휴대폰 설정에서 끼리톡 알림이 꺼져 있어요 · 눌러서 켜는 방법 보기';
    return '꺼져 있어요. 켜면 새 메시지를 알려 드려요';
  }
  if (!('Notification' in window)) return '이 화면에서는 쓸 수 없어요 · 눌러서 방법 보기';
  if (Notification.permission === 'denied' && !notifOffPref()) return IS_PC ? '브라우저 설정에서 알림이 막혀 있어요 · 눌러서 푸는 방법 보기' : '휴대폰(브라우저) 설정에서 알림이 막혀 있어요 · 눌러서 푸는 방법 보기';
  return IS_PC ? '꺼져 있어요. 켜면 새 메시지를 화면 오른쪽 아래에 알려 드려요' : '꺼져 있어요. 켜면 새 메시지를 알려 드려요';
}
// v1.47: 기기 전용 메뉴 — PC에서는 PC 전용만, 휴대폰에서는 휴대폰 전용만 보임
function deviceCardHtml() {
  const chev = ic('chev', 18, 'color:#A3ABB6;flex:none');
  const rows = [];
  if (IS_PC) {
    rows.push(`<button class="item" data-act="privacy"><span class="tile lav">${ic('shield', 19)}</span><span class="label">화면 가리기<span class="sub">${privacyOn() ? `켜짐 · 흐림 정도 ${privLevel()}` : '꺼짐 · 회사 PC에서 옆 사람이 못 보게'}</span></span>${chev}</button>`);   // v1.52
    if (api.verifyPassword) rows.push(`<button class="item" data-act="auto-lock"><span class="tile mint">${ic('lock', 19)}</span><span class="label">자동 잠금<span class="sub">${esc(lockSub())}</span></span>${chev}</button>`);
    if (!isStandalone()) rows.push(`<button class="item" data-act="install"><span class="tile mint">${ic('install', 19)}</span><span class="label">PC에 설치<span class="sub">바탕화면·작업 표시줄에 ${esc(APP)} 아이콘을 만들어요</span></span>${chev}</button>`);
    return rows.length ? `<div class="card" id="devCard" data-dev="pc"><div class="card-head">PC 전용</div>${rows.join('')}</div>` : '';
  }
  if (!IN_APP && !isStandalone()) rows.push(`<button class="item" data-act="install"><span class="tile mint">${ic('install', 19)}</span><span class="label">홈 화면에 설치<span class="sub">앱처럼 바로 열고 알림도 받을 수 있어요</span></span>${chev}</button>`);
  return rows.length ? `<div class="card" id="devCard" data-dev="phone"><div class="card-head">휴대폰 전용</div>${rows.join('')}</div>` : '';
}
function renderMore(head, body) {
  head.innerHTML = '<h1>더보기</h1>';
  const me = S.me;
  const nb = S.notifBusy;
  const on = nb ? nb.on : notifOn();
  body.innerHTML = `<div class="more-body">
    ${recoveryNudgeHtml()}
    <div class="card prof-card">${hasPhoto(me) ? `<button class="pav-zoom" data-act="my-photo" aria-label="내 프로필 사진 크게 보기">${av(me, 64)}</button>` : av(me, 64)}
      <div class="meta"><div class="name">${esc(me.display_name)}</div><div class="desc">${esc(me.status_message || '상태메시지가 없어요')}</div></div>
      <button class="edit-btn" data-act="edit-profile">${ic('pencil', 16)}편집</button></div>
    <div class="card">
      <div class="card-head">친구 추가</div>
      <button class="item" data-act="invite"><span class="tile lav">${ic('share', 19)}</span><span class="label">친구 초대 링크·QR<span class="sub">링크·QR만 보내면 바로 서로 친구가 돼요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="add-friend"><span class="tile sky">${ic('search', 19)}</span><span class="label">아이디·휴대폰 번호로 찾기</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
    </div>
    <div class="card">
      <div class="item" style="padding-right:8px"><span class="tile sky">${ic('user', 19)}</span><span class="label">내 아이디</span><span class="val">@${esc(me.username)}</span>
        <button class="ibtn" data-act="copy-id" aria-label="아이디 복사" style="border-radius:12px;color:var(--ink3)">${ic('copy', 18)}</button></div>
      <button class="item" data-act="phone"><span class="tile sky">${ic('phone', 19)}</span><span class="label">휴대폰 번호</span><span class="val" id="phoneVal">${S.phone === undefined ? '' : S.phone ? esc(maskPhone(S.phone.phone)) : '등록하기'}</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="change-password"><span class="tile lav">${ic('lock', 19)}</span><span class="label">비밀번호 변경</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      ${api.createRecoveryCode && !dbOutdated() ? `<button class="item" data-act="recovery-code"><span class="tile mint">${ic('key', 19)}</span><span class="label">비밀번호 복구 코드<span class="sub">${S.sec ? (S.sec.recovery ? `${esc(fmtDate(S.sec.recovery_at))}에 만들었어요` : '비밀번호를 잊었을 때 혼자 바로 찾을 수 있어요') : '비밀번호를 잊었을 때 혼자 바로 찾을 수 있어요'}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>` : ''}
      <div class="item tap" data-act="notif-row"><span class="tile peach">${ic('bell', 19)}</span><span class="label">알림<span class="sub">${nb ? esc(nb.text) : notifSub(on)}</span></span>
        <button class="switch ${on ? 'on' : ''}${nb ? ' busy' : ''}" data-act="notif" role="switch" aria-checked="${on}" aria-busy="${nb ? 'true' : 'false'}" aria-label="새 메시지 알림"></button></div>
      <button class="item" data-act="notif-sound"><span class="tile lemon">${ic('bell', 19)}</span><span class="label">알림 소리<span class="sub">${esc(soundLabel(soundPref()))}${IS_PC ? ' · 끼리톡 창을 켜 두었을 때 울려요' : `${vibratePref() && 'vibrate' in navigator ? ' · 진동' : ''} · 휴대폰 알림음 바꾸기`}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      ${api.setPushPrefs && !dbOutdated() && (IN_APP ? appPushReady() : push.supported()) ? `<button class="item" data-act="notif-display"><span class="tile sky">${ic('chat', 19)}</span><span class="label">알림 표시<span class="sub">${esc(dispSub())}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>` : ''}
      ${api.sendTestPush && !dbOutdated() && (!IN_APP || appPushReady()) ? `<button class="item" data-act="notif-test"><span class="tile mint">${ic('send', 19)}</span><span class="label">알림 테스트<span class="sub">이 ${IS_PC ? '컴퓨터로' : '휴대폰으로'} 알림이 오는지 확인해요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>` : ''}
    </div>
    <div class="card">
      <div class="card-head">화면</div>
      <button class="item" data-act="fsize"><span class="tile lav">${ic('search', 19)}</span><span class="label">글자 크기<span class="sub">${esc((FSIZES.find((x) => x[0] === fsizePref()) || FSIZE_M)[1])}${fsizePref() === 'm' ? ' (기본)' : ''}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="font"><span class="tile lav">${ic('pencil', 19)}</span><span class="label">글씨체<span class="sub">${fontPref() === 'system' ? `${DEV_WORD} 글씨체` : '기본'}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="deco"><span class="tile sky">${ic('gift', 19)}</span><span class="label">채팅방 꾸미기<span class="sub">${esc(decoSub())}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
    </div>
    ${deviceCardHtml()}
    <div class="card">
      <div class="card-head">고객 지원</div>
      <button class="item" data-act="blocks"><span class="tile pink">${ic('userx', 19)}</span><span class="label">차단한 사용자</span><span class="val">${S.blocks.size ? `${S.blocks.size}명` : ''}</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="my-inquiries"><span class="tile sky">${ic('mail', 19)}</span><span class="label">1:1 문의<span class="sub">궁금한 점·불편한 점을 운영팀에 물어봐요</span></span><span id="inqBadge">${inqBadgeHtml()}</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <a class="item" href="./terms.html" target="_blank" rel="noopener"><span class="tile lav">${ic('doc', 19)}</span><span class="label">이용약관</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</a>
      <a class="item" href="./privacy.html" target="_blank" rel="noopener"><span class="tile lav">${ic('lock', 19)}</span><span class="label"><b>개인정보처리방침</b></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</a>
      <a class="item" href="./licenses.html" target="_blank" rel="noopener"><span class="tile lav">${ic('book', 19)}</span><span class="label">오픈소스 라이선스</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</a>
    </div>
    ${me.is_admin ? `<button class="card item" data-act="open-admin"><span class="tile lemon">${ic('shield', 19)}</span><span class="label">관리자</span><span id="adminTodo" class="todo-chips">${adminTodoChips()}</span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>` : ''}
    <button class="card item danger" data-act="logout"><span class="tile pink">${ic('logout', 19)}</span><span class="label">로그아웃</span></button>
    <button class="withdraw-link" data-act="withdraw">회원 탈퇴</button>
    <div class="version">${esc(APP)} 버전 ${VERSION}</div>
  </div>`;

  if (S.phone === undefined) {
    loadPhone().then(() => {
      const v = $('#phoneVal');
      if (v) v.textContent = S.phone ? maskPhone(S.phone.phone) : '등록하기';
    });
  }
  if (me.is_admin && api.adminSettings) {
    refreshAdminBadges();
  }
}

function showEditProfile() {
  const me = S.me;
  openSheet({
    title: '프로필 편집',
    body: `<div style="display:flex;justify-content:center;padding:4px 0 20px"><div class="edit-av" id="editAv">${av(me, 96)}
        <button class="cam-btn" data-x="photo" aria-label="프로필 사진 변경">${ic('camera', 18)}</button></div></div>
      <input type="file" id="avatarInput" accept="image/*" hidden>
      <div style="text-align:center;margin:-10px 0 14px"><button class="link-btn" data-x="avdel" hidden>사진 삭제</button></div>
      <div class="auth-fields">
        <div class="field" data-field="pfName"><label for="pfName">이름</label><input class="input" id="pfName" maxlength="20" value="${esc(me.display_name)}"><div class="field-err" id="err-pfName"></div></div>
        <div class="field"><label for="pfStatus">상태메시지</label><input class="input" id="pfStatus" maxlength="60" value="${esc(me.status_message || '')}" placeholder="상태메시지를 입력하세요"><div class="counter" id="stCount">${(me.status_message || '').length}/60</div></div>
      </div>
      <button class="btn" data-x="save" style="margin-top:12px">저장</button>`,
    onMount(sheet, close) {
      const st = $('#pfStatus', sheet);
      st.oninput = () => { $('#stCount', sheet).textContent = `${st.value.length}/60`; };
      $('#pfName', sheet).oninput = () => setFieldErr(sheet, 'pfName', '');
      $('[data-x=photo]', sheet).onclick = () => $('#avatarInput', sheet).click();
      $('#avatarInput', sheet).onchange = async (e) => {
        const file = e.target.files[0]; e.target.value = '';
        if (!file) return;
        try {
          toast('프로필 사진을 올리는 중이에요');
          const blob = await resizeImage(file, 400, true);
          const url = await api.uploadAvatar(blob);
          S.me = await api.updateProfile({ avatar_url: url });
          cacheProfile(S.me);
          $('#editAv', sheet).firstElementChild.outerHTML = av(S.me, 96);
          syncAvDel();
          renderMain(); toast('프로필 사진을 바꿨어요');
          if (api.cleanupAvatars) api.cleanupAvatars(url);   // v1.17: 예전 사진 파일 지우기
        } catch (ex) { showErr(ex); }
      };
      // v1.17: 프로필 사진 삭제
      const syncAvDel = () => { const d = $('[data-x=avdel]', sheet); if (d) d.hidden = !S.me.avatar_url; };
      syncAvDel();
      $('[data-x=avdel]', sheet).onclick = async (e) => {
        e.stopPropagation();
        if (!(await ask('프로필 사진을 삭제할까요?', '기본 프로필로 바뀌고 사진 파일도 지워져요.', '삭제', true))) return;
        try {
          S.me = await api.updateProfile({ avatar_url: null });
          cacheProfile(S.me);
          $('#editAv', sheet).firstElementChild.outerHTML = av(S.me, 96);
          syncAvDel(); renderMain(); toast('프로필 사진을 삭제했어요');
          if (api.cleanupAvatars) api.cleanupAvatars(null);
        } catch (ex) { showErr(ex); }
      };
      $('[data-x=save]', sheet).onclick = async (e) => {
        e.stopPropagation();
        const name = $('#pfName', sheet).value.trim();
        if (!name) { setFieldErr(sheet, 'pfName', '이름을 입력해 주세요'); return; }
        const btn = e.currentTarget; btn.disabled = true;
        try {
          S.me = await api.updateProfile({ display_name: name, status_message: st.value.trim() });
          cacheProfile(S.me); close(); renderMain(); toast('프로필을 저장했어요');
        } catch (ex) { btn.disabled = false; showErr(ex); }
      };
    },
  });
}

const isStandalone = () => IN_APP || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://');
function showInstall() {
  const standalone = isStandalone();
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const steps = IS_PC   // v1.47: PC
    ? [['주소창 오른쪽 끝의 설치 아이콘(모니터 모양) 누르기', '', ''], ['‘설치’ 누르기', '', ''], ['아이콘이 안 보이면: 오른쪽 위 ⋮ → 전송, 저장, 공유 → ‘페이지를 앱으로 설치’', '', '']]
    : ios
      ? [['Safari 아래쪽 공유 버튼 누르기', 'share', '#2C6FD6'], ['‘홈 화면에 추가’ 고르기', 'addsq', '#4A5463'], ['오른쪽 위 ‘추가’ 누르기', '', '']]
      : [['크롬 오른쪽 위 메뉴(⋮) 누르기', '', ''], ['‘앱 설치’ 또는 ‘홈 화면에 추가’ 고르기', 'addsq', '#4A5463'], ['‘설치’ 누르기', '', '']];
  openSheet({
    title: IS_PC ? 'PC에 설치' : '홈 화면에 설치',
    body: `<div style="display:flex;align-items:center;gap:14px;padding:4px 0 16px">${ic('appicon', 64, 'flex:none')}
        <div style="font-size:calc(14px * var(--fs, 1));color:var(--ink2);line-height:1.6">${IS_PC ? (standalone ? '이미 이 컴퓨터에 설치되어 있어요.' : 'PC에 설치하면 바탕화면·작업 표시줄 아이콘으로 바로 열고, 대화방을 작은 창으로 띄워 쓸 수 있어요.') : standalone ? '이미 홈 화면에 설치되어 있어요.' : '홈 화면에 설치하면 앱처럼 바로 열고, 새 메시지 알림도 받을 수 있어요.'}</div></div>
      ${standalone ? '' : S.installEvt ? '' : `<div class="btn-col">${steps.map(([t, i, c], n) => `<div class="step"><span class="num">${n + 1}</span><span class="tx">${t}</span>${i ? ic(i, 22, `color:${c}`) : ''}</div>`).join('')}</div>`}
      <button class="btn" data-x="ok" style="margin-top:16px">${!standalone && S.installEvt ? '설치하기' : '확인했어요'}</button>`,
    onMount(sheet, close) {
      $('[data-x=ok]', sheet).onclick = async () => {
        close();
        if (!standalone && S.installEvt) {
          S.installEvt.prompt();
          try { await S.installEvt.userChoice; } catch { /* 무시 */ }
          S.installEvt = null;
        }
      };
    },
  });
}

// ---------------------------------------------------------------------
// 채팅방
// ---------------------------------------------------------------------
async function openRoom(id) {
  closeAllSheets();
  const token = ++S.roomToken;
  S.room = { id, info: null, members: [], msgs: [], hasMore: true, loadingOlder: false, atBottom: true, reacts: new Map(), refs: new Map(), replyTo: null };
  const el = $('#room');
  el.hidden = false;
  el.innerHTML = `
    <div class="bar">${WIN_ROOM ? `<button class="ibtn" data-act="room-back" aria-label="창 닫기">${ic('x', 22)}</button>` : `<button class="ibtn" data-act="room-back" aria-label="뒤로">${ic('back', 24)}</button>`}
      <div class="ttl" id="roomTitle"></div>
      ${IS_PC ? `<button class="ibtn" data-act="priv-pop" aria-label="화면 가리기 흐림 정도">${ic('shield', 21)}</button>` : ''}
      <button class="ibtn" data-act="room-mute" id="roomMuteBtn" aria-label="이 방 알림 끄기" hidden>${ic('bell', 22)}</button>
      <button class="ibtn" data-act="room-menu" id="roomMenuBtn" aria-label="채팅방 메뉴" hidden>${ic('menu', 24)}</button></div>
    <div class="safety-bar" id="safetyBar" role="note" hidden></div>
    <div class="msgs-wrap"><div class="msgs" id="msgs"><div class="spinner"></div></div>
      <button class="new-pill" id="newPill" data-act="to-bottom" hidden>새 메시지${ic('down', 16)}</button>
      <div class="stk-preview" id="stkPreview" hidden></div>
      <button class="down-btn" id="downBtn" data-act="to-bottom" aria-label="맨 아래로" hidden>${ic('down', 22)}</button></div>
    <div class="composer" id="composer">
      <div class="crow">
        <button class="photo-btn" data-act="attach" aria-label="사진·파일·연락처 보내기">${ic('plus', 24)}</button>
        <div class="ta-wrap"><textarea id="msgInput" rows="1" maxlength="2000" placeholder="메시지를 입력하세요" aria-label="메시지 입력"></textarea>
          <button class="emo-btn" data-act="stickers" id="emoBtn" aria-label="이모티콘" aria-expanded="false">${ic('smile', 24)}</button></div>
        <button class="send-btn" id="sendBtn" data-act="send" disabled aria-label="보내기">${ic('send', 22)}</button>
      </div>
      <div class="sticker-panel" id="stickerPanel" hidden></div>
      <input type="file" id="photoInput" accept="image/*" multiple hidden>
      <input type="file" id="cameraInput" accept="image/*" capture="environment" hidden>
      <input type="file" id="fileInput" multiple hidden>
    </div>`;
  wireComposer();
  applyRoomDeco();   // v1.63: 기념일 배경·눈비

  try {
    const listed = S.rooms.find((x) => x.room_id === id);   // v1.40: 공지방이면 지운 공지는 빼고 받음
    const [info, members, msgs] = await Promise.all([api.getRoom(id), api.getMembers(id), api.getMessages(id, null, !!(listed && listed.is_notice))]);
    if (token !== S.roomToken) return;
    if (!info) { toast('대화방을 찾을 수 없어요', { error: true }); closeRoom(); afterBack(() => location.replace('#/chats')); return; }
    S.room.info = info;
    if (info.is_notice) { setupNoticeComposer(); $('#roomMuteBtn').hidden = false; } else $('#roomMenuBtn').hidden = false;
    setMembers(members);
    // v1.27: 불러오는 사이 실시간으로 도착한 메시지가 사라지지 않게 합침
    const got = new Set(msgs.map((m) => m.id));
    const early = S.room.msgs.filter((m) => !got.has(m.id));
    S.room.msgs = early.length ? msgs.concat(early.filter((m) => isNum(m.id))).sort((a, b) => a.id - b.id).concat(early.filter((m) => !isNum(m.id))) : msgs;
    S.room.syncedId = msgs.reduce((a, m) => (isNum(m.id) && m.id > a ? m.id : a), 0);   // v1.19: 서버에서 직접 받아 온 마지막 번호
    S.room.hasMore = msgs.length >= 50;
    msgs.slice(-5).forEach((m) => { if (m.kind === 'sticker') markAnim(m); });
    renderRoomHeader();
    updateSafetyBar();
    renderMsgs();
    scrollBottom();
    markReadSoon();
    watchReads();
    if (msgs.length) loadReactions(S.room, msgs[0].id);
    fillNoticeSoon(S.room);   // v1.40
  } catch (e) {
    if (token !== S.roomToken) return;
    $('#msgs').innerHTML = `<div class="empty-state"><b>불러오지 못했어요</b><p>${esc(e.message || '')}</p></div>`;
  }
}

function setupNoticeComposer() {
  const comp = $('#composer');
  if (!comp) return;
  if (S.me.is_admin) {
    $('[data-act=attach]', comp).hidden = true;
    $('[data-act=stickers]', comp).hidden = true;
    $('#msgInput').placeholder = '모든 회원에게 보낼 공지를 입력하세요';
    comp.insertAdjacentHTML('afterbegin', `<div class="hint-line">${ic('mega', 14)}관리자 공지 작성 · 모든 회원에게 알림으로 전달돼요</div><div class="hint-line warn">${ic('alert', 14)}서비스 안내만 보내 주세요. 광고·홍보·이벤트는 보낼 수 없어요(수신 동의 없는 광고 알림은 법으로 금지)</div>`);
  } else {
    comp.outerHTML = `<div class="notice-bar">${ic('lock', 18)}공지사항은 관리자만 작성할 수 있어요</div>`;
  }
}

function closeRoom() {
  closePrivPop();   // v1.57
  stopFx(); DECO.token++;   // v1.63
  S.roomToken++;
  if (S.room) stopWatchReads(S.room);
  if (S.room && S.room.ro) { S.room.ro.disconnect(); S.room.ro = null; }
  S.room = null;
  const el = $('#room');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  closeAllSheets();
}

function setMembers(rows) {
  S.room.members = rows.map((r) => {
    if (r.profiles) cacheProfile(r.profiles);
    return { id: r.user_id, last_read_id: r.last_read_id };
  });
}
const roomOthers = () => S.room.members.filter((m) => m.id !== S.uid).map((m) => profileOf(m.id) || { id: m.id, display_name: '(알 수 없음)' });

function renderRoomHeader() {
  const info = S.room.info;
  const name = roomName(info, roomOthers());
  if (WIN_ROOM) refreshTitle();   // v1.46: PC 대화방 창 제목(작업 표시줄)
  $('#roomTitle').innerHTML = `${info.is_notice ? `<span class="mega-dot">${ic('mega', 16)}</span>` : ''}<span class="t">${esc(name)}</span>${info.is_group && !info.is_notice ? `<span class="c">${S.room.members.length}</span>` : ''}${isMuted(S.room.id) ? `<span class="mute-ic" aria-label="알림 꺼짐">${ic('belloff', 16)}</span>` : ''}`;
  const mb = $('#roomMuteBtn');
  if (mb) { const m = isMuted(S.room.id); mb.innerHTML = ic(m ? 'belloff' : 'bell', 22); mb.setAttribute('aria-label', m ? '이 방 알림 켜기' : '이 방 알림 끄기'); mb.classList.toggle('off', m); }
}

// v1.27: 새로 시작한(14일 안) 1:1 대화나 서로 친구가 아닌 사람과의 대화 — 사칭·사기(돈·인증번호 요구) 주의 안내
//   (휴대폰 번호는 문자 인증을 하지 않아 다른 사람이 가족·지인 번호로 가입했을 수 있음. 방마다 닫으면 다시 안 보임)
const SAFE_KEY = 'kkiri-safe-ok';
function safeDismissed(id) { try { return JSON.parse(localStorage.getItem(SAFE_KEY) || '[]').includes(id); } catch { return false; } }
function dismissSafety(id) {
  try { const a = JSON.parse(localStorage.getItem(SAFE_KEY) || '[]').filter((x) => x !== id); a.push(id); localStorage.setItem(SAFE_KEY, JSON.stringify(a.slice(-300))); } catch { /* 저장 안 됨 */ }
}
function updateSafetyBar() {
  const el = $('#safetyBar'); const R = S.room;
  if (!el || !R || !R.info) return;
  let show = false; let notFriend = false;
  if (!R.info.is_group && !R.info.is_notice && !safeDismissed(R.id)) {
    const other = roomOthers()[0];
    const f = other && S.friends.find((x) => x.id === other.id);
    notFriend = !!other && !(f && f.mutual);
    const fresh = !R.info.created_at || Date.now() - Date.parse(R.info.created_at) < 14 * 864e5;
    show = !!other && (notFriend || fresh);
  }
  el.hidden = !show;
  el.innerHTML = show ? `${ic('shield', 18, 'flex:none')}<div class="tx"><b>${notFriend ? '서로 친구가 아닌 사람과의 대화예요' : '새로 시작한 대화예요. 아는 사람이 맞나요?'}</b><span>가족·지인인 척하며 돈·상품권·인증번호를 요구하거나 링크·앱 설치를 권하면 사기일 수 있어요. 의심되면 전화로 확인하고, 프로필을 눌러 차단·신고하세요.</span></div><button class="x" data-act="safety-ok" aria-label="안내 닫기">${ic('x', 16)}</button>` : '';
}

const isNoticeRoom = () => !!(S.room && S.room.info && S.room.info.is_notice);
function unreadCount(m) {
  if (!isNum(m.id) || isNoticeRoom() || m.kind === 'deleted') return 0;
  // v1.19: 나는 세지 않음 (보고 있으니 읽은 것 — 내 읽음 신호는 서버가 나에게 다시 보내지 않음)
  return S.room.members.filter((mb) => mb.id !== S.uid && mb.last_read_id < m.id).length;
}

function sameGroup(a, b) {
  return a && b && a.kind !== 'system' && b.kind !== 'system' && a.sender_id === b.sender_id && minuteKey(a.created_at) === minuteKey(b.created_at);
}

function noticeText(text) {
  const lines = String(text).split('\n');
  if (lines.length > 1 && lines[0].trim() && lines[0].length <= 40) {
    return `<div class="ntitle">${esc(lines[0])}</div>${linkify(lines.slice(1).join('\n').replace(/^\n+/, ''))}`;
  }
  return linkify(text);
}

function msgHtml(m, prev, next) {
  let out = '';
  if (!prev || dayKey(prev.created_at) !== dayKey(m.created_at)) out += `<div class="date-sep"><span>${fmtDate(m.created_at)}</span></div>`;
  if (m.kind === 'system') return out + `<div class="sys"><span>${esc(m.content)}</span></div>`;

  const notice = isNoticeRoom();
  const mine = m.sender_id === S.uid && !notice;
  const first = notice || !sameGroup(prev, m) || (prev && dayKey(prev.created_at) !== dayKey(m.created_at));
  const p = profileOf(m.sender_id);
  const hidden = !notice && !mine && m.kind !== 'deleted' && isBlocked(m.sender_id);   // v1.17: 차단한 사람의 메시지는 가림
  const gone = !hidden && mediaExpired(m);   // v1.19: 보관 기간이 지난 사진·파일
  const content = hidden ? `<div class="bubble deleted blocked">${ic('userx', 15, 'flex:none')}차단한 사용자의 메시지예요</div>`
    : gone ? expiredBubble(m)
    : m.kind === 'image'
    ? `<button class="bubble photo" data-act="view-img" data-id="${esc(m.id)}" aria-label="사진 크게 보기"><img alt="사진" loading="lazy" decoding="async" ${m.localUrl ? `src="${esc(m.localUrl)}"` : ''} data-path="${esc(m.content)}"></button>`
    : m.kind === 'deleted' ? `<div class="bubble deleted">${ic('ban', 15, 'flex:none')}삭제된 메시지예요</div>`
    : m.kind === 'sticker' ? `<button class="bubble sticker" data-act="replay-sticker" data-id="${esc(m.id)}" aria-label="이모티콘 다시 움직이기">${stkHtml(m.content, 120)}</button>`
    : m.kind === 'file' ? fileBubble(m)
    : m.kind === 'contact' ? contactBubble(m)
      : `<div class="bubble">${m.reply_to && !notice ? quoteHtml(m) : ''}${notice ? noticeText(m.content) : linkify(m.content)}</div>`;
  const showMeta = !m.pending && !m.failed;
  const metaCol = showMeta ? `<div class="meta-col"><span class="unread" data-unread="${esc(m.id)}"></span>${m.edited_at && m.kind === 'text' && !notice ? '<span class="edited">수정됨</span>' : ''}<span class="tm">${fmtTime(m.created_at)}</span></div>` : '';
  const cls = `msg ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${m.pending ? 'pending' : ''} ${m.failed ? 'failed' : ''}`;

  if (mine) {
    const state = m.pending ? '<span class="spin-sm" aria-label="전송 중"></span>'
      : m.failed ? `<button class="retry-btn" data-act="retry" data-id="${esc(m.id)}" aria-label="다시 보내기">${ic('retry', 14)}다시 보내기</button>` : '';
    return out + `<div class="${cls}"><div class="line">${state}${metaCol}${content}</div></div>${isNum(m.id) ? reactsHtml(m, true) : ''}`;
  }
  const head = first
    ? (notice ? `<div class="mega-av">${ic('mega', 20)}</div>` : `<button data-act="profile" data-id="${esc(m.sender_id || '')}" aria-label="프로필">${av(p || { id: m.sender_id, display_name: '?' }, 40)}</button>`)
    : '';
  const senderName = notice ? `${APP} 운영팀` : (p ? p.display_name : '(알 수 없음)');
  return out + `<div class="${cls}"><div class="avs">${head}</div>
    <div class="col">${first ? `<div class="sender">${esc(senderName)}</div>` : ''}<div class="line">${content}${metaCol}</div></div></div>${isNum(m.id) ? reactsHtml(m, false) : ''}`;
}

function renderMsgs() {
  const box = $('#msgs'); if (!box || !S.room) return;
  // v1.40: 공지방에서 지운 공지는 '삭제된 메시지예요' 없이 사라짐
  const ms = isNoticeRoom() ? S.room.msgs.filter((m) => m.kind !== 'deleted') : S.room.msgs;
  if (!ms.length) {
    box.innerHTML = isNoticeRoom()
      ? (S.room.hasMore ? '<div class="load-more">이전 공지를 불러오고 있어요</div>'
        : `<div class="empty-state" style="padding-top:22%"><div class="es-icon lav">${ic('mega', 64)}</div><b>아직 공지가 없어요</b><p>새 공지가 올라오면 여기에 보여 드릴게요.</p></div>`)
      : `<div class="empty-state" style="padding-top:22%"><div class="es-icon lav">${ic('logo', 64)}</div><b>대화를 시작해 보세요</b><p>첫 메시지를 보내면 상대방 채팅 목록에 나타나요.</p></div>`;
    return;
  }
  S.room.byId = new Map(ms.map((m) => [String(m.id), m]));
  const items = S.room.hasMore ? [['more', '<div class="load-more">위로 올리면 이전 대화를 불러와요</div>']] : [];
  const notLast = new Set();
  for (let i = 0; i < ms.length; i++) {
    items.push([String(ms[i].id), msgHtml(ms[i], ms[i - 1], ms[i + 1])]);
    if (!isNoticeRoom() && sameGroup(ms[i], ms[i + 1])) notLast.add(String(ms[i].id));
  }
  const created = patchList(box, items);
  // 새로 그린 이모티콘 중 방금 온 것만 움직이게
  if (created.length) {
    const byId = new Map(ms.map((m) => [String(m.id), m]));
    created.forEach((el) => { const m = byId.get(el.dataset.k); if (m && m.anim) { const b = el.querySelector('.bubble.sticker'); if (b) { b.classList.add('play'); istPlay(b, 3); } } });
  }
  // 같은 사람이 같은 분에 이어 보내면 시간은 마지막 메시지에만 (표시만 바꿔서 다시 그리지 않음)
  for (const el of box.children) el.classList.toggle('nolast', notLast.has(el.dataset.k));
  updateReadCounts();   // 읽음 숫자는 그린 뒤 따로 채움 → 누가 읽어도 메시지를 다시 그리지 않음
  hydrateImages();
  hydrateFiles();
}

// 바뀐 메시지만 다시 그리기 (전체를 새로 그리면 메시지가 많을 때 화면이 버벅여요)
function patchList(box, items, cls = 'mw') {
  if (box.firstElementChild && (!box.firstElementChild.dataset.k || !box.firstElementChild.classList.contains(cls))) box.textContent = '';
  const old = new Map(); const created = [];
  for (const el of box.children) old.set(el.dataset.k, el);
  let cursor = box.firstElementChild;
  for (const [k, html] of items) {
    let el = old.get(k);
    if (el) old.delete(k);
    if (!el || el._h !== html) {
      const nel = document.createElement('div');
      nel.className = cls; nel.dataset.k = k; nel.innerHTML = html; nel._h = html;
      if (el) { if (cursor === el) cursor = nel; el.replaceWith(nel); }
      el = nel; created.push(nel);
    }
    if (el === cursor) cursor = cursor.nextElementSibling;
    else box.insertBefore(el, cursor);
  }
  old.forEach((el) => el.remove());
  return created;
}

function updateReadCounts() {
  if (!S.room) return;
  const byId = new Map(S.room.msgs.map((m) => [String(m.id), m]));
  $$('#msgs [data-unread]').forEach((el) => {
    const m = byId.get(el.dataset.unread);
    if (m) { const n = unreadCount(m); el.textContent = n || ''; }
  });
}

// v1.27: 사진 주소를 기기에 5시간 기억 → 앱을 다시 열어도 같은 주소라 휴대폰에 저장된 사진을 다시 받지 않음 (데이터 절약)
//        로그아웃하면 지움
const IMG_TTL = 5 * 3600 * 1000;
const imgCacheKey = () => 'kkiri-img-' + S.uid;
function loadImgCache() {
  try {
    const o = JSON.parse(localStorage.getItem(imgCacheKey()) || '{}'); const now = Date.now();
    for (const [p, v] of Object.entries(o)) if (v && typeof v.u === 'string' && /^https:/.test(v.u) && now - v.t < IMG_TTL) S.imgUrls.set(p, { url: v.u, t: v.t });
  } catch { /* 저장 안 됨 */ }
}
let imgSaveT = null;
function saveImgCacheSoon() {
  clearTimeout(imgSaveT);
  const key = imgCacheKey();
  imgSaveT = setTimeout(() => {
    if (!S.uid || key !== imgCacheKey()) return;
    try {
      const now = Date.now();
      const ents = [...S.imgUrls.entries()].filter(([, v]) => /^https:/.test(v.url) && now - v.t < IMG_TTL).slice(-400);
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(ents.map(([p, v]) => [p, { u: v.url, t: v.t }]))));
    } catch { /* 저장 공간 없음 */ }
  }, 1500);
}
function clearImgCache() {
  try { Object.keys(localStorage).filter((k) => k.startsWith('kkiri-img-')).forEach((k) => localStorage.removeItem(k)); } catch { /* 없음 */ }
}

async function hydrateImages() {
  const imgs = $$('#msgs img[data-path]').filter((i) => !i.getAttribute('src'));
  if (!imgs.length) return;
  const now = Date.now();
  const need = [...new Set(imgs.map((i) => i.dataset.path))].filter((p) => {
    const c = S.imgUrls.get(p); return !c || now - c.t > 5 * 3600 * 1000;
  });
  if (need.length) {
    try {
      const urls = await api.imageUrls(need);
      for (const [p, u] of Object.entries(urls)) S.imgUrls.set(p, { url: u, t: now });
      saveImgCacheSoon();
    } catch (e) { console.warn(e); }
  }
  imgs.forEach((img) => { const c = S.imgUrls.get(img.dataset.path); if (c && img.isConnected) img.src = c.url; });
}

function scrollBottom() {
  const box = $('#msgs'); if (!box) return;
  box.scrollTop = box.scrollHeight;
  if (S.room) S.room.atBottom = true;
  const pill = $('#newPill'); if (pill) pill.hidden = true;
  const db = $('#downBtn'); if (db) db.hidden = true;
}
// v1.45: 위로 많이 올려 보고 있으면 오른쪽 아래에 '맨 아래로' 버튼 (새 메시지 알림이 떠 있을 땐 그것만)
function updateDownBtn() {
  const box = $('#msgs'); const db = $('#downBtn'); if (!box || !db) return;
  const far = box.scrollHeight - box.scrollTop - box.clientHeight > Math.max(300, box.clientHeight * 0.6);
  const pill = $('#newPill');
  db.hidden = !far || !!(pill && !pill.hidden);
}

function addMessages(list, { forceBottom = false } = {}) {
  if (!S.room || !list.length) return;
  const wasBottom = S.room.atBottom;
  const have = new Set(S.room.msgs.filter((m) => isNum(m.id)).map((m) => m.id));
  const fresh = list.filter((m) => !have.has(m.id));
  if (!fresh.length) return;
  S.room.lastActivity = Date.now();
  fresh.forEach((m) => { if (m.kind === 'sticker') markAnim(m); });
  let real = S.room.msgs.filter((m) => isNum(m.id)).concat(fresh).sort((a, b) => a.id - b.id);
  // 오래 켜 둔 방은 화면에 남는 메시지를 300개로 줄임 (위로 올리면 다시 불러옴)
  if ((forceBottom || wasBottom) && real.length > 400) { real = real.slice(-300); S.room.hasMore = true; }
  const pending = S.room.msgs.filter((m) => !isNum(m.id));
  S.room.msgs = real.concat(pending);
  if (fresh.some((m) => m.kind === 'system')) refreshMembers();
  else if (S.room.pollReads) refreshReadsSoon();
  S.room.needBottom = S.room.needBottom || forceBottom || wasBottom;
  scheduleMsgs();
}

// 메시지가 몰려 오면 0.12초씩 모아서 한 번에 그림 (한 개씩 그리면 휴대폰이 버벅여요)
function scheduleMsgs() {
  const R = S.room;
  if (!R || R.msgTimer) return;
  R.msgTimer = setTimeout(() => requestAnimationFrame(() => {
    R.msgTimer = 0;
    if (S.room !== R) return;
    renderMsgs();
    if (R.needBottom) scrollBottom();
    else { const pill = $('#newPill'); if (pill) pill.hidden = false; const db = $('#downBtn'); if (db) db.hidden = true; }
    R.needBottom = false;
  }), 120);
}

async function refreshMembers() {  // 입장·퇴장 등으로 참여자가 바뀌었을 때
  if (!S.room) return;
  const id = S.room.id;
  try {
    const [rows, info] = await Promise.all([api.getMembers(id), api.getRoom(id).catch(() => null)]);
    if (!S.room || S.room.id !== id) return;
    if (info) S.room.info = { ...S.room.info, ...info };
    setMembers(rows);
    renderRoomHeader();
    renderMsgs();
  } catch (e) { console.warn(e); }
}

async function loadOlder() {
  const R = S.room;
  if (!R || !R.hasMore || R.loadingOlder) return;
  const firstReal = R.msgs.find((m) => isNum(m.id));
  if (!firstReal) return;
  R.loadingOlder = true;
  try {
    const older = await api.getMessages(R.id, firstReal.id, !!(R.info && R.info.is_notice));
    if (S.room !== R) return;
    R.hasMore = older.length >= 50;
    const box = $('#msgs');
    const prevH = box.scrollHeight; const prevTop = box.scrollTop;
    const have = new Set(R.msgs.map((m) => m.id));
    R.msgs = older.filter((m) => !have.has(m.id)).concat(R.msgs);
    renderMsgs();
    box.scrollTop = box.scrollHeight - prevH + prevTop;
    if (older.length) loadReactions(R, older[0].id);
  } catch (e) { showErr(e); R.fillFail = true; }
  finally { R.loadingOlder = false; }
  fillNoticeSoon(R);
}
// v1.40: 공지방 — 지운 공지 때문에 화면이 비거나 짧아서 위로 올릴 수 없으면, 보이는 공지가 생길 때까지 이전 공지를 이어서 불러옴
function fillNoticeSoon(R) {
  if (!R || S.room !== R || !R.info || !R.info.is_notice || !R.hasMore || R.loadingOlder || R.fillFail) return;
  if ((R.fills = (R.fills || 0) + 1) > 30) return;
  requestAnimationFrame(() => {
    const box = $('#msgs'); if (!box || S.room !== R) return;
    const shown = R.msgs.filter((m) => m.kind !== 'deleted').length;
    if (shown === 0 || box.scrollHeight <= box.clientHeight + 40) loadOlder();
  });
}

let readTimer = null;
function markReadSoon() {
  clearTimeout(readTimer);
  readTimer = setTimeout(async () => {
    if (!S.room || document.hidden || S.locked) return;   // v1.46: 잠겨 있으면 읽음으로 하지 않음
    const id = S.room.id;
    try { await api.markRead(id); } catch (e) { console.warn(e); }
    clearShownNotifs(id);   // v1.32.2: 이 방에서 온 알림은 알림창에서 지움
    const r = S.rooms.find((x) => x.room_id === id);
    if (r && r.unread) { r.unread = 0; updateBadges(); scheduleMain(); }
    winSync({ t: 'read', room: id });   // v1.46: PC — 끼리톡(목록) 창의 안 읽은 숫자도 바로 지움
  }, 600);
}

// ---------- 읽음 표시 ----------
// 작은 방: 서버가 내 개인 채널로 실시간으로 알려 줌 / 큰 방(21명 이상): 5초마다 확인 (실시간 전송량 절약)
function watchReads() {
  const R = S.room; if (!R) return;
  // v1.19: 방 채널(room:<방ID>)은 더 이상 쓰지 않음 — 읽음 신호는 내 개인 채널로만 옴 (실시간 전달량 절약)
  const live = !api.realtimeMode || api.realtimeMode() !== 'broadcast';
  R.pollReads = !live && R.members.length > READ_LIVE_MAX && !(R.info && R.info.is_notice);
  if (R.pollReads) R.pollTimer = setInterval(() => { if (!document.hidden) refreshReads(); }, 5000);
  // v1.16.1: 실시간 읽음 신호가 늦거나 빠져도 '1' 이 남지 않게 — 내 메시지를 아직 안 읽은 사람이 있을 때만 확인
  //          (대화 중엔 4초마다, 1분 넘게 조용하면 20초마다)
  R.lastActivity = Date.now();
  //   v1.27: 대화 중엔 10초, 1분 넘게 조용하면 30초마다, 10분 넘게 조용하면 멈춤(다시 대화하면 이어서) — 데이터·서버 요청 절약
  if (!R.pollReads && !(R.info && R.info.is_notice)) {
    let tick = 0;
    R.pendTimer = setInterval(() => {
      tick++;
      if (document.hidden || S.room !== R || !myReadPending(R)) return;
      const idle = Date.now() - R.lastActivity;
      if (idle > 600000) return;
      if (idle > 60000 ? tick % 6 : tick % 2) return;
      refreshReads();
    }, 5000);
  }
}
function myReadPending(R) {
  for (let i = R.msgs.length - 1, n = 0; i >= 0 && n < 30; i--, n++) {
    const m = R.msgs[i];
    if (m.sender_id === S.uid && isNum(m.id) && m.kind !== 'deleted' && m.kind !== 'system' && unreadCount(m) > 0) return true;
  }
  return false;
}
function stopWatchReads(R) {
  if (R.unwatch) { try { R.unwatch(); } catch { /* 무시 */ } R.unwatch = null; }
  clearInterval(R.pollTimer); clearInterval(R.pendTimer); clearTimeout(R.readsSoon);
}
async function refreshReads() {
  const R = S.room; if (!R) return;
  try {
    const rows = await (api.getReads ? api.getReads(R.id) : api.getMembers(R.id));   // v1.27: 읽음 위치만 가볍게
    if (S.room !== R) return;
    if (rows.length !== R.members.length) { refreshMembers(); return; }
    rows.forEach((r) => { if (r.profiles) cacheProfile(r.profiles); const mb = R.members.find((x) => x.id === r.user_id); if (mb) mb.last_read_id = r.last_read_id; });
    updateReadCounts();
  } catch (e) { console.warn(e); }
}
function refreshReadsSoon() {
  const R = S.room; if (!R) return;
  clearTimeout(R.readsSoon);
  R.readsSoon = setTimeout(refreshReads, 2000);
}

// ---------- 채팅 목록 ----------
// 새 메시지가 오면 서버에 다시 묻지 않고 목록을 바로 고침 (모르는 방·입장/퇴장일 때만 다시 불러옴)
function applyToList(m) {
  if (!m || m.kind === 'system') return false;
  const r = S.rooms.find((x) => x.room_id === m.room_id);
  if (!r) return false;
  if (S.listSeen.has(m.id)) return true;
  S.listSeen.add(m.id);
  if (S.listSeen.size > 3000) S.listSeen = new Set([...S.listSeen].slice(-1000));
  r.last_message = KIND_LABEL[m.kind] || String(m.content).slice(0, 100);
  r.last_message_at = m.created_at;
  const viewing = S.room && S.room.id === m.room_id && !document.hidden && !S.locked;
  if (m.sender_id !== S.uid && !viewing) r.unread = (r.unread || 0) + 1;
  S.rooms.sort(roomOrder);
  updateBadges();
  scheduleMain();
  return true;
}
// 메시지가 몰려 와도 목록은 0.2초에 한 번만, 바뀐 줄만 다시 그림
let mainTimer = 0; let mainLast = 0;
// v1.46: 창 제목 — 잠겨 있으면 이름만, PC 대화방 창은 방 이름, 그 밖에는 안 읽은 수
function refreshTitle() {
  if (S.locked) { document.title = APP; return; }
  if (document.documentElement.classList.contains('priv-away')) { document.title = '\u2800'; return; }   // v1.54: 화면 가리기 — 창 제목(작업 표시줄)에도 이름·끼리톡이 안 보이게
  if (WIN_ROOM && S.room && S.room.id === WIN_ROOM && S.room.info) { try { document.title = `${roomName(S.room.info, roomOthers())} - ${APP}`; return; } catch { /* 아래로 */ } }
  const n = S.badgeN || 0;
  document.title = n ? `(${n}) ${APP}` : APP;
}
function scheduleMain() {
  if (mainTimer) return;
  mainTimer = setTimeout(() => requestAnimationFrame(() => {
    mainTimer = 0; mainLast = Date.now();
    if (S.tab === 'chats' && !S.room && $('#main')) renderMain();
  }), Math.max(0, 200 - (Date.now() - mainLast)));
}

// ---------- 이모티콘 움직임 (새로 온 것만 3번 움직이고 멈춤, 누르면 다시) ----------
function markAnim(m) {
  m.anim = true;
  setTimeout(() => { m.anim = false; }, 6000);
}

function wireComposer() {
  const ta = $('#msgInput'); const btn = $('#sendBtn'); const box = $('#msgs');
  const fit = () => { ta.style.height = '22px'; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; btn.disabled = !ta.value.trim() && !(S.room && S.room.pick); };
  ta.addEventListener('input', fit);
  ta.addEventListener('focus', () => {
    if (matchMedia('(pointer: coarse)').matches) toggleStickers(false);
    // v1.18.1: 키보드가 올라온 뒤에도 맨 아래에 있었다면 맨 아래 유지 (화면 크기 변화가 늦게 오는 기기 대비)
    const R = S.room;
    if (R && R.atBottom) [120, 350].forEach((ms) => setTimeout(() => { if (S.room === R && R.atBottom) scrollBottom(); }, ms));
  });
  ta.addEventListener('keydown', (e) => {
    const touch = matchMedia('(pointer: coarse)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !touch && !e.isComposing) { e.preventDefault(); sendComposer(); }
    if (e.key === 'Escape' && S.room && S.room.replyTo) { e.preventDefault(); cancelReply(); }
    if (e.key === 'Escape' && S.room && S.room.editing) { e.preventDefault(); cancelEdit(); }
  });
  // v1.18.1: 대화창 높이가 바뀌면(키보드가 올라오거나 입력창·답장 줄이 커지면) 맨 아래에 있던 경우 맨 아래를 따라감
  let lastH = box.clientHeight;
  if ('ResizeObserver' in window && S.room) {
    const R = S.room;
    if (R.ro) R.ro.disconnect();
    R.ro = new ResizeObserver(() => {
      const h = box.clientHeight;
      if (h === lastH) return;
      lastH = h;
      if (S.room === R && R.atBottom) scrollBottom();
    });
    R.ro.observe(box);
  }
  box.addEventListener('scroll', () => {
    if (!S.room) return;
    if (box.clientHeight !== lastH) return;   // 크기가 바뀌는 중에 생긴 스크롤은 무시 (위 ResizeObserver 가 처리)
    S.room.atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    if (S.room.atBottom) { const p = $('#newPill'); if (p) p.hidden = true; }
    updateDownBtn();
    if (box.scrollTop < 80) loadOlder();
  }, { passive: true });
  box.addEventListener('load', (e) => { if (e.target.tagName === 'IMG' && S.room && S.room.atBottom) box.scrollTop = box.scrollHeight; }, true);
  // 메시지 길게 누르기(휴대폰) / 오른쪽 클릭(PC) → 복사·삭제 메뉴
  let lp = null;
  const msgOf = (el) => { const w = el.closest('.mw'); return w && S.room ? S.room.msgs.find((x) => String(x.id) === w.dataset.k) : null; };
  const cancelLp = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  // 새로 누르기 시작하면 '길게 누른 뒤 클릭 무시' 표시를 지움 (안 그러면 다음 누르기가 먹힘)
  box.addEventListener('pointerdown', () => { if (S.room) S.room.suppressClick = false; }, true);
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;   // v1.53: PC 마우스는 끌어서 글자 선택 · 오른쪽 클릭이 메뉴
    const b = e.target.closest('.bubble'); if (!b || e.button > 0) return;
    const m = msgOf(b); if (!m) return;
    cancelLp();
    lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => { lp = null; S.room.suppressClick = true; try { navigator.vibrate?.(15); } catch { /* 없음 */ } showMsgMenu(m); }, 520) };
  });
  box.addEventListener('pointermove', (e) => { if (lp && (Math.abs(e.clientX - lp.x) > 10 || Math.abs(e.clientY - lp.y) > 10)) cancelLp(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => box.addEventListener(ev, cancelLp));
  box.addEventListener('scroll', cancelLp, { passive: true });
  box.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.bubble'); if (!b) return;
    const m = msgOf(b); if (!m) return;
    // v1.53: 마우스로 글자를 골라 둔 채 오른쪽 클릭 → 브라우저의 '복사' 메뉴 그대로
    try { const sel = getSelection(); if (sel && !sel.isCollapsed && String(sel).trim() && b.contains(sel.anchorNode)) return; } catch { /* 없음 */ }
    e.preventDefault(); cancelLp(); showMsgMenu(m);
  });
  wireSwipeReply(box, cancelLp, msgOf);
  // 길게 누른 뒤 손을 뗄 때 생기는 클릭(사진 열기 등)은 무시
  box.addEventListener('click', (e) => { if (S.room && S.room.suppressClick) { S.room.suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  // v1.27: 고른 순간의 방을 기억 → 보내는 도중 다른 방으로 옮겨도 나머지가 엉뚱한 방으로 가지 않음
  $('#photoInput').onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = ''; const R = S.room;
    for (const f of files.slice(0, 10)) await sendPhoto(f, null, R);
  };
  $('#cameraInput').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; const R = S.room;
    if (f) await sendPhoto(f, null, R);
  };
  $('#fileInput').onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = ''; const R = S.room;
    if (files.length > 10) toast('파일은 한 번에 10개까지 보낼 수 있어요');
    for (const f of files.slice(0, 10)) await sendFileMsg(f, null, R);
  };
}

// ---------------------------------------------------------------------
// v1.50: PC — Esc로 대화방 닫기 · 캡처한 사진 붙여넣기(Ctrl+V) · 끌어다 놓아 보내기
// ---------------------------------------------------------------------
function roomCanAttach() {
  const b = $('#composer [data-act=attach]');
  return !!(S.room && !S.locked && b && !b.hidden);
}
function anyOverlayOpen() { return !!($('.sheet-back') || $('.viewer') || $('#lockScr')); }
let escArmAt = 0;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !S.entered || !S.room || S.locked) return;
  if ($('.sheet-back') || $('#lockScr')) return;   // 열린 창이 먼저 닫힘
  if ($('#privPop')) { e.preventDefault(); closePrivPop(); return; }   // v1.57
  const v = $('.viewer'); if (v) { e.preventDefault(); const c = $('[data-v=close]', v); if (c) c.click(); return; }   // 사진 크게 보기 닫기
  const sp = $('#stickerPanel'); if (sp && !sp.hidden) { e.preventDefault(); toggleStickers(false); return; }
  const ta = $('#msgInput');
  if (ta && ta.value.trim() && Date.now() - escArmAt > 2500) {   // 보내지 않은 글이 있으면 한 번 더 눌러야 닫힘
    e.preventDefault(); escArmAt = Date.now();
    toast('보내지 않은 글이 있어요. Esc를 한 번 더 누르면 닫혀요', { ms: 2500 });
    return;
  }
  e.preventDefault(); escArmAt = 0;
  backFromRoom();
});
// v1.53: PC — 대화방 어디를 눌러도 입력칸으로 (버튼·사진·링크는 그대로, 글자를 끌어 골랐으면 그대로)
function focusComposer() {
  const ta = $('#msgInput');
  if (!ta || ta.disabled || ta.readOnly || !ta.offsetParent) return false;
  if (document.activeElement !== ta) { try { ta.focus({ preventScroll: true }); } catch { ta.focus(); } }
  return true;
}
document.addEventListener('click', (e) => {
  if (!IS_PC || !S.entered || !S.room || S.locked || anyOverlayOpen() || e.button !== 0) return;
  const room = $('#room'); const t = e.target;
  if (!room || !t || !t.closest || !room.contains(t)) return;
  if (t.closest('button, a, input, textarea, select, label, img, video, audio, [data-act], [contenteditable], [role=button], .sticker-panel, .msg-menu, .priv-pop')) return;
  try { const sel = getSelection(); if (sel && !sel.isCollapsed && String(sel).trim()) return; } catch { /* 없음 */ }
  focusComposer();
});
document.addEventListener('keydown', (e) => {
  if (!IS_PC || !S.entered || !S.room || S.locked || anyOverlayOpen() || e.defaultPrevented) return;
  const a = document.activeElement;
  if (a && a.closest && a.closest('input, textarea, select, [contenteditable]')) return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'v' || e.key === 'V')) { focusComposer(); return; }   // 붙여넣기가 입력칸으로
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length === 1 || e.key === 'Process' || e.isComposing) focusComposer();   // 바로 글자를 치면 입력칸으로 (한글 포함)
});
// 클립보드의 사진(화면 캡처 등) — 대화방에서 Ctrl+V
document.addEventListener('paste', (e) => {
  if (!S.entered || !S.room || anyOverlayOpen() || !e.clipboardData) return;
  const t = e.target;
  if (t && t.closest && t.closest('input, textarea, [contenteditable]') && t.id !== 'msgInput') return;   // 다른 입력칸에 붙여넣기는 그대로
  const files = [...(e.clipboardData.files || [])].filter((f) => f && /^image\//.test(f.type));
  if (!files.length) return;   // 글자 붙여넣기는 그대로
  let txt = ''; try { txt = e.clipboardData.getData('text/plain') || ''; } catch { txt = ''; }
  if (txt.trim()) return;   // 엑셀 칸처럼 글자와 그림이 함께 복사된 경우는 글자로 붙여넣기
  e.preventDefault();
  if (!roomCanAttach()) { toast('이 대화방에서는 사진을 보낼 수 없어요', { error: true }); return; }
  confirmSendFiles(files, S.room);
});
// 파일·사진을 대화방으로 끌어다 놓기
let dragDepth = 0;
const dragHasFiles = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
const setDropUi = (on) => { const r = $('#room'); if (r) r.classList.toggle('drop-on', on); };
document.addEventListener('dragenter', (e) => { if (!dragHasFiles(e) || !S.room || anyOverlayOpen()) return; e.preventDefault(); dragDepth++; if (roomCanAttach()) setDropUi(true); });
document.addEventListener('dragover', (e) => { if (!dragHasFiles(e) || !S.entered) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = S.room && roomCanAttach() && !anyOverlayOpen() ? 'copy' : 'none'; });
document.addEventListener('dragleave', (e) => { if (!dragHasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) setDropUi(false); });
document.addEventListener('drop', (e) => {
  if (!dragHasFiles(e)) return;
  if (!S.entered) return;
  e.preventDefault(); dragDepth = 0; setDropUi(false);   // 브라우저가 파일을 열어 버리지 않게
  if (!S.room) { if (!anyOverlayOpen()) toast('대화방을 연 뒤 그 안에 놓아 주세요'); return; }
  if (anyOverlayOpen()) return;
  if (!roomCanAttach()) { toast('이 대화방에서는 파일을 보낼 수 없어요', { error: true }); return; }
  const files = [...(e.dataTransfer.files || [])].filter(Boolean);
  if (files.length) confirmSendFiles(files, S.room);
});
// 보내기 전에 한 번 보여 주고 확인 (Enter: 보내기 · Esc: 취소)
function confirmSendFiles(list, R) {
  if (!R || S.room !== R) return;
  let files = list;
  if (files.length > 10) { toast('한 번에 10개까지 보낼 수 있어요'); files = files.slice(0, 10); }
  const imgs = files.filter((f) => /^image\/(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(f.type));
  const others = files.filter((f) => !imgs.includes(f));
  const urls = imgs.map((f) => { try { return URL.createObjectURL(f); } catch { return ''; } });
  const title = !others.length ? `사진 ${imgs.length}장 보내기` : !imgs.length ? `파일 ${others.length}개 보내기` : `${files.length}개 보내기`;
  openSheet({
    title,
    body: `<div class="paste-prev">${urls.map((u) => (u ? `<img src="${esc(u)}" alt="보낼 사진">` : '')).join('')}${others.map((f) => `<div class="paste-file">${ic('file', 18)}<span>${esc(f.name || '파일')}</span></div>`).join('')}</div>
      <p class="sheet-desc"><b>${esc(roomName(R.info, roomOthers()))}</b>에 보낼까요?${IS_PC ? ' <span style="color:var(--ink3)">(Enter: 보내기 · Esc: 취소)</span>' : ''}</p>
      <div class="two"><button class="btn gray" data-close>취소</button><button class="btn" data-x="send">보내기</button></div>`,
    onMount(sheet, close) {
      let sent = false;
      const send = async () => {
        if (sent) return; sent = true; close();
        for (const f of imgs) await sendPhoto(f, null, R);
        for (const f of others) await sendFileMsg(f, null, R);
      };
      $('[data-x=send]', sheet).onclick = send;
      onSheetGone(sheet, () => setTimeout(() => urls.forEach((u) => { try { if (u) URL.revokeObjectURL(u); } catch { /* 없음 */ } }), 60000));
      setTimeout(() => { const b = $('[data-x=send]', sheet); if (b && b.isConnected) b.focus(); }, 50);   // Enter로 바로 보내기
    },
  });
}

async function sendText(retryMsg) {
  if (!S.room) return;
  const ta = $('#msgInput');
  const text = retryMsg ? retryMsg.content : (ta ? ta.value.trim() : '');
  if (!text) return;
  if (!retryMsg) { ta.value = ''; ta.style.height = '22px'; $('#sendBtn').disabled = true; ta.focus(); }
  const R = S.room;
  const notice = R.info && R.info.is_notice;
  const replyTo = retryMsg ? retryMsg.reply_to || null : (!notice && R.replyTo) || null;
  if (!retryMsg && R.replyTo) cancelReply();
  const tmp = retryMsg || { id: 'tmp-' + (++S.tmpSeq), room_id: R.id, sender_id: S.uid, kind: 'text', content: text, reply_to: replyTo, created_at: new Date().toISOString() };
  tmp.pending = true; tmp.failed = false;
  if (!retryMsg) R.msgs.push(tmp);
  renderMsgs(); scrollBottom();
  try {
    if (notice) {
      await api.adminBroadcast(text);
      const lastReal = [...R.msgs].reverse().find((m) => isNum(m.id));
      const fresh = await api.getMessagesAfter(R.id, lastReal ? lastReal.id : 0, true);
      R.msgs = R.msgs.filter((m) => m !== tmp);
      if (S.room === R) { addMessages(fresh, { forceBottom: true }); renderMsgs(); scrollBottom(); }
      return;
    }
    const real = await api.sendText(R.id, text, replyTo);
    R.msgs = R.msgs.filter((m) => m !== tmp);
    applyToList(real);
    if (S.room === R) { addMessages([real], { forceBottom: true }); renderMsgs(); scrollBottom(); }
  } catch (e) {
    tmp.pending = false; tmp.failed = true;
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

// ---------- 메시지 메뉴 (복사·삭제) ----------
let msgMenuAt = 0;
function showMsgMenu(m) {
  if (!S.room || m.kind === 'deleted' || m.kind === 'system') return;
  // 안드로이드는 길게 누르면 contextmenu 도 함께 발생 → 메뉴가 두 번 뜨지 않게
  if (Date.now() - msgMenuAt < 400 || $(".msg-menu")) return;
  msgMenuAt = Date.now();
  const R = S.room;
  const mineMsg = m.sender_id === S.uid;
  const local = !isNum(m.id);   // 아직 안 보내졌거나 실패한 메시지
  const items = [];
  const canReact = !local && !(m.sender_id !== S.uid && !isNoticeRoom() && isBlocked(m.sender_id));
  const hiddenMsg = !mineMsg && !isNoticeRoom() && isBlocked(m.sender_id);   // v1.17: 차단한 사람 메시지는 신고·차단 해제만
  if (!local && !isNoticeRoom() && $('#msgInput') && !hiddenMsg) items.push(['reply', ic('reply', 22), '답장']);
  if (m.kind === 'text' && !hiddenMsg) items.push(['copy', ic('copy', 22), '복사']);
  if (m.kind === 'contact' && contactOf(m) && !hiddenMsg) items.push(['copy', ic('copy', 22), '이름·번호 복사']);
  if (m.kind === 'file' && isNum(m.id) && !hiddenMsg && !mediaExpired(m)) items.push(['save', ic('download', 22), '저장']);
  const noticeAdmin = isNoticeRoom() && !local && !!(S.me && S.me.is_admin) && !!api.adminDeleteNotice;   // v1.40: 공지는 관리자 누구나 고치고 지움
  if (canEdit(m)) items.push(['edit', ic('pencil', 22), isNoticeRoom() ? '공지 수정' : '수정']);   // v1.29
  if (noticeAdmin) items.push(['delete', ic('ban', 22), '공지 삭제']);
  else if (mineMsg) items.push(['delete', ic('ban', 22), local ? '보내기 취소' : '삭제']);
  const canReport = !mineMsg && !local && !isNoticeRoom() && !!m.sender_id && !!api.report;
  if (canReport) items.push(['report', ic('flag', 22), '신고']);
  if (canReport) items.push(hiddenMsg ? ['unblock', ic('userx', 22), '차단 해제'] : ['block', ic('userx', 22), '이 사람 차단']);
  if (!items.length && !canReact) return;
  const my = canReact && R.reacts && R.reacts.get(m.id) ? R.reacts.get(m.id).get(S.uid) : null;
  openSheet({
    title: '메시지', bare: true,
    body: `${canReact ? `<div class="rx-bar" role="group" aria-label="공감">${REACTS.map(([k, c, l]) => `<button class="${my === k ? 'on' : ''}" data-rx="${k}" aria-label="${l}${my === k ? ' (누르면 취소)' : ''}">${c}</button>`).join('')}</div>${reactWhoHtml(m)}` : ''}
      <div class="msg-menu">${items.map(([k, i, l]) => `<button class="menu-row ${k === 'delete' || k === 'report' || k === 'block' ? 'leave' : ''}" data-x="${k}">${i}<span>${l}</span></button>`).join('')}</div>
      <button class="btn gray" data-close style="margin-top:8px">닫기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const rx = e.target.closest('[data-rx]');
        if (rx) { close(); toggleReact(m, rx.dataset.rx); return; }
        const x = e.target.closest('[data-x]'); if (!x) return;
        close();
        if (x.dataset.x === 'reply') startReply(m);
        if (x.dataset.x === 'edit') startEdit(m);
        if (x.dataset.x === 'copy') {
          const c = m.kind === 'contact' ? contactOf(m) : null;
          const text = c ? `${c.name} ${c.phones.map(fmtTel).join(', ')}` : m.content;
          try { await navigator.clipboard.writeText(text); toast(c ? '이름과 번호를 복사했어요' : '메시지를 복사했어요'); } catch { toast('복사하지 못했어요', { error: true }); }
        }
        if (x.dataset.x === 'save') openFile(m);
        if (x.dataset.x === 'report' || x.dataset.x === 'block' || x.dataset.x === 'unblock') {
          const pp = profileOf(m.sender_id); const nm = pp ? pp.display_name : '(알 수 없음)';
          if (x.dataset.x === 'report') showReport({ userId: m.sender_id, name: nm, m });
          else if (x.dataset.x === 'block') blockUser(m.sender_id, nm);
          else unblockUser(m.sender_id, nm);
          return;
        }
        if (x.dataset.x === 'delete') {
          if (local) { R.msgs = R.msgs.filter((y) => y !== m); if (S.room === R) renderMsgs(); return; }
          if (noticeAdmin) {
            if (!(await ask('공지를 삭제할까요?', '모든 회원의 공지사항에서 이 공지가 사라져요. 되돌릴 수 없어요.', '삭제', true))) return;
            try { await api.adminDeleteNotice(m.id); markDeleted(m.room_id, m.id); toast('공지를 삭제했어요'); } catch (ex) { showErr(ex); }
            return;
          }
          if (!(await ask('메시지를 삭제할까요?', '모든 대화 상대의 화면에서 "삭제된 메시지예요"로 바뀌어요. 되돌릴 수 없어요.', '삭제', true))) return;
          try {
            await api.deleteMessage(m);
            markDeleted(m.room_id, m.id);
            toast('메시지를 삭제했어요');
          } catch (ex) { showErr(ex); }
        }
      });
    },
  });
}
function markDeleted(roomId, id) {
  const R = S.room;
  if (R && R.id === roomId) {
    const m = R.msgs.find((x) => x.id === id);
    const ref = R.refs && R.refs.get(Number(id));
    let changed = false;
    for (const x of [m, ref]) if (x && x.kind !== 'deleted') { x.kind = 'deleted'; x.content = '-'; changed = true; }
    if (R.reacts && R.reacts.delete(Number(id))) changed = true;
    if (R.replyTo === id) cancelReply();
    if (R.editing && R.editing.id === id) { cancelEdit(); if (isNoticeRoom()) toast('고치던 공지를 다른 관리자가 삭제했어요', { error: true }); }
    if (changed) renderMsgs();
    fillNoticeSoon(R);   // v1.40: 지워서 화면이 비면 이전 공지 불러오기
  }
  refreshRoomsSoon();   // 목록 미리보기 갱신
}
function onDeleted(p) { markDeleted(p.room_id, p.id); }
// v1.29: 상대가 글을 수정함 → 화면의 글과 목록 미리보기를 바꿈
function onEdited(p) {
  if (!p || p.id == null) return;
  const R = S.room;
  if (R && R.id === p.room_id) {
    let changed = false;
    for (const x of [R.msgs.find((y) => y.id === p.id), R.refs && R.refs.get(Number(p.id))]) {
      if (x && x.kind === 'text') { x.content = p.content; x.edited_at = p.edited_at; changed = true; }
    }
    if (changed) renderMsgs();
  }
  if (p.last) { const r = S.rooms.find((x) => x.room_id === p.room_id); if (r) { r.last_message = String(p.content || '').slice(0, 100); scheduleMain(); } }
}

// ---------- 이모티콘 ----------
// v1.28: 관리자가 올린 추가 이모티콘 (메시지에는 'c_번호' 로 저장)
async function loadCustomStickers(force = false) {
  if (!api.listCustomStickers || (!force && Date.now() - S.cstAt < 10 * 60 * 1000)) return;
  try {
    const rows = await api.listCustomStickers();
    S.cst = new Map(rows.map((r) => [`c_${r.id}`, { id: `c_${r.id}`, rid: r.id, url: api.stickerUrl(r.image_path), title: r.title || '이모티콘', active: r.active, path: r.image_path }]));
    S.cstAt = Date.now();
    if (S.room) $$('#msgs .bubble.sticker .cst-miss').forEach((x) => { const b = x.closest('.bubble'); const m = b && S.room.msgs.find((y) => String(y.id) === b.dataset.id); if (m) b.innerHTML = stkHtml(m.content, 120); });
  } catch (e) { console.warn('stickers', e); }
}
const isCustom = (id) => /^c_\d+$/.test(String(id || ''));
const stickerOk = (id) => (isCustom(id) ? !!(S.cst.get(id) || {}).active : STICKERS.some((x) => x.id === id));
function stkHtml(id, size = 120) {
  if (!isCustom(id)) return stickerSvg(id, size);
  const c = S.cst.get(id);
  if (!c) return `<span class="cst-miss">${stickerSvg('?', size)}</span>`;
  return `<img class="cst" src="${esc(c.url)}" width="${size}" height="${size}" alt="${esc(c.title)}" loading="lazy" decoding="async" draggable="false">`;
}
// v1.60: AI 영상 이모티콘 재생 — 멈춤 그림(.f.webp) ↔ 움직이는 그림(.a.webp)
//   움직이는 그림은 한 번만 받아 두고(blob), 재생할 때마다 새 주소를 만들어 처음부터 다시 움직이게 함 (인터넷으로 다시 받지 않음)
//   loops: 몇 번 움직일지 (0 = 멈출 때까지 계속)
//   v1.61: 윈도우의 '애니메이션 효과 끔' 설정이 켜진 PC에서도 움직이게 함 (카카오톡처럼 이모티콘은 항상 움직임)
const IST_BLOBS = new Map();
function istBlob(u) {
  let p = IST_BLOBS.get(u);
  if (!p) {
    p = fetch(u).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('sticker ' + r.status))));
    p.catch(() => IST_BLOBS.delete(u));
    IST_BLOBS.set(u, p);
    if (IST_BLOBS.size > 60) IST_BLOBS.delete(IST_BLOBS.keys().next().value);   // 너무 많이 쌓이지 않게
  }
  return p;
}
function istReset(img) {
  clearTimeout(img._istT); img._istT = 0; img._istGen = (img._istGen || 0) + 1;
  if (img._istUrl) { const u = img._istUrl; img._istUrl = ''; setTimeout(() => URL.revokeObjectURL(u), 1000); }
  if (img.dataset.still && img.getAttribute('src') !== img.dataset.still) img.src = img.dataset.still;
}
function istPlay(root, loops = 3) {
  if (!root) return;
  root.querySelectorAll('img[data-anim]').forEach((img) => {
    istReset(img);
    const gen = img._istGen;
    istBlob(img.dataset.anim).then((blob) => {
      if (img._istGen !== gen || !img.isConnected) return;   // 그사이 멈추거나 다시 눌림
      const url = URL.createObjectURL(blob);
      img._istUrl = url; img.src = url;
      const ms = Number(img.dataset.ms) || 1200;
      if (loops > 0) img._istT = setTimeout(() => { if (img._istGen === gen) istReset(img); }, ms * loops);
    }).catch(() => {   // v1.61: 받아 두기가 안 되는 환경이면 움직이는 그림을 바로 씀
      if (img._istGen !== gen || !img.isConnected) return;
      img.src = img.dataset.anim;
      const ms = Number(img.dataset.ms) || 1200;
      if (loops > 0) img._istT = setTimeout(() => { if (img._istGen === gen) istReset(img); }, ms * loops);
    });
  });
}
function istStop(root) { if (root) root.querySelectorAll('img[data-anim]').forEach(istReset); }

const RECENT_KEY = 'minitalk-recent-stickers';
const STK_TAB_KEY = 'kkiri-stk-tab';   // v1.38: 이모티콘 창에서 마지막으로 본 탭
function recentStickers() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter(stickerOk).slice(0, 8) : []; }
  catch { return []; }
}
function rememberSticker(id) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentStickers().filter((x) => x !== id)].slice(0, 8))); } catch { /* 저장 안 됨 */ }
}
function toggleStickers(open) {
  const panel = $('#stickerPanel'); const b = $('#emoBtn');
  if (!panel) return;
  const show = open === undefined ? panel.hidden : open;
  if (show) {
    const rec = recentStickers();
    loadCustomStickers();
    const label = (id) => (isCustom(id) ? (S.cst.get(id) || {}).title : (STICKERS.find((x) => x.id === id) || {}).label) || '이모티콘';
    const cell = (id) => `<button class="stk" data-act="pick-sticker" data-id="${esc(id)}" aria-label="${esc(label(id))} 이모티콘">${stkHtml(id, 76)}</button>`;
    const extra = [...S.cst.values()].filter((c) => c.active).map((c) => c.id);
    // v1.38: 탭 — 최근 · 톡이 · 친구 · 연인 · 가족 · 직장 · (운영자가 올린) 새 이모티콘. 고른 탭은 기억
    const tabs = [...(rec.length ? [['recent', '최근', rec]] : []), ...STICKER_PACKS.map((pk) => [pk.id, pk.name, pk.list.map((x) => x.id)]), ...(extra.length ? [['custom', '새 이모티콘', extra]] : [])];
    let cur = S.stkTab;
    if (!cur) { try { cur = localStorage.getItem(STK_TAB_KEY); } catch { /* 저장 안 됨 */ } }
    if (!tabs.some((t) => t[0] === cur)) cur = rec.length ? 'recent' : 'toki';
    const showTab = (id) => {
      S.stkTab = id;
      try { localStorage.setItem(STK_TAB_KEY, id); } catch { /* 저장 안 됨 */ }
      const t = tabs.find((x) => x[0] === id) || tabs[0];
      $$('.stk-tab', panel).forEach((b) => { const on = b.dataset.tab === t[0]; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      const g = $('#stkGrid', panel); if (g) g.innerHTML = t[2].map(cell).join('');
      const pick = S.room && S.room.pick; if (pick) $$('.stk', panel).forEach((b) => b.classList.toggle('on', b.dataset.id === pick));
      panel.scrollTop = 0;
    };
    panel.innerHTML = `<div class="stk-tabs-wrap"><div class="stk-tabs" role="tablist" aria-label="이모티콘 묶음">${tabs.map(([id, name]) => `<button type="button" class="stk-tab" role="tab" data-tab="${id}" aria-selected="false">${esc(name)}</button>`).join('')}</div>${IS_PC ? `<button type="button" class="stk-arr l" data-dir="-1" aria-label="앞 묶음 보기" tabindex="-1">${ic('back', 16)}</button><button type="button" class="stk-arr r" data-dir="1" aria-label="뒤 묶음 보기" tabindex="-1">${ic('back', 16)}</button>` : ''}</div>
      <div class="stk-grid" id="stkGrid" role="tabpanel"></div>`;
    const tabsEl = $('.stk-tabs', panel);
    let dragMoved = false;
    $$('.stk-tab', panel).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); if (dragMoved) { dragMoved = false; return; } showTab(b.dataset.tab); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }; });
    if (IS_PC && tabsEl) {   // v1.61: PC — 마우스 휠·끌기·양쪽 화살표로 탭 줄을 옆으로 넘김
      const wrap = tabsEl.parentElement;
      const syncArr = () => {
        const max = tabsEl.scrollWidth - tabsEl.clientWidth;
        wrap.classList.toggle('can-l', tabsEl.scrollLeft > 2);
        wrap.classList.toggle('can-r', tabsEl.scrollLeft < max - 2);
      };
      tabsEl.addEventListener('scroll', syncArr, { passive: true });
      tabsEl.addEventListener('wheel', (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!d || tabsEl.scrollWidth <= tabsEl.clientWidth) return;
        e.preventDefault(); tabsEl.scrollLeft += d;
      }, { passive: false });
      let dx = null;
      tabsEl.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) { dx = { x: e.clientX, l: tabsEl.scrollLeft }; dragMoved = false; } });
      window.addEventListener('pointermove', (e) => {
        if (!dx || !tabsEl.isConnected) return;
        const m = e.clientX - dx.x;
        if (Math.abs(m) > 5) { dragMoved = true; tabsEl.scrollLeft = dx.l - m; }
      });
      window.addEventListener('pointerup', () => { dx = null; setTimeout(() => { dragMoved = false; }, 0); });
      $$('.stk-arr', wrap).forEach((a) => { a.onclick = (e) => { e.stopPropagation(); tabsEl.scrollBy({ left: Number(a.dataset.dir) * Math.max(160, tabsEl.clientWidth * 0.7), behavior: 'smooth' }); }; });
      requestAnimationFrame(syncArr);
      new ResizeObserver(syncArr).observe(tabsEl);
      // v1.61: PC — 이모티콘 위에 마우스를 올리면 움직여서 미리 볼 수 있음
      panel.addEventListener('pointerover', (e) => {
        const c = e.target.closest && e.target.closest('.stk'); if (!c || e.pointerType !== 'mouse' || c.contains(e.relatedTarget)) return;
        istPlay(c, 0);
      });
      panel.addEventListener('pointerout', (e) => {
        const c = e.target.closest && e.target.closest('.stk'); if (!c || c.contains(e.relatedTarget) || c.classList.contains('on')) return;
        istStop(c);
      });
    }
    showTab(cur);
    const ta = $('#msgInput'); if (ta) ta.blur();
  }
  panel.hidden = !show;
  if (show) requestAnimationFrame(() => {   // 보이게 된 뒤에 고른 탭이 화면 안에 오게 (좁은 휴대폰)
    const onTab = $('.stk-tab.on', panel); if (onTab && onTab.scrollIntoView) onTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  if (b) { b.classList.toggle('on', show); b.setAttribute('aria-expanded', String(show)); }
  if (show && S.room && S.room.atBottom) requestAnimationFrame(() => scrollBottom());
}

// 이모티콘을 고르면 크게 미리 보여 주고, 미리보기나 보내기 버튼을 누르면 전송
function pickSticker(id) {
  if (!S.room) return;
  S.room.pick = id;
  const pv = $('#stkPreview'); if (!pv) return;
  pv.innerHTML = `<button class="stk-big" data-act="send" aria-label="이모티콘 보내기">${stkHtml(id, 112)}</button>
    <button class="ibtn sm stk-x" data-act="unpick-sticker" aria-label="선택 취소">${ic('x', 18)}</button>`;
  pv.hidden = false;
  $$('#stickerPanel .stk').forEach((b) => { const on = b.dataset.id === id; b.classList.toggle('on', on); if (on) istPlay(b, 0); else istStop(b); });
  istPlay(pv, 0);   // v1.59: 미리보기는 계속 움직임
  $('#sendBtn').disabled = false;
}
function unpickSticker() {
  if (S.room) S.room.pick = null;
  const pv = $('#stkPreview'); if (pv) { istStop(pv); pv.hidden = true; pv.innerHTML = ''; }
  $$('#stickerPanel .stk.on').forEach((b) => { b.classList.remove('on'); istStop(b); });
  const ta = $('#msgInput'); const b = $('#sendBtn');
  if (ta && b) b.disabled = !ta.value.trim();
}
function sendComposer() {
  if (S.room && S.room.editing) { saveEdit(); return; }   // v1.29: 수정 중이면 저장
  if (S.room && S.room.pick) { const id = S.room.pick; unpickSticker(); sendSticker(id); }
  sendText();
}

async function sendSticker(id, retryMsg) {
  if (!S.room) return;
  const R = S.room;
  if (!retryMsg) rememberSticker(id);
  const tmp = retryMsg || { id: 'tmp-' + (++S.tmpSeq), room_id: R.id, sender_id: S.uid, kind: 'sticker', content: id, created_at: new Date().toISOString() };
  tmp.pending = true; tmp.failed = false;
  if (!retryMsg) R.msgs.push(tmp);
  renderMsgs(); scrollBottom();
  try {
    const real = await api.sendSticker(R.id, tmp.content);
    R.msgs = R.msgs.filter((m) => m !== tmp);
    applyToList(real);
    if (S.room === R) { addMessages([real], { forceBottom: true }); renderMsgs(); scrollBottom(); }
  } catch (e) {
    tmp.pending = false; tmp.failed = true;
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

async function sendPhoto(file, retryMsg, room) {
  const R = room || S.room;
  if (!R) return;
  let prepared;
  try { prepared = retryMsg ? retryMsg.prepared : await prepareChatImage(file); }
  catch (e) { showErr(e); return; }
  const localUrl = retryMsg ? retryMsg.localUrl : URL.createObjectURL(prepared.blob);
  const tmp = retryMsg || { id: 'tmp-' + (++S.tmpSeq), room_id: R.id, sender_id: S.uid, kind: 'image', content: '', localUrl, prepared, created_at: new Date().toISOString() };
  tmp.pending = true; tmp.failed = false;
  if (!retryMsg) R.msgs.push(tmp);
  if (S.room === R) { renderMsgs(); scrollBottom(); }
  try {
    const real = await api.sendImage(R.id, prepared.blob, prepared.ext);
    S.imgUrls.set(real.content, { url: localUrl, t: Date.now() + 1e12 });
    R.msgs = R.msgs.filter((m) => m !== tmp);
    applyToList(real);
    if (S.room === R) { addMessages([real], { forceBottom: true }); renderMsgs(); scrollBottom(); }
  } catch (e) {
    tmp.pending = false; tmp.failed = true;
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

// ---------------------------------------------------------------------
// v1.10: 앨범·카메라·파일·연락처 보내기
// ---------------------------------------------------------------------
const FILE_MAX = 20 * 1024 * 1024;   // 파일 한 개 20MB까지 (Supabase 무료 플랜 한도 안)
const BLOCKED_EXT = /\.(exe|msi|bat|cmd|com|scr|pif|vbs|vbe|ps1|jar|apk|lnk|reg|hta|cpl|wsf|dll)$/i;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function fileOf(m) {
  try { const f = JSON.parse(m.content); return f && typeof f === 'object' && f.name ? f : null; } catch { return null; }
}
function contactOf(m) {
  try { const c = JSON.parse(m.content); return c && c.name && Array.isArray(c.phones) && c.phones.length ? c : null; } catch { return null; }
}
function fmtSize(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))}KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)}MB`;
}
// 전화번호 보기 좋게 (휴대폰·서울·지역번호·대표번호)
function fmtTel(v) {
  const d = String(v || '').replace(/[^\d+]/g, '');
  const m = normPhone(d); if (m) return fmtPhone(m);
  if (/^02\d{7,8}$/.test(d)) return d.length === 9 ? `02-${d.slice(2, 5)}-${d.slice(5)}` : `02-${d.slice(2, 6)}-${d.slice(6)}`;
  if (/^0\d{9,10}$/.test(d)) return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (/^1\d{7}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return d;
}
// 저장할 때는 숫자만 (휴대폰은 010… 으로 맞춤)
const telDigits = (v) => { const d = String(v || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, ''); return normPhone(d) || d; };
function fileKind(name) {
  const e = ((String(name).match(/\.([A-Za-z0-9]{1,5})$/) || [])[1] || '').toLowerCase();
  if (e === 'pdf') return 'pdf';
  if (/^(xls|xlsx|xlsm|csv|cell|numbers)$/.test(e)) return 'xls';
  if (/^(ppt|pptx|show|key)$/.test(e)) return 'ppt';
  if (/^(doc|docx|hwp|hwpx|txt|rtf|odt|pages|md)$/.test(e)) return 'doc';
  if (/^(zip|7z|rar|alz|egg|tar|gz)$/.test(e)) return 'zip';
  if (/^(jpg|jpeg|png|gif|webp|heic|bmp|svg)$/.test(e)) return 'img';
  if (/^(mp4|mov|avi|mkv|webm|m4v)$/.test(e)) return 'vid';
  if (/^(mp3|m4a|wav|aac|flac|ogg)$/.test(e)) return 'aud';
  return 'etc';
}

// v1.19: 보관 기간이 지나 지워진 사진·파일 (대화 흐름은 그대로 보이게)
function expiredBubble(m) {
  const f = m.kind === 'file' ? fileOf(m) : null;
  const what = m.kind === 'image' ? '사진' : f ? f.name : '파일';
  return `<div class="bubble expired">${ic(m.kind === 'image' ? 'image' : 'file', 20, 'flex:none')}<span class="ex-meta"><span class="ex-name">${esc(what)}</span><span class="ex-sub">보관 기간이 지나 삭제됐어요</span></span></div>`;
}

function fileBubble(m) {
  const f = fileOf(m);
  if (!f) return `<div class="bubble">${linkify(m.content)}</div>`;
  const ext = ((String(f.name).match(/\.([A-Za-z0-9]{1,5})$/) || [])[1] || '').toUpperCase();
  const left = mediaDaysLeft(m);
  const leftTxt = left === null || left > 3 ? '' : left <= 1 ? ' · 곧 삭제' : ` · ${left}일 뒤 삭제`;
  const sub = m.pending ? `${fmtSize(f.size)} · 보내는 중` : m.failed ? `${fmtSize(f.size)} · 보내지 못했어요` : fmtSize(f.size) + leftTxt;
  return `<button class="bubble file" data-act="open-file" data-id="${esc(m.id)}"${f.path ? ` data-fpath="${esc(f.path)}" data-fname="${esc(f.name)}"` : ''} aria-label="${esc(f.name)} 파일 저장">
    <span class="f-ic k-${fileKind(f.name)}">${ext ? esc(ext.slice(0, 4)) : ic('file', 22)}</span>
    <span class="f-meta"><span class="f-name">${esc(f.name)}</span><span class="f-sub">${esc(sub)}</span></span>
    <span class="f-dl">${ic('download', 20)}</span></button>`;
}

function contactBubble(m) {
  const c = contactOf(m);
  if (!c) return `<div class="bubble">${linkify(m.content)}</div>`;
  const tel = telDigits(c.phones[0]);
  return `<div class="bubble contact"><div class="ct-top"><span class="ct-av">${ic('user', 24)}</span>
      <span class="ct-meta"><span class="ct-label">연락처</span><b class="ct-name">${esc(c.name)}</b>${c.phones.map((p) => `<span class="ct-tel">${esc(fmtTel(p))}</span>`).join('')}</span></div>
    <div class="ct-acts"><a href="tel:${esc(tel)}">${ic('call', 16)}전화</a><a href="sms:${esc(tel)}">${ic('chat', 16)}문자</a><button data-act="save-contact" data-id="${esc(m.id)}">${ic('download', 16)}저장</button></div></div>`;
}

// 화면에 보이는 파일은 내려받기 주소를 미리 받아 둠 (누르자마자 열리게 — 아이폰은 기다리면 새 창이 막힘)
function hydrateFiles() {
  if (!S.room) return;
  const now = Date.now();
  const els = $$('#msgs [data-fpath]');
  const seen = new Set();
  for (const el of els.slice(-20)) {
    const p = el.dataset.fpath;
    if (seen.has(p)) continue; seen.add(p);
    const c = S.fileUrls.get(p);
    if (c && (c.loading || now - c.t < 5 * 3600 * 1000)) continue;
    S.fileUrls.set(p, { loading: true, t: 0 });
    api.fileUrl(p, el.dataset.fname).then((url) => S.fileUrls.set(p, { url, t: Date.now() })).catch(() => S.fileUrls.delete(p));
  }
}

async function openFile(m) {
  const f = fileOf(m);
  if (!f || !f.path || !isNum(m.id)) return;
  let c = S.fileUrls.get(f.path);
  if (!c || !c.url || Date.now() - c.t > 5 * 3600 * 1000) {
    try { c = { url: await api.fileUrl(f.path, f.name), t: Date.now() }; S.fileUrls.set(f.path, c); }
    catch (e) { showErr(e); return; }
  }
  // v1.36: 앱 — 휴대폰 '다운로드/Kkiritalk' 폴더로 받기 (안드로이드 9 이하·예전 앱은 브라우저가 받아 줌)
  if (IN_APP && await appDownload(c.url, f.name, f.type, false)) { toast(`‘${f.name}’ 파일을 받고 있어요. 다 받으면 알림창에서 열 수 있어요`, { ms: 4000 }); return; }
  const a = document.createElement('a');
  a.href = c.url; a.rel = 'noopener'; a.download = f.name;
  if (isIOS()) a.target = '_blank';
  document.body.appendChild(a); a.click(); a.remove();
  toast(IN_APP ? `‘${f.name}’ 파일을 인터넷 브라우저에서 열어요` : `‘${f.name}’ 파일을 내려받고 있어요`);
}

// 연락처 카드 → 휴대폰 연락처에 저장 (.vcf 파일을 열면 연락처 앱이 저장해 줌)
const NATIVE_SAVE_SOON = '플레이 스토어에서 끼리톡을 최신 버전으로 업데이트하면 저장할 수 있어요';
const knHas = (fn) => { const k = KN(); return !!(k && typeof k[fn] === 'function'); };
// v1.36: 앱 — 휴대폰에 받기 (true: 받기 시작, false: 이 휴대폰·앱 버전에서는 못 함 → 다른 방법으로)
async function appDownload(url, name, mime, image) {
  if (!knHas('download') || !/^https:\/\//.test(String(url || ''))) return false;
  try {
    const r = await limitTime(KN().download({ url, name: String(name || ''), mime: String(mime || ''), image: !!image }), 8000, 'download');
    return !!(r && r.ok);
  } catch (e) { console.warn('download', e); return false; }
}
function saveContact(m) {
  const c = contactOf(m); if (!c) return;
  if (IN_APP) {   // v1.36: 앱 — 연락처 앱의 '새 연락처' 화면을 이름·번호가 채워진 채로 열어 줌
    if (!knHas('addContact')) { toast(NATIVE_SAVE_SOON, { ms: 4000 }); return; }
    KN().addContact({ name: String(c.name), phones: c.phones.map((p) => fmtTel(p)).slice(0, 3) })
      .catch(() => toast('연락처 앱을 열지 못했어요', { error: true }));
    return;
  }
  const v = (s) => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, (x) => '\\' + x).replace(/\r?\n/g, ' ');
  const vcf = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${v(c.name)}`, `N:${v(c.name)};;;;`,
    ...c.phones.map((p) => `TEL;TYPE=${normPhone(telDigits(p)) ? 'CELL' : 'VOICE'}:${fmtTel(p)}`), 'END:VCARD'].join('\r\n');
  const url = URL.createObjectURL(new Blob([vcf + '\r\n'], { type: 'text/vcard;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${String(c.name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || 'contact'}.vcf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('연락처 파일을 저장했어요. 파일을 열면 휴대폰 연락처에 추가할 수 있어요', { ms: 4000 });
}

function showAttach() {
  if (!S.room) return;
  toggleStickers(false);
  const ta = $('#msgInput'); if (ta) ta.blur();
  openSheet({
    title: '보내기', bare: true,
    body: `<div class="attach-grid">
        <button data-x="album"><span class="tile lav">${ic('image', 26)}</span>앨범</button>
        <button data-x="camera"><span class="tile mint">${ic('camera', 26)}</span>카메라</button>
        <button data-x="file"><span class="tile sky">${ic('file', 26)}</span>파일</button>
        <button data-x="contact"><span class="tile lemon">${ic('card', 26)}</span>연락처</button></div>
      <div class="attach-note">사진은 자동으로 용량을 줄여 보내요 · 파일은 한 개 20MB까지${S.keepDays ? `<br>사진·파일은 <b>${S.keepDays}일 동안</b> 보관돼요. 꼭 필요한 건 저장해 두세요` : ''}</div>
      <button class="btn gray" data-close style="margin-top:12px">닫기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        close();
        // 같은 누르기 안에서 바로 열어야 휴대폰이 사진첩·카메라를 열어 줌
        if (x.dataset.x === 'album') $('#photoInput').click();
        if (x.dataset.x === 'camera') $('#cameraInput').click();
        if (x.dataset.x === 'file') $('#fileInput').click();
        if (x.dataset.x === 'contact') showContactSend();
      });
    },
  });
}

function showContactSend() {
  if (!S.room) return;
  const R = S.room;
  const picker = pickerSupported();
  openSheet({
    title: '연락처 보내기',
    body: `<div class="sub-text">이름과 전화번호를 카드로 보내요. 받은 사람은 바로 전화하거나 연락처에 저장할 수 있어요.</div>
      ${picker ? `<button class="btn soft" type="button" data-x="pick" style="margin-bottom:6px">${ic('book', 20)}휴대폰 연락처에서 고르기</button>` : ''}
      <form id="ctForm" novalidate><div class="auth-fields">${fieldHtml('ctname', '이름', { ph: '홍길동', max: 60 })}${fieldHtml('cttel', '전화번호', { type: 'tel', ph: '010-1234-5678', auto: 'off', max: 24 })}</div>
        <div id="ctMore" class="ct-more"></div>
        <button class="btn" type="submit" style="margin-top:18px">${ic('send', 20)}보내기</button></form>`,
    onMount(sheet, close) {
      const form = $('#ctForm', sheet); const name = $('#f-ctname', sheet); const tel = $('#f-cttel', sheet); const more = $('#ctMore', sheet);
      name.autocapitalize = 'words';
      name.oninput = () => setFieldErr(sheet, 'ctname', '');
      tel.oninput = () => setFieldErr(sheet, 'cttel', '');
      if (!picker) setTimeout(() => name.focus(), 50);
      sheet.addEventListener('click', async (e) => {
        const chip = e.target.closest('[data-tel]');
        if (chip) { tel.value = chip.dataset.tel; setFieldErr(sheet, 'cttel', ''); $$('[data-tel]', more).forEach((b) => b.classList.toggle('on', b === chip)); return; }
        const x = e.target.closest('[data-x=pick]'); if (!x) return;
        try {
          let c;
          if (IN_APP && knHas('pickContact')) {   // v1.36: 앱 — 휴대폰 연락처 앱에서 한 사람 (고른 사람만 받음)
            const r = await KN().pickContact();
            if (!r || r.cancelled) return;
            c = { name: r.name || '', tel: Array.isArray(r.phones) ? r.phones : [] };
          } else {
            const sel = await navigator.contacts.select(['name', 'tel'], { multiple: false });
            c = sel && sel[0];
          }
          if (!c) return;
          const nm = String((Array.isArray(c.name) ? c.name.find((n) => String(n || '').trim()) : c.name) || '').trim();
          const tels = [...new Set((c.tel || []).map(telDigits).filter((d) => /^\+?\d{3,20}$/.test(d)))];
          if (!tels.length) { toast('그 연락처에는 전화번호가 없어요', { error: true }); return; }
          tels.sort((a, b) => (normPhone(b) ? 1 : 0) - (normPhone(a) ? 1 : 0));   // 휴대폰 번호 먼저
          name.value = nm.slice(0, 60); tel.value = fmtTel(tels[0]);
          setFieldErr(sheet, 'ctname', ''); setFieldErr(sheet, 'cttel', '');
          more.innerHTML = tels.length > 1 ? `<span class="lbl">다른 번호</span>${tels.slice(0, 5).map((t, i) => `<button type="button" class="chip-tel ${i ? '' : 'on'}" data-tel="${esc(fmtTel(t))}">${esc(fmtTel(t))}</button>`).join('')}` : '';
        } catch (ex) { if (!ex || ex.name !== 'AbortError') showErr(ex); }
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const nm = name.value.trim(); const d = telDigits(tel.value);
        let bad = false;
        if (!nm) { setFieldErr(sheet, 'ctname', '이름을 입력해 주세요'); bad = true; }
        if (!tel.value.trim()) { setFieldErr(sheet, 'cttel', '전화번호를 입력해 주세요'); bad = true; }
        else if (!/^\+?\d{3,20}$/.test(d)) { setFieldErr(sheet, 'cttel', '전화번호를 정확히 입력해 주세요 (예: 010-1234-5678)'); bad = true; }
        if (bad) return;
        close();
        if (S.room !== R) return;
        sendContactMsg({ name: nm.slice(0, 60), phones: [d] });
      };
    },
  });
}

async function sendFileMsg(file, retryMsg, room) {
  const R = room || S.room;
  if (!R) return;
  if (!retryMsg) {
    if (!file.size) { toast(`‘${file.name}’ 은(는) 빈 파일이라 보낼 수 없어요`, { error: true }); return; }
    if (file.size > FILE_MAX) { toast(`‘${file.name}’ 파일이 너무 커요. 20MB까지 보낼 수 있어요`, { error: true }); return; }
    if (BLOCKED_EXT.test(file.name || '')) { toast('보안을 위해 실행 파일(.exe·.apk 등)은 보낼 수 없어요', { error: true }); return; }
  }
  const tmp = retryMsg || { id: 'tmp-' + (++S.tmpSeq), room_id: R.id, sender_id: S.uid, kind: 'file', file,
    content: JSON.stringify({ name: String(file.name || '파일').slice(0, 200), size: file.size, type: file.type || '' }), created_at: new Date().toISOString() };
  tmp.pending = true; tmp.failed = false;
  if (!retryMsg) R.msgs.push(tmp);
  renderMsgs(); scrollBottom();
  try {
    const real = await api.sendFile(R.id, tmp.file);
    R.msgs = R.msgs.filter((m) => m !== tmp);
    applyToList(real);
    if (S.room === R) { addMessages([real], { forceBottom: true }); renderMsgs(); scrollBottom(); }
  } catch (e) {
    tmp.pending = false; tmp.failed = true;
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

async function sendContactMsg(c, retryMsg) {
  if (!S.room) return;
  const R = S.room;
  const tmp = retryMsg || { id: 'tmp-' + (++S.tmpSeq), room_id: R.id, sender_id: S.uid, kind: 'contact', content: JSON.stringify(c), created_at: new Date().toISOString() };
  tmp.pending = true; tmp.failed = false;
  if (!retryMsg) R.msgs.push(tmp);
  renderMsgs(); scrollBottom();
  try {
    const real = await api.sendContact(R.id, contactOf(tmp));
    R.msgs = R.msgs.filter((m) => m !== tmp);
    applyToList(real);
    if (S.room === R) { addMessages([real], { forceBottom: true }); renderMsgs(); scrollBottom(); }
  } catch (e) {
    tmp.pending = false; tmp.failed = true;
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

// ---------------------------------------------------------------------
// v1.16: 광고 탭 — 관리자가 등록한 이미지를 누르면 광고 링크로 이동
// ---------------------------------------------------------------------
const safeLink = (u) => (/^https?:\/\/\S+$/i.test(String(u || '')) ? String(u) : null);
const linkHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

async function loadAds() {
  try { S.ads = await api.listAds(); S.adsError = null; }
  catch (e) { S.adsError = e.message || '불러오지 못했어요'; S.ads = S.ads || []; }
  S.adsLoaded = true;
  if (S.tab === 'ads' && !S.room && $('#main')) renderMain();
}

function renderAds(head, body) {
  head.innerHTML = `<h1>광고</h1>`;
  if (!S.adsLoaded) { body.innerHTML = '<div class="spinner"></div>'; return; }
  const ads = S.ads || [];
  if (S.adsError && !ads.length) {
    body.innerHTML = `<div class="empty-state" style="padding-top:28px"><b>광고를 불러오지 못했어요</b><p>${esc(S.adsError)}</p><button class="btn sm" data-act="ads-reload">다시 불러오기</button></div>`;
    return;
  }
  if (!ads.length) {
    body.innerHTML = `<div class="empty-state" style="padding-top:28px"><div class="es-icon lav">${ic('gift', 56)}</div><b>아직 광고가 없어요</b><p>${S.me.is_admin ? '더보기 → 관리자 → 운영 → 광고 관리에서 광고를 등록해 보세요.' : '새 소식이 생기면 여기에 보여 드릴게요.'}</p></div>`;
    return;
  }
  body.innerHTML = `<div class="ads-body">${ads.map((a) => `<button class="ad-card" data-act="open-ad" data-id="${esc(a.id)}" aria-label="${esc(a.title || '광고')} 열기">
      <span class="ad-img"><img src="${esc(api.adImageUrl(a.image_path))}" alt="${esc(a.title || '광고')}" loading="lazy"><span class="ad-badge">광고</span></span>
      ${a.title ? `<span class="ad-meta"><b>${esc(a.title)}</b></span>` : ''}</button>`).join('')}</div>`;
}

function openAd(id) {
  const a = (S.ads || []).find((x) => String(x.id) === String(id));
  const url = a && safeLink(a.link_url);
  if (!url) { toast('열 수 없는 링크예요', { error: true }); return; }
  api.adClick(a.id);
  // v1.27: 'noopener' 로 열면 창이 열려도 null 이 돌아와 앱 화면까지 광고로 넘어가던 문제 → 링크를 눌러 새 창으로만 엶
  const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  document.body.appendChild(link); link.click(); link.remove();
}

// ---------- v1.28 관리자: 추가 이모티콘 ----------
// 그림을 정사각형 360px 로 맞춤 (투명 배경 유지). 움직이는 GIF·WebP 는 1MB 이하면 그대로
async function prepareSticker(file) {
  if (!/^image\/(png|webp|gif|jpeg)$/.test(file.type)) throw new Error('PNG·WEBP·GIF·JPG 그림만 올릴 수 있어요');
  if ((file.type === 'image/gif' || file.type === 'image/webp') && file.size <= 1024 * 1024) {
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    const txt = String.fromCharCode(...head);
    const animated = file.type === 'image/gif' ? (txt.match(/\x21\xF9\x04/g) || []).length > 1 || file.size > 60 * 1024 : /ANIM/.test(txt);
    if (animated) return { blob: file, ext: file.type === 'image/gif' ? 'gif' : 'webp' };
  }
  const src = await loadBitmap(file);
  const side = 360; const sc = Math.min(1, side / Math.max(src.width, src.height));
  const w = Math.round(src.width * sc); const h = Math.round(src.height * sc);
  const c = document.createElement('canvas'); c.width = side; c.height = side;
  c.getContext('2d').drawImage(src, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
  let blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.9));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('그림을 읽을 수 없어요');
  if (blob.size > 1024 * 1024) throw new Error('그림이 너무 커요 (1MB 이하)');
  return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'png' };
}
async function showStickersAdmin() {
  let list = [];
  try { list = await api.listCustomStickers(); } catch (e) { showErr(e); return; }
  const cell = (c, i) => `<div class="cst-cell ${c.active ? '' : 'off'}">
      <img src="${esc(api.stickerUrl(c.image_path))}" alt="${esc(c.title || '')}">
      <span class="cst-t">${esc(c.title || '(이름 없음)')}${c.active ? '' : ' · 숨김'}</span>
      <span class="cst-act"><button class="ibtn sm" data-x="left" data-id="${esc(c.id)}" aria-label="앞으로" ${i === 0 ? 'disabled' : ''}>${ic('back', 16)}</button>
        <button class="cst-tb" data-x="toggle" data-id="${esc(c.id)}">${c.active ? '숨기기' : '보이기'}</button>
        <button class="cst-tb danger-text" data-x="del" data-id="${esc(c.id)}">삭제</button></span></div>`;
  openSheet({
    title: '이모티콘 관리',
    body: `<div class="sub-text">그림 파일(PNG·WEBP·GIF)을 고르면 바로 모든 회원의 이모티콘 창 <b>'새 이모티콘'</b> 칸에 나와요. 여러 장을 한 번에 고를 수 있어요.</div>
      <div class="consent-box">· 투명 배경 정사각형 그림 추천 (자동으로 360×360 에 맞춰요) · 움직이는 GIF·WEBP 는 1MB 이하면 그대로 움직여요<br>· <b>직접 만들었거나 상업적으로 써도 되는 그림만</b> 올려 주세요. 다른 회사 캐릭터·연예인 사진·남의 그림은 안 돼요</div>
      <div class="cst-grid" id="cstGrid">${list.length ? list.map(cell).join('') : '<div class="empty-line">아직 올린 이모티콘이 없어요</div>'}</div>
      <input type="file" id="cstFile" accept="image/png,image/webp,image/gif,image/jpeg" multiple hidden>
      <div class="field-err" id="err-cst" style="margin-top:6px"></div>
      <button class="btn" data-x="add" style="margin-top:12px">${ic('plus', 20)}그림 올리기</button>`,
    onMount(sheet) {
      const grid = $('#cstGrid', sheet); const errEl = $('#err-cst', sheet);
      const reload = async () => { list = await api.listCustomStickers(); grid.innerHTML = list.length ? list.map(cell).join('') : '<div class="empty-line">아직 올린 이모티콘이 없어요</div>'; loadCustomStickers(true); };
      $('#cstFile', sheet).onchange = async (e) => {
        const files = [...e.target.files].slice(0, 30); e.target.value = '';
        if (!files.length) return;
        const btn = $('[data-x=add]', sheet); btn.disabled = true;
        let ok = 0; const bad = [];
        for (const [i, f] of files.entries()) {
          btn.innerHTML = `<span class="spin-sm"></span> ${i + 1}/${files.length}`;
          try {
            const p = await prepareSticker(f);
            const path = await api.uploadSticker(p.blob, p.ext);
            await api.adminAddSticker(path, f.name.replace(/\.[^.]+$/, '').slice(0, 30));
            ok++;
          } catch (ex) { bad.push(`${f.name}: ${ex.message}`); }
        }
        btn.disabled = false; btn.innerHTML = `${ic('plus', 20)}그림 올리기`;
        errEl.innerHTML = bad.length ? `${ic('alert', 16, 'flex:none')}${esc(bad.join(' / '))}` : '';
        if (ok) toast(`이모티콘 ${ok}개를 올렸어요`);
        try { await reload(); } catch (ex) { showErr(ex); }
      };
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        if (x.dataset.x === 'add') { $('#cstFile', sheet).click(); return; }
        const c = list.find((y) => String(y.id) === x.dataset.id); if (!c) return;
        x.disabled = true;
        try {
          if (x.dataset.x === 'left') await api.adminMoveSticker(c.id, -1);
          if (x.dataset.x === 'toggle') await api.adminSetSticker(c.id, !c.active);
          if (x.dataset.x === 'del') {
            if (!(await ask('이 이모티콘을 지울까요?', '이모티콘 창에서 사라지고, 이미 보낸 메시지에는 빈 그림으로 보여요. 잠깐만 안 보이게 하려면 숨기기를 쓰세요.', '삭제', true))) { x.disabled = false; return; }
            await api.adminDeleteSticker(c.id); toast('이모티콘을 지웠어요');
          }
          await reload();
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
    },
  });
}

// ---------- 관리자: 광고 관리 ----------
async function showAdsAdmin() {
  let list = [];
  try { list = await api.adminListAds(); } catch (e) { showErr(e); return; }
  const row = (a, i) => `<div class="ad-row ${a.active ? '' : 'off'}">
      <button class="ad-thumb" data-x="edit" data-id="${esc(a.id)}" aria-label="광고 고치기"><img src="${esc(api.adImageUrl(a.image_path))}" alt=""></button>
      <button class="ad-info" data-x="edit" data-id="${esc(a.id)}"><b>${esc(a.title || '(제목 없음)')}</b><span>${esc(linkHost(a.link_url))}</span>
        <span class="ad-stat"><span class="ad-clicks">클릭 ${Number(a.clicks || 0).toLocaleString()}회</span>${a.active ? '표시 중' : '숨김'}</span></button>
      <span class="ad-ord"><button class="ibtn sm" data-x="up" data-id="${esc(a.id)}" aria-label="위로" ${i === 0 ? 'disabled' : ''}>${ic('down', 18, 'transform:rotate(180deg)')}</button>
        <button class="ibtn sm" data-x="down" data-id="${esc(a.id)}" aria-label="아래로" ${i === list.length - 1 ? 'disabled' : ''}>${ic('down', 18)}</button></span></div>`;
  openSheet({
    title: '광고 관리',
    body: `<div class="sub-text">광고 탭에 위에서부터 이 순서대로 보여요. 이미지를 누르면 수정할 수 있어요.</div>
      ${list.length ? `<div class="ad-total">전체 광고 클릭 <b>${list.reduce((t, a) => t + Number(a.clicks || 0), 0).toLocaleString()}회</b> · 광고 ${list.length}개</div>` : ''}
      <div class="ad-list" id="adList">${list.length ? list.map(row).join('') : '<div class="empty-line">아직 등록된 광고가 없어요</div>'}</div>
      <button class="btn" data-x="add" style="margin-top:14px">${ic('plus', 20)}광고 추가</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        const ad = list.find((a) => String(a.id) === x.dataset.id);
        if (x.dataset.x === 'add') { close(); showAdForm(null); }
        if (x.dataset.x === 'edit' && ad) { close(); showAdForm(ad); }
        if ((x.dataset.x === 'up' || x.dataset.x === 'down') && ad) {
          x.disabled = true;
          try { await api.adminMoveAd(ad.id, x.dataset.x === 'up' ? -1 : 1); list = await api.adminListAds(); $('#adList', sheet).innerHTML = list.map(row).join(''); loadAds(); }
          catch (ex) { x.disabled = false; showErr(ex); }
        }
      });
    },
  });
}

function showAdForm(ad) {
  let file = null; let previewUrl = null; let active = ad ? !!ad.active : true;
  openSheet({
    title: ad ? '광고 수정' : '광고 추가',
    body: `${ad ? `<div class="ad-total" style="margin-bottom:10px">이 광고 클릭 <b>${Number(ad.clicks || 0).toLocaleString()}회</b></div>` : ''}<button class="ad-pick ${ad ? 'has' : ''}" data-x="pick" id="adPick">${ad ? `<img src="${esc(api.adImageUrl(ad.image_path))}" alt="">` : ''}
        <span class="ad-pick-hint">${ic('image', 26)}<b>${ad ? '이미지 바꾸기' : '광고 이미지 고르기'}</b><span>가로로 긴 이미지 추천 (예: 1200×600) · 5MB 이하</span></span></button>
      <input type="file" id="adFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
      <div class="field-err" id="err-adimg" style="margin-top:6px"></div>
      <div class="auth-fields" style="margin-top:12px">${fieldHtml('adlink', '링크 주소', { type: 'url', ph: 'https://', max: 2000 })}${fieldHtml('adtitle', '제목 (선택)', { ph: '예: 가을 맞이 할인 이벤트', max: 60, help: '이미지 아래에 작게 보여요' })}</div>
      <div class="card-line"><span class="label">광고 탭에 보이기<span class="sub">끄면 회원에게 보이지 않아요 (삭제되지는 않아요)</span></span>
        <button class="switch ${active ? 'on' : ''}" data-x="active" role="switch" aria-checked="${active}" aria-label="광고 탭에 보이기"></button></div>
      <button class="btn" data-x="save" style="margin-top:18px">${ad ? '저장' : '등록하기'}</button>
      ${ad ? '<button class="btn text danger-text" data-x="delete" style="margin-top:4px">광고 삭제</button>' : ''}`,
    onMount(sheet, close) {
      const link = $('#f-adlink', sheet); const title = $('#f-adtitle', sheet); const pick = $('#adPick', sheet);
      if (ad) { link.value = ad.link_url; title.value = ad.title || ''; }
      link.oninput = () => setFieldErr(sheet, 'adlink', '');
      onSheetGone(sheet, () => { if (previewUrl) URL.revokeObjectURL(previewUrl); });
      $('#adFile', sheet).onchange = (e) => {
        const f = e.target.files[0]; e.target.value = '';
        if (!f) return;
        if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) { $('#err-adimg', sheet).innerHTML = `${ic('alert', 16, 'flex:none')}JPG·PNG·WEBP·GIF 이미지만 쓸 수 있어요`; return; }
        file = f; $('#err-adimg', sheet).innerHTML = '';
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(f);
        pick.classList.add('has');
        const img = $('img', pick);
        if (img) img.src = previewUrl; else pick.insertAdjacentHTML('afterbegin', `<img src="${previewUrl}" alt="">`);
      };
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        if (x.dataset.x === 'pick') $('#adFile', sheet).click();
        if (x.dataset.x === 'active') { active = !active; x.classList.toggle('on', active); x.setAttribute('aria-checked', String(active)); }
        if (x.dataset.x === 'delete') {
          close();
          if (!(await ask('이 광고를 삭제할까요?', '광고 탭에서 사라지고 이미지도 지워져요. 되돌릴 수 없어요.', '삭제', true))) { showAdForm(ad); return; }
          try { await api.adminDeleteAd(ad.id); toast('광고를 삭제했어요'); loadAds(); showAdsAdmin(); } catch (ex) { showErr(ex); }
        }
        if (x.dataset.x === 'save') {
          let url = link.value.trim();
          if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;   // 주소만 적었으면 https:// 붙이기
          let bad = false;
          if (!ad && !file) { $('#err-adimg', sheet).innerHTML = `${ic('alert', 16, 'flex:none')}광고 이미지를 골라 주세요`; bad = true; }
          if (!url) { setFieldErr(sheet, 'adlink', '링크 주소를 입력해 주세요'); bad = true; }
          else if (!safeLink(url)) { setFieldErr(sheet, 'adlink', 'http:// 또는 https:// 로 시작하는 주소를 입력해 주세요'); bad = true; }
          if (bad) return;
          x.disabled = true; x.innerHTML = '<span class="spin-sm"></span>';
          let newPath = null;
          try {
            if (file) {
              const prepared = file.type === 'image/gif' || file.size <= 1.5 * 1024 * 1024 ? { blob: file, ext: file.type.split('/')[1].replace('jpeg', 'jpg') } : await prepareChatImage(file);
              newPath = await api.uploadAdImage(prepared.blob, prepared.ext);
            }
            await api.adminSaveAd({ id: ad ? ad.id : null, title: title.value.trim(), link: url, image: newPath, active });
            if (ad && newPath && ad.image_path !== newPath) api.removeAdImage(ad.image_path);
            close(); toast(ad ? '광고를 저장했어요' : '광고를 등록했어요');
            loadAds(); showAdsAdmin();
          } catch (ex) {
            if (newPath) api.removeAdImage(newPath);
            x.disabled = false; x.textContent = ad ? '저장' : '등록하기'; showErr(ex);
          }
        }
      });
    },
  });
}

// ---------------------------------------------------------------------
// v1.17: 차단 · 신고 · 회원 탈퇴 · 고객 지원 (스토어 등록 필수 기능)
// ---------------------------------------------------------------------
const isBlocked = (id) => !!id && S.blocks.has(id);
async function loadBlocks() {
  if (!api.myBlocks) return;
  try { S.blocks = new Set((await (takePre('blocks') || api.myBlocks())).map((b) => b.id)); }
  catch (e) { console.warn('blocks', e); }   // 데이터베이스가 예전 버전이면 차단 없이
}
function blockedChanged() {
  if (S.room) renderMsgs();
  refreshRoomsSoon();
  if (!S.room) renderMain();
}
async function blockUser(id, name) {
  if (!(await ask(`${name}님을 차단할까요?`, '친구에서 빠지고 1:1 대화·친구 요청·알림이 오지 않아요. 단체방에서는 이 사람의 메시지가 가려져요. 상대에게는 알리지 않아요.', '차단', true))) return false;
  try {
    await api.blockUser(id);
    S.blocks.add(id);
    await loadFriends().catch(() => {});
    S.requests = S.requests.filter((x) => x.id !== id); updateFriendBadge();
    blockedChanged();
    toast(`${name}님을 차단했어요`);
    return true;
  } catch (e) { showErr(e); return false; }
}
async function unblockUser(id, name) {
  try {
    await api.unblockUser(id);
    S.blocks.delete(id);
    blockedChanged();
    toast(`${name}님의 차단을 풀었어요. 대화하려면 친구로 다시 추가해 주세요`);
    return true;
  } catch (e) { showErr(e); return false; }
}

const REPORT_REASONS = [['spam', '스팸·광고'], ['abuse', '욕설·비방·괴롭힘'], ['sexual', '음란하거나 성적인 내용'], ['illegal', '불법 정보 (사기·도박·불법 거래 등)'], ['other', '기타']];
// 신고하기 (m: 메시지 신고, 없으면 사람 신고)
function showReport({ userId, name, m = null }) {
  openSheet({
    title: m ? '메시지 신고' : `${name}님 신고`,
    body: `<p class="sheet-desc">${m ? '이 메시지를' : '이 회원을'} 신고하는 이유를 골라 주세요. 운영자가 확인하고 조치해요. 신고한 사실은 상대에게 알리지 않아요.</p>
      <div class="reason-list" role="radiogroup" aria-label="신고 사유">${REPORT_REASONS.map(([k, l]) => `<label class="reason"><input type="radio" name="reason" value="${k}"><span>${l}</span></label>`).join('')}</div>
      <div class="field-err" id="err-reason"></div>
      <textarea class="input" id="repDetail" maxlength="300" rows="3" placeholder="자세한 내용 (선택)"></textarea>
      ${isBlocked(userId) ? '' : `<label class="agree" style="margin-top:12px"><input type="checkbox" id="repBlock"><span>${esc(name)}님 차단하기</span></label>`}
      <button class="btn danger" data-x="send" style="margin-top:16px">${ic('flag', 18)}신고하기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('change', () => { const e = $('#err-reason', sheet); if (e) e.innerHTML = ''; });
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x="send"]'); if (!x) return;
        const r = $('input[name=reason]:checked', sheet);
        if (!r) { $('#err-reason', sheet).innerHTML = `${ic('alert', 16, 'flex:none')}신고 사유를 골라 주세요`; return; }
        const alsoBlock = $('#repBlock', sheet) && $('#repBlock', sheet).checked;
        x.disabled = true;
        try {
          await api.report({ target: m ? null : userId, message: m ? m.id : null, reason: r.value, detail: $('#repDetail', sheet).value.trim() });
          close();
          if (alsoBlock) {
            await api.blockUser(userId); S.blocks.add(userId);
            await loadFriends().catch(() => {});
            blockedChanged();
            toast(`신고하고 ${name}님을 차단했어요. 운영자가 확인 후 조치할게요`);
          } else toast('신고했어요. 운영자가 확인 후 조치할게요');
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
    },
  });
}

// 차단한 사용자 목록
async function showBlocks() {
  let rows = [];
  try { rows = await api.myBlocks(); } catch (e) { showErr(e); return; }
  S.blocks = new Set(rows.map((b) => b.id));
  openSheet({
    title: '차단한 사용자',
    body: `<p class="sheet-desc">차단을 풀어도 친구로 다시 추가되지는 않아요.</p>
      <div class="block-list">${rows.length ? rows.map((b) => `<div class="mrow" data-id="${esc(b.id)}">${av(b, 40)}
        <div class="meta"><span class="name">${esc(b.display_name)}</span><span class="desc">@${esc(b.username)} · ${fmtDay(b.blocked_at)} 차단</span></div>
        <button class="btn line sm" data-x="unblock" data-id="${esc(b.id)}">차단 해제</button></div>`).join('')
    : '<div class="empty-line">차단한 사용자가 없어요</div>'}</div>`,
    onMount(sheet) {
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x="unblock"]'); if (!x) return;
        const b = rows.find((r) => r.id === x.dataset.id);
        x.disabled = true;
        if (await unblockUser(b.id, b.display_name)) {
          x.closest('.mrow').remove();
          if (!$('.block-list .mrow', sheet)) $('.block-list', sheet).innerHTML = '<div class="empty-line">차단한 사용자가 없어요</div>';
        } else x.disabled = false;
      });
    },
  });
}

// 문의하기
function contactSupport() {
  if (!CONTACT) { toast('운영자가 문의 이메일을 아직 등록하지 않았어요', { error: true }); return; }
  const subject = encodeURIComponent(`[${APP}] 문의`);
  const body = encodeURIComponent(`\n\n----\n아이디: @${S.me ? S.me.username : ''}\n앱 버전: ${VERSION}`);
  location.href = `mailto:${CONTACT}?subject=${subject}&body=${body}`;
}

// 회원 탈퇴
function showWithdraw() {
  openSheet({
    title: '회원 탈퇴',
    body: `<div class="withdraw-info">
        <p><b>탈퇴하면 바로 지워져요</b></p>
        <ul><li>계정, 프로필(이름·사진·상태메시지), 휴대폰 번호</li><li>친구 목록, 차단 목록, 대화방 참여 정보</li><li>알림 설정, 초대 링크</li></ul>
        <p>이미 보낸 메시지는 상대방 대화방에 <b>"(알 수 없음)"</b>으로 남아요. 아래를 선택하면 내가 보낸 메시지·사진·파일도 모두 지워요.</p>
      </div>
      <label class="agree"><input type="checkbox" id="wdWipe"><span>내가 보낸 메시지·사진·파일도 모두 삭제</span></label>
      <div class="field" data-field="wd" style="margin-top:14px"><label for="wdConfirm">확인을 위해 <b>탈퇴</b> 라고 입력해 주세요</label>
        <input class="input" id="wdConfirm" placeholder="탈퇴" autocomplete="off"><div class="field-err" id="err-wd"></div></div>
      <button class="btn danger" data-x="go" style="margin-top:16px" disabled>탈퇴하기</button>
      <p class="foot-note" style="margin-top:12px">탈퇴는 되돌릴 수 없어요. 같은 아이디로 다시 가입할 수는 있어요.</p>`,
    onMount(sheet, close) {
      const inp = $('#wdConfirm', sheet); const go = $('[data-x="go"]', sheet);
      inp.oninput = () => { go.disabled = inp.value.trim() !== '탈퇴'; };
      go.onclick = async () => {
        if (inp.value.trim() !== '탈퇴') return;
        go.disabled = true; go.innerHTML = '<span class="spin-sm"></span>';
        try {
          await detachPush().catch(() => {});
          await api.deleteMyAccount($('#wdWipe', sheet).checked);
          close();
          closeAllSheets();
          leaveApp();
          toast(`탈퇴했어요. 그동안 ${APP}을 이용해 주셔서 고마워요`, { ms: 4000 });
        } catch (e) {
          go.disabled = false; go.textContent = '탈퇴하기';
          showErr(e);
        }
      };
    },
  });
}

// 관리자 강제 탈퇴 확인 (null = 취소, true/false = 보낸 메시지도 삭제할지)
function askAdminDelete(name) {
  return new Promise((resolve) => {
    let done = false;
    const sheet = openSheet({
      title: `${name}님을 강제 탈퇴시킬까요?`,
      body: `<p class="sheet-desc">계정·프로필 사진·친구·대화방 정보가 삭제되고 되돌릴 수 없어요. 보낸 메시지는 "(알 수 없음)"으로 남아요. 이메일로 탈퇴 요청을 받은 경우 요청 내용에 맞게 골라 주세요.</p>
        <label class="agree"><input type="checkbox" id="admWipe"><span>보낸 메시지·사진·파일도 모두 삭제</span></label>
        <div class="two" style="margin-top:18px"><button class="btn gray" data-no>취소</button><button class="btn danger" data-yes>강제 탈퇴</button></div>`,
      onMount(el, close) {
        $('[data-no]', el).onclick = () => close();
        $('[data-yes]', el).onclick = () => { done = true; const w = $('#admWipe', el).checked; close(); resolve(w); };
        onSheetGone(el, () => { if (!done) resolve(null); });
      },
    });
    return sheet;
  });
}

// ---------- 관리자: 금칙어 ----------
async function showWordsAdmin() {
  let words = [];
  try { words = await api.adminGetWords(); } catch (e) { showErr(e); return; }
  openSheet({
    title: '금칙어 관리',
    body: `<p class="sheet-desc">메시지·이름·상태메시지·단체방 이름에 들어간 금칙어는 <b>*</b> 로 가려져요. 쉼표나 줄바꿈으로 구분해 입력하세요. (한 개 30자까지, 영어는 대소문자 구분 없음)</p>
      <textarea class="input" id="wordsBox" rows="9" style="font-size:calc(15px * var(--fs, 1))">${esc(words.join(', '))}</textarea>
      <div class="field-err" id="err-words"></div>
      <div class="foot-note" id="wordsCount" style="text-align:left;margin-top:6px"></div>
      <button class="btn" data-x="save" style="margin-top:14px">저장</button>`,
    onMount(sheet, close) {
      const box = $('#wordsBox', sheet);
      const parse = () => [...new Set(box.value.split(/[,\n]/).map((w) => w.trim()).filter(Boolean))];
      const count = () => { $('#wordsCount', sheet).textContent = `금칙어 ${parse().length}개`; };
      box.oninput = () => { $('#err-words', sheet).innerHTML = ''; count(); };
      count();
      $('[data-x="save"]', sheet).onclick = async (e) => {
        const list = parse();
        const bad = list.find((w) => w.length > 30 || w.includes('*'));
        if (bad) { $('#err-words', sheet).innerHTML = `${ic('alert', 16, 'flex:none')}"${esc(bad.slice(0, 20))}" — 30자까지, * 없이 입력해 주세요`; return; }
        e.currentTarget.disabled = true;
        try { const n = await api.adminSetWords(list); close(); toast(`금칙어 ${n}개를 저장했어요`); }
        catch (ex) { e.currentTarget.disabled = false; showErr(ex); }
      };
    },
  });
}

// v1.15: 채팅방 알림 켜기·끄기 (서버에 저장 → 앱을 닫아도 오는 알림·다른 기기에도 적용)
async function toggleRoomMute(roomId, mute) {
  const prev = isMuted(roomId);
  const apply = (v) => {
    S.muted.set(roomId, v);
    const r = S.rooms.find((x) => x.room_id === roomId); if (r) r.muted = v;
    updateBadges();
    if (S.room && S.room.id === roomId && S.room.info) renderRoomHeader();
    if (S.tab === 'chats' && !S.room && $('#main')) renderMain();
  };
  apply(mute);
  try {
    await api.setRoomMuted(roomId, mute);
    toast(mute ? '이 채팅방 알림을 껐어요' : '이 채팅방 알림을 켰어요');
  } catch (e) { apply(prev); showErr(e); }
}

// ---------------------------------------------------------------------
// v1.11: 공감 (길게 누르기) · 답장 (옆으로 밀기)
// ---------------------------------------------------------------------
const REACTS = [['heart', '❤️', '하트'], ['like', '👍', '좋아요'], ['laugh', '😂', '웃음'], ['wow', '😮', '놀람'], ['sad', '😢', '슬픔'], ['check', '✅', '확인']];

function reactsHtml(m, mine) {
  const R = S.room;
  const r = R && R.reacts && R.reacts.get(m.id);
  if (!r || !r.size || m.kind === 'deleted') return '';
  const counts = new Map();
  for (const e of r.values()) counts.set(e, (counts.get(e) || 0) + 1);
  const my = r.get(S.uid);
  const chips = REACTS.filter(([k]) => counts.has(k)).map(([k, c, l]) => `<button class="rx ${my === k ? 'on' : ''}" data-act="react" data-id="${esc(m.id)}" data-e="${k}" aria-label="${l} ${counts.get(k)}명${my === k ? ', 내가 누름' : ''}"><span class="e">${c}</span>${counts.get(k)}</button>`).join('');
  return `<div class="rx-row ${mine ? 'mine' : ''}">${chips}</div>`;
}

// 방을 열 때·이전 대화를 불러올 때·다시 연결될 때 공감 불러오기 (fromId 이후 것만 새로 맞춤)
async function loadReactions(R, fromId) {
  try {
    const rows = await api.getReactions(R.id, fromId);
    if (S.room !== R) return;
    if (!R.reacts) R.reacts = new Map();
    for (const id of [...R.reacts.keys()]) if (!fromId || id >= fromId) R.reacts.delete(id);
    for (const x of rows) {
      const id = Number(x.message_id);
      let mp = R.reacts.get(id); if (!mp) R.reacts.set(id, (mp = new Map()));
      mp.set(x.user_id, x.emoji);
    }
    renderMsgs();
  } catch (e) { console.warn('reactions', e); }
}

function onReaction(p) {
  const R = S.room;
  if (!R || R.id !== p.room_id) return;
  if (!R.reacts) R.reacts = new Map();
  const id = Number(p.message_id);
  let mp = R.reacts.get(id); if (!mp) R.reacts.set(id, (mp = new Map()));
  if (p.emoji) mp.set(p.user_id, p.emoji); else mp.delete(p.user_id);
  clearTimeout(R.rxTimer);
  R.rxTimer = setTimeout(() => { if (S.room === R) renderMsgs(); }, 60);
}

async function toggleReact(m, key) {
  const R = S.room;
  if (!R || !isNum(m.id) || m.kind === 'deleted' || m.kind === 'system') return;
  if (!R.reacts) R.reacts = new Map();
  let mp = R.reacts.get(m.id); if (!mp) R.reacts.set(m.id, (mp = new Map()));
  const prev = mp.get(S.uid) || null;
  const next = prev === key ? null : key;
  if (next) mp.set(S.uid, next); else mp.delete(S.uid);
  renderMsgs();
  try { await api.react(m.id, next); }
  catch (e) {
    if (prev) mp.set(S.uid, prev); else mp.delete(S.uid);
    if (S.room === R) renderMsgs();
    showErr(e);
  }
}

// 공감한 사람 (길게 눌렀을 때 메뉴에 보여 줌)
function reactWhoHtml(m) {
  const r = S.room && S.room.reacts && S.room.reacts.get(m.id);
  if (!r || !r.size) return '';
  const name = (u) => (u === S.uid ? '나' : (profileOf(u) || {}).display_name || '(알 수 없음)');
  const parts = REACTS.map(([k, c]) => { const who = [...r].filter(([, e]) => e === k).map(([u]) => name(u)); return who.length ? `<span class="w"><span class="e">${c}</span>${esc(who.join(', '))}</span>` : ''; }).filter(Boolean);
  return `<div class="rx-who">${parts.join('')}</div>`;
}

// ---------- 답장 ----------
function snippetOf(m) {
  if (!m) return '';
  if (m.missing) return '원본 메시지를 볼 수 없어요';
  if (m.kind === 'deleted') return '삭제된 메시지예요';
  if (m.sender_id !== S.uid && isBlocked(m.sender_id) && !isNoticeRoom()) return '차단한 사용자의 메시지예요';
  if (m.kind === 'image') return '사진';
  if (m.kind === 'sticker') return '이모티콘';
  if (m.kind === 'file') { const f = fileOf(m); return f ? `파일: ${f.name}` : '파일'; }
  if (m.kind === 'contact') { const c = contactOf(m); return c ? `연락처: ${c.name}` : '연락처'; }
  return String(m.content || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
function senderLabel(m) {
  if (!m || m.missing) return '답장';
  if (isNoticeRoom()) return `${APP} 운영팀`;
  if (m.sender_id === S.uid) return '나';
  const p = profileOf(m.sender_id);
  return p ? p.display_name : '(알 수 없음)';
}
function findMsg(id) {
  const R = S.room; if (!R || id == null) return null;
  return (R.byId && R.byId.get(String(id))) || R.msgs.find((x) => String(x.id) === String(id)) || (R.refs && R.refs.get(Number(id))) || null;
}
// 화면에 없는 원본은 모아서 한 번에 불러옴
function needRef(id) {
  const R = S.room; if (!R) return;
  id = Number(id);
  R.refs = R.refs || new Map(); R.refWant = R.refWant || new Set();
  if (R.refs.has(id) || R.refWant.has(id)) return;
  R.refWant.add(id);
  clearTimeout(R.refTimer);
  R.refTimer = setTimeout(async () => {
    const ids = [...R.refWant].filter((x) => !R.refs.has(x)).slice(0, 100);
    try {
      const rows = await api.getMessagesByIds(R.id, ids);
      rows.forEach((r) => R.refs.set(Number(r.id), r));
      ids.forEach((x) => { if (!R.refs.has(x)) R.refs.set(x, { id: x, missing: true }); });
    } catch (e) { console.warn('reply refs', e); }
    R.refWant.clear();
    if (S.room === R) renderMsgs();
  }, 30);
}
function quoteHtml(m) {
  const o = findMsg(m.reply_to);
  if (!o) { needRef(m.reply_to); return `<span class="quote" data-act="jump-reply" data-id="${esc(m.reply_to)}"><b>답장</b><span>원본 메시지를 불러오는 중이에요</span></span>`; }
  return `<span class="quote ${o.kind === 'deleted' || o.missing ? 'gone' : ''}" data-act="jump-reply" data-id="${esc(o.id)}"><b>${esc(senderLabel(o))}</b><span>${esc(snippetOf(o))}</span></span>`;
}
function jumpTo(id) {
  const el = $(`#msgs .mw[data-k="${CSS.escape(String(id))}"]`);
  if (!el) { toast('위로 올려 이전 대화를 더 불러오면 원본을 볼 수 있어요'); return; }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1600);
}

function startReply(m) {
  const R = S.room;
  if (!R || !m || !isNum(m.id) || m.kind === 'deleted' || m.kind === 'system' || isNoticeRoom() || !$('#msgInput')) return;
  if (R.editing) cancelEdit();   // v1.29: 수정 중이었으면 그만두고 답장
  const wasBottom = R.atBottom;
  R.replyTo = m.id;
  renderReplyBar();
  if (wasBottom) requestAnimationFrame(() => scrollBottom());   // 답장 줄이 생겨도 맨 아래 유지
  const ta = $('#msgInput'); if (ta) ta.focus();
}
function renderReplyBar() {
  const comp = $('#composer'); if (!comp) return;
  const R = S.room;
  const m = R && R.replyTo ? findMsg(R.replyTo) : null;
  let bar = $('#replyBar');
  if (!m || m.kind === 'deleted') { if (R) R.replyTo = null; if (bar) bar.remove(); return; }
  const who = senderLabel(m);
  if (!bar) { comp.insertAdjacentHTML('afterbegin', '<div class="reply-bar" id="replyBar"></div>'); bar = $('#replyBar'); }
  bar.innerHTML = `<span class="rb-ic">${ic('reply', 18)}</span><div class="rb-t"><b>${esc(who === '나' ? '나에게 답장' : `${who}님에게 답장`)}</b><span>${esc(snippetOf(m))}</span></div>
    <button class="ibtn sm" data-act="cancel-reply" aria-label="답장 취소">${ic('x', 18)}</button>`;
}
function cancelReply() { if (S.room) S.room.replyTo = null; renderReplyBar(); }

// ---------- v1.29: 내가 보낸 글 수정 (보낸 지 24시간 안, 글 메시지만) ----------
const EDIT_WINDOW = 24 * 3600 * 1000;
function canEdit(m) {
  if (!m || !S.room || m.kind !== 'text' || !isNum(m.id) || m.pending || m.failed || !$('#msgInput')) return false;
  if (isNoticeRoom()) return !!(api.adminEditNotice && S.me && S.me.is_admin);   // v1.40: 공지는 관리자 누구나, 기간 제한 없음
  return !!(api.editMessage && m.sender_id === S.uid && Date.now() - Date.parse(m.created_at) < EDIT_WINDOW);
}
function startEdit(m) {
  const R = S.room; if (!canEdit(m)) return;
  if (R.replyTo) cancelReply();
  if (R.pick) unpickSticker();
  toggleStickers(false);   // 수정 중에는 이모티콘·사진 버튼을 숨김 (글만 고칠 수 있게)
  const ta = $('#msgInput');
  if (!R.editing) R.editDraft = ta.value;   // v1.40: 쓰던 글은 보관했다가 수정이 끝나면 되돌려 놓음
  R.editing = m;
  ta.value = m.content; ta.dispatchEvent(new Event('input'));
  renderEditBar();
  ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch { /* 없음 */ }
  $('#sendBtn').disabled = false;
  $('#sendBtn').setAttribute('aria-label', '수정 저장');
}
function renderEditBar() {
  const comp = $('#composer'); if (!comp) return;
  const R = S.room;
  let bar = $('#editBar');
  if (!R || !R.editing) { if (bar) bar.remove(); const sb = $('#sendBtn'); if (sb) sb.setAttribute('aria-label', '보내기'); comp.classList.remove('editing'); return; }
  if (!bar) { comp.insertAdjacentHTML('afterbegin', '<div class="reply-bar edit-bar" id="editBar"></div>'); bar = $('#editBar'); }
  comp.classList.add('editing');
  bar.innerHTML = `<span class="rb-ic">${ic('pencil', 18)}</span><div class="rb-t"><b>${isNoticeRoom() ? '공지 수정' : '메시지 수정'}</b><span>${esc(snippetOf(R.editing))}</span></div>
    <button class="ibtn sm" data-act="cancel-edit" aria-label="수정 취소">${ic('x', 18)}</button>`;
}
function cancelEdit() {
  const R = S.room; if (!R || !R.editing) return;
  R.editing = null;
  const ta = $('#msgInput'); if (ta) { ta.value = R.editDraft || ''; ta.dispatchEvent(new Event('input')); }
  R.editDraft = '';
  renderEditBar();
}
async function saveEdit() {
  const R = S.room; const m = R && R.editing; if (!m) return;
  const ta = $('#msgInput'); const text = ta ? ta.value.trim() : '';
  const notice = isNoticeRoom();
  if (!text) { toast(`내용을 입력해 주세요. 지우려면 ${notice ? '공지' : '메시지'}를 길게 눌러 삭제를 고르세요`, { error: true }); return; }
  if (text === m.content) { cancelEdit(); return; }
  if (!notice && Date.now() - Date.parse(m.created_at) >= EDIT_WINDOW) { cancelEdit(); toast('보낸 지 24시간이 지난 메시지는 수정할 수 없어요', { error: true }); return; }
  const btn = $('#sendBtn'); if (btn) btn.disabled = true;
  try {
    const r = notice ? await api.adminEditNotice(m.id, text) : await api.editMessage(m.id, text);
    m.content = (r && r.content) || text; m.edited_at = (r && r.edited_at) || new Date().toISOString();
    const ref = R.refs && R.refs.get(Number(m.id)); if (ref) { ref.content = m.content; ref.edited_at = m.edited_at; }
    R.editing = null;
    if (ta) { ta.value = R.editDraft || ''; ta.dispatchEvent(new Event('input')); }
    R.editDraft = '';
    renderEditBar();
    if (S.room === R) renderMsgs();
    const last = [...R.msgs].reverse().find((x) => isNum(x.id) && x.kind !== 'system' && x.kind !== 'deleted');
    if (last && last.id === m.id) { const rr = S.rooms.find((x) => x.room_id === R.id); if (rr) { rr.last_message = m.content.slice(0, 100); scheduleMain(); } }
    toast(notice ? '공지를 수정했어요' : '메시지를 수정했어요');
  } catch (e) {
    if (btn) btn.disabled = false;
    if (notice && /공지를 찾을 수 없어요/.test((e && e.message) || '')) {   // v1.40: 그사이 다른 관리자가 지움
      markDeleted(R.id, m.id); if (R.editing) cancelEdit();
      toast('다른 관리자가 이 공지를 삭제했어요', { error: true }); return;
    }
    showErr(e);
  }
}

// 옆으로 밀어서 답장 (상대 글은 오른쪽으로, 내 글은 왼쪽으로)
function wireSwipeReply(box, cancelLp, msgOf) {
  let sw = null;
  const reset = (s) => {
    s.el.classList.remove('swiping'); s.el.style.transform = '';
    s.mw.style.removeProperty('--sw'); s.mw.classList.remove('sw-on', 'sw-mine');
    const icn = $('.sw-ic', s.mw); if (icn) icn.remove();
  };
  box.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.pointerType === 'mouse' || isNoticeRoom() || !$('#msgInput')) return;   // v1.53: 마우스로 끌면 글자 선택 (밀어서 답장은 손가락만)
    const el = e.target.closest('.msg'); if (!el) return;
    const m = msgOf(el);
    if (!m || !isNum(m.id) || m.kind === 'deleted' || m.kind === 'system') return;
    sw = { x: e.clientX, y: e.clientY, el, mw: el.closest('.mw'), m, dir: el.classList.contains('mine') ? -1 : 1, on: false, d: 0, pid: e.pointerId };
  });
  box.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    const dx = (e.clientX - sw.x) * sw.dir; const dy = e.clientY - sw.y;
    if (!sw.on) {
      if ($('.sheet-back')) { sw = null; return; }   // 길게 눌러 메뉴가 열렸으면 밀기 안 함
      if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) { sw = null; return; }
      if (!(dx > 12 && dx > Math.abs(dy) * 1.4)) return;
      sw.on = true; cancelLp();
      sw.el.classList.add('swiping');
      sw.mw.classList.add('sw-on'); if (sw.dir < 0) sw.mw.classList.add('sw-mine');
      sw.mw.insertAdjacentHTML('beforeend', `<span class="sw-ic">${ic('reply', 18)}</span>`);
      try { sw.el.setPointerCapture(e.pointerId); } catch { /* 없음 */ }
    }
    const d = Math.max(0, Math.min(dx - 12, 84));
    sw.d = d;
    sw.el.style.transform = `translateX(${d * sw.dir}px)`;
    sw.mw.style.setProperty('--sw', Math.min(1, d / 56).toFixed(2));
    if (!sw.buzz && d >= 56) { sw.buzz = true; try { navigator.vibrate?.(10); } catch { /* 없음 */ } }
  });
  const end = () => {
    if (!sw) return;
    const s = sw; sw = null;
    if (!s.on) return;
    reset(s);
    if (S.room) { S.room.suppressClick = true; setTimeout(() => { if (S.room) S.room.suppressClick = false; }, 400); }
    if (s.d >= 56) startReply(s.m);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
}

// ---------------------------------------------------------------------
// 실시간 이벤트
// ---------------------------------------------------------------------
function onMessage(m) {
  if (S.room && m.room_id === S.room.id) {
    addMessages([m], { forceBottom: m.sender_id === S.uid });
    if (!document.hidden) markReadSoon();
  }
  if (applyToList(m)) maybeNotify(m);
  else refreshRoomsSoon().then(() => maybeNotify(m));
}

function onMemberUpdate(row) {
  if (S.room && row.room_id === S.room.id) {
    const mb = S.room.members.find((x) => x.id === row.user_id);
    if (mb) { mb.last_read_id = row.last_read_id; updateReadCounts(); }
    else refreshMembers();
  }
  if (row.user_id === S.uid) {   // 다른 기기에서 읽음
    const r = S.rooms.find((x) => x.room_id === row.room_id);
    if (r && r.unread) { r.unread = 0; updateBadges(); scheduleMain(); }
  }
}

function onStatus(status) {
  S.rtUp = status === 'SUBSCRIBED';
  if (status === 'SUBSCRIBED') {
    if (S.wasSubscribed) catchUp({ force: true });
    S.wasSubscribed = true;
  }
}

// v1.27: 짧은 시간에 여러 번 불려도 한 번만 (화면 복귀·인터넷 연결·실시간 재연결이 겹칠 때)
let lastCatch = 0;
async function catchUp({ force = false, periodic = false } = {}) {
  if (!S.entered || !$('#main')) return;
  if (!force && Date.now() - lastCatch < 8000) return;
  lastCatch = Date.now();
  refreshRoomsSoon();
  loadRequests();
  if (S.room) {
    const R = S.room;
    // v1.19: 실시간으로 받은 것 말고 '서버에서 마지막으로 받아 온 번호' 다음부터 다시 받음
    //        → 다른 기기에서 보낸 내 메시지(실시간으로 오지 않음)도 빠짐없이 채워짐
    const lastReal = [...R.msgs].reverse().find((m) => isNum(m.id));
    const from = R.syncedId != null ? R.syncedId : (lastReal ? lastReal.id : 0);
    try {
      const fresh = await api.getMessagesAfter(R.id, from, !!(R.info && R.info.is_notice));
      if (S.room === R) {
        if (fresh.length) R.syncedId = Math.max(from, ...fresh.map((m) => Number(m.id) || 0));
        addMessages(fresh);
        // v1.27: 정기 확인 때는 꼭 필요한 것만 (참여자 정보는 입장·퇴장이 있을 때, 공감은 새 메시지가 있을 때)
        if (!periodic || fresh.some((m) => m.kind === 'system')) refreshMembers(); else refreshReads();
        if (!periodic || fresh.length) { markReadSoon(); const first = R.msgs.find((m) => isNum(m.id)); if (first) loadReactions(R, first.id); }
      }
    } catch (e) { console.warn(e); }
    syncChanges(R);
  }
}
// v1.29: 실시간 연결이 쉬는 동안(화면 꺼짐·인터넷 끊김) 놓친 '수정·삭제' 를 채움
//        기준 시각은 서버가 붙인 시각만 사용 (휴대폰 시계가 틀려도 빠지지 않게)
async function syncChanges(R) {
  if (!api.getChangedSince || !R || R.chgBusy) return;
  const real = R.msgs.filter((m) => isNum(m.id));
  if (!real.length) return;
  const later = (a, b) => { const d = Date.parse(a) - Date.parse(b); return d > 0 || (d === 0 && a > b); };
  const stamp = (m) => [m.created_at, m.edited_at, m.deleted_at].filter(Boolean).reduce((a, b) => (later(b, a) ? b : a));
  let since = R.chgAt;
  if (!since) since = real.map(stamp).reduce((a, b) => (later(b, a) ? b : a));
  R.chgBusy = true;
  try {
    const rows = await api.getChangedSince(R.id, real[0].id, since);
    for (const x of rows) {
      const t = stamp(x); if (later(t, since)) since = t;
      if (S.room !== R) continue;
      if (x.kind === 'deleted') markDeleted(R.id, x.id);
      else if (x.edited_at) {
        const cur = R.msgs.find((y) => y.id === x.id);
        if (cur && (cur.content !== x.content || cur.edited_at !== x.edited_at)) onEdited({ id: x.id, room_id: R.id, content: x.content, edited_at: x.edited_at, last: false });
      }
    }
    R.chgAt = since;
  } catch (e) { console.warn(e); } finally { R.chgBusy = false; }
}

// v1.46: 이 창을 지금 보고 있는지 — PC는 창이 앞에 있고 사용 중일 때만 (서비스 워커의 알림 기준과 같음)
function winActive() {
  if (document.hidden) return false;
  if (!IS_PC) return true;
  try { return document.hasFocus(); } catch { return true; }
}
function maybeNotify(m) {
  if (!S.entered || m.sender_id === S.uid || m.kind === 'system') return;
  if (isMuted(m.room_id)) return;   // v1.15: 알림 꺼 둔 방
  if (isBlocked(m.sender_id)) return;   // v1.17: 차단한 사람
  const inRoom = S.room && S.room.id === m.room_id;
  const active = winActive();   // v1.46: PC는 '지금 이 창을 쓰는 중'일 때만 (다른 프로그램을 쓰는 중이면 컴퓨터 알림으로)
  if (inRoom && active && !S.locked) return;
  const sender = profileOf(m.sender_id);
  const r = S.rooms.find((x) => x.room_id === m.room_id);
  const name = r && r.is_notice ? `${APP} 운영팀` : (sender ? sender.display_name : '새 메시지');
  const title = r && r.is_group ? `${name} · ${roomName(r, r.members || [])}` : name;
  const text = KIND_LABEL[m.kind] ? previewText(KIND_LABEL[m.kind]) : m.content;

  if (!active) {
    if (S.pushOn) return; // 서버 알림(Web Push)이 대신 보여 줌
    if (WIN_ROOM && !inRoom) return;   // v1.46: PC 대화방 창은 자기 방만 (다른 방 알림은 끼리톡 창이)
    if (localNotifOk()) {
      const [nt, nb] = notifContent(title, text.slice(0, 120));   // v1.39: 알림 내용 설정
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(nt, {
        body: nb, tag: m.room_id, renotify: true,
        icon: './icons/icon-192.png', badge: './icons/badge-72.png',
        data: { url: './#/room/' + m.room_id },
      })).catch(() => {});
    }
  } else if (S.locked) {   // v1.46: 잠겨 있으면 내용은 보여 주지 않고 소리와 개수만
    S.lockNew = (S.lockNew || 0) + 1; updateLockNew();
    alertFeedback();
  } else {
    toastMsg({ person: r && r.is_notice ? null : (sender || { id: m.sender_id, display_name: '?' }), title, body: text.split('\n')[0], onClick: () => goRoom(m.room_id) });
    alertFeedback();   // v1.22: 앱을 보고 있을 때 고른 알림 소리·진동
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.entered) return;
  if (!$('#main')) return;
  touchLastSeen();
  catchUp({ force: true });
  if (S.room) markReadSoon();
});
window.addEventListener('online', () => { setOffline(false); catchUp(); });
// 놓친 실시간 알림이 있어도 맞춰지도록 화면이 켜져 있을 때 확인
//   v1.27: 실시간 연결이 살아 있으면 5분마다, 끊겨 있으면 90초마다 (서버 요청·데이터 절약)
setInterval(() => {
  if (!S.entered || document.hidden || !$('#main')) return;
  if (Date.now() - lastCatch >= (S.rtUp ? 300000 : 90000)) catchUp({ periodic: true });
}, 30000);
window.addEventListener('offline', () => setOffline(true));

// ---------------------------------------------------------------------
// 시트들: 프로필, 친구 추가, 새 채팅, 방 메뉴 등
// ---------------------------------------------------------------------
async function showProfile(id) {
  const isMe = id === S.uid;
  if (!isMe) await loadFriends().catch(() => {});
  const p = isMe ? S.me : profileOf(id);
  if (!p) { toast('알 수 없는 사용자예요', { error: true }); return; }
  const fr = S.friends.find((f) => f.id === id);
  const isFriend = !!fr;
  const canChat = isFriend && fr.mutual !== false;
  openSheet({
    title: '프로필', closeOnly: true,
    body: `<div class="profile-card">${hasPhoto(p) ? `<button class="pav-zoom" data-x="photo" aria-label="프로필 사진 크게 보기">${av(p, 116)}</button>` : av(p, 116)}<div class="pname">${esc(p.display_name)}</div>
      ${p.username ? `<div class="pid">@${esc(p.username)}</div>` : ''}
      ${p.status_message ? `<div class="pstatus">${esc(p.status_message)}</div>` : ''}</div>
      ${isMe ? `<button class="btn" data-x="edit" style="margin-top:24px">${ic('pencil', 18)}프로필 편집</button>`
    : `<div class="two" style="margin-top:24px"><button class="btn" data-x="chat" style="font-size:calc(15px * var(--fs, 1))" ${canChat ? '' : 'disabled'}>${ic('chat', 20)}1:1 채팅</button>
        ${isFriend ? '<button class="btn line" data-x="unfriend" style="font-size:calc(15px * var(--fs, 1));color:var(--ink2)">친구 삭제</button>' : `<button class="btn soft" data-x="befriend" style="font-size:calc(15px * var(--fs, 1))">${ic('userplus', 18)}친구 추가</button>`}</div>
      ${canChat ? '' : `<div class="note-mint" style="margin-top:12px">${ic('lock', 18)}<span>${isFriend
    ? `상대방도 나를 친구로 추가하면 1:1 채팅을 할 수 있어요. 내 아이디 <b>@${esc(S.me.username)}</b> 를 알려 주세요.`
    : '서로 친구로 추가해야 1:1 채팅을 할 수 있어요.'}</span></div>`}
      ${api.report ? `<div class="prof-safety">${isBlocked(id) ? `<button data-x="unblock">${ic('userx', 16)}차단 해제</button>` : `<button data-x="block">${ic('userx', 16)}차단</button>`}<button data-x="report">${ic('flag', 16)}신고</button></div>` : ''}`}`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        const act = x.dataset.x;
        try {
          if (act === 'edit') { close(); showEditProfile(); }
          if (act === 'photo') showAvatarBig(p);   // v1.32: 프로필 사진 크게 보기 (닫으면 프로필로 돌아옴)
          if (act === 'chat') { x.disabled = true; const rid = await api.openDM(id); close(); goRoom(rid); }
          if (act === 'befriend') { await api.addFriend(id); await loadFriends(); loadSuggestions(); close(); friendAddedToast(id, p.display_name); }
          if (act === 'block') { close(); await blockUser(id, p.display_name); }
          if (act === 'unblock') { close(); await unblockUser(id, p.display_name); }
          if (act === 'report') { close(); showReport({ userId: id, name: p.display_name }); }
          if (act === 'unfriend') {
            close();
            if (!(await ask(`${p.display_name}님을 친구에서 삭제할까요?`, '삭제해도 대화방은 그대로 남아요.', '삭제', true))) return;
            await api.removeFriend(id); await loadFriends(); toast(`${p.display_name}님을 친구에서 삭제했어요`);
          }
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
    },
  });
}

function showAddFriend() {
  openSheet({
    title: '친구 추가',
    body: `<form id="findForm" class="find-row"><div class="find-input" id="findBox">${ic('search', 20, 'flex:none;color:var(--ink3)')}<input name="q" placeholder="아이디 또는 휴대폰 번호" autocapitalize="off" spellcheck="false" autocomplete="off"></div>
        <button class="find-btn" type="submit">검색</button></form>
      <div id="findResult"><div class="idle-text">친구의 아이디나 휴대폰 번호로 찾아보세요.<br>내 아이디는 <b>@${esc(S.me.username)}</b> 이에요.</div>
        <button class="btn soft" data-x="invite" style="font-size:calc(15px * var(--fs, 1))">${ic('share', 20)}초대 링크·QR로 친구 추가</button></div>`,
    onMount(sheet, close) {
      const form = $('#findForm', sheet); const out = $('#findResult', sheet); const box = $('#findBox', sheet);
      setTimeout(() => form.q.focus(), 50);
      form.q.oninput = () => box.classList.remove('err');
      sheet.addEventListener('click', (e) => {
        if (e.target.closest('[data-x=invite]')) { close(); showInvite(); }
      });
      form.onsubmit = async (e) => {
        e.preventDefault();
        const raw = form.q.value.trim();
        const ph = normPhone(raw);
        const q = ph || raw.replace(/^@/, '').toLowerCase();
        if (!q) { box.classList.add('err'); out.innerHTML = `<div class="field-err" style="padding:10px 4px 30px">${ic('alert', 16)}아이디 또는 휴대폰 번호를 입력해 주세요</div>`; return; }
        form.q.blur();   // 휴대폰 키보드를 내려서 결과가 가려지지 않게
        out.innerHTML = '<div class="spinner"></div>';
        try {
          const u = await api.findUser(q);
          if (!u) {
            box.classList.add('err');
            toast(ph ? '그 번호로 찾을 수 있는 회원이 없어요' : `‘${q}’ 아이디를 찾을 수 없어요`, { error: true });
            out.innerHTML = ph
              ? `<div class="field-err" style="padding:10px 4px 0">${ic('alert', 16)}${esc(fmtPhone(ph))} 번호로 찾을 수 있는 회원이 없어요</div><div class="help" style="padding:6px 4px 30px">번호를 등록하지 않았거나 ‘번호로 나를 찾을 수 있게’를 꺼 둔 회원은 찾을 수 없어요. 아이디로 검색해 보세요.</div>`
              : `<div class="field-err" style="padding:10px 4px 30px">${ic('alert', 16)}‘${esc(q)}’ 아이디를 찾을 수 없어요</div>`;
            return;
          }
          cacheProfile(u);
          setTimeout(() => out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
          const isMe = u.id === S.uid; const isFriend = S.friends.some((f) => f.id === u.id);
          // v1.27: 번호로 찾았거나 갓 만든 계정이면 주의 안내 (번호는 문자 인증을 하지 않아서 다른 사람이 등록했을 수도 있음)
          const days = u.created_at ? Math.max(0, Math.floor((Date.now() - Date.parse(u.created_at)) / 864e5)) : null;
          const isNew = days != null && days < 7;
          const caution = !isMe && !isFriend && (ph || isNew)
            ? `<div class="safe-note">${ic('shield', 16, 'flex:none')}<span>${ph ? '휴대폰 번호는 문자 인증을 하지 않아서 다른 사람이 등록했을 수도 있어요. ' : ''}아는 사람이 맞는지 이름·아이디를 꼭 확인하세요.${isNew ? ` <b>${days < 1 ? '오늘' : days + '일 전'} 가입한 계정</b>이에요.` : ''}</span></div>` : '';
          out.innerHTML = `<div class="found">${av(u, 76)}<div class="fn">${esc(u.display_name)}</div><div class="fid">@${esc(u.username)}</div>
            ${u.status_message ? `<div class="fst">${esc(u.status_message)}</div>` : ''}${caution}
            <div class="act">${isMe ? '<div class="itsme"><span class="chip me">나</span>내 아이디예요</div>'
    : isFriend ? `<div class="already">${ic('check', 18)}이미 친구예요</div>`
      : `<button class="btn" data-add style="height:52px">${ic('userplus', 20)}친구 추가</button>`}</div></div>`;
          const add = $('[data-add]', out);
          if (add) add.onclick = async () => {
            add.disabled = true;
            try { await api.addFriend(u.id); await loadFriends(); loadSuggestions(); close(); friendAddedToast(u.id, u.display_name); }
            catch (ex) { add.disabled = false; showErr(ex); }
          };
        } catch (ex) { out.innerHTML = ''; showErr(ex); }
      };
    },
  });
}

// 휴대폰 연락처 고르기 지원 여부 (연락처 보내기에서 사용)
const pickerSupported = () => (IN_APP && knHas('pickContact')) || 'contacts' in navigator && 'ContactsManager' in window && typeof navigator.contacts.select === 'function';

// ---------- 내 휴대폰 번호 ----------
function showPhone() {
  const cur = S.phone || null;
  let findable = cur ? cur.findable !== false : true;
  openSheet({
    title: '휴대폰 번호',
    body: `<div class="sub-text">번호를 등록하면 친구가 휴대폰 번호로 나를 찾아 추가할 수 있어요.</div>
      <div class="consent-box"><b>[선택] 휴대폰 번호 수집·이용 동의</b><br>목적: 번호로 친구 찾기 · 항목: 휴대폰 번호 · 보관: 직접 지우거나 탈퇴할 때까지<br>동의하지 않아도(번호를 등록하지 않아도) ${esc(APP)}을 이용할 수 있어요.</div>
      <div class="auth-fields">${fieldHtml('phone', '휴대폰 번호', { type: 'tel', ph: '010-1234-5678', auto: 'tel', max: 16 })}</div>
      <div class="card-line"><span class="label">번호로 나를 찾을 수 있게<span class="sub">끄면 휴대폰 번호로 검색해도 내가 나오지 않아요</span></span>
        <button class="switch ${findable ? 'on' : ''}" data-x="find" role="switch" aria-checked="${findable}" aria-label="번호로 나를 찾을 수 있게"></button></div>
      <div id="claimBox"></div>
      <button class="btn" data-x="save" style="margin-top:18px">동의하고 저장</button>
      ${cur ? '<button class="btn text" data-x="remove" style="margin-top:4px">번호 삭제</button>' : ''}
      <div class="foot-note" style="margin-top:10px">번호는 다른 회원에게 보이지 않아요. 관리자만 확인할 수 있어요.</div>`,
    onMount(sheet, close) {
      const input = $('#f-phone', sheet);
      if (cur) input.value = fmtPhone(cur.phone);
      const claimBox = $('#claimBox', sheet);
      input.oninput = () => { setFieldErr(sheet, 'phone', ''); claimBox.innerHTML = ''; };
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        if (x.dataset.x === 'claim') {   // v1.27: 내 번호를 다른 사람이 먼저 등록했을 때
          const raw = input.value.trim();
          close();
          if (!(await ask('내 번호가 맞나요?', `${fmtPhone(normPhone(raw) || raw)} 번호를 관리자에게 확인 요청해요. 그 번호는 바로 번호 검색에서 숨겨지고, 관리자가 확인하면 1:1 문의로 알려 드려요. 다른 사람의 번호로 요청하면 이용이 제한될 수 있어요.`, '확인 요청'))) return;
          try { await api.claimPhone(raw); toast('확인 요청을 보냈어요. 답변은 더보기 → 1:1 문의에서 볼 수 있어요', { ms: 5000 }); }
          catch (ex) { showErr(ex); }
          return;
        }
        if (x.dataset.x === 'find') {
          findable = !findable;
          x.classList.toggle('on', findable); x.setAttribute('aria-checked', String(findable));
          return;
        }
        if (x.dataset.x === 'remove') {
          close();
          if (!(await ask('휴대폰 번호를 삭제할까요?', '삭제하면 친구가 번호로 나를 찾을 수 없어요.', '삭제', true))) return;
          try { await api.setMyPhone('', true); S.phone = null; renderMain(); toast('휴대폰 번호를 삭제했어요'); } catch (ex) { showErr(ex); }
          return;
        }
        if (x.dataset.x === 'save') {
          const raw = input.value.trim();
          if (!raw) { setFieldErr(sheet, 'phone', '휴대폰 번호를 입력해 주세요'); return; }
          if (!normPhone(raw)) { setFieldErr(sheet, 'phone', '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)'); return; }
          x.disabled = true;
          try {
            const v = await api.setMyPhone(raw, findable);
            S.phone = { phone: v || normPhone(raw), findable };
            close(); renderMain(); toast('휴대폰 번호를 저장했어요');
          } catch (ex) {
            x.disabled = false; setFieldErr(sheet, 'phone', ex.message);
            if (/이미 다른 계정/.test(ex.message) && api.claimPhone) claimBox.innerHTML = `<button class="btn line sm claim-btn" data-x="claim">${ic('flag', 16)}내 번호예요 — 확인 요청하기</button>`;
          }
        }
      });
    },
  });
}

// 추천 친구 (받은 요청에 이미 있는 사람은 빼고)
const sugList = () => S.suggestions.filter((g) => !S.requests.some((q) => q.id === g.id));

// 실시간: 누군가 나를 친구로 추가함
function onFriend(p) {
  loadRequests();
  const person = { id: p.from_id, display_name: p.display_name || '누군가' };
  cacheProfile({ id: p.from_id, display_name: p.display_name, username: p.username });
  const text = `${person.display_name}님이 나를 친구로 추가했어요. 나도 추가하면 대화할 수 있어요`;
  if (!winActive()) {   // v1.46: PC는 이 창을 쓰는 중이 아니면 컴퓨터 알림으로
    if (S.pushOn || WIN_ROOM) return; // 서버 알림이 대신 보여 줌 (PC 대화방 창은 끼리톡 창이)
    if (localNotifOk()) {
      const [nt, nb] = notifContent('친구 요청', text, 'friend');
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(nt, { body: nb, tag: 'friend-' + p.from_id, icon: './icons/icon-192.png', badge: './icons/badge-72.png', data: { url: './#/friends' } })).catch(() => {});
    }
    return;
  }
  if (S.locked) { alertFeedback(); return; }   // v1.46: 잠겨 있으면 내용은 보여 주지 않음
  toastMsg({ person, title: '친구 요청', body: text, onClick: () => go('#/friends') });
  alertFeedback();
}
// 실시간: 단체방에서 내보내짐
function onKicked(p) { kickedOut(p.room_id, p.title); }
function kickedOut(roomId, title) {
  const r = S.rooms.find((x) => x.room_id === roomId);
  const name = title || (r ? roomName(r, r.members || []) : '단체방');
  S.rooms = S.rooms.filter((x) => x.room_id !== roomId);
  updateBadges();
  if (S.room && S.room.id === roomId) {
    closeRoom(); S.fromList = false; S.tab = 'chats'; afterBack(() => location.replace('#/chats'));
  } else if (S.tab === 'chats') scheduleMain();
  toast(`‘${name}’ 채팅방에서 내보내졌어요`, { error: true, ms: 4500 });
}

function friendAddedToast(id, name) {
  const f = S.friends.find((x) => x.id === id);
  if (f && f.mutual) toast(`${name}님과 이제 서로 친구예요. 대화를 시작할 수 있어요`, { ms: 3200 });
  else toast(`${name}님을 친구로 추가했어요. 상대방도 나를 추가하면 대화할 수 있어요`, { ms: 4000 });
}

// 친구 고르기 (새 채팅·초대 공용) — 서로 친구인 사람만

async function pickFriends({ invite = false, exclude = [], fromDm = false } = {}) {
  await loadFriends().catch(() => {});
  return new Promise((resolve) => {
    const list = sortFriends(S.friends.filter((f) => f.mutual !== false && !exclude.includes(f.id)));   // v1.28: ㄱㄴㄷ 순
    const waiting = S.friends.filter((f) => f.mutual === false).length;
    const sel = [];
    let finished = false;
    openSheet({
      title: invite ? '대화상대 초대' : '새 채팅',
      body: `<div class="sub-text">${fromDm ? '고른 친구와 지금 대화 상대가 함께하는 새 단체방이 만들어져요. 지금 1:1 대화방은 그대로 남아요.' : invite ? '채팅방에 초대할 친구를 선택하세요' : '대화할 친구를 선택하세요. 여러 명을 고르면 단체방이 돼요.'}</div>
        <div class="sel-chips" id="selChips" hidden></div>
        ${list.length >= 8 ? `<div class="f-search in-sheet">${ic('search', 18, 'flex:none;color:var(--ink3)')}<input id="pickQ" type="search" placeholder="이름·초성으로 찾기" autocomplete="off" aria-label="친구 검색"></div>` : ''}
        ${list.length ? `<div class="pick-list bleed">${list.map((f) => `<button class="pick" data-pick="${esc(f.id)}" role="checkbox" aria-checked="false">${av(f, 44)}<span class="nm">${esc(f.display_name)}</span><span class="ck">${ic('check', 16)}</span></button>`).join('')}</div>`
    : `<div class="empty-line">${!S.friends.length ? '먼저 친구를 추가해 주세요.' : waiting && S.friends.length === waiting ? '서로 친구인 사람이 아직 없어요.<br>상대방도 나를 친구로 추가해야 대화할 수 있어요.' : '초대할 수 있는 친구가 없어요.'}</div>`}
        ${list.length && waiting ? `<div class="help" style="margin-top:8px">서로 친구인 사람만 보여요 · 대화 대기 ${waiting}명</div>` : ''}
        ${invite ? '' : `<div class="field" id="gWrap" hidden style="margin-top:12px"><label for="groupTitle">단체방 이름</label>
          <input class="input" id="groupTitle" maxlength="20" placeholder="예: 주말 피크닉 모임"><div class="help" id="gHelp">2명 이상과 대화하면 단체방이 만들어져요 · 0/20</div></div>`}
        <button class="btn" id="pickOk" disabled style="margin-top:16px">${invite ? '초대할 친구를 선택하세요' : '친구를 선택하세요'}</button>`,
      onMount(sheet, close) {
        const ok = $('#pickOk', sheet); const gt = $('#groupTitle', sheet); const chips = $('#selChips', sheet);
        const refresh = () => {
          $$('[data-pick]', sheet).forEach((b) => { const on = sel.includes(b.dataset.pick); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
          chips.hidden = !sel.length;
          chips.innerHTML = sel.map((id) => { const f = profileOf(id); return `<button class="sel-chip" data-unpick="${esc(id)}" aria-label="${esc(f.display_name)} 선택 해제">${av(f, 32)}${esc(f.display_name)}${ic('x', 14)}</button>`; }).join('');
          const needName = !invite && sel.length >= 2;
          if (gt) { $('#gWrap', sheet).hidden = !needName; $('#gHelp', sheet).textContent = `2명 이상과 대화하면 단체방이 만들어져요 · ${gt.value.length}/20`; }
          const disabled = !sel.length || (needName && !gt.value.trim());
          ok.disabled = disabled;
          ok.textContent = invite ? (sel.length ? (fromDm ? `${sel.length}명 초대해서 단체방 만들기` : `${sel.length}명 초대하기`) : '초대할 친구를 선택하세요')
            : !sel.length ? '친구를 선택하세요' : sel.length === 1 ? '1:1 채팅 시작' : `${sel.length}명과 단체방 만들기`;
        };
        sheet.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pick]');
          const u = e.target.closest('[data-unpick]');
          const id = b ? b.dataset.pick : u ? u.dataset.unpick : null;
          if (!id) return;
          const i = sel.indexOf(id);
          if (i >= 0) sel.splice(i, 1); else if (b) sel.push(id);
          refresh();
        });
        if (gt) gt.oninput = refresh;
        const pq = $('#pickQ', sheet);
        if (pq) pq.oninput = () => { $$('[data-pick]', sheet).forEach((b) => { b.hidden = !matchFriend(profileOf(b.dataset.pick) || {}, pq.value); }); };
        ok.onclick = () => { finished = true; close(); resolve({ ids: [...sel], title: gt ? gt.value.trim() : '' }); };
        onSheetGone(sheet, () => { if (!finished) resolve(null); });
      },
    });
  });
}

async function newChat() {
  const r = await pickFriends();
  if (!r) return;
  try {
    const rid = r.ids.length === 1 ? await api.openDM(r.ids[0]) : await api.createGroup(r.title, r.ids);
    goRoom(rid);
    refreshRoomsSoon();
  } catch (e) { showErr(e); }
}

// v1.47: 단체방 이름 바꾸기 (방장·관리자) — 저장하면 모든 참여자에게 바로 바뀌어 보임
function showRenameRoom(R) {
  if (!R || S.room !== R || !R.info) return;
  const cur = R.info.title || '';
  const def = roomName({ ...R.info, title: null }, roomOthers());
  openSheet({
    title: '채팅방 이름 바꾸기',
    body: `<p class="sheet-desc" style="margin-top:0">바꾼 이름은 <b>모든 참여자</b>에게 바로 보여요. 방장만 바꿀 수 있어요.</p>
      <div class="field" data-field="rtitle"><input class="input" id="rtInput" maxlength="30" value="${esc(cur)}" placeholder="${esc(def.slice(0, 40))}" autocomplete="off" spellcheck="false" aria-label="채팅방 이름">
        <div class="field-err" id="err-rtitle"></div><div class="help"><span id="rtCount">${[...cur].length}</span>/30 · 비워 두고 저장하면 참여자 이름으로 보여요</div></div>
      <div class="two" style="margin-top:18px"><button class="btn gray" data-close>취소</button><button class="btn" data-x="save" id="rtSave">저장</button></div>`,
    onMount(sheet, close) {
      const inp = $('#rtInput', sheet); const btn = $('#rtSave', sheet);
      inp.addEventListener('input', () => { setFieldErr(sheet, 'rtitle', ''); $('#rtCount', sheet).textContent = String([...inp.value].length); });
      const save = async () => {
        if (btn.disabled) return;
        const v = inp.value.replace(/\s+/g, ' ').trim();
        if ([...v].length > 30) { setFieldErr(sheet, 'rtitle', '30자까지 쓸 수 있어요'); return; }
        btn.disabled = true;
        try {
          const r = await api.renameRoom(R.id, v);
          close();
          onRoomTitle({ room_id: R.id, title: r.title });
          toast(!r.changed ? '이름이 그대로예요' : r.title ? '채팅방 이름을 바꿨어요' : '채팅방 이름을 지웠어요. 참여자 이름으로 보여요');
        } catch (ex) { btn.disabled = false; setFieldErr(sheet, 'rtitle', ex.message || '바꾸지 못했어요'); }
      };
      btn.onclick = save;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
      if (!IS_PC) return;
      setTimeout(() => { try { inp.focus(); inp.select(); } catch { /* 없음 */ } }, 60);
    },
  });
}
// 실시간: 단체방 이름이 바뀜 (내가 바꿨거나 방장이 바꿈)
function onRoomTitle(p) {
  if (!p || typeof p.room_id !== 'string') return;
  const t = typeof p.title === 'string' && p.title ? p.title : null;
  const r = S.rooms.find((x) => x.room_id === p.room_id);
  if (r) { r.title = t; scheduleMain(); saveSnapSoon(); }
  if (S.room && S.room.id === p.room_id && S.room.info) { S.room.info.title = t; renderRoomHeader(); }
}

function showRoomMenu() {
  if (!S.room || !S.room.info || S.room.info.is_notice) return;
  const R = S.room;
  const members = R.members.map((m) => (m.id === S.uid ? S.me : profileOf(m.id)) || { id: m.id, display_name: '(알 수 없음)' })
    .sort((a, b) => (a.id === S.uid ? -1 : b.id === S.uid ? 1 : a.id === R.info.created_by ? -1 : b.id === R.info.created_by ? 1 : 0));
  const canKick = R.info.is_group && (R.info.created_by === S.uid || S.me.is_admin);
  const canRename = canKick && !!api.renameRoom && !dbOutdated();   // v1.47: 방장(또는 관리자)만 이름 바꾸기
  openSheet({
    title: roomName(R.info, roomOthers()),
    body: `<button class="menu-row invite bleed" data-x="invite" style="width:calc(100% + 40px)"><span class="circ">${ic('userplus', 22)}</span><span>대화상대 초대${R.info.is_group ? '' : '<span class="sub">새 단체방으로 만들어져요</span>'}</span></button>
      ${canRename ? `<button class="menu-row invite bleed" data-x="rename" style="width:calc(100% + 40px)"><span class="circ">${ic('pencil', 20)}</span><span>채팅방 이름 바꾸기<span class="sub">${R.info.title ? `지금 이름: ${esc(R.info.title)}` : '지금은 참여자 이름으로 보여요'}</span></span></button>` : ''}
      <div class="card-line mute-line"><span class="label">${ic(isMuted(R.id) ? 'belloff' : 'bell', 20, 'flex:none;vertical-align:-4px;margin-right:8px')}이 채팅방 알림<span class="sub">끄면 새 메시지가 와도 알림이 울리지 않아요. 안 읽은 숫자는 그대로 보여요</span></span>
        <button class="switch ${isMuted(R.id) ? '' : 'on'}" data-x="mute" role="switch" aria-checked="${!isMuted(R.id)}" aria-label="이 채팅방 알림"></button></div>
      ${keepNoteText() ? `<div class="keep-info">${ic('clock', 18, 'flex:none')}<span><b>보관 기간 안내</b>${esc(keepNoteText())}</span></div>` : ''}
      <div class="sec" style="padding:12px 0 4px">참여자 ${members.length}</div>
      <div class="bleed">${members.map((p) => `<div class="menu-row mem"><button class="mem-main" data-x="profile" data-id="${esc(p.id)}">${av(p, 42)}<span style="font-size:calc(15px * var(--fs, 1))">${esc(p.display_name)}</span>${p.id === S.uid ? '<span class="chip me">나</span>' : ''}${R.info.is_group && p.id === R.info.created_by ? '<span class="chip owner">방장</span>' : ''}</button>
        ${canKick && p.id !== S.uid ? `<button class="kick-btn" data-x="kick" data-id="${esc(p.id)}">내보내기</button>` : ''}</div>`).join('')}</div>
      <div class="divider"></div>
      <button class="menu-row leave bleed" data-x="leave" style="width:calc(100% + 40px)">${ic('logout', 22)}채팅방 나가기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        if (x.dataset.x === 'profile') { close(); showProfile(x.dataset.id); }
        if (x.dataset.x === 'mute') {
          const on = !isMuted(R.id);   // true → 끄기
          x.classList.toggle('on', !on); x.setAttribute('aria-checked', String(!on));
          toggleRoomMute(R.id, on);
          return;
        }
        if (x.dataset.x === 'invite') {
          close();
          if (R.info.is_group) {
            const r = await pickFriends({ invite: true, exclude: R.members.map((m) => m.id) });
            if (r && r.ids.length) { try { await api.inviteToRoom(R.id, r.ids); } catch (ex) { showErr(ex); } }
          } else {
            // 1:1 방에서 초대 → 지금 상대 + 고른 친구로 새 단체방
            const other = R.members.map((m) => m.id).filter((id) => id !== S.uid);
            const r = await pickFriends({ invite: true, fromDm: true, exclude: R.members.map((m) => m.id) });
            if (r && r.ids.length) {
              try { const gid = await api.createGroup('', [...other, ...r.ids]); goRoom(gid); refreshRoomsSoon(); toast('새 단체방을 만들었어요'); }
              catch (ex) { showErr(ex); }
            }
          }
        }
        if (x.dataset.x === 'rename') { close(); setTimeout(() => showRenameRoom(R), 0); return; }
        if (x.dataset.x === 'kick') {
          const p = profileOf(x.dataset.id) || { display_name: '이 사람' };
          close();
          if (!(await ask(`${p.display_name}님을 내보낼까요?`, '내보내면 이 방의 대화를 볼 수 없고, 다시 초대해야 들어올 수 있어요.', '내보내기', true))) return;
          try { await api.kickFromRoom(R.id, x.dataset.id); toast(`${p.display_name}님을 내보냈어요`); refreshMembers(); }
          catch (ex) { showErr(ex); }
        }
        if (x.dataset.x === 'leave') {
          close();
          const last = R.members.length <= 1;
          const ok = await ask('채팅방을 나갈까요?', last ? '마지막 참여자라서 나가면 이 방의 대화와 사진·파일이 서버에서 모두 삭제돼요. 되돌릴 수 없어요.'
            : R.info.is_group ? '나가면 대화 내용이 목록에서 사라져요. 다시 초대받아도 나가기 전의 대화는 볼 수 없어요.'
              : '나가면 이 대화방이 목록에서 사라져요. 상대가 새 메시지를 보내면 다시 나타나지만, 나가기 전의 대화는 볼 수 없어요.', '나가기', true);
          if (!ok) return;
          try {
            const res = await api.leaveRoom(R.id);
            S.rooms = S.rooms.filter((x2) => x2.room_id !== R.id);
            updateBadges();
            winSync({ t: 'gone', room: R.id });   // v1.46: PC — 끼리톡(목록) 창에서도 바로 빼기
            S.fromList = false;
            S.tab = 'chats';
            afterBack(() => location.replace('#/chats'));
            toast(res && res.room_deleted ? '채팅방에서 나왔어요. 마지막 참여자라 대화와 사진·파일을 모두 삭제했어요' : '채팅방에서 나왔어요', { ms: res && res.room_deleted ? 3600 : undefined });
          } catch (ex) { showErr(ex); }
        }
      });
    },
  });
}

// v1.32: 프로필 사진 크게 보기 — 사진 보기와 같은 검은 화면, 휴대폰 '뒤로'·화면 빈 곳·X 로 닫힘 (남의 사진이라 저장 버튼은 없음)
function hasPhoto(p) { return !!(p && p.avatar_url && okAvatar(p.avatar_url)); }
function showAvatarBig(p) {
  if (!hasPhoto(p)) return;
  const v = document.createElement('div');
  v.className = 'viewer av-viewer';
  v.innerHTML = `<div class="vbar"><button class="ibtn" data-v="close" aria-label="닫기">${ic('x', 24)}</button>
      <div class="vt"><b>${esc(p.display_name || '')}</b><span>프로필 사진</span></div><div style="width:44px"></div></div>
    <div class="vimg"><img src="${esc(p.avatar_url)}" alt="${esc(p.display_name || '')} 프로필 사진"></div><div class="vfoot"></div>`;
  let vid = 0;
  const vclose = (fromPop) => { v.remove(); if (fromPop !== true) ovDone(vid); };
  v.addEventListener('click', (e) => { if (e.target.closest('[data-v=close]') || e.target.classList.contains('vimg')) vclose(); });
  $('img', v).addEventListener('error', () => { vclose(); toast('사진을 불러오지 못했어요', { error: true }); });
  app.appendChild(v);
  vid = ovPush(vclose, v);
}

function showImage(btn) {
  const img = $('img', btn);
  if (!img || !img.src) return;
  const m = S.room && S.room.msgs.find((x) => String(x.id) === btn.dataset.id);
  const p = m ? (m.sender_id === S.uid ? S.me : profileOf(m.sender_id)) : null;
  const when = m ? `${new Date(m.created_at).getMonth() + 1}월 ${new Date(m.created_at).getDate()}일 ${fmtTime(m.created_at)}` : '';
  const left = m ? mediaDaysLeft(m) : null;   // v1.19
  const keepTxt = left === null ? '' : left <= 1 ? ' · 곧 삭제돼요' : ` · ${left}일 뒤 삭제돼요`;
  const v = document.createElement('div');
  v.className = 'viewer';
  v.innerHTML = `<div class="vbar"><button class="ibtn" data-v="close" aria-label="닫기">${ic('x', 24)}</button>
      <div class="vt"><b>${esc(p ? p.display_name : '사진')}</b><span>${esc(when + keepTxt)}</span></div><div style="width:44px"></div></div>
    <div class="vimg"><img src="${esc(img.src)}" alt="사진"></div>
    <div class="vfoot"><a class="save" href="${esc(img.src)}" download="kkiritalk-photo.jpg" target="_blank" rel="noopener">${ic('download', 20)}저장</a></div>`;
  let vid = 0;
  const vclose = (fromPop) => { v.remove(); if (fromPop !== true) ovDone(vid); };
  v.addEventListener('click', (e) => { if (e.target.closest('[data-v=close]') || e.target.classList.contains('vimg')) vclose(); });
  // v1.28: '저장' — 다른 주소의 사진은 download 가 무시되어 새 창으로만 열리던 문제 → 받아서 파일로 저장
  const save = $('.save', v);
  save.addEventListener('click', async (e) => {
    e.preventDefault();
    if (IN_APP) {   // v1.36: 앱 — 휴대폰 갤러리(Kkiritalk 앨범)에 저장
      if (!knHas('download')) { toast(NATIVE_SAVE_SOON, { ms: 4000 }); return; }
      // 화면의 주소는 내가 방금 보낸 사진(휴대폰 안의 임시 주소)이거나 시간이 지나 만료됐을 수 있어서 저장할 때 새로 받음
      const path = img.dataset.path || '';
      let url = '';
      if (path) { try { url = (await api.imageUrls([path]))[path] || ''; } catch (ex) { console.warn('image url', ex); } }
      if (!/^https:\/\//.test(url) && /^https:\/\//.test(img.src)) url = img.src;
      if (!/^https:\/\//.test(url)) { toast('사진을 준비하지 못했어요. 잠시 뒤 다시 저장해 주세요', { error: true }); return; }
      const ext = (url.split('?')[0].match(/\.(png|gif|webp|jpe?g)$/i) || [, 'jpg'])[1].toLowerCase();
      if (await appDownload(url, `kkiritalk-photo-${Date.now()}.${ext}`, '', true)) { toast('사진을 저장하고 있어요 (갤러리 → Kkiritalk 앨범)'); return; }
      window.open(url, '_blank', 'noopener');   // 안드로이드 9 이하: 휴대폰 브라우저가 열림
      toast('인터넷 브라우저에서 사진을 길게 눌러 저장해 주세요', { ms: 4500 });
      return;
    }
    try {
      const blob = await (await fetch(img.src)).blob();
      const u = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = u; a.download = `kkiritalk-photo-${Date.now()}.${/png/.test(blob.type) ? 'png' : /gif/.test(blob.type) ? 'gif' : 'jpg'}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
      toast('사진을 저장했어요');
    } catch { window.open(img.src, '_blank', 'noopener'); }
  });
  app.appendChild(v);
  vid = ovPush(vclose, v);
}

// ---------------------------------------------------------------------
// v1.41: 비밀번호를 잊었을 때 — ① 복구 코드로 혼자 바로 ② 코드가 없으면 운영팀에 요청
// ---------------------------------------------------------------------
const RC_LATER_KEY = 'kkiri-rc-later';
// v1.42: 이 기기 표시 (무작위 값, 서버에는 해시만) — 비밀번호 찾기 요청이 '전에 쓰던 기기'에서 왔는지 관리자가 알 수 있게
const DEV_KEY = 'kkiri-dev-id';
function devId() {
  try {
    let v = localStorage.getItem(DEV_KEY);
    if (!v || !/^[0-9a-f]{32}$/.test(v)) { const b = new Uint8Array(16); crypto.getRandomValues(b); v = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(DEV_KEY, v); }
    return v;
  } catch { return null; }
}
// 비밀번호 찾기 요청의 표(이 기기만 앎) — 승인되면 이걸로 새 비밀번호
const PW_TICKET_KEY = 'kkiri-pw-ticket';
function getTicket() {
  try { const t = JSON.parse(localStorage.getItem(PW_TICKET_KEY) || 'null'); return t && /^[0-9a-f]{36}$/.test(t.t || '') ? t : null; } catch { return null; }
}
function setTicket(t, u, code) { try { localStorage.setItem(PW_TICKET_KEY, JSON.stringify({ t, u, code: code || '', at: Date.now() })); } catch { /* 저장 안 됨 */ } }
const fmtCode = (c) => (c && c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c || '');
function cancelTicket() {   // 서버 요청도 닫음 (관리자가 모르고 승인하지 않게)
  const tk = getTicket(); clearTicket();
  if (tk && api.cancelPwRequest) api.cancelPwRequest(tk.t).catch(() => {});
}
// 이 브라우저에 요청 표를 저장할 수 있는지 (사생활 보호 모드 등은 안 됨 → 예전 방식(임시 비밀번호 문자)으로)
function canStore() { try { localStorage.setItem('kkiri-st', '1'); localStorage.removeItem('kkiri-st'); return true; } catch { return false; } }
function clearTicket() { try { localStorage.removeItem(PW_TICKET_KEY); } catch { /* 없음 */ } }
const devKind = () => (IN_APP ? 'app' : /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop');
// 승인·거절 알림을 이 기기로 받을 주소 (로그인 전이라 이 요청에만 씀). 안 되면 null — 그래도 앱을 다시 열면 확인됨
async function requestDeviceAddr() {
  return limitTime(requestDeviceAddr0(), 25000, 'device').catch(() => null);   // 알림 허용 창을 오래 두어도 요청은 보내지게
}
async function requestDeviceAddr0() {
  try {
    if (IN_APP) {
      const P = PN(); if (!P || !api.saveAppPush) return null;
      let st = await appNotifStatus();
      if (st.perm !== 'granted' && st.perm !== 'denied') { try { await limitTime(P.requestPermissions(), 30000, 'perm'); } catch { /* 거절·시간 초과 */ } st = await appNotifStatus(); }
      if (nat.perm !== 'granted') return null;
      const tok = await limitTime(appRegister(), 15000, 'reg');
      return tok ? { endpoint: 'fcm:' + tok } : null;
    }
    if (!push.supported()) return null;
    if (Notification.permission === 'default') { try { await limitTime(Notification.requestPermission(), 30000, 'perm'); } catch { /* 시간 초과 */ } }
    if (Notification.permission !== 'granted') return null;
    let sub = await limitTime(push.current(), 8000, 'sub');
    if (sub && !sameServerKey(sub)) { try { await sub.unsubscribe(); } catch { /* 무시 */ } sub = null; }
    if (!sub) sub = await limitTime(push.subscribe(), 15000, 'sub');
    const j = sub && sub.toJSON();
    return j && j.endpoint && j.keys ? { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } : null;
  } catch (e) { console.warn('pw device', e); return null; }
}
// 로그인 화면: 내 요청이 어떻게 됐는지 (승인되면 바로 새 비밀번호 정하기)
let tkChecking = false; let tkAgain = false; let tkAuto = ''; let tkTimer = null;
async function checkPwTicket() {
  const box = $('#pwTicket'); if (!box || !api.pwRequestStatus) return;
  const tk = getTicket();
  if (!tk) { box.hidden = true; box.innerHTML = ''; return; }
  if (Date.now() - (tk.at || 0) > 14 * 864e5) { clearTicket(); box.hidden = true; return; }   // 2주 지난 요청은 잊음
  const card = (cls, title, sub, btns) => {
    box.hidden = false;
    box.innerHTML = `<div class="pwt ${cls}"><div class="pwt-t">${ic(cls === 'ok' ? 'check' : cls === 'warn' ? 'alert' : 'clock', 18, 'flex:none')}<div><b>${esc(title)}</b><span>${sub}</span></div></div><div class="pwt-b">${btns}</div></div>`;
  };
  const who = `<b>@${esc(tk.u)}</b>`;
  clearTimeout(tkTimer);
  if (!box.innerHTML) card('wait', '비밀번호 찾기 요청', `${who} 계정 요청을 확인하고 있어요…`, '');
  if (tkChecking) { tkAgain = true; return; }   // 확인 중에 화면이 다시 그려지면 끝난 뒤 한 번 더
  tkChecking = true;
  let st;
  try { st = await api.pwRequestStatus(tk.t); } catch { st = 'error'; } finally { tkChecking = false; }
  if (tkAgain) { tkAgain = false; checkPwTicket(); return; }
  if (!$('#pwTicket') || (getTicket() || {}).t !== tk.t) return;
  if (st === 'approved') {
    card('ok', '비밀번호 찾기가 승인됐어요', `${who} 계정의 새 비밀번호를 정해 주세요. (승인 후 24시간 안)`, '<button class="btn sm" data-tk="set">새 비밀번호 정하기</button>');
    // 한 번만 저절로 열어 줌 (화면 바뀜이 끝난 뒤 · 다른 창이 떠 있으면 닫힌 뒤에). 닫으면 카드의 버튼으로 다시 열 수 있음
    if (tkAuto !== tk.t) {
      tkAuto = tk.t;
      setTimeout(() => whenNoSheet(() => { if (!S.entered && $('#pwTicket') && !$('#tkOk') && (getTicket() || {}).t === tk.t) showSetPwWithTicket(tk); }), 900);
    }
  } else if (st === 'open' || st === 'error') {
    const old = Date.now() - (tk.at || 0) > 2 * 864e5;
    card('wait', '운영팀이 확인하고 있어요', `${who} 계정의 비밀번호 찾기 요청이에요. 승인되면 알림으로 알려 드리고, 이 화면에서 바로 새 비밀번호를 정할 수 있어요.`
      + (tk.code ? `<span class="pwt-code">확인 번호 <b>${esc(fmtCode(tk.code))}</b> — 운영팀이 전화로 물어보면 알려 주세요</span>` : '')
      + (old ? `<span>요청한 지 이틀이 지났어요. 아이디(@${esc(tk.u)})가 맞는지 확인하고, 틀렸다면 요청을 지우고 다시 보내 주세요.</span>` : '')
      + (st === 'error' ? '<span>(지금은 상태를 확인하지 못했어요)</span>' : ''),
      '<button class="btn text sm" data-tk="cancel">요청 지우기</button><button class="btn line sm" data-tk="check">다시 확인</button>');
    tkTimer = setTimeout(() => { if (!document.hidden && !S.entered && $('#pwTicket')) checkPwTicket(); }, 25000);   // 화면을 보고 있는 동안 저절로 다시 확인
  } else if (st === 'dismissed') {
    card('warn', '요청이 처리되지 않았어요', `${who} 계정 요청이 닫혔어요. 아이디와 휴대폰 번호를 확인해 다시 요청해 주세요.`, '<button class="btn line sm" data-tk="cancel">확인</button>');
  } else if (st === 'expired') {
    card('warn', '승인한 지 24시간이 지났어요', `${who} 계정은 다시 요청해 주세요.`, '<button class="btn line sm" data-tk="cancel">확인</button>');
  } else if (st === 'done') {
    card('ok', '비밀번호 찾기 요청이 처리됐어요', `${who} 계정은 운영팀이 보낸 <b>임시 비밀번호</b>(문자) 또는 새로 정한 비밀번호로 로그인해 주세요.`, '<button class="btn line sm" data-tk="cancel">확인</button>');
  } else { clearTicket(); box.hidden = true; box.innerHTML = ''; return; }   // unknown
  box.onclick = (e) => {
    const b = e.target.closest('[data-tk]'); if (!b) return;
    if (b.dataset.tk === 'set') showSetPwWithTicket(tk);
    else if (b.dataset.tk === 'check') { box.innerHTML = ''; checkPwTicket(); }
    else { cancelTicket(); box.hidden = true; box.innerHTML = ''; clearTimeout(tkTimer); }
  };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !S.entered && $('#pwTicket')) checkPwTicket(); });
// 알림이 왔을 때 (앱을 보고 있으면 알림창에 안 뜨니까) — 로그인 전이면 요청 상태, 관리자면 처리할 요청을 바로 다시 확인
let pushNoteAt = 0; let pushNoteT = null;
function onPushArrived() {
  if (!S.entered) { if ($('#pwTicket')) checkPwTicket(); return; }
  if (!S.me || !S.me.is_admin || pushNoteT) return;
  const wait = Math.max(0, 20000 - (Date.now() - pushNoteAt));   // 대화 알림마다 서버에 묻지 않게 — 20초에 한 번, 놓치지 않게 미뤄서
  pushNoteT = setTimeout(() => { pushNoteT = null; pushNoteAt = Date.now(); notePwReqs(); }, wait);
}
// 승인된 요청 → 이 기기에서 새 비밀번호
function showSetPwWithTicket(tk) {
  openSheet({
    title: '새 비밀번호 정하기',
    body: `<p class="sheet-desc" style="margin-top:0">운영팀이 <b>@${esc(tk.u)}</b> 계정의 비밀번호 찾기를 승인했어요. 새 비밀번호를 정해 주세요.</p>
      <div class="auth-fields">
        ${fieldHtml('tkPw1', '새 비밀번호', { type: 'password', ph: '6자 이상', auto: 'new-password' })}
        ${fieldHtml('tkPw2', '새 비밀번호 확인', { type: 'password', ph: '한 번 더 입력', auto: 'new-password' })}
      </div><button class="btn" id="tkOk" style="margin-top:20px">새 비밀번호로 바꾸기</button>`,
    onMount(sheet, close) {
      const $f = (k) => $(`#f-${k}`, sheet);
      sheet.addEventListener('input', (e) => { if (e.target.name) setFieldErr(sheet, e.target.name, ''); });
      setTimeout(() => { const i = $f('tkPw1'); if (i) i.focus(); }, 300);
      $('#tkOk', sheet).onclick = async () => {
        const p1 = $f('tkPw1').value; const p2 = $f('tkPw2').value;
        setFieldErr(sheet, 'tkPw1', p1.length < 6 ? '6자 이상 입력해 주세요' : '');
        setFieldErr(sheet, 'tkPw2', p1.length >= 6 && p2 !== p1 ? '비밀번호가 일치하지 않아요' : '');
        if (p1.length < 6 || p2 !== p1) return;
        const btn = $('#tkOk', sheet); btn.disabled = true;
        try {
          const r = await api.resetWithTicket(tk.t, p1);
          clearTicket(); close();
          const u = r.username || tk.u;
          const fill = () => {
            checkPwTicket();
            if (S.entered) return;
            const fu = $('#f-username'); const fp = $('#f-password');
            if (fu) fu.value = u; if (fp) fp.value = p1;
            toast('새 비밀번호로 로그인해 주세요');
            const lb = $('#authBtn'); if (lb) lb.focus();
          };
          setTimeout(() => (r.code ? showRecoveryCodeResult(r.code, { afterReset: 'ticket', onDone: fill }) : fill()), 250);
        } catch (e) {
          btn.disabled = false;
          let m = guestErr(e);
          if (/인터넷/.test(m)) m = '인터넷이 끊겼어요. 비밀번호가 이미 바뀌었을 수 있으니 먼저 새 비밀번호로 로그인해 보세요';
          if (/이미 새 비밀번호|24시간|승인되지/.test(m)) { clearTicket(); checkPwTicket(); }
          setFieldErr(sheet, 'tkPw1', m);
        }
      };
    },
  });
}
// 로그인 전 화면의 오류 문구 (관리자용 안내 대신 손님에게 맞는 말로)
const guestErr = (e) => {
  const m = (e && e.message) || '';
  if (/데이터베이스 업데이트/.test(m)) return '지금은 이 기능을 쓸 수 없어요. 잠시 후 다시 해 주세요';
  if (!navigator.onLine || /Failed to fetch|NetworkError|Load failed/i.test(m)) return '인터넷 연결을 확인하고 다시 해 주세요';
  return m || '잠시 후 다시 해 주세요';
};
const shortWhen = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${fmtTime(iso)}`; };
function showForgotPassword(username = '') {
  openSheet({
    title: '비밀번호를 잊었어요',
    body: `<p class="sheet-desc" style="margin-top:0">비밀번호 복구 코드를 만들어 두었다면 지금 바로 새 비밀번호로 바꿀 수 있어요.</p>
      <div class="card fp-list">
        <button class="item" data-fp="code"><span class="tile mint">${ic('key', 19)}</span><span class="label">복구 코드가 있어요<span class="sub">아이디와 복구 코드로 바로 바꾸기</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
        <button class="item" data-fp="help"><span class="tile sky">${ic('phone', 19)}</span><span class="label">복구 코드가 없어요<span class="sub">운영팀에 요청하면 확인 뒤 임시 비밀번호를 알려 드려요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      </div>
      <button class="btn gray" data-close style="margin-top:14px">닫기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const b = e.target.closest('[data-fp]'); if (!b) return;
        close(); setTimeout(() => (b.dataset.fp === 'code' ? showResetWithCode(username) : showPwHelpRequest(username)), 250);
      });
    },
  });
}
function showResetWithCode(username = '') {
  openSheet({
    title: '복구 코드로 바꾸기',
    body: `<div class="auth-fields">
        ${fieldHtml('rcUser', '아이디', { ph: '아이디', auto: 'username', max: 20 })}
        ${fieldHtml('rcCode', '복구 코드', { ph: 'XXXX-XXXX-XXXX', help: '복구 코드를 만들 때 저장해 둔 12자리예요 (- 는 빼도 돼요)', max: 20 })}
        ${fieldHtml('rcPw1', '새 비밀번호', { type: 'password', ph: '6자 이상', auto: 'new-password' })}
        ${fieldHtml('rcPw2', '새 비밀번호 확인', { type: 'password', ph: '한 번 더 입력', auto: 'new-password' })}
      </div><button class="btn" id="rcOk" style="margin-top:20px">새 비밀번호로 바꾸기</button>`,
    onMount(sheet, close) {
      const $f = (k) => $(`#f-${k}`, sheet);
      $f('rcUser').value = username;
      $f('rcCode').setAttribute('autocapitalize', 'characters');
      sheet.addEventListener('input', (e) => { if (e.target.name) setFieldErr(sheet, e.target.name, ''); });
      (username ? $f('rcCode') : $f('rcUser')).focus();
      $('#rcOk', sheet).onclick = async () => {
        const u = $f('rcUser').value.trim().toLowerCase(); const code = $f('rcCode').value.trim(); const p1 = $f('rcPw1').value; const p2 = $f('rcPw2').value;
        const errs = {};
        if (!u) errs.rcUser = '아이디를 입력해 주세요';
        if (code.replace(/[^A-Za-z0-9]/g, '').length !== 12) errs.rcCode = '복구 코드 12자리를 입력해 주세요';
        if (p1.length < 6) errs.rcPw1 = '6자 이상 입력해 주세요';
        if (!p2 || p2 !== p1) errs.rcPw2 = '비밀번호가 일치하지 않아요';
        ['rcUser', 'rcCode', 'rcPw1', 'rcPw2'].forEach((k) => setFieldErr(sheet, k, errs[k] || ''));
        if (Object.keys(errs).length) return;
        const btn = $('#rcOk', sheet); btn.disabled = true;
        try {
          const newCode = await api.resetWithCode(u, code, p1);
          close();
          setTimeout(() => showRecoveryCodeResult(newCode, { afterReset: true, onDone: () => {
            if (S.entered) return;
            const fu = $('#f-username'); const fp = $('#f-password');
            if (fu) fu.value = u; if (fp) fp.value = p1;
            toast('새 비밀번호로 로그인해 주세요');
            const lb = $('#authBtn'); if (lb) lb.focus();
          } }), 250);
        } catch (e) {
          btn.disabled = false;
          let m = guestErr(e);
          if (/인터넷/.test(m)) m = '인터넷이 끊겼어요. 비밀번호가 이미 바뀌었을 수 있으니 먼저 새 비밀번호로 로그인해 보세요';
          setFieldErr(sheet, /비밀번호/.test(m) && !/코드|인터넷/.test(m) ? 'rcPw1' : 'rcCode', m);
        }
      };
    },
  });
}
function showPwHelpRequest(username = '') {
  openSheet({
    title: '운영팀에 요청하기',
    body: `<p class="sheet-desc" style="margin-top:0">아이디와 휴대폰 번호를 알려 주세요. 운영팀이 본인인지 확인하고 <b>승인하면 알림</b>으로 알려 드려요. 그다음 <b>지금 이 화면(같은 앱 또는 같은 브라우저)</b>에서 바로 새 비밀번호를 정할 수 있어요.</p>
      <div class="auth-fields">
        ${fieldHtml('hpUser', '아이디', { ph: '아이디', auto: 'username', max: 20 })}
        ${fieldHtml('hpPhone', '휴대폰 번호', { type: 'tel', ph: '010-1234-5678', auto: 'tel', max: 16, help: '가입할 때 넣은 번호를 적어 주세요. 번호를 등록하지 않았다면 연락받을 번호를 적어 주세요 — 운영팀이 전화로 본인인지 확인해요' })}
        ${fieldHtml('hpNote', '남길 말 (선택)', { ph: '예: 저녁 6시 이후에 연락 주세요', max: 200 })}
      </div>
      <p class="sheet-desc" style="margin:14px 0 0">요청을 보낼 때 <b>알림 허용</b>을 물어보면 '허용'을 눌러 주세요. 승인되면 이 기기로 알림이 와요.</p>
      <button class="btn" id="hpOk" style="margin-top:16px">요청 보내기</button>`,
    onMount(sheet, close) {
      const $f = (k) => $(`#f-${k}`, sheet);
      $f('hpUser').value = username;
      sheet.addEventListener('input', (e) => { if (e.target.name) setFieldErr(sheet, e.target.name, ''); });
      $('#hpOk', sheet).onclick = async () => {
        const u = $f('hpUser').value.trim().toLowerCase(); const ph = $f('hpPhone').value.trim();
        const errs = {};
        if (!u) errs.hpUser = '아이디를 입력해 주세요';
        if (!normPhone(ph)) errs.hpPhone = '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678)';
        ['hpUser', 'hpPhone'].forEach((k) => setFieldErr(sheet, k, errs[k] || ''));
        if (Object.keys(errs).length) return;
        const prev = getTicket();
        if (prev && prev.u === u && !(await ask('이미 요청했어요', '운영팀이 확인하고 있어요. 다시 보내면 앞의 요청은 없어지고 새 요청으로 바뀌어요.', '다시 보내기', false))) return;
        const btn = $('#hpOk', sheet); btn.disabled = true; btn.textContent = '보내는 중…';
        try {
          const store = canStore();   // 저장이 안 되는 브라우저면 승인 방식 대신 예전 방식(임시 비밀번호 문자)
          const device = store ? await requestDeviceAddr() : null;   // 알림 허용을 물어볼 수 있음 (승인 알림을 받을 곳)
          const res = await limitTime(api.requestPasswordHelp(u, ph, $f('hpNote').value.trim(), store ? { dev: devId(), device, kind: devKind() } : {}), 20000, '인터넷 연결을 확인하고 다시 해 주세요');
          const ticket = store && res && res.ticket;   // 저장이 안 되는 브라우저 → 예전 방식 안내 (임시 비밀번호 문자)
          if (prev && prev.u !== u && ticket) cancelTicket();   // 다른 아이디로 다시 보냄 → 앞의 요청은 취소
          if (ticket) setTicket(ticket, u, res.code);
          close();
          setTimeout(() => {
            openSheet({ title: '요청을 보냈어요', body: ticket
              ? `<p class="sheet-desc" style="margin-top:0">운영팀이 본인인지 확인하고 승인하면 ${device ? '<b>이 휴대폰으로 알림</b>이 가요' : '로그인 화면에 표시돼요 (알림은 받을 수 없어서 <b>끼리톡을 다시 열어</b> 확인해 주세요)'}. 보통 하루 안에 처리돼요.</p>
                <div class="pw-code-big">확인 번호<b>${esc(fmtCode(res.code))}</b><span>운영팀이 가입할 때 등록한 번호로 전화해서 이 번호를 물어볼 수 있어요. 다른 사람에게는 알려 주지 마세요.</span></div>
                <p class="sheet-desc">승인되면 <b>지금 이 화면(같은 앱 또는 같은 브라우저)</b>에서 바로 새 비밀번호를 정할 수 있어요.</p>
                <button class="btn" data-close>확인</button>`
              : `<p class="sheet-desc" style="margin-top:0">운영팀이 확인한 뒤 <b>가입할 때 등록한 휴대폰 번호</b>로 임시 비밀번호를 알려 드려요. 보통 하루 안에 연락드려요.</p>
                <button class="btn" data-close>확인</button>` });
            checkPwTicket();
          }, 250);
        } catch (e) { btn.disabled = false; btn.textContent = '요청 보내기'; const m = guestErr(e); setFieldErr(sheet, /휴대폰 번호/.test(m) ? 'hpPhone' : 'hpUser', m); }
      };
    },
  });
}
// 더보기 맨 위 권유 (복구 코드가 없을 때, '나중에'를 누르면 7일 동안 숨김)
function recoveryNudgeHtml() {
  if (!S.sec || !api.createRecoveryCode || dbOutdated()) return '';
  if (S.sec.temp_pw) return `<div class="card rc-nudge warn"><div class="rc-n-t">${ic('lock', 20, 'flex:none')}<div><b>임시 비밀번호를 쓰고 있어요</b><span>운영팀이 알려 드린 비밀번호예요. 나만 아는 새 비밀번호로 바꿔 주세요.</span></div></div>
    <div class="rc-n-b"><button class="btn sm" data-act="change-password-temp">지금 바꾸기</button></div></div>`;
  if (S.sec.recovery) return '';
  let later = 0; try { later = Number(localStorage.getItem(RC_LATER_KEY)) || 0; } catch { /* 없음 */ }
  if (Date.now() - later < 7 * 864e5) return '';
  return `<div class="card rc-nudge"><div class="rc-n-t">${ic('key', 20, 'flex:none')}<div><b>복구 코드를 만들어 두세요</b><span>비밀번호를 잊었을 때 운영팀을 기다리지 않고 혼자 바로 찾을 수 있어요.</span></div></div>
    <div class="rc-n-b"><button class="btn sm" data-act="recovery-code">만들기</button><button class="btn text sm" data-act="rc-later">나중에</button></div></div>`;
}
async function loadSecurity() {
  if (!api.mySecurity || dbOutdated()) return;
  const uid = S.uid;
  try { S.sec = await api.mySecurity(); } catch (e) { console.warn('security', e); return; }
  if (!S.entered || S.uid !== uid) return;
  if (S.sec && !S.sec.temp_pw) S.loginPw = '';   // 임시 비밀번호가 아니면 기억할 필요 없음
  if (S.tab === 'more' && !S.room) renderMain();
  if (S.sec && S.sec.temp_pw) whenNoSheet(() => { if (S.entered && S.uid === uid && S.sec && S.sec.temp_pw) showChangePassword({ temp: true }); });
}
// 다른 안내 창(알림 받기 등)이 떠 있으면 닫힌 뒤에
function whenNoSheet(fn, tries = 0) {
  if (!$('.sheet-back')) { fn(); return; }
  if (tries < 200) setTimeout(() => whenNoSheet(fn, tries + 1), 1500);
}
// 임시 비밀번호를 바꾼 직전 → 방금 정한 새 비밀번호로 바로 복구 코드 만들기 권유
function offerRecoveryAfterReset(pw, { signup = false } = {}) {
  if (!S.entered || (S.sec && S.sec.recovery)) return;
  const uid = S.uid;
  whenNoSheet(() => {
    if (!S.entered || S.uid !== uid || (S.sec && S.sec.recovery) || !S.me || (S.me.status && S.me.status !== 'active') || dbOutdated()) return;
    openSheet({ title: signup ? '비밀번호 복구 코드를 만들어 둘까요?' : '복구 코드도 만들어 둘까요?', body: `<p class="sheet-desc" style="margin-top:0">${signup ? '비밀번호를 잊거나 <b>휴대폰을 바꿨을 때</b>도 이 코드만 있으면 운영팀을 기다리지 않고 혼자 바로 새 비밀번호를 정할 수 있어요. 1분이면 돼요.' : '다음에 비밀번호를 잊으면 복구 코드로 운영팀을 기다리지 않고 혼자 바로 바꿀 수 있어요.'}</p>
      <button class="btn" data-rc-now>지금 만들기</button><button class="btn text" data-close style="margin-top:6px">나중에</button>`,
    onMount(sheet, close) {
      $('[data-rc-now]', sheet).onclick = async (e) => {
        e.currentTarget.disabled = true;
        try { const code = await makeCode(pw); close(); setTimeout(() => showRecoveryCodeResult(code), 250); }
        catch (ex) { close(); showErr(ex); }
      };
    } });
  });
}
async function makeCode(pw) {
  const code = await api.createRecoveryCode(pw);
  S.sec = { ...(S.sec || {}), recovery: true, recovery_at: new Date().toISOString() };
  if (S.tab === 'more' && !S.room) renderMain();
  return code;
}
function showRecoveryCode() {
  const has = !!(S.sec && S.sec.recovery);
  openSheet({
    title: '비밀번호 복구 코드',
    body: `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:6px"><div class="key-icon">${ic('key', 30)}</div></div>
      <p class="sheet-desc" style="margin-top:14px">비밀번호를 잊었을 때 <b>아이디 + 복구 코드</b>로 혼자 바로 새 비밀번호를 정할 수 있어요. 코드는 만들 때 <b>한 번만</b> 보여 드려요.</p>
      ${has ? `<p class="sheet-desc"><b>${esc(fmtDate(S.sec.recovery_at))}</b>에 만든 코드가 있어요. 잃어버렸다면 새로 만들어 주세요. 새로 만들면 예전 코드는 쓸 수 없어요.</p>` : ''}
      <div class="auth-fields">${fieldHtml('rcCur', '지금 비밀번호', { type: 'password', ph: '본인 확인을 위해 입력해 주세요', auto: 'current-password' })}</div>
      <button class="btn" id="rcMake" style="margin-top:16px">${has ? '새 코드 만들기' : '복구 코드 만들기'}</button>
      <button class="btn text" data-close style="margin-top:6px">닫기</button>`,
    onMount(sheet, close) {
      sheet.addEventListener('input', () => setFieldErr(sheet, 'rcCur', ''));
      $('#rcMake', sheet).onclick = async () => {
        const pw = $('#f-rcCur', sheet).value;
        if (!pw) { setFieldErr(sheet, 'rcCur', '지금 비밀번호를 입력해 주세요'); return; }
        if (has && !(await ask('새 복구 코드를 만들까요?', '예전에 저장해 둔 코드는 더 이상 쓸 수 없어요.', '새로 만들기', false))) return;
        const btn = $('#rcMake', sheet); btn.disabled = true;
        try { const code = await makeCode(pw); close(); setTimeout(() => showRecoveryCodeResult(code), 250); }
        catch (e) { btn.disabled = false; setFieldErr(sheet, 'rcCur', e.message || '복구 코드를 만들지 못했어요'); }
      };
    },
  });
}
function savedOrAgain() {
  return new Promise((resolve) => {
    let v = 'close';
    openSheet({ title: '복구 코드를 저장했나요?', bare: true,
      body: `<div class="confirm"><h3>복구 코드를 저장했나요?</h3><p>이 창을 닫으면 코드를 다시 볼 수 없어요.</p></div>
        <div class="two"><button class="btn gray" data-again>다시 보기</button><button class="btn" data-saved>저장했어요</button></div>`,
      onMount(sheet, close) {
        $('[data-again]', sheet).onclick = () => { v = 'again'; close(); };
        $('[data-saved]', sheet).onclick = () => { v = 'saved'; close(); };
        onSheetGone(sheet, () => resolve(v));
      } });
  });
}
// 새 복구 코드 보여 주기 — '저장했어요' 없이 닫으면(뒤로 가기 등) 저장했는지 한 번 더 물음
// v1.49: 복구 코드를 사진(PNG)으로 — 이 기기 안에서만 그림 (서버로 보내지 않음)
async function recoveryImageBlob(code) {
  try { if (document.fonts && document.fonts.load) await Promise.all([document.fonts.load("700 60px 'GmarketSans'"), document.fonts.load("500 30px 'GmarketSans'")]); } catch { /* 기본 글꼴 */ }
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = (w, px) => `${w} ${px}px 'GmarketSans', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif`;
  const round = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.fillStyle = '#F6FBF9'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#4FD1AE'; g.fillRect(0, 0, W, 300);
  g.fillStyle = '#0C3B30'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = F(700, 64); g.fillText(APP, W / 2, 120);
  g.font = F(500, 38); g.fillText('비밀번호 복구 코드', W / 2, 210);
  g.fillStyle = '#FFFFFF'; round(80, 380, W - 160, 300, 36); g.fill();
  g.strokeStyle = '#4FD1AE'; g.lineWidth = 6; round(80, 380, W - 160, 300, 36); g.stroke();
  g.fillStyle = '#1E2633'; g.font = F(700, 86);
  const fit = () => { let px = 86; while (px > 40 && g.measureText(code).width > W - 220) { px -= 4; g.font = F(700, px); } };
  fit(); g.fillText(code, W / 2, 530);
  const d = new Date();
  g.fillStyle = '#5B6574'; g.font = F(500, 32);
  g.fillText(`만든 날: ${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`, W / 2, 760);
  const lines = ['비밀번호를 잊었을 때', `로그인 화면 → '비밀번호를 잊었어요'`, '→ 아이디와 이 코드를 넣으면 바로 바꿀 수 있어요', '', '한 번 쓰면 새 코드로 바뀌어요', '다른 사람에게 보여 주거나 보내지 마세요'];
  g.font = F(500, 34);
  lines.forEach((t, i) => { if (!t) return; g.fillStyle = i >= 4 ? '#D2335C' : '#1E2633'; g.fillText(t, W / 2, 880 + i * 62); });
  return new Promise((res) => { try { cv.toBlob((b) => res(b), 'image/png'); } catch { res(null); } });
}
// 브라우저(PC·휴대폰 인터넷·아이폰): 사진 파일로 내려받기 · 끼리톡 앱: 화면에 크게 띄워 캡처하게 안내
async function saveRecoveryImage(code, { auto = false } = {}) {
  if (IN_APP) { showRecoveryCapture(code); return false; }
  const blob = await recoveryImageBlob(code);
  if (!blob) { if (!auto) toast('사진을 만들지 못했어요. 화면을 캡처하거나 복사해 두세요', { error: true }); return false; }
  const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = `kkiritalk-recovery-code-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast(IS_PC ? '복구 코드를 사진으로 저장했어요 (다운로드 폴더)' : '복구 코드를 사진으로 저장했어요 (다운로드·파일 앱)', { ms: 4500 });
  return true;
}
// 앱: 캡처하기 좋은 화면 (휴대폰 화면 캡처 = 전원 + 소리 줄이기 버튼을 함께)
function showRecoveryCapture(code) {
  const v = document.createElement('div');
  v.className = 'viewer rc-capture';
  v.innerHTML = `<div class="vbar"><button class="ibtn" data-v="close" aria-label="닫기">${ic('x', 24)}</button><div class="vt"><b>복구 코드</b><span>지금 화면을 캡처해 주세요</span></div><div style="width:44px"></div></div>
    <div class="rc-cap-body"><div class="rc-cap-card"><div class="rc-cap-app">${esc(APP)} 비밀번호 복구 코드</div><div class="rc-cap-code">${esc(code)}</div>
      <div class="rc-cap-note">비밀번호를 잊었을 때: 로그인 화면 → '비밀번호를 잊었어요' → 아이디와 이 코드 입력<br><b>다른 사람에게 보여 주지 마세요</b></div></div>
      <p class="rc-cap-how">휴대폰의 <b>전원 버튼 + 소리 줄이기 버튼</b>을 함께 눌러 캡처하면 갤러리에 저장돼요</p></div>`;
  let vid = 0;
  const vclose = (fromPop) => { v.remove(); if (fromPop !== true) ovDone(vid); };
  v.addEventListener('click', (e) => { if (e.target.closest('[data-v=close]')) vclose(); });
  app.appendChild(v);
  vid = ovPush(vclose, v);
}
function showRecoveryCodeResult(code, { afterReset = false, onDone, autoImg = true } = {}) {
  openSheet({
    title: afterReset ? '비밀번호를 바꿨어요' : '복구 코드가 만들어졌어요', bare: true,   // afterReset: true(복구 코드로) · 'ticket'(승인으로)
    body: `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:16px">
        <div class="key-icon">${ic('key', 30)}</div>
        <h3 style="font-size:calc(19px * var(--fs, 1));font-weight:700;margin:14px 0 0;letter-spacing:-0.4px">${afterReset === 'ticket' ? '새 비밀번호를 정했어요' : afterReset ? '새 복구 코드도 함께 만들었어요' : '이 코드를 꼭 저장해 두세요'}</h3>
        <p style="font-size:calc(14px * var(--fs, 1));color:var(--ink2);margin:8px 0 0;line-height:1.6">${afterReset === 'ticket' ? '다음에 비밀번호를 잊으면 아래 <b>복구 코드</b>로 운영팀을 기다리지 않고 혼자 바로 바꿀 수 있어요. 꼭 저장해 두세요.' : afterReset ? '비밀번호를 바꿨어요. 방금 쓴 코드는 이제 쓸 수 없어요. 다음에 쓸 새 코드를 저장해 두세요.' : '비밀번호를 잊었을 때 이 코드로 혼자 바로 찾을 수 있어요.'}<br>${IN_APP ? '화면을 캡처하거나 메모장에 적어 두세요.' : '<b>사진으로 자동 저장</b>했어요. 메모장에도 적어 두면 더 안전해요.'} 다른 사람에게는 알려 주지 마세요.</p>
        <div class="temp-pw rc-code" id="rcCodeView">${esc(code)}</div></div>
      <div class="two" style="margin-top:16px"><button class="btn line" data-rcimg>${ic(IN_APP ? 'image' : 'download', 20)}${IN_APP ? '캡처 화면' : '사진 다시 저장'}</button><button class="btn" data-copy>${ic('copy', 20)}복사하기</button></div>
      <button class="btn text" id="rcSaved" style="margin-top:6px">저장했어요</button>`,
    onMount(sheet, close) {
      const dim = sheet.previousElementSibling; if (dim) dim.removeAttribute('data-close');   // 바깥을 잘못 눌러 코드를 놓치지 않게
      let saved = false;
      onSheetGone(sheet, async () => {
        // '다시 보기'를 눌렀을 때만 다시 보여 줌 (뒤로 가기로 또 닫으면 그냥 닫힘 — 두 창을 오가지 않게)
        if (!saved && (await savedOrAgain()) === 'again') { showRecoveryCodeResult(code, { afterReset, onDone, autoImg: false }); return; }
        if (onDone) onDone();
      });
      $('[data-copy]', sheet).onclick = async (e) => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(code); } catch { toast('복사하지 못했어요. 직접 적어 주세요', { error: true }); return; }
        b.style.background = 'var(--mint-bubble)'; b.innerHTML = `${ic('check', 20)}복사했어요`;
        toast('복구 코드를 복사했어요');
      };
      $('#rcSaved', sheet).onclick = () => { saved = true; close(); };
      $('[data-rcimg]', sheet).onclick = () => { saveRecoveryImage(code); };   // v1.49
      if (!IN_APP && autoImg) setTimeout(() => { if (sheet.isConnected) saveRecoveryImage(code, { auto: true }); }, 300);   // v1.49: 만들자마자 사진으로 저장
    },
  });
}
// 관리자: 처리할 비밀번호 찾기 요청이 새로 있으면 눌러서 바로 여는 안내
let pwReqShown = -1;
async function notePwReqs(first = false) {
  if (!S.entered || !S.me || !S.me.is_admin || !api.adminPwRequests || dbOutdated()) return;
  await refreshAdminBadges();
  if (!S.entered) return;
  const n = S.pwReqs || 0;
  if (n > 0 && (first || n > pwReqShown) && !$('.sheet-back')) toast(`비밀번호 찾기 요청이 ${n}건 있어요 — 눌러서 확인`, { onClick: () => showPwRequests(), ms: 6000 });
  pwReqShown = n;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.entered && S.me && S.me.is_admin) notePwReqs(); });
// 관리자: 비밀번호 찾기 요청 — v1.42: '승인하기' 한 번 → 고객 기기로 알림, 고객이 그 기기에서 바로 새 비밀번호
//   안심할 수 있는 요청(전에 로그인했던 기기 + 등록 번호와 같음)은 바로 승인, 아니면 확인을 한 번 더 받음
async function showPwRequests() {
  if (!api.adminPwRequests) return;
  let list;
  try { list = await api.adminPwRequests(); } catch (e) { showErr(e); return; }
  const tel = (v) => esc(fmtTel(v || ''));
  const safe = (r) => r.can_approve && (r.safe ?? (r.dev_known && r.phone_match));   // 서버가 판단 (다른 기기에서 온 요청이 함께 있으면 안전하지 않음)
  const sig = (good, text) => `<div class="${good ? 'pwr-ok' : 'pwr-warn'}">${ic(good ? 'check' : 'alert', 15, 'flex:none')}<span>${text}</span></div>`;
  const row = (r) => `<div class="pwr" data-id="${esc(r.id)}" data-uid="${esc(r.user_id)}">
      <div class="pwr-h"><b>${esc(r.display_name || '(이름 없음)')}</b><span>@${esc(r.username)}</span>${r.status === 'suspended' ? '<span class="pwr-tag">이용 정지</span>' : r.status === 'pending' ? '<span class="pwr-tag">승인 대기</span>' : ''}<span class="pwr-t">${esc(shortWhen(r.created_at))}</span></div>
      <div class="pwr-p">입력한 번호 <b>${tel(r.phone)}</b>${r.reg_phone && !r.phone_match ? ` · 등록한 번호 <b>${tel(r.reg_phone)}</b>` : ''}${r.dev_kind ? ` · ${esc(r.dev_kind)}` : ''}</div>
      ${r.can_approve ? sig(r.dev_known, r.dev_known ? '전에 이 계정으로 로그인했던 기기에서 보낸 요청이에요' : '처음 보는 기기에서 보낸 요청이에요') : ''}
      ${sig(r.phone_match, r.phone_match ? '가입할 때 등록한 번호와 같아요' : r.reg_phone ? '입력한 번호가 등록한 번호와 달라요' : '등록한 번호가 없는 계정이에요')}
      ${r.note ? `<div class="pwr-n">남긴 말: ${esc(r.note)}</div>` : ''}
      ${r.can_approve && !safe(r) ? `<div class="pwr-n">${r.dev_known && r.phone_match ? '같은 회원에게 다른 기기에서 온 요청도 있어요. ' : ''}다른 사람이 남의 계정을 가져가려는 것일 수 있어요. ${r.reg_phone ? `<b>등록한 번호(${tel(r.reg_phone)})</b>로 전화해서` : '입력한 번호로 전화해 친구 이름·최근 대화 상대처럼 본인만 아는 것을 확인하고,'} 고객 화면에 보이는 <b>확인 번호 6자리</b>를 받아 승인해 주세요.</div>` : ''}
      <div class="pwr-b">${r.can_approve ? `<button class="btn sm" data-pw-approve>${safe(r) ? '승인하기' : '확인 번호로 승인'}</button>` : '<button class="btn sm" data-pw-reset>임시 비밀번호 만들기</button>'}<button class="btn text sm" data-pw-dismiss>요청 닫기</button></div></div>`;
  openSheet({
    title: '비밀번호 찾기 요청',
    body: `<p class="sheet-desc" style="margin-top:0">승인하면 고객 기기로 알림이 가고, 고객이 <b>요청한 기기에서 24시간 안에</b> 새 비밀번호를 정할 수 있어요. 문자를 보낼 필요가 없어요.</p>
      <div id="pwrList">${list.length ? list.map(row).join('') : '<div class="empty-line">처리할 요청이 없어요</div>'}</div>
      <button class="btn gray" data-close style="margin-top:14px">닫기</button>`,
    onMount(sheet, close) {
      let busy = false;
      const drop = (pred) => { $$('.pwr', sheet).forEach((x) => { if (pred(x)) x.remove(); }); afterPwReq(sheet); };
      sheet.addEventListener('click', async (e) => {
        const box = e.target.closest('.pwr'); if (!box || busy) return;
        const r = list.find((x) => String(x.id) === box.dataset.id); if (!r) return;
        const act = e.target.closest('[data-pw-approve]') ? 'approve' : e.target.closest('[data-pw-reset]') ? 'reset' : e.target.closest('[data-pw-dismiss]') ? 'dismiss' : '';
        if (!act) return;
        if (act === 'dismiss' && !(await ask('요청을 닫을까요?', '비밀번호는 바뀌지 않아요. 장난이거나 이미 해결된 요청일 때 닫아 주세요.', '닫기', false))) return;
        let code = null;
        if (act === 'approve' && !safe(r)) { code = await askConfirmCode(r); if (!code) return; }
        if (act === 'reset' && !r.phone_match && !(await ask('본인인지 확인했나요?', r.reg_phone
          ? `입력한 번호가 등록한 번호와 달라요. 임시 비밀번호는 등록한 번호(${fmtTel(r.reg_phone)})로만 보낼게요.`
          : '등록한 번호가 없는 계정이에요. 전화로 본인만 아는 것을 물어 확인했을 때만 진행해 주세요.', '확인했어요', true))) return;
        busy = true; $$('.pwr-b .btn', box).forEach((b) => { b.disabled = true; });
        try {
          const pw = await api.adminResolvePwRequest(r.id, act, code);
          if (act === 'approve') {   // 같은 회원의 다른 요청은 서버에서 함께 닫힘
            drop((x) => x.dataset.uid === String(r.user_id));
            toast(r.can_notify ? '승인했어요. 고객 기기로 알림을 보냈어요' : '승인했어요. 고객이 끼리톡을 다시 열면 새 비밀번호를 정할 수 있어요', { ms: 4000 });
          } else if (act === 'reset') {
            drop((x) => x.dataset.uid === String(r.user_id)); close();
            setTimeout(() => showTempPasswordFor(r, pw), 250);
          } else { drop((x) => x === box); toast('요청을 닫았어요'); }
        } catch (ex) {
          if (/이미 처리된/.test(ex.message || '')) { drop((x) => x === box); toast('다른 관리자가 이미 처리했거나 고객이 취소한 요청이에요'); }
          else { $$('.pwr-b .btn', box).forEach((b) => { b.disabled = false; }); showErr(ex); }
        } finally { busy = false; }
      });
    },
  });
}
// 확인 번호 넣기 — 고객 화면에 보이는 6자리 (전화로 물어봄) → 요청한 사람이 그 고객인지 정확히 맞춤
function askConfirmCode(r) {
  return new Promise((resolve) => {
    let v = null;
    const to = r.reg_phone || r.phone;
    openSheet({ title: '확인 번호로 승인',
      body: `<p class="sheet-desc" style="margin-top:0"><b>${esc(r.display_name || '')} (@${esc(r.username)})</b>님의 ${r.reg_phone ? '<b>등록한 번호</b>' : '입력한 번호'} <b>${esc(fmtTel(to || ''))}</b>로 전화해서, 고객 끼리톡 화면에 보이는 <b>확인 번호 6자리</b>를 불러 달라고 하세요.</p>
        ${r.reg_phone ? '' : '<p class="sheet-desc">등록한 번호가 없는 계정이에요. 친구 이름·최근 대화 상대처럼 본인만 아는 것도 꼭 물어보세요.</p>'}
        ${to ? `<a class="btn line" href="tel:${esc(to.replace(/[^0-9]/g, ''))}" style="margin-bottom:12px">${ic('call', 20)}전화 걸기</a>` : ''}
        <div class="auth-fields">${fieldHtml('cfCode', '확인 번호', { type: 'tel', ph: '6자리 숫자', max: 7, help: '번호가 다르면 승인하지 마세요 — 다른 사람이 보낸 요청일 수 있어요' })}</div>
        <button class="btn" id="cfOk" style="margin-top:16px">승인하기</button>`,
      onMount(sheet, close) {
        const inp = $('#f-cfCode', sheet); inp.setAttribute('inputmode', 'numeric');
        setTimeout(() => inp.focus(), 300);
        inp.addEventListener('input', () => setFieldErr(sheet, 'cfCode', ''));
        $('#cfOk', sheet).onclick = () => {
          const c = inp.value.replace(/[^0-9]/g, '');
          if (c.length !== 6) { setFieldErr(sheet, 'cfCode', '확인 번호 6자리를 넣어 주세요'); return; }
          v = c; close();
        };
        onSheetGone(sheet, () => resolve(v));
      } });
  });
}
function afterPwReq(sheet) {
  { const l = $('#pwrList', sheet); if (l && !$('.pwr', l)) l.innerHTML = '<div class="empty-line">처리할 요청이 없어요</div>'; }
  refreshAdminBadges();
  if (S.admin && S.admin.sec === 'home' && admMain()) renderHomeSec();   // 현황의 '처리할 일' 다시 그림
}
// 임시 비밀번호 + 보낼 문자 (등록한 번호로 · 문자 앱 바로 열기)
function showTempPasswordFor(r, pw) {
  const text = `[${APP}] @${r.username} 님의 임시 비밀번호는 ${pw} 이에요. 로그인하면 새 비밀번호로 바꾸는 화면이 나와요.`;
  const to = r.reg_phone || r.phone || '';
  const tel = to.replace(/[^0-9]/g, '');
  openSheet({
    title: '임시 비밀번호', bare: true,
    body: `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:16px">
        <div class="key-icon">${ic('key', 30)}</div>
        <h3 style="font-size:calc(19px * var(--fs, 1));font-weight:700;margin:14px 0 0;letter-spacing:-0.4px">임시 비밀번호가 발급됐어요</h3>
        <p style="font-size:calc(14px * var(--fs, 1));color:var(--ink2);margin:8px 0 0;line-height:1.6">${esc(r.display_name || r.username)}님의 ${r.reg_phone ? '등록한 번호' : '확인한 번호'} <b>${esc(fmtTel(to))}</b>로 문자를 보내 주세요.</p>
        <div class="temp-pw">${esc(pw)}</div></div>
      <div class="pwr-msg" id="pwrMsg">${esc(text)}</div>
      ${tel ? `<a class="btn" style="margin-top:12px" href="sms:${tel}?&body=${encodeURIComponent(text)}">${ic('mail', 20)}문자 앱으로 보내기</a>` : ''}
      <button class="btn line" data-copy-msg style="margin-top:8px">${ic('copy', 20)}보낼 문자 복사</button>
      <button class="btn text" data-close style="margin-top:6px">닫기</button>`,
    onMount(sheet) {
      const dim = sheet.previousElementSibling; if (dim) dim.removeAttribute('data-close');   // 바깥을 잘못 눌러 놓치지 않게
      $('[data-copy-msg]', sheet).onclick = async () => {
        try { await navigator.clipboard.writeText(text); toast('보낼 문자를 복사했어요'); } catch { toast('복사하지 못했어요. 직접 적어 주세요', { error: true }); }
      };
    },
  });
}

function showChangePassword({ temp = false } = {}) {
  openSheet({
    title: temp ? '새 비밀번호로 바꿔 주세요' : '비밀번호 변경',
    body: `<div class="auth-fields">
        ${temp ? `<p class="sheet-desc" style="margin-top:0">지금은 운영팀이 알려 드린 <b>임시 비밀번호</b>로 로그인했어요. 나만 아는 새 비밀번호로 바꿔 주세요.</p>` : ''}
        ${fieldHtml('cur', temp ? '임시 비밀번호' : '현재 비밀번호', { type: 'password', ph: temp ? '받은 임시 비밀번호' : '현재 비밀번호', auto: 'current-password' })}
        ${fieldHtml('n1', '새 비밀번호', { type: 'password', ph: '6자 이상', help: '6자 이상', auto: 'new-password' })}
        ${fieldHtml('n2', '새 비밀번호 확인', { type: 'password', ph: '한 번 더 입력', auto: 'new-password' })}
      </div><button class="btn" id="pwOk" style="margin-top:20px">변경하기</button>`,
    onMount(sheet, close) {
      if (temp && S.loginPw) { const c = $('#f-cur', sheet); if (c) c.value = S.loginPw; }   // 방금 로그인할 때 쓴 임시 비밀번호
      sheet.addEventListener('input', (e) => { if (e.target.name) setFieldErr(sheet, e.target.name, ''); });
      $('#pwOk', sheet).onclick = async () => {
        const v = (k) => $(`#f-${k}`, sheet).value;
        const errs = {};
        if (!v('cur')) errs.cur = '현재 비밀번호를 입력해 주세요';
        if (v('n1').length < 6) errs.n1 = '6자 이상 입력해 주세요';
        if (!v('n2') || v('n2') !== v('n1')) errs.n2 = '비밀번호가 일치하지 않아요';
        ['cur', 'n1', 'n2'].forEach((k) => setFieldErr(sheet, k, errs[k] || ''));
        if (Object.keys(errs).length) return;
        const btn = $('#pwOk', sheet); btn.disabled = true;
        try {
          await api.changePassword(v('cur'), v('n1'), await getCaptchaToken()); close(); toast('비밀번호를 바꿨어요');
          S.loginPw = '';
          if (S.sec && S.sec.temp_pw && api.clearTempPassword) {   // v1.41
            S.sec.temp_pw = false; api.clearTempPassword().catch(() => {});
            if (S.tab === 'more' && !S.room) renderMain();
            const np = v('n1'); if (!S.sec.recovery && api.createRecoveryCode) setTimeout(() => offerRecoveryAfterReset(np), 600);
          }
        }
        catch (e) { btn.disabled = false; setFieldErr(sheet, /현재/.test(e.message) ? 'cur' : 'n1', e.message); }
      };
    },
  });
}

// ---------------------------------------------------------------------
// 관리자 화면 (#/admin)
// ---------------------------------------------------------------------
const ST_LABEL = { active: '정상', pending: '승인 대기', suspended: '정지', admin: '관리자' };
const stOf = (u) => (u.status === 'active' && u.is_admin ? 'admin' : u.status);

// v1.12: 없어진 방에 남은 사진·파일 정리 (quiet = 회원 탈퇴 뒤 자동으로, 묻지 않고)
async function cleanOrphans(quiet, btn) {
  try {
    if (btn) btn.disabled = true;
    const list = await api.adminOrphanMedia();
    if (!list.length) { if (!quiet) toast('정리할 사진·파일이 없어요'); return; }
    const total = list.reduce((a, x) => a + (Number(x.size) || 0), 0);
    if (!quiet && !(await ask(`남은 사진·파일 ${list.length}개를 지울까요?`, `없어진 대화방에 남아 있던 파일이에요 (약 ${fmtSize(total)}). 아무도 볼 수 없는 파일이라 지워도 대화에는 영향이 없어요.`, '지우기', true))) return;
    const n = await api.removeMedia(list);
    if (!quiet || n) toast(n ? `사진·파일 ${n}개를 지웠어요 (약 ${fmtSize(total)})` : '지우지 못했어요. 잠시 후 다시 해 주세요', { error: !n });
  } catch (e) { if (!quiet) showErr(e); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
}
// ---------------------------------------------------------------------
// v1.18: 관리자 화면 — 현황 · 회원 · 신고 · 문의 · 운영 (휴대폰: 위쪽 탭 / PC: 왼쪽 메뉴)
// ---------------------------------------------------------------------
const ADM_SECS = [['home', '현황', 'shield'], ['members', '회원', 'user'], ['reports', '신고', 'flag'], ['inquiries', '문의', 'mail'], ['ops', '운영', 'more']];
const MEMBER_FILTERS = [['all', '전체'], ['pending', '승인 대기'], ['suspended', '정지'], ['reported', '신고 있음'], ['new', '신규 7일'], ['dormant', '휴면 30일'], ['admin', '관리자']];
const MEMBER_SORTS = [['recent', '최근 가입순'], ['seen', '최근 접속순'], ['name', '이름순'], ['reports', '신고 많은 순']];
const INQ_CATS = [['use', '이용 문의'], ['bug', '오류 신고'], ['account', '계정·탈퇴'], ['suggest', '제안'], ['other', '기타']];
const INQ_CAT = Object.fromEntries(INQ_CATS);
const INQ_ST = { open: '답변 대기', answered: '답변 완료', closed: '종료' };
const SANCTION_LABEL = { suspend: '이용 정지', unsuspend: '정지 해제', auto_unsuspend: '정지 기간 끝남', delete_message: '메시지 삭제', approve: '가입 승인', unfriend: '친구 삭제' };
const PAGE_SIZE = 50;
const fmtDT = (iso) => { if (!iso) return '-'; const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${fmtTime(iso)}`; };
const untilTxt = (u) => (u.suspended_until ? `${fmtDT(u.suspended_until)}까지 정지` : '영구 정지');

async function openAdmin(sec) {
  if (!S.me || !S.me.is_admin) { afterBack(() => location.replace('#/more')); return; }
  closeAllSheets();
  const A = S.admin = S.admin || {
    sec: 'home', badges: {}, dash: null, chart: 'active',
    members: { q: '', filter: 'all', sort: 'recent', rows: [], total: 0, loaded: false, busy: false, seq: 0 },
    reports: { status: 'open' }, inquiries: { status: 'open', rows: [], total: 0 },
  };
  if (sec) A.sec = sec;
  const el = $('#admin');
  if (el.hidden || !$('#admMain')) {
    el.hidden = false;
    app.classList.add('adm-wide');
    el.innerHTML = `<div class="adm">
      <aside class="adm-nav">
        <div class="adm-top"><button class="ibtn" data-act="admin-back" aria-label="뒤로">${ic('back', 24)}</button><h1>관리자</h1>
          <button class="ibtn adm-refresh" data-act="admin-refresh" aria-label="새로고침">${ic('retry', 20)}</button></div>
        <nav class="adm-tabs" aria-label="관리 메뉴">${ADM_SECS.map(([k, l, i]) => `<button data-act="admin-sec" data-s="${k}">${ic(i, 19)}<span>${l}</span><i class="adm-badge" id="admBadge-${k}"></i></button>`).join('')}</nav>
      </aside>
      <section class="adm-main scroll" id="admMain"></section>
    </div>`;
  }
  $$('.adm-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.s === A.sec));
  refreshAdminBadges();
  renderAdminSection();
}
function closeAdmin() {
  const el = $('#admin');
  app.classList.remove('adm-wide');
  if (el && !el.hidden) { el.hidden = true; el.innerHTML = ''; }
}
function adminGo(sec) { go(sec === 'home' ? '#/admin' : '#/admin/' + sec); }
const admMain = () => $('#admMain');
const admLoading = () => { const m = admMain(); if (m) m.innerHTML = '<div class="spinner"></div>'; };
const admError = (e) => { const m = admMain(); if (m) m.innerHTML = `<div class="empty-state"><b>불러오지 못했어요</b><p>${esc(e.message || '')}</p><button class="btn line sm" data-act="admin-refresh">다시 시도</button></div>`; };

// 메뉴 배지 (승인 대기 · 처리할 신고 · 답변할 문의)
async function refreshAdminBadges() {
  if (!S.me || !S.me.is_admin) return;
  let b = null;
  try { b = api.adminBadges ? await api.adminBadges() : null; } catch { b = null; }
  if (!b) {   // 데이터베이스가 예전 버전이면 있는 것만
    b = {};
    try { b.pending = ((await api.adminSettings()) || {}).pending || 0; } catch { /* 없음 */ }
    try { b.reports = api.adminOpenReports ? await api.adminOpenReports() : 0; } catch { /* 없음 */ }
  }
  S.pending = b.pending || 0; S.openReports = b.reports || 0; S.openInquiries = b.inquiries || 0; S.pwReqs = b.pw_requests || 0;
  if (S.admin) S.admin.badges = b;
  const set = (id, n) => { const e = $('#' + id); if (e) e.textContent = n ? (n > 99 ? '99+' : String(n)) : ''; };
  set('admBadge-members', b.pending); set('admBadge-reports', b.reports); set('admBadge-inquiries', b.inquiries); set('admBadge-home', b.pw_requests);
  const more = $('#adminTodo');
  if (more) more.innerHTML = adminTodoChips();
}
const adminTodoChips = () => [[S.pending, '승인 대기'], [S.openReports, '신고'], [S.openInquiries, '문의'], [S.pwReqs, '비밀번호 요청']]
  .filter(([n]) => n).map(([n, l]) => `<span class="chip-lemon">${l} ${n}</span>`).join('');
function refreshReportBadge() { refreshAdminBadges(); }

function renderAdminSection() {
  const A = S.admin; if (!A || !admMain()) return;
  admMain().scrollTop = 0;
  if (A.sec === 'members') return renderMembersSec();
  if (A.sec === 'reports') return renderReportsSec();
  if (A.sec === 'inquiries') return renderInquiriesSec();
  if (A.sec === 'ops') return renderOpsSec();
  return renderHomeSec();
}

// ---------- 현황 ----------
async function renderHomeSec() {
  const A = S.admin;
  if (!A.dash) admLoading();
  let d;
  try { d = await api.adminDashboard(); } catch (e) { if (S.admin && A.sec === 'home') admError(e); return; }
  if (!S.admin || A.sec !== 'home' || !admMain()) return;
  A.dash = d;
  const tile = (k, n, sub, act = '') => `<${act ? `button data-act="admin-sec" data-s="${act}"` : 'div'} class="kpi"><span class="k">${k}</span><b class="n">${Number(n || 0).toLocaleString()}</b><span class="s">${sub}</span></${act ? 'button' : 'div'}>`;
  const todo = [
    ['members', 'pending', d.pending, '가입 승인 대기', '승인하거나 거절해 주세요'],
    ['reports', null, d.open_reports, '처리할 신고', '가능한 한 24시간 안에 확인해요'],
    ['inquiries', null, d.open_inquiries, '답변할 문의', '회원이 답을 기다리고 있어요'],
    ['pwreq', null, d.pw_requests ?? S.pwReqs, '비밀번호 찾기 요청', '본인인지 확인하고 승인해 주세요'],   // v1.41
  ].filter((t) => t[2] > 0);
  admMain().innerHTML = `<div class="adm-sec">
    <div class="adm-h"><h2>현황</h2><span class="adm-date">${fmtDate(new Date().toISOString())}</span></div>
    ${dbOutdated() ? dbUpdateCard() : ''}
    <div class="kpis">
      ${tile('전체 회원', d.total, `사용 중 ${d.active} · 정지 ${d.suspended}`, 'members')}
      ${tile('오늘 접속', d.today_active, `7일 ${d.active_7d} · 30일 ${d.active_30d}`)}
      ${tile('오늘 가입', d.today_signups, `최근 7일 ${d.new7}명`)}
      ${tile('오늘 메시지', d.messages_today, '시스템 안내 제외')}
    </div>
    <div class="card adm-card"><div class="card-head">처리할 일</div>
      ${todo.length ? todo.map(([s, f, n, l, sub]) => `<button class="item" data-act="${s === 'pwreq' ? 'admin-pwreq' : 'admin-todo'}" data-s="${s}" data-f="${f || ''}"><span class="todo-n">${n}</span><span class="label">${l}<span class="sub">${sub}</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>`).join('')
    : '<div class="empty-line">지금 처리할 일이 없어요</div>'}</div>
    <div class="card adm-card"><div class="card-head chart-head">최근 14일
      <div class="seg mini">${[['active', '접속'], ['signups', '가입'], ['messages', '메시지']].map(([k, l]) => `<button type="button" data-act="admin-chart" data-k="${k}" class="${A.chart === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div id="admChart">${chartSvg(d.series || [], A.chart)}</div>
      ${A.chart === 'active' ? '<p class="chart-note">접속자 수는 v1.18 을 설치한 날부터 쌓여요.</p>' : ''}</div>
    <div class="card adm-card"><div class="card-head">회원 구성</div>
      <div class="mix">${[['신규 7일', d.new7, 'new'], ['휴면 30일', d.dormant, 'dormant'], ['승인 대기', d.pending, 'pending'], ['정지', d.suspended, 'suspended'], ['관리자', d.admins, 'admin']]
    .map(([l, n, f]) => `<button data-act="admin-todo" data-s="members" data-f="${f}"><b>${n}</b><span>${l}</span></button>`).join('')}</div></div>
    <div class="card adm-card" id="admUsage">${usageHtml(A.usage)}</div>
  </div>`;
  loadUsage();
}

// ---------- v1.20.2: 데이터베이스(schema.sql) 버전 확인 ----------
const DB_VERSION_NEEDED = '1.34';   // 이 앱이 쓰는 데이터베이스 기능의 버전 (schema.sql 을 바꾸면 함께 올림)
const verNum = (v) => String(v || '0').split('.').reduce((a, x, i) => a + (Number(x) || 0) / (1000 ** i), 0);
const dbOutdated = () => verNum(S.dbVersion) < verNum(DB_VERSION_NEEDED);
function dbUpdateCard() {
  return `<div class="db-warn">${ic('alert', 20, 'flex:none')}<div><b>데이터베이스 업데이트가 필요해요</b>
    <p>앱은 v${esc(VERSION)} 인데 데이터베이스는 ${S.dbVersion ? `v${esc(S.dbVersion)}` : '예전 버전'}이에요. 그래서 일부 기능(친구 삭제 등)이 안 돼요.</p>
    <ol><li>Supabase 대시보드 → 왼쪽 <b>SQL Editor</b></li><li>새 <b>supabase/schema.sql</b> 파일 내용을 <b>전체</b> 복사해 붙여넣기</li><li><b>Run</b> → 아래에 <b>Success</b> 가 나오면 끝</li><li>앱을 껐다 켜기</li></ol></div></div>`;
}

// ---------- v1.19: 사용량 (Supabase 요금제 한도와 비교) ----------
const PLAN_LIMITS = {
  free: { label: '무료', db: 500 * 1024 ** 2, storage: 1024 ** 3, mau: 50000, rt: 2e6 },
  pro: { label: 'Pro', db: 8 * 1024 ** 3, storage: 100 * 1024 ** 3, mau: 100000, rt: 5e6 },
};
const BYTES_PER_MSG = 350;   // 메시지 1개가 데이터베이스에서 차지하는 대략적인 크기 (색인 포함, 실측 약 300바이트)
const RT_PER_MSG = 6;        // 1:1 대화 기준 메시지 1개당 실시간 전달 수 (메시지·보낸 사람 읽음·상대 읽음 각각 보내기+받기)
const KEEP_OPTIONS = [[3, '3일'], [7, '7일'], [14, '14일'], [30, '30일'], [90, '90일'], [0, '기간 없이 보관']];
const MSG_KEEP_OPTIONS = [[7, '7일'], [14, '14일'], [30, '30일'], [90, '90일'], [180, '180일'], [365, '1년'], [0, '기간 없이 보관']];   // v1.21
function fmtBytes(n) {
  n = Number(n) || 0;
  return n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(n >= 10 * 1024 ** 3 ? 0 : 1).replace(/\.0$/, '')}GB` : fmtSize(n);
}
async function loadUsage() {
  const A = S.admin; if (!A || !api.adminUsage) return;
  try { A.usage = await api.adminUsage(); A.usageErr = null; }
  catch (e) { A.usageErr = e.message || '불러오지 못했어요'; }
  const box = $('#admUsage'); if (box && S.admin === A) box.innerHTML = usageHtml(A.usage);
}
function usageHtml(u) {
  const A = S.admin || {};
  if (!u) return `<div class="card-head">사용량</div><div class="empty-line">${A.usageErr ? esc(A.usageErr) : '불러오는 중…'}</div>`;
  const L = PLAN_LIMITS[u.plan] || PLAN_LIMITS.free;
  const st = u.storage || {};
  const storage = Object.values(st).reduce((a, x) => a + (Number(x.bytes) || 0), 0);
  const chat = ['chat-images', 'chat-files'].reduce((a, b) => a + (st[b] ? Number(st[b].bytes) || 0 : 0), 0);
  const keep = Number(u.keep_days) || 0;
  const msgKeep = Number(u.msg_keep_days) || 0;   // v1.21
  const dbDay = (Number(u.msgs_24h) || 0) * BYTES_PER_MSG;
  const dbLeft = dbDay > 0 ? Math.max(0, Math.floor((L.db - Number(u.db_bytes)) / dbDay)) : null;
  const steady = storage - chat + (Number(u.upload_24h) || 0) * keep;
  const rtEst = (Number(u.msgs_24h) || 0) * 30 * RT_PER_MSG;
  const dash = A.dash || {};   // 접속자 수는 현황판 숫자를 같이 씀 (같은 계산을 두 번 하지 않게)
  const mau = Number(dash.active_30d) || 0; const dau = Number(dash.today_active) || 0;
  const bar = (label, used, limit, val, sub) => {
    const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
    const lv = pct >= 90 ? 'hot' : pct >= 70 ? 'warm' : '';
    return `<div class="use-row ${lv}"><div class="use-top"><span class="use-l">${label}</span><span class="use-v">${val} <small>${Math.round(pct)}%</small></span></div>
      <div class="use-bar" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct.toFixed(1)}%"></i></div>${sub ? `<div class="use-sub">${sub}</div>` : ''}</div>`;
  };
  const rows = [
    bar('대화 내용 저장', Number(u.db_bytes), L.db, `${fmtBytes(u.db_bytes)} / ${fmtBytes(L.db)}`,
      (msgKeep && dbDay > 0 ? `하루 약 ${fmtBytes(dbDay)}씩 늘고, 대화 ${msgKeep}일 보관이면 글은 약 ${fmtBytes(dbDay * msgKeep)} 정도로 유지돼요`
        : dbDay > 0 ? `하루 약 ${fmtBytes(dbDay)}씩 늘어요${dbLeft !== null ? (dbLeft > 3650 ? ' · 한참 여유 있어요' : ` · 이 속도면 약 ${dbLeft.toLocaleString()}일 뒤 가득 차요`) : ''}` : (msgKeep ? `대화 ${msgKeep}일 보관` : ''))
      + (Number(u.old_msgs) ? `<br><b>기간 지난 대화 ${Number(u.old_msgs) > 100000 ? '10만' : Number(u.old_msgs).toLocaleString()}개${Number(u.old_msgs) > 100000 ? ' 이상' : ''}</b> 정리 대기 <button class="link-btn" data-act="admin-purge-msgs">지금 정리</button>` : '')),
    bar('사진·파일 저장', storage, L.storage, `${fmtBytes(storage)} / ${fmtBytes(L.storage)}`,
      `최근 24시간 ${fmtBytes(u.upload_24h)} 올라옴 · ${keep ? `${keep}일 보관이면 약 ${fmtBytes(steady)} 정도로 유지돼요` : '보관 기간이 없어 계속 늘어나요'}`
      + (Number(u.expired_files) ? `<br><b>기간 지난 파일 ${Number(u.expired_files).toLocaleString()}개 (${fmtBytes(u.expired_bytes)})</b> 정리 대기 <button class="link-btn" data-act="admin-clean-expired">지금 정리</button>` : '')),
    bar('한 달 접속 회원', mau, L.mau, `${mau.toLocaleString()}명 / ${L.mau.toLocaleString()}명`, `오늘 ${dau.toLocaleString()}명 · 전체 회원 ${Number(u.users).toLocaleString()}명`),
    bar('실시간 전달(예상)', rtEst, L.rt, `월 약 ${Math.round(rtEst).toLocaleString()}건 / ${L.rt.toLocaleString()}건`, `오늘 메시지 수로 어림한 값이에요 (단체방이 많으면 더 늘어요)`),
  ];
  const near = [Number(u.db_bytes) / L.db, storage / L.storage, mau / L.mau, rtEst / L.rt].some((x) => x >= 0.8);
  return `<div class="card-head chart-head">사용량
      <div class="seg mini">${Object.entries(PLAN_LIMITS).map(([k, v]) => `<button type="button" data-act="admin-plan" data-p="${k}" class="${u.plan === k ? 'on' : ''}">${v.label}</button>`).join('')}</div></div>
    <div class="use-body">${rows.join('')}
      ${near ? `<div class="use-warn">${ic('alert', 18, 'flex:none')}<span>${u.plan === 'pro' ? '포함된 양을 넘으면 Supabase 에서 추가 요금이 나와요.' : '무료 한도에 가까워졌어요. Supabase 를 Pro 요금제(월 25달러)로 바꿀 때가 됐어요.'}</span></div>` : ''}
      <a class="use-link" href="https://supabase.com/dashboard/org/_/usage" target="_blank" rel="noopener">데이터 전송량 등 정확한 사용량은 Supabase 사용량 화면에서 ${ic('chev', 16, 'flex:none')}</a>
      <p class="chart-note">막대는 ${L.label} 요금제 기준이에요. 위의 버튼으로 기준을 바꿀 수 있어요.</p></div>`;
}
// v1.19: 보관 기간이 지난 사진·파일 정리 (quiet = 관리자 앱이 하루 두 번 알아서, 묻지 않고)
async function cleanExpired(quiet, btn) {
  if (!api.adminExpiredMedia) return;
  try {
    if (btn) btn.disabled = true;
    // 먼저 묻고 나서 목록을 받음 (목록을 받는 순간 '지움' 으로 표시되므로)
    if (!quiet) {
      const u = S.admin && S.admin.usage;
      const what = u && Number(u.expired_files) ? `${Number(u.expired_files).toLocaleString()}개 (약 ${fmtBytes(u.expired_bytes)})` : '';
      if (!(await ask(`기간 지난 사진·파일${what ? ` ${what}` : ''}을 지울까요?`, `보관 기간(${S.keepDays || '?'}일)이 지난 파일이에요. 대화에는 '보관 기간이 지나 삭제됐어요' 로 보여요. 되돌릴 수 없어요.`, '지우기', true))) return;
    }
    let removed = 0; let bytes = 0;
    for (let round = 0; round < 5; round++) {
      const list = await api.adminExpiredMedia(1000);
      if (!list.length) break;
      const n = await api.removeMedia(list);
      removed += n; bytes += list.reduce((a, x) => a + (Number(x.size) || 0), 0);
      if (!n || list.length < 1000) break;
    }
    if (!quiet) toast(removed ? `사진·파일 ${removed.toLocaleString()}개를 지웠어요 (약 ${fmtBytes(bytes)})` : '정리할 사진·파일이 없어요');
    if (S.admin && S.admin.sec === 'home') loadUsage();
  } catch (e) { if (!quiet) showErr(e); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
}
// 막대그래프 (값에 맞게 눈금 · 날짜는 이틀마다)
function chartSvg(series, key) {
  const W = 640, H = 220, L = 46, R = 8, T = 18, B = 30;
  const vals = series.map((x) => Number(x[key]) || 0);
  const max = Math.max(1, ...vals);
  const step = max <= 4 ? 1 : Math.ceil(max / 4 / (10 ** Math.floor(Math.log10(max / 4)))) * (10 ** Math.floor(Math.log10(max / 4)));
  const top = Math.ceil(max / step) * step;
  const bw = (W - L - R) / Math.max(1, series.length);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  let g = '';
  for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="cg"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ct">${v}</text>`;
  const bars = series.map((x, i) => {
    const v = vals[i]; const h = (H - T - B) - (y(v) - T);
    const d = String(x.d || '').slice(5).replace('-', '/').replace(/^0/, '');
    return `<rect x="${L + i * bw + bw * 0.18}" y="${y(v)}" width="${bw * 0.64}" height="${Math.max(0, h)}" rx="3" class="cb ${i === series.length - 1 ? 'today' : ''}"><title>${esc(x.d)}: ${v}</title></rect>`
      + (v && (i === series.length - 1 || v === max) ? `<text x="${L + i * bw + bw / 2}" y="${y(v) - 4}" text-anchor="middle" class="cv">${v}</text>` : '')
      + ((series.length - 1 - i) % 2 === 0 ? `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle" class="ct">${d}</text>` : '');
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 14일 막대그래프">${g}${bars}</svg>`;
}

// ---------- 회원 ----------
function renderMembersSec() {
  const M = S.admin.members;
  admMain().innerHTML = `<div class="adm-sec">
    <div class="adm-h"><h2>회원</h2><span class="adm-date" id="memTotal">${M.loaded ? `총 ${M.total.toLocaleString()}명` : ''}</span></div>
    <div class="mem-tools">
      <label class="search">${ic('search', 20, 'flex:none')}<input id="adminSearch" placeholder="이름·아이디·휴대폰 번호 검색" value="${esc(M.q)}" autocapitalize="off" spellcheck="false"></label>
      <select id="memSort" class="adm-select" aria-label="정렬">${MEMBER_SORTS.map(([k, l]) => `<option value="${k}" ${M.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div class="filters">${MEMBER_FILTERS.map(([k, l]) => `<button data-act="admin-filter" data-f="${k}" class="${M.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card mem-card" id="adminList"><div class="spinner"></div></div>
    <div id="memMore"></div>
  </div>`;
  const input = $('#adminSearch');
  let t = null;
  input.oninput = () => { clearTimeout(t); t = setTimeout(() => { M.q = input.value.trim(); loadMembers(true); }, 300); };
  $('#memSort').onchange = (e) => { M.sort = e.target.value; loadMembers(true); };
  if (M.loaded) drawMembers(); else loadMembers(true);
}
async function loadMembers(reset) {
  const M = S.admin && S.admin.members; if (!M) return;
  const seq = ++M.seq;
  if (reset) { M.rows = []; M.total = 0; const l = $('#adminList'); if (l) l.innerHTML = '<div class="spinner"></div>'; }
  M.busy = true; drawMore();
  try {
    const rows = await api.adminMemberPage({ q: M.q, filter: M.filter, sort: M.sort, limit: PAGE_SIZE, offset: reset ? 0 : M.rows.length });
    if (!S.admin || seq !== M.seq) return;
    M.rows = reset ? rows : M.rows.concat(rows);
    M.total = rows.length ? Number(rows[0].total) : (reset ? 0 : M.total);
    M.loaded = true;
  } catch (e) {
    if (seq === M.seq) { const l = $('#adminList'); if (l) l.innerHTML = `<div class="empty-line">${esc(e.message || '불러오지 못했어요')}</div>`; }
    M.busy = false; drawMore(); return;
  }
  M.busy = false;
  drawMembers();
}
const ST_CHIP = (u) => { const s = stOf(u); return `<span class="chip ${s}">${ST_LABEL[s]}</span>`; };
function drawMembers() {
  const M = S.admin.members; const box = $('#adminList'); if (!box) return;
  const tt = $('#memTotal'); if (tt) tt.textContent = `총 ${M.total.toLocaleString()}명`;
  if (!M.rows.length) { box.innerHTML = '<div class="empty-line">조건에 맞는 회원이 없어요</div>'; drawMore(); return; }
  box.innerHTML = `<div class="mem-head" aria-hidden="true"><span>회원</span><span>상태</span><span>가입일</span><span>최근 접속</span><span>신고</span></div>`
    + M.rows.map((u) => `<button class="mrow row mem-row" data-act="admin-user" data-id="${esc(u.id)}">${av(u, 40)}
      <div class="meta"><span class="name">${esc(u.display_name)}</span><span class="desc">@${esc(u.username)}<span class="m-only"> · ${esc(fmtAgo(u.last_seen_at))}</span></span></div>
      <span class="c-st">${ST_CHIP(u)}${u.status === 'suspended' ? `<span class="m-until">${esc(u.suspended_until ? fmtDT(u.suspended_until) + '까지' : '영구')}</span>` : ''}</span>
      <span class="c-d pc-only">${fmtDay(u.created_at)}</span>
      <span class="c-d pc-only">${esc(fmtAgo(u.last_seen_at))}</span>
      <span class="c-r">${u.open_reports ? `<span class="chip suspended">신고 ${u.open_reports}</span>` : u.reports ? `<span class="r-n">${u.reports}</span>` : '<span class="r-n">-</span>'}</span></button>`).join('');
  drawMore();
}
function drawMore() {
  const M = S.admin && S.admin.members; const el = $('#memMore'); if (!M || !el) return;
  const left = M.total - M.rows.length;
  el.innerHTML = M.busy && M.rows.length ? '<div class="spinner"></div>'
    : left > 0 ? `<button class="btn line sm more-btn" data-act="admin-more">더 보기 (${left.toLocaleString()}명 남음)</button>` : '';
}

// 회원 상세
async function showAdminUser(id) {
  let u;
  try { u = await api.adminMemberDetail(id); } catch (e) { showErr(e); return; }
  const self = u.id === S.uid;
  const s = stOf(u);
  const B = (label, x, kind) => `<button class="btn md ${kind}" data-x="${x}" ${self ? 'disabled' : ''}>${label}</button>`;
  const btns = {
    pending: [B('가입 승인', 'approve', ''), B('가입 거절 (강제 탈퇴)', 'delete', 'danger-line')],
    active: [B('이용 정지', 'suspend', 'line'), B('비밀번호 초기화', 'reset', 'line'), B('관리자로 지정', 'admin', 'line'), B('강제 탈퇴', 'delete', 'danger-line')],
    suspended: [B('정지 해제', 'unsuspend', ''), B('정지 기간 바꾸기', 'suspend', 'line'), B('비밀번호 초기화', 'reset', 'line'), B('강제 탈퇴', 'delete', 'danger-line')],
    admin: [B('관리자 해제', 'admin', 'line'), B('비밀번호 초기화', 'reset', 'line')],
  }[s];
  if (u.phone) btns.splice(btns.length - (s === 'admin' ? 0 : 1), 0, `<button class="btn md line" data-x="clearphone">휴대폰 번호 삭제</button>`);
  if (Number(u.friend_count) > 0) btns.unshift(`<button class="btn md line" data-x="unfriend">${ic('userx', 18)}친구 삭제</button>`);   // v1.20
  if (s === 'active' || s === 'admin') btns.unshift(`<button class="btn md soft" data-x="connect">${ic('userplus', 18)}친구 연결</button>`);
  const cell = (k, v, wide) => `<div class="cell ${wide ? 'wide' : ''}"><span>${k}</span><b>${v}</b></div>`;
  openSheet({
    title: '회원 정보',
    body: `<div class="m-head">${av(u, 64)}<div class="meta" style="gap:6px"><div class="nm"><b>${esc(u.display_name)}</b>${ST_CHIP(u)}</div><span class="desc">@${esc(u.username)}${u.status_message ? ` · ${esc(u.status_message)}` : ''}</span></div></div>
      ${u.status === 'suspended' ? `<div class="note-berry">${ic('ban', 16, 'flex:none')}${esc(untilTxt(u))}</div>` : ''}
      <div class="grid3">
        ${cell('가입일', fmtDay(u.created_at))}${cell('최근 접속', esc(fmtAgo(u.last_seen_at)))}${cell('30일 중 접속', `${u.active_days_30}일`)}
        ${cell('친구', `${u.friend_count}명`)}${cell('대화방', `${u.room_count}개`)}${cell('보낸 메시지', Number(u.message_count).toLocaleString())}
        ${cell('받은 신고', `${u.reports_received}건`)}${cell('한 신고', `${u.reports_made}건`)}${cell('문의', `${u.inquiries}건`)}
        ${cell('휴대폰 번호', u.phone ? esc(fmtPhone(u.phone)) : '등록 안 함', true)}
        ${cell('약관 동의', u.terms_agreed_at ? fmtDT(u.terms_agreed_at) : '아직 안 함', true)}
      </div>
      ${api.adminPushInfo && !dbOutdated() ? `<div class="adm-block" id="admPush"><div class="blk-h">알림 (앱을 닫아도 오는 알림)</div>
        <div class="push-info">불러오는 중…</div>
        <button class="btn line sm" data-x="testpush" style="align-self:flex-start">${ic('send', 16)}테스트 알림 보내기</button>
        <div class="push-res"></div></div>` : ''}
      <div class="adm-block"><div class="blk-h">관리자 메모${u.note_updated_at ? `<span>${fmtDT(u.note_updated_at)} 저장</span>` : ''}</div>
        <textarea class="input memo" id="memo" maxlength="2000" rows="3" placeholder="이 회원에 대해 기억할 내용 (회원에게는 보이지 않아요)">${esc(u.note || '')}</textarea>
        <button class="btn line sm" data-x="memo" style="align-self:flex-end">메모 저장</button></div>
      <div class="adm-block"><div class="blk-h">제재 이력</div>
        ${u.sanctions.length ? `<ul class="hist">${u.sanctions.map((x) => `<li><b>${esc(SANCTION_LABEL[x.action] || x.action)}</b>${x.action === 'suspend' ? ` · ${x.days ? `${x.days}일` : '영구'}` : ''}${x.reason ? ` · ${esc(x.reason)}` : ''}<span>${fmtDT(x.created_at)}${x.admin ? ` · ${esc(x.admin)}` : ''}</span></li>`).join('')}</ul>` : '<div class="empty-mini">없어요</div>'}</div>
      <div class="adm-block"><div class="blk-h">받은 신고</div>
        ${u.reports.length ? `<ul class="hist">${u.reports.map((r) => `<li><b>${esc(REASON_LABEL[r.reason] || r.reason)}</b>${r.snapshot ? ` · ${esc(String(r.snapshot).slice(0, 40))}` : ''}<span>${fmtDT(r.created_at)} · ${r.status === 'open' ? '처리 대기' : esc(ACTION_LABEL[r.action] || '처리됨')}${r.reporter ? ` · 신고: ${esc(r.reporter)}` : ''}</span></li>`).join('')}</ul>` : '<div class="empty-mini">없어요</div>'}</div>
      ${self ? '<div class="help" style="margin-top:12px;text-align:center">내 계정의 권한은 다른 관리자만 바꿀 수 있어요.</div>' : ''}
      <div class="stack">${btns.join('')}</div>`,
    onMount(sheet, close) {
      if ($('#admPush', sheet)) loadAdminPush(sheet, u);   // v1.33
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        const act = x.dataset.x;
        const n = u.display_name;
        try {
          if (act === 'memo') {
            x.disabled = true;
            await api.adminSetNote(u.id, $('#memo', sheet).value);
            x.disabled = false; toast('메모를 저장했어요'); return;
          }
          if (act === 'testpush') { await adminTestPush(u, x, sheet); return; }   // v1.33
          if (act === 'connect') { close(); showConnectFriends(u); return; }
          if (act === 'unfriend') { close(); showRemoveFriends(u); return; }
          if (act === 'approve') {
            await api.adminSetStatus(u.id, 'active'); close(); toast(`${n}님의 가입을 승인했어요`);
          } else if (act === 'unsuspend') {
            await api.adminSetStatus(u.id, 'active'); close(); toast(`${n}님의 정지를 해제했어요`);
          } else if (act === 'suspend') {
            close();
            const pick = await askSuspend(n);
            if (!pick) return;
            await api.adminSuspend(u.id, pick.days, pick.reason);
            toast(pick.days ? `${n}님의 이용을 ${pick.days}일 동안 정지했어요` : `${n}님의 이용을 정지했어요 (영구)`);
          } else if (act === 'admin') {
            const on = !u.is_admin;
            await api.adminSetAdmin(u.id, on); close(); toast(on ? `${n}님을 관리자로 지정했어요` : `${n}님의 관리자 권한을 해제했어요`);
          } else if (act === 'reset') {
            close();
            if (!(await ask(`${n}님의 비밀번호를 초기화할까요?`, '임시 비밀번호가 발급되고 기존 비밀번호는 더 이상 쓸 수 없어요.', '초기화'))) return;
            showTempPassword(n, await api.adminResetPassword(u.id));
          } else if (act === 'clearphone') {
            close();
            if (!(await ask(`${n}님의 휴대폰 번호를 삭제할까요?`, '다른 사람 번호를 잘못 등록한 경우 등에 사용해요. 회원이 나중에 다시 등록할 수 있어요.', '삭제', true))) return;
            await api.adminClearPhone(u.id); toast(`${n}님의 휴대폰 번호를 삭제했어요`);
          } else if (act === 'delete') {
            close();
            const wipe = await askAdminDelete(n);
            if (wipe === null) return;
            await api.adminDeleteUser(u.id, wipe); toast(`${n}님을 탈퇴 처리했어요`);
            cleanOrphans(true);
          }
          adminAfterChange();
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
    },
  });
}
// v1.33: 관리자 — 회원의 알림 기기 보기 · 테스트 알림 보내기
function fillAdminPush(sheet, pi) {
  const box = $('#admPush .push-info', sheet); if (!box) return;
  if (!pi) { box.textContent = '불러오지 못했어요'; return; }
  if (!pi.setup) { box.innerHTML = '<b>서버 알림 설정 전이에요</b>'; return; }
  if (!Number(pi.devices)) { box.innerHTML = '<b class="warn">알림 받는 기기 없음</b><span>이 회원은 서버에 알림이 등록돼 있지 않아요. 회원이 평소 쓰는 앱에서 더보기 → 알림을 껐다 켜거나, 더보기 → 알림 테스트를 누르면 다시 등록돼요.</span>'; return; }
  box.innerHTML = `<b>알림 받는 기기 ${Number(pi.devices)}대</b><span>마지막 등록 ${esc(fmtDT(pi.last))}</span>
    <ul class="hist">${(pi.list || []).map((d) => `<li>${esc(deviceName(d.agent || ''))} · ${esc(browserName(d.agent || ''))}<span>${esc(fmtDT(d.at))} 등록</span></li>`).join('')}</ul>`;
}
async function loadAdminPush(sheet, u) {
  try { fillAdminPush(sheet, await api.adminPushInfo(u.id)); } catch (e) { console.warn(e); fillAdminPush(sheet, null); }
}
async function adminTestPush(u, btn, sheet) {
  const out = $('#admPush .push-res', sheet);
  const say = (h) => { if (out) out.innerHTML = h; };
  btn.disabled = true;
  try {
    const r = await api.sendTestPush(u.id);
    if (r.status === 'not_setup') { say('<p class="warn">서버 알림 설정이 아직 안 돼 있어요.</p>'); return; }
    if (r.status === 'error') { say(`<p class="warn">서버에서 알림을 보내지 못했어요${r.error ? ` (${esc(r.error)})` : ''}. Supabase → Edge Functions → send-push → Logs 를 확인해 주세요.</p>`); return; }
    if (r.status === 'no_device') { say(`<p class="warn">${esc(u.display_name)}님은 알림 받는 기기가 없어서 보낼 수 없어요. 회원에게 평소 쓰는 앱에서 <b>더보기 → 알림</b>을 껐다 켜 달라고 해 주세요.</p>`); return; }
    say(`<p>${esc(testResultText(null, r.devices))}</p>`);
    const res = await pollTestResult(r.test_id);
    const ok = !res || res.state !== 'done' || (testOkHttp(res) && res.sent > 0);
    say(`<p class="${ok ? '' : 'warn'}">${esc(testResultText(res, r.devices))}</p><p>${ok
      ? `${esc(u.display_name)}님에게 <b>'끼리톡 알림 테스트'</b>가 왔는지 물어보세요. 서버는 보냈는데 안 왔다면 그 휴대폰의 <b>절전(잠자는 앱)·알림 설정</b> 문제예요. 회원에게 더보기 → 알림 테스트를 눌러 보게 하면 휴대폰에 맞는 설정 방법이 나와요.`
      : '서버에서 보내지 못했어요. 기기 등록이 만료됐을 수 있어요. 회원이 앱을 한 번 열면 다시 등록돼요.'}</p>`);
    loadAdminPush(sheet, u);
  } catch (e) { showErr(e); } finally { btn.disabled = false; }
}
// 회원 상태가 바뀐 뒤: 목록·배지·현황 새로
function adminAfterChange() {
  if (!S.admin) return;
  refreshAdminBadges();
  S.admin.dash = null;
  if (S.admin.sec === 'members') loadMembers(true);
  else if (S.admin.sec === 'home') renderHomeSec();
  else { S.admin.members.loaded = false; }
}
// 정지 기간 고르기 → { days(null=영구), reason } 또는 null(취소)
function askSuspend(name) {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title: `${name}님 이용 정지`,
      body: `<p class="sheet-desc">정지 기간에는 로그인과 대화를 할 수 없어요. 기간이 끝나면 자동으로 풀려요.</p>
        <div class="reason-list" role="radiogroup" aria-label="정지 기간">${[[1, '1일'], [3, '3일'], [7, '7일'], [30, '30일'], ['', '영구 (직접 풀 때까지)']].map(([v, l], i) => `<label class="reason"><input type="radio" name="days" value="${v}" ${i === 2 ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        <input class="input" id="susReason" maxlength="300" placeholder="사유 (관리자만 봐요, 선택)" style="margin-top:12px">
        <div class="two" style="margin-top:16px"><button class="btn gray" data-no>취소</button><button class="btn danger" data-yes>정지</button></div>`,
      onMount(el, close) {
        $('[data-no]', el).onclick = () => close();
        $('[data-yes]', el).onclick = () => {
          const v = $('input[name=days]:checked', el).value;
          done = true; close(); resolve({ days: v ? Number(v) : null, reason: $('#susReason', el).value.trim() });
        };
        onSheetGone(el, () => { if (!done) resolve(null); });
      },
    });
  });
}

// ---------- 신고 ----------
const REASON_LABEL = Object.fromEntries(REPORT_REASONS);
const ACTION_LABEL = { dismiss: '문제 없음', delete: '메시지 삭제', suspend: '이용 정지', both: '메시지 삭제 + 이용 정지' };
function showReportsAdmin(status = 'open') {
  if (S.admin) S.admin.reports.status = status;
  else S.pendingReportsStatus = status;
  adminGo('reports');
}
async function renderReportsSec() {
  const A = S.admin;
  if (S.pendingReportsStatus) { A.reports.status = S.pendingReportsStatus; S.pendingReportsStatus = null; }
  const status = A.reports.status;
  admLoading();
  let rows;
  try { rows = await api.adminListReports(status); } catch (e) { if (S.admin && A.sec === 'reports') admError(e); return; }
  if (!S.admin || A.sec !== 'reports' || !admMain()) return;
  const kindTxt = (r) => (r.message_id == null ? '회원 신고' : r.message_kind === 'image' ? '사진' : r.message_kind === 'file' ? '파일' : r.message_kind === 'sticker' ? '이모티콘' : r.message_kind === 'contact' ? '연락처' : '메시지');
  admMain().innerHTML = `<div class="adm-sec">
    <div class="adm-h"><h2>신고</h2></div>
    <div class="seg" style="margin-bottom:12px;max-width:420px"><button type="button" data-act="admin-rep-tab" data-s="open" class="${status === 'open' ? 'on' : ''}">처리 대기</button><button type="button" data-act="admin-rep-tab" data-s="done" class="${status === 'done' ? 'on' : ''}">처리 완료</button></div>
    <div class="rep-list">${rows.length ? rows.map((r) => `<div class="rep-card" data-id="${r.id}">
      <div class="rep-top"><span class="chip-lemon">${esc(REASON_LABEL[r.reason] || r.reason)}</span><span class="rep-kind">${kindTxt(r)}</span><span class="rep-time">${esc(fmtAgo(r.created_at))}</span></div>
      <div class="rep-who">${r.target_id ? `<button class="linkish" data-act="admin-user" data-id="${esc(r.target_id)}"><b>${esc(r.target_name || '(알 수 없음)')}</b></button>` : '<b>(탈퇴한 회원)</b>'}${r.target_username ? ` @${esc(r.target_username)}` : ''}${r.target_status === 'suspended' ? ' <span class="chip suspended">정지</span>' : ''} · 누적 신고 ${r.target_reports}건</div>
      ${r.message_id != null ? `<div class="rep-snap ${r.message_gone ? 'gone' : ''}">${r.message_kind === 'image' && r.media_path && !r.message_gone ? `<img alt="신고된 사진" data-path="${esc(r.media_path)}">` : esc(r.message_kind === 'file' ? `파일: ${r.snapshot}` : r.snapshot)}${r.message_gone ? '<span class="rep-gone">삭제됨</span>' : ''}</div>` : ''}
      ${r.detail ? `<div class="rep-detail">“${esc(r.detail)}”</div>` : ''}
      <div class="rep-by">신고: ${esc(r.reporter_name || '(탈퇴한 회원)')}</div>
      ${r.status === 'open' ? `<div class="rep-actions">
        <button class="btn line sm" data-act="admin-rep" data-a="dismiss">문제 없음</button>
        ${r.message_id != null && !r.message_gone ? '<button class="btn line sm" data-act="admin-rep" data-a="delete">메시지 삭제</button>' : ''}
        ${r.target_id && r.target_status !== 'suspended' ? '<button class="btn line sm danger-text" data-act="admin-rep" data-a="suspend">이용 정지</button>' : ''}
        ${r.message_id != null && !r.message_gone && r.target_id && r.target_status !== 'suspended' ? '<button class="btn danger sm" data-act="admin-rep" data-a="both">삭제 + 정지</button>' : ''}
      </div>` : `<div class="rep-done">${ic('check', 15)}${esc(ACTION_LABEL[r.action] || '처리됨')}</div>`}
    </div>`).join('') : `<div class="empty-line">${status === 'open' ? '처리할 신고가 없어요' : '처리한 신고가 없어요'}</div>`}</div></div>`;
  A.reports.rows = rows;
  const imgs = $$('#admMain img[data-path]');
  if (imgs.length) api.imageUrls(imgs.map((i) => i.dataset.path)).then((u) => imgs.forEach((i) => { if (u[i.dataset.path]) i.src = u[i.dataset.path]; })).catch(() => {});
}
async function resolveReport(btn) {
  const A = S.admin; if (!A) return;
  const r = (A.reports.rows || []).find((y) => String(y.id) === btn.closest('.rep-card').dataset.id);
  if (!r) return;
  const a = btn.dataset.a;
  let days = null;
  if (a === 'suspend' || a === 'both') {
    const pick = await askSuspend(r.target_name || '회원');
    if (!pick) return;
    days = pick.days;
    if (a === 'both' && !(await ask('메시지도 삭제할까요?', '모든 참여자 화면에서 "삭제된 메시지예요"로 바뀌어요.', '삭제 + 정지', true))) return;
  } else {
    const msg = {
      dismiss: ['문제 없음으로 처리할까요?', '신고를 닫고 아무 조치도 하지 않아요.', '처리', false],
      delete: ['이 메시지를 삭제할까요?', '모든 참여자 화면에서 "삭제된 메시지예요"로 바뀌어요.', '삭제', true],
    }[a];
    if (!(await ask(...msg))) return;
  }
  try {
    if ((a === 'delete' || a === 'both') && r.media_path) {
      await api.removeMedia([{ bucket: r.message_kind === 'image' ? 'chat-images' : 'chat-files', name: r.media_path }]).catch(() => {});
    }
    await api.adminResolveReport(r.id, a, days);
    toast(`${ACTION_LABEL[a]}(으)로 처리했어요`);
    refreshAdminBadges();
    if (S.admin && S.admin.sec === 'reports') renderReportsSec();
  } catch (ex) { showErr(ex); }
}
function onReport(p) {
  if (!S.me || !S.me.is_admin) return;
  S.openReports = Number(p.open) || 0;
  refreshAdminBadges();
  toast(`새 신고가 들어왔어요 (처리 대기 ${S.openReports}건)`, { onClick: () => { S.adminFromMore = !!S.entered; showReportsAdmin('open'); } });
}

// ---------- 문의 (관리자) ----------
async function renderInquiriesSec(append) {
  const A = S.admin; const Q = A.inquiries;
  if (!append) admLoading();
  let rows;
  try { rows = await api.adminListInquiries(Q.status, PAGE_SIZE, append ? Q.rows.length : 0); } catch (e) { if (S.admin && A.sec === 'inquiries') admError(e); return; }
  if (!S.admin || A.sec !== 'inquiries' || !admMain()) return;
  Q.rows = append ? Q.rows.concat(rows) : rows;
  Q.total = rows.length ? Number(rows[0].total) : (append ? Q.total : 0);
  const left = Q.total - Q.rows.length;
  admMain().innerHTML = `<div class="adm-sec">
    <div class="adm-h"><h2>문의</h2><span class="adm-date">${Q.total ? `${Q.total.toLocaleString()}건` : ''}</span></div>
    <div class="filters">${[['open', '답변 대기'], ['answered', '답변 완료'], ['closed', '종료'], ['all', '전체']].map(([k, l]) => `<button data-act="admin-inq-tab" data-s="${k}" class="${Q.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card inq-list">${Q.rows.length ? Q.rows.map((q) => `<button class="inq-row" data-act="admin-inq" data-id="${q.id}">
        <div class="inq-l1"><span class="chip ${q.status === 'open' ? 'pending' : q.status === 'answered' ? 'active' : ''}">${INQ_ST[q.status]}</span><span class="inq-cat">${esc(INQ_CAT[q.category] || '')}</span>${q.admin_unread ? '<i class="dot" aria-label="새 글"></i>' : ''}<span class="inq-time">${esc(fmtAgo(q.updated_at))}</span></div>
        <b class="inq-title">${esc(q.title)}</b>
        <span class="inq-sub">${esc(q.display_name)} @${esc(q.username)} · ${q.last_from_admin ? '내 답변: ' : ''}${esc(String(q.last_body || '').replace(/\s+/g, ' ').slice(0, 60))}</span></button>`).join('')
    : `<div class="empty-line">${Q.status === 'open' ? '답변할 문의가 없어요' : '문의가 없어요'}</div>`}</div>
    ${left > 0 ? `<button class="btn line sm more-btn" data-act="admin-inq-more">더 보기 (${left}건 남음)</button>` : ''}</div>`;
}

// 문의 내용 보기 (회원·관리자 공용)
async function showInquiryThread(id, { admin = false } = {}) {
  let t;
  try { t = await api.inquiryThread(id); } catch (e) { showErr(e); return; }
  const closed = t.status === 'closed';
  openSheet({
    title: t.title,
    body: `<div class="inq-meta"><span class="chip ${t.status === 'open' ? 'pending' : t.status === 'answered' ? 'active' : ''}">${INQ_ST[t.status]}</span><span>${esc(INQ_CAT[t.category] || '')}</span><span>${fmtDT(t.created_at)}</span>
        ${admin && t.user ? `<button class="linkish" data-x="member">${esc(t.user.display_name)} @${esc(t.user.username)}</button>` : ''}</div>
      <div class="thread">${t.messages.map((m) => `<div class="tmsg ${m.from_admin ? 'adm' : 'usr'}"><span class="who">${m.from_admin ? `${esc(APP)} 운영팀` : admin ? esc(t.user ? t.user.display_name : '회원') : '나'}</span><div class="tb">${linkify(m.body)}</div><span class="tt">${fmtDT(m.created_at)}</span></div>`).join('')}</div>
      ${closed && !admin ? '<div class="empty-mini">종료된 문의예요. 더 궁금한 점은 새로 문의해 주세요.</div>' : `
      <textarea class="input memo" id="inqReply" maxlength="2000" rows="3" placeholder="${admin ? '답변을 입력하세요 (회원에게 알림이 가요)' : '추가로 문의할 내용을 입력하세요'}"></textarea>
      <div class="field-err" id="err-inq"></div>
      <div class="two" style="margin-top:10px">${closed ? '<span></span>' : `<button class="btn gray" data-x="close">${admin ? '문의 종료' : '해결됐어요 (종료)'}</button>`}<button class="btn" data-x="send">${admin ? '답변 보내기' : '보내기'}</button></div>`}`,
    onMount(sheet, close) {
      const th = $('.thread', sheet); if (th) th.scrollTop = th.scrollHeight;
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        try {
          if (x.dataset.x === 'member') { close(); showAdminUser(t.user_id); return; }
          if (x.dataset.x === 'send') {
            const body = $('#inqReply', sheet).value.trim();
            if (!body) { $('#err-inq', sheet).innerHTML = `${ic('alert', 16, 'flex:none')}내용을 입력해 주세요`; return; }
            x.disabled = true;
            await api.replyInquiry(t.id, body);
            close(); toast(admin ? '답변을 보냈어요. 회원에게 알림이 가요' : '문의를 보냈어요');
          }
          if (x.dataset.x === 'close') {
            await api.closeInquiry(t.id); close(); toast('문의를 종료했어요');
          }
          if (admin) { refreshAdminBadges(); if (S.admin && S.admin.sec === 'inquiries') renderInquiriesSec(); }
          else loadMyInquiries().then(() => { if (S.tab === 'more' && !S.room) renderMain(); });
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
    },
  });
  if (admin) refreshAdminBadges();
  else loadMyInquiries().then(() => { if (S.tab === 'more' && !S.room && !$('#admin:not([hidden])')) { const b = $('#inqBadge'); if (b) b.innerHTML = inqBadgeHtml(); } });
}
function onInquiryAdmin(p) {
  if (!S.me || !S.me.is_admin) return;
  S.openInquiries = Number(p.open) || 0;
  refreshAdminBadges();
  if (S.admin && S.admin.sec === 'inquiries' && !$('.sheet-back')) renderInquiriesSec();
  toast(`새 문의가 있어요 (답변 대기 ${S.openInquiries}건)`, { onClick: () => { S.adminFromMore = !!S.entered; if (S.admin) S.admin.inquiries.status = 'open'; adminGo('inquiries'); } });
}

// ---------- 운영 ----------
function renderOpsSec() {
  const d = S.admin.dash;
  const approval = d ? d.require_approval : (S.admin.settings ? S.admin.settings.require_approval : false);
  admMain().innerHTML = `<div class="adm-sec">
    <div class="adm-h"><h2>운영</h2></div>
    <div class="card adm-card">
      <div class="item" style="padding-top:14px;padding-bottom:14px"><span class="label">가입 승인제<span class="sub">${approval ? '켜져 있어요 · 새 회원은 관리자 승인 후 이용할 수 있어요' : '꺼져 있어요 · 가입하면 바로 이용할 수 있어요'}</span></span>
        <button class="switch ${approval ? 'on' : ''}" data-act="admin-approval" role="switch" aria-checked="${approval}" aria-label="가입 승인제"></button></div>
      <button class="item" data-act="admin-notice"><span class="tile mint">${ic('mega', 19)}</span><span class="label">전체 공지 보내기<span class="sub">모든 회원의 공지사항 방에 글을 올려요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="admin-ads"><span class="tile lav">${ic('gift', 19)}</span><span class="label">광고 관리<span class="sub">광고 탭에 보일 이미지와 링크를 등록해요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="admin-stickers"><span class="tile lemon">${ic('smile', 19)}</span><span class="label">이모티콘 관리<span class="sub">그림 파일을 올리면 모든 회원의 이모티콘 창에 나와요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="admin-words"><span class="tile peach">${ic('ban', 19)}</span><span class="label">금칙어 관리<span class="sub">욕설 등 부적절한 말을 * 로 가려요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <button class="item" data-act="admin-clean" style="padding-top:14px;padding-bottom:14px"><span class="tile sky">${ic('file', 19)}</span><span class="label">남은 사진·파일 정리<span class="sub">없어진 대화방에 남아 있는 사진·파일을 저장 공간에서 지워요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
    </div>
    <div class="card adm-card"><div class="card-head">저장 공간</div>
      <div class="item" style="padding-top:14px;padding-bottom:14px"><span class="tile lav">${ic('image', 19)}</span><span class="label">사진·파일 보관 기간<span class="sub">지나면 저장 공간에서 지워져요</span></span>
        <select id="keepDays" class="adm-select" style="width:auto;max-width:36%" aria-label="사진·파일 보관 기간">${(KEEP_OPTIONS.some(([v]) => v === S.keepDays) ? KEEP_OPTIONS : [...KEEP_OPTIONS, [S.keepDays, `${S.keepDays}일`]]).map(([v, l]) => `<option value="${v}" ${S.keepDays === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <button class="item" data-act="admin-clean-expired" style="padding-top:14px;padding-bottom:14px"><span class="tile peach">${ic('file', 19)}</span><span class="label">기간 지난 사진·파일 정리<span class="sub">관리자 앱이 하루 두 번 알아서 해요. 지금 바로 하려면 누르세요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
      <div class="item" style="padding-top:14px;padding-bottom:14px"><span class="tile sky">${ic('chat', 19)}</span><span class="label">대화(글) 보관 기간<span class="sub">지나면 서버에서 지워져요 (공지사항은 남겨요)</span></span>
        <select id="msgKeepDays" class="adm-select" style="width:auto;max-width:36%" aria-label="대화 보관 기간">${(MSG_KEEP_OPTIONS.some(([v]) => v === S.msgKeepDays) ? MSG_KEEP_OPTIONS : [...MSG_KEEP_OPTIONS, [S.msgKeepDays, `${S.msgKeepDays}일`]]).map(([v, l]) => `<option value="${v}" ${S.msgKeepDays === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <button class="item" data-act="admin-purge-msgs" style="padding-top:14px;padding-bottom:14px"><span class="tile peach">${ic('chat', 19)}</span><span class="label">기간 지난 대화 정리<span class="sub">회원들이 앱을 열 때 알아서 조금씩 지워요. 지금 바로 하려면 누르세요</span></span>${ic('chev', 18, 'color:#A3ABB6;flex:none')}</button>
    </div></div>`;
  const msel = $('#msgKeepDays');
  if (msel) msel.onchange = async () => {
    const v = Number(msel.value); const prev = S.msgKeepDays;
    if (v && v < (prev || Infinity) && !(await ask(prev ? `대화 보관 기간을 ${v}일로 줄일까요?` : `대화를 ${v}일 동안만 보관할까요?`,
      `지금 있는 대화는 오늘부터 ${v}일 동안 남겨 두고, 그 뒤부터 ${v}일이 지난 대화(글)를 서버에서 지워요. 지운 대화는 되돌릴 수 없어요. 회원들에게 미리 공지해 주세요.`,
      prev ? '줄이기' : '기간 정하기', true))) { msel.value = String(prev); return; }
    try {
      await api.adminSetUsageSettings({ msgKeepDays: v });
      await loadAppInfo(); if (S.admin) S.admin.usage = null;
      toast(v ? `대화를 ${v}일 동안 보관해요` : '대화를 기간 없이 보관해요');
    } catch (e) { msel.value = String(prev); showErr(e); }
  };
  const sel = $('#keepDays');
  if (sel) sel.onchange = async () => {
    const v = Number(sel.value); const prev = S.keepDays;
    if (v && v < (prev || Infinity) && !(await ask(`보관 기간을 ${v}일로 줄일까요?`, `지금 있는 사진·파일은 오늘부터 ${v}일 동안 남겨 두고, 그 뒤부터 ${v}일이 지난 것을 지워요. 지운 파일은 되돌릴 수 없어요. 회원들에게 미리 공지해 주세요.`, prev ? '줄이기' : '기간 정하기', true))) { sel.value = String(prev); return; }
    try {
      await api.adminSetUsageSettings({ keepDays: v });
      S.keepDays = v; await loadAppInfo(); if (S.admin) S.admin.usage = null;
      toast(v ? `사진·파일을 ${v}일 동안 보관해요` : '사진·파일을 기간 없이 보관해요');
    } catch (e) { sel.value = String(prev); showErr(e); }
  };
  if (!d) api.adminDashboard().then((x) => { if (S.admin) { S.admin.dash = x; if (S.admin.sec === 'ops') renderOpsSec(); } }).catch(() => {});
}

// ---------- 회원: 1:1 문의 ----------
const inqBadgeHtml = () => (S.inqUnread ? `<span class="chip-lemon">답변 ${S.inqUnread}</span>` : '');
async function loadMyInquiries() {
  if (!api.myInquiries) return [];
  try { S.myInq = await api.myInquiries(); } catch { S.myInq = S.myInq || []; }
  S.inqUnread = (S.myInq || []).filter((q) => q.user_unread).length;
  return S.myInq;
}
async function showMyInquiries() {
  const list = await loadMyInquiries();
  openSheet({
    title: '1:1 문의',
    body: `<p class="sheet-desc">궁금한 점이나 불편한 점을 남겨 주세요. 답변이 오면 알려 드려요.${CONTACT ? ` 이메일 <b>${esc(CONTACT)}</b> 로도 문의할 수 있어요.` : ''}</p>
      <button class="btn" data-x="new">${ic('pencil', 18)}새 문의 쓰기</button>
      <div class="card inq-list" style="margin-top:14px">${list.length ? list.map((q) => `<button class="inq-row" data-x="open" data-id="${q.id}">
        <div class="inq-l1"><span class="chip ${q.status === 'open' ? 'pending' : q.status === 'answered' ? 'active' : ''}">${INQ_ST[q.status]}</span><span class="inq-cat">${esc(INQ_CAT[q.category] || '')}</span>${q.user_unread ? '<i class="dot" aria-label="새 답변"></i>' : ''}<span class="inq-time">${esc(fmtAgo(q.updated_at))}</span></div>
        <b class="inq-title">${esc(q.title)}</b><span class="inq-sub">${q.last_from_admin ? '운영팀: ' : ''}${esc(String(q.last_body || '').replace(/\s+/g, ' ').slice(0, 60))}</span></button>`).join('')
    : '<div class="empty-line">아직 문의한 내용이 없어요</div>'}</div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        close();
        if (x.dataset.x === 'new') showNewInquiry();
        if (x.dataset.x === 'open') showInquiryThread(Number(x.dataset.id));
      });
    },
  });
}
function showNewInquiry() {
  openSheet({
    title: '새 문의',
    body: `<div class="auth-fields">
        <div class="field" data-field="inqCat"><label>문의 종류</label><div class="filters inq-cats">${INQ_CATS.map(([k, l]) => `<button type="button" data-cat="${k}">${l}</button>`).join('')}</div><div class="field-err" id="err-inqCat"></div></div>
        <div class="field" data-field="inqTitle"><label for="inqTitle">제목</label><input class="input" id="inqTitle" maxlength="60" placeholder="한 줄로 적어 주세요"><div class="field-err" id="err-inqTitle"></div></div>
        <div class="field" data-field="inqBody"><label for="inqBody">내용</label><textarea class="input memo" id="inqBody" maxlength="2000" rows="6" placeholder="언제, 어떤 화면에서, 어떤 일이 있었는지 적어 주시면 빨리 도와드릴 수 있어요. 비밀번호는 적지 마세요."></textarea><div class="field-err" id="err-inqBody"></div></div>
      </div>
      <button class="btn" data-x="send" style="margin-top:14px">보내기</button>`,
    onMount(sheet, close) {
      let cat = null;
      sheet.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-cat]');
        if (c) { cat = c.dataset.cat; $$('[data-cat]', sheet).forEach((b) => b.classList.toggle('on', b === c)); setFieldErr(sheet, 'inqCat', ''); return; }
        const x = e.target.closest('[data-x="send"]'); if (!x) return;
        const title = $('#inqTitle', sheet).value.trim(); const body = $('#inqBody', sheet).value.trim();
        setFieldErr(sheet, 'inqCat', cat ? '' : '문의 종류를 골라 주세요');
        setFieldErr(sheet, 'inqTitle', title ? '' : '제목을 입력해 주세요');
        setFieldErr(sheet, 'inqBody', body ? '' : '내용을 입력해 주세요');
        if (!cat || !title || !body) return;
        x.disabled = true;
        try {
          await api.createInquiry({ category: cat, title, body });
          close(); toast('문의를 보냈어요. 답변이 오면 알려 드려요');
          await loadMyInquiries();
          if (S.tab === 'more' && !S.room) renderMain();
        } catch (ex) { x.disabled = false; showErr(ex); }
      });
      $('#inqTitle', sheet).oninput = () => setFieldErr(sheet, 'inqTitle', '');
      $('#inqBody', sheet).oninput = () => setFieldErr(sheet, 'inqBody', '');
    },
  });
}
function onInquiry(p) {
  S.inqUnread = (S.inqUnread || 0) + 1;
  const b = $('#inqBadge'); if (b) b.innerHTML = inqBadgeHtml();
  toast(`문의에 답변이 왔어요: ${String(p.title || '').slice(0, 20)}`, { onClick: () => showInquiryThread(Number(p.id)) });
}

// ---------------------------------------------------------------------
// v1.14: 친구 초대 링크·QR — 링크를 누르면(QR 을 찍으면) 바로 서로 친구
// ---------------------------------------------------------------------
const INVITE_KEY = 'minitalk-invite';
const INVITE_RE = /^#\/add\/([a-z0-9]{10,20})$/i;
const inviteUrl = (code) => new URL('./', location.href).href + '#/add/' + code;
function savePendingInvite(code) { try { localStorage.setItem(INVITE_KEY, String(code).toLowerCase()); } catch { S.pendingInvite = String(code).toLowerCase(); } }
function takePendingInvite() {
  let c = S.pendingInvite || null;
  try { c = localStorage.getItem(INVITE_KEY) || c; localStorage.removeItem(INVITE_KEY); } catch { /* 저장 안 됨 */ }
  S.pendingInvite = null;
  return c;
}
function peekPendingInvite() { try { return localStorage.getItem(INVITE_KEY) || S.pendingInvite; } catch { return S.pendingInvite; } }
// 주소창에 초대 링크가 있으면 기억해 두고 주소는 정리 (로그인 전이어도)
function captureInviteFromUrl() {
  const m = location.hash.match(INVITE_RE);
  if (!m) return false;
  savePendingInvite(m[1]);
  history.replaceState(null, '', location.pathname + location.search + '#/friends');
  return true;
}

// v1.36: 새 앱(2.0, 4단계 포함)이 플레이 스토어에 정식 출시되면 true 로 바꿈
//   (그 전에는 스토어 앱이 초대 정보를 받지 못해서, 브라우저에서 가입하는 지금 방식이 더 확실함)
const APP_INSTALL_INVITE = false;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.kkiritalk.app';
const playInviteUrl = (code) => `${PLAY_URL}&referrer=${encodeURIComponent('invite=' + code)}`;
// 로그인 화면 위쪽: "○○님이 초대했어요"
async function showInviteBanner() {
  const code = peekPendingInvite(); if (!code) return;
  let p = null;
  try { p = await api.invitePreview(code); } catch { /* 무시 */ }
  const card = $('.auth-card'); if (!card || $('#inviteBanner')) return;
  card.insertAdjacentHTML('beforebegin', `<div class="invite-banner" id="inviteBanner">${p ? av(p, 44) : `<span class="tile mint">${ic('userplus', 22)}</span>`}
    <div><b>${p ? `${esc(p.display_name)}님이 초대했어요` : '친구 초대 링크로 들어왔어요'}</b><span>가입하거나 로그인하면 바로 친구가 돼요</span></div></div>`);
  // v1.36: 안드로이드 휴대폰 브라우저 → 앱으로 설치하면 설치 뒤에도 초대가 이어짐
  if (APP_INSTALL_INVITE && !IN_APP && !inStoreApp() && (phoneKind() === 'android' || phoneKind() === 'samsung') && /^[a-z0-9]{10,20}$/.test(code)) {
    $('#inviteBanner').insertAdjacentHTML('afterend', `<a class="btn line invite-app" id="inviteApp" href="${esc(playInviteUrl(code))}" rel="noopener">${ic('install', 18)}${esc(APP)} 앱 설치하고 친구 되기</a>`);
  }
}

// 로그인한 뒤 기억해 둔 초대 처리
async function handlePendingInvite() {
  const code = takePendingInvite(); if (!code || !S.entered) return;
  let p = null;
  try { p = await api.invitePreview(code); } catch (e) { showErr(e); return; }
  if (!p) { toast('초대 링크가 바뀌었거나 사용할 수 없어요. 새 링크를 받아 주세요', { error: true, ms: 4000 }); return; }
  if (p.id === S.uid) { toast('내 초대 링크예요. 친구에게 보내 주세요'); return; }
  cacheProfile(p);
  const already = S.friends.some((f) => f.id === p.id && f.mutual !== false);
  openSheet({
    title: '친구 초대', bare: true,
    body: `<div class="invite-accept">${av(p, 84)}<b class="nm">${esc(p.display_name)}</b><span class="id">@${esc(p.username)}</span>
        ${p.status_message ? `<span class="st">${esc(p.status_message)}</span>` : ''}
        <p id="invMsg">${already ? '이미 서로 친구예요.' : `${esc(p.display_name)}님이 ${esc(APP)}에 초대했어요.<br>친구로 추가하면 바로 대화할 수 있어요.`}</p></div>
      <div class="btn-col" id="invBtns">${already
    ? `<button class="btn" data-x="chat">${ic('chat', 20)}1:1 대화하기</button><button class="btn text" data-close>닫기</button>`
    : `<button class="btn" data-x="accept">${ic('userplus', 20)}친구 추가</button><button class="btn text" data-close>나중에</button>`}</div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x) return;
        if (x.dataset.x === 'chat') {
          x.disabled = true;
          try { const rid = await api.openDM(p.id); close(); goRoom(rid); } catch (ex) { x.disabled = false; showErr(ex); }
          return;
        }
        x.disabled = true; x.innerHTML = '<span class="spin-sm"></span>';
        try {
          await api.acceptInvite(code);
          await loadFriends(); loadSuggestions(); loadRequests();
          if (S.tab === 'friends' && !S.room) renderMain();
          $('#invMsg', sheet).innerHTML = `${esc(p.display_name)}님과 이제 <b>서로 친구</b>예요.<br>바로 대화를 시작해 보세요.`;
          $('#invBtns', sheet).innerHTML = `<button class="btn" data-x="chat">${ic('chat', 20)}1:1 대화하기</button><button class="btn text" data-close>닫기</button>`;
        } catch (ex) { x.disabled = false; x.innerHTML = `${ic('userplus', 20)}친구 추가`; showErr(ex); }
      });
    },
  });
}

// 내 초대 링크·QR 보여 주기
async function showInvite() {
  let code = null;
  openSheet({
    title: '친구 초대',
    body: `<div class="sub-text">링크를 보내거나 QR 코드를 보여 주세요. 상대가 누르거나 찍으면 바로 서로 친구가 돼요.</div>
      <div class="qr-box" id="qrBox"><div class="spinner"></div></div>
      <div class="qr-link" id="qrLink"></div>
      <div class="two" style="margin-top:14px"><button class="btn" data-x="share" disabled>${ic('share', 20)}링크 보내기</button><button class="btn soft" data-x="copy" disabled>${ic('copy', 20)}링크 복사</button></div>
      <div class="invite-foot"><span>링크가 원치 않는 사람에게 퍼졌다면</span><button class="link-btn" data-x="reset">새 링크 만들기</button></div>`,
    async onMount(sheet, close) {
      const draw = () => {
        const url = inviteUrl(code);
        $('#qrBox', sheet).innerHTML = qrSvg(url, 208) + `<div class="qr-cap">${av(S.me, 28)}<b>${esc(S.me.display_name)}</b><span>@${esc(S.me.username)}</span></div>`;
        $('#qrLink', sheet).textContent = url;
        $$('[data-x=share], [data-x=copy]', sheet).forEach((b) => { b.disabled = false; });
      };
      sheet.addEventListener('click', async (e) => {
        const x = e.target.closest('[data-x]'); if (!x || !code) return;
        const url = inviteUrl(code);
        const text = `${S.me.display_name}님이 ${APP}에 초대했어요. 링크를 누르면 바로 친구가 돼요.`;
        if (x.dataset.x === 'share') {
          try { if (navigator.share) { await navigator.share({ title: `${APP} 친구 초대`, text, url }); return; } } catch (ex) { if (ex && ex.name === 'AbortError') return; }
          try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('초대 링크를 복사했어요. 메신저나 문자에 붙여 넣어 보내세요'); } catch { toast('링크를 길게 눌러 복사해 주세요', { error: true }); }
        }
        if (x.dataset.x === 'copy') {
          try { await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요'); } catch { toast('링크를 길게 눌러 복사해 주세요', { error: true }); }
        }
        if (x.dataset.x === 'reset') {
          close();
          if (!(await ask('새 초대 링크를 만들까요?', '지금까지 보낸 링크와 QR 코드는 더 이상 쓸 수 없어요. 이미 친구가 된 사람은 그대로예요.', '새로 만들기'))) return;
          try { await api.resetInviteCode(); toast('새 초대 링크를 만들었어요'); showInvite(); } catch (ex) { showErr(ex); }
        }
      });
      try { code = await api.myInviteCode(); if (sheet.isConnected) draw(); }
      catch (ex) { const b = $('#qrBox', sheet); if (b) b.innerHTML = `<div class="empty-line">${esc(ex.message || '불러오지 못했어요')}</div>`; }
    },
  });
}

// v1.13: 관리자가 회원끼리 친구로 연결
async function showConnectFriends(u) {
  let rel;
  try { rel = await api.adminUserFriends(u.id); } catch (e) { showErr(e); return; }
  const relMap = new Map((rel || []).map((r) => [r.id, r]));
  // v1.18: 회원이 많아도 되게 서버에서 검색 (이름순 200명까지)
  let people = [];
  const known = new Map();
  const fetchPeople = async (t) => {
    const rows = await api.adminMemberPage({ q: t, filter: 'all', sort: 'name', limit: 200 });
    people = rows.filter((x) => x.id !== u.id && x.status === 'active')
      .sort((a, b) => {
        const ra = relMap.get(a.id); const rb = relMap.get(b.id);
        const k = (r) => (r && r.added && r.added_me ? 2 : 0);   // 이미 친구는 아래로
        return k(ra) - k(rb) || a.display_name.localeCompare(b.display_name, 'ko');
      });
    people.forEach((x) => known.set(x.id, x));
  };
  try { await fetchPeople(''); } catch (e) { showErr(e); return; }
  const sel = [];
  const state = (x) => { const r = relMap.get(x.id); return r && r.added && r.added_me ? 'mutual' : r && (r.added || r.added_me) ? 'oneway' : ''; };
  openSheet({
    title: `${u.display_name}님과 친구 연결`,
    body: `<div class="sub-text">고른 회원과 ${esc(u.display_name)}님을 <b>서로 친구</b>로 바로 연결해요. 양쪽 모두에게 알림이 가고, 바로 대화할 수 있어요.</div>
      <label class="search" style="margin:0 0 10px">${ic('search', 20, 'flex:none')}<input id="cnSearch" placeholder="이름·아이디 검색" autocapitalize="off" spellcheck="false"></label>
      <div class="sel-chips" id="cnChips" hidden></div>
      <div class="pick-list bleed" id="cnList" style="max-height:320px"></div>
      <button class="btn" id="cnOk" disabled style="margin-top:14px">연결할 회원을 고르세요</button>`,
    onMount(sheet, close) {
      const list = $('#cnList', sheet); const chips = $('#cnChips', sheet); const ok = $('#cnOk', sheet); const q = $('#cnSearch', sheet);
      const draw = () => {
        const shown = people;
        list.innerHTML = shown.length ? shown.map((x) => {
          const st = state(x); const on = sel.includes(x.id);
          return `<button class="pick ${on ? 'on' : ''} ${st === 'mutual' ? 'done' : ''}" data-cn="${esc(x.id)}" role="checkbox" aria-checked="${on}" ${st === 'mutual' ? 'disabled' : ''}>${av(x, 44)}
            <span class="nm"><span class="cn-n">${esc(x.display_name)}</span><span class="cn-d">@${esc(x.username)}${st === 'oneway' ? ' · 한쪽만 추가된 상태' : ''}</span></span>
            ${st === 'mutual' ? '<span class="cres-tag">이미 친구</span>' : `<span class="ck">${ic('check', 16)}</span>`}</button>`;
        }).join('') : '<div class="empty-line">연결할 수 있는 회원이 없어요</div>';
        chips.hidden = !sel.length;
        chips.innerHTML = sel.map((id) => { const x = known.get(id); return `<button class="sel-chip" data-uncn="${esc(id)}" aria-label="${esc(x.display_name)} 선택 해제">${av(x, 32)}${esc(x.display_name)}${ic('x', 14)}</button>`; }).join('');
        ok.disabled = !sel.length;
        ok.textContent = sel.length ? `${sel.length}명과 친구로 연결` : '연결할 회원을 고르세요';
      };
      let qt = null;
      q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { fetchPeople(q.value.trim()).then(draw).catch(showErr); }, 300); };
      sheet.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-cn]'); const c = e.target.closest('[data-uncn]');
        const id = b ? b.dataset.cn : c ? c.dataset.uncn : null;
        if (id && !(b && b.disabled)) { const i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else if (b) sel.push(id); draw(); return; }
        if (e.target.closest('#cnOk') && sel.length) {
          ok.disabled = true; ok.innerHTML = '<span class="spin-sm"></span>';
          try {
            const n = await api.adminConnectFriends(u.id, sel);
            close();
            toast(n ? `${u.display_name}님과 ${n}명을 서로 친구로 연결했어요` : '이미 모두 친구예요', { ms: 3200 });
            if (u.id === S.uid || sel.includes(S.uid)) { loadFriends().then(() => { if (S.tab === 'friends' && !S.room) renderMain(); }).catch(() => {}); }
            adminAfterChange();
          } catch (ex) { draw(); showErr(ex); }
        }
      });
      draw();
    },
  });
}

// v1.20: 관리자: 회원의 친구 삭제 (고른 사람과 양쪽 친구 관계를 모두 끊음)
async function showRemoveFriends(u) {
  if (dbOutdated()) { showDbUpdateNeeded(); return; }   // v1.20.2: 데이터베이스가 예전 버전이면 먼저 안내
  let rel;
  try { rel = await api.adminUserFriends(u.id); } catch (e) { showErr(e); return; }
  rel = (rel || []).filter((r) => r.id !== u.id);
  if (!rel.length) { toast(`${u.display_name}님은 친구가 없어요`); return; }
  const sel = [];
  const relTxt = (r) => (r.added && r.added_me ? '서로 친구' : r.added ? `${u.display_name}님만 추가함` : '상대만 추가함 (친구 요청)');
  openSheet({
    title: `${u.display_name}님의 친구 삭제`,
    body: `<div class="sub-text">고른 사람과 ${esc(u.display_name)}님의 친구 관계를 <b>양쪽 모두</b> 끊어요. 지난 대화는 남지만, 다시 친구가 되기 전에는 1:1 대화를 보낼 수 없어요. 회원에게 알림은 가지 않아요.</div>
      <label class="search" style="margin:0 0 10px">${ic('search', 20, 'flex:none')}<input id="rfSearch" placeholder="이름·아이디 검색" autocapitalize="off" spellcheck="false"></label>
      <div class="pick-list bleed" id="rfList" style="max-height:340px"></div>
      <button class="btn danger" id="rfOk" disabled style="margin-top:14px">삭제할 친구를 고르세요</button>`,
    onMount(sheet, close) {
      const list = $('#rfList', sheet); const ok = $('#rfOk', sheet); const q = $('#rfSearch', sheet);
      const draw = () => {
        const t = q.value.trim().toLowerCase().replace(/^@/, '');
        const shown = t ? rel.filter((x) => String(x.display_name || '').toLowerCase().includes(t) || String(x.username || '').includes(t)) : rel;
        list.innerHTML = shown.length ? shown.map((x) => {
          const on = sel.includes(x.id);
          return `<button class="pick ${on ? 'on' : ''}" data-rf="${esc(x.id)}" role="checkbox" aria-checked="${on}">${av(x, 44)}
            <span class="nm"><span class="cn-n">${esc(x.display_name || '(알 수 없음)')}</span><span class="cn-d">@${esc(x.username || '')} · ${esc(relTxt(x))}</span></span>
            <span class="ck">${ic('check', 16)}</span></button>`;
        }).join('') : '<div class="empty-line">찾는 친구가 없어요</div>';
        ok.disabled = !sel.length;
        ok.textContent = sel.length ? `${sel.length}명과 친구 삭제` : '삭제할 친구를 고르세요';
      };
      q.oninput = draw;
      sheet.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rf]');
        if (b) { const id = b.dataset.rf; const i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); draw(); return; }
        if (!e.target.closest('#rfOk') || !sel.length) return;
        const names = sel.map((id) => (rel.find((x) => x.id === id) || {}).display_name).filter(Boolean);
        const nm = names.map((x) => `${x}님`);
        const who = nm.length > 2 ? `${nm.slice(0, 2).join(', ')} 외 ${nm.length - 2}명` : nm.join(', ');
        if (!(await ask(`${u.display_name}님과 ${who}의 친구 관계를 끊을까요?`, '양쪽 모두의 친구 목록에서 빠지고, 다시 친구가 되기 전에는 1:1 대화를 보낼 수 없어요. 제재 이력에 기록돼요.', '친구 삭제', true))) return;
        ok.disabled = true; ok.innerHTML = '<span class="spin-sm"></span>';
        try {
          const n = await api.adminRemoveFriends(u.id, sel);
          close();
          toast(n ? `${u.display_name}님과 ${n}명의 친구 관계를 끊었어요` : '이미 친구가 아니에요', { ms: 3200 });
          if (u.id === S.uid || sel.includes(S.uid)) { loadFriends().then(() => { if (S.tab === 'friends' && !S.room) renderMain(); }).catch(() => {}); }
          adminAfterChange();
        } catch (ex) { draw(); showErr(ex); }
      });
      draw();
    },
  });
}

// v1.20.2: 데이터베이스 업데이트 안내 (관리자용)
function showDbUpdateNeeded() {
  openSheet({ title: '데이터베이스 업데이트 필요', body: `${dbUpdateCard()}<button class="btn" data-close style="margin-top:14px">확인</button>` });
}

// v1.20: 관리자가 내 친구 관계를 끊었을 때 (알림 없이 목록만 바꿈)
function onUnfriended() {
  loadFriends().then(() => { if (S.tab === 'friends' && !S.room && $('#main')) renderMain(); }).catch(() => {});
  loadRequests(); refreshRoomsSoon();
}

// 관리자가 나를 누군가와 친구로 연결해 줬을 때
function onConnected(p) {
  cacheProfile({ id: p.friend_id, display_name: p.display_name, username: p.username });
  loadFriends().then(() => { if (S.tab === 'friends' && !S.room && $('#main')) renderMain(); }).catch(() => {});
  loadSuggestions(); loadRequests();
  const person = { id: p.friend_id, display_name: p.display_name || '회원' };
  const invite = p.via === 'invite';
  const text = invite ? `${person.display_name}님이 내 초대 링크로 친구가 됐어요. 이제 대화할 수 있어요`
    : `관리자가 ${person.display_name}님과 친구로 연결해 줬어요. 이제 대화할 수 있어요`;
  if (!winActive()) {   // v1.46
    if (S.pushOn || WIN_ROOM) return;   // 서버 알림이 대신 보여 줌
    if (localNotifOk()) {
      const [nt, nb] = notifContent(invite ? '새 친구' : '친구 연결', text, 'conn');
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(nt, { body: nb, tag: 'conn-' + p.friend_id, icon: './icons/icon-192.png', badge: './icons/badge-72.png', data: { url: './#/friends' } })).catch(() => {});
    }
    return;
  }
  if (S.locked) return;   // v1.46
  toastMsg({ person, title: invite ? '새 친구' : '친구 연결', body: text, onClick: () => showProfile(p.friend_id) });
}

function showTempPassword(name, pw) {
  openSheet({
    title: '임시 비밀번호', bare: true,
    body: `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:16px">
        <div class="key-icon">${ic('key', 30)}</div>
        <h3 style="font-size:calc(19px * var(--fs, 1));font-weight:700;margin:14px 0 0;letter-spacing:-0.4px">임시 비밀번호가 발급됐어요</h3>
        <p style="font-size:calc(14px * var(--fs, 1));color:var(--ink2);margin:8px 0 0;line-height:1.6">${esc(name)}님에게 전달해 주세요. 로그인 후 바로 새 비밀번호로 바꾸도록 안내해 주세요.</p>
        <div class="temp-pw" id="tempPw">${esc(pw)}</div></div>
      <button class="btn" data-copy style="margin-top:16px">${ic('copy', 20)}복사하기</button>
      <button class="btn text" data-close style="margin-top:6px">닫기</button>`,
    onMount(sheet) {
      $('[data-copy]', sheet).onclick = async (e) => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(pw); } catch { toast('복사하지 못했어요. 직접 적어 주세요', { error: true }); return; }
        b.style.background = 'var(--mint-bubble)'; b.innerHTML = `${ic('check', 20)}복사했어요`;
        toast('임시 비밀번호를 복사했어요');
      };
    },
  });
}

function showBroadcast() {
  openSheet({
    title: '전체 공지 보내기',
    body: `<div class="sub-text" style="margin-bottom:14px">모든 회원의 공지사항 방에 바로 전달돼요. 첫 줄은 제목처럼 굵게 보여요.</div>
      <div class="compose-box"><textarea id="noticeText" maxlength="500" placeholder="공지 내용을 입력하세요"></textarea><div class="counter" id="ncCount">0/500</div></div>
      <button class="btn" id="noticeSend" disabled style="margin-top:16px">${ic('mega', 20)}공지 보내기</button>`,
    onMount(sheet, close) {
      const ta = $('#noticeText', sheet); const btn = $('#noticeSend', sheet);
      setTimeout(() => ta.focus(), 50);
      ta.oninput = () => { btn.disabled = !ta.value.trim(); $('#ncCount', sheet).textContent = `${ta.value.length}/500`; };
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const rid = await api.adminBroadcast(ta.value.trim());
          close(); refreshRoomsSoon();
          toast('모든 회원에게 공지를 보냈어요', { onClick: () => goRoom(rid) });
        } catch (e) { btn.disabled = false; showErr(e); }
      };
    },
  });
}

// ---------------------------------------------------------------------
// 클릭 처리 (한 곳에서)
// ---------------------------------------------------------------------
app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !app.contains(el)) return;
  const act = el.dataset.act;
  switch (act) {
    case 'tab': go('#/' + el.dataset.tab); break;
    case 'profile': if (el.dataset.id) showProfile(el.dataset.id); break;
    case 'my-photo': showAvatarBig(S.me); break;
    case 'notif-test': runNotifTest(); break;   // v1.33
    case 'add-friend': showAddFriend(); break;
    case 'new-chat': newChat(); break;
    case 'open-room': goRoom(el.dataset.id); break;
    case 'room-back': backFromRoom(); break;
    case 'room-menu': showRoomMenu(); break;
    case 'friend-q-clear': { S.friendQuery = ''; const qi = $('#friendQ'); if (qi) { qi.value = ''; qi.dispatchEvent(new Event('input', { bubbles: true })); qi.focus(); } break; }
    case 'safety-ok': if (S.room) { dismissSafety(S.room.id); updateSafetyBar(); } break;
    case 'to-bottom': scrollBottom(); break;
    case 'send': sendComposer(); break;
    case 'stickers': toggleStickers(); break;
    case 'replay-sticker':
      el.classList.remove('play'); void el.offsetWidth; el.classList.add('play');
      istPlay(el, 3);   // v1.60: AI 영상 이모티콘도 다시
      break;
    case 'pick-sticker': pickSticker(el.dataset.id); break;
    case 'unpick-sticker': unpickSticker(); break;
    case 'invite': showInvite(); break;
    case 'phone': showPhone(); break;
    case 'sug-add': {
      const g = S.suggestions.find((x) => x.id === el.dataset.id);
      el.disabled = true;
      try { await api.addFriend(el.dataset.id); await loadFriends(); await loadSuggestions(); friendAddedToast(el.dataset.id, g ? g.display_name : '친구'); }
      catch (ex) { el.disabled = false; showErr(ex); }
      break;
    }
    case 'chat-filter': S.chatFilter = el.dataset.f; renderMain(); break;
    case 'req-accept': {
      const g = S.requests.find((x) => x.id === el.dataset.id);
      el.disabled = true;
      try { await api.addFriend(el.dataset.id); await loadFriends(); await loadRequests(); loadSuggestions(); friendAddedToast(el.dataset.id, g ? g.display_name : '친구'); }
      catch (ex) { el.disabled = false; showErr(ex); }
      break;
    }
    case 'req-hide': {
      const id = el.dataset.id;
      try { await api.dismissRequest(id); S.requests = S.requests.filter((x) => x.id !== id); updateFriendBadge(); renderMain(); toast('친구 요청을 숨겼어요. 상대에게는 알리지 않아요'); }
      catch (ex) { showErr(ex); }
      break;
    }
    case 'sug-hide': {
      const id = el.dataset.id;
      try { await api.dismissSuggestion(id); S.suggestions = S.suggestions.filter((x) => x.id !== id); renderMain(); toast('추천 친구에서 숨겼어요'); }
      catch (ex) { showErr(ex); }
      break;
    }
    case 'pick-photo': $('#photoInput').click(); break;
    case 'attach': showAttach(); break;
    case 'room-mute': if (S.room) toggleRoomMute(S.room.id, !isMuted(S.room.id)); break;
    case 'priv-pop': togglePrivPop(); break;   // v1.57
    case 'react': { const m = S.room && S.room.msgs.find((x) => String(x.id) === el.dataset.id); if (m) toggleReact(m, el.dataset.e); break; }
    case 'jump-reply': jumpTo(el.dataset.id); break;
    case 'cancel-reply': cancelReply(); break;
    case 'cancel-edit': cancelEdit(); break;   // v1.29
    case 'open-file': { const m = S.room && S.room.msgs.find((x) => String(x.id) === el.dataset.id); if (m) openFile(m); break; }
    case 'save-contact': { const m = S.room && S.room.msgs.find((x) => String(x.id) === el.dataset.id); if (m) saveContact(m); break; }
    case 'view-img': showImage(el); break;
    case 'retry': {
      const m = S.room && S.room.msgs.find((x) => String(x.id) === el.dataset.id);
      if (!m) break;
      if (m.kind === 'image') sendPhoto(null, m); else if (m.kind === 'sticker') sendSticker(null, m);
      else if (m.kind === 'file') sendFileMsg(null, m); else if (m.kind === 'contact') sendContactMsg(null, m); else sendText(m);
      break;
    }
    case 'edit-profile': showEditProfile(); break;
    case 'copy-id':
      try { await navigator.clipboard.writeText(S.me.username); toast('아이디를 복사했어요'); }
      catch { toast(`내 아이디: @${S.me.username}`); }
      break;
    case 'change-password': showChangePassword(); break;
    case 'recovery-code': showRecoveryCode(); break;   // v1.41
    case 'change-password-temp': showChangePassword({ temp: true }); break;
    case 'rc-later': { try { localStorage.setItem(RC_LATER_KEY, String(Date.now())); } catch { /* 저장 안 됨 */ } if (S.tab === 'more' && !S.room) renderMain(); break; }
    case 'admin-pwreq': showPwRequests(); break;
    case 'install': showInstall(); break;
    case 'open-admin': S.adminFromMore = true; go('#/admin'); break;
    case 'admin-back':   // v1.18: 관리자 안에서 메뉴를 옮겨 다녀도 한 번에 더보기로
      S.adminFromMore = false; afterBack(() => location.replace('#/more'));
      break;
    case 'admin-filter':
      if (S.admin) { S.admin.members.filter = el.dataset.f; $$('.filters [data-act=admin-filter]').forEach((b) => b.classList.toggle('on', b === el)); loadMembers(true); }
      break;
    // v1.18: 관리자 화면 이동·동작
    case 'admin-sec': adminGo(el.dataset.s); break;
    case 'admin-todo':
      if (S.admin && el.dataset.s === 'members') { S.admin.members.filter = el.dataset.f || 'all'; S.admin.members.loaded = false; }
      if (S.admin && el.dataset.s === 'inquiries') S.admin.inquiries.status = 'open';
      if (S.admin && el.dataset.s === 'reports') S.admin.reports.status = 'open';
      if (S.admin && S.admin.sec === el.dataset.s) renderAdminSection(); else adminGo(el.dataset.s);
      break;
    case 'admin-refresh':
      if (S.admin) { S.admin.dash = null; S.admin.members.loaded = false; refreshAdminBadges(); renderAdminSection(); }
      break;
    case 'admin-chart':
      if (S.admin && S.admin.dash) { S.admin.chart = el.dataset.k; $$('[data-act=admin-chart]').forEach((b) => b.classList.toggle('on', b === el)); const c = $('#admChart'); if (c) c.innerHTML = chartSvg(S.admin.dash.series || [], S.admin.chart); const n = $('.chart-note'); if (n) n.hidden = S.admin.chart !== 'active'; }
      break;
    case 'admin-more': loadMembers(false); break;
    case 'admin-rep-tab': if (S.admin) { S.admin.reports.status = el.dataset.s; renderReportsSec(); } break;
    case 'admin-rep': resolveReport(el); break;
    case 'admin-inq-tab': if (S.admin) { S.admin.inquiries.status = el.dataset.s; renderInquiriesSec(); } break;
    case 'admin-inq-more': renderInquiriesSec(true); break;
    case 'admin-inq': showInquiryThread(Number(el.dataset.id), { admin: true }); break;
    case 'my-inquiries': showMyInquiries(); break;
    case 'admin-user': showAdminUser(el.dataset.id); break;
    case 'admin-notice': showBroadcast(); break;
    case 'admin-clean': cleanOrphans(false, el); break;
    case 'admin-clean-expired': cleanExpired(false, el); break;
    case 'notif-sound': showSoundSettings(); break;   // v1.22
    case 'notif-display': showDisplaySettings(); break;   // v1.39
    case 'font': showFontSettings(); break;   // v1.43
    case 'fsize': showFontSizeSettings(); break;   // v1.44
    case 'deco': showDecoSettings(); break;   // v1.63
    case 'auto-lock': showLockSettings(); break;   // v1.46
    case 'privacy': showPrivacySettings(); break;   // v1.52
    case 'admin-purge-msgs': {   // v1.21
      if (!S.msgKeepDays) { toast('대화 보관 기간이 \'기간 없이\' 로 되어 있어요'); break; }
      if (!(await ask('기간 지난 대화를 지금 지울까요?', `보낸 지 ${S.msgKeepDays}일이 지난 대화(글)를 서버에서 지워요. 되돌릴 수 없어요.`, '지우기', true))) break;
      el.disabled = true;
      try {
        const n = await api.adminPurgeMessages();
        toast(n ? `지난 대화 ${n.toLocaleString()}개를 지웠어요${n >= 20000 ? ' (남은 것은 한 번 더 눌러 주세요)' : ''}` : '지울 대화가 없어요');
        if (S.admin) S.admin.usage = null;
      } catch (ex) { showErr(ex); }
      if (el.isConnected) el.disabled = false;
      break;
    }
    case 'admin-plan': {
      const plan = el.dataset.p; if (!S.admin || !S.admin.usage || S.admin.usage.plan === plan) break;
      try { await api.adminSetUsageSettings({ plan }); S.admin.usage.plan = plan; const b = $('#admUsage'); if (b) b.innerHTML = usageHtml(S.admin.usage); }
      catch (ex) { showErr(ex); }
      break;
    }
    case 'admin-ads': showAdsAdmin(); break;
    case 'admin-stickers': showStickersAdmin(); break;   // v1.28
    case 'admin-reports': showReportsAdmin('open'); break;
    case 'admin-words': showWordsAdmin(); break;
    case 'blocks': showBlocks(); break;
    case 'contact-support': contactSupport(); break;
    case 'withdraw': showWithdraw(); break;
    case 'open-ad': openAd(el.dataset.id); break;
    case 'ads-reload': S.adsLoaded = false; renderMain(); loadAds(); break;
    case 'admin-approval': {
      if (!S.admin || !S.admin.dash) break;
      const on = !S.admin.dash.require_approval;
      if (!(await ask(on ? '가입 승인제를 켤까요?' : '가입 승인제를 끌까요?',
        on ? '이제부터 새로 가입한 사람은 관리자가 승인해야 이용할 수 있어요. 이미 가입한 회원은 그대로예요.' : '이제부터 누구나 가입하면 바로 이용할 수 있어요. 승인 대기 중인 회원은 직접 승인해 주세요.',
        on ? '켜기' : '끄기'))) break;
      try { await api.adminSetApproval(on); toast(on ? '가입 승인제를 켰어요' : '가입 승인제를 껐어요'); S.admin.dash.require_approval = on; renderOpsSec(); }
      catch (ex) { showErr(ex); }
      break;
    }
    case 'notif': {
      // v1.31: 누르자마자 '켜는 중' 표시, 안 켜지면 원인별 해결 방법 안내 (알림 줄 어디를 눌러도 됨)
      if (notifOn()) await turnOffNotif(); else await turnOnNotif();
      break;
    }
    case 'notif-row':   // v1.31: 스위치 말고 '알림' 글자를 눌러도 같은 동작
      if (notifOn()) await turnOffNotif(); else await turnOnNotif();
      break;
    case 'logout':
      if (await ask('로그아웃할까요?', '다시 로그인하면 대화를 이어서 볼 수 있어요. 이 기기로는 알림이 오지 않게 돼요.', '로그아웃')) { await detachPush(); await api.signOut(); leaveApp(); }
      break;
    default: break;
  }
});

// ---------------------------------------------------------------------
// 설치(PWA)·알림 클릭 연결
// ---------------------------------------------------------------------
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; });

// v1.18.1: 키보드가 올라와도 앱 화면이 저절로 줄지 않는 기기(아이폰 등)는 보이는 높이에 맞춰 줄임
//   → 입력창이 키보드 바로 위에 붙고, 대화창은 맨 아래를 따라감 (안드로이드 크롬은 브라우저가 직접 줄여 줌)
if (window.visualViewport) {
  const vv = window.visualViewport;
  let raf = 0;
  const fitViewport = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const kb = Math.abs(vv.scale - 1) < 0.01 && window.innerHeight - vv.height > 80;
      if (kb) {
        app.style.height = Math.round(vv.height) + 'px';
        app.style.top = Math.max(0, Math.round(vv.offsetTop)) + 'px';   // v1.20.1: 보이는 영역 위치에 맞춤
        if (window.scrollY) window.scrollTo(0, 0);
      } else if (app.style.height || app.style.top) { app.style.height = ''; app.style.top = ''; }
      document.documentElement.classList.toggle('kb-open', kb);
    });
  };
  vv.addEventListener('resize', fitViewport);
  vv.addEventListener('scroll', fitViewport);
}
// v1.34: 끼리톡 앱 2.0 — 휴대폰 '뒤로' 버튼, kkiritalk.com 링크(초대 링크·QR)로 앱이 열렸을 때
function openAppLink(url) {
  let u;
  try { u = new URL(String(url || '')); } catch { return; }
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'kkiritalk.com') return;
  const path = u.pathname.replace(/\/index\.html$/, '/');
  if (path !== '/') { if (location.pathname !== u.pathname) location.href = u.href; return; }   // 약관 같은 다른 페이지
  if (u.hash && u.hash !== location.hash) location.hash = u.hash;   // 초대 링크(#/add/…)·대화방 → route() 가 처리
}
// v1.36: 플레이 스토어에서 '앱 설치하고 친구 되기'로 설치했으면 그 초대를 이어서 처리 (설치 뒤 처음 한 번)
const REF_KEY = 'kkiri-ref-checked';
const REF_TRIES_KEY = 'kkiri-ref-tries';
async function checkInstallReferrer() {
  if (!knHas('installReferrer')) return;
  let tries = 0;
  try { if (localStorage.getItem(REF_KEY)) return; tries = Number(localStorage.getItem(REF_TRIES_KEY)) || 0; } catch { return; }
  let r = null;
  try { r = await limitTime(KN().installReferrer(), 8000, 'referrer'); } catch { r = null; }
  // 플레이 스토어가 잠깐 바쁨 → 다음에 열 때 다시 (5번까지)
  if (!r || (r.state !== 'ok' && r.state !== 'unsupported')) {
    try { if (tries + 1 >= 5) localStorage.setItem(REF_KEY, '1'); else localStorage.setItem(REF_TRIES_KEY, String(tries + 1)); } catch { /* 저장 안 됨 */ }
    return;
  }
  try { localStorage.setItem(REF_KEY, '1'); localStorage.removeItem(REF_TRIES_KEY); } catch { /* 저장 안 됨 */ }
  const m = /(?:^|&)invite=([a-z0-9]{10,20})(?:&|$)/i.exec(String(r.referrer || ''));
  if (!m) return;
  savePendingInvite(m[1]);
  if (S.entered) { if ($('#main')) handlePendingInvite(); }   // 들어오는 중이면 들어온 뒤 알아서 처리됨
  else showInviteBanner();
}
function setupNativeApp() {
  appPushListen();   // v1.35: 알림을 눌러 앱이 켜진 경우도 놓치지 않게 가장 먼저
  if (knHas('setSound')) nat.ready = KN().setSound(popupSupported() ? { key: soundPref(), popup: dispPref().popup } : { key: soundPref() }).then(notePopup).catch(() => {});   // v1.38: 고른 알림 소리의 알림 종류 준비
  checkInstallReferrer();   // v1.36
  const App = capPlugin('App');
  if (!App) return;
  // v1.35: 휴대폰 설정에서 알림을 바꾸고 돌아옴 → 알림 줄 새로, 허용됐으면 등록
  App.addListener('resume', () => {
    if (!S.entered || !PN()) return;
    appNotifStatus().then(() => {
      if (S.tab === 'more' && !S.room && !S.notifBusy) renderMain();
      if (!S.pushOn && nat.perm === 'granted' && !notifOffPref() && !notifWorking) enablePush({ silent: true }).then(() => { if (S.tab === 'more' && !S.room && !S.notifBusy) renderMain(); }).catch((e) => console.warn('push', e));
    }).catch(() => {});
  });
  // '뒤로': 열린 창·대화방·관리자 화면이 있으면 한 단계 뒤로, 맨 처음 화면(탭 목록·로그인)이면 앱을 내려 둠
  //   (웹뷰의 기록 유무로만 판단하면 인터넷 끊김 화면 등이 기록에 남아 처음 화면에서 새로 고침이 될 수 있음)
  App.addListener('backButton', (ev) => {
    const overlay = $('.sheet-back') || $('.viewer');
    const admin = $('#admin'); const inAdmin = admin && !admin.hidden;
    if (overlay || S.room || inAdmin) {
      if (ev && ev.canGoBack) history.back();
      else if (overlay) { closeAllSheets(); const vw = $('.viewer'); if (vw) vw.remove(); }
      else go('#/chats');   // 링크로 바로 열린 대화방 등 — 기록이 없으면 채팅 목록으로
      return;
    }
    if (App.minimizeApp) App.minimizeApp();
  });
  App.addListener('appUrlOpen', (ev) => openAppLink(ev && ev.url));   // 앱이 켜져 있을 때 링크를 누름
  const KEY = 'kkiri-launch-url';
  if (App.getLaunchUrl) {
    App.getLaunchUrl().then((r) => {   // 앱이 꺼져 있다가 링크로 켜짐 (같은 실행에서 화면을 새로 고쳐도 한 번만)
      const url = r && r.url;
      if (!url) return;
      try { if (sessionStorage.getItem(KEY) === url) return; sessionStorage.setItem(KEY, url); } catch { /* 저장 안 됨 */ }
      openAppLink(url);
    }).catch(() => {});
  }
}
if (IN_APP) { try { setupNativeApp(); } catch (e) { console.warn('app setup', e); } }

// v1.34: 끼리톡 앱 2.0 안에서는 서비스 워커를 쓰지 않음 (앱 화면에는 웹 알림이 없고, 인터넷이 끊기면 앱의 안내 화면이 뜸)
if (IN_APP && 'serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  try { if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.startsWith('kkiritalk-')).forEach((k) => caches.delete(k))).catch(() => {}); } catch { /* 없음 */ }   // v1.37: 쓰지 않는 저장 파일 정리
}
if ('serviceWorker' in navigator && !window.__MINITALK_API__ && !IN_APP) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW 등록 실패', e));
  // v1.37: 새 버전(서비스 워커)이 준비되면 새 버전으로 다시 열기
  //   앱 파일을 휴대폰에 저장해 두고 쓰므로 이렇게 하지 않으면 업데이트가 다음에 켤 때 보임.
  //   쓰는 중에는 끊지 않게: 아직 첫 화면(불러오는 중)이면 바로, 아니면 회원이 앱을 내려 둘 때(화면이 안 보일 때) 조용히.
  const hadController = !!navigator.serviceWorker.controller;
  let swReloadWanted = false; let swReloaded = false;
  const swBusy = () => !!($('.sheet-back') || $('.viewer') || $('#capBox:not([hidden])')
    || ($('#msgInput') && $('#msgInput').value.trim())
    || $$('#authForm input').some((i) => i.type !== 'checkbox' && i.value)
    || (S.room && S.room.msgs && S.room.msgs.some((m) => String(m.id).startsWith('tmp-'))));   // 보내는 중인 사진·메시지
  const swTryReload = () => {
    if (!swReloadWanted || swReloaded) return;
    const loading = !!$('#app > .splash');
    if (!loading && (document.visibilityState !== 'hidden' || swBusy())) return;
    swReloaded = true;
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;   // 처음 설치는 이미 새 버전
    swReloadWanted = true;
    swTryReload();
  });
  // 앱을 오래 켜 둔 경우에도 하루에 몇 번은 새 버전을 확인 (다시 보일 때 1시간이 지났으면)
  let swChecked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { swTryReload(); return; }
    if (Date.now() - swChecked > 3600e3) {
      swChecked = Date.now();
      navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    }
  });
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'open' && e.data.hash) go(e.data.hash);
    if (e.data && e.data.type === 'resubscribed' && S.entered) enablePush({ silent: true }).catch(() => {});
    if (e.data && e.data.type === 'push') onPushArrived();   // v1.42
  });
}

boot();
