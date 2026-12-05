// 진행 화면 (TV·노트북에 띄우는 화면)
import {
  db, ROOM, MOCK, TEAMS, TEAM_KEYS, ROLES, ROLE_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN,
  HANDS, HAND_KEYS, beats, RPS_ROUNDS, RPS_PICK_SEC, infoOf,
  personHtml, fmt, esc, computeResults, computeRpsResults
} from "./common.js";
import { ROOM_CODE } from "./firebase-config.js";

const $ = (q) => document.querySelector(q);
const app = $("#app"), controls = $("#controls"), cdEl = $("#cd");

const S = { state: { phase: "lobby" }, players: {}, race: {}, rps: {}, results: null };
let viewKey = "";

db.listen("state", (v) => { S.state = v || { phase: "lobby" }; render(); });
db.listen("players", (v) => { S.players = v || {}; render(); });
db.listen("race", (v) => { S.race = v || {}; if (S.state.phase === "race") { render(); updateRace(); checkEnd(); } });
db.listen("rps", (v) => { S.rps = v || {}; if (S.state.phase === "rps") view?.update?.(); });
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
  const st = S.state;
  const key = ph === "race" ? `race:${st.id}:${S.race.id}:${(S.race.roster || []).length}`
    : ph === "rps" ? `rps:${st.id}:${st.round}:${st.step}` : ph;
  if (ph !== "result") stopFireworks();
  if (ph === "lobby") return lobbyView(key !== viewKey);
  if (!force && key === viewKey) { if (ph === "rps") view?.update?.(); return; }
  viewKey = key;
  view = null;
  if (ph === "race") { if (S.race.id === S.state.id) raceView(); else viewKey = ""; }
  else if (ph === "rps") view = st.step === "reveal" ? rpsRevealView() : rpsPickView();
  else if (ph === "result") resultView();
}
let view = null;
const roleHolder = (role) => plist().find((p) => p.team === role);
const staffList = () => plist().filter((p) => TEAMS[p.team]);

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
    `<span class="count" style="--c:${TEAMS[k].color}">${TEAMS[k].name} ${ps.filter((p) => p.team === k).length}명</span>`).join("")
    + ROLE_KEYS.map((k) => { const h = ps.find((p) => p.team === k);
      return `<span class="count" style="--c:${ROLES[k].color}">👑 ${ROLES[k].name} ${h ? "입장" : "대기"}</span>`; }).join("");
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
    { label: `🏃 100M 달리기`, cls: "gold", disabled: !ps.length, on: startRace },
    { label: `✊ 청장님을 이겨라`, disabled: !ps.length, on: () => startRps("boss") },
    { label: `✋ 국장님을 이겨라`, disabled: !ps.length, on: () => startRps("guk") }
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
const RPS_TITLE = (mode) => `${ROLES[mode]?.name || ""}을 이겨라`;
function resultView() {
  const R = S.results;
  if (!R?.ranking) { app.innerHTML = ""; viewKey = ""; return; }
  const isRps = R.kind === "rps";
  if (R.kind !== "race") return teamResultView(R);   // 100M 달리기 외 게임은 단체전 결과만
  const w = R.winners || [], top = R.teams?.[0];
  const topTeams = (R.teams || []).filter((t) => t.rank === 1);
  const names = (list, max) => list.length > max ? `${list.slice(0, max).map((x) => x.name).join(", ")} 외 ${list.length - max}명` : list.map((x) => x.name).join(", ");
  const winNames = names(w, 4) || "-";
  const teamNames = topTeams.map((t) => t.name).join(", ") || "-";
  const members = R.ranking.filter((r) => topTeams.some((t) => t.key === r.team)).slice(0, 8);
  const title = isRps ? `✊ ${RPS_TITLE(R.mode)} 결과` : "🏃 100M 달리기 결과";
  const rec = (r) => isRps ? `${r.pts}점` : r.t != null ? fmt(r.t) : "미완주";
  const teamVal = (t) => isRps ? `${t.avg}점` : fmt(t.avg);
  app.innerHTML = `<div class="result">
    <span class="kicker">${title}</span>
    <div class="headline pxtext">1등 ${esc(winNames)}, 우승과 ${esc(teamNames)}</div>
    <div class="awards">
      <div class="award first"><span class="lbl">🥇 1등${w.length > 1 ? ` (${w.length}명)` : ""}</span>
        <div class="people">${w.slice(0, 8).map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm" style="${w.length > 2 ? "font-size:clamp(22px,2.6vw,44px)" : ""}">${esc(winNames)}</div>
        <div class="sb">${w[0] ? (isRps ? `${w[0].pts}점 · ${w[0].wins}번 이김` : `${esc(infoOf(w[0].team)?.name || "")} · ${fmt(w[0].t)}`) : "이긴 사람이 없어요"}</div></div>
      <div class="award"><span class="lbl">🏆 우승과</span>
        <div class="people">${members.map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm">${esc(teamNames)}</div>
        <div class="sb">${isRps ? "평균 점수" : "통과 시간 평균"} ${top ? teamVal(top) : "-"} · ${top?.count || 0}명</div></div>
    </div>
    <div class="tables">
      <div class="tbl"><h3>부서 순위 (${isRps ? "평균 점수, 높을수록 1위" : "통과 시간 평균, 짧을수록 1위"})</h3>
        ${(R.teams || []).map((t) => `<div class="r"><span>${t.rank}위</span><span>${esc(t.name)} <span class="muted">(${t.count}명)</span></span><b>${teamVal(t)}</b></div>`).join("")}</div>
      <div class="tbl"><h3>개인 기록 TOP 10</h3>
        ${R.ranking.slice(0, 10).map((r) => `<div class="r"><span>${r.rank ? r.rank + "등" : "-"}</span><span>${esc(r.name)} <span class="muted">${esc(infoOf(r.team)?.name || "")}</span></span><b>${rec(r)}</b></div>`).join("")}</div>
    </div></div>`;
  startFireworks();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    isRps ? { label: "🔁 다시 하기", on: () => startRps(R.mode) } : { label: "🔁 다시 달리기", on: startRace }
  ]);
}

// ---------- 단체전 결과 (1·2·3위 과 시상대) ----------
const GAME_TITLE = (R) => R.kind === "rps" ? `✊ ${RPS_TITLE(R.mode)}` : "";
function teamResultView(R) {
  const teams = R.teams || [];
  const unit = (t) => R.kind === "rps" ? `평균 ${t.avg}점` : String(t.avg);
  const firsts = teams.filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  // 시상대 배치: 2위 · 1위 · 3위 (동점이면 같은 순위)
  const slot = (t, place) => {
    if (!t) return `<div class="pod empty"></div>`;
    const members = plist().filter((p) => p.team === t.key).slice(0, 6);
    return `<div class="pod p${Math.min(t.rank, 3)}">
      <div class="pod-people">${members.map((m) => personHtml(m.pid, m.name, m.team, t.rank === 1 ? "cheer" : "idle")).join("")}</div>
      <div class="pod-name" style="--c:${TEAMS[t.key].color}">${esc(t.name)}</div>
      <div class="pod-score">${unit(t)}</div>
      <div class="pod-blk" style="--c:${TEAMS[t.key].color}"><span>${t.rank}위</span></div></div>`;
  };
  app.innerHTML = `<div class="result team-result">
    <span class="kicker">${esc(GAME_TITLE(R))} 결과 · 단체전</span>
    <div class="headline pxtext">우승과 ${esc(firsts)}</div>
    <div class="podium">${slot(teams[1], 2)}${slot(teams[0], 1)}${slot(teams[2], 3)}</div>
  </div>`;
  startFireworks();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    R.kind === "rps" ? { label: "🔁 다시 하기", on: () => startRps(R.mode) } : null
  ].filter(Boolean));
}

// ---------- 가위바위보 (청장님을 이겨라 / 국장님을 이겨라) ----------
async function startRps(mode) {
  const id = String(Date.now());
  await db.update("", {
    rps: { id, mode }, results: null,
    state: { phase: "rps", id, mode, round: 1, step: "pick", endAt: db.now() + RPS_PICK_SEC * 1000 }
  });
}
const roundData = () => S.rps?.rounds?.[`r${S.state.round}`] || {};

function rpsPickView() {
  const st = S.state, n = st.round, role = ROLES[st.mode];
  const holder = roleHolder(st.mode);
  app.innerHTML = `<div class="rps">
    <div class="race-top"><h1>✊ ${esc(RPS_TITLE(st.mode))}</h1><span class="sp"></span>
      <span class="done">ROUND ${n} / ${RPS_ROUNDS}</span><span class="clock" id="clk"></span></div>
    <div class="rps-body">
      <div class="rps-boss">${holder ? personHtml(holder.pid, holder.name, holder.team, "idle") : `<div class="pxbox" style="padding:16px">${role.name}이 아직 입장하지 않았어요<br><span class="muted">시간이 끝나면 컴퓨터가 대신 내요</span></div>`}
        <p class="rps-status pxbox" id="ans"></p></div>
      <div class="rps-info">
        <p class="pxtext rps-big">${esc(role.name)}을 이겨라!</p>
        <p class="pxbox rps-pts">이기면 <b>${n}점</b></p>
        <p class="pxbox rps-cnt" id="cnt"></p>
      </div></div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 마감하고 공개", cls: "red", on: () => revealRound() }
  ]);
  const update = () => {
    const rd = roundData(), staff = staffList();
    const picked = staff.filter((p) => rd.picks?.[p.pid]).length;
    $("#ans").textContent = rd.answer ? `${role.name} 선택 완료 ✅` : `${role.name} 고르는 중…`;
    $("#cnt").textContent = `낸 사람 ${picked} / ${staff.length}명`;
  };
  update();
  return { update, tick() { $("#clk").textContent = Math.max(0, Math.ceil((st.endAt - db.now()) / 1000)); } };
}

let revealing = "";
async function revealRound() {
  const st = S.state;
  if (st.phase !== "rps" || st.step !== "pick") return;
  const k = `${st.id}:${st.round}`;
  if (revealing === k) return;
  revealing = k;
  const up = { state: { ...st, step: "reveal" } };
  if (!roundData().answer) {   // 청장님·국장님이 고르지 않았으면 컴퓨터가 대신
    up[`rps/rounds/r${st.round}/answer`] = HAND_KEYS[Math.floor(Math.random() * 3)];
    up[`rps/rounds/r${st.round}/auto`] = true;
  }
  await db.update("", up);
}

function rpsRevealView() {
  const st = S.state, n = st.round, role = ROLES[st.mode];
  const rd = roundData(), ans = rd.answer, staff = staffList();
  const holder = roleHolder(st.mode);
  const col = (h) => {
    const who = staff.filter((p) => rd.picks?.[p.pid] === h);
    const res = beats(h, ans) ? "win" : beats(ans, h) ? "lose" : "draw";
    const label = res === "win" ? `이김 +${n}점` : res === "lose" ? "짐" : "비김";
    return `<div class="rps-col ${res}"><div class="hand">${HANDS[h].icon}</div><div class="hn">${HANDS[h].name}</div>
      <div class="hc">${who.length}명</div><div class="hr">${label}</div>
      ${res === "win" ? `<div class="winners">${who.slice(0, 24).map((p) => personHtml(p.pid, p.name, p.team, "cheer")).join("")}${who.length > 24 ? `<span class="more">외 ${who.length - 24}명</span>` : ""}</div>` : ""}</div>`;
  };
  const none = staff.filter((p) => !rd.picks?.[p.pid]).length;
  app.innerHTML = `<div class="rps">
    <div class="race-top"><h1>✊ ${esc(RPS_TITLE(st.mode))}</h1><span class="sp"></span><span class="done">ROUND ${n} / ${RPS_ROUNDS} 결과</span></div>
    <div class="rps-reveal">
      <div class="rps-ans pxbox">${holder ? personHtml(holder.pid, holder.name, holder.team, "idle") : ""}
        <div><div class="muted">${esc(role.name)}${rd.auto ? " (컴퓨터 대신)" : ""}</div><div class="hand big">${HANDS[ans]?.icon || "?"}</div><div class="hn">${HANDS[ans]?.name || ""}</div></div></div>
      <div class="rps-cols">${HAND_KEYS.map(col).join("")}</div>
      ${none ? `<p class="muted pxbox" style="padding:4px 10px">안 낸 사람 ${none}명</p>` : ""}
    </div></div>`;
  const last = n >= RPS_ROUNDS;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    last ? { label: "🏆 최종 결과 보기", cls: "gold", on: finishRps }
      : { label: `다음 라운드 (ROUND ${n + 1})`, cls: "gold", on: () => db.update("", { state: { ...st, round: n + 1, step: "pick", endAt: db.now() + RPS_PICK_SEC * 1000 } }) }
  ]);
  return { update() { if (roundData().answer !== ans) { viewKey = ""; render(); } } };
}

async function finishRps() {
  const results = computeRpsResults(S.players, S.rps?.rounds || {}, S.state.mode);
  await db.update("", { results, state: { phase: "result", id: S.state.id } });
}

// 가위바위보 타이머: 시간이 끝나면 자동 공개
setInterval(() => {
  if (S.state.phase !== "rps") return;
  view?.tick?.();
  if (S.state.step === "pick" && db.now() > S.state.endAt + 600) revealRound();
}, 200);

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
