// 참가자 화면 (직원 휴대폰)
import {
  db, TEAMS, TEAM_KEYS, ROLES, ROLE_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN,
  GAMES, NUNCHI_QS, NUNCHI_PTS, SEC10, gameTitle, answerersOf, optionsOf, scoreChoice, sec10RoundPts,
  beats, infoOf, personHtml, cupHtml, fmt, esc, store, computeOverall, titleHtml, HANDS, HAND_KEYS,
  ROLE_LABEL, TEAM_WORD, rolePtsText, SOLO, staffPodium, computeOverallSolo,
  TITLE_FULL, SEC10_FIXED, RANK_PTS, FINAL, PRELIM, qualifiers
,
  MOLE, MOLE_PTS, moleSchedule, MOLE_SVG, GOLD_SVG, BOMB_SVG, howtoOf, howtoHtml,
  SLED, sledCourse, spriteCanvas, drawSledObj, drawSled,
  BALLOON, balloonScore, BALLOON_SVG, TUG, TUG_SIDES
, GENDER, setGenders
} from "./common.js?v=2612261139";
const raceName = () => S.race.title || "100M 달리기";
import { sfx } from "./sound.js?v=2612261139";
import { reloadIfOutdated } from "./common.js?v=2612261139";

const app = document.getElementById("app");
let pid = store("pid");
if (!pid) { pid = "p" + Math.random().toString(36).slice(2, 10); store("pid", pid); }

const S = { state: { phase: "lobby" }, players: {}, race: {}, game: {}, results: null, history: {} };
let viewKey = "", editing = false, tickFn = null, upd = null, resultSoundTimer = null;

db.listen("state", (v) => {
  S.state = v || { phase: "lobby" };
  if (S.state.phase !== "race") stopFlush();
  render();
});
db.listen("meta/ver", (v) => reloadIfOutdated(v));
db.listen("tug/pos", (v) => { S.tugPos = v || 0; });   // 줄다리기 밧줄 위치 (진행 화면이 0.25초마다 알려 줘요)   // 진행 화면이 더 새 버전이면 자동 새로 고침
db.listen("players", (v) => { S.players = v || {}; setGenders(S.players); render(); });
// 다른 사람들의 위치(race/pos)는 받지 않아요. 60명이 동시에 달려도 폰이 버벅이지 않게
// 출발 정보(id·참가자 명단)와 골인 기록만 받아요.
db.listen("race/id", (v) => { S.race = { ...S.race, id: v }; render(); });
db.listen("race/roster", (v) => { S.race = { ...S.race, roster: v || [] }; render(); });
db.listen("race/finish", (v) => { S.race = { ...S.race, finish: v || {} }; render(); });
db.listen("race/mode", (v) => { S.race = { ...S.race, mode: v || "tap" }; render(); });
db.listen("race/title", (v) => { S.race = { ...S.race, title: v || "" }; render(); });
db.listen("race/kind", (v) => { S.race = { ...S.race, kind: v || "all" }; render(); });
db.listen("race/goal", (v) => { S.race = { ...S.race, goal: v || RACE_M }; upd?.(); });
db.listen("game", (v) => { S.game = v || {}; render(); });
db.listen("results", (v) => { S.results = v; render(); });
db.listen("history", (v) => { S.history = v || {}; render(); });
setInterval(() => tickFn?.(), 100);

const me = () => S.players?.[pid] || null;
const roleName = (r) => ROLES[r]?.name || "";
const shell = (inner, top = true) => {
  const m = me();
  app.innerHTML = `${top && m ? `<div class="top"><span>${ROLES[m.team] ? "👑 " : ""}${esc(m.name)} · ${esc(infoOf(m.team)?.name || "")}</span><span>${esc(TITLE_SUB ? `${TITLE_SUB} ${SOLO ? "송년회" : "체육대회"}` : TITLE_FULL)}</span></div>` : ""}<div class="stage">${inner}</div>`;
};
const $ = (id) => document.getElementById(id);
const R_ = (n = S.state.round) => S.game?.rounds?.[`r${n}`] || {};
const clearResultSound = () => {
  if (resultSoundTimer) { clearTimeout(resultSoundTimer); resultSoundTimer = null; }
};

function render() {
  if (!["lobby", "howto", "race", "game", "result", "overall"].includes(S.state.phase)) S.state = { ...S.state, phase: "lobby" };
  const st = S.state, ph = st.phase;
  const m = me();
  const inRace = (S.race.roster || []).includes(pid) && S.race.id === st.id;
  const ansKey = R_().ans ? Object.values(R_().ans).join(",") : "";
  const tgtKey = R_().target ? Object.values(R_().target).join(",") : "";
  const aliveCnt = Object.keys(S.game?.alive || {}).length;
  const histCnt = Object.keys(S.history || {}).length;
  let key;
  if (!m || editing) key = "join";
  else if (ph === "howto") key = st.key ? `howto:${st.key}` : "wait";
  else if (ph === "race" && inRace) key = `race:${st.id}:${S.race.mode || ""}`;
  else if (ph === "race") key = "watch";
  else if (ph === "game" && S.game.id === st.id && GAMES[st.game]) key = `game:${st.id}:${st.round}:${st.step}:${st.step === "reveal" ? `${ansKey}|${tgtKey}|${R_().cpu || ""}|${aliveCnt}` : ""}`;
  else if (ph === "game") key = "wait";
  else if (ph === "overall") key = `overall:${st.id}:${histCnt}`;
  else if (ph === "result") key = `result:${st.id}:${S.results?.kind || ""}:${S.results?.ranking ? 1 : 0}`;
  else key = `lobby:${m.name}:${m.team}`;
  if (!key.startsWith("race:")) stopFlush();
  if (key === viewKey) { upd?.(); return; }
  viewKey = key;
  tickFn = null; upd = null;
  clearResultSound();
  if (key === "join") joinView();
  else if (key.startsWith("race:")) raceView();
  else if (key === "watch") shell(S.race.kind === "final" || S.race.kind === "heat"
    ? `<p class="big pxtext" style="font-size:40px">📣 ${S.race.kind === "final" ? "결승전!" : "응원 타임!"}</p><div class="card pxbox"><p class="msg">${esc(raceName())}</p><p class="muted">${S.race.kind === "final" ? "예선을 통과한 선수들이 달리고 있어요." : "이번 경기는 다른 과 차례예요."}<br>큰 화면을 보며 힘껏 응원해 주세요!</p></div><div class="hero">${personHtml(pid, m.name, m.team, "cheer")}</div>`
    : `<div class="card pxbox"><p class="msg">경기가 진행 중이에요</p><p class="muted">이번 경기는 관전하고, 다음 경기부터 함께해요!</p></div>`);
  else if (key.startsWith("howto:")) howtoPhone();
  else if (key === "wait") shell(`<div class="card pxbox"><p class="msg">불러오는 중…</p></div>`);
  else if (key.startsWith("game:")) gameView();
  else if (key.startsWith("result")) resultView();
  else if (key.startsWith("overall")) overallView();
  else lobbyView();
}



// ---------- 게임 방법 안내 ----------
function howtoPhone() {
  const k = S.state.key, h = howtoOf(k), m = me();
  if (!h) return shell(`<div class="card pxbox"><p class="msg">곧 게임이 시작돼요!</p></div>`);
  shell(`<p class="big pxtext" style="font-size:34px;margin:4px 0">${h.icon} ${esc(h.title)}</p>
    ${howtoHtml(k, { phone: true })}
    <p class="muted" style="margin-top:10px;color:#fff;text-shadow:2px 2px 0 #1D2433">진행자가 시작하면 바로 화면이 바뀌어요 · 휴대폰을 켜 두세요!</p>`);
  sfx.pick?.();
}

// ---------- 입장 ----------

function joinView() {
  const cur = me() || {};
  const onlyTeam = TEAM_KEYS.length === 1 && !ROLE_KEYS.length ? TEAM_KEYS[0] : "";   // 고를 게 하나뿐이면 소속 선택 생략
  let team = cur.team || onlyTeam;
  let gender = cur.g || "";
  shell(`<div class="titlebox">${titleHtml()}</div>
    <div class="card pxbox">
      <div class="preview" id="pv"></div>
      <div class="field"><label for="nm">이름</label>
        <input id="nm" maxlength="8" placeholder="예) 홍길동" value="${esc(cur.name || "")}" autocomplete="off"></div>
      ${GENDER ? `<div class="field" style="margin-top:12px"><label>캐릭터</label>
        <div class="teams"><button class="team-btn gd" data-g="m" style="--c:#3D7DD8">🙋‍♂️ 남자</button><button class="team-btn gd" data-g="f" style="--c:#E2574C">🙋‍♀️ 여자</button></div></div>` : ""}
      ${onlyTeam ? "" : `<div class="field" style="margin-top:12px"><label>소속 ${TEAM_WORD}</label>
        <div class="teams">${TEAM_KEYS.map((k) => `<button class="team-btn" data-k="${k}" style="--c:${TEAMS[k].color}">${TEAMS[k].name}</button>`).join("")}</div></div>`}
      ${ROLE_KEYS.length ? `<div class="field" style="margin-top:12px"><label>특별 역할 <span class="muted" style="font-size:12px">(해당하시는 분만)</span></label>
        <div class="teams roles">${ROLE_KEYS.map((k) => `<button class="team-btn" data-k="${k}" style="--c:${ROLES[k].color}">👑 ${ROLES[k].name}</button>`).join("")}</div></div>` : ""}
      <p class="err" id="err"></p>
      <button class="btn gold" id="go" style="width:100%;font-size:22px">입장하기</button>
    </div>`, false);
  const nm = $("nm"), pv = $("pv");
  const paint = () => {
    document.querySelectorAll(".team-btn[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === team));
    document.querySelectorAll(".team-btn.gd").forEach((b) => b.classList.toggle("on", b.dataset.g === gender));
    setGenders({ [pid]: { g: gender } });
    pv.innerHTML = personHtml(pid, nm.value.trim() || "이름", team || "", "idle");
  };
  document.querySelectorAll(".team-btn[data-k]").forEach((b) => (b.onclick = () => { team = b.dataset.k; sfx.click(); paint(); }));
  document.querySelectorAll(".team-btn.gd").forEach((b) => (b.onclick = () => { gender = b.dataset.g; sfx.click(); paint(); }));
  nm.oninput = paint;
  paint();
  $("go").onclick = async () => {
    const name = nm.value.trim();
    const err = $("err");
    if (!name) return (err.textContent = "이름을 입력해 주세요");
    if (!team) return (err.textContent = `소속 ${TEAM_WORD}을 골라 주세요`);
    if (GENDER && !gender) return (err.textContent = "남자·여자 캐릭터를 골라 주세요");
    const taken = ROLES[team] && Object.entries(S.players || {}).some(([id, p]) => id !== pid && p.team === team);
    if (taken) return (err.textContent = `${ROLES[team].name}은 이미 입장해 계세요`); err.textContent = ""; sfx.join(); await db.set(`players/${pid}`, { name, team, ...(GENDER ? { g: gender } : {}), joinedAt: cur.joinedAt || db.now() });
    editing = false;
    viewKey = "";
    render();
  };
}



// ---------- 대기 ----------

function lobbyView() {
  const m = me();
  if (!m) return;
  shell(`<p class="big pxtext" style="font-size:44px">입장 완료!</p>
    <div class="hero">${personHtml(pid, m.name, m.team, "idle")}</div>
    <div class="card pxbox"><p class="msg">곧 경기가 시작돼요</p>
      <p class="muted">큰 화면에 내 캐릭터가 보이는지 확인하세요.<br>화면을 켠 채로 기다려 주세요.<br>🔊 소리를 켜 두면 더 재밌어요!</p>
      <button class="link" id="edit">이름·소속 바꾸기</button></div>`);
  $("edit").onclick = () => { editing = true; viewKey = ""; render(); };
}

// 3·2·1 카운트다운 숫자가 바뀔 때마다 삑 소리
let lastCd = null;
function cdSound(left) {
  const v = left > 0 ? Math.ceil(left / 1000) : left > -800 ? "go" : "";
  if (v === lastCd) return;
  lastCd = v;
  if (typeof v === "number") sfx.beep(); else if (v === "go") sfx.go();
}



// ---------- 100M 달리기 ----------

let taps = 0, sent = 0, flushTimer = null, finished = false, finishSaved = false, raceId = "";
function stopFlush() {
  if (flushTimer) { clearInterval(flushTimer); flushTimer = null; }
}

// 100M = goal 번 (기본 100번 터치, 결승은 더 많이). 흔들기 모드는 휴대폰을 흔든 횟수로 달려요
const goal = () => S.race.goal || RACE_M;
let motionOn = false, lastShake = 0, prevMag = null;
function onMotion(e) {
  const a = e.acceleration?.x != null ? e.acceleration : null;
  const g = e.accelerationIncludingGravity;
  let mag;
  if (a) mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
  else if (g) mag = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.8);
  else return;
  const now = performance.now();
  // 세게 흔든 순간 한 번 = 한 걸음 (너무 촘촘한 떨림은 무시)
  if (mag > 13 && (prevMag == null || prevMag <= 13 || now - lastShake > 260) && now - lastShake > 130) { lastShake = now; step(); }
  prevMag = mag;
}
async function enableMotion() {
  try {
    if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
      const r = await DeviceMotionEvent.requestPermission();   // 아이폰: 버튼을 눌러야 허용 창이 떠요
      if (r !== "granted") throw new Error("denied");
    }
    if (!motionOn) { window.addEventListener("devicemotion", onMotion); motionOn = true; }
    raceUpdate();
    return true;
  } catch (e) {
    const w = $("mw"); if (w) w.innerHTML = `<p class="msg">센서를 켜지 못했어요</p><p class="muted">설정에서 동작 및 방향 접근을 허용한 뒤 다시 눌러 주세요</p>`;
    return false;
  }
}
function stopMotion() { if (motionOn) { window.removeEventListener("devicemotion", onMotion); motionOn = false; } }
window.__shake = () => step();   // 테스트용

function raceView() {
  const m = me();
  if (!m) return;
  if (raceId !== S.state.id) {
    raceId = S.state.id;
    taps = 0;
    lastSide = ""; lastStepAt = 0;
    // 화면을 새로 고친 경우 내 위치만 한 번 불러와서 이어 달리기
    db.get(`race/pos/${pid}`).then((v) => { if (typeof v === "number" && v > taps && !finished) { taps = v; sent = v; raceUpdate(); } });
    sent = taps;
    finished = false;
    finishSaved = false;
  }
  if (S.race.finish?.[pid] != null) { finished = true; finishSaved = true; }
  const shake = S.race.mode === "shake";
  const needPerm = shake && typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function";
  shell(`<div id="cdw" style="display:none;flex-direction:column;align-items:center;gap:10px">
      <p class="msg pxtext">${shake ? "📳" : "🏃"} ${esc(raceName())}</p>
      <p class="big pxtext" id="cdn" style="font-size:120px">3</p>
      <div class="card pxbox" id="mw">${shake
        ? `<p class="msg">출발하면 휴대폰을 힘껏 흔들어요!</p><p class="muted">한 번 흔들 때마다 앞으로 달려요 · 휴대폰을 꽉 쥐세요!</p>
           ${needPerm ? `<button class="btn gold" id="perm" style="margin-top:10px">📳 흔들기 센서 켜기</button>` : ""}`
        : `<p class="msg">출발하면 왼발·오른발을 번갈아 빠르게!</p><p class="muted">같은 쪽을 연달아 누르면 안 나가요 · ${goal() > RACE_M ? `${goal()}걸음이면 100m. 끝까지 힘내요!` : "한 걸음에 1m씩 달려요"}</p>`}</div></div>
    <div id="runw" style="display:none;width:100%;flex:1;flex-direction:column;gap:12px">
      <div class="meter pxtext" id="mt">0m</div>
      <div class="mini"><span class="fl"></span><div class="me" id="me">${personHtml(pid, m.name, m.team, "run")}</div></div>
      ${shake
        ? `<div class="pad shake" id="pad"><b>📳 흔들어!</b><span id="sh">휴대폰을 위아래로 힘껏!</span></div>`
        : `<div class="pads"><button class="pad lr" id="padL"><b>👟</b><span>왼발</span></button><button class="pad lr" id="padR"><b>👟</b><span>오른발</span></button></div>
           <p class="muted" id="lrh" style="text-align:center;margin:0">번갈아 눌러요!</p>`}</div>
    <div id="finw" style="display:none;flex-direction:column;align-items:center;gap:12px">
      <p class="big pxtext">골인!</p><div class="hero">${personHtml(pid, m.name, m.team, "cheer")}</div>
      <div class="card pxbox"><p class="msg" id="ft"></p><p class="muted" id="fr"></p></div></div>`);
  if (shake) {
    $("perm")?.addEventListener("click", async () => { if (await enableMotion()) { $("perm").textContent = "✅ 센서 켜짐 · 출발을 기다려요"; $("perm").disabled = true; } });
    if (!needPerm) enableMotion();
    $("pad")?.addEventListener("click", () => { if (!motionOn) enableMotion(); });   // 센서를 못 켰으면 흔들기 판을 눌러 켜기
  } else {
    stopMotion();
    $("padL")?.addEventListener("pointerdown", (e) => { e.preventDefault(); stepLR("L"); });
    $("padR")?.addEventListener("pointerdown", (e) => { e.preventDefault(); stepLR("R"); });
    markLR();
  }
  stopFlush();
  flushTimer = setInterval(() => {
    if (S.state.phase !== "race" || S.state.id !== raceId) { stopFlush(); stopMotion(); return; }
    if (finished && !finishSaved && S.race.finish?.[pid] == null) {
      const t = Math.max(0, db.now() - (S.state.startAt || 0));
      finishSaved = true;
      db.update("race", { [`pos/${pid}`]: goal(), [`finish/${pid}`]: t });
    } else if (!finished && taps !== sent) {
      sent = taps;
      db.set(`race/pos/${pid}`, taps);
    }
  }, 200);
  tickFn = raceUpdate;
  upd = raceUpdate;
  raceUpdate();
}

// 터치 달리기: 왼발·오른발을 번갈아 눌러야 한 걸음 (여러 손가락으로 한 버튼 두드리기 방지)
// + 사람이 낼 수 없는 속도(1초에 15걸음 넘게)는 무시
let lastSide = "", lastStepAt = 0;
function markLR() {
  $("padL")?.classList.toggle("next", lastSide !== "L");
  $("padR")?.classList.toggle("next", lastSide !== "R");
}
function stepLR(side) {
  const now = performance.now();
  if (side === lastSide) {   // 같은 쪽 연타는 무효
    const h = $("lrh"); if (h) { h.textContent = "⚠️ 반대쪽을 눌러요!"; h.style.color = "#E2574C"; }
    return;
  }
  if (now - lastStepAt < 66) return;
  lastSide = side; lastStepAt = now;
  const h = $("lrh"); if (h && h.style.color) { h.textContent = "번갈아 눌러요!"; h.style.color = ""; }
  step();
  markLR();
}

// 한 걸음 (터치 한 번 또는 흔들기 한 번)
function step() {
  if (finished || S.state.phase !== "race" || db.now() < (S.state.startAt || 0)) return;
  taps = Math.min(goal(), taps + 1);
  sfx.tap();
  if (S.race.mode === "shake" && navigator.vibrate) navigator.vibrate(12);
  if (taps >= goal()) {
    finished = true;
    finishSaved = true;
    stopMotion();
    const t = Math.max(0, db.now() - (S.state.startAt || 0));
    sent = taps;
    sfx.goal();
    db.update("race", { [`pos/${pid}`]: goal(), [`finish/${pid}`]: t });
  }
  raceUpdate();
}

function raceUpdate() {
  const cdw = $("cdw"), runw = $("runw"), finw = $("finw");
  if (!cdw) return;
  const left = (S.state.startAt || 0) - db.now();
  cdSound(left);
  const show = (el) => [cdw, runw, finw].forEach((x) => (x.style.display = x === el ? "flex" : "none"));
  if (finished || S.race.finish?.[pid] != null) {
    finished = true;
    show(finw);
    const fin = S.race.finish || {};
    const mine = fin[pid];
    if ($("ft")) $("ft").textContent = mine != null ? `기록 ${fmt(mine)}` : "기록 저장 중…";
    if (mine != null && $("fr")) {
      const rank = Object.values(fin).filter((t) => t < mine).length + 1;
      $("fr").textContent = `지금까지 ${rank}등 · 결승 통과 ${Object.keys(fin).length}/${(S.race.roster || []).length}명`;
    }
  } else if (left > 0) {
    show(cdw);
    if ($("cdn")) $("cdn").textContent = Math.ceil(left / 1000);
  } else {
    show(runw);
    const meters = Math.floor((taps / goal()) * 100);
    if ($("mt")) $("mt").textContent = `${meters}m`;
    if ($("me")) $("me").style.left = `${4 + (taps / goal()) * 86}%`;
    if ($("sh") && S.race.mode === "shake") $("sh").textContent = motionOn ? `${taps} / ${goal()}번 흔들었어요` : "센서가 꺼져 있어요 · 여기를 눌러 켜 주세요";
  }
}

// ---------- 두더지 잡기 ----------
// 모두 같은 seed로 같은 두더지를 봐요. 내 점수만 mole/score/<pid>에 0.3초마다 올려요
let moleState = null, moleTimer = null;
function moleView() {
  const st = S.state, m = me();
  if (st.step !== "run") {
    return shell(`<p class="big pxtext" style="font-size:40px">🔨 두더지 잡기</p>
      <div class="card pxbox"><div style="display:flex;gap:14px;justify-content:center">${MOLE_SVG}${GOLD_SVG}${BOMB_SVG}</div>
        <p class="msg">${MOLE.sec}초 동안 튀어나오는 두더지를 톡!</p>
        <p class="muted">두더지 +${MOLE_PTS.mole} · 황금 두더지 +${MOLE_PTS.gold} · 폭탄 ${MOLE_PTS.bomb}<br>곧 시작해요. 화면을 보고 기다려 주세요!</p></div>`);
  }
  if (!moleState || moleState.id !== st.id || moleState.seed !== st.seed) {
    moleState = { id: st.id, seed: st.seed, score: 0, sent: null, hit: new Set(), pops: moleSchedule(st.seed) };
    db.get(`mole/score/${pid}`).then((v) => { if (typeof v === "number" && moleState.sent == null) { moleState.score = v; moleState.sent = v; } });
  }
  const ms = moleState;
  const byHole = Array.from({ length: MOLE.holes }, () => []);
  ms.pops.forEach((p) => byHole[p.h].push(p));
  const svg = { mole: MOLE_SVG, gold: GOLD_SVG, bomb: BOMB_SVG };
  shell(`<div class="mole-top"><span class="pxtext" id="msc">0점</span><span class="pxtext" id="mtm"></span></div>
    <div class="mole-grid" id="mg">${byHole.map((_, h) => `<div class="hole" data-h="${h}"><div class="mol"></div><i class="pop"></i></div>`).join("")}</div>
    <div class="mole-cd pxtext" id="mcd"></div>
    <div class="card pxbox" id="mend" style="display:none"><p class="msg" id="mendt"></p><p class="muted">결과 발표를 기다려 주세요!</p></div>`);
  const holes = [...document.querySelectorAll("#mg .hole")];
  const shown = new Array(MOLE.holes).fill(-1);
  const active = (h, el) => byHole[h].find((x) => el >= x.t && el < x.t + x.d);
  holes.forEach((hd, h) => hd.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const el = db.now() - st.startAt;
    if (el < 0 || el > MOLE.sec * 1000) return;
    const p = active(h, el);
    if (!p || ms.hit.has(p.i)) return;
    ms.hit.add(p.i);
    const pts = MOLE_PTS[p.type];
    ms.score += pts;
    hd.classList.add("bonk");
    const f = hd.querySelector(".pop"); f.textContent = pts > 0 ? `+${pts}` : `${pts}`; f.className = `pop show ${pts > 0 ? "" : "neg"}`;
    setTimeout(() => (f.className = "pop"), 450);
    if (p.type === "bomb") { sfx.lose(); navigator.vibrate?.(120); } else if (p.type === "gold") { sfx.join(); navigator.vibrate?.(20); } else { sfx.pick(); navigator.vibrate?.(15); }
    $("msc").textContent = `${ms.score}점`;
  }));
  const loop = () => {
    if (!document.body.contains(holes[0]) || S.state.id !== ms.id) { clearInterval(moleTimer); moleTimer = null; return; }
    const el = db.now() - st.startAt, total = MOLE.sec * 1000;
    const cd = $("mcd");
    cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 600 ? "시작!" : "";
    cd.style.display = cd.textContent ? "" : "none";
    if (el < 0) cdSound(-el);
    $("mtm").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((total - el) / 1000))}초`;
    $("msc").textContent = `${ms.score}점`;
    holes.forEach((hd, h) => {
      const p = el >= 0 && el < total ? active(h, el) : null;
      const i = p ? p.i : -1;
      if (i === shown[h]) return;
      shown[h] = i;
      hd.className = `hole ${p ? `up ${p.type}` : ""}`;
      hd.querySelector(".mol").innerHTML = p ? svg[p.type] : "";
    });
    if (el >= total) {
      $("mg").style.opacity = ".45";
      $("mend").style.display = "";
      $("mendt").textContent = `끝! 내 점수 ${ms.score}점`;
    }
  };
  clearInterval(moleTimer);
  moleTimer = setInterval(() => {   // 화면 다시 그리기 + 내 점수 올리기 (race용 flushTimer와 따로)
    loop();
    if (ms.score !== ms.sent && S.state.id === ms.id) { ms.sent = ms.score; db.set(`mole/score/${pid}`, ms.score); }
  }, 50);
  loop();
}

// ---------- 눈썰매 레이스 ----------
// 같은 seed = 같은 코스. 휴대폰마다 직접 계산하고, 간 거리만 sled/dist/<pid>에 0.25초마다 올려요
// (릴스 팁 그대로 하나씩: 관성 있는 줄 바꾸기 · 몸 기울기 · 눈보라 · 썰매 자국 · 속도선 · 카메라가 살짝 늦게 따라오기 · 부딪히면 화면 흔들림)
let sledState = null, sledTimer = null, sledRaf = 0;
function sledView() {
  const st = S.state, m = me();
  if (st.step !== "run") {
    return shell(`<p class="big pxtext" style="font-size:40px">🛷 눈썰매 레이스</p>
      <div class="card pxbox"><p class="msg">${SLED.sec}초 동안 가장 멀리 내려가요!</p>
        <p class="muted">왼쪽·오른쪽으로 나무와 바위를 피하고 🎁를 먹으면 부스트!<br>곧 시작해요. 화면을 보고 기다려 주세요!</p></div>`);
  }
  if (!sledState || sledState.id !== st.id || sledState.seed !== st.seed) {
    sledState = { id: st.id, seed: st.seed, d: 0, v: 0, lane: 1, x: null, camX: 0, crashUntil: 0, boostUntil: 0, hit: new Set(), parts: [], trail: [], floats: [], shake: 0, sent: null, course: sledCourse(st.seed) };
    db.get(`sled/dist/${pid}`).then((v) => { if (typeof v === "number" && sledState.sent == null && v > sledState.d) { sledState.d = v; sledState.sent = v; } });
  }
  const ss = sledState;
  shell(`<div class="mole-top"><span class="pxtext" id="sdd">0m</span><span class="pxtext" id="sdt"></span></div>
    <canvas id="sledc" class="sled-cv"></canvas>
    <div class="sled-pads"><button class="sled-pad" id="sdl">◀</button><button class="sled-pad" id="sdr">▶</button></div>
    <div class="mole-cd pxtext" id="mcd"></div>
    <div class="card pxbox" id="send" style="display:none"><p class="msg" id="sendt"></p><p class="muted">결과 발표를 기다려 주세요!</p></div>`);
  const cv = $("sledc"), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.min(window.innerWidth - 24, 460), H = Math.round(Math.min(W * 1.2, window.innerHeight * 0.58));
  cv.style.width = W + "px"; cv.style.height = H + "px"; cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
  const laneW = W / 3.3, laneX = (l) => W / 2 + (l - 1) * laneW, ppm = H / 24, py = H * 0.3, u = W / 52;
  if (ss.x == null) ss.x = laneX(ss.lane);
  const rider = spriteCanvas(pid, m?.team || "", 14);
  const total = SLED.sec * 1000;
  const steer = (dir) => {
    const el = db.now() - st.startAt;
    if (el < 0 || el > total) return;
    const nl = Math.max(0, Math.min(2, ss.lane + dir));
    if (nl === ss.lane) return;
    ss.lane = nl; navigator.vibrate?.(8);
    for (let i = 0; i < 10; i++) ss.parts.push({ x: ss.x, y: py, vx: -dir * (40 + Math.random() * 90), vy: -30 - Math.random() * 60, life: 0.5, c: Math.random() < 0.5 ? "#FFFFFF" : "#D7E8FA", s: 2 + Math.random() * 3 });
  };
  const bind = (el, dir) => el.addEventListener("pointerdown", (e) => { e.preventDefault(); steer(dir); });
  bind($("sdl"), -1); bind($("sdr"), 1);
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); steer(e.clientX - r.left < r.width / 2 ? -1 : 1); });
  window.onkeydown = (e) => { if (e.key === "ArrowLeft") steer(-1); if (e.key === "ArrowRight") steer(1); };
  let last = performance.now();
  const frame = (now) => {
    if (!document.body.contains(cv) || S.state.id !== ss.id) { cancelAnimationFrame(sledRaf); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const el = db.now() - st.startAt, t = db.now();
    const running = el >= 0 && el < total;
    const cd = $("mcd");
    cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 600 ? "출발!" : ""; cd.style.display = cd.textContent ? "" : "none";
    if (el < 0) cdSound(-el);
    if (running) {
      const crashed = t < ss.crashUntil, boost = t < ss.boostUntil;
      let target = SLED.vMin + (SLED.vMax - SLED.vMin) * Math.min(1, el / 20000);
      if (boost) target *= 1.4;
      if (crashed) target = 1.2;
      ss.v += (target - ss.v) * Math.min(1, dt * (crashed ? 8 : 1.8));
      ss.d += ss.v * dt;
      ss.x += (laneX(ss.lane) - ss.x) * (1 - Math.exp(-dt * 9));   // 관성: 바로 안 가고 미끄러지듯
      const lf = (ss.x - W / 2) / laneW + 1;
      for (const o of ss.course) {
        if (o.y > ss.d + 1.2) break;
        if (o.y < ss.d - 0.8 || ss.hit.has(o.i) || Math.abs(lf - o.lane) > 0.5) continue;
        ss.hit.add(o.i);
        if (o.type === "gift") { ss.boostUntil = t + SLED.boostMs; ss.floats.push({ x: ss.x, y: py - 30, txt: "부스트!", c: "#FFD84A", life: 0.9 }); sfx.join(); navigator.vibrate?.(30); }
        else if (!crashed) { ss.crashUntil = t + SLED.crashMs; ss.shake = 10; ss.floats.push({ x: ss.x, y: py - 30, txt: "쿵!", c: "#E2574C", life: 0.9 }); sfx.lose(); navigator.vibrate?.(150); }
      }
      // 눈보라: 빠를수록 많이
      const n = Math.round(ss.v / 6);
      for (let i = 0; i < n; i++) ss.parts.push({ x: ss.x + (Math.random() - 0.5) * 12 * u, y: py - u, vx: (Math.random() - 0.5) * 60, vy: -ss.v * ppm * (0.4 + Math.random() * 0.4), life: 0.35 + Math.random() * 0.25, c: Math.random() < 0.6 ? "#FFFFFF" : "#D7E8FA", s: 1.5 + Math.random() * 2.5 });
      ss.trail.push({ d: ss.d, x: ss.x }); if (ss.trail.length > 90) ss.trail.shift();
    }
    ss.camX += ((ss.x - W / 2) * 0.35 - ss.camX) * (1 - Math.exp(-dt * 3));   // 카메라가 살짝 늦게 따라와요
    ss.shake *= Math.pow(0.02, dt);
    // ---- 그리기 ----
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#F4F8FF"; g.fillRect(0, 0, W, H);
    const sx = -ss.camX + (Math.random() - 0.5) * ss.shake, sy = (Math.random() - 0.5) * ss.shake;
    g.translate(sx, sy);
    // 눈 결 (거리 따라 위로 흘러가요)
    g.fillStyle = "#E3EDFB";
    for (let k = Math.floor(ss.d / 3) * 3; k < ss.d + 30; k += 3) { const yy = py + (k - ss.d) * ppm; g.fillRect(-W, yy, W * 3, 2); }
    // 코스 양옆 눈더미
    g.fillStyle = "#DCE7F7"; g.fillRect(-W, -20, W + W / 2 - 1.65 * laneW, H + 40);
    g.fillRect(W / 2 + 1.65 * laneW, -20, W * 2, H + 40);
    // 썰매 자국
    g.strokeStyle = "rgba(150,180,225,.7)"; g.lineWidth = Math.max(1.5, u * 0.5);
    for (const off of [-4 * u, 4 * u]) { g.beginPath(); ss.trail.forEach((p, i) => { const yy = py + (p.d - ss.d) * ppm; i ? g.lineTo(p.x + off, yy) : g.moveTo(p.x + off, yy); }); g.stroke(); }
    const vis = ss.course.filter((o) => !(o.type === "gift" && ss.hit.has(o.i)) && o.y > ss.d - 10 && o.y < ss.d + 22);
    const draw = (o) => drawSledObj(g, o.type, laneX(o.lane), py + (o.y - ss.d) * ppm, o.type === "gift" ? u * 0.9 : u);
    vis.filter((o) => o.y <= ss.d).forEach(draw);
    const crashed = t < ss.crashUntil;
    const tilt = crashed ? Math.sin(t / 60) * 0.5 : (laneX(ss.lane) - ss.x) / laneW * 0.45;
    drawSled(g, rider, ss.x, py + 2 * u, u, tilt);
    vis.filter((o) => o.y > ss.d).forEach(draw);
    // 눈보라 입자
    ss.parts = ss.parts.filter((p) => (p.life -= dt) > 0);
    ss.parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.life * 3); g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); });
    g.globalAlpha = 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 속도선 (빠를 때만)
    if (ss.v > 15) {
      g.strokeStyle = `rgba(120,160,220,${Math.min(0.5, (ss.v - 15) / 16)})`; g.lineWidth = 2;
      for (let i = 0; i < 10; i++) { const lx = ((i * 97 + Math.floor(ss.d * 7)) % W), ly = ((i * 53 + ss.d * 40) % H); g.beginPath(); g.moveTo(lx, H - ly); g.lineTo(lx, H - ly - ss.v * 2.5); g.stroke(); }
    }
    if (t < ss.boostUntil) { g.fillStyle = "rgba(255,216,74,.18)"; g.fillRect(0, 0, W, H); }
    ss.floats = ss.floats.filter((f) => (f.life -= dt) > 0);
    ss.floats.forEach((f) => { g.font = `bold ${Math.round(W / 11)}px Galmuri11B, monospace`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "#1D2433"; const yy = f.y - (0.9 - f.life) * 60; g.strokeText(f.txt, f.x - ss.camX, yy); g.fillStyle = f.c; g.fillText(f.txt, f.x - ss.camX, yy); });
    $("sdd").textContent = `${Math.round(ss.d)}m`;
    $("sdt").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((total - el) / 1000))}초`;
    if (el >= total) { $("send").style.display = ""; $("sendt").textContent = `끝! 내 기록 ${Math.round(ss.d)}m`; cv.style.opacity = ".55"; }
    sledRaf = requestAnimationFrame(frame);
  };
  cancelAnimationFrame(sledRaf);
  sledRaf = requestAnimationFrame(frame);
  clearInterval(sledTimer);
  sledTimer = setInterval(() => {
    if (!document.body.contains(cv) || S.state.id !== ss.id) { clearInterval(sledTimer); sledTimer = null; window.onkeydown = null; return; }
    const v = Math.round(ss.d * 10) / 10;
    if (v !== ss.sent && db.now() - st.startAt >= 0) { ss.sent = v; db.set(`sled/dist/${pid}`, v); }
  }, 250);
}

// ---------- 풍선 터뜨리기 ----------
let blState = null, blTimer = null;
function balloonView() {
  const st = S.state, n = st.round;
  const tot = S.game?.total?.[pid] || 0;
  if (st.step === "setup") {
    return shell(`<p class="big pxtext" style="font-size:38px">🎈 풍선 터뜨리기</p>
      <div class="card pxbox"><p class="msg">ROUND ${n} / ${BALLOON.rounds}</p>
        <p class="muted">화면을 눌러 풍선을 부풀리다가 <b>멈춤</b>!<br>터지는 크기는 모두 같아요 · 터지면 0점<br>내 합계 ${tot}점</p></div>
      <div class="hero"><div style="width:120px">${BALLOON_SVG}</div></div>`);
  }
  if (st.step === "reveal") {
    const rd = S.game?.rounds?.[`r${n}`] || {};
    const mine = rd.scores?.[pid];
    upd = () => balloonView();
    return shell(`<p class="big pxtext" style="font-size:38px">🎈 ROUND ${n} 공개</p>
      <div class="card pxbox"><p class="muted" style="margin:0">터지는 지점</p><p class="big pxtext" style="font-size:56px;margin:4px 0;color:#E2574C">${rd.popAt ?? "?"}%</p></div>
      <div class="card pxbox"><p class="msg">${mine == null ? "이번 라운드는 참여하지 않았어요" : mine === 0 ? "펑! 이번 라운드 0점" : `이번 라운드 ${mine}점`}</p><p class="muted">내 합계 ${tot}점</p></div>`);
  }
  // run
  if (!blState || blState.key !== `${st.id}:${n}`) blState = { key: `${st.id}:${n}`, s: 0, st: "live", sent: null };
  const b = blState;
  shell(`<div class="mole-top"><span class="pxtext" id="bls">0%</span><span class="pxtext" id="blt"></span></div>
    <div class="bl-pump" id="blp"><div class="bl-ph" id="blb">${BALLOON_SVG}</div><div class="bl-ph-boom" id="blx">💥 펑!</div></div>
    <button class="btn gold bl-stop" id="blstop">✋ 멈춤 (지금 크기로 확정)</button>
    <div class="mole-cd pxtext" id="mcd"></div>`);
  const send = () => { if (b.sent !== `${b.s}${b.st}`) { b.sent = `${b.s}${b.st}`; db.set(`balloon/r${n}/${pid}`, { s: Math.round(b.s * 10) / 10, st: b.st }); } };
  const live = () => { const el = db.now() - st.startAt; return el >= 0 && el < BALLOON.sec * 1000 && b.st === "live"; };
  $("blp").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!live()) return;
    b.s = Math.min(100, b.s + BALLOON.step);
    if (b.s >= st.popAt) { b.st = "pop"; sfx.pop(); navigator.vibrate?.(200); send(); }
    else sfx.tap();
    paint();
  });
  $("blstop").addEventListener("click", () => { if (!live() || b.s <= 0) return; b.st = "stop"; sfx.stop(); send(); paint(); });
  const paint = () => {
    const el = db.now() - st.startAt;
    const cd = $("mcd"); if (!cd) return;
    cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 600 ? "시작!" : ""; cd.style.display = cd.textContent ? "" : "none";
    if (el < 0) cdSound(-el);
    $("blt").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((BALLOON.sec * 1000 - el) / 1000))}초`;
    $("blb").style.transform = `scale(${0.3 + (b.s / 100) * 0.9})`;
    $("blb").style.visibility = b.st === "pop" ? "hidden" : "";
    $("blx").style.display = b.st === "pop" ? "grid" : "none";
    $("bls").textContent = b.st === "pop" ? "0점" : `${Math.floor(b.s)}%${b.st === "stop" ? " 확정" : ""}`;
    const done = b.st !== "live" || el >= BALLOON.sec * 1000;
    $("blstop").disabled = done || el < 0;
    $("blstop").textContent = b.st === "stop" ? `✅ ${Math.floor(b.s)}%로 확정!` : b.st === "pop" ? "😱 터졌어요" : el >= BALLOON.sec * 1000 ? `⏰ 끝! ${Math.floor(b.s)}%` : "✋ 멈춤 (지금 크기로 확정)";
  };
  clearInterval(blTimer);
  blTimer = setInterval(() => {
    if (!document.getElementById("blp") || S.state.id !== st.id || S.state.round !== n || S.state.step !== "run") { clearInterval(blTimer); blTimer = null; send(); return; }
    paint(); send();
  }, 150);
  paint();
}

// ---------- 줄다리기 ----------
let tugState = null, tugTimer = null;
function tugView() {
  const st = S.state, m = me();
  const sd = S.game?.sides?.[pid];
  const side = TUG_SIDES[sd];
  if (!side) return shell(`<div class="card pxbox"><p class="msg">🪢 줄다리기</p><p class="muted">이번 경기는 응원해 주세요!</p></div>`);
  const mates = Object.values(S.game.sides || {}).filter((x) => x === sd).length;
  if (st.step === "setup") {
    upd = () => tugView();
    return shell(`<p class="big pxtext" style="font-size:38px">🪢 줄다리기</p>
      <div class="card pxbox" style="background:${side.color};color:#fff"><p class="big pxtext" style="font-size:54px;margin:6px 0">${side.name}</p><p>우리 팀 ${mates}명</p></div>
      <div class="card pxbox"><p class="msg">왼발·오른발을 번갈아 빠르게!</p><p class="muted">같은 쪽을 연달아 누르면 안 당겨져요</p></div>
      <div class="hero">${personHtml(pid, m.name, m.team, "idle")}</div>`);
  }
  if (!tugState || tugState.id !== st.id) tugState = { id: st.id, taps: 0, sent: null, last: "", at: 0 };
  const t = tugState;
  shell(`<div class="tug-ph-top" style="--c:${side.color}"><span class="pxtext">${side.name}</span><span class="pxtext" id="tgt"></span></div>
    <div class="tug-bar"><span class="tb-l" style="background:${TUG_SIDES.blue.color}">청</span><div class="tb-track"><i class="tb-knot" id="tgk"></i></div><span class="tb-r" style="background:${TUG_SIDES.red.color}">홍</span></div>
    <p class="pxtext" id="tgc" style="color:#fff;text-shadow:3px 3px 0 #1D2433;font-size:26px;margin:4px 0">0걸음</p>
    <div class="pads"><button class="pad lr" id="tgL" style="--gold:${side.color}"><b>👟</b><span>왼발</span></button><button class="pad lr" id="tgR" style="--gold:${side.color}"><b>👟</b><span>오른발</span></button></div>
    <div class="mole-cd pxtext" id="mcd"></div>`);
  const mark = () => { $("tgL")?.classList.toggle("next", t.last !== "L"); $("tgR")?.classList.toggle("next", t.last !== "R"); };
  const press = (s) => {
    const el = db.now() - st.startAt, now = performance.now();
    if (el < 0 || el > TUG.sec * 1000 || s === t.last || now - t.at < 66) return;   // 번갈아 + 속도 상한 (달리기와 같은 반칙 방지)
    t.last = s; t.at = now; t.taps++;
    sfx.tap(); mark();
    $("tgc").textContent = `${t.taps}걸음`;
  };
  $("tgL").addEventListener("pointerdown", (e) => { e.preventDefault(); press("L"); });
  $("tgR").addEventListener("pointerdown", (e) => { e.preventDefault(); press("R"); });
  mark();
  clearInterval(tugTimer);
  tugTimer = setInterval(() => {
    if (!document.getElementById("tgk") || S.state.id !== st.id) { clearInterval(tugTimer); tugTimer = null; return; }
    const el = db.now() - st.startAt;
    const cd = $("mcd"); cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 600 ? "당겨!" : ""; cd.style.display = cd.textContent ? "" : "none";
    if (el < 0) cdSound(-el);
    $("tgt").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((TUG.sec * 1000 - el) / 1000))}초`;
    $("tgk").style.left = `${50 + (S.tugPos || 0) * 45}%`;
    if (t.sent !== t.taps) { t.sent = t.taps; db.set(`tug/taps/${pid}`, t.taps); }
  }, 200);
}
function tugResultPhone(R) {
  const m = me();
  const mine = R.ranking.find((r) => r.pid === pid);
  const w = R.winner, win = mine && (w === "draw" || mine.side === w);
  shell(`<p class="big pxtext" style="font-size:40px">🪢 ${w === "draw" ? "무승부!" : `${TUG_SIDES[w].name} 승리!`}</p>
    <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", win ? "cheer" : "idle")}</div>
    <div class="card pxbox"><p class="msg">${!mine ? "응원 고마워요!" : w === "draw" ? "막상막하였어요!" : win ? "🎉 우리 팀 승리!" : "아쉽게 졌어요!"}</p>${mine ? `<p class="muted">내 걸음 ${mine.pts}걸음</p>` : ""}</div>`);
  resultSoundTimer = setTimeout(() => (win ? sfx.fanfare() : sfx.goal()), 300);
}

// ---------- 라운드형 게임 공통 ----------
function gameView() { const st = S.state; if (st.game === "mole") return moleView(); if (st.game === "sled") return sledView(); if (st.game === "balloon") return balloonView(); if (st.game === "tug") return tugView(); if (st.game === "sec10") return st.step === "setup" ? secSetupView() : st.step === "run" ? secRunView() : secRevealView(); if (st.game === "rpss") return st.step === "reveal" ? survRevealView() : survPickView(); return st.step === "reveal" ? choiceRevealView() : choicePickView(); }

// ---------- 가위바위보 서바이벌 (개인전) ----------
const amAlive = () => !!S.game?.alive?.[pid]; const aliveCount = () => Object.keys(S.game?.alive || {}).length; function survPickView() { const st = S.state, n = st.round, my = me(); if (!my) return; const title = `🤖 가위바위보 서바이벌 · ROUND ${n}`;
  if (!amAlive()) {
    const out = S.game?.elim?.[pid];
    shell(`<p class="msg pxtext">${esc(title)}</p>
      <div class="hero">${personHtml(pid, my.name, my.team, "idle")}</div>
      <div class="card pxbox"><p class="msg">${out ? `${out}라운드에서 탈락했어요` : "이번 게임은 관전해요"}</p>
        <p class="muted">생존자 ${aliveCount()}명을 응원해 주세요!</p></div>`);
    return;
  }
  const path = `game/rounds/r${n}/picks/${pid}`;
  const mine = () => R_().picks?.[pid];
  shell(`<p class="msg pxtext">${esc(title)}</p>
    <p class="big pxtext" id="tm" style="font-size:64px"></p>
    <div class="card pxbox"><p class="msg">로봇을 이겨야 살아남아요!</p>
      <p class="muted" id="hint">지거나 비기거나 안 내면 탈락 · 생존 ${aliveCount()}명</p></div>
    <div class="hands n3" id="opts"></div>`);
  const paint = () => {
    if (!$("opts")) return;
    $("opts").innerHTML = HAND_KEYS.map((h) => `<button class="hand-btn ${mine() === h ? "on" : ""}" data-k="${h}"><span>${HANDS[h].icon}</span>${HANDS[h].name}</button>`).join(""); document.querySelectorAll("#opts .hand-btn").forEach((b) => (b.onclick = () => { if (db.now() >= (st.endAt || 0)) return; sfx.pick(); db.set(path, b.dataset.k); })); if (mine() && $("hint")) $("hint").textContent = `${HANDS[mine()].name}을(를) 냈어요 · 바꾸려면 다시 누르세요`;
  };
  let lastSec = null;
  tickFn = () => {
    const tm = $("tm"); if (!tm) return;
    const sec = Math.max(0, Math.ceil(((st.endAt || 0) - db.now()) / 1000));
    if (sec !== lastSec) { lastSec = sec; tm.textContent = sec; if (sec > 0 && sec <= 3) sfx.tick(); }
  };
  let shown = mine();
  upd = () => { if (mine() !== shown) { shown = mine(); paint(); } };
  paint(); tickFn();
}

function survRevealView() {
  const st = S.state, n = st.round, my = me(), rd = R_();
  if (!my) return;
  const pick = rd.picks?.[pid], cpu = rd.cpu;
  const wasIn = amAlive() || S.game?.elim?.[pid] === n;
  const beforeIds = Object.keys(S.game?.alive || {}).concat(Object.entries(S.game?.elim || {}).filter(([, r]) => r === n).map(([id]) => id));
  const survivors = rd.void ? beforeIds.length : beforeIds.filter((id) => beats(rd.picks?.[id], cpu)).length;
  const iSurvive = beats(pick, cpu);
  let msg, cls = "idle", snd = null;
  if (!wasIn) msg = `생존자 ${survivors}명 남았어요`; else if (rd.void) { msg = "모두 탈락이라 이번 라운드는 무효! 다시 해요"; snd = "draw"; } else if (iSurvive) { msg = survivors === 1 ? "최후의 1인! 우승이에요! 👑" : `살아남았어요! (생존 ${survivors}명)`; cls = "cheer"; snd = "win"; }
  else { msg = !pick ? "안 내서 탈락했어요" : beats(cpu, pick) ? "졌어요… 탈락!" : "비겨서 탈락!"; snd = "lose"; }
  shell(`<p class="msg pxtext">ROUND ${n} 결과</p>
    <div class="vs pxbox"><div><div class="muted">로봇</div><div class="hand-big">${HANDS[cpu]?.icon || "?"}</div></div>
      ${wasIn ? `<div class="vs-x">VS</div><div><div class="muted">나</div><div class="hand-big">${HANDS[pick]?.icon || "—"}</div></div>` : ""}</div>
    <div class="hero">${personHtml(pid, my.name, my.team, cls)}</div>
    <div class="card pxbox"><p class="msg">${msg}</p></div>`);
  if (snd) resultSoundTimer = setTimeout(() => sfx[snd]?.(), 1200);
}

function choicePickView() {
  const st = S.state, n = st.round, game = st.game, my = me();
  if (!my) return;
  const roles = answerersOf(game, st.mode, n);
  const myRole = roles.includes(my.team) ? my.team : null;
  const isStaff = !!TEAMS[my.team];
  const title = `${GAMES[game].icon}${gameTitle(game, st.mode)} · ROUND ${n}/${GAMES[game].rounds}`;
  if (!myRole && !isStaff) {
    return shell(`<p class="msg pxtext">${esc(title)}</p><div class="card pxbox"><p class="msg">이번 라운드는 관전해 주세요</p>
      <p class="muted">${roles.map(roleName).join("·")}이 답을 내는 라운드예요</p></div>`); } const who = roles.map(roleName).join("·"); let ask; if (myRole) { ask = game === "rps" ? `${roleName(myRole)}, 낼 손을 골라 주세요`
      : game === "oddeven" ? `${roleName(myRole)}, 홀·짝을 정해 주세요` : game === "cup" ? `${roleName(myRole)}, 공을 숨길 컵을 골라 주세요`
      : `${roleName(myRole)}의 답을 골라 주세요`; } else { ask = game === "rps" ? `${who}을 이기면 <b class="red">${n}점</b>!` : game === "oddeven" ? `${who}의 홀·짝을 맞히면 <b class="red">${n}점</b>!` : game === "cup" ? `${who}이 숨긴 공을 찾으면 <b class="red">${n}점</b>!`
      : rolePtsText("과 같으면", (x) => `<b class="red">${x}</b>`);
  }
  const path = myRole ? `game/rounds/r${n}/ans/${myRole}` : `game/rounds/r${n}/picks/${pid}`;
  const mine = () => (myRole ? R_().ans?.[myRole] : R_().picks?.[pid]);
  const opts = optionsOf(game, n);
  shell(`<p class="msg pxtext">${esc(title)}</p>
    <p class="big pxtext" id="tm" style="font-size:64px"></p>
    ${game === "nunchi" ? `<div class="card pxbox"><p class="msg" style="font-size:22px">${esc(NUNCHI_QS[n - 1]?.q || "")}</p></div>` : ""}
    <div class="card pxbox"><p class="msg">${ask}</p><p class="muted" id="hint">${myRole ? "직원들에게는 비밀이에요" : "시간 안에는 바꿀 수 있어요"}</p></div>
    <div class="hands n${opts.length}" id="opts"></div>`);
  const paint = () => {
    if (!$("opts")) return;
    const cur = mine();
    $("opts").innerHTML = opts.map((o) => {
      const inner = game === "cup" ? cupHtml(o.label, { lifted: !!myRole && cur === o.key, ball: !!myRole && cur === o.key, color: o.color })
        : game === "nunchi" ? `<b class="opt-t">${esc(o.label)}</b>`
        : `<span>${o.icon}</span>${esc(o.label)}`;
      return `<button class="hand-btn ${game} ${cur === o.key ? "on" : ""}" data-k="${o.key}">${inner}</button>`; }).join(""); document.querySelectorAll("#opts .hand-btn").forEach((b) => { b.onclick = () => { if (db.now() >= (st.endAt || 0)) return; sfx.pick(); db.set(path, b.dataset.k); }; }); const o = opts.find((x) => x.key === cur); if (o && $("hint")) $("hint").textContent = `'${o.label}' 골랐어요 · 바꾸려면 다시 누르세요`;
  };
  let lastSec = null;
  tickFn = () => {
    const tm = $("tm"); if (!tm) return;
    const sec = Math.max(0, Math.ceil(((st.endAt || 0) - db.now()) / 1000));
    if (sec !== lastSec) { lastSec = sec; tm.textContent = sec; if (sec > 0 && sec <= 3) sfx.tick(); }
  };
  let shown = mine();
  upd = () => { if (mine() !== shown) { shown = mine(); paint(); } };
  paint();
  tickFn();
}

function choiceRevealView() {
  const st = S.state, n = st.round, game = st.game, my = me();
  if (!my) return;
  const roles = answerersOf(game, st.mode, n);
  const rd = R_(), ans = rd.ans || {};
  const opts = optionsOf(game, n);
  const lab = (k) => opts.find((o) => o.key === k);
  const isStaff = !!TEAMS[my.team];
  const pick = rd.picks?.[pid];
  const pts = isStaff ? scoreChoice(game, st.mode, n, ans, pick) : 0;
  const vis = (o) => !o ? "—" : game === "cup" ? `<span style="color:${o.color}">${esc(o.label)}</span>` : game === "nunchi" ? esc(o.label) : o.icon;
  let msg, cls = "idle", snd = null;
  if (!isStaff) msg = roles.includes(my.team) ? "답을 공개했어요!" : "결과를 확인하세요";
  else if (!pick) { msg = "이번 라운드는 안 냈어요"; snd = "lose"; }
  else if (pts > 0) { msg = `${game === "rps" ? "이겼어요" : "맞혔어요"}! +${pts}점`; cls = "cheer"; snd = "win"; }
  else if (game === "rps" && !beats(ans[st.mode], pick)) { msg = "비겼어요"; snd = "draw"; }
  else { msg = game === "rps" ? "졌어요…" : "아쉬워요, 땡!"; snd = "lose"; }
  let total = 0;
  if (isStaff) for (let k = 1; k <= n; k++) { const r = R_(k); total += scoreChoice(game, st.mode, k, r.ans, r.picks?.[pid]); }
  shell(`<p class="msg pxtext">ROUND ${n} 결과</p>
    <div class="vs pxbox">${roles.map((r) => `<div><div class="muted">${roleName(r)}</div><div class="hand-big ${game}">${vis(lab(ans[r]))}</div></div>`).join("")}
      ${isStaff ? `<div class="vs-x">VS</div><div><div class="muted">나</div><div class="hand-big ${game}">${vis(lab(pick))}</div></div>` : ""}</div>
    <div class="hero">${personHtml(pid, my.name, my.team, cls)}</div>
    <div class="card pxbox"><p class="msg">${msg}</p>${isStaff ? `<p class="muted">이 게임 내 점수 ${total}점 · 다음 라운드를 기다려 주세요</p>` : ""}</div>`);
  if (snd) resultSoundTimer = setTimeout(() => sfx[snd]?.(), 1200);
}



// ---------- 10초 맞히기 ----------

function secSetupView() {
  const st = S.state, n = st.round, my = me();
  if (!my) return;
  const myRole = ROLES[my.team] ? my.team : null;
  if (SEC10_FIXED) {
    return shell(`<p class="msg pxtext">⏱️ 10초 맞히기 · ROUND ${n}/${SEC10.rounds}</p>
      <div class="card pxbox"><p class="msg">감으로 딱 ${SEC10_FIXED}초!</p>
        <p class="muted">${myRole ? "직원들이 감으로 10초를 세요. 함께 지켜봐 주세요!" : `시작 신호가 나면 시계 없이 속으로 세다가<br>${SEC10_FIXED}초라고 생각될 때 STOP을 누르세요!`}</p></div>
      <div class="hero">${personHtml(pid, my.name, my.team, "idle")}</div>`);
  }
  if (!myRole) {
    return shell(`<p class="msg pxtext">⏱️ 10초 맞히기 · ROUND ${n}/${SEC10.rounds}</p>
      <div class="card pxbox"><p class="msg">${ROLE_LABEL}이 비밀 목표 시간을 정하고 있어요</p>
        <p class="muted">시작하면 시계 없이 속으로 세다가<br>목표 시간이라고 생각될 때 STOP을 누르세요!</p></div>
      <div class="hero">${personHtml(pid, my.name, my.team, "idle")}</div>`);
  }
  let val = R_().target?.[myRole] ?? 15;
  shell(`<p class="msg pxtext">⏱️ 10초 맞히기 · ROUND ${n}/${SEC10.rounds}</p>
    <div class="card pxbox"><p class="msg">${roleName(myRole)}, 비밀 목표 시간을 정해 주세요</p>
      <p class="muted">${SEC10.min}~${SEC10.max}초 · 직원들에게는 비밀이에요</p>
      <p class="big pxtext" id="tv" style="font-size:72px;margin:10px 0">${val}초</p>
      <div class="stepper"><button class="hand-btn" id="m1">−1</button><button class="hand-btn" id="m05">−0.5</button><button class="hand-btn" id="p05">+0.5</button><button class="hand-btn" id="p1">+1</button></div>
      <p class="muted" id="saved"></p>
      <button class="btn gold" id="ok" style="width:100%;font-size:20px;margin-top:10px">이 시간으로 정하기</button></div>`);
  const show = () => { if ($("tv")) $("tv").textContent = `${val}초`; };
  const add = (d) => { val = Math.min(SEC10.max, Math.max(SEC10.min, Math.round((val + d) * 2) / 2)); sfx.click(); show(); };
  $("m1")?.addEventListener("click", () => add(-1));
  $("m05")?.addEventListener("click", () => add(-0.5));
  $("p05")?.addEventListener("click", () => add(0.5));
  $("p1")?.addEventListener("click", () => add(1));
  $("ok")?.addEventListener("click", () => {
    sfx.pick();
    db.set(`game/rounds/r${n}/target/${myRole}`, val);
    if ($("saved")) $("saved").textContent = `${val}초로 정했어요 ✅ (바꾸려면 다시 누르세요)`; }); if (R_().target?.[myRole] != null && $("saved")) $("saved").textContent = `${R_().target[myRole]}초로 정했어요 ✅`;
}

function secRunView() {
  const st = S.state, n = st.round, my = me();
  if (!my) return;
  const isStaff = !!TEAMS[my.team];
  let pressedLocal = false;
  const done = () => pressedLocal || R_().press?.[pid] != null;
  shell(`<p class="msg pxtext">⏱️ 10초 맞히기 · ROUND ${n}/${SEC10.rounds}</p>
    <div id="cdw" style="display:flex;flex-direction:column;align-items:center;gap:10px"><p class="big pxtext" id="cdn" style="font-size:120px">3</p>
      <div class="card pxbox"><p class="msg">시작 신호부터 속으로 세세요!</p><p class="muted">시계는 보이지 않아요</p></div></div>
    <div id="runw" style="display:none;width:100%;flex:1;flex-direction:column;gap:12px">
      ${isStaff ? `<button class="pad stop" id="stop"><b>STOP</b><span>${SEC10_FIXED ? `${SEC10_FIXED}초다 싶을 때 한 번만!` : "목표 시간이다 싶을 때 한 번만!"}</span></button>`
        : `<div class="card pxbox"><p class="msg">직원들이 속으로 세는 중이에요</p></div>`}
      <div class="card pxbox" id="pressed" style="display:none"><p class="msg">눌렀어요! ✋</p><p class="muted">결과를 기다려 주세요</p></div></div>`);
  if (isStaff) $("stop")?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const now = db.now();
    if (done() || now < (st.startAt || 0) || (st.endAt && now > st.endAt + 500)) return;
    pressedLocal = true;
    sfx.stop();
    db.set(`game/rounds/r${n}/press/${pid}`, Math.max(0, now - (st.startAt || 0)));
    if ($("stop")) $("stop").style.display = "none";
    if ($("pressed")) $("pressed").style.display = "block";
  });
  tickFn = () => {
    const cdw = $("cdw"), runw = $("runw");
    if (!cdw) return;
    const left = (st.startAt || 0) - db.now();
    cdSound(left);
    if (left > 0) {
      cdw.style.display = "flex"; runw.style.display = "none";
      if ($("cdn")) $("cdn").textContent = Math.ceil(left / 1000);
    } else {
      cdw.style.display = "none"; runw.style.display = "flex";
      if (isStaff && done()) {
        if ($("stop")) $("stop").style.display = "none";
        if ($("pressed")) $("pressed").style.display = "block";
      }
    }
  };
  tickFn();
}

function secRevealView() {
  const st = S.state, n = st.round, my = me(), rd = R_();
  if (!my) return;
  const isStaff = !!TEAMS[my.team];
  const staffIds = Object.entries(S.players || {}).filter(([, p]) => TEAMS[p.team]).map(([id]) => id);
  const { pts } = sec10RoundPts(rd, staffIds);
  const mineMs = rd.press?.[pid];
  const got = pts[pid] || 0;
  shell(`<p class="msg pxtext">⏱️ ROUND ${n} 결과</p>
    <div class="card pxbox"><p class="msg">${SEC10_FIXED ? `목표 ${SEC10_FIXED}초` : ROLE_KEYS.map((k) => `${ROLES[k].name} 목표 ${rd.target?.[k] ?? "-"}초`).join(" · ")}</p>
      ${isStaff ? `<p class="msg" style="font-size:26px">내 기록 ${mineMs != null ? `${(mineMs / 1000).toFixed(2)}초` : "안 누름"}</p>` : ""}</div>
    <div class="hero">${personHtml(pid, my.name, my.team, got ? "cheer" : "idle")}</div>
    ${isStaff ? `<div class="card pxbox"><p class="msg">${SEC10_FIXED ? (got ? `${got === RANK_PTS[1] ? "가장 가까웠어요!" : "잘했어요!"} +${got}점` : mineMs != null ? `${Math.abs(mineMs / 1000 - SEC10_FIXED).toFixed(2)}초 차이 · 아쉽게 3위 밖이에요` : "이번엔 못 눌렀어요")
      : got ? `가장 가까웠어요! +${got}점` : "아쉽게 가장 가깝지는 않았어요"}</p></div>` : ""}`);
  if (isStaff) resultSoundTimer = setTimeout(() => (got ? sfx.win() : sfx.lose()), 1200);
}



// ---------- 결과 ----------

function resultView() {
  const R = S.results;
  if (!R?.ranking) return shell(`<div class="card pxbox"><p class="msg">결과 집계 중…</p></div>`);
  if (R.kind === "solo") return soloResultView(R);
  if (R.kind === "tug") return tugResultPhone(R);
  if (SOLO) return podiumResultView(R);
  if (R.kind !== "race") return teamResultView(R);
  const m = me();
  const wl = R.winners || [];
  const w = (wl.length > 3 ? `${wl.slice(0, 3).map((x) => x.name).join(", ")} 외 ${wl.length - 3}명` : wl.map((x) => x.name).join(", ")) || "-";
  const tops = (R.teams || []).filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  const mine = R.ranking.find((r) => r.pid === pid);
  const myTeam = (R.teams || []).find((t) => t.key === m?.team);
  const iWon = wl.some((x) => x.pid === pid);
  const myRec = !mine ? "" : mine.t != null ? `내 기록 ${fmt(mine.t)} ·${mine.rank}등` : "미완주";
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">100M 달리기 결과</p>
      <p class="msg" style="font-size:24px;margin:8px 0">🥇 1등 ${esc(w)}</p>
      <p class="msg" style="font-size:24px;margin:8px 0">🏆 우승${TEAM_WORD} ${esc(tops)}</p></div>
    <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", iWon ? "cheer" : "idle")}</div>
    <div class="card pxbox">${mine ? `<p class="msg">${myRec}</p>` : `<p class="msg">수고하셨어요!</p>`}
      ${myTeam ? `<p class="muted">${esc(myTeam.name)} ${myTeam.rank}위 · 평균 ${fmt(myTeam.avg)}</p>` : ""}</div>`);
  resultSoundTimer = setTimeout(() => (iWon || myTeam?.rank === 1 ? sfx.fanfare() : sfx.goal()), 300);
}

// 개인전 결과 (송년회): 1·2·3위 사람 + 내 순위
const medal = ["", "🥇", "🥈", "🥉"];
function topLines(rows, scoreOf) {
  const out = [];
  [1, 2, 3].forEach((k) => {
    const g = rows.filter((r) => r.prank === k);
    if (!g.length) return;
    const names = g.length > 3 ? `${g.slice(0, 3).map((x) => x.name).join(", ")} 외 ${g.length - 3}명` : g.map((x) => x.name).join(", ");
    out.push(`<p class="msg team-row ${g.some((x) => x.pid === pid) ? "mine" : ""}" style="--c:#E9B92F">${medal[k]} ${k}위 ${esc(names)} <span class="muted">${esc(scoreOf(g[0]))}</span></p>`);
  });
  return out.join("");
}
function podiumResultView(R) {
  const m = me();
  const rows = staffPodium(R);
  const race = R.kind === "race";
  const scoreOf = (r) => (race ? fmt(r.t) : `${r.pts}점`);
  const mine = rows.find((r) => r.pid === pid);
  const won = mine && mine.prank <= 3;
  const myLine = !mine ? (race && R.ranking.some((r) => r.pid === pid && r.t == null) ? "미완주 · 수고하셨어요!" : "수고하셨어요!")
    : `내 순위 ${mine.prank}위 · ${scoreOf(mine)}${mine.prank === 1 ? " 🎉" : ""}`;
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">${esc(race ? R.title || "100M 달리기" : R.title || "")} 결과 · 개인전</p>
      ${topLines(rows, scoreOf)}</div>
    <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", won ? "cheer" : "idle")}</div>
    ${TEAMS[m?.team] || mine ? `<div class="card pxbox"><p class="msg">${myLine}</p></div>` : ""}`);
  resultSoundTimer = setTimeout(() => (won ? sfx.fanfare() : sfx.goal()), 300);
}

// 단체전 결과: 1·2·3위 과만 보여 줌
function teamResultView(R) {
  const m = me();
  const myKey = m?.team || "";
  const mineWon = (R.teams || []).some((t) => t.key === myKey && t.rank === 1);
  const medal = ["", "🥇", "🥈", "🥉"];
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">${esc(R.title || "")} 결과 · 단체전</p>
      ${(R.teams || []).slice(0, 3).map((t) => `<p class="msg team-row ${t.key === myKey ? "mine" : ""}" style="--c:${TEAMS[t.key].color}">${medal[t.rank] || ""} ${t.rank}위 ${esc(t.name)}</p>`).join("")}</div>
    <div class="hero">${personHtml(pid, m?.name || "", myKey, mineWon ? "cheer" : "idle")}</div>
    ${TEAMS[myKey] ? `<div class="card pxbox"><p class="msg">${mineWon ? `우리 ${TEAM_WORD} 우승! 🎉` : "수고하셨어요!"}</p></div>` : ""}`);
  resultSoundTimer = setTimeout(() => (mineWon ? sfx.fanfare() : sfx.goal()), 300);
}

// 종합 결과: 순위 점수 합계로 1·2·3위 과
function overallView() {
  if (SOLO) return overallSoloView();
  const m = me();
  const ov = computeOverall(S.history);
  const myKey = m?.team || "";
  const champ = ov.teams.some((t) => t.key === myKey && t.rank === 1);
  const medal = ["", "🥇", "🥈", "🥉"];
  shell(`<p class="big pxtext" style="font-size:36px">🏆 종합 결과</p>
    <div class="card pxbox"><p class="muted" style="margin:0">${ov.games.length}개 게임 순위 점수 합계</p>
      ${ov.teams.map((t) => `<p class="msg team-row ${t.key === myKey ? "mine" : ""}" style="--c:${TEAMS[t.key].color}">${medal[t.rank] || ""} ${t.rank}위 ${esc(t.name)} · ${t.total}점</p>`).join("")}</div>
    <div class="hero">${personHtml(pid, m?.name || "", myKey, champ ? "cheer" : "idle")}</div>
    ${TEAMS[myKey] ? `<div class="card pxbox"><p class="msg">${champ ? `우리 ${TEAM_WORD} 종합 우승! 🎉` : "모두 수고하셨어요!"}</p></div>` : ""}`);
  resultSoundTimer = setTimeout(() => (champ ? sfx.fanfare() : sfx.goal()), 1700);
}

// 송년회 개인 종합
function overallSoloView() {
  const m = me();
  if (PRELIM) {   // 송년회: 예선 결과 = 결승 진출자 발표
    const q = qualifiers(S.history);
    const inFinal = q.some((x) => x.pid === pid);
    shell(`<p class="big pxtext" style="font-size:36px">🏁 결승 진출자</p>
      <div class="card pxbox">${q.map((x, i) => `<p class="msg team-row ${x.pid === pid ? "mine" : ""}" style="--c:#E9B92F">예선 ${i + 1} · ${esc(x.label)} <b>${x.pid ? esc(x.name) : "-"}</b></p>`).join("")}</div>
      <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", inFinal ? "cheer" : "idle")}</div>
      <div class="card pxbox"><p class="msg">${inFinal ? "🎉 결승 진출! 결승전에서 힘껏 달려요" : "결승전을 힘껏 응원해 주세요!"}</p></div>`);
    resultSoundTimer = setTimeout(() => (inFinal ? sfx.fanfare() : sfx.goal()), 1700);
    return;
  }
  const os = computeOverallSolo(S.history);
  const rows = os.people.map((p) => ({ ...p, prank: p.rank }));
  const mine = rows.find((r) => r.pid === pid);
  const champ = mine?.prank === 1;
  shell(`<p class="big pxtext" style="font-size:36px">🎁 종합 결과</p>
    <div class="card pxbox"><p class="muted" style="margin:0">${os.games.length}개 게임 개인 점수 합계</p>
      ${topLines(rows, (r) => `${r.total}점`)}</div>
    <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", champ ? "cheer" : "idle")}</div>
    ${TEAMS[m?.team] ? `<div class="card pxbox"><p class="msg">${mine ? `내 종합 ${mine.prank}위 · ${mine.total}점${champ ? " 🎉" : ""}` : "모두 수고하셨어요!"}</p></div>` : ""}`);
  resultSoundTimer = setTimeout(() => (champ ? sfx.fanfare() : sfx.goal()), 1700);
}

// 개인전 결과 (가위바위보 서바이벌)
function soloResultView(R) {
  const m = me();
  const champs = R.champs || [];
  const mine = (R.ranking || []).find((r) => r.pid === pid);
  const won = mine?.rank === 1;
  const names = champs.length > 3 ? `${champs.slice(0, 3).map((c) => c.name).join(", ")} 외 ${champs.length - 3}명` : champs.map((c) => c.name).join(", ");
  shell(`<p class="big pxtext" style="font-size:40px">🏁 경기 종료</p>
    <div class="card pxbox"><p class="muted" style="margin:0">가위바위보 서바이벌 · 개인전</p>
      <p class="msg" style="font-size:24px;margin:8px 0">👑 ${champs.length > 1 ? "공동 우승" : "우승"} ${esc(names || "-")}</p></div>
    <div class="hero">${personHtml(pid, m?.name || "", m?.team || "", won ? "cheer" : "idle")}</div>
    <div class="card pxbox"><p class="msg">${!mine ? "수고하셨어요!" : won ? "축하해요! 최후의 생존자예요 🎉" : `${mine.out}라운드 탈락 · ${mine.rank}위`}</p></div>`);
  resultSoundTimer = setTimeout(() => (won ? sfx.fanfare() : sfx.goal()), 300);
}
