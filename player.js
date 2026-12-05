// 참가자 화면 (직원 휴대폰)
import { db, TEAMS, TEAM_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN, personHtml, fmt, esc, store } from "./common.js";

const app = document.getElementById("app");
let pid = store("pid");
if (!pid) { pid = "p" + Math.random().toString(36).slice(2, 10); store("pid", pid); }

const S = { state: { phase: "lobby" }, players: {}, race: {}, results: null };
let viewKey = "", editing = false;

db.listen("state", (v) => { S.state = v || { phase: "lobby" }; render(); });
db.listen("players", (v) => { S.players = v || {}; render(); });
db.listen("race", (v) => { S.race = v || {}; render(); });
db.listen("results", (v) => { S.results = v; render(); });

const me = () => S.players[pid];
const flags = () => `<div class="bunting">${Array.from({ length: 18 }, (_, i) =>
  `<i style="background:${["#E2574C", "#F2B632", "#1FA38A", "#3D7DD8", "#8E5BD0", "#fff"][i % 6]}"></i>`).join("")}</div>`;
const shell = (inner, top = true) => {
  app.innerHTML = `${flags()}${top && me() ? `<div class="top"><span>${esc(me().name)} · ${esc(TEAMS[me().team]?.name || "")}</span><span>${esc(TITLE_SUB)} 체육대회</span></div>` : ""}<div class="stage">${inner}</div>`;
};

function render() {
  const ph = S.state.phase;
  const inRace = (S.race.roster || []).includes(pid) && S.race.id === S.state.id;
  let key;
  if (!me() || editing) key = "join";
  else if (ph === "race" && inRace) key = `race:${S.state.id}`;
  else if (ph === "race") key = "watch";
  else if (ph === "result") key = `result:${S.state.id}:${S.results?.ranking ? 1 : 0}`;
  else key = `lobby:${me().name}:${me().team}`;
  if (key === viewKey) { if (key.startsWith("race:")) raceUpdate(); return; }
  viewKey = key;
  if (key === "join") joinView();
  else if (key.startsWith("race:")) raceView();
  else if (key === "watch") shell(`<div class="card"><p class="msg">경기가 진행 중이에요</p><p class="muted">이번 경기는 관전하고, 다음 경기부터 함께해요!</p></div>`);
  else if (key.startsWith("result")) resultView();
  else lobbyView();
}

// ---------- 입장 ----------
function joinView() {
  const cur = me() || {};
  let team = cur.team || "";
  shell(`<div class="titlebox"><span class="sub">${esc(TITLE_SUB)}</span><h1 class="main">${esc(TITLE_MAIN)}</h1></div>
    <div class="card">
      <div class="preview" id="pv"></div>
      <div class="field"><label for="nm">이름</label>
        <input id="nm" maxlength="8" placeholder="예) 홍길동" value="${esc(cur.name || "")}" autocomplete="off"></div>
      <div class="field" style="margin-top:12px"><label>소속 과</label>
        <div class="teams">${TEAM_KEYS.map((k) => `<button class="team-btn" data-k="${k}" style="--c:${TEAMS[k].color}">${TEAMS[k].name}</button>`).join("")}</div></div>
      <p class="err" id="err"></p>
      <button class="btn gold" id="go" style="width:100%;font-size:22px">입장하기</button>
    </div>`, false);
  const nm = document.getElementById("nm"), pv = document.getElementById("pv");
  const paint = () => {
    document.querySelectorAll(".team-btn").forEach((b) => b.classList.toggle("on", b.dataset.k === team));
    pv.innerHTML = personHtml(pid, nm.value.trim() || "이름", team || "", "idle");
  };
  document.querySelectorAll(".team-btn").forEach((b) => (b.onclick = () => { team = b.dataset.k; paint(); }));
  nm.oninput = paint;
  paint();
  document.getElementById("go").onclick = async () => {
    const name = nm.value.trim();
    const err = document.getElementById("err");
    if (!name) return (err.textContent = "이름을 입력해 주세요");
    if (!team) return (err.textContent = "소속 과를 골라 주세요");
    err.textContent = "";
    await db.set(`players/${pid}`, { name, team, joinedAt: cur.joinedAt || db.now() });
    editing = false;
    viewKey = "";
    render();
  };
}

// ---------- 대기 ----------
function lobbyView() {
  const m = me();
  shell(`<p class="big" style="font-size:44px">입장 완료!</p>
    <div class="hero">${personHtml(pid, m.name, m.team, "idle")}</div>
    <div class="card"><p class="msg">곧 경기가 시작돼요</p>
      <p class="muted">큰 화면에 내 캐릭터가 보이는지 확인하세요.<br>화면을 켠 채로 기다려 주세요.</p>
      <button class="link" id="edit">이름·소속 바꾸기</button></div>`);
  document.getElementById("edit").onclick = () => { editing = true; viewKey = ""; render(); };
}

// ---------- 100M 달리기 ----------
let taps = 0, sent = 0, flushTimer = null, finished = false, raceId = "";

function raceView() {
  if (raceId !== S.state.id) { raceId = S.state.id; taps = S.race.pos?.[pid] || 0; sent = taps; finished = false; }
  if (S.race.finish?.[pid] != null) finished = true;
  const m = me();
  shell(`<div id="cdw" style="display:none;flex-direction:column;align-items:center;gap:10px">
      <p class="msg" style="color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.4)">🏃 100M 달리기</p>
      <p class="big" id="cdn" style="font-size:120px">3</p>
      <div class="card"><p class="msg">출발하면 화면을 빠르게 연타!</p><p class="muted">한 번 누를 때마다 1m씩 달려요</p></div></div>
    <div id="runw" style="display:none;width:100%;flex:1;flex-direction:column;gap:12px">
      <div class="meter" id="mt">0m</div>
      <div class="mini"><span class="fl"></span><div class="me" id="me">${personHtml(pid, m.name, m.team, "run")}</div></div>
      <button class="pad" id="pad"><b>탭! 탭!</b><span>빠르게 연타하세요</span></button></div>
    <div id="finw" style="display:none;flex-direction:column;align-items:center;gap:12px">
      <p class="big">골인!</p><div class="hero">${personHtml(pid, m.name, m.team, "cheer")}</div>
      <div class="card"><p class="msg" id="ft"></p><p class="muted" id="fr"></p></div></div>`);
  document.getElementById("pad").addEventListener("pointerdown", (e) => { e.preventDefault(); tap(); });
  clearInterval(flushTimer);
  flushTimer = setInterval(() => {
    if (S.state.phase !== "race") return;
    raceUpdate();
    if (!finished && taps !== sent) { sent = taps; db.set(`race/pos/${pid}`, taps); }
  }, 100);
  raceUpdate();
}

function tap() {
  if (finished || S.state.phase !== "race" || db.now() < S.state.startAt) return;
  taps = Math.min(RACE_M, taps + 1);
  if (taps >= RACE_M) {
    finished = true;
    const t = Math.max(0, db.now() - S.state.startAt);
    sent = taps;
    db.update("race", { [`pos/${pid}`]: RACE_M, [`finish/${pid}`]: t });
  }
  raceUpdate();
}

function raceUpdate() {
  const cdw = document.getElementById("cdw"), runw = document.getElementById("runw"), finw = document.getElementById("finw");
  if (!cdw) return;
  const left = S.state.startAt - db.now();
  const show = (el) => [cdw, runw, finw].forEach((x) => (x.style.display = x === el ? "flex" : "none"));
  if (finished) {
    show(finw);
    const fin = S.race.finish || {};
    const mine = fin[pid];
    document.getElementById("ft").textContent = mine != null ? `기록 ${fmt(mine)}` : "기록 저장 중…";
    if (mine != null) {
      const rank = Object.values(fin).filter((t) => t < mine).length + 1;
      const n = (S.race.roster || []).length;
      document.getElementById("fr").textContent = `지금까지 ${rank}등 · 결승 통과 ${Object.keys(fin).length}/${n}명`;
    }
  } else if (left > 0) {
    show(cdw);
    document.getElementById("cdn").textContent = Math.ceil(left / 1000);
  } else {
    show(runw);
    document.getElementById("mt").textContent = `${taps}m`;
    document.getElementById("me").style.left = `${4 + (taps / RACE_M) * 86}%`;
  }
}

// ---------- 결과 ----------
function resultView() {
  const R = S.results;
  if (!R?.ranking) return shell(`<div class="card"><p class="msg">결과 집계 중…</p></div>`);
  const w = (R.winners || []).map((x) => x.name).join(", ") || "-";
  const tops = (R.teams || []).filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  const mine = R.ranking.find((r) => r.pid === pid);
  const myTeam = (R.teams || []).find((t) => t.key === me()?.team);
  const iWon = (R.winners || []).some((x) => x.pid === pid);
  shell(`<p class="big" style="font-size:40px">🏁 경기 종료</p>
    <div class="card"><p class="muted" style="margin:0">100M 달리기 결과</p>
      <p class="msg" style="font-size:26px;margin:8px 0">🥇 1등 ${esc(w)}</p>
      <p class="msg" style="font-size:26px;margin:8px 0">🏆 우승과 ${esc(tops)}</p></div>
    <div class="hero">${personHtml(pid, me()?.name || "", me()?.team || "", iWon ? "cheer" : "idle")}</div>
    <div class="card">${mine ? `<p class="msg">내 기록 ${mine.t != null ? `${fmt(mine.t)} · ${mine.rank}등` : "미완주"}</p>` : `<p class="msg">이번 경기는 관전했어요</p>`}
      ${myTeam ? `<p class="muted">${esc(myTeam.name)} ${myTeam.rank}위 · 합계 ${fmt(myTeam.sum)}</p>` : ""}</div>`);
}
