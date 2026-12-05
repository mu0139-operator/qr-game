// 진행 화면 (TV·노트북에 띄우는 화면)
import {
  db, ROOM, MOCK, TEAMS, TEAM_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN,
  personHtml, fmt, esc, computeResults
} from "./common.js";
import { ROOM_CODE } from "./firebase-config.js";

const $ = (q) => document.querySelector(q);
const app = $("#app"), controls = $("#controls"), cdEl = $("#cd");

const S = { state: { phase: "lobby" }, players: {}, race: {}, results: null };
let viewKey = "";

db.listen("state", (v) => { S.state = v || { phase: "lobby" }; render(); });
db.listen("players", (v) => { S.players = v || {}; render(); });
db.listen("race", (v) => { S.race = v || {}; if (S.state.phase === "race") { render(); updateRace(); checkEnd(); } });
db.listen("results", (v) => { S.results = v; if (S.state.phase === "result") render(true); });

const plist = () => Object.entries(S.players)
  .map(([pid, p]) => ({ pid, ...p }))
  .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

function setControls(btns) {
  controls.innerHTML = "";
  btns.forEach((b) => {
    const el = document.createElement("button");
    el.className = `btn ${b.cls || ""}`;
    el.textContent = b.label;
    if (b.disabled) el.disabled = true, el.style.opacity = .5;
    el.onclick = b.on;
    controls.appendChild(el);
  });
}

function render(force = false) {
  const ph = S.state.phase;
  const key = ph === "race" ? `race:${S.state.id}:${S.race.id}:${(S.race.roster || []).length}` : ph;
  if (ph !== "result") stopFireworks();
  if (ph === "lobby") return lobbyView(key !== viewKey);
  if (!force && key === viewKey) return;
  viewKey = key;
  if (ph === "race") { if (S.race.id === S.state.id) raceView(); else viewKey = ""; }
  else if (ph === "result") resultView();
}

// ---------- 첫 화면 (로비) ----------
function joinUrl() {
  const u = new URL("index.html", location.href);
  u.search = "";
  if (ROOM !== ROOM_CODE) u.searchParams.set("room", ROOM);
  if (MOCK) u.searchParams.set("mock", "");
  return u.toString();
}

function lobbyView(fresh) {
  const ps = plist();
  if (fresh) {
    viewKey = "lobby";
    app.innerHTML = `<div class="lobby">
      <div class="lobby-top">
        <div class="titlebox"><span class="sub">${esc(TITLE_SUB)}</span><h1 class="main pxtext">${esc(TITLE_MAIN)}</h1>
          <div class="counts" id="counts"></div></div>
        <div class="qrcard"><div id="qr"></div><div class="cap">📱 QR 찍고 입장!</div></div>
      </div>
      <div id="crowdWrap" style="display:contents"></div>
    </div>`;
    if (window.QRCode) new QRCode($("#qr"), { text: joinUrl(), width: 480, height: 480, colorDark: "#1D2433", colorLight: "#ffffff" });
    else $("#qr").innerHTML = `<p style="word-break:break-all;font-size:14px">${esc(joinUrl())}</p>`;
  }
  $("#counts").innerHTML = TEAM_KEYS.map((k) =>
    `<span class="count" style="--c:${TEAMS[k].color}">${TEAMS[k].name} ${ps.filter((p) => p.team === k).length}명</span>`).join("");
  const wrap = $("#crowdWrap");
  if (!ps.length) {
    wrap.innerHTML = `<div class="empty-hint pxbox">QR을 찍고 이름을 입력하면 여기에 캐릭터가 나타나요!</div>`;
  } else {
    let crowd = $("#crowd");
    if (!crowd) { wrap.innerHTML = `<div class="crowd" id="crowd"></div>`; crowd = $("#crowd"); }
    crowd.style.setProperty("--cw", ps.length <= 20 ? "76px" : ps.length <= 40 ? "58px" : "46px");
    crowd.style.setProperty("--ctf", ps.length <= 20 ? "14px" : ps.length <= 40 ? "12px" : "11px");
    const have = new Set([...crowd.children].map((c) => c.dataset.id));
    const want = new Set(ps.map((p) => p.pid));
    [...crowd.children].forEach((c) => { if (!want.has(c.dataset.id)) c.remove(); });
    ps.forEach((p, i) => {
      if (have.has(p.pid)) {
        const el = crowd.querySelector(`[data-id="${CSS.escape(p.pid)}"]`);
        if (el && (el.querySelector(".tag").textContent !== p.name || el.dataset.team !== p.team)) el.outerHTML = personHtml(p.pid, p.name, p.team, "idle", `data-team="${p.team}" style="--d:${(i % 7) * -.23}s"`);
      } else {
        crowd.insertAdjacentHTML("beforeend", personHtml(p.pid, p.name, p.team, "idle", `data-team="${p.team}" style="--d:${(i % 7) * -.23}s"`));
      }
    });
  }
  let armed = false;
  setControls([
    { label: "참가자 초기화", cls: "ghost", on: (e) => {
      if (!armed) { armed = true; e.target.textContent = "한 번 더 누르면 모두 내보내요"; e.target.classList.add("red"); return; }
      db.update("", { players: null, race: null, results: null, state: { phase: "lobby" } });
    } },
    { label: `🏃 100M 달리기 시작 (${ps.length}명)`, cls: "gold", disabled: !ps.length, on: startRace }
  ]);
}

// ---------- 100M 달리기 ----------
const START_PCT = 6, FINISH_PCT = 84;
const xOf = (m) => START_PCT + (Math.min(m, RACE_M) / RACE_M) * (FINISH_PCT - START_PCT);
// 골인한 사람은 결승선 뒤 공간에 순위대로 3줄로 비켜서기 (겹치지 않게)
const finX = (rank) => FINISH_PCT + 4 + ((rank - 1) % 3) * 4;

async function startRace() {
  const roster = plist().map((p) => p.pid);
  if (!roster.length) return;
  const id = String(Date.now());
  const startAt = db.now() + 4000;   // 3·2·1 카운트다운 후 출발
  await db.update("", { race: { id, roster }, results: null, state: { phase: "race", id, startAt } });
}

let raceTimer = null;
function raceView() {
  const roster = S.race.roster || [];
  const n = Math.max(roster.length, 1);
  app.innerHTML = `<div class="race">
    <div class="race-top"><h1>🏃 100M 달리기</h1><span class="sp"></span>
      <span class="done" id="done"></span><span class="clock" id="clk">0.00</span></div>
    <div class="track" id="track" style="--s:${START_PCT}%;--f:${FINISH_PCT}%">
      <div class="finzone"></div><div class="startline"></div><div class="finishline"></div>
      ${[0, 25, 50, 75].map((m) => `<span class="meter" style="left:${xOf(m)}%">${m}m</span>`).join("")}
    </div></div>`;
  const track = $("#track");
  const H = track.clientHeight;
  // 레인 없이 트랙 전체에 흩어져 달리기: 인원이 많을수록 캐릭터를 작게
  const rw = Math.min(n <= 15 ? 76 : n <= 35 ? 60 : 50, H / 5);
  const rf = Math.max(10, Math.min(15, rw * 0.22));
  track.style.setProperty("--rw", `${rw}px`);
  track.style.setProperty("--rf", `${rf}px`);
  const bodyH = rw * (18 / 14) + rf * 1.6 + 10;          // 이름표 포함 캐릭터 높이
  const top = bodyH + 8, bottom = H - 10;
  // 과가 섞이도록 이름 해시 순서로 세로 자리를 고르게 나눔 (+ 조금씩 흔들기)
  const hsh = (x) => [...x].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381);
  const order = [...roster].sort((a, b) => hsh(a) - hsh(b));
  order.forEach((pid, i) => {
    const p = S.players[pid] || { name: "?", team: "" };
    const frac = n === 1 ? 0.5 : i / (n - 1);
    const jitter = ((hsh(pid + "y") % 100) / 100 - 0.5) * Math.min(14, (bottom - top) / n);
    const y = Math.round(top + frac * (bottom - top) + jitter);
    track.insertAdjacentHTML("beforeend",
      `<div class="runner" id="r-${CSS.escape(pid)}" style="left:${xOf(0)}%;top:${y}px;z-index:${10 + y}">${personHtml(pid, p.name, p.team, "idle")}</div>`);
  });
  setControls([
    { label: "로비로 (취소)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" }, race: null }) },
    { label: "지금 종료하고 결과 보기", cls: "red", on: () => endRace() }
  ]);
  updateRace();
  clearInterval(raceTimer);
  raceTimer = setInterval(tick, 50);
}

function tick() {
  if (S.state.phase !== "race") { clearInterval(raceTimer); cdEl.innerHTML = ""; return; }
  const left = S.state.startAt - db.now();
  const sec = Math.ceil(left / 1000);
  const label = left > 0 ? String(sec) : left > -900 ? "출발!" : "";
  if (cdEl.dataset.v !== label) { cdEl.dataset.v = label; cdEl.innerHTML = label ? `<b class="pxtext">${label}</b>` : ""; }
  const el = $("#clk");
  if (el) el.textContent = fmt(Math.max(0, -left)).replace("초", "");
}

function updateRace() {
  const roster = S.race.roster || [];
  const pos = S.race.pos || {}, fin = S.race.finish || {};
  const order = Object.entries(fin).sort((a, b) => a[1] - b[1]).map(([pid]) => pid);
  const started = db.now() >= (S.state.startAt || 0);
  roster.forEach((pid) => {
    const r = document.getElementById(`r-${CSS.escape(pid)}`);
    if (!r) return;
    const rk = order.indexOf(pid);
    r.style.left = rk >= 0 ? `${finX(rk + 1)}%` : `${xOf(pos[pid] || 0)}%`;
    r.classList.toggle("fin", rk >= 0);
    const person = r.querySelector(".person");
    const mode = fin[pid] != null ? "cheer" : started ? "run" : "idle";
    if (!person.classList.contains(mode)) person.classList.remove("idle", "run", "cheer"), person.classList.add(mode);
    let badge = r.querySelector(".rank");
    if (rk >= 0 && !badge) r.insertAdjacentHTML("beforeend", `<span class="rank">${rk + 1}</span>`);
  });
  const d = $("#done");
  if (d) d.textContent = `결승 통과 ${order.filter((p) => roster.includes(p)).length} / ${roster.length}명`;
  // 카운트다운이 끝나는 순간 달리기 자세로 바꾸기
  if (!started && S.state.startAt) setTimeout(updateRace, Math.max(50, S.state.startAt - db.now() + 30));
}

let ending = "";
function checkEnd() {
  const roster = S.race.roster || [];
  const fin = S.race.finish || {};
  if (!roster.length || !roster.every((pid) => fin[pid] != null)) return;
  if (ending === S.state.id) return;
  ending = S.state.id;
  setTimeout(() => endRace(), 1800);   // 마지막 사람 골인 장면을 잠깐 보여 준 뒤 결과로
}

async function endRace() {
  if (S.state.phase !== "race") return;
  const fin = S.race.finish || {};
  const endMs = Math.max(db.now() - S.state.startAt, ...Object.values(fin), 0);
  const results = computeResults(S.race.roster || [], S.players, fin, endMs);
  await db.update("", { results, state: { phase: "result", id: S.state.id } });
}

// ---------- 결과 (1등 · 우승과) ----------
function resultView() {
  const R = S.results;
  if (!R?.ranking) { app.innerHTML = ""; viewKey = ""; return; }
  const w = R.winners || [], top = R.teams?.[0];
  const topTeams = (R.teams || []).filter((t) => t.rank === 1);
  const winNames = w.map((x) => x.name).join(", ") || "-";
  const teamNames = topTeams.map((t) => t.name).join(", ") || "-";
  const members = R.ranking.filter((r) => topTeams.some((t) => t.key === r.team)).slice(0, 8);
  app.innerHTML = `<div class="result">
    <span class="kicker">🏃 100M 달리기 결과</span>
    <div class="headline pxtext">1등 ${esc(winNames)}, 우승과 ${esc(teamNames)}</div>
    <div class="awards">
      <div class="award first"><span class="lbl">🥇 1등</span>
        <div class="people">${w.map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm">${esc(winNames)}</div>
        <div class="sb">${esc(w.map((x) => TEAMS[x.team]?.name || "").join(", "))} · ${fmt(w[0]?.t)}</div></div>
      <div class="award"><span class="lbl">🏆 우승과</span>
        <div class="people">${members.map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm">${esc(teamNames)}</div>
        <div class="sb">통과 시간 평균 ${fmt(top?.avg)} · ${top?.count || 0}명</div></div>
    </div>
    <div class="tables">
      <div class="tbl"><h3>부서 순위 (통과 시간 평균, 짧을수록 1위)</h3>
        ${(R.teams || []).map((t) => `<div class="r"><span>${t.rank}위</span><span>${esc(t.name)} <span class="muted">(${t.count}명)</span></span><b>${fmt(t.avg)}</b></div>`).join("")}</div>
      <div class="tbl"><h3>개인 기록 TOP 10</h3>
        ${R.ranking.slice(0, 10).map((r) => `<div class="r"><span>${r.rank ? r.rank + "등" : "-"}</span><span>${esc(r.name)} <span class="muted">${esc(TEAMS[r.team]?.name || "")}</span></span><b>${r.t != null ? fmt(r.t) : "미완주"}</b></div>`).join("")}</div>
    </div></div>`;
  startFireworks();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 달리기", on: startRace }
  ]);
}

// ---------- 폭죽 (결과 화면 양옆에서 발사) ----------
const fx = document.getElementById("fx"), ctx = fx.getContext("2d");
const FX_COLORS = ["#FFD84A", "#FF6B5B", "#4FD1A5", "#5AA9FF", "#C084FC", "#FFFFFF", "#FF9F43"];
let fxRun = null;

function startFireworks(ms = 9000) {
  stopFireworks();
  const dpr = window.devicePixelRatio || 1;
  const W = fx.width = innerWidth * dpr, H = fx.height = innerHeight * dpr;
  const rockets = [], sparks = [];
  const until = performance.now() + ms;
  let nextL = 0, nextR = 300, last = performance.now();
  const launch = (side) => {
    const x0 = side === "L" ? W * 0.03 : W * 0.97;
    const tx = side === "L" ? W * (0.05 + Math.random() * 0.17) : W * (0.78 + Math.random() * 0.17);
    const ty = H * (0.12 + Math.random() * 0.3);
    const t = 0.9 + Math.random() * 0.3;   // 올라가는 데 걸리는 초
    rockets.push({ x: x0, y: H, vx: (tx - x0) / t, vy: -(H - ty) / t - 0.5 * 900 * dpr * t, g: 900 * dpr, life: t, color: FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)] });
  };
  const burst = (r) => {
    const n = 70 + Math.floor(Math.random() * 40), sp = (260 + Math.random() * 200) * dpr;
    const c2 = FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, v = sp * (0.55 + Math.random() * 0.45);
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2 + Math.random() * 0.6, max: 1.8, color: i % 3 ? r.color : c2 });
    }
  };
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (now < until) {
      if (now >= nextL) { launch("L"); nextL = now + 500 + Math.random() * 500; }
      if (now >= nextR) { launch("R"); nextR = now + 500 + Math.random() * 500; }
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.vy += r.g * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt;
      ctx.fillStyle = r.color;
      pxDot(r.x, r.y, 6 * dpr);
      if (r.life <= 0) { burst(r); rockets.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 260 * dpr * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, p.life / 0.6);
      ctx.fillStyle = p.color;
      pxDot(p.x, p.y, 6 * dpr);
    }
    ctx.globalAlpha = 1;
    if (now < until || rockets.length || sparks.length) fxRun = requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, W, H); fxRun = null; }
  };
  fxRun = requestAnimationFrame(frame);
}

// 픽셀 격자에 맞춘 네모 점
function pxDot(x, y, size) {
  ctx.fillRect(Math.round(x / size) * size, Math.round(y / size) * size, size, size);
}

function stopFireworks() {
  if (fxRun) cancelAnimationFrame(fxRun);
  fxRun = null;
  ctx.clearRect(0, 0, fx.width, fx.height);
}
