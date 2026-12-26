// 성실납세지원국 모바일 체육대회 — 공통 모듈
// 데이터는 Firebase Realtime Database의 rooms/<방코드> 아래에 저장됩니다.
// 주소 끝에 ?mock 을 붙이면 Firebase 없이 이 브라우저 안에서만 동작하는 테스트 모드가 됩니다.
import { firebaseConfig, ROOM_CODE } from "./firebase-config.js?v=2612261152";
// 배포할 때마다 tools/bump.py가 올려 주는 버전. 진행 화면이 새 버전이면 휴대폰이 알아서 새로 고침해요
if (typeof window !== "undefined") window.__commonUrl = import.meta.url;   // 테스트에서 같은 모듈을 쓰려고
export const APP_VERSION = 2612261152;
// 옛 버전 화면이면 새 주소(?_=버전)로 다시 불러오기 (캐시 우회, 무한 반복 방지)
export function reloadIfOutdated(latest) {
  if (!latest || !(latest > APP_VERSION) || typeof location === "undefined") return;
  const tried = sessionStorage.getItem("reloadFor");
  if (tried === String(latest)) return;
  sessionStorage.setItem("reloadFor", String(latest));
  const u = new URL(location.href);
  u.searchParams.set("_", String(latest));
  location.replace(u.toString());
}

// ---------- 버전 설정 ----------
// 주소에 ?v=beopin 을 붙이면 법인세과 버전(법인1~4팀 · 과장님)으로 바뀌어요. 없으면 성실납세지원국 버전.
// 팀 이름·색, 역할, 방 코드는 여기서 바꾸면 모든 화면에 반영돼요.
const params = new URLSearchParams(location.search);
const VARIANTS = {
  default: {
    sub: "성실납세지원국", room: ROOM_CODE,
    teams: {
      bugas:  { name: "부가가치세과", short: "부가", color: "#1FA38A" },
      somok:  { name: "소득재산세과", short: "소득재산", color: "#3D7DD8" },
      beopin: { name: "법인세과",     short: "법인", color: "#E2574C" }
    },
    // 특별 역할 (각 1명). 부서 순위와 1등 시상에서는 빠지고, 게임에서 답을 내는 역할을 해요.
    roles: {
      boss: { name: "청장님", short: "청", color: "#8E5BD0", pts: 5 },
      guk:  { name: "국장님", short: "국", color: "#D08A1E", pts: 3 }
    }
  },
  // 송년회 버전: 모든 게임이 개인전. 10초·홀짝·컵은 예비 게임으로 뒤에
  party: {
    sub: "성실납세지원국", main: "송년회 이벤트 게임", room: "PARTY26", solo: true, bg: "assets/bg-party.jpg",
    // 전체 연습 1회 → 예선 4경기(과별 달리기 3 + 전체 가위바위보) 1위 4명 → 100M 달리기 결승
    sections: [
      { title: "테스트 게임", keys: ["race-test"] },
      { title: "예선", keys: ["race-h1", "race-h2", "race-h3", "rpss"] },
      { title: "결승 · 예선 1위 4명", keys: ["race-final"] }
    ],
    prelim: ["race-h1", "race-h2", "race-h3", "rpss"],   // 결승 진출자를 뽑는 경기 (경기마다 1위)
    final: { size: 4 },
    rolesCompete: true,   // 청장님·국장님도 순위에 들어감 (부가가치세과 예선에 함께 달림)
    races: {
      "race-test":  { name: "100M 달리기 · 전체 연습", list: "100M 달리기 (전체)", goal: 100, test: true },
      "race-h1":    { name: "예선 1경기 · 부가가치세과", list: "부가가치세과 (청장님·국장님 포함)", short: "부가", goal: 100, teams: ["bugas", "boss", "guk"] },
      "race-h2":    { name: "예선 2경기 · 소득재산세과", list: "소득재산세과", short: "소득재산", goal: 100, teams: ["somok"] },
      "race-h3":    { name: "예선 3경기 · 법인세과", list: "법인세과", short: "법인", goal: 100, teams: ["beopin"] },
      "race-final": { name: "100M 달리기 결승", list: "100M 달리기 결승", goal: 200, final: true }
    },
    names: { rpss: { list: "전체 가위바위보", short: "가위바위보", icon: "✊" } },
    teams: {
      bugas:  { name: "부가가치세과", short: "부가", color: "#1FA38A" },
      somok:  { name: "소득재산세과", short: "소득재산", color: "#3D7DD8" },
      beopin: { name: "법인세과",     short: "법인", color: "#E2574C" }
    },
    roles: {
      boss: { name: "청장님", short: "청", color: "#8E5BD0", pts: 5 },
      guk:  { name: "국장님", short: "국", color: "#D08A1E", pts: 3 }
    }
  },
  // 송무과 버전: 한 과만 참가 · 국장님만 · 예비 게임 없이 전부 · 10초 맞히기는 모두 감으로 10초
  songmu: {
    sub: "", main: "모바일 이벤트 게임", room: "SONGMU26", solo: true, bg: "assets/bg-party.jpg",
    hideCounts: true, sec10Fixed: 10,
    order: ["race", "rps-guk", "mole", "sled", "balloon", "tug", "rpss"],
    teams: { songmu: { name: "송무과", short: "송무", color: "#3D7DD8" } },
    roles: { guk: { name: "국장님", short: "국", color: "#D08A1E", pts: 3 } }
  },
  // BOA 모임 버전: 한 모임(역할 없음) · 다 같이 하는 액션 게임 5종 · 모두 개인전
  boa: {
    sub: "BOA", main: "연말모임 게임", room: "BOAPARTY26", solo: true, bg: "assets/bg-boa.jpg", bgPhoto: true,
    hideCounts: true,
    order: ["race", "mole", "sled", "balloon", "tug", "rpss"],
    teams: { boa: { name: "BOA", short: "BOA", color: "#8E5BD0" } },
    roles: {},
    gender: true   // 입장할 때 남/여 선택 → 여성은 긴 머리 캐릭터
  },
  // 워크샵 버전: 성실납세지원국 과별 대항 (청장님·국장님 역할 그대로) · 액션 게임까지 8종
  workshop: {
    sub: "성실납세지원국", main: "워크샵 게임", room: "WORKSHOP27", bg: "assets/bg-sports.png",   // 워크샵 배경 그림이 들어오면 bg-workshop.jpg로
    order: ["race", "rps-boss", "nunchi", "mole", "sled", "balloon", "tug", "rpss"],
    teams: {
      bugas:  { name: "부가가치세과", short: "부가", color: "#1FA38A" },
      somok:  { name: "소득재산세과", short: "소득재산", color: "#3D7DD8" },
      beopin: { name: "법인세과",     short: "법인", color: "#E2574C" }
    },
    roles: {
      boss: { name: "청장님", short: "청", color: "#8E5BD0", pts: 5 },
      guk:  { name: "국장님", short: "국", color: "#D08A1E", pts: 3 }
    }
  },
  beopin: {
    sub: "법인세과", room: "BEOPIN26",
    teams: {
      t1: { name: "법인1팀", short: "1팀", color: "#E2574C" },
      t2: { name: "법인2팀", short: "2팀", color: "#1FA38A" },
      t3: { name: "법인3팀", short: "3팀", color: "#3D7DD8" },
      t4: { name: "법인4팀", short: "4팀", color: "#F28A3C" }
    },
    roles: {
      boss: { name: "과장님", short: "과", color: "#8E5BD0", pts: 5 }
    }
  }
};
export const VARIANT = VARIANTS[params.get("v")] ? params.get("v") : "default";
const CFG = VARIANTS[VARIANT];

export const TITLE_SUB = CFG.sub || "";
export const TITLE_FULL = [CFG.sub, CFG.main || "모바일 체육대회"].filter(Boolean).join(" ");
export const HIDE_COUNTS = !!CFG.hideCounts;   // 한 과만 참가하면 과별 인원·역할 대기 표시를 숨김
export const SEC10_FIXED = CFG.sec10Fixed || null;   // 숫자면 10초 맞히기 목표가 모두에게 같은 시간 (역할이 정하지 않음)
export const TITLE_MAIN = CFG.main || "모바일 체육대회";
export const SOLO = !!CFG.solo;          // true면 모든 게임을 개인전으로 집계·시상
export const GAME_SECTIONS = CFG.sections || null;   // 제목이 붙은 게임 묶음 (예선 / 결승)
export const GAME_ORDER = CFG.order || (CFG.sections ? CFG.sections.flatMap((s) => s.keys) : null);   // 게임 순서 (없으면 기본 순서)
export const FINAL = CFG.final || null;   // 결승 설정이 있으면 결승 달리기는 예선 1위들만
export const PRELIM = CFG.prelim || null;
export const GAME_NAMES = CFG.names || {};
export const ROLES_COMPETE = !!CFG.rolesCompete;
// 달리기 종류: name(제목) · goal(100M까지 누르는 횟수) · mode(tap/shake) · teams(참가 과, 없으면 전체) · test(점수 없음) · final(결승)
export const isRaceKey = (k) => typeof k === "string" && k.startsWith("race");
export function raceDef(key) {
  if (CFG.races?.[key]) return { key, mode: "tap", ...CFG.races[key] };
  if (key === "race-shake") return { key, name: "100M 달리기 (흔들기)", mode: "shake", goal: 60 };
  return { key: "race", name: "100M 달리기", mode: "tap", goal: RACE_M };
}
// 결승 진출자: 예선 경기마다 1위 (이미 뽑힌 사람이면 그 경기의 다음 순위)
export function qualifiers(history) {
  const out = [], used = new Set();
  (PRELIM || []).forEach((key) => {
    const h = history?.[key];
    const ppl = Object.entries(h?.people || {}).map(([pid, x]) => ({ pid, ...x })).sort((a, b) => a.r - b.r);
    const pick = ppl.find((p) => !used.has(p.pid));
    const tie = ppl.filter((p) => p.r === 1).length > 1;
    if (pick) used.add(pick.pid);
    out.push({ key, label: CFG.races?.[key]?.short || GAME_NAMES[key]?.short || key, played: !!h, pid: pick?.pid || null, name: pick?.n || "", team: pick?.t || "", r: pick?.r || null, tie });
  });
  return out;
}
export const GAME_SPARE = CFG.spare || [];     // 예비 게임
if (CFG.main && typeof document !== "undefined") document.title = document.title.replace(/.*?모바일 체육대회/, TITLE_FULL);
if (CFG.bg && typeof document !== "undefined") document.documentElement.style.setProperty("--bg-img", `url("${CFG.bg}")`);
if (CFG.bgPhoto && typeof document !== "undefined") document.documentElement.classList.add("photo-bg");   // 사진 배경은 픽셀 처리 없이 부드럽게
export const RACE_M = 100;               // 100번 누르면 100m = 결승

export const TEAMS = CFG.teams;
export const TEAM_KEYS = Object.keys(TEAMS);
export const TEAM_WORD = VARIANT === "beopin" ? "팀" : "과";   // 화면 문구용: "우승과" / "우승팀"
export const ROLES = CFG.roles;
export const ROLE_KEYS = Object.keys(ROLES);
export const ROLE_LABEL = ROLE_KEYS.map((k) => ROLES[k].name).join("·");   // "청장님·국장님" / "과장님"
export const infoOf = (k) => TEAMS[k] || ROLES[k] || null;
export const isStaff = (p) => !!TEAMS[p?.team];

// 가위바위보
export const HANDS = {
  scissors: { icon: "✌️", name: "가위" },
  rock:     { icon: "✊", name: "바위" },
  paper:    { icon: "✋", name: "보" }
};
export const HAND_KEYS = Object.keys(HANDS);
export const beats = (a, b) =>
  (a === "rock" && b === "scissors") || (a === "scissors" && b === "paper") || (a === "paper" && b === "rock");

// ---------- 게임 목록 ----------
// 눈치 게임 문제: 청장님·국장님이 고른 답을 직원들이 맞혀요 (보기 2개 이상 가능)
export const NUNCHI_QS = [
  { q: "커피와 차 중에 더 좋아하는 것은?", opts: ["커피", "차"] },
  { q: "아침형일까요, 저녁형일까요?", opts: ["아침형", "저녁형"] },
  { q: "휴가로 가고 싶은 곳은?", opts: ["바다", "산"] },
  { q: "중국집에서 고를 메뉴는?", opts: ["짜장면", "짬뽕"] },
  { q: "영화는 어디서 볼까요?", opts: ["영화관", "집에서"] }
];
export const NUNCHI_PTS = Object.fromEntries(ROLE_KEYS.map((k) => [k, ROLES[k].pts]));
export const SEC10 = { rounds: 3, min: 10, max: 20, limit: 30, pts: NUNCHI_PTS };
// "청장님과 같으면 5점 · 국장님과 같으면 3점" 같은 안내 문구
export const rolePtsText = (verb, wrap = (x) => x) => ROLE_KEYS.map((k) => `${ROLES[k].name}${verb} ${wrap(`${ROLES[k].pts}점`)}`).join(" · ");

// 라운드형 게임 (청장님·국장님이 답을 내고 직원이 맞힘)
export const GAMES = {
  race:    { name: "100M 달리기",    icon: "🏃" },
  rps:     { name: "가위바위보",     icon: "✊", rounds: 5, sec: 10 },
  oddeven: { name: "홀짝 맞히기",    icon: "⚪", rounds: 5, sec: 10 },
  cup:     { name: "컵 아래 숨기기", icon: "🥤", rounds: 5, sec: 10 },
  nunchi:  { name: "눈치 게임",      icon: "👀", rounds: NUNCHI_QS.length, sec: 15 },
  sec10:   { name: "10초 맞히기",    icon: "⏱️", rounds: SEC10.rounds },
  rpss:    { name: "가위바위보 서바이벌", icon: "🤖", rounds: 0, sec: 8, solo: true },   // 개인전 (역할 없음, 끝날 때까지)
  mole:    { name: "두더지 잡기", icon: "🔨", rounds: 1 },   // 다 같이 30초, 각자 휴대폰에서 같은 두더지를 동시에
  sled:    { name: "눈썰매 레이스", icon: "🛷", rounds: 1 },   // 다 같이 30초, 같은 코스를 각자 휴대폰에서 좌우로 피하며 내려가요
  balloon: { name: "풍선 터뜨리기", icon: "🎈", rounds: 3 },  // 연타로 부풀리고 터지기 전에 멈춤 (터지는 지점은 모두 같음)
  tug:     { name: "줄다리기", icon: "🪢", rounds: 1 }        // 청팀·홍팀 랜덤, 왼발·오른발 번갈아
};

// ---------- 풍선 터뜨리기 ----------
// 15초 동안 한 번 누를 때마다 1.5%씩 커져요. 터지는 지점(70~100%)은 라운드마다 하나, 모두에게 같아요
export const BALLOON = { sec: 15, rounds: 3, step: 1.5, min: 70, max: 100 };
export const balloonScore = (b, popAt) => (!b || b.st === "pop" || b.s >= popAt ? 0 : Math.floor(b.s));
export function balloonResults(players, total) {
  const ranking = Object.entries(players || {}).filter(([pid]) => total?.[pid] != null)
    .map(([pid, p]) => ({ pid, name: p.name, team: p.team, pts: total[pid] })).sort((a, b) => b.pts - a.pts);
  ranking.forEach((r, i) => (r.rank = i > 0 && r.pts === ranking[i - 1].pts ? ranking[i - 1].rank : i + 1));
  return { kind: "team", game: "balloon", mode: null, title: GAMES.balloon.name, ranking, teams: teamAverages(ranking) };
}

// ---------- 줄다리기 ----------
// 팀마다 '한 사람당 평균 걸음 수'로 겨뤄서 인원이 달라도 공평해요. 평균이 win만큼 앞서면 바로 승리
export const TUG = { sec: 25, win: 18 };
export const TUG_SIDES = { blue: { name: "청팀", color: "#3D7DD8" }, red: { name: "홍팀", color: "#E2574C" } };
export function tugPos(sides, taps) {
  const sum = { blue: 0, red: 0 }, n = { blue: 0, red: 0 };
  Object.entries(sides || {}).forEach(([pid, sd]) => { if (sum[sd] == null) return; n[sd]++; sum[sd] += taps?.[pid] || 0; });
  const avg = { blue: n.blue ? sum.blue / n.blue : 0, red: n.red ? sum.red / n.red : 0 };
  return { avg, n, pos: Math.max(-1, Math.min(1, (avg.red - avg.blue) / TUG.win)) };   // -1 청팀 끝, +1 홍팀 끝
}

// 개인 점수 게임(두더지·풍선·눈썰매)을 과별 대항으로 할 때: 과마다 참가자 평균 (청장님·국장님은 빠짐)
export function teamAverages(ranking) {
  const teams = TEAM_KEYS.map((key) => {
    const ms = ranking.filter((r) => r.team === key);
    return { key, name: TEAMS[key].name, count: ms.length, avg: ms.length ? Math.round((ms.reduce((a, r) => a + r.pts, 0) / ms.length) * 10) / 10 : 0 };
  }).filter((t) => t.count).sort((a, b) => b.avg - a.avg);
  teams.forEach((t, i) => (t.rank = i > 0 && t.avg === teams[i - 1].avg ? teams[i - 1].rank : i + 1));
  return teams;
}

// ---------- 두더지 잡기 ----------
// 모든 휴대폰이 같은 seed로 똑같은 순서·타이밍의 두더지를 보게 해서 공정하게 겨뤄요
export const MOLE = { sec: 30, holes: 9 };
export const MOLE_PTS = { mole: 1, gold: 3, bomb: -2 };
export function moleSchedule(seed, ms = MOLE.sec * 1000) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pops = [], busy = new Array(MOLE.holes).fill(0);
  let t = 500;
  while (t < ms - 400) {
    const k = t / ms;                         // 0 → 1 : 갈수록 빨라져요
    const d = Math.round(1050 - 420 * k);     // 머리를 내밀고 있는 시간
    const free = [...Array(MOLE.holes).keys()].filter((h) => busy[h] <= t);
    if (free.length) {
      const h = free[Math.floor(rnd() * free.length)], r = rnd();
      const type = r < 0.08 ? "gold" : r < 0.2 ? "bomb" : "mole";
      pops.push({ i: pops.length, t: Math.round(t), h, d, type });
      busy[h] = t + d + 180;
    }
    t += 560 - 250 * k + rnd() * 160;
  }
  return pops;
}
export function moleResults(players, scores) {
  const ranking = Object.entries(players || {}).map(([pid, p]) => ({ pid, name: p.name, team: p.team, pts: scores?.[pid] ?? 0, played: scores?.[pid] != null }))
    .filter((r) => r.played).sort((a, b) => b.pts - a.pts);
  ranking.forEach((r, i) => (r.rank = i > 0 && r.pts === ranking[i - 1].pts ? ranking[i - 1].rank : i + 1));
  return { kind: "team", game: "mole", mode: null, title: GAMES.mole.name, ranking, teams: teamAverages(ranking) };
}

// ---------- 눈썰매 레이스 ----------
// 모두 같은 seed로 똑같은 코스(나무·바위·선물)를 내려가요. 30초 동안 간 거리(m)가 기록이에요
export const SLED = { sec: 30, lanes: 3, vMin: 9, vMax: 23, crashMs: 750, boostMs: 1500 };
export function sledCourse(seed, len = 1400) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const objs = [];
  for (let y = 45; y < len; ) {
    const k = Math.min(1, y / 600);                          // 내려갈수록 장애물이 촘촘해져요
    const nBlock = rnd() < 0.25 + 0.35 * k ? 2 : 1;          // 한 줄에 1~2개, 항상 한 칸은 비워 둬요
    const lanes = [0, 1, 2].sort(() => rnd() - 0.5);
    for (let j = 0; j < nBlock; j++) objs.push({ i: objs.length, y, lane: lanes[j], type: rnd() < 0.55 ? "tree" : "rock" });
    if (rnd() < 0.3) objs.push({ i: objs.length, y: y + 4, lane: lanes[2], type: "gift" });
    y += 13 - 4 * k + rnd() * 6;
  }
  return objs;
}
export function sledResults(players, dist) {
  const ranking = Object.entries(players || {}).map(([pid, p]) => ({ pid, name: p.name, team: p.team, pts: Math.round(dist?.[pid] ?? 0), played: dist?.[pid] != null }))
    .filter((r) => r.played).sort((a, b) => b.pts - a.pts);
  ranking.forEach((r, i) => (r.rank = i > 0 && r.pts === ranking[i - 1].pts ? ranking[i - 1].rank : i + 1));
  return { kind: "team", game: "sled", mode: null, unit: "m", title: GAMES.sled.name, ranking, teams: teamAverages(ranking) };
}
export const CHOICE_GAMES = ["rps", "oddeven", "cup", "nunchi"];
export const gameTitle = (game, mode) => (game === "rps" ? `${ROLES[mode]?.name || ""}을 이겨라` : GAMES[game]?.name || "");

// 그 라운드에 답을 내는 사람: 가위바위보는 고른 쪽, 홀짝·컵은 홀수 라운드 청장님/짝수 라운드 국장님, 눈치는 두 분 모두
export function answerersOf(game, mode, n) {
  if (game === "rps") return [mode];
  if (game === "nunchi") return [...ROLE_KEYS];
  return [ROLE_KEYS[(n - 1) % ROLE_KEYS.length]];   // 역할이 둘이면 번갈아, 하나면 매번 같은 분
}

// 보기 목록
export function optionsOf(game, n) {
  if (game === "rps") return HAND_KEYS.map((k) => ({ key: k, icon: HANDS[k].icon, label: HANDS[k].name }));
  if (game === "oddeven") return [{ key: "odd", icon: "●", label: "홀" }, { key: "even", icon: "●●", label: "짝" }];
  if (game === "cup") return CUPS.map((c) => ({ ...c, icon: "" }));
  if (game === "nunchi") return (NUNCHI_QS[n - 1]?.opts || []).map((o, i) => ({ key: String(i), icon: "", label: o }));
  return [];
}

// 한 라운드에서 직원 한 명이 얻는 점수 (ans: { boss: 답, guk: 답 })
export function scoreChoice(game, mode, n, ans, pick) {
  if (!pick || !ans) return 0;
  if (game === "rps") return beats(pick, ans[mode]) ? n : 0;
  if (game === "nunchi") return ROLE_KEYS.reduce((a, k) => a + (pick === ans[k] ? NUNCHI_PTS[k] : 0), 0);
  const who = answerersOf(game, mode, n)[0];
  return pick === ans[who] ? n : 0;
}

// 10초 맞히기 한 라운드: 청장님 목표에 가장 가까운 직원 +5, 국장님 목표에 가장 가까운 직원 +3
// (동점자 전원 인정 · 청장님/국장님 목표 동시 근접 시 점수 합산)
export function sec10RoundPts(round, staffIds) {
  const pts = {}, best = {};
  if (SEC10_FIXED) {   // 고정 목표: 목표에 가까운 순서로 1위 3점 · 2위 2점 · 3위 1점 (동점 같은 순위)
    const rows = (staffIds || []).map((pid) => ({ pid, t: round?.press?.[pid] }))
      .filter((r) => typeof r.t === "number" && Number.isFinite(r.t) && r.t >= 0)
      .map((r) => ({ ...r, diff: Math.abs(r.t / 1000 - SEC10_FIXED) }))
      .sort((a, b) => a.diff - b.diff);
    rows.forEach((r, i) => (r.rank = i > 0 && Math.abs(r.diff - rows[i - 1].diff) <= 1e-9 ? rows[i - 1].rank : i + 1));
    rows.forEach((r) => { if (RANK_PTS[r.rank]) pts[r.pid] = RANK_PTS[r.rank]; });
    best.fixed = { who: rows.filter((r) => r.rank === 1).map((r) => r.pid), diff: rows[0]?.diff ?? null, rows };
    return { pts, best };
  }
  ROLE_KEYS.forEach((role) => {
    const rawTarget = round?.target?.[role];
    const target = typeof rawTarget === "number" && Number.isFinite(rawTarget) ? rawTarget : null;
    if (target == null) return;
    let min = Infinity, who = [];
    (staffIds || []).forEach((pid) => {
      const t = round?.press?.[pid];
      if (typeof t !== "number" || !Number.isFinite(t) || t < 0) return;
      const d = Math.abs(t / 1000 - target);
      if (d < min - 1e-9) {
        min = d;
        who = [pid];
      } else if (Math.abs(d - min) <= 1e-9) {
        who.push(pid);
      }
    });
    who.forEach((pid) => (pts[pid] = (pts[pid] || 0) + SEC10.pts[role]));
    best[role] = { who, diff: Number.isFinite(min) ? min : null };
  });
  return { pts, best };
}

const roomParam = (params.get("room") || "").trim();
export const ROOM = roomParam && !/[.#$\[\]\/]/.test(roomParam) ? roomParam : CFG.room;
export const MOCK = params.has("mock");

// ---------- 데이터 저장소 (Firebase 또는 테스트용 mock) ----------
function makeMock() {
  // 값 하나하나(잎 경로)를 localStorage 키 하나에 저장 → 여러 탭이 동시에 써도 서로 덮어쓰지 않음
  const PFX = `mockdb:${ROOM}:`;
  const listeners = [];
  const norm = (p) => p.split("/").filter(Boolean).join("/");
  const keysUnder = (p) => {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(PFX)) continue;
      const path = k.slice(PFX.length);
      if (!p || path === p || path.startsWith(p + "/")) out.push(path);
    }
    return out;
  };
  const getAt = (p) => {
    p = norm(p);
    let root;
    for (const path of keysUnder(p)) {
      const v = JSON.parse(localStorage.getItem(PFX + path));
      if (path === p) return v;
      const ks = path.slice(p ? p.length + 1 : 0).split("/");
      root ??= {};
      let cur = root;
      ks.forEach((k, i) => { if (i === ks.length - 1) cur[k] = v; else cur = cur[k] ??= {}; });
    }
    return root ?? null;
  };
  const putAt = (p, v) => {
    p = norm(p);
    keysUnder(p).forEach((k) => localStorage.removeItem(PFX + k));
    // 위쪽 경로에 잎 값이 있으면 지움
    const ps = p.split("/");
    for (let i = 1; i < ps.length; i++) localStorage.removeItem(PFX + ps.slice(0, i).join("/"));
    const walk = (path, val) => {
      if (val == null) return;
      if (typeof val === "object" && !Array.isArray(val)) Object.entries(val).forEach(([k, x]) => walk(`${path}/${k}`, x));
      else localStorage.setItem(PFX + path, JSON.stringify(val));
    };
    walk(p, v);
  };
  const fire = () => listeners.forEach((l) => l.cb(getAt(l.p)));
  let pending = false;
  const schedule = () => { if (!pending) { pending = true; setTimeout(() => { pending = false; fire(); }, 0); } };
  window.addEventListener("storage", (e) => { if (!e.key || e.key.startsWith(PFX)) schedule(); });
  return {
    listen(p, cb) { listeners.push({ p, cb }); setTimeout(() => cb(getAt(p)), 0); },
    async set(p, v) { putAt(p, v); schedule(); },
    async update(p, obj) { for (const [k, v] of Object.entries(obj)) putAt(p ? `${p}/${k}` : k, v); schedule(); },
    async get(p) { return getAt(p); },
    now: () => Date.now()
  };
}

async function makeFirebase() {
  const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
  const F = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
  const fdb = F.getDatabase(initializeApp(firebaseConfig));
  let offset = 0;
  F.onValue(F.ref(fdb, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });
  const full = (p) => `rooms/${ROOM}${p ? "/" + p : ""}`;
  return {
    listen(p, cb) { F.onValue(F.ref(fdb, full(p)), (s) => cb(s.val())); },
    set: (p, v) => F.set(F.ref(fdb, full(p)), v ?? null),
    update: (p, obj) => F.update(F.ref(fdb, full(p)), obj),
    get: async (p) => (await F.get(F.ref(fdb, full(p)))).val(),
    now: () => Date.now() + offset
  };
}

export const db = MOCK ? makeMock() : await makeFirebase();

// ---------- 기타 도우미 ----------
export const fmt = (ms) => (ms == null ? "-" : `${(ms / 1000).toFixed(2)}초`);
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export function store(k, v) {
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; }
}
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------- 사람 모양 캐릭터 ----------
const SKINS = ["#F6CBA3", "#EDB98A", "#F3D2B6", "#D9A27A"];
const HAIRS = ["#2B2420", "#4A3426", "#1E1E2A", "#6B4A2F"];

// ---------- 픽셀 캐릭터 (머리 + 몸통) ----------
// 3등신 귀여운 픽셀 캐릭터: 큰 머리 + 몸통·팔 + 다리 + 신발
// H 머리카락 · S 피부 · E 눈 · W 눈 반짝이 · C 볼 · M 입 · T 과 색 옷 · D 옷 그림자 · P 바지 · K 신발 · R 리본. 테두리는 자동으로 그려요.
const SPRITE = [
  "....HHHHHH....",
  "...HHHHHHHH...",
  "..HHHHHHHHHH..",
  "..HHSSSSSSHH..",
  "..HSSSSSSSSH..",
  "..SSEWSSEWSS..",
  "..SSEESSEESS..",
  "..SCSSMMSSCS..",
  "...SSSSSSSS...",
  "....TTTTTT....",
  "...TTTTTTTT...",
  "..TTTTTTTTTT..",
  "..TTTTTTTTTT..",
  "..TTTTTTTTTT..",
  "..SDTTTTTTDS..",
  "....DDDDDD....",
  "....PPPPPP....",
  "....PP..PP....",
  "....PP..PP....",
  "...KKK..KKK..."
];
// 여성 캐릭터: 어깨까지 내려오는 긴 머리 + 리본 + 치마
const SPRITE_F = [
  "....HHHHHHRR..",
  "...HHHHHHHHRR.",
  "..HHHHHHHHHH..",
  ".HHHSSSSSSHHH.",
  ".HHSSSSSSSSHH.",
  ".HSSEWSSEWSSH.",
  ".HSSEESSEESSH.",
  ".HSCSSMMSSCSH.",
  ".HHSSSSSSSSHH.",
  ".HH.TTTTTT.HH.",
  ".H.TTTTTTTT.H.",
  "..TTTTTTTTTT..",
  "..TTTTTTTTTT..",
  "..SDTTTTTTDS..",
  "...DDDDDDDD...",
  "..TTTTTTTTTT..",
  ".TTTTTTTTTTTT.",
  "....SS..SS....",
  "....SS..SS....",
  "...KKK..KKK..."
];
const SW = SPRITE[0].length + 2, SH = SPRITE.length + 2;   // 테두리 1칸씩
const shade = (hex, f) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, "0")).join("");

// 청장님·국장님 이름 위에 씌우는 픽셀 왕관
const CROWN = (() => {
  const g = ["Y...Y...Y", "YY.YYY.YY", "YYYYYYYYY", "YRYYBYYRY", "YYYYYYYYY"];
  let r = "";
  g.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== ".") r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${{ Y: "#FFC83D", R: "#E2574C", B: "#3D7DD8" }[c]}"/>`;
  }));
  return `<svg class="crown" viewBox="-0.6 -0.6 10.2 6.2" shape-rendering="crispEdges" aria-hidden="true"><rect x="-0.6" y="-0.6" width="10.2" height="6.2" fill="none"/>${r}</svg>`;
})();

// mode: "idle"(서 있기) · "run"(달리기) · "cheer"(골인 점프)
// 이름 → 8자리 해시 (얼굴 그림 파일 이름). 이름 원문은 저장소에 남기지 않아요
export function nameKey(s) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(String(s || "").trim())) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const GENDER = !!CFG.gender;
// 참가자별 성별 (players/<id>/g = "f" | "m"). 진행 화면·휴대폰이 참가자 목록을 받을 때 채워요
const GENDERS = {};
export function setGenders(players) { Object.entries(players || {}).forEach(([id, p]) => (GENDERS[id] = p?.g)); }
export function personHtml(id, name, teamKey, mode = "idle", extra = "") {
  const info = infoOf(teamKey);
  const SPR = GENDERS[id] === "f" ? SPRITE_F : SPRITE;
  const color = GENDER && GENDERS[id] === "f" ? "#E0A82E" : info?.color || "#888888";   // BOA: 남자 보라, 여자 금색
  const h = hash(id);
  const pal = { H: HAIRS[(h >> 3) % HAIRS.length], S: SKINS[h % SKINS.length], E: "#1D2433", C: "#F28C8C", M: "#8A3B22", T: color, D: shade(color, 0.72), R: "#E2574C", W: "#FFFFFF", P: "#2E3A55", K: "#3A2A22" };
  const filled = (x, y) => y >= 0 && y < SPR.length && x >= 0 && x < SPR[0].length && SPR[y][x] !== ".";
  // 같은 색이 가로로 이어지는 칸은 사각형 하나로 합쳐서 그려요 (화면이 덜 무거워짐)
  let rects = "";
  for (let y = -1; y <= SPR.length; y++) {
    let runColor = null, runStart = 0;
    for (let x = -1; x <= SPR[0].length + 1; x++) {
      let fill = null;
      if (x <= SPR[0].length) {
        if (filled(x, y)) fill = pal[SPR[y][x]];
        else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) fill = "#1D2433";
      }
      if (fill !== runColor) {
        if (runColor) rects += `<rect x="${runStart + 1}" y="${y + 1}" width="${x - runStart + 0.02}" height="1.02" fill="${runColor}"/>`;
        runColor = fill; runStart = x;
      }
    }
  }
  const letter = esc(info?.short?.[0] || "");
  const crown = ROLES[teamKey] ? CROWN : "";
  return `<div class="person ${mode}" data-id="${esc(id)}" ${extra}>
    ${crown}<div class="tag" style="--c:${color}">${esc(name)}</div>
    <svg viewBox="0 0 ${SW} ${SH}" shape-rendering="crispEdges" aria-hidden="true"><g class="bd">${rects}
      <text x="${SW / 2}" y="15.4" text-anchor="middle" font-size="3.6" font-family="Galmuri11B, Galmuri11, monospace" fill="#fff">${letter}</text>
    </g></svg></div>`;
}


// 캔버스에 같은 3등신 캐릭터 그리기 (썰매 게임). rows: 위에서부터 몇 줄까지 (앉은 모습은 몸통까지만)
const sprCache = new Map();
export function spriteCanvas(id, teamKey, rows = 99) {
  const key = id + "|" + teamKey + "|" + rows + "|" + (GENDERS[id] || "");
  if (sprCache.has(key)) return sprCache.get(key);
  const info = infoOf(teamKey);
  const SPR = (GENDERS[id] === "f" ? SPRITE_F : SPRITE).slice(0, rows);
  const color = GENDER && GENDERS[id] === "f" ? "#E0A82E" : info?.color || "#888888";
  const h = hash(id);
  const pal = { H: HAIRS[(h >> 3) % HAIRS.length], S: SKINS[h % SKINS.length], E: "#1D2433", C: "#F28C8C", M: "#8A3B22", T: color, D: shade(color, 0.72), R: "#E2574C", W: "#FFFFFF", P: "#2E3A55", K: "#3A2A22" };
  const w = SPR[0].length + 2, hgt = SPR.length + 2;
  const c = document.createElement("canvas"); c.width = w; c.height = hgt;
  const g = c.getContext("2d");
  const filled = (x, y) => y >= 0 && y < SPR.length && x >= 0 && x < SPR[0].length && SPR[y][x] !== ".";
  for (let y = -1; y <= SPR.length; y++) for (let x = -1; x <= SPR[0].length; x++) {
    let f = null;
    if (filled(x, y)) f = pal[SPR[y][x]];
    else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) f = "#1D2433";
    if (f) { g.fillStyle = f; g.fillRect(x + 1, y + 1, 1, 1); }
  }
  sprCache.set(key, c);
  return c;
}


// 썰매 게임 그림 (픽셀 느낌, 캔버스). u = 픽셀 한 칸 크기, (x, y) = 바닥 가운데
const PIX = {
  tree: ["....W....", "...WGW...", "..GGGGG..", "...GGG...", "..WGGGW..", ".GGGGGGG.", "..GGGGG..", ".WGGGGGW.", "GGGGGGGGG", "....B....", "....B...."],
  rock: ["..LLLL...", ".LLLLLL..", "LLWLLLLL.", "LLLLLLDLL", ".DLLLLDD.", "..DDDDD.."],
  gift: ["..Y.Y..", "...Y...", "RRRYRRR", "RRRYRRR", "YYYYYYY", "RRRYRRR", "RRRYRRR"]
};
const PIXPAL = { W: "#FFFFFF", G: "#2F7D4A", B: "#6B4A2F", L: "#9AA3B5", D: "#6B7489", R: "#E2574C", Y: "#FFD84A" };
export function drawSledObj(g, type, x, y, u) {
  const m = PIX[type]; const w = m[0].length, h = m.length;
  const x0 = Math.round(x - (w * u) / 2), y0 = Math.round(y - h * u);
  g.fillStyle = "rgba(60,90,140,.22)"; g.fillRect(x0 + u, y0 + (h - 0.6) * u, (w - 1) * u, u);   // 그림자
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const ch = m[r][c]; if (ch === ".") continue; g.fillStyle = PIXPAL[ch]; g.fillRect(x0 + c * u, y0 + r * u, Math.ceil(u), Math.ceil(u)); }
}
// 썰매 + 앉은 캐릭터. tilt = 기울기(라디안), 캐릭터는 머리~몸통(14줄)만
export function drawSled(g, rider, x, y, u, tilt = 0) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.fillStyle = "rgba(60,90,140,.25)"; g.fillRect(-7 * u, -0.5 * u, 14 * u, 1.4 * u);
  if (rider) g.drawImage(rider, -rider.width * u / 2, -rider.height * u - 1.2 * u, rider.width * u, rider.height * u);
  g.fillStyle = "#1D2433"; g.fillRect(-7.5 * u, -3.4 * u, 15 * u, 3 * u);
  g.fillStyle = "#E2574C"; g.fillRect(-6.5 * u, -2.9 * u, 13 * u, 2 * u);
  g.fillStyle = "#FF8A7A"; g.fillRect(-6.5 * u, -2.9 * u, 13 * u, 0.7 * u);
  g.fillStyle = "#1D2433"; g.fillRect(-7 * u, -0.6 * u, 14 * u, 0.8 * u); g.fillRect(6.6 * u, -2.2 * u, 0.9 * u, 2 * u); g.fillRect(-7.5 * u, -2.2 * u, 0.9 * u, 2 * u);
  g.restore();
}

// ---------- 결과 계산 ----------
// 개인 순위: 결승 통과 시간 순. 부서 순위: 통과 시간 평균이 작은 순.
// 결승을 못 들어온 사람은 경기 종료 시각을 통과 시간으로 칩니다.
export function computeResults(roster, players, finish, endMs) {
  const rows = roster.map((pid) => ({
    pid, name: players[pid]?.name || "?", team: players[pid]?.team || "",
    t: finish?.[pid] ?? null
  }));
  const ranking = rows.filter((r) => r.t != null).sort((a, b) => a.t - b.t);
  ranking.forEach((r, i) => (r.rank = i > 0 && r.t === ranking[i - 1].t ? ranking[i - 1].rank : i + 1));
  const dnf = rows.filter((r) => r.t == null).map((r) => ({ ...r, rank: null }));
  const teams = TEAM_KEYS.map((key) => {
    const ms = rows.filter((r) => r.team === key);
    return {
      key, name: TEAMS[key].name, count: ms.length, finished: ms.filter((r) => r.t != null).length,
      avg: ms.length ? Math.round(ms.reduce((a, r) => a + (r.t ?? endMs), 0) / ms.length) : 0
    };
  }).filter((t) => t.count > 0).sort((a, b) => a.avg - b.avg);
  teams.forEach((t, i) => (t.rank = i > 0 && t.avg === teams[i - 1].avg ? teams[i - 1].rank : i + 1));
  const staffBest = Math.min(...ranking.filter((r) => TEAMS[r.team]).map((r) => r.t));
  const winners = ranking.filter((r) => TEAMS[r.team] && r.t === staffBest);
  return { kind: "race", winners, ranking: [...ranking, ...dnf], teams, endMs };
}

// 단체전 결과 (가위바위보·홀짝·컵·눈치·10초): 직원별 점수 → 과별 평균 점수 높은 순
export function computeGameResults(game, mode, players, rounds) {
  const staff = Object.entries(players || {}).filter(([, p]) => TEAMS[p.team]).map(([pid, p]) => ({ pid, name: p.name, team: p.team, pts: 0 }));
  const total = GAMES[game]?.rounds || 0;
  for (let n = 1; n <= total; n++) {
    const r = rounds?.[`r${n}`];
    if (!r) continue;
    if (game === "sec10") {
      const { pts } = sec10RoundPts(r, staff.map((p) => p.pid));
      staff.forEach((p) => (p.pts += pts[p.pid] || 0));
    } else {
      staff.forEach((p) => (p.pts += scoreChoice(game, mode, n, r.ans, r.picks?.[p.pid])));
    }
  }
  const ranking = staff.sort((a, b) => b.pts - a.pts);
  ranking.forEach((r, i) => (r.rank = i > 0 && r.pts === ranking[i - 1].pts ? ranking[i - 1].rank : i + 1));
  const teams = TEAM_KEYS.map((key) => {
    const ms = staff.filter((r) => r.team === key);
    return { key, name: TEAMS[key].name, count: ms.length, avg: ms.length ? Math.round((ms.reduce((a, r) => a + r.pts, 0) / ms.length) * 100) / 100 : 0 };
  }).filter((t) => t.count > 0).sort((a, b) => b.avg - a.avg);
  teams.forEach((t, i) => (t.rank = i > 0 && t.avg === teams[i - 1].avg ? teams[i - 1].rank : i + 1));
  return { kind: "team", game, mode: mode || null, title: gameTitle(game, mode), ranking, teams };
}

// ---------- 픽셀 컵 (컵 아래 숨기기) ----------
// 컵은 번호 대신 색깔로 구분해요
export const CUPS = [
  { key: "1", label: "빨간 컵", color: "#E2574C", tint: "#FBE1DE" },
  { key: "2", label: "파란 컵", color: "#3D7DD8", tint: "#DDE8F8" },
  { key: "3", label: "초록 컵", color: "#1FA38A", tint: "#D9F1EC" }
];
export function cupHtml(label, { lifted = false, ball = false, color = "#E2574C" } = {}) {
  // 엎어 놓은 컵 (위가 좁고 아래가 넓음)
  const g = ["...CCCC...", "..CCCCCC..", "..CWWWWC..", "..CCCCCC..", ".CCCCCCCC.", ".CCCCCCCC.", ".CWWWWWWC.", ".CCCCCCCC.", "CCCCCCCCCC", "CCCCCCCCCC", "DDDDDDDDDD"];
  const pal = { C: color, W: "#FFFFFF", D: shade(color, 0.55) };
  let r = "";
  g.forEach((row, y) => [...row].forEach((c, x) => { if (c !== ".") r += `<rect x="${x + 1}" y="${y + 1}" width="1.02" height="1.02" fill="${pal[c]}"/>`; }));
  const ballSvg = `<svg class="cup-ball" viewBox="0 0 6 6" shape-rendering="crispEdges"><rect x="1" y="0" width="4" height="6" fill="#FFC83D"/><rect x="0" y="1" width="6" height="4" fill="#FFC83D"/><rect x="1" y="1" width="2" height="2" fill="#FFF3C4"/></svg>`;
  return `<div class="cup ${lifted ? "lifted" : ""}">
    <svg class="cup-body" viewBox="0 0 12 13" shape-rendering="crispEdges">${r}</svg>
    <div class="cup-floor">${ball ? ballSvg : ""}</div>
    ${label ? `<div class="cup-label">${esc(label)}</div>` : ""}</div>`;
}

// ---------- 종합 집계 (순위 점수: 1위 3점 · 2위 2점 · 3위 1점) ----------
export const RANK_PTS = { 1: 3, 2: 2, 3: 1 };
export const historyKey = (game, mode) => (game === "rps" || (game === "race" && mode && mode !== "tap") ? `${game}-${mode}` : game);
// 게임 결과 하나를 종합 집계용으로 줄여서 저장
export const historyEntry = (R) => ({
  title: R.title || (R.kind === "race" ? "100M 달리기" : ""), at: Date.now(),
  teams: Object.fromEntries((R.teams || []).map((t) => [t.key, t.rank])),
  people: Object.fromEntries(staffPodium(R).filter((r) => r.prank <= 3).map((r) => [r.pid, { r: r.prank, n: r.name, t: r.team }]))
});
// 개인 순위 (직원만, 청장님·국장님 제외). 원래 순위의 동점을 그대로 살려 1·2·3위를 다시 매김
export function staffPodium(R) {
  const rows = (R?.ranking || []).filter((r) => (TEAMS[r.team] || (ROLES_COMPETE && ROLES[r.team])) && r.rank != null);
  rows.forEach((r, i) => (r.prank = i > 0 && r.rank === rows[i - 1].rank ? rows[i - 1].prank : i + 1));
  return rows;
}
// 개인 종합 (송년회 버전): 게임마다 1위 3점 · 2위 2점 · 3위 1점
export function computeOverallSolo(history, { prelimOnly = false } = {}) {
  const games = Object.entries(history || {}).filter(([k]) => !prelimOnly || (PRELIM ? PRELIM.includes(k) : !k.startsWith("race")))
    .sort((a, b) => a[1].at - b[1].at);
  const map = {};
  games.forEach(([, g]) => Object.entries(g.people || {}).forEach(([pid, x]) => {
    const p = map[pid] || (map[pid] = { pid, name: x.n, team: x.t, total: 0, wins: 0 });
    p.total += RANK_PTS[x.r] || 0; if (x.r === 1) p.wins++;
  }));
  const people = Object.values(map).sort((a, b) => b.total - a.total || b.wins - a.wins);
  people.forEach((p, i) => (p.rank = i > 0 && p.total === people[i - 1].total && p.wins === people[i - 1].wins ? people[i - 1].rank : i + 1));
  return { games: games.map(([k, g]) => ({ key: k, title: g.title })), people };
}
export function computeOverall(history) {
  const games = Object.entries(history || {}).sort((a, b) => a[1].at - b[1].at);
  const teams = TEAM_KEYS.map((key) => {
    const per = games.map(([, g]) => RANK_PTS[g.teams?.[key]] || 0);
    return { key, name: TEAMS[key].name, per, total: per.reduce((a, b) => a + b, 0), wins: games.filter(([, g]) => g.teams?.[key] === 1).length };
  });
  teams.sort((a, b) => b.total - a.total || b.wins - a.wins);
  teams.forEach((t, i) => (t.rank = i > 0 && t.total === teams[i - 1].total && t.wins === teams[i - 1].wins ? teams[i - 1].rank : i + 1));
  return { games: games.map(([k, g]) => ({ key: k, title: g.title })), teams };
}

// ---------- 꾸밈용 픽셀 그림 ----------
// grid: 문자열 배열, pal: 문자→색. 테두리(진한 남색)를 자동으로 둘러요.
export function pixelSvg(grid, pal, { outline = true, cls = "" } = {}) {
  const H = grid.length, W = grid[0].length;
  const filled = (x, y) => y >= 0 && y < H && x >= 0 && x < W && grid[y][x] !== ".";
  let r = "";
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    let f = null;
    if (filled(x, y)) f = pal[grid[y][x]];
    else if (outline && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) f = "#1D2433";
    if (f) r += `<rect x="${x + 1}" y="${y + 1}" width="1.02" height="1.02" fill="${f}"/>`;
  }
  return `<svg class="${cls}" viewBox="0 0 ${W + 2} ${H + 2}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
const TROPHY = pixelSvg([
  "..YYYYYYYYY..",
  "YYYWWYYYYYDYY",
  "Y.YWYYYYYYD.Y",
  "Y.YWYYYYYYD.Y",
  ".YYYYYYYYYDY.",
  "..YYYYYYYDD..",
  "....YYYYD....",
  ".....YYD.....",
  ".....YYD.....",
  "....YYYYD....",
  "..BBBBBBBBB..",
  "..BLLLLLLLB..",
  "..BBBBBBBBB.."
], { Y: "#FFC83D", W: "#FFF6C9", D: "#D9961B", B: "#8A5A2B", L: "#B07A44" }, { cls: "trophy" });
const GIFT = pixelSvg([
  "...GG.GG...",
  "..G..G..G..",
  "...GGGGG...",
  "RRRRRGRRRRR",
  "RWRRRGRRRRR",
  "RRRRRGRRRRR",
  ".RRRRGRRRR.",
  ".RWRRGRRRR.",
  ".RRRRGRRRR.",
  ".RRRRGRRRR.",
  ".DDDDGDDDD."
], { G: "#FFC83D", R: "#E2574C", W: "#FFB3A8", D: "#A8332A" }, { cls: "trophy" });
const SPARK = pixelSvg(["..W..", "..W..", "WWYWW", "..W..", "..W.."], { W: "#FFFFFF", Y: "#FFE27A" }, { outline: false, cls: "spark" });

// 꾸민 대회 타이틀: 리본 + 글자마다 색이 다른 물결 글씨 + 트로피 + 반짝이
export function titleHtml() {
  const colors = ["#FFC83D", "#FF6B5B", "#4FD1A5", "#5AA9FF", "#C084FC", "#FF9F43"];
  let i = 0;
  const chars = [...TITLE_MAIN].map((c) => c === " " ? `<span class="sp"> </span>`
    : `<span class="ch" style="--cc:${colors[i % colors.length]};--i:${i++}">${esc(c)}</span>`).join("");
  const sparks = [[4, 18], [96, 12], [10, 78], [90, 72], [50, -6], [30, 96]]
    .map(([x, y], k) => `<i class="spk" style="left:${x}%;top:${y}%;--d:${k * 0.37}s">${SPARK}</i>`).join("");
  return `<div class="fancy-title">
    ${TITLE_SUB ? `<div class="ribbon"><span>${esc(TITLE_SUB)}</span></div>` : ""}
    <h1 class="main title-wave">${SOLO ? GIFT : TROPHY}<span class="word">${chars}</span>${SOLO ? GIFT : TROPHY}</h1>
    ${sparks}</div>`;
}

// ---------- 가위바위보 서바이벌 (개인전) ----------
// 로봇(컴퓨터)을 이긴 사람만 살아남음. 최후의 1명(또는 진행자가 끝낸 시점의 생존자)이 우승.
export function computeSurvival(players, game) {
  const elim = game?.elim || {}, alive = game?.alive || {};
  const rows = Object.entries(players || {}).filter(([pid]) => alive[pid] || elim[pid] != null)
    .map(([pid, p]) => ({ pid, name: p.name, team: p.team, out: alive[pid] ? null : elim[pid] }));
  const score = (r) => (r.out == null ? 1e9 : r.out);
  rows.sort((a, b) => score(b) - score(a));
  rows.forEach((r, i) => (r.rank = i > 0 && score(r) === score(rows[i - 1]) ? rows[i - 1].rank : i + 1));
  return { kind: "solo", game: "rpss", title: GAMES.rpss.name, champs: rows.filter((r) => r.rank === 1), ranking: rows, rounds: Object.keys(game?.rounds || {}).length };
}
// 두더지 그림 (제미나이로 만든 그림을 잘라 배경을 지운 PNG)
const moleImg = (n, alt) => `<img class="mole-img ${n}" src="assets/mole-${n}.png" alt="${alt}" draggable="false">`;
export const MOLE_SVG = moleImg("mole", "두더지");
export const GOLD_SVG = moleImg("gold", "황금 두더지");
export const BOMB_SVG = moleImg("bomb", "폭탄");
export const BALLOON_SVG = pixelSvg([
  "..RRRRR..",
  ".RRRRRRR.",
  "RRWWRRRRR",
  "RRWRRRRRR",
  "RRRRRRRRR",
  "RRRRRRRRR",
  ".RRRRRRR.",
  "..RRRRR..",
  "...RRR...",
  "....K....",
  "....S....",
  "...S.....",
  "....S...."
], { R: "#E2574C", W: "#FFB3A8", K: "#A8332A", S: "#5B6170" }, { cls: "balloon-svg" });
export const ROBOT = pixelSvg([
  "....A....",
  "....A....",
  ".GGGGGGG.",
  "GGGGGGGGG",
  "GGEGGGEGG",
  "GGGGGGGGG",
  "GGMMMMMGG",
  ".GGGGGGG.",
  "..LLLLL..",
  ".LLLLLLL.",
  "LLLRLRLLL",
  ".LLLLLLL."
], { A: "#E2574C", G: "#A9B4C8", E: "#5AF0FF", M: "#1D2433", L: "#7C879C", R: "#FFC83D" }, { cls: "robot" });

// ---------- 게임 방법 안내 (진행 화면 · 휴대폰 공통) ----------
// 게임을 누르면 먼저 이 안내가 큰 화면과 휴대폰에 함께 떠요. 진행자가 "게임 시작"을 눌러야 시작돼요
const pick1 = (k) => (k ? `${ROLES[k]?.name || ""}` : "");
const scoreWord = () => (SOLO ? "점수가 가장 높은 사람이 1위!" : `${TEAM_WORD}별 <b>1인당 평균 점수</b>로 순위 (인원이 달라도 공평)`);
export function howtoOf(key) {
  if (typeof key !== "string") return null;   // 상태를 아직 다 못 받았을 때
  if (isRaceKey(key) || key === "race-shake") {
    const d = raceDef(key);
    const who = d.teams ? d.teams.map((t) => infoOf(t)?.name).filter(Boolean).join(" · ") : "";
    const steps = d.mode === "shake" ? [
      ["📲", "휴대폰에 <b>센서 허용</b> 버튼이 나오면 꼭 눌러 주세요"],
      ["🤜", "휴대폰을 손에 꼭 쥐고 <b>위아래로 힘껏 흔들어요</b>"],
      ["🏁", `<b>${d.goal}번</b> 흔들면 골인! 큰 화면에서 내 캐릭터가 달려요`]
    ] : [
      ["👣", "휴대폰에 <b>왼발 · 오른발</b> 버튼 두 개가 나와요"],
      ["👆", "두 버튼을 <b>번갈아</b> 눌러야 앞으로 가요<br><small>같은 쪽만 연타하면 멈춰요 · 여러 손가락 연타도 안 통해요</small>"],
      ["🏁", `<b>${d.goal}걸음</b>이면 골인! 큰 화면에서 내 캐릭터가 달려요`]
    ];
    steps.splice(0, 0, ["🚦", "<b>3 · 2 · 1</b> 신호가 끝나야 출발 (미리 누르면 안 움직여요)"]);
    const win = d.test ? "연습 경기예요. 점수는 없으니 마음껏 연습하세요!"
      : d.final ? "가장 먼저 골인한 사람이 <b>최종 우승!</b>"
      : d.teams ? `먼저 골인한 순서대로 순위 · <b>1위는 결승 진출!</b>${who ? `<br><small>이번 출전: ${esc(who)} (나머지는 응원!)</small>` : ""}`
      : SOLO ? "먼저 골인한 순서대로 순위!" : `먼저 골인한 순서대로 순위 · ${TEAM_WORD}별 평균 기록으로 ${TEAM_WORD} 순위`;
    return { icon: d.mode === "shake" ? "📳" : d.final ? "🏆" : "🏃", title: GAME_NAMES[key]?.list || d.list || d.name, steps, win };
  }
  if (key.startsWith("rps-")) {
    const r = key.slice(4), nm = pick1(r);
    return { icon: "✊", title: `${nm}을 이겨라`, steps: [
      ["👑", `큰 화면의 <b>${nm}</b>도 휴대폰으로 가위·바위·보를 몰래 내요`],
      ["✌️", `나는 휴대폰에서 <b>${GAMES.rps.sec}초 안에</b> 가위·바위·보 중 하나를 눌러요`],
      ["⭐", `${nm}을 <b>이기면</b> 점수 · 비기거나 지면 0점`],
      ["📈", `모두 ${GAMES.rps.rounds}라운드 · <b>라운드 숫자만큼</b> 점수 (1라운드 1점 … ${GAMES.rps.rounds}라운드 ${GAMES.rps.rounds}점)`]
    ], win: scoreWord() };
  }
  const roleWho = ROLE_LABEL || "진행자";
  const g = {
    oddeven: { icon: "⚪", steps: [
      ["🤫", `<b>${roleWho}</b>이 휴대폰으로 <b>홀 · 짝</b> 중 하나를 몰래 골라요${ROLE_KEYS.length > 1 ? " (라운드마다 번갈아)" : ""}`],
      ["🤔", `나는 ${GAMES.oddeven.sec}초 안에 <b>뭘 골랐을지</b> 맞혀서 눌러요`],
      ["⭐", `맞히면 점수 · 모두 ${GAMES.oddeven.rounds}라운드, <b>라운드 숫자만큼</b> 점수`]
    ] },
    cup: { icon: "🥤", steps: [
      ["⚽", `<b>${roleWho}</b>이 빨강 · 파랑 · 초록 컵 중 하나에 <b>공을 숨겨요</b>${ROLE_KEYS.length > 1 ? " (라운드마다 번갈아)" : ""}`],
      ["🤔", `나는 ${GAMES.cup.sec}초 안에 <b>공이 있을 컵</b>을 골라 눌러요`],
      ["⭐", `맞히면 점수 · 모두 ${GAMES.cup.rounds}라운드, <b>라운드 숫자만큼</b> 점수`]
    ] },
    nunchi: { icon: "👀", steps: [
      ["❓", `큰 화면에 <b>${roleWho}의 취향</b>을 묻는 질문이 나와요 (예: 커피? 차?)`],
      ["🤫", `${roleWho}도 휴대폰으로 자기 답을 몰래 골라요`],
      ["👀", `나는 ${GAMES.nunchi.sec}초 안에 <b>${roleWho}이 골랐을 답</b>을 눌러요`],
      ["⭐", `답이 같으면 점수 · ${rolePtsText("과 같으면")}`]
    ] },
    sec10: SEC10_FIXED ? { icon: "⏱️", steps: [
      ["🙈", "시계는 안 보여요. <b>시작 신호</b>가 나면 속으로 숫자를 세요"],
      ["✋", `딱 <b>${SEC10_FIXED}초</b>라고 생각될 때 휴대폰의 <b>STOP</b>을 눌러요`],
      ["🥇", `${SEC10_FIXED}초에 가까운 순서로 1위 ${RANK_PTS[1]}점 · 2위 ${RANK_PTS[2]}점 · 3위 ${RANK_PTS[3]}점 (모두 ${SEC10.rounds}라운드)`]
    ] } : { icon: "⏱️", steps: [
      ["🤫", `<b>${roleWho}</b>이 ${SEC10.min}~${SEC10.max}초 사이 <b>비밀 목표 시간</b>을 정해요`],
      ["🙈", "시작 신호가 나면 시계 없이 속으로 세요"],
      ["✋", "목표 시간이라고 생각될 때 <b>STOP</b>을 눌러요"],
      ["⭐", `목표에 가장 가까운 사람이 점수 · ${rolePtsText(" 목표에 가장 가까우면")} (모두 ${SEC10.rounds}라운드)`]
    ] },
    rpss: { icon: "🤖", steps: [
      ["🤖", "큰 화면의 <b>로봇</b>과 다 같이 가위바위보!"],
      ["✌️", `휴대폰에서 <b>${GAMES.rpss.sec}초 안에</b> 하나를 눌러요 (안 누르면 탈락)`],
      ["✅", "로봇을 <b>이기면 생존</b> · 지거나 <b>비기면 탈락</b>"],
      ["🔁", "살아남은 사람끼리 계속! 모두 지면 그 판은 없던 일로 다시 해요"]
    ], win: "<b>최후의 1명</b>이 우승!" },
    mole: { icon: "🔨", steps: [
      ["📱", `휴대폰에 구멍 ${MOLE.holes}개가 나오고, <b>모두에게 똑같은 두더지</b>가 동시에 튀어나와요`],
      ["👆", "튀어나온 두더지를 <b>빨리 톡!</b> 눌러요"],
      ["⭐", `두더지 <b>+${MOLE_PTS.mole}</b> · 황금 두더지 <b>+${MOLE_PTS.gold}</b> · 폭탄은 누르면 <b>${MOLE_PTS.bomb}</b>`],
      ["⏱️", `${MOLE.sec}초 동안! 큰 화면에 실시간 순위가 나와요`]
    ] },
    sled: { icon: "🛷", steps: [
      ["🏔️", "모두 <b>똑같은 눈썰매 코스</b>를 각자 휴대폰에서 동시에 내려가요"],
      ["👈👉", "<b>왼쪽 · 오른쪽</b> 버튼(또는 화면 왼쪽·오른쪽 터치)으로 줄을 바꿔 피해요"],
      ["🌲", "나무·바위에 부딪히면 <b>쿵!</b> 잠깐 멈춰요 · 🎁 선물을 먹으면 <b>부스트!</b>"],
      ["⏱️", `${SLED.sec}초 동안 <b>가장 멀리 내려간 사람</b>이 1위 · 큰 화면에 실시간 순위`]
    ], win: "가장 멀리(m) 내려간 사람이 1위!" },
    balloon: { icon: "🎈", steps: [
      ["👆", `${BALLOON.sec}초 동안 화면을 누를 때마다 풍선이 <b>커져요</b>`],
      ["✋", "원하는 크기에서 <b>멈춤</b>! 그 크기(%)가 내 점수"],
      ["💥", `풍선은 <b>${BALLOON.min}~${BALLOON.max}% 사이 어딘가</b>에서 터져요 · 터지는 곳은 <b>모두 같고</b>, 아무도 몰라요`],
      ["🎯", `터지면 0점! 욕심과 눈치 싸움 · 모두 ${BALLOON.rounds}라운드 점수 합계`]
    ] },
    tug: { icon: "🪢", steps: [
      ["🎲", "<b>청팀 · 홍팀</b>을 무작위로 나눠요 (휴대폰에 내 팀이 나와요)"],
      ["👣", "<b>왼발 · 오른발</b> 버튼을 번갈아 빠르게 눌러 밧줄을 당겨요"],
      ["⚖️", "인원이 달라도 공평하게 <b>한 사람당 평균 걸음</b>으로 겨뤄요"],
      ["🏁", `${TUG.sec}초 안에 끝까지 당기면 바로 승리 · 시간이 끝나면 더 당긴 팀 승리`]
    ], win: "이긴 팀 모두 승리!" }
  }[key];
  if (!g) return null;
  return { title: GAME_NAMES[key]?.list || GAMES[key]?.name || key, win: g.win || scoreWord(), ...g };
}
export function howtoHtml(key, { phone = false } = {}) {
  const h = howtoOf(key);
  if (!h) return "";
  return `<div class="howto pxbox ${phone ? "ph" : ""}">
    <div class="ht-head">📖 게임 방법</div>
    <ol class="ht-steps">${h.steps.map(([e, t], i) => `<li><span class="ht-no">${i + 1}</span><span class="ht-em">${e}</span><span class="ht-tx">${t}</span></li>`).join("")}</ol>
    <div class="ht-win">🏆 ${h.win}</div></div>`;
}
