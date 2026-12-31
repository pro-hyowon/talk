// =====================================================================
//  v1.63: 채팅방 꾸미기 — 날씨(눈·비)와 기념일 배경
//  · 날씨: 휴대폰 위치(약 10km 단위로 줄인 좌표) 또는 고른 지역으로 Open-Meteo에서 지금 날씨만 받아옴.
//          위치와 날씨는 이 기기에만 잠깐 저장하고 끼리톡 서버로 보내지 않음.
//  · 기념일: 날짜를 보고 톡이 그림을 대화방 뒤에 흐리게 보여 줌. 음력 명절은 아래 표(한국천문연구원 기준)
// =====================================================================
import { TOKI } from './stickers.js';

const { BODY, E, M, cheeks, heart, spark, MINT, MINT_D, INK, PINK, LEMON, SKY } = TOKI;
const RED = '#F0464B';
const GOLD = '#F5B700';

// ---------- 기념일 ----------
// 음력 명절 (설날·추석은 앞뒤 하루씩 3일, 부처님 오신 날은 하루)
const LUNAR = {
  seollal: { 2027: '02-07', 2028: '01-27', 2029: '02-13', 2030: '02-03', 2031: '01-23' },
  chuseok: { 2026: '09-25', 2027: '09-15', 2028: '10-03', 2029: '09-22', 2030: '09-12' },
  buddha: { 2027: '05-13', 2028: '05-02', 2029: '05-20', 2030: '05-09' },
};
export const HOLIDAYS = [
  ['xmas', '크리스마스'], ['newyear', '새해'], ['seollal', '설날'], ['chuseok', '추석'],
  ['valentine', '밸런타인데이'], ['whiteday', '화이트데이'], ['children', '어린이날'], ['parents', '어버이날'],
  ['buddha', '부처님 오신 날'], ['hangul', '한글날'],
];
// 한국 시간 기준 오늘 (y, m, d)
function kst(date = new Date()) {
  const t = new Date(date.getTime() + 9 * 3600e3);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), ms: Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) };
}
const md = (m, d) => `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function nearLunar(key, k, span) {
  const tbl = LUNAR[key];
  for (const y of [k.y - 1, k.y, k.y + 1]) {
    if (!tbl[y]) continue;
    const [mm, dd] = tbl[y].split('-').map(Number);
    const diff = Math.round((k.ms - Date.UTC(y, mm - 1, dd)) / 864e5);
    if (Math.abs(diff) <= span) return true;
  }
  return false;
}
// 오늘의 기념일 이름 (없으면 null)
export function holidayToday(date = new Date()) {
  const k = kst(date); const t = md(k.m, k.d);
  if (nearLunar('seollal', k, 1)) return 'seollal';
  if (nearLunar('chuseok', k, 1)) return 'chuseok';
  if (nearLunar('buddha', k, 0)) return 'buddha';
  if (t === '12-24' || t === '12-25') return 'xmas';
  if (t === '12-31' || t === '01-01' || t === '01-02') return 'newyear';
  if (t === '02-14') return 'valentine';
  if (t === '03-14') return 'whiteday';
  if (t === '05-05') return 'children';
  if (t === '05-08') return 'parents';
  if (t === '10-09') return 'hangul';
  return null;
}
export const holidayName = (key) => (HOLIDAYS.find((h) => h[0] === key) || [0, ''])[1];

// ---------- 기념일 그림 (톡이) ----------
const sw = (w, c) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
// 톡이 얼굴 (64 좌표) → 200×220 그림 가운데
function toki({ eyes = E.happy, mouth = M.grin, on = '', under = '', dx = 0, dy = 0, s = 2.1 } = {}) {
  return `<g transform="translate(${100 + dx} ${104 + dy}) scale(${s}) translate(-32 -32)">${under}<path d="${BODY}" fill="${MINT}" stroke="${MINT_D}" stroke-width=".8"/>${cheeks()}<g>${eyes}</g>${mouth}${on}</g>`;
}
const caption = (t, color = INK) => `<text x="100" y="208" font-size="17" font-weight="700" fill="${color}" text-anchor="middle">${t}</text>`;
const flake = (x, y, s = 1, c = '#9CC9F0') => `<g transform="translate(${x} ${y}) scale(${s})" ${sw(1.6, c)}><path d="M0-6V6M-5.2-3l10.4 6M-5.2 3l10.4-6"/></g>`;
const burst = (x, y, r, c) => `<g transform="translate(${x} ${y})" ${sw(2.2, c)}>${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<path d="M${(Math.cos(a) * r * 0.35).toFixed(1)} ${(Math.sin(a) * r * 0.35).toFixed(1)}L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}"/>`; }).join('')}</g>`;

const ART = {
  xmas: () => {
    const hat = `<path d="M15 14.5Q30 -6 50 4.5Q53 6 55 12L48 13Q46 6 41 6Q31 4 23 15z" fill="${RED}"/><path d="M13 13.5Q32 7.5 51 13.5Q52 17.5 49.5 18Q32 12.8 14.5 18.3Q12 17.5 13 13.5z" fill="#fff" stroke="#E4E8EC" stroke-width=".6"/><circle cx="55" cy="12.5" r="3.8" fill="#fff" stroke="#E4E8EC" stroke-width=".6"/>`;
    const tree = `<g transform="translate(30 118)"><path d="M0-62L-20-30H-10L-26 -4H-12L-30 22H30L12-4H26L10-30H20z" fill="#3DBE7A"/><rect x="-5" y="22" width="10" height="12" rx="2" fill="#9A6A44"/>${spark(0, -66, 2, LEMON)}<circle cx="-9" cy="-20" r="3" fill="${RED}"/><circle cx="8" cy="-4" r="3" fill="${LEMON}"/><circle cx="-6" cy="10" r="3" fill="${SKY}"/><circle cx="12" cy="14" r="3" fill="${RED}"/></g>`;
    const gift = `<g transform="translate(166 150)"><rect x="-20" y="-16" width="40" height="32" rx="4" fill="${SKY}"/><rect x="-4" y="-16" width="8" height="32" fill="${RED}"/><rect x="-20" y="-4" width="40" height="8" fill="${RED}"/><path d="M0-16q-12-14-14-4 2 6 14 4zM0-16q12-14 14-4-2 6-14 4z" fill="${RED}"/></g>`;
    return tree + gift + toki({ on: hat, eyes: E.happy, mouth: M.big }) + flake(150, 40, 1.2) + flake(172, 82, .9) + flake(62, 30, .8) + caption('메리 크리스마스', RED);
  },
  newyear: (year) => {
    const hat = `<path d="M26 12L36 -14L46 12z" fill="${LEMON}"/><path d="M29.5 4L43 5M32.5 -4.5L40.5 -3.5" ${sw(2.4, PINK)}/><circle cx="36" cy="-15" r="3.4" fill="${PINK}"/>`;
    return burst(40, 44, 26, PINK) + burst(168, 112, 16, LEMON) + burst(28, 118, 14, '#7A5CFF')
      + `<text x="162" y="52" font-size="22" font-weight="700" fill="${SKY}" text-anchor="middle">${year}</text>` + spark(186, 28, 1.4, LEMON) + spark(140, 26, 1, PINK)
      + toki({ on: hat, eyes: E.sparkle, mouth: M.big }) + caption('새해 복 많이 받으세요', '#7A5CFF');
  },
  seollal: () => {
    const pouch = `<g transform="translate(132 148)"><path d="M-17 -8Q-24 22 0 24Q24 22 17 -8z" fill="${RED}"/><path d="M-17-8Q0-2 17-8L12-16Q0-11-12-16z" fill="#D62F38"/><path d="M-13 -9Q0-5 13-9" ${sw(2.4, GOLD)}/><text x="0" y="14" font-size="13" font-weight="700" fill="${GOLD}" text-anchor="middle">福</text></g>`;
    const small = `<g transform="translate(40 150) scale(.7)"><path d="M-17 -8Q-24 22 0 24Q24 22 17 -8z" fill="#3D6EE0"/><path d="M-17-8Q0-2 17-8L12-16Q0-11-12-16z" fill="#2F58C0"/><path d="M-13 -9Q0-5 13-9" ${sw(2.4, GOLD)}/></g>`;
    const kite = `<g transform="translate(160 50) rotate(12)"><rect x="-18" y="-22" width="36" height="44" rx="3" fill="#fff" stroke="#C9D3DB" stroke-width="1.4"/><circle cx="0" cy="0" r="7" fill="none" stroke="${RED}" stroke-width="2"/><path d="M-18-22L18 22M18-22L-18 22" ${sw(1, '#C9D3DB')}/><path d="M0 22q-6 14 4 30" ${sw(1.4, '#9AA6B2')}/></g>`;
    return kite + small + toki({ eyes: E.happy, mouth: M.smile, dx: -6 }) + pouch + spark(52, 52, 1.6, GOLD) + spark(120, 30, 1.2, GOLD) + caption('즐거운 설날 되세요', RED);
  },
  chuseok: () => {
    const moon = `<circle cx="148" cy="54" r="34" fill="#FFE27A"/><circle cx="138" cy="46" r="5" fill="#F5CF55"/><circle cx="158" cy="66" r="4" fill="#F5CF55"/>`;
    const songpyeon = `<g transform="translate(100 168)"><ellipse cx="0" cy="8" rx="44" ry="7" fill="#C9D3DB"/>${[['-24', '#F7C6D2'], ['0', '#E9F2DA'], ['24', '#CFE8C3']].map(([x, c]) => `<path d="M${+x - 12} 4Q${x} -14 ${+x + 12} 4z" fill="${c}" stroke="#B9C4B0" stroke-width=".8"/>`).join('')}</g>`;
    return moon + toki({ eyes: E.happy, mouth: M.grin, dy: -10, s: 1.9 }) + songpyeon + caption('풍성한 한가위 되세요', '#C98A00');
  },
  valentine: () => {
    const choco = `<g transform="translate(100 150)"><path d="M0 22C-30 4-30-18-14-18-6-18 0-10 0-6 0-10 6-18 14-18 30-18 30 4 0 22z" fill="#8B4A2B"/><path d="M-12-8q4 6 0 12M10-8q4 6 0 12" ${sw(1.6, '#B9714B')}/></g>`;
    return heart(36, 46, 9) + heart(166, 52, 7) + heart(170, 120, 5) + heart(30, 116, 5) + toki({ eyes: E.heart, mouth: M.grin, dy: -14, s: 1.9 }) + choco + caption('해피 밸런타인데이', PINK);
  },
  whiteday: () => {
    const lolly = `<g transform="translate(150 120)"><path d="M0 8V60" ${sw(3.4, '#C9B79C')}/><circle cx="0" cy="-10" r="20" fill="#fff" stroke="#F2B6C8" stroke-width="2"/><path d="M0-10m-14 0a14 14 0 1 1 14 14a9 9 0 1 1-9-9a5 5 0 1 1 5 5" ${sw(3, '#FF8FB1')}/></g>`;
    const candy = (x, y, c) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="9" ry="6.5" fill="${c}"/><path d="M-9 0l-7-6v12zM9 0l7-6v12z" fill="${c}"/></g>`;
    return lolly + candy(40, 150, SKY) + candy(62, 172, LEMON) + candy(34, 60, '#C9B6FF') + toki({ eyes: E.happy, mouth: M.smile, dx: -16 }) + caption('해피 화이트데이', '#E2668F');
  },
  children: () => {
    const balloon = (x, y, c) => `<path d="M${x} ${y + 26}Q${x - 6} ${y + 50} ${x + 4} ${y + 74}" ${sw(1.4, '#9AA6B2')}/><ellipse cx="${x}" cy="${y}" rx="17" ry="21" fill="${c}"/><path d="M${x - 4} ${y + 20}h8l-4 6z" fill="${c}"/><ellipse cx="${x - 6}" cy="${y - 8}" rx="4" ry="6" fill="#fff" opacity=".5"/>`;
    const pin = `<g transform="translate(164 132)"><path d="M0 0V58" ${sw(3, '#9A6A44')}/>${[RED, LEMON, SKY, '#3DBE7A'].map((c, i) => `<path d="M0 0L${[0, 22, 0, -22][i]} ${[-22, 0, 22, 0][i]}L${[16, 16, -16, -16][i]} ${[-16, 16, 16, -16][i]}z" fill="${c}"/>`).join('')}<circle r="3" fill="#fff"/></g>`;
    return balloon(36, 46, RED) + balloon(62, 32, LEMON) + balloon(28, 92, SKY) + pin + toki({ eyes: E.laugh, mouth: M.big, dx: 8 }) + caption('어린이날 축하해요', '#3DBE7A');
  },
  parents: () => {
    const carnation = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 10V60" ${sw(3, '#3DBE7A')}/><path d="M0 40q-14-6-18 4 10 4 18-4z" fill="#3DBE7A"/><path d="M-20 0q-4-14 8-14-2-10 12-6 10-6 14 4 12 2 6 16 6 10-8 10-10 6-22 0z" fill="${RED}"/><path d="M-14-2q8-4 14 0 8-4 14 0" ${sw(1.4, '#C7293A')}/><path d="M-10 6l10 6 10-6-4-6-6 2-6-2z" fill="#3DBE7A"/></g>`;
    return carnation(160, 116, 1.2) + carnation(36, 128, 1) + toki({ eyes: E.happy, mouth: M.smile }) + heart(140, 50, 5) + heart(60, 46, 4) + caption('사랑하고 감사합니다', RED);
  },
  buddha: () => {
    const lantern = (x, y, c) => `<path d="M${x} 0V${y - 18}" ${sw(1.2, '#9AA6B2')}/><g transform="translate(${x} ${y})"><path d="M-16 0Q-18-16 0-18Q18-16 16 0Q14 14 0 16Q-14 14-16 0z" fill="${c}"/>${[-10, 0, 10].map((dx) => `<path d="M${dx} -16q-4 10 0 30" ${sw(1, '#fff')} opacity=".6"/>`).join('')}<path d="M0 16v8" ${sw(1.4, GOLD)}/><circle cx="0" cy="26" r="2" fill="${GOLD}"/></g>`;
    return `<path d="M0 6Q100 26 200 6" ${sw(1.4, '#9AA6B2')}/>` + lantern(38, 52, '#FF8FB1') + lantern(100, 30, LEMON) + lantern(162, 52, '#8FD6A8')
      + toki({ eyes: E.closed, mouth: M.smile, dy: 18, s: 1.8 }) + caption('부처님 오신 날', '#C98A00');
  },
  hangul: () => {
    const card = (x, y, t, c, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-18" y="-18" width="36" height="36" rx="7" fill="#fff" stroke="${c}" stroke-width="2.4"/><text x="0" y="9" font-size="24" font-weight="700" fill="${c}" text-anchor="middle">${t}</text></g>`;
    return card(34, 52, 'ㄱ', '#59C2FF', -10) + card(166, 48, 'ㄴ', '#F0464B', 8) + card(30, 140, '한', '#3DBE7A', 6) + card(170, 140, '글', '#7A5CFF', -6)
      + toki({ eyes: E.sparkle, mouth: M.grin }) + caption('한글날', '#3D6EE0');
  },
};
// 기념일 그림 SVG (보이지 않는 장식이라 화면 읽기 프로그램에서는 숨김)
export function decoSvg(key, date = new Date()) {
  const make = ART[key]; if (!make) return '';
  const k = kst(date); const year = k.m === 12 ? k.y + 1 : k.y;
  return `<svg viewBox="0 0 200 220" width="100%" height="100%" aria-hidden="true" font-family="GmarketSans, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif">${make(year)}</svg>`;
}

// ---------- 날씨 ----------
// Open-Meteo 날씨 코드(WMO) → 눈·비·뇌우
export function weatherKind(code) {
  const c = Number(code);
  if (!Number.isFinite(c)) return null;
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c === 95 || c === 96 || c === 99) return 'storm';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  return null;
}
export const weatherLabel = (k) => ({ snow: '눈', rain: '비', storm: '천둥번개' }[k] || '맑음·흐림');
// 지역 직접 고르기 (위치를 쓰지 않을 때) — 시·도청 근처 좌표
export const REGIONS = [
  ['seoul', '서울', 37.57, 126.98], ['busan', '부산', 35.18, 129.08], ['daegu', '대구', 35.87, 128.6], ['incheon', '인천', 37.46, 126.71],
  ['gwangju', '광주', 35.16, 126.85], ['daejeon', '대전', 36.35, 127.38], ['ulsan', '울산', 35.54, 129.31], ['sejong', '세종', 36.48, 127.29],
  ['gyeonggi', '경기 남부(수원·화성)', 37.27, 127.01], ['gyeonggi_w', '경기 서부(시흥·안산·부천)', 37.38, 126.8], ['gyeonggi_n', '경기 북부(의정부·고양)', 37.71, 126.95], ['gyeonggi_e', '경기 동부(성남·용인)', 37.39, 127.15], ['gangwon', '강원(춘천)', 37.88, 127.73], ['chungbuk', '충북(청주)', 36.64, 127.49], ['chungnam', '충남(홍성)', 36.6, 126.66],
  ['jeonbuk', '전북(전주)', 35.82, 127.15], ['jeonnam', '전남(무안)', 34.82, 126.46], ['gyeongbuk', '경북(안동)', 36.57, 128.73], ['gyeongnam', '경남(창원)', 35.23, 128.68],
  ['jeju', '제주', 33.5, 126.53],
];
const round1 = (v) => Math.round(v * 10) / 10;   // 약 10km 단위
export const roundCoord = (lat, lon) => [round1(lat), round1(lon)];
// 날씨 받아오기 → 'snow' | 'rain' | 'storm' | null
//   v1.65: 날씨 코드만 보면 약한 눈(흐림으로 나오는 경우)을 놓쳐서, 강수량·적설량·기온과 지난 1시간 값도 함께 봄.
//   한국 지역을 더 촘촘히 보는 일본 기상청 5km 모델(jma_seamless)도 같이 물어보고, 하나라도 눈·비면 내림. 실패하면 기본 모델만 다시 물어봄
const WX_VARS = 'weather_code,precipitation,rain,showers,snowfall,temperature_2m';
export function wxKindFromData(j) {
  if (!j) return null;
  const codes = []; let snow = 0, wet = 0, temp = null, seen = false;
  const take = (name, v) => {
    if (v == null || !Number.isFinite(Number(v))) return;
    const x = Number(v); seen = true;
    if (name.startsWith('weather_code')) codes.push(x);
    else if (name.startsWith('snowfall')) snow = Math.max(snow, x);
    else if (name.startsWith('precipitation') || name.startsWith('rain') || name.startsWith('showers')) wet = Math.max(wet, x);
    else if (name.startsWith('temperature_2m')) temp = temp == null ? x : Math.min(temp, x);
  };
  for (const [k, v] of Object.entries(j.current || {})) take(k, v);
  for (const [k, arr] of Object.entries(j.hourly || {})) if (Array.isArray(arr) && k !== 'time') arr.forEach((v) => take(k, v));
  if (!seen) throw new Error('weather: no data');
  const kinds = codes.map(weatherKind);
  if (kinds.includes('storm')) return 'storm';
  if (kinds.includes('snow') || snow > 0) return 'snow';
  if (kinds.includes('rain')) return temp != null && temp <= 0.5 ? 'snow' : 'rain';
  if (wet > 0) return temp != null && temp <= 1 ? 'snow' : 'rain';
  return null;
}
async function wxGet(url, signal) {
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('weather ' + r.status);
  return r.json();
}
export async function fetchWeatherKind(lat, lon, { signal } = {}) {
  const [a, b] = roundCoord(lat, lon);
  const base = `https://api.open-meteo.com/v1/forecast?latitude=${a}&longitude=${b}&current=${WX_VARS}&hourly=${WX_VARS}&past_hours=1&forecast_hours=1&timezone=Asia%2FSeoul`;
  try { return wxKindFromData(await wxGet(base + '&models=best_match,jma_seamless', signal)); }
  catch (e) { if (e && e.name === 'AbortError') throw e; }
  return wxKindFromData(await wxGet(base, signal));
}
// (예전 이름 — 호환용)
export async function fetchWeatherCode(lat, lon, opt) {
  const k = await fetchWeatherKind(lat, lon, opt);
  return k === 'snow' ? 71 : k === 'storm' ? 95 : k === 'rain' ? 61 : 3;
}

// ---------- 눈·비 효과 (그림판 하나, 화면 위에 겹쳐 그림 — 눌러도 아래로 통과) ----------
let FX = null;
export function stopFx() {
  if (!FX) return;
  cancelAnimationFrame(FX.raf); FX.ro && FX.ro.disconnect();
  document.removeEventListener('visibilitychange', FX.vis);
  FX.canvas.remove(); FX = null;
}
export function fxKind() { return FX ? FX.kind : null; }
export function startFx(host, kind) {
  stopFx();
  if (!host || !kind) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'room-fx'; canvas.dataset.kind = kind; canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0, parts = [];
  const snow = kind === 'snow';
  const make = (fresh) => snow
    ? { x: Math.random() * W, y: fresh ? Math.random() * H : -6, r: 1.3 + Math.random() * 2.3, vy: 18 + Math.random() * 30, ph: Math.random() * 6.3, sw: 8 + Math.random() * 14 }
    : { x: Math.random() * (W + 60), y: fresh ? Math.random() * H : -20, l: 9 + Math.random() * 9, vy: 380 + Math.random() * 220 };
  const resize = () => {
    const r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(snow ? 70 : 110, Math.max(snow ? 24 : 40, (W * H) / (snow ? 9000 : 5500))));
    parts = Array.from({ length: n }, () => make(true));
  };
  resize();
  let last = performance.now(), acc = 0, flash = 0, nextFlash = performance.now() + 4000 + Math.random() * 6000;
  const frame = (now) => {
    FX.raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
    if (acc < 1 / 30) return;   // 1초에 30번만 그림 (배터리 아낌)
    const step = acc; acc = 0;
    ctx.clearRect(0, 0, W, H);
    if (snow) {
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = 'rgba(110,130,150,.35)'; ctx.lineWidth = 0.8;
      for (const p of parts) {
        p.y += p.vy * step; p.ph += step * 1.3;
        const x = p.x + Math.sin(p.ph) * p.sw;
        if (p.y > H + 6) Object.assign(p, make(false));
        ctx.beginPath(); ctx.arc(x, p.y, p.r, 0, 6.283); ctx.fill(); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(80,120,170,.40)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (const p of parts) {
        p.y += p.vy * step; p.x -= p.vy * step * 0.12;
        if (p.y > H + 20 || p.x < -20) Object.assign(p, make(false));
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.l * 0.12, p.y - p.l);
      }
      ctx.stroke();
      if (kind === 'storm') {
        if (now > nextFlash) { flash = 1; nextFlash = now + 6000 + Math.random() * 7000; }
        if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${(0.35 * flash).toFixed(3)})`; ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - step * 3); }
      }
    }
  };
  FX = { canvas, kind, raf: 0, ro: null, vis: null };
  FX.vis = () => { if (!FX) return; cancelAnimationFrame(FX.raf); if (!document.hidden) { last = performance.now(); FX.raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', FX.vis);
  if ('ResizeObserver' in window) { FX.ro = new ResizeObserver(resize); FX.ro.observe(host); }
  FX.raf = requestAnimationFrame(frame);
}
