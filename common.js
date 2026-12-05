// 성실납세지원국 모바일 체육대회 — 공통 모듈
// 데이터는 Firebase Realtime Database의 rooms/<방코드> 아래에 저장됩니다.
// 주소 끝에 ?mock 을 붙이면 Firebase 없이 이 브라우저 안에서만 동작하는 테스트 모드가 됩니다.
import { firebaseConfig, ROOM_CODE } from "./firebase-config.js";

export const TITLE_SUB = "성실납세지원국";
export const TITLE_MAIN = "모바일 체육대회";
export const RACE_M = 100;               // 100번 누르면 100m = 결승

// 부서(과). 이름·색은 여기서 바꾸면 모든 화면에 반영돼요.
export const TEAMS = {
  bugas:  { name: "부가가치세과", short: "부가", color: "#1FA38A" },
  beopin: { name: "법인세과",     short: "법인", color: "#E2574C" },
  somok:  { name: "소득재산세과", short: "소득재산", color: "#3D7DD8" }
};
export const TEAM_KEYS = Object.keys(TEAMS);

const params = new URLSearchParams(location.search);
const roomParam = (params.get("room") || "").trim();
export const ROOM = roomParam && !/[.#$\[\]\/]/.test(roomParam) ? roomParam : ROOM_CODE;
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

// mode: "idle"(서 있기) · "run"(달리기) · "cheer"(만세)
export function personHtml(id, name, teamKey, mode = "idle", extra = "") {
  const color = TEAMS[teamKey]?.color || "#888";
  const h = hash(id);
  const skin = SKINS[h % SKINS.length], hair = HAIRS[(h >> 3) % HAIRS.length];
  const limb = (cls, x2, y2, stroke, w) =>
    `<g class="${cls}"><line x1="30" y1="${cls.startsWith("arm") ? 42 : 72}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/></g>`;
  return `<div class="person ${mode}" data-id="${esc(id)}" ${extra}>
    <div class="tag" style="--c:${color}">${esc(name)}</div>
    <svg viewBox="0 0 60 110" aria-hidden="true"><g class="bd">
      ${limb("armB", 30, 66, skin, 7)}
      ${limb("legB", 30, 104, "#2F3B55", 9)}
      <rect x="18" y="36" width="24" height="40" rx="10" fill="${color}"/>
      <text x="30" y="62" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">${esc(TEAMS[teamKey]?.short?.[0] || "")}</text>
      ${limb("legF", 30, 104, "#3A4868", 9)}
      <circle cx="30" cy="21" r="13" fill="${skin}"/>
      <path d="M17 20 a13 13 0 0 1 26 0 q-6 -5 -13 -4 q-7 -1 -13 4z" fill="${hair}"/>
      <circle cx="35" cy="22" r="1.8" fill="#222"/>
      <path d="M31 28 q3 2.4 6 0" stroke="#A0522D" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${limb("armF", 30, 66, skin, 7)}
    </g></svg></div>`;
}

// ---------- 체육대회 배경 (하늘 · 만국기 · 본부석 천막 · 관중석 · 운동장 트랙) ----------
export function sceneSvg() {
  const flagColors = ["#E2574C", "#F2B632", "#1FA38A", "#3D7DD8", "#8E5BD0", "#F28A3C", "#ffffff"];
  const bunting = (y0, sag, phase) => {
    let s = `<path d="M-20 ${y0} Q800 ${y0 + sag} 1620 ${y0}" stroke="#555" stroke-width="2" fill="none"/>`;
    for (let i = 0; i < 34; i++) {
      const x = -10 + i * 49, t = (x + 20) / 1640;
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag) + t * t * y0;
      s += `<path d="M${x} ${y} L${x + 34} ${y + 1} L${x + 17} ${y + 34}z" fill="${flagColors[(i + phase) % flagColors.length]}" stroke="rgba(0,0,0,.12)"/>`;
    }
    return s;
  };
  let crowd = "";
  for (let r = 0; r < 4; r++) for (let i = 0; i < 46; i++) {
    const x = 70 + i * 31 + (r % 2) * 15, y = 372 + r * 34;
    crowd += `<circle cx="${x}" cy="${y}" r="9" fill="${flagColors[(i * 7 + r * 3) % 6]}" opacity=".85"/><circle cx="${x}" cy="${y - 13}" r="7" fill="${SKINS[(i + r) % 4]}"/>`;
  }
  let lanes = "";
  for (let i = 0; i <= 6; i++) lanes += `<line x1="0" y1="${690 + i * 35}" x2="1600" y2="${690 + i * 35}" stroke="#fff" stroke-width="3" opacity=".85"/>`;
  return `<svg class="scene-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5DB9F2"/><stop offset="1" stop-color="#CDEEFF"/></linearGradient>
      <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ACB5A"/><stop offset="1" stop-color="#4FA83A"/></linearGradient>
      <pattern id="stripe" width="60" height="10" patternUnits="userSpaceOnUse"><rect width="30" height="10" fill="#fff"/><rect x="30" width="30" height="10" fill="#2F6FD0"/></pattern>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    <g class="sun"><circle cx="1430" cy="120" r="62" fill="#FFD84A"/><circle cx="1430" cy="120" r="92" fill="#FFD84A" opacity=".25"/></g>
    <g fill="#fff" opacity=".95"><ellipse cx="260" cy="150" rx="90" ry="30"/><ellipse cx="320" cy="130" rx="60" ry="32"/><ellipse cx="980" cy="95" rx="80" ry="26"/><ellipse cx="1030" cy="80" rx="50" ry="26"/></g>
    <path d="M0 360 Q200 290 420 340 T860 330 T1300 320 T1600 340 V420 H0z" fill="#8FCF7A"/>
    <rect x="40" y="350" width="1520" height="160" rx="8" fill="#B9BEC7"/>
    ${[0, 1, 2, 3].map((r) => `<rect x="40" y="${380 + r * 34}" width="1520" height="6" fill="#9AA0AA"/>`).join("")}
    ${crowd}
    <g transform="translate(560 250)">
      <rect x="10" y="60" width="8" height="200" fill="#999"/><rect x="462" y="60" width="8" height="200" fill="#999"/>
      <path d="M-20 70 L40 10 H440 L500 70z" fill="url(#stripe)"/>
      <rect x="-20" y="66" width="520" height="34" fill="#fff" stroke="#2F6FD0" stroke-width="3"/>
      <text x="240" y="92" text-anchor="middle" font-size="24" font-weight="900" fill="#2F6FD0">본 부 석</text>
    </g>
    <g class="bunt">${bunting(40, 70, 0)}${bunting(150, 60, 3)}</g>
    <rect y="510" width="1600" height="390" fill="url(#grass)"/>
    <rect y="680" width="1600" height="220" fill="#C8553D"/>
    ${lanes}
  </svg>`;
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
  return { winners: ranking.filter((r) => r.rank === 1), ranking: [...ranking, ...dnf], teams, endMs };
}
