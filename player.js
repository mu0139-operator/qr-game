// 참가자 화면 (직원 휴대폰)
import {
  db, TEAMS, TEAM_KEYS, ROLES, ROLE_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN, HANDS, HAND_KEYS, beats, RPS_ROUNDS, infoOf,
  personHtml, fmt, esc, store
} from "./common.js";

const app = document.getElementById("app");
let pid = store("pid");
if (!pid) { pid = "p" + Math.random().toString(36).slice(2, 10); store("pid", pid); }

const S = { state: { phase: "lobby" }, players: {}, race: {}, rps: {}, results: null };
let viewKey = "", editing = false;

db.listen("state", (v) => { S.state = v || { phase: "lobby" }; render(); });
db.listen("players", (v) => { S.players = v || {}; render(); });
db.listen("race", (v) => { S.race = v || {}; render(); });
db.listen("rps", (v) => { S.rps = v || {}; render(); });
db.listen("results", (v) => { S.results = v; render(); });

const me = () => S.players[pid];
const shell = (inner, top = true) => {
  app.innerHTML = `${top && me() ? `<div class="top"><span>${ROLES[me().team] ? "👑 " : ""}${esc(me().name)} · ${esc(infoOf(me().team)?.name || "")}</span><span>${esc(TITLE_SUB)} 체육대회</span></div>` : ""}<div class="stage">${inner}</div>`;
};

function render() {
  const ph = S.state.phase;
  const inRace = (S.race.roster || []).includes(pid) && S.race.id === S.state.id;
  let key;
  if (!me() || editing) key = "join";
  else if (ph === "race" && inRace) key = `race:${S.state.id}`;
  else if (ph === "race") key = "watch";
  else if (ph === "rps") key = `rps:${S.state.id}:${S.state.round}:${S.state.step}:${S.state.step === "reveal" ? S.rps?.rounds?.[`r${S.state.round}`]?.answer || "" : ""}`;
  else if (ph === "result") key = `result:${S.state.id}:${S.results?.ranking ? 1 : 0}`;
  else key = `lobby:${me().name}:${me().team}`;
  if (key === viewKey) { if (key.startsWith("race:")) raceUpdate(); if (key.startsWith("rps:")) rpsUpdate?.(); return; }
  viewKey = key;
  if (key === "join") joinView();
  else if (key.startsWith("race:")) raceView();
  else if (key === "watch") shell(`<div class="card pxbox"><p class="msg">경기가 진행 중이에요</p><p class="muted">이번 경기는 관전하고, 다음 경기부터 함께해요!</p></div>`);
  else if (key.startsWith("rps:")) rpsView();
  else if (key.startsWith("result")) resultView();
  else lobbyView();
}

// ---------- 입장 ----------
function joinView() {
  const cur = me() || {};
  let team = cur.team || "";
  shell(`<div class="titlebox"><span class="sub">${esc(TITLE_SUB)}</span><h1 class="main pxtext">${esc(TITLE_MAIN)}</h1></div>
    <div class="card pxbox">
      <div class="preview" id="pv"></div>
      <div class="field"><label for="nm">이름</label>
        <input id="nm" maxlength="8" placeholder="예) 홍길동" value="${esc(cur.name || "")}" autocomplete="off"></div>
      <div class="field" style="margin-top:12px"><label>소속 과</label>
        <div class="teams">${TEAM_KEYS.map((k) => `<button class="team-btn" data-k="${k}" style="--c:${TEAMS[k].color}">${TEAMS[k].name}</button>`).join("")}</div></div>
      <div class="field" style="margin-top:12px"><label>특별 역할 <span class="muted" style="font-size:12px">(해당하시는 분만)</span></label>
        <div class="teams roles">${ROLE_KEYS.map((k) => `<button class="team-btn" data-k="${k}" style="--c:${ROLES[k].color}">👑 ${ROLES[k].name}</button>`).join("")}</div></div>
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
    const taken = ROLES[team] && Object.entries(S.players).some(([id, p]) => id !== pid && p.team === team);
    if (taken) return (err.textContent = `${ROLES[team].name}은 이미 입장해 계세요`);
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
  shell(`<p class="big pxtext" style="font-size:44px">입장 완료!</p>
    <div class="hero">${personHtml(pid, m.name, m.team, "idle")}</div>
    <div class="card pxbox"><p class="msg">곧 경기가 시작돼요</p>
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
      <p class="msg pxtext">🏃 100M 달리기</p>
      <p class="big pxtext" id="cdn" style="font-size:120px">3</p>
      <div class="card pxbox"><p class="msg">출발하면 화면을 빠르게 연타!</p><p class="muted">한 번 누를 때마다 1m씩 달려요</p></div></div>
    <div id="runw" style="display:none;width:100%;flex:1;flex-direction:column;gap:12px">
      <div class="meter pxtext" id="mt">0m</div>
      <div class="mini"><span class="fl"></span><div class="me" id="me">${personHtml(pid, m.name, m.team, "run")}</div></div>
      <button class="pad" id="pad"><b>탭! 탭!</b><span>빠르게 연타하세요</span></button></div>
    <div id="finw" style="display:none;flex-direction:column;align-items:center;gap:12px">
      <p class="big pxtext">골인!</p><div class="hero">${personHtml(pid, m.name, m.team, "cheer")}</div>
      <div class="card pxbox"><p class="msg" id="ft"></p><p class="muted" id="fr"></p></div></div>`);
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

// ---------- 가위바위보 ----------
let rpsUpdate = null;
function rpsView() {
  const st = S.state, n = st.round, role = ROLES[st.mode], my = me();
  clearInterval(rpsTimer);
  if (!my || !role) return;
  const rd = () => S.rps?.rounds?.[`r${n}`] || {};
  const isAnswerer = my.team === st.mode;
  const isStaff = !!TEAMS[my.team];
  rpsUpdate = null;
  if (st.step === "pick") {
    if (!isAnswerer && !isStaff) {
      return shell(`<p class="msg pxtext">✊ ${esc(role.name)}을 이겨라</p><div class="card pxbox"><p class="msg">ROUND ${n} 진행 중</p><p class="muted">이 게임은 관전해 주세요</p></div>`);
    }
    const path = isAnswerer ? `rps/rounds/r${n}/answer` : `rps/rounds/r${n}/picks/${pid}`;
    const mine = () => (isAnswerer ? rd().answer : rd().picks?.[pid]);
    shell(`<p class="msg pxtext">✊ ${esc(role.name)}을 이겨라 · ROUND ${n}/${RPS_ROUNDS}</p>
      <p class="big pxtext" id="tm" style="font-size:72px"></p>
      <div class="card pxbox"><p class="msg">${isAnswerer ? `${esc(role.name)}, 낼 손을 골라 주세요` : `${esc(role.name)}을 이기면 <b style="color:var(--red)">${n}점</b>!`}</p>
        <p class="muted" id="hint">${isAnswerer ? "직원들에게는 비밀이에요" : "시간 안에 바꿀 수 있어요"}</p></div>
      <div class="hands">${HAND_KEYS.map((h) => `<button class="hand-btn" data-h="${h}"><span>${HANDS[h].icon}</span>${HANDS[h].name}</button>`).join("")}</div>`);
    const paint = () => {
      const tm = document.getElementById("tm");
      if (!tm) return;
      document.querySelectorAll(".hand-btn").forEach((b) => b.classList.toggle("on", b.dataset.h === mine()));
      const t = Math.max(0, Math.ceil((st.endAt - db.now()) / 1000));
      tm.textContent = t;
      if (HANDS[mine()]) document.getElementById("hint").textContent = `${HANDS[mine()].name}을(를) 냈어요 · 바꾸려면 다시 누르세요`;
    };
    document.querySelectorAll(".hand-btn").forEach((b) => (b.onclick = () => {
      if (db.now() > st.endAt) return;
      db.set(path, b.dataset.h);
    }));
    rpsUpdate = paint;
    clearInterval(rpsTimer);
    rpsTimer = setInterval(() => { if (viewKey.startsWith("rps:")) paint(); else clearInterval(rpsTimer); }, 250);
    paint();
  } else {
    const ans = rd().answer, pick = rd().picks?.[pid];
    const total = (() => { let t = 0; for (let k = 1; k <= n; k++) { const r = S.rps?.rounds?.[`r${k}`]; if (r?.answer && beats(r.picks?.[pid], r.answer)) t += k; } return t; })();
    let msg, cls = "idle";
    if (isAnswerer) msg = `${HANDS[ans]?.icon || ""} ${HANDS[ans]?.name || ""}을(를) 내셨어요`;
    else if (!isStaff) msg = `${esc(role.name)}: ${HANDS[ans]?.icon || "?"} ${HANDS[ans]?.name || ""}`;
    else if (!pick) msg = "이번 라운드는 안 냈어요";
    else if (beats(pick, ans)) { msg = `이겼어요! +${n}점`; cls = "cheer"; }
    else if (beats(ans, pick)) msg = "졌어요…";
    else msg = "비겼어요";
    shell(`<p class="msg pxtext">ROUND ${n} 결과</p>
      <div class="vs pxbox"><div><div class="muted">${esc(role.name)}</div><div class="hand-big">${HANDS[ans]?.icon || "?"}</div></div>
        ${isStaff ? `<div class="vs-x">VS</div><div><div class="muted">나</div><div class="hand-big">${HANDS[pick]?.icon || "—"}</div></div>` : ""}</div>
      <div class="hero">${personHtml(pid, my.name, my.team, cls)}</div>
      <div class="card pxbox"><p class="msg">${msg}</p>${isStaff ? `<p class="muted">지금까지 ${total}점 · 다음 라운드를 기다려 주세요</p>` : ""}</div>`);
  }
}
let rpsTimer = null;

// ---------- 결과 ----------
function resultView() {
  const R = S.results;
  if (!R?.ranking) return shell(`<div class="card pxbox"><p class="msg">결과 집계 중…</p></div>`);
  if (R.kind !== "race") return teamResultView(R);
  const wl = R.winners || [];
  const w = (wl.length > 3 ? `${wl.slice(0, 3).map((x) => x.name).join(", ")} 외 ${wl.length - 3}명` : wl.map((x) => x.name).join(", ")) || "-";
  const tops = (R.teams || []).filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  const mine = R.ranking.find((r) => r.pid === pid);
  const myTeam = (R.teams || []).find((t) => t.key === me()?.team);
  const iWon = wl.some((x) => x.pid === pid);
  const myRec = !mine ? "" : mine.t != null ? `내 기록 ${fmt(mine.t)} · ${mine.rank}등` : "미완주";
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">100M 달리기 결과</p>
      <p class="msg" style="font-size:24px;margin:8px 0">🥇 1등 ${esc(w)}</p>
      <p class="msg" style="font-size:24px;margin:8px 0">🏆 우승과 ${esc(tops)}</p></div>
    <div class="hero">${personHtml(pid, me()?.name || "", me()?.team || "", iWon ? "cheer" : "idle")}</div>
    <div class="card pxbox">${mine ? `<p class="msg">${myRec}</p>` : `<p class="msg">수고하셨어요!</p>`}
      ${myTeam ? `<p class="muted">${esc(myTeam.name)} ${myTeam.rank}위 · 평균 ${fmt(myTeam.avg)}</p>` : ""}</div>`);
}

// 단체전 결과: 1·2·3위 과만 보여 줌
function teamResultView(R) {
  const title = R.kind === "rps" ? `${ROLES[R.mode]?.name || ""}을 이겨라` : "";
  const myKey = me()?.team;
  const mineWon = (R.teams || []).some((t) => t.key === myKey && t.rank === 1);
  const medal = ["", "🥇", "🥈", "🥉"];
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">${esc(title)} 결과 · 단체전</p>
      ${(R.teams || []).slice(0, 3).map((t) => `<p class="msg team-row ${t.key === myKey ? "mine" : ""}" style="--c:${TEAMS[t.key].color}">${medal[t.rank] || ""} ${t.rank}위 ${esc(t.name)}</p>`).join("")}</div>
    <div class="hero">${personHtml(pid, me()?.name || "", myKey || "", mineWon ? "cheer" : "idle")}</div>
    ${TEAMS[myKey] ? `<div class="card pxbox"><p class="msg">${mineWon ? "우리 과 우승! 🎉" : "수고하셨어요!"}</p></div>` : ""}`);
}
