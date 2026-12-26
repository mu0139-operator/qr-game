// 진행 화면 (TV·노트북에 띄우는 화면)
import {
  db, ROOM, MOCK, TEAMS, TEAM_KEYS, ROLES, ROLE_KEYS, RACE_M, TITLE_SUB, TITLE_MAIN,
  GAMES, CHOICE_GAMES, NUNCHI_QS, NUNCHI_PTS, SEC10, gameTitle, answerersOf, optionsOf, scoreChoice, sec10RoundPts,
  HANDS, beats, infoOf, personHtml, cupHtml, fmt, esc, computeResults, computeGameResults,
  historyKey, historyEntry, computeOverall, RANK_PTS, titleHtml, computeSurvival, ROBOT, HAND_KEYS,
  VARIANT, ROLE_LABEL, TEAM_WORD, rolePtsText, SOLO, GAME_ORDER, GAME_SPARE, staffPodium, computeOverallSolo,
  TITLE_FULL, HIDE_COUNTS, SEC10_FIXED, GAME_SECTIONS, FINAL, PRELIM, GAME_NAMES, isRaceKey, raceDef, qualifiers,
  MOLE, MOLE_PTS, moleSchedule, moleResults, MOLE_SVG, GOLD_SVG, BOMB_SVG, howtoOf, howtoHtml,
  SLED, sledResults, spriteCanvas, drawSledObj, drawSled,
  BALLOON, balloonScore, balloonResults, BALLOON_SVG, TUG, TUG_SIDES, tugPos
, GENDER, setGenders
} from "./common.js?v=2612261152";
import { ROOM_CODE } from "./firebase-config.js?v=2612261152";
import { APP_VERSION, reloadIfOutdated } from "./common.js?v=2612261152";
import { sfx, isMuted, setMuted, bgm } from "./sound.js?v=2612261152";

const $ = (q) => document.querySelector(q);
const app = $("#app"), controls = $("#controls"), cdEl = $("#cd");

const S = { state: { phase: "lobby" }, players: {}, race: {}, game: {}, results: null, history: {}, played: {} };
let viewKey = "", view = null;
let resetArmed = false;

// 소리 켜기/끄기 버튼
const muteBtn = $("#mute");
const paintMute = () => (muteBtn.textContent = isMuted() ? "🔇 소리 꺼짐" : "🔊 소리 켜짐");
muteBtn.onclick = () => {
  setMuted(!isMuted());
  paintMute();
  if (!isMuted()) {
    sfx.click();
    if (S.state.phase === "lobby") bgm.start();
  }
};
paintMute();

window.addEventListener("pointerdown", () => {
  if (!isMuted() && S.state.phase === "lobby") bgm.start();
}, { once: true });

let knownPids = null;
db.listen("state", (v) => {
  S.state = v || { phase: "lobby" };
  if (S.state.phase !== "lobby") resetArmed = false;
  render();
});
db.listen("players", (v) => {
  setGenders(v || {});
  S.players = v || {};
  const ids = Object.keys(S.players);
  if (knownPids && S.state.phase === "lobby" && ids.some((id) => !knownPids.has(id))) sfx.join();
  knownPids = new Set(ids);
  render();
});
let raceFrame = 0;
db.listen("race", (v) => {
  S.race = v || {};
  if (S.state.phase !== "race" || raceFrame) return;
  // 위치가 초당 수백 번 들어와도 화면은 한 프레임에 한 번만 갱신
  raceFrame = requestAnimationFrame(() => { raceFrame = 0; render(); updateRace(); checkEnd(); });
});
db.listen("mole/score", (v) => { S.moleScore = v || {}; });
db.listen("sled/dist", (v) => { S.sledDist = v || {}; });
db.listen("balloon", (v) => { S.balloon = v || {}; });     // 풍선 크기 (진행 화면만 구독)
db.listen("tug/taps", (v) => { S.tugTaps = v || {}; });    // 줄다리기 걸음 수 (진행 화면만 구독)   // 두더지 점수는 따로 (휴대폰들은 구독 안 함)
db.listen("game", (v) => { S.game = v || {}; if (S.state.phase === "game") { render(); view?.update?.(); } });
// 진행 화면이 최신 버전임을 알려서, 예전 화면을 띄워 둔 휴대폰이 스스로 새로 고침하게
db.get("meta/ver").then((v) => { if (APP_VERSION && !(v > APP_VERSION)) db.set("meta/ver", APP_VERSION); else reloadIfOutdated(v); });
db.listen("played", (v) => { S.played = v || {}; if (S.state.phase === "lobby" && viewKey === "lobby") lobbyView(false); });
db.listen("history", (v) => { S.history = v || {}; if (S.state.phase === "lobby" && viewKey === "lobby") lobbyView(false); if (S.state.phase === "overall") render(true); });
db.listen("results", (v) => { S.results = v; if (S.state.phase === "result") render(true); });

const plist = () => Object.entries(S.players)
  .map(([pid, p]) => ({ pid, ...p }))
  .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const roleHolder = (role) => plist().find((p) => p.team === role);
const staffList = () => plist().filter((p) => TEAMS[p.team]);

function setControls(btns) {
  controls.innerHTML = "";
  btns.filter(Boolean).forEach((b) => {
    const el = document.createElement("button");
    el.className = `btn ${b.cls || ""}`;
    el.textContent = b.label;
    if (b.disabled) el.disabled = true, el.style.opacity = .5;
    el.onclick = (e) => { sfx.click(); b.on(e); };
    controls.appendChild(el);
  });
}

function render(force = false) {
  // 모르는 단계(다른 프로그램이 남긴 값 등)면 로비로 보여 줘서 빈 화면이 되지 않게
  if (!["lobby", "howto", "race", "game", "result", "overall"].includes(S.state.phase)) S.state = { ...S.state, phase: "lobby" };
  const st = S.state, ph = st.phase;
  const key = ph === "race" ? `race:${st.id}:${S.race.id}:${(S.race.roster || []).length}`
    : ph === "game" ? `game:${st.id}:${S.game.id === st.id}:${st.round}:${st.step}` : ph === "howto" ? `howto:${st.key}` : ph;
  if (ph !== "result") stopFireworks();
  if (ph !== "race") cdEl.innerHTML = "";
  if (finalPick && (ph === "lobby" || ph === "howto")) { viewKey = "finalpick"; return finalPickView(); }
  if (ph === "lobby") {
    if (!isMuted()) bgm.start();
    return lobbyView(key !== viewKey);
  }
  finalPick = null;
  bgm.stop();
  if (!force && key === viewKey) return;
  viewKey = key;
  view = null;
  if (ph === "race") { if (S.race.id === st.id) raceView(); else viewKey = ""; }
  else if (ph === "game") { if (S.game.id === st.id && GAMES[st.game]) view = gameView(); else viewKey = ""; }
  else if (ph === "howto") howtoView();
  else if (ph === "result") resultView();
  else if (ph === "overall") overallView();
}

// ---------- 게임 방법 안내 (게임을 누르면 먼저 보여 줘요) ----------
function openHowto(g) {
  if (!howtoOf(g.key)) return g.run();
  db.update("", { state: { phase: "howto", key: g.key, id: String(Date.now()) } });
}
function howtoView() {
  const key = S.state.key, g = gameOrder().find((x) => x.key === key), h = howtoOf(key);
  if (!g || !h) { db.update("", { state: { phase: "lobby" } }); return; }
  app.innerHTML = `<div class="rps"><div class="race-top"><h1>${g.icon} ${esc(g.name)}</h1><span class="sp"></span></div>
    <div class="howto-wrap">${howtoHtml(key)}<p class="pxtext ht-ready">📱 휴대폰에도 같은 설명이 떠 있어요 · 준비되면 시작!</p></div></div>`;
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "▶ 게임 시작", cls: "gold", on: () => g.run() }
  ]);
  sfx.start?.();
}

// ---------- 첫 화면 (로비) ----------
function joinUrl() {
  const u = new URL("index.html", location.href);
  u.search = "";
  if (ROOM !== ROOM_CODE) u.searchParams.set("room", ROOM);
  if (VARIANT !== "default") u.searchParams.set("v", VARIANT);
  if (MOCK) u.searchParams.set("mock", "");
  if (APP_VERSION) u.searchParams.set("_", String(APP_VERSION));   // QR로 들어오면 항상 최신 화면
  return u.toString();
}

function lobbyView(fresh) {
  const ps = plist();
  if (!ps.length) resetArmed = false;
  if (fresh) {
    viewKey = "lobby";
    app.innerHTML = `<div class="lobby">
      <div class="lobby-top">
        <div class="titlebox">${titleHtml()}
          <div class="counts" id="counts"></div></div>
      </div>
      <div class="qrcard"><div id="qr"></div><div class="cap">📱 QR 찍고 입장!</div></div>
      <div class="order pxbox"><div id="order"></div><div class="sb" id="scoreboard"></div></div>
      <div id="crowdWrap" style="display:contents"></div>
    </div>`;
    $("#order").onclick = (e) => {
      const li = e.target.closest("li[data-i]");
      if (!li || !plist().length) return;
      sfx.click();
      openHowto(gameOrder()[+li.dataset.i]);
    };
    if (window.QRCode) new QRCode($("#qr"), { text: joinUrl(), width: 480, height: 480, colorDark: "#1D2433", colorLight: "#ffffff" });
    else $("#qr").innerHTML = `<p style="word-break:break-all;font-size:14px">${esc(joinUrl())}</p>`;
  }
  if (HIDE_COUNTS) $("#counts").style.display = "none";
  else $("#counts").innerHTML = ROLE_KEYS.map((k) => `<span class="count" style="--c:${ROLES[k].color}">👑 ${ROLES[k].name} ${ps.some((p) => p.team === k) ? "입장" : "대기"}</span>`).join("")
    + TEAM_KEYS.map((k) =>
    `<span class="count" style="--c:${TEAMS[k].color}">${TEAMS[k].name} ${ps.filter((p) => p.team === k).length}명</span>`).join("");
  const wrap = $("#crowdWrap");
  if (!ps.length) {
    wrap.innerHTML = `<div class="empty-hint pxbox">QR을 찍고 이름을 입력하면 여기에 캐릭터가 나타나요!</div>`;
  } else {
    let crowd = $("#crowd");
    if (!crowd) { wrap.innerHTML = `<div class="crowd" id="crowd"></div>`; crowd = $("#crowd"); }
    crowd.style.setProperty("--cw", ps.length <= 20 ? "min(76px, 7vh)" : ps.length <= 40 ? "min(58px, 5.4vh)" : "min(46px, 4.3vh)");
    crowd.style.setProperty("--ctf", ps.length <= 20 ? "14px" : ps.length <= 40 ? "12px" : "11px");
    const have = new Set([...crowd.children].map((c) => c.dataset.id));
    const want = new Set(ps.map((p) => p.pid));
    [...crowd.children].forEach((c) => { if (!want.has(c.dataset.id)) c.remove(); });
    ps.forEach((p, i) => {
      const html = personHtml(p.pid, p.name, p.team, "idle", `data-team="${p.team}" style="--d:${(i % 7) * -.23}s"`);
      if (have.has(p.pid)) {
        const el = crowd.querySelector(`[data-id="${CSS.escape(p.pid)}"]`);
        if (el && (el.querySelector(".tag").textContent !== p.name || el.dataset.team !== p.team)) el.outerHTML = html;
      } else crowd.insertAdjacentHTML("beforeend", html);
    });
  }
  setControls(lobbyControls(ps));
  // 오른쪽 '게임 순서' 목록 (끝난 게임은 ✔, 다음 차례는 강조)
  const order = gameOrder();
  const next = order.find((g) => !g.spare && !S.played?.[g.key]);
  const off = !ps.length;
  $("#order").innerHTML = `<div class="order-title">게임 순서</div><div class="order-hint">${off ? "참가자가 들어오면 시작할 수 있어요" : "누르면 게임이 시작돼요"}</div><ol class="${off ? "off" : ""}">` + order.map((g, i) => {
    const done = !!S.played?.[g.key];
    const head = g.spare && !order[i - 1]?.spare ? `</ol><div class="order-title sub spare">예비 게임</div><ol class="${off ? "off" : ""}">`
      : g.sec && g.sec !== order[i - 1]?.sec ? `${i ? "</ol>" : ""}<div class="order-title sub sec">${esc(g.sec)}</div>${i ? `<ol class="${off ? "off" : ""}">` : ""}` : "";
    return `${head}<li data-i="${i}" class="${done ? "done" : g.key === next?.key ? "next" : ""}"><span class="no">${done ? "✔" : g.spare ? "예" : i + 1}</span><span class="nm">${g.icon} ${esc(g.name)}${g.solo ? `<small>개인전</small>` : ""}</span></li>`;
  }).join("") + `</ol>`;
  // 종합 점수 현황 (로비 상단)
  const ov = computeOverall(S.history);
  const sb = $("#scoreboard");
  if (SOLO && PRELIM) {   // 결승 진출자 현황 (예선 경기마다 1위)
    const q = qualifiers(S.history);
    if (sb) sb.innerHTML = `<div class="order-title sub">결승 진출자</div>` + q.map((x, i) =>
      `<div class="sb-row" style="--c:${(TEAMS[x.team] || ROLES[x.team])?.color || "#bbb"}"><span>${i + 1}. ${esc(x.label)}</span><b>${x.pid ? esc(x.name) + (x.tie ? " ⚠️" : "") : "-"}</b></div>`).join("");
    return;
  }
  if (SOLO) {   // 송년회: 개인 점수 TOP 5
    const os = computeOverallSolo(S.history, { prelimOnly: !!FINAL });
    if (sb) sb.innerHTML = os.people.length ? `<div class="order-title sub">${FINAL ? "예선 점수 TOP 5" : "개인 점수 TOP 5"}</div>` +
      os.people.slice(0, 5).map((p) => `<div class="sb-row" style="--c:${TEAMS[p.team]?.color || "#999"}"><span>${p.rank}위 ${esc(p.name)}</span><b>${p.total}점</b></div>`).join("") : "";
    return;
  }
  if (sb) sb.innerHTML = ov.games.length ? `<div class="order-title sub">종합 점수</div>` +
    ov.teams.map((t) => `<div class="sb-row" style="--c:${TEAMS[t.key].color}"><span>${t.rank}위 ${esc(t.name)}</span><b>${t.total}점</b></div>`).join("") : "";
}

// 게임 순서 목록: 버전 설정(GAME_ORDER)이 있으면 그 순서, 예비 게임(GAME_SPARE)은 아래에 따로
function gameOrder() {
  const all = [
    { key: "race", icon: "🏃", name: "100M 달리기", run: () => startRace("race") },
    { key: "race-shake", icon: "📳", name: "100M 달리기 (흔들기)", run: () => startRace("race-shake") },
    ...ROLE_KEYS.map((k, i) => ({ key: historyKey("rps", k), icon: i ? "✋" : "✊", name: `${ROLES[k].name}을 이겨라`, run: () => startGame("rps", k) })),
    { key: "oddeven", icon: "⚪", name: "홀짝 맞히기", run: () => startGame("oddeven") },
    { key: "cup", icon: "🥤", name: "컵 아래 숨기기", run: () => startGame("cup") },
    { key: "nunchi", icon: "👀", name: "눈치 게임", run: () => startGame("nunchi") },
    { key: "sec10", icon: "⏱️", name: "10초 맞히기", run: () => startGame("sec10") },
    { key: "rpss", icon: "🤖", name: "가위바위보 서바이벌", solo: !SOLO, run: () => startGame("rpss") },
    { key: "mole", icon: "🔨", name: "두더지 잡기", run: () => startGame("mole") },
    { key: "sled", icon: "🛷", name: "눈썰매 레이스", run: () => startGame("sled") },
    { key: "balloon", icon: "🎈", name: "풍선 터뜨리기", run: () => startGame("balloon") },
    { key: "tug", icon: "🪢", name: "줄다리기", run: () => startGame("tug") }
  ];
  const pick = (keys) => keys.map((k) => {
    const d = isRaceKey(k) && raceDef(k);
    const g = all.find((x) => x.key === k) || (d && { key: k, run: () => startRace(k) });
    if (!g) return null;
    const nm = GAME_NAMES[k];
    return { ...g, icon: nm?.icon || (d ? (d.mode === "shake" ? "📳" : d.final ? "🏆" : "🏃") : g.icon), name: nm?.list || d?.list || g.name, solo: nm ? false : g.solo };
  }).filter(Boolean);
  const main = GAME_SECTIONS ? GAME_SECTIONS.flatMap((sec) => pick(sec.keys).map((g) => ({ ...g, sec: sec.title })))
    : GAME_ORDER ? pick(GAME_ORDER) : all.filter((g) => !["race-shake", "mole", "sled", "balloon", "tug"].includes(g.key));
  const spare = pick(GAME_SPARE).map((g) => ({ ...g, spare: true }));
  return [...main, ...spare];
}

function lobbyControls(ps) {
  const off = !ps.length;
  return [
    { label: resetArmed ? "한 번 더 누르면 모두 내보내요" : "참가자 초기화", cls: resetArmed ? "ghost red" : "ghost", on: () => {
      if (!resetArmed) { resetArmed = true; setControls(lobbyControls(ps)); return; }
      resetArmed = false;
      db.update("", { players: null, race: null, game: null, results: null, history: null, played: null, state: { phase: "lobby" } });
    } },
    { label: FINAL ? `🏁 예선 결과 · 결승 진출자 발표 (${Object.keys(S.history || {}).filter((k) => (PRELIM || []).includes(k)).length}경기)` : `🏆 종합 결과 발표 (${Object.keys(S.history || {}).length}게임)`, cls: "red", disabled: !Object.keys(S.history || {}).length, on: () => db.update("", { state: { phase: "overall", id: String(Date.now()) } }) }
  ];
}

// ---------- 100M 달리기 ----------
const START_PCT = 6, FINISH_PCT = 84;
const goalNow = () => S.race.goal || RACE_M;
const xOf = (m) => START_PCT + (Math.min(m, goalNow()) / goalNow()) * (FINISH_PCT - START_PCT);
// 골인한 사람은 결승선 뒤 공간에 3줄로 비켜서기 (겹치지 않게)
const finX = (rank) => FINISH_PCT + 4 + ((rank - 1) % 3) * 4;

async function startRace(key = "race", picked = null) {
  const d = raceDef(key);
  if (d.final && FINAL && !picked) { openFinalPick(key); return; }   // 결승: 먼저 출전 선수 고르기
  const roster = picked || plist().filter((p) => !d.teams || d.teams.includes(p.team)).map((p) => p.pid);
  if (!roster.length) return;
  const id = String(Date.now());
  const startAt = db.now() + (d.mode === "shake" ? 6000 : 4000);   // 흔들기는 센서 켤 시간을 조금 더
  const kind = d.final ? "final" : d.test ? "test" : d.teams ? "heat" : "all";
  finalPick = null;
  await db.update("", { race: { id, roster, key: d.key, mode: d.mode, goal: d.goal, title: d.name, kind }, results: null, state: { phase: "race", id, startAt } });
}

// ---------- 결승 출전 선수 고르기 (예선 점수 순, 상위 N명 미리 선택) ----------
let finalPick = null;
function openFinalPick(key) {
  let sel;
  if (PRELIM) sel = new Set(qualifiers(S.history).map((q) => q.pid).filter((p) => p && S.players[p]));
  else {
    const os = computeOverallSolo(S.history, { prelimOnly: true });
    sel = new Set(os.people.filter((p) => S.players[p.pid] && TEAMS[S.players[p.pid].team]).slice(0, FINAL.size).map((p) => p.pid));
  }
  finalPick = { key, sel };
  viewKey = "";
  render(true);
}
function finalPickView() {
  const os = computeOverallSolo(S.history, { prelimOnly: true });
  const pts = Object.fromEntries(os.people.map((p) => [p.pid, p]));
  const q = PRELIM ? qualifiers(S.history) : [];
  const qOf = Object.fromEntries(q.filter((x) => x.pid).map((x) => [x.pid, x]));
  const { key, sel } = finalPick;
  const d = raceDef(key);
  const ps = plist().filter((p) => TEAMS[p.team] || ROLES[p.team]).sort((a, b) => (qOf[b.pid] ? 1 : 0) - (qOf[a.pid] ? 1 : 0)
    || (pts[b.pid]?.total || 0) - (pts[a.pid]?.total || 0) || (pts[b.pid]?.wins || 0) - (pts[a.pid]?.wins || 0));
  const n = sel.size;
  const tie = q.some((x) => x.tie), missing = q.filter((x) => !x.played).map((x) => x.label);
  const k = FINAL.size;
  app.innerHTML = `<div class="result team-result finalpick">
    <span class="kicker">🏆 ${esc(d.name)}</span>
    <div class="headline pxtext">결승 진출자 ${n}명</div>
    <p class="pxbox fp-help">${missing.length ? `⚠️ 아직 안 한 예선: ${esc(missing.join(", "))} · ` : ""}${tie ? "⚠️ 1위 동점인 예선이 있어요. 진출자를 직접 확인해 주세요 · " : ""}${PRELIM ? `예선 경기마다 1위가 미리 골라져 있어요 (${k}명)` : "예선 점수 순서예요"}. 이름을 눌러 넣거나 뺄 수 있어요</p>
    <div class="fp-grid">${ps.map((p) => {
      const r = pts[p.pid], qq = qOf[p.pid];
      return `<button class="fp ${sel.has(p.pid) ? "on" : ""}" data-pid="${esc(p.pid)}">
        <span class="fp-rk">${qq ? `${esc(qq.label)} 1위` : r ? `${r.total}점` : "-"}</span>${personHtml(p.pid, p.name, p.team, sel.has(p.pid) ? "cheer" : "idle")}
        <span class="fp-pt">${qq?.r > 1 ? `(${qq.r}위 · 중복 대신)` : ""}</span></button>`;
    }).join("") || `<p class="pxbox fp-help">입장한 직원이 없어요</p>`}</div>
  </div>`;
  app.querySelectorAll(".fp").forEach((b) => (b.onclick = () => {
    sfx.click();
    const id = b.dataset.pid;
    if (sel.has(id)) sel.delete(id); else sel.add(id);
    finalPickView();
  }));
  setControls([
    { label: "취소", cls: "ghost", on: () => { finalPick = null; viewKey = ""; render(true); } },
    { label: `🏃 결승 출발 (${n}명)`, cls: "gold", disabled: !n, on: () => startRace(key, [...sel]) }
  ]);
}

let raceTimer = null, finCount = 0, trackW = 1000, lastX = {};
// 달리기 연출: 움직이면 흙먼지(.moving), 빠르면 속도선 + 몸 앞으로 기울이기(.fast)
const moveAt = {}, speed = {};
const moveRunner = (el, pid, pct) => {
  const x = Math.round((pct / 100) * trackW);
  if (lastX[pid] === x) return;   // 같은 자리면 다시 그리지 않음
  const now = performance.now();
  if (lastX[pid] != null && moveAt[pid]) speed[pid] = (x - lastX[pid]) / Math.max(30, now - moveAt[pid]) / Math.max(1, trackW) * 1000;   // 초당 트랙 비율
  moveAt[pid] = now;
  lastX[pid] = x;
  el.style.transform = `translate(calc(${x}px - 62%), -100%)`;
};
function raceView() {
  const roster = S.race.roster || [];
  const n = Math.max(roster.length, 1);
  finCount = Object.keys(S.race.finish || {}).length;
  app.innerHTML = `<div class="race">
    <div class="race-top"><h1>${S.race.mode === "shake" ? "📳" : S.race.kind === "final" ? "🏆" : "🏃"} ${esc(S.race.title || "100M 달리기")}</h1><span class="sp"></span>
      <span class="done" id="done"></span><span class="clock" id="clk">0.00</span></div>
    <div class="track" id="track" style="--s:${START_PCT}%;--f:${FINISH_PCT}%">
      <div class="finzone"></div><div class="startline"></div><div class="finishline"></div>
      ${[0, 25, 50, 75].map((m) => `<span class="meter" style="left:${xOf(m)}%">${m}m</span>`).join("")}
    </div></div>`;
  const track = $("#track");
  const H = track.clientHeight;
  // 레인 없이 트랙 전체에 흩어져 달리기: 인원이 많을수록 캐릭터를 작게
  const rw = Math.min(n <= 6 ? 120 : n <= 15 ? 76 : n <= 35 ? 60 : 50, H / (n <= 6 ? 3.6 : 5));
  const rf = Math.max(10, Math.min(n <= 6 ? 24 : 15, rw * 0.22));
  track.style.setProperty("--rw", `${rw}px`);
  track.style.setProperty("--rf", `${rf}px`);
  const bodyH = rw * (22 / 16) + rf * 1.6 + 10;
  const top = bodyH + 8, bottom = H - 10;
  const hsh = (x) => [...x].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381);
  const order = [...roster].sort((a, b) => hsh(a) - hsh(b));
  order.forEach((pid, i) => {
    const p = S.players[pid] || { name: "?", team: "" };
    const frac = n === 1 ? 0.5 : i / (n - 1);
    const jitter = ((hsh(pid + "y") % 100) / 100 - 0.5) * Math.min(14, (bottom - top) / n);
    const y = Math.round(top + frac * (bottom - top) + jitter);
    track.insertAdjacentHTML("beforeend",
      `<div class="runner" id="r-${CSS.escape(pid)}" style="top:${y}px;z-index:${10 + y}"><i class="streak"></i><i class="dust"></i>${personHtml(pid, p.name, p.team, "idle")}</div>`);
  });
  trackW = track.clientWidth;
  lastX = {};
  setControls([
    { label: "로비로 (취소)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" }, race: null }) },
    { label: "지금 종료하고 결과 보기", cls: "red", on: () => endRace() }
  ]);
  updateRace();
  requestAnimationFrame(() => requestAnimationFrame(() => track.classList.add("go")));   // 처음 자리 잡을 땐 미끄러지지 않게
  clearInterval(raceTimer);
  raceTimer = setInterval(raceTick, 50);
}

// 3·2·1 카운트다운 표시 + 소리 (100M·10초 맞히기 공용)
function countdown(startAt, goLabel) {
  const left = startAt - db.now();
  const label = left > 0 ? String(Math.ceil(left / 1000)) : left > -900 ? goLabel : "";
  if (cdEl.dataset.v !== label) {
    cdEl.dataset.v = label;
    cdEl.innerHTML = label ? `<b class="pxtext">${label}</b>` : "";
    if (label && label !== goLabel) sfx.beep();
    else if (label === goLabel) sfx.go();
  }
  return left;
}

function raceTick() {
  if (S.state.phase !== "race") { clearInterval(raceTimer); cdEl.innerHTML = ""; return; }
  const now = performance.now();
  document.querySelectorAll("#track .runner").forEach((r) => {
    const pid = r.id.slice(2), fin = r.classList.contains("fin");
    const moving = !fin && now - (moveAt[pid] || 0) < 450, fast = moving && (speed[pid] || 0) > 0.09;
    if (r.classList.contains("moving") !== moving) r.classList.toggle("moving", moving);
    if (r.classList.contains("fast") !== fast) r.classList.toggle("fast", fast);
  });
  const left = countdown(S.state.startAt, "출발!");
  const el = $("#clk");
  if (el) el.textContent = fmt(Math.max(0, -left)).replace("초", "");
}

function updateRace() {
  const roster = S.race.roster || [];
  const pos = S.race.pos || {}, fin = S.race.finish || {};
  const order = Object.entries(fin).sort((a, b) => a[1] - b[1]).map(([pid]) => pid);
  if (order.length > finCount) { finCount = order.length; sfx.goal(); }
  const started = db.now() >= (S.state.startAt || 0);
  roster.forEach((pid) => {
    const r = document.getElementById(`r-${CSS.escape(pid)}`);
    if (!r) return;
    const rk = order.indexOf(pid);
    moveRunner(r, pid, rk >= 0 ? finX(rk + 1) : xOf(pos[pid] || 0));
    if (r.classList.contains("fin") !== rk >= 0) r.classList.toggle("fin", rk >= 0);
    const person = r.querySelector(".person");
    const mode = fin[pid] != null ? "cheer" : started ? "run" : "idle";
    if (!person.classList.contains(mode)) person.classList.remove("idle", "run", "cheer"), person.classList.add(mode);
    if (rk >= 0 && !r.querySelector(".rank")) r.insertAdjacentHTML("beforeend", `<span class="rank">${rk + 1}</span>`);
  });
  const d = $("#done");
  if (d && d.dataset.n !== String(order.length)) d.dataset.n = String(order.length), d.textContent = `결승 통과 ${order.filter((p) => roster.includes(p)).length} / ${roster.length}명`;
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
  const d = raceDef(S.race.key || "race");
  const results = { ...computeResults(S.race.roster || [], S.players, fin, endMs), mode: d.mode, key: d.key, title: S.race.title || d.name, raceKind: S.race.kind || "all" };
  const hk = d.key;
  await db.update("", { results, ...(d.test ? {} : { [`history/${hk}`]: historyEntry(results) }), [`played/${hk}`]: true, state: { phase: "result", id: S.state.id } });
}

// ---------- 라운드형 게임 공통 ----------
async function startGame(game, mode = null) {
  const id = String(Date.now());
  const st = ["sec10", "mole", "sled", "balloon", "tug"].includes(game)
    ? { phase: "game", game, id, round: 1, step: "setup" }
    : { phase: "game", game, mode, id, round: 1, step: "pick", endAt: db.now() + GAMES[game].sec * 1000 };
  const g = { id, game, mode };
  if (game === "rpss") g.alive = Object.fromEntries(plist().map((p) => [p.pid, true]));   // 입장한 모두가 개인으로 참가
  if (game === "tug") g.sides = splitSides();
  await db.update("", { game: g, results: null, state: st });
}
const R_ = (n = S.state.round) => S.game?.rounds?.[`r${n}`] || {};
const roleName = (r) => ROLES[r]?.name || "";
const nextRoundState = () => {
  const st = S.state, n = st.round + 1;
  return st.game === "sec10" ? { ...st, round: n, step: "setup" } : { ...st, round: n, step: "pick", endAt: db.now() + GAMES[st.game].sec * 1000 };
};
async function finishGame() {
  const st = S.state;
  const results = computeGameResults(st.game, st.mode, S.players, S.game?.rounds || {});
  await db.update("", { results, [`history/${historyKey(st.game, st.mode)}`]: historyEntry(results), [`played/${historyKey(st.game, st.mode)}`]: true, state: { phase: "result", id: st.id } });
}
function roundControls(revealed) {
  const st = S.state, last = st.round >= GAMES[st.game].rounds;
  return [
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    revealed
      ? (last ? { label: "🏆 최종 결과 보기", cls: "gold", on: finishGame }
              : { label: `다음 라운드 (ROUND ${st.round + 1})`, cls: "gold", on: () => db.update("", { state: nextRoundState() }) })
      : null
  ];
}
const header = (extra = "") => {
  const st = S.state;
  return `<div class="race-top"><h1>${GAMES[st.game].icon} ${esc(gameTitle(st.game, st.mode))}</h1><span class="sp"></span>
    <span class="done">ROUND ${st.round}${GAMES[st.game].solo ? "" : ` / ${GAMES[st.game].rounds}`}${extra}</span><span class="clock" id="clk"></span></div>`;
};

function gameView() {
  const st = S.state;
  if (st.game === "mole") return st.step === "setup" ? moleSetupView() : moleRunView();
  if (st.game === "sled") return st.step === "setup" ? sledSetupView() : sledRunView();
  if (st.game === "balloon") return st.step === "setup" ? balloonSetupView() : st.step === "run" ? balloonRunView() : balloonRevealView();
  if (st.game === "tug") return st.step === "setup" ? tugSetupView() : tugRunView();
  if (st.game === "sec10") return st.step === "setup" ? secSetupView() : st.step === "run" ? secRunView() : secRevealView();
  if (st.game === "rpss") return st.step === "reveal" ? survRevealView() : survPickView();
  return st.step === "reveal" ? choiceRevealView() : choicePickView();
}

// 보기 하나를 그림 (가위바위보 손 · 홀짝 · 컵 · 눈치 보기)
function optionVisual(game, opt, { size = "m", lifted = false, ball = false } = {}) {
  if (game === "cup") return cupHtml(null, { lifted, ball, color: opt.color });   // 번호 없이 색깔로만
  if (game === "nunchi") return `<div class="opt-text ${size}">${esc(opt.label)}</div>`;
  return `<div class="opt-icon ${size}">${opt.icon}</div><div class="opt-label">${esc(opt.label)}</div>`;
}

// 라운드 안내 문구
function promptOf(game, mode, n) {
  const who = answerersOf(game, mode, n).map(roleName).join("·");
  if (game === "rps") return { big: `${who}을 이겨라!`, sub: `이기면 <b>${n}점</b>` };
  if (game === "oddeven") return { big: `${who}의 선택은 홀? 짝?`, sub: `맞히면 <b>${n}점</b>` };
  if (game === "cup") return { big: `${who}이 숨긴 공은 어느 컵?`, sub: `맞히면 <b>${n}점</b>` };
  return { big: `Q${n}. ${NUNCHI_QS[n - 1]?.q || ""}`, sub: rolePtsText("과 같으면", (x) => `<b>${x}</b>`) };
}

function choicePickView() {
  const st = S.state, n = st.round, roles = answerersOf(st.game, st.mode, n);
  const p = promptOf(st.game, st.mode, n);
  const opts = optionsOf(st.game, n);
  app.innerHTML = `<div class="rps">${header()}
    <div class="rps-body">
      <div class="rps-boss ${roles.length > 1 ? "two" : ""}">${roles.map((r) => {
        const h = roleHolder(r);
        return `<div class="ans-who">${h ? personHtml(h.pid, h.name, h.team, "idle") : `<div class="pxbox" style="padding:12px">${roleName(r)} 미입장<br><span class="muted">${st.game === "nunchi" ? "이 분 점수는 없어요" : "컴퓨터가 대신 내요"}</span></div>`}
          <p class="rps-status pxbox" id="ans-${r}"></p></div>`; }).join("")}</div>
      <div class="rps-info">
        <p class="pxtext rps-big ${st.game === "nunchi" ? "q" : ""}">${esc(p.big)}</p>
        ${st.game === "cup" ? `<div class="cups" style="--cupw:clamp(70px,6.5vw,112px)">${opts.map((o) => optionVisual("cup", o)).join("")}</div>` : ""}
        ${st.game === "nunchi" ? `<div class="nunchi-opts">${opts.map((o) => `<span class="pxbox">${esc(o.label)}</span>`).join("")}</div>` : ""}
        <p class="pxbox rps-pts">${p.sub}</p>
        <p class="pxbox rps-cnt" id="cnt"></p>
      </div></div></div>`;
  setControls([...roundControls(false), { label: "지금 마감하고 공개", cls: "red", on: () => revealRound() }]);
  sfx.start();
  let lastSec = null;
  const update = () => {
    const rd = R_(), staff = staffList();
    roles.forEach((r) => { const el = $(`#ans-${r}`); if (el) el.textContent = rd.ans?.[r] ? `${roleName(r)} 선택 완료 ✅` : `${roleName(r)} 고르는 중…`; });
    $("#cnt").textContent = `낸 사람 ${staff.filter((x) => rd.picks?.[x.pid]).length} / ${staff.length}명`;
  };
  update();
  return {
    update,
    tick() {
      const sec = Math.max(0, Math.ceil((st.endAt - db.now()) / 1000));
      $("#clk").textContent = sec;
      if (sec !== lastSec) { if (sec > 0 && sec <= 3) sfx.tick(); lastSec = sec; }
    }
  };
}

let revealing = "";
async function revealRound() {
  const st = S.state;
  if (st.phase !== "game" || st.step !== "pick") return;
  const k = `${st.id}:${st.round}`;
  if (revealing === k) return;
  revealing = k;
  const up = { state: { ...st, step: "reveal" } };
  const rd = R_();
  // 답을 낼 분이 안 고르셨으면 컴퓨터가 대신 (눈치 게임은 답 없음 처리)
  if (st.game !== "nunchi") {
    answerersOf(st.game, st.mode, st.round).forEach((r) => {
      if (!rd.ans?.[r]) {
        const opts = optionsOf(st.game, st.round);
        up[`game/rounds/r${st.round}/ans/${r}`] = opts[Math.floor(Math.random() * opts.length)].key;
        up[`game/rounds/r${st.round}/auto/${r}`] = true;
      }
    });
  }
  await db.update("", up);
}

// 정답자 표시: 12명까지는 캐릭터와 이름을 크게, 그보다 많으면 과(팀)별 인원으로
const WINNER_CHAR_MAX = 12;
function winnersHtml(who) {
  if (!who.length) return "";
  if (who.length <= WINNER_CHAR_MAX) {
    const size = who.length <= 4 ? "xl" : who.length <= 8 ? "l" : "m";
    return `<div class="winners ${size}">${who.map((p) => personHtml(p.pid, p.name, p.team, "cheer")).join("")}</div>`;
  }
  const byTeam = TEAM_KEYS.map((k) => ({ k, n: who.filter((p) => p.team === k).length })).filter((t) => t.n);
  return `<div class="team-counts">${byTeam.map((t) =>
    `<div class="tc" style="--c:${TEAMS[t.k].color}"><span class="tc-name">${esc(TEAMS[t.k].name)}</span><b>${t.n}명</b></div>`).join("")}</div>`;
}

function choiceRevealView() {
  const st = S.state, n = st.round, game = st.game, roles = answerersOf(game, st.mode, n);
  const rd = R_(), ans = rd.ans || {}, staff = staffList();
  const opts = optionsOf(game, n);
  const holderHtml = (r) => { const h = roleHolder(r); return h ? personHtml(h.pid, h.name, h.team, "idle") : ""; };
  const ansBox = roles.map((r) => {
    const o = opts.find((x) => x.key === ans[r]);
    return `<div class="rps-ans pxbox">${holderHtml(r)}
      <div><div class="muted">${roleName(r)}의 선택${rd.auto?.[r] ? " (컴퓨터 대신)" : ""}</div>
      ${o ? (game === "cup" ? `<div class="ans-cup" style="--cupw:clamp(64px,5.6vw,96px)">${cupHtml(null, { lifted: true, ball: true, color: o.color })}<span class="opt-text m" style="color:${o.color}">${esc(o.label)}</span></div>` : optionVisual(game, o, { size: "l" })) : `<div class="opt-text m">답 없음</div>`}</div></div>`;
  }).join("");
  const col = (o) => {
    const who = staff.filter((p) => rd.picks?.[p.pid] === o.key);
    const pts = scoreChoice(game, st.mode, n, ans, o.key);
    let label, cls;
    if (game === "rps") {
      const a = ans[st.mode];
      cls = beats(o.key, a) ? "win" : beats(a, o.key) ? "lose" : "draw";
      label = cls === "win" ? `이김 +${n}점` : cls === "lose" ? "짐" : "비김";
    } else if (game === "nunchi") {
      const tags = ROLE_KEYS.filter((k) => o.key === ans[k]).map((k) => `${ROLES[k].name} +${NUNCHI_PTS[k]}`);
      cls = pts > 0 ? "win" : "lose"; label = tags.length ? tags.join(" · ") : "0점";
    } else { cls = pts > 0 ? "win" : "lose"; label = pts > 0 ? `정답 +${pts}점` : "땡"; }
    // 컵 숨기기는 컵 그림·번호 대신 칸 전체를 컵 색깔로 칠해서 구분
    const cupStyle = game === "cup" ? ` style="--cc:${o.color};--ct:${o.tint}"` : "";
    return `<div class="rps-col ${cls} ${game === "cup" ? "cupcol" : ""}"${cupStyle}>
      ${game === "cup" ? "" : optionVisual(game, o)}
      <div class="hc">${who.length}명</div><div class="hr">${label}</div>
      ${cls === "win" ? winnersHtml(who) : ""}</div>`;
  };
  const none = staff.filter((p) => !rd.picks?.[p.pid]).length;
  app.innerHTML = `<div class="rps">${header(" 결과")}
    <div class="rps-reveal pending" id="rv">
      ${game === "nunchi" ? `<p class="pxtext rps-big q" style="font-size:clamp(24px,2.6vw,44px)">${esc(NUNCHI_QS[n - 1]?.q || "")}</p>` : ""}
      <div class="ans-row">${ansBox}</div>
      <div class="rps-cols" style="grid-template-columns:repeat(${opts.length},1fr)${game === "cup" ? ";--cupw:clamp(56px,5vw,86px)" : ""}">${opts.map(col).join("")}</div>
      ${none ? `<p class="muted pxbox" style="padding:4px 10px;margin:0">안 낸 사람 ${none}명</p>` : ""}
    </div></div>`;
  // 북소리 → 짠! 하고 공개
  sfx.drumroll(1.1);
  setTimeout(() => { $("#rv")?.classList.remove("pending"); sfx.reveal(); }, 1150);
  setControls(roundControls(true));
  return { update() { if (roles.some((r) => (R_().ans || {})[r] !== ans[r])) { viewKey = ""; render(); } } };
}

// ---------- 10초 맞히기 ----------
function secSetupView() {
  const st = S.state;
  if (SEC10_FIXED) {   // 모두 같은 목표: 감으로 10초
    app.innerHTML = `<div class="rps">${header()}
      <div class="sec-run">
        <div class="hourglass pxtext">⏱️</div>
        <p class="pxtext rps-big">감으로 ${SEC10_FIXED}초!</p>
        <p class="pxbox rps-pts">시작 신호가 나면 시계 없이 속으로 세다가<br><b>딱 ${SEC10_FIXED}초</b>라고 생각될 때 STOP!</p>
        <p class="pxbox rps-cnt">${SEC10_FIXED}초에 가장 가까운 순서로 1위 ${RANK_PTS[1]}점 · 2위 ${RANK_PTS[2]}점 · 3위 ${RANK_PTS[3]}점</p>
      </div></div>`;
    setControls([
      { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
      { label: "⏱️ 시작!", cls: "gold", on: startSecRun }
    ]);
    sfx.start();
    return {};
  }
  app.innerHTML = `<div class="rps">${header()}
    <div class="rps-body">
      <div class="rps-boss ${ROLE_KEYS.length > 1 ? "two" : ""}">${ROLE_KEYS.map((r) => { const h = roleHolder(r);
        return `<div class="ans-who">${h ? personHtml(h.pid, h.name, h.team, "idle") : `<div class="pxbox" style="padding:12px">${roleName(r)} 미입장<br><span class="muted">시작하면 컴퓨터가 정해요</span></div>`}
          <p class="rps-status pxbox" id="ans-${r}"></p></div>`; }).join("")}</div>
      <div class="rps-info">
        <p class="pxtext rps-big">⏱️ 10초 맞히기</p>
        <p class="pxbox rps-pts">${ROLE_LABEL}이 <b>${SEC10.min}~${SEC10.max}초</b> 사이 비밀 목표 시간을 정해요</p>
        <p class="pxbox rps-cnt">시계 없이 감으로 누르세요!<br>${rolePtsText(" 목표에 가장 가까우면", (x) => `<b>${x}</b>`)}</p>
      </div></div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "⏱️ 시작!", cls: "gold", on: startSecRun }
  ]);
  sfx.start();
  const update = () => ROLE_KEYS.forEach((r) => { const el = $(`#ans-${r}`); if (el) el.textContent = R_().target?.[r] != null ? `${roleName(r)} 목표 결정 ✅` : `${roleName(r)} 정하는 중…`; });
  update();
  return { update };
}

async function startSecRun() {
  const st = S.state, up = {};
  if (!SEC10_FIXED) ROLE_KEYS.forEach((r) => {
    if (R_().target?.[r] == null) {
      up[`game/rounds/r${st.round}/target/${r}`] = SEC10.min + Math.round(Math.random() * (SEC10.max - SEC10.min) * 2) / 2;
      up[`game/rounds/r${st.round}/auto/${r}`] = true;
    }
  });
  const startAt = db.now() + 4000;
  up.state = { ...st, step: "run", startAt, endAt: startAt + SEC10.limit * 1000 };
  await db.update("", up);
}

function secRunView() {
  const st = S.state;
  app.innerHTML = `<div class="rps">${header()}
    <div class="sec-run">
      <div class="hourglass pxtext">⏳</div>
      <p class="pxtext rps-big">속으로 세는 중…</p>
      <p class="pxbox rps-cnt" id="cnt"></p>
    </div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 마감하고 공개", cls: "red", on: () => revealSec() }
  ]);
  let pressed = Object.keys(R_().press || {}).length;
  const update = () => {
    const staff = staffList(), pr = R_().press || {};
    const cnt = staff.filter((p) => pr[p.pid] != null).length;
    $("#cnt").textContent = `누른 사람 ${cnt} / ${staff.length}명`;
    if (Object.keys(pr).length > pressed) { pressed = Object.keys(pr).length; sfx.stop(); }
    if (staff.length && cnt >= staff.length && db.now() > st.startAt) setTimeout(revealSec, 900);
  };
  update();
  return { update, tick() { countdown(st.startAt, "시작!"); if (db.now() > st.endAt + 500) revealSec(); } };
}

async function revealSec() {
  const st = S.state;
  if (st.phase !== "game" || st.game !== "sec10" || st.step !== "run") return;
  const k = `${st.id}:${st.round}`;
  if (revealing === k) return;
  revealing = k;
  cdEl.innerHTML = "";
  await db.update("", { state: { ...st, step: "reveal" } });
}

function secRevealView() {
  const st = S.state, rd = R_(), staff = staffList();
  const { best } = sec10RoundPts(rd, staff.map((p) => p.pid));
  const maxS = SEC10_FIXED ? SEC10_FIXED * 2 : SEC10.limit;
  const pct = (sec) => Math.max(0, Math.min(100, (sec / maxS) * 100));
  if (SEC10_FIXED) return secFixedReveal(rd, staff, best.fixed, pct, maxS);
  const name = (pid) => S.players[pid]?.name || "?";
  const marks = staff.filter((p) => rd.press?.[p.pid] != null).map((p) => {
    const sec = rd.press[p.pid] / 1000;
    const win = ROLE_KEYS.some((k) => best[k]?.who.includes(p.pid));
    return `<i class="dot ${win ? "win" : ""}" title="${esc(p.name)}" style="left:${pct(sec)}%;background:${TEAMS[p.team].color}"></i>`;
  }).join("");
  const line = (r) => rd.target?.[r] != null ? `<div class="tline ${r}" style="left:${pct(rd.target[r])}%"><span>${roleName(r)} ${rd.target[r]}초</span></div>` : "";
  const winBox = (r) => {
    const b = best[r];
    const t = rd.target?.[r];
    if (t == null) return "";
    const who = b?.who || [];
    return `<div class="rps-col win">
      <div class="muted">${roleName(r)} 목표${rd.auto?.[r] ? " (컴퓨터)" : ""}</div><div class="hc">${t}초</div>
      <div class="hr">${who.length ? `가장 가까운 사람 +${SEC10.pts[r]}점` : "누른 사람 없음"}</div>
      <div class="winners">${who.map((pid) => { const p = S.players[pid]; return personHtml(pid, p?.name || "?", p?.team || "", "cheer"); }).join("")}</div>
      <div class="sb">${who.map((pid) => `${esc(name(pid))} ${(rd.press[pid] / 1000).toFixed(2)}초`).join(", ")}${who.length ? ` (${b.diff.toFixed(2)}초 차이)` : ""}</div></div>`;
  };
  app.innerHTML = `<div class="rps">${header(" 결과")}
    <div class="rps-reveal pending" id="rv">
      <div class="timeline pxbox"><div class="tl-bar">${[0, 5, 10, 15, 20, 25, 30].map((s) => `<span class="tick" style="left:${pct(s)}%">${s}초</span>`).join("")}
        ${ROLE_KEYS.map(line).join("")}${marks}</div></div>
      <div class="rps-cols" style="grid-template-columns:repeat(${ROLE_KEYS.length},1fr)">${ROLE_KEYS.map(winBox).join("")}</div>
    </div></div>`;
  sfx.drumroll(1.1);
  setTimeout(() => { $("#rv")?.classList.remove("pending"); sfx.reveal(); }, 1150);
  setControls(roundControls(true));
  return {};
}

// 감으로 10초: 목표선 하나 + 가까운 순서 1·2·3위
function secFixedReveal(rd, staff, b, pct, maxS) {
  const rows = b?.rows || [];
  const top = rows.filter((r) => r.rank <= 3);
  const marks = rows.map((r) => {
    const p = S.players[r.pid];
    return `<i class="dot ${r.rank <= 3 ? "win" : ""}" title="${esc(p?.name || "")}" style="left:${pct(r.t / 1000)}%;background:${TEAMS[p?.team]?.color || "#999"}"></i>`;
  }).join("");
  const ticks = [0, 5, 10, 15, 20].filter((s) => s <= maxS);
  const col = (k) => {
    const g = top.filter((r) => r.rank === k);
    if (!g.length) return "";
    return `<div class="rps-col win">
      <div class="hc">${["", "🥇", "🥈", "🥉"][k]} ${k}위 <span class="muted">+${RANK_PTS[k]}점</span></div>
      <div class="winners ${g.length <= 2 ? "xl" : "l"}">${g.map((r) => { const p = S.players[r.pid]; return personHtml(r.pid, p?.name || "?", p?.team || "", "cheer"); }).join("")}</div>
      <div class="sb">${g.map((r) => `${esc(S.players[r.pid]?.name || "?")} ${(r.t / 1000).toFixed(2)}초`).join(", ")} (${g[0].diff.toFixed(2)}초 차이)</div></div>`;
  };
  const cols = [1, 2, 3].map(col).filter(Boolean);
  app.innerHTML = `<div class="rps">${header(" 결과")}
    <div class="rps-reveal pending" id="rv">
      <div class="timeline pxbox"><div class="tl-bar">${ticks.map((s) => `<span class="tick" style="left:${pct(s)}%">${s}초</span>`).join("")}
        <div class="tline guk" style="left:${pct(SEC10_FIXED)}%"><span style="top:-6px;left:50%;transform:translate(-50%,-100%)">목표 ${SEC10_FIXED}초</span></div>${marks}</div></div>
      ${cols.length ? `<div class="rps-cols" style="grid-template-columns:repeat(${cols.length},1fr);align-items:start">${cols.join("")}</div>`
        : `<p class="pxbox rps-cnt">누른 사람이 없어요</p>`}
    </div></div>`;
  sfx.drumroll(1.1);
  setTimeout(() => { $("#rv")?.classList.remove("pending"); sfx.reveal(); }, 1150);
  setControls(roundControls(true));
  return {};
}

// ---------- 두더지 잡기 (진행 화면) ----------
function moleSetupView() {
  app.innerHTML = `<div class="rps">${moleHeader()}
    <div class="sec-run mole-intro">
      <div class="mole-row">${MOLE_SVG}${GOLD_SVG}${BOMB_SVG}</div>
      <p class="pxtext rps-big">${MOLE.sec}초 동안 두더지를 잡아라!</p>
      <p class="pxbox rps-pts">각자 휴대폰에 똑같은 두더지가 동시에 튀어나와요<br>두더지 <b>+${MOLE_PTS.mole}</b> · 황금 두더지 <b>+${MOLE_PTS.gold}</b> · 폭탄 <b>${MOLE_PTS.bomb}</b></p>
    </div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔨 시작!", cls: "gold", on: startMoleRun }
  ]);
  sfx.start();
  return {};
}
const moleHeader = () => `<div class="race-top"><h1>${GAMES.mole.icon} ${esc(GAMES.mole.name)}</h1><span class="sp"></span><span class="clock" id="clk"></span></div>`;
async function startMoleRun() {
  const st = S.state;
  const startAt = db.now() + 4000;
  await db.update("", { mole: null, state: { ...st, step: "run", seed: Math.floor(Math.random() * 2 ** 31), startAt, endAt: startAt + MOLE.sec * 1000 } });
}
let moleFinishing = false;
async function finishMole() {
  if (moleFinishing) return;
  moleFinishing = true;
  const results = moleResults(S.players, S.moleScore);
  await db.update("", { results, "history/mole": historyEntry(results), "played/mole": true, state: { phase: "result", id: S.state.id } });
  moleFinishing = false;
}
function moleRunView() {
  const st = S.state;
  const pops = moleSchedule(st.seed);
  const byHole = Array.from({ length: MOLE.holes }, () => []);
  pops.forEach((p) => byHole[p.h].push(p));
  const svg = { mole: MOLE_SVG, gold: GOLD_SVG, bomb: BOMB_SVG };
  app.innerHTML = `<div class="rps">${moleHeader()}
    <div class="mole-tv">
      <div class="mole-grid tv pxbox" id="mg">${byHole.map((_, h) => `<div class="hole" data-h="${h}"><div class="mol"></div></div>`).join("")}</div>
      <div class="mole-board pxbox"><div class="order-title">실시간 순위</div><div id="lb"></div><div class="muted" id="lbn"></div></div>
    </div>
    <div class="mole-cd pxtext" id="mcd"></div></div>`;
  const holes = [...app.querySelectorAll("#mg .hole")];
  let shown = new Array(MOLE.holes).fill(-1), lastLb = "";
  const draw = () => {
    if (!document.body.contains(holes[0])) return clearInterval(timer);
    const el = db.now() - st.startAt;
    const cd = $("#mcd");
    if (cd) { cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 700 ? "시작!" : ""; cd.style.display = cd.textContent ? "" : "none"; }
    const clk = $("#clk");
    if (clk) clk.textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((MOLE.sec * 1000 - el) / 1000))}초`;
    holes.forEach((hd, h) => {
      const p = byHole[h].find((x) => el >= x.t && el < x.t + x.d);
      const i = p ? p.i : -1;
      if (i === shown[h]) return;
      shown[h] = i;
      hd.className = `hole ${p ? `up ${p.type}` : ""}`;
      hd.firstChild.innerHTML = p ? svg[p.type] : "";
    });
    const rows = moleResults(S.players, S.moleScore).ranking;
    const key = rows.slice(0, 8).map((r) => r.pid + r.pts).join();
    if (key !== lastLb) {
      lastLb = key;
      $("#lb").innerHTML = rows.slice(0, 8).map((r) => `<div class="sb-row big" style="--c:${(TEAMS[r.team] || ROLES[r.team])?.color || "#999"}"><span>${r.rank}. ${esc(r.name)}</span><b>${r.pts}점</b></div>`).join("") || `<p class="muted">점수를 기다리는 중…</p>`;
      $("#lbn").textContent = rows.length ? `참가 ${rows.length}명` : "";
    }
  };
  const timer = setInterval(draw, 60);
  draw();
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 끝내고 결과", cls: "red", on: finishMole }
  ]);
  return {};
}

// ---------- 눈썰매 레이스 (진행 화면) ----------
const sledHeader = () => `<div class="race-top"><h1>${GAMES.sled.icon} ${esc(GAMES.sled.name)}</h1><span class="sp"></span><span class="clock" id="clk"></span></div>`;
function sledSetupView() {
  app.innerHTML = `<div class="rps">${sledHeader()}
    <div class="sec-run mole-intro"><p class="pxtext rps-big">🛷 준비되면 출발!</p>
      <p class="pxbox rps-pts">휴대폰을 세로로 잡고 <b>◀ ▶</b> 버튼에 손가락을 올려 두세요<br>${SLED.sec}초 동안 가장 멀리 내려간 사람이 1위!</p></div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🛷 출발!", cls: "gold", on: startSledRun }
  ]);
  sfx.start();
  return {};
}
async function startSledRun() {
  const st = S.state, startAt = db.now() + 4000;
  await db.update("", { sled: null, state: { ...st, step: "run", seed: Math.floor(Math.random() * 2 ** 31), startAt, endAt: startAt + SLED.sec * 1000 } });
}
let sledFinishing = false;
async function finishSled() {
  if (sledFinishing) return;
  sledFinishing = true;
  const results = sledResults(S.players, S.sledDist);
  await db.update("", { results, "history/sled": historyEntry(results), "played/sled": true, state: { phase: "result", id: S.state.id } });
  sledFinishing = false;
}
// 옆에서 본 비탈길: 상위 8명이 각자 자기 줄에서 내려가요. 1등과의 거리 차이만큼 뒤에 서요
function sledRunView() {
  const st = S.state;
  app.innerHTML = `<div class="rps">${sledHeader()}
    <div class="sled-tv"><canvas id="sledtv" class="sled-tv-cv pxbox"></canvas>
      <div class="mole-board pxbox"><div class="order-title">실시간 순위</div><div id="lb"></div><div class="muted" id="lbn"></div></div></div>
    <div class="mole-cd pxtext" id="mcd"></div></div>`;
  const cv = $("#sledtv"), dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = cv.getBoundingClientRect();
  const W = Math.round(rect.width), H = Math.round(rect.height);
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
  const disp = {}, parts = [];
  let lastLb = "", lastT = performance.now(), leadDisp = 0;
  const ang = Math.atan2(H * 0.34, W * 0.9);
  const at = (s, lane) => [W * (0.05 + 0.9 * s), H * (0.2 + 0.34 * s) + lane * H * 0.074];
  const u = Math.max(2, W / 380);
  let SPAN = 60;                                     // 화면 왼쪽 끝 ~ 1등 사이 거리(m): 꼴찌까지 다 보이게 늘었다 줄었다
  const draw = (now) => {
    if (!document.body.contains(cv)) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const el = db.now() - st.startAt;
    const cd = $("#mcd");
    if (cd) { cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 700 ? "출발!" : ""; cd.style.display = cd.textContent ? "" : "none"; }
    const clk = $("#clk");
    if (clk) clk.textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((SLED.sec * 1000 - el) / 1000))}초`;
    const rows = sledResults(S.players, S.sledDist).ranking;
    rows.forEach((r) => { disp[r.pid] = disp[r.pid] == null ? r.pts : disp[r.pid] + ((S.sledDist?.[r.pid] ?? r.pts) - disp[r.pid]) * Math.min(1, dt * 4); });
    const top = rows.slice(0, 8);
    const lead = top.length ? Math.max(...top.map((r) => disp[r.pid])) : 0;
    leadDisp += (lead - leadDisp) * Math.min(1, dt * 4);
    const tail = top.length ? Math.min(...top.map((r) => disp[r.pid])) : 0;
    SPAN += (Math.max(60, (leadDisp - tail) / 0.8 + 10) - SPAN) * Math.min(1, dt * 2);
    // 하늘 + 먼 산
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#9CC4F0"); sky.addColorStop(0.55, "#E6F1FF"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = "#C9DBF2";
    [[0, .32], [.18, .12], [.35, .3], [.55, .08], [.75, .28], [.92, .14], [1.1, .3]].reduce((p, q) => { g.beginPath(); g.moveTo(p[0] * W, p[1] * H + H * .12); g.lineTo(q[0] * W, q[1] * H + H * .12); g.lineTo(q[0] * W, H); g.lineTo(p[0] * W, H); g.fill(); return q; });
    // 비탈길 (흰 눈)
    g.fillStyle = "#FAFCFF"; g.beginPath(); const [ax, ay] = at(-0.1, -1.2), [bx, by] = at(1.1, -1.2); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    g.strokeStyle = "#DCE7F7"; g.lineWidth = 2;
    for (let l = 0; l <= 8; l++) { const [x1, y1] = at(-0.1, l - 0.5), [x2, y2] = at(1.1, l - 0.5); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    // 지나가는 나무 (1등 속도로 흘러가서 속도감)
    for (let k = Math.floor((leadDisp - SPAN) / 12) * 12; k < leadDisp + 30; k += 12) {
      const s = 0.85 - (leadDisp - k) / SPAN;
      const [tx, ty] = at(s, -1.6); drawSledObj(g, "tree", tx, ty, u * 1.3);
      const [bx2, by2] = at(s + 0.05, 8.4); drawSledObj(g, (k / 12) % 3 ? "tree" : "rock", bx2, by2, u * 1.5);
    }
    // 썰매들
    top.forEach((r, lane) => {
      const s = Math.max(0.02, Math.min(0.85, 0.85 - (leadDisp - disp[r.pid]) / SPAN));
      const [x, y] = at(s, lane);
      if (el >= 0 && el < SLED.sec * 1000) for (let i = 0; i < 2; i++) parts.push({ x: x - Math.cos(ang) * 8 * u, y: y - Math.sin(ang) * 8 * u, vx: -40 - Math.random() * 80, vy: -20 - Math.random() * 50, life: 0.45, s: 2 + Math.random() * 3 });
      drawSled(g, spriteCanvas(r.pid, r.team, 14), x, y, u, ang);
      g.font = `bold ${Math.round(u * 6)}px Galmuri11B, monospace`; g.textAlign = "center";
      const tag = `${r.rank}. ${r.name}`, tw = g.measureText(tag).width + 12, tyy = y - 22 * u;
      g.fillStyle = "#1D2433"; g.fillRect(x - tw / 2, tyy - u * 6, tw, u * 7.5);
      g.fillStyle = r.rank === 1 ? "#FFD84A" : "#FFFFFF"; g.fillText(tag, x, tyy);
    });
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; if ((p.life -= dt) <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.life * 3); g.fillStyle = i % 3 ? "#FFFFFF" : "#CFE0F7"; g.fillRect(p.x, p.y, p.s, p.s); }
    g.globalAlpha = 1;
    if (!top.length) { g.fillStyle = "#1D2433"; g.font = `bold ${Math.round(W / 34)}px Galmuri11B, monospace`; g.textAlign = "center"; g.fillText(el < 0 ? "곧 출발해요!" : "기록을 기다리는 중…", W / 2, H * 0.2); }
    const key = rows.slice(0, 8).map((r) => r.pid + r.pts).join();
    if (key !== lastLb) {
      lastLb = key;
      $("#lb").innerHTML = rows.slice(0, 8).map((r) => `<div class="sb-row big" style="--c:${(TEAMS[r.team] || ROLES[r.team])?.color || "#999"}"><span>${r.rank}. ${esc(r.name)}</span><b>${r.pts}m</b></div>`).join("") || `<p class="muted">기록을 기다리는 중…</p>`;
      $("#lbn").textContent = rows.length ? `참가 ${rows.length}명` : "";
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 끝내고 결과", cls: "red", on: finishSled }
  ]);
  return {};
}

// ---------- 풍선 터뜨리기 (진행 화면) ----------
const gameHeader = (game, extra = "") => `<div class="race-top"><h1>${GAMES[game].icon} ${esc(GAMES[game].name)}</h1><span class="sp"></span><span class="done">${extra}</span><span class="clock" id="clk"></span></div>`;
function balloonSetupView() {
  const st = S.state;
  app.innerHTML = `<div class="rps">${gameHeader("balloon", `ROUND ${st.round} / ${BALLOON.rounds}`)}
    <div class="sec-run mole-intro">
      <div class="mole-row bl">${BALLOON_SVG}${BALLOON_SVG}${BALLOON_SVG}</div>
      <p class="pxtext rps-big">터지기 전에 멈춰라!</p>
      <p class="pxbox rps-pts">${BALLOON.sec}초 동안 화면을 눌러 풍선을 부풀려요 · 원할 때 <b>멈춤</b>을 누르면 그 크기가 점수!<br>풍선이 <b>터지는 크기는 모두 같아요</b> (${BALLOON.min}~${BALLOON.max}% 사이 비밀) · 터지면 0점</p>
      <p class="pxbox rps-cnt">${BALLOON.rounds}라운드 점수를 더해서 순위를 정해요</p>
    </div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: `🎈 ROUND ${st.round} 시작!`, cls: "gold", on: startBalloonRun }
  ]);
  sfx.start();
  return {};
}
async function startBalloonRun() {
  const st = S.state;
  const startAt = db.now() + 4000;
  const popAt = Math.round((BALLOON.min + Math.random() * (BALLOON.max - BALLOON.min)) * 10) / 10;
  await db.update("", { [`balloon/r${st.round}`]: null, state: { ...st, step: "run", popAt, startAt, endAt: startAt + BALLOON.sec * 1000 } });
}
// 모두의 풍선을 한 화면에 (reveal이면 터지는 지점 공개)
function balloonGrid(n, reveal, popAt) {
  const ps = plist();
  const sz = ps.length <= 12 ? 150 : ps.length <= 24 ? 115 : ps.length <= 40 ? 92 : 74;
  return `<div class="bl-grid" id="blg" style="--bs:${sz}px">${ps.map((p) => `<div class="bl" data-pid="${esc(p.pid)}">
      <div class="bl-b"><div class="bl-in">${BALLOON_SVG}</div><span class="bl-boom">💥</span></div>
      <div class="bl-pct"></div><div class="bl-nm">${esc(p.name)}</div></div>`).join("")}</div>`;
}
function paintBalloons(n, reveal, popAt) {
  const data = S.balloon?.[`r${n}`] || {};
  document.querySelectorAll("#blg .bl").forEach((el) => {
    const b = data[el.dataset.pid];
    const s = b ? Math.min(100, b.s) : 0;
    const popped = b?.st === "pop" || (reveal && b && b.s >= popAt);
    el.className = `bl ${popped ? "pop" : b?.st === "stop" ? "stop" : b ? "live" : "none"}`;
    el.querySelector(".bl-in").style.transform = `scale(${0.25 + (s / 100) * 0.75})`;
    el.querySelector(".bl-pct").textContent = popped ? "펑!" : b ? `${Math.floor(s)}%${b.st === "stop" ? " ✋" : ""}` : "-";
  });
}
function balloonRunView() {
  const st = S.state, n = st.round;
  app.innerHTML = `<div class="rps">${gameHeader("balloon", `ROUND ${n} / ${BALLOON.rounds}`)}
    ${balloonGrid(n)}
    <div class="mole-cd pxtext" id="mcd"></div></div>`;
  let alive = true;
  const timer = setInterval(() => {
    if (!document.getElementById("blg") || !document.getElementById("mcd") || S.state.step !== "run") return clearInterval(timer);
    const el = db.now() - st.startAt;
    const cd = $("#mcd"); cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 700 ? "시작!" : ""; cd.style.display = cd.textContent ? "" : "none";
    $("#clk").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((BALLOON.sec * 1000 - el) / 1000))}초`;
    paintBalloons(n, false, st.popAt);
  }, 120);
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 마감하고 공개", cls: "red", on: revealBalloon }
  ]);
  return {};
}
let balloonRevealing = false;
async function revealBalloon() {
  const st = S.state;
  if (balloonRevealing || st.game !== "balloon" || st.step !== "run") return;
  balloonRevealing = true;
  const data = S.balloon?.[`r${st.round}`] || {};
  const scores = {}, total = { ...(S.game?.total || {}) };
  Object.entries(data).forEach(([pid, b]) => { scores[pid] = balloonScore(b, st.popAt); });
  Object.keys(scores).forEach((pid) => (total[pid] = (total[pid] || 0) + scores[pid]));
  await db.update("", { [`game/rounds/r${st.round}`]: { popAt: st.popAt, scores }, "game/total": total, state: { ...st, step: "reveal" } });
  balloonRevealing = false;
}
function balloonRevealView() {
  const st = S.state, n = st.round, rd = R_(n);
  const popAt = rd.popAt ?? st.popAt;
  const sc = Object.entries(rd.scores || {}).map(([pid, v]) => ({ pid, v, name: S.players[pid]?.name || "?" })).sort((a, b) => b.v - a.v);
  sc.forEach((r, i) => (r.rk = i > 0 && r.v === sc[i - 1].v ? sc[i - 1].rk : i + 1));
  const popped = Object.values(S.balloon?.[`r${n}`] || {}).filter((b) => b.st === "pop" || b.s >= popAt).length;
  const tot = balloonResults(S.players, S.game?.total).ranking;
  app.innerHTML = `<div class="rps">${gameHeader("balloon", `ROUND ${n} / ${BALLOON.rounds} 공개`)}
    <div class="bl-reveal">
      <div class="pxbox bl-pop"><div class="muted">이번 풍선이 터지는 지점</div><div class="pxtext bl-popv">${popAt}%</div><div class="muted">터진 사람 ${popped}명</div></div>
      <div class="tbl pxbox bl-tbl"><h3>이번 라운드 TOP 5</h3>${sc.slice(0, 5).map((r) => `<div class="r" style="grid-template-columns:2.6em 1fr 4em"><span>${r.rk}</span><span>${esc(r.name)}</span><b>${r.v}점</b></div>`).join("") || `<p class="muted">점수가 없어요</p>`}</div>
      <div class="tbl pxbox bl-tbl"><h3>합계 TOP 5</h3>${tot.slice(0, 5).map((r) => `<div class="r" style="grid-template-columns:2.6em 1fr 4em"><span>${r.rank}</span><span>${esc(r.name)}</span><b>${r.pts}점</b></div>`).join("")}</div>
    </div>
    ${balloonGrid(n)}</div>`;
  paintBalloons(n, true, popAt);
  if (!balloonRevealView.played || balloonRevealView.played !== `${st.id}:${n}`) { balloonRevealView.played = `${st.id}:${n}`; sfx.reveal(); }
  const last = n >= BALLOON.rounds;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    last ? { label: "🏆 최종 결과 보기", cls: "gold", on: finishBalloon }
      : { label: `다음 라운드 (ROUND ${n + 1})`, cls: "gold", on: () => db.update("", { state: { ...st, round: n + 1, step: "setup" } }) }
  ]);
  // 점수(game/rounds)가 상태보다 늦게 도착하면 다시 그리기
  const sig = JSON.stringify(rd.scores || {});
  return { update: () => { if (JSON.stringify(R_(n).scores || {}) !== sig) balloonRevealView(); } };
}
async function finishBalloon() {
  const results = balloonResults(S.players, S.game?.total);
  await db.update("", { results, "history/balloon": historyEntry(results), "played/balloon": true, state: { phase: "result", id: S.state.id } });
}

// ---------- 줄다리기 (진행 화면) ----------
function splitSides() {
  const ids = plist().map((p) => p.pid).sort(() => Math.random() - 0.5);
  return Object.fromEntries(ids.map((pid, i) => [pid, i % 2 ? "red" : "blue"]));
}
const sideList = (sd) => plist().filter((p) => S.game?.sides?.[p.pid] === sd);
function tugTeamsHtml(mode = "idle") {
  return `<div class="tug-teams">${["blue", "red"].map((sd) => {
    const ps = sideList(sd), sz = ps.length <= 8 ? 72 : ps.length <= 16 ? 56 : 44;
    return `<div class="tug-team pxbox" style="--c:${TUG_SIDES[sd].color}"><div class="tug-name">${TUG_SIDES[sd].name} <span>${ps.length}명</span></div>
      <div class="surv-crowd" style="--pw:${sz}px;--tf:${Math.max(12, Math.round(sz * .26))}px">${ps.map((p) => personHtml(p.pid, p.name, p.team, mode)).join("")}</div></div>`;
  }).join("")}</div>`;
}
function tugSetupView() {
  app.innerHTML = `<div class="rps">${gameHeader("tug")}
    <p class="pxbox rps-pts" style="margin:1.5vh auto">왼발·오른발 버튼을 <b>번갈아</b> 빠르게! 팀원 한 사람당 평균 걸음 수로 겨뤄요 (인원이 달라도 공평)<br>${TUG.sec}초 안에 밧줄을 끝까지 당기면 바로 승리 · 시간이 끝나면 더 당긴 팀이 승리</p>
    ${tugTeamsHtml()}</div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔀 팀 다시 섞기", on: () => db.update("", { "game/sides": splitSides() }) },
    { label: "🪢 시작!", cls: "gold", on: startTugRun }
  ]);
  sfx.start();
  return { update: () => { const t = app.querySelector(".tug-teams"); if (t) t.outerHTML = tugTeamsHtml(); } };
}
async function startTugRun() {
  const st = S.state;
  const startAt = db.now() + 4000;
  S.tugTaps = {};
  await db.update("", { tug: null, state: { ...st, step: "run", startAt, endAt: startAt + TUG.sec * 1000 } });
}
let tugFinishing = false;
async function finishTug() {
  if (tugFinishing) return;
  tugFinishing = true;
  const { pos, avg } = tugPos(S.game?.sides, S.tugTaps);
  const winner = pos > 0.0001 ? "red" : pos < -0.0001 ? "blue" : "draw";
  const ranking = plist().filter((p) => S.game?.sides?.[p.pid]).map((p) => ({ pid: p.pid, name: p.name, team: p.team, side: S.game.sides[p.pid], pts: S.tugTaps?.[p.pid] || 0,
    rank: winner === "draw" || S.game.sides[p.pid] === winner ? 1 : 2 }));
  const results = { kind: "tug", game: "tug", title: GAMES.tug.name, winner, avg, ranking };
  await db.update("", { results, "played/tug": true, "tug/pos": pos, state: { phase: "result", id: S.state.id } });
  tugFinishing = false;
}
function tugRunView() {
  const st = S.state;
  app.innerHTML = `<div class="rps">${gameHeader("tug")}
    <div class="tug-field">
      <div class="tug-side l" style="--c:${TUG_SIDES.blue.color}">${TUG_SIDES.blue.name}<b id="ab">0</b></div>
      <div class="tug-track pxbox"><div class="tug-mid"></div><div class="tug-end l"></div><div class="tug-end r"></div>
        <div class="tug-rope" id="rope"><span class="tug-knot"></span></div></div>
      <div class="tug-side r" style="--c:${TUG_SIDES.red.color}">${TUG_SIDES.red.name}<b id="ar">0</b></div>
    </div>
    ${tugTeamsHtml("run")}
    <div class="mole-cd pxtext" id="mcd"></div></div>`;
  let lastSend = 0, lastPos = null;
  const timer = setInterval(() => {
    if (!document.getElementById("rope")) return clearInterval(timer);
    const el = db.now() - st.startAt;
    const cd = $("#mcd"); cd.textContent = el < 0 ? Math.ceil(-el / 1000) : el < 700 ? "당겨!" : ""; cd.style.display = cd.textContent ? "" : "none";
    $("#clk").textContent = el < 0 ? "" : `${Math.max(0, Math.ceil((TUG.sec * 1000 - el) / 1000))}초`;
    const { pos, avg } = tugPos(S.game?.sides, S.tugTaps);
    $("#rope").style.transform = `translateX(${pos * 42}%)`;
    $("#ab").textContent = avg.blue.toFixed(1); $("#ar").textContent = avg.red.toFixed(1);
    const now = db.now();
    if (now - lastSend > 250 && pos !== lastPos) { lastSend = now; lastPos = pos; db.set("tug/pos", Math.round(pos * 100) / 100); }
    if (el > 0 && (Math.abs(pos) >= 1 || el > TUG.sec * 1000 + 300)) { clearInterval(timer); finishTug(); }
  }, 100);
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 끝내기", cls: "red", on: finishTug }
  ]);
  return {};
}
function tugResultView(R) {
  const w = R.winner;
  const head = w === "draw" ? "무승부!" : `🏆 ${TUG_SIDES[w].name} 승리!`;
  app.innerHTML = `<div class="result team-result">
    <span class="kicker">🪢 줄다리기 결과</span>
    <div class="headline pxtext" style="${w !== "draw" ? `color:${TUG_SIDES[w].color}` : ""}">${head}</div>
    <p class="pxbox rps-pts">한 사람당 평균 걸음 · ${TUG_SIDES.blue.name} ${R.avg?.blue?.toFixed(1) ?? 0} : ${R.avg?.red?.toFixed(1) ?? 0} ${TUG_SIDES.red.name}</p>
    <div class="tug-teams">${["blue", "red"].map((sd) => {
      const ps = R.ranking.filter((r) => r.side === sd), win = w === sd || w === "draw", sz = ps.length <= 8 ? 80 : ps.length <= 16 ? 60 : 46;
      return `<div class="tug-team pxbox ${win ? "win" : ""}" style="--c:${TUG_SIDES[sd].color}"><div class="tug-name">${TUG_SIDES[sd].name}${win && w !== "draw" ? " 🎉" : ""}</div>
        <div class="surv-crowd" style="--pw:${sz}px;--tf:${Math.max(12, Math.round(sz * .26))}px">${ps.map((p) => personHtml(p.pid, p.name, p.team, win ? "cheer" : "idle")).join("")}</div></div>`;
    }).join("")}</div></div>`;
  celebrate();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 하기", on: () => startGame("tug") }
  ]);
}

// 라운드형 게임 타이머 (시간이 끝나면 자동 공개)
setInterval(() => {
  if (S.state.phase !== "game") return;
  view?.tick?.();
  const st = S.state;
  if (st.game === "mole" && st.step === "run" && db.now() > st.endAt + 1800) finishMole();
  else if (st.game === "sled" && st.step === "run" && db.now() > st.endAt + 1800) finishSled();
  else if (st.game === "balloon" && st.step === "run" && db.now() > st.endAt + 1500) revealBalloon();
  else if (st.game === "rpss" && st.step === "pick" && db.now() > st.endAt + 600) revealSurvival();
  else if (st.game !== "sec10" && st.game !== "rpss" && st.step === "pick" && db.now() > st.endAt + 600) revealRound();
}, 200);

// ---------- 가위바위보 서바이벌 (개인전) ----------
const aliveList = () => plist().filter((p) => S.game?.alive?.[p.pid]);
const crowdHtml = (list, mode, size) => `<div class="surv-crowd" style="--pw:${size}px;--tf:${Math.max(13, Math.round(size * .26))}px">${list.map((p) => personHtml(p.pid, p.name, p.team, mode)).join("")}</div>`;
const survSize = (n) => (n <= 8 ? 84 : n <= 20 ? 64 : n <= 40 ? 50 : 42);

function survPickView() {
  const st = S.state, n = st.round, alive = aliveList();
  app.innerHTML = `<div class="rps">${header()}
    <div class="surv">
      <div class="surv-robot"><div class="robot-wrap">${ROBOT}<div class="robot-hand pxbox">?</div></div>
        <p class="pxtext rps-big" style="font-size:clamp(28px,3vw,52px)">로봇을 이겨야 살아남아요!</p>
        <p class="pxbox rps-pts">지거나 비기면 <b>탈락</b> · 생존 <b>${alive.length}명</b></p>
        <p class="pxbox rps-cnt" id="cnt"></p></div>
      ${crowdHtml(alive, "idle", survSize(alive.length))}
    </div></div>`;
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "지금 마감하고 공개", cls: "red", on: () => revealSurvival() }
  ]);
  sfx.start();
  let lastSec = null;
  const update = () => {
    const pk = R_().picks || {}, al = aliveList();
    $("#cnt").textContent = `낸 사람 ${al.filter((p) => pk[p.pid]).length} / ${al.length}명`;
  };
  update();
  return { update, tick() {
    const sec = Math.max(0, Math.ceil((st.endAt - db.now()) / 1000));
    $("#clk").textContent = sec;
    if (sec !== lastSec) { if (sec > 0 && sec <= 3) sfx.tick(); lastSec = sec; }
  } };
}

async function revealSurvival() {
  const st = S.state;
  if (st.phase !== "game" || st.game !== "rpss" || st.step !== "pick") return;
  const k = `${st.id}:${st.round}`;
  if (revealing === k) return;
  revealing = k;
  const cpu = HAND_KEYS[Math.floor(Math.random() * 3)];
  const pk = R_().picks || {};
  const alive = aliveList().map((p) => p.pid);
  const survivors = alive.filter((pid) => beats(pk[pid], cpu));
  const up = { [`game/rounds/r${st.round}/cpu`]: cpu, [`game/rounds/r${st.round}/before`]: alive.length, state: { ...st, step: "reveal" } };
  if (!survivors.length) up[`game/rounds/r${st.round}/void`] = true;   // 모두 탈락 → 무효, 다시
  else {
    up["game/alive"] = Object.fromEntries(survivors.map((pid) => [pid, true]));
    alive.filter((pid) => !survivors.includes(pid)).forEach((pid) => (up[`game/elim/${pid}`] = st.round));
  }
  await db.update("", up);
}

function survRevealView() {
  const st = S.state, n = st.round, rd = R_(), cpu = rd.cpu;
  const pk = rd.picks || {};
  const before = plist().filter((p) => S.game?.alive?.[p.pid] || S.game?.elim?.[p.pid] === n);
  const alive = aliveList();
  const col = (h) => {
    const who = before.filter((p) => pk[p.pid] === h);
    const res = rd.void ? "draw" : beats(h, cpu) ? "win" : beats(cpu, h) ? "lose" : "draw";
    const label = rd.void ? "다시!" : res === "win" ? "생존" : res === "lose" ? "탈락" : "비김 → 탈락";
    return `<div class="rps-col ${res === "win" ? "win" : "lose"}"><div class="opt-icon">${HANDS[h].icon}</div><div class="opt-label">${HANDS[h].name}</div>
      <div class="hc">${who.length}명</div><div class="hr">${label}</div></div>`;
  };
  const none = before.filter((p) => !pk[p.pid]).length;
  const over = !rd.void && alive.length <= 1;
  app.innerHTML = `<div class="rps">${header(" 결과")}
    <div class="rps-reveal pending" id="rv">
      <div class="ans-row"><div class="rps-ans pxbox"><div class="robot-wrap sm">${ROBOT}</div>
        <div><div class="muted">로봇의 선택</div><div class="opt-icon l">${HANDS[cpu]?.icon || "?"}</div><div class="opt-label">${HANDS[cpu]?.name || ""}</div></div></div>
        <div class="rps-ans pxbox surv-left"><div><div class="muted">${rd.void ? "모두 탈락이라 무효!" : over ? "최후의 생존자" : "남은 생존자"}</div><div class="opt-text l">${rd.void ? "다시 해요" : `${alive.length}명`}</div></div></div></div>
      <div class="rps-cols" style="grid-template-columns:repeat(3,1fr);flex:none">${HAND_KEYS.map(col).join("")}</div>
      ${none ? `<p class="muted pxbox" style="padding:4px 10px;margin:0">안 낸 사람 ${none}명 탈락</p>` : ""}
      ${rd.void ? "" : crowdHtml(alive, "cheer", survSize(alive.length))}
    </div></div>`;
  sfx.drumroll(1.1);
  setTimeout(() => { $("#rv")?.classList.remove("pending"); sfx.reveal(); }, 1150);
  const next = () => db.update("", { state: { ...st, round: n + 1, step: "pick", endAt: db.now() + GAMES.rpss.sec * 1000 } });
  setControls([
    { label: "로비로 (중단)", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    over ? { label: "🏆 우승자 발표", cls: "gold", on: finishSurvival }
      : { label: `다음 라운드 (ROUND ${n + 1})`, cls: "gold", on: next },
    !over && alive.length > 1 && !rd.void && !PRELIM ? { label: `여기서 끝내기 (${alive.length}명 공동 우승)`, cls: "ghost", on: finishSurvival } : null
  ]);
  return { update() { if (R_().cpu !== cpu) { viewKey = ""; render(); } } };
}

async function finishSurvival() {
  const results = computeSurvival(S.players, S.game);
  await db.update("", { results, "played/rpss": true, ...(SOLO ? { "history/rpss": historyEntry(results) } : {}), state: { phase: "result", id: S.state.id } });
}

// 개인전 결과: 우승자 + 개인 순위 (과 종합 점수에는 넣지 않음)
function soloResultView(R) {
  const champs = R.champs || [];
  const names = champs.length > 4 ? `${champs.slice(0, 4).map((c) => c.name).join(", ")} 외 ${champs.length - 4}명` : champs.map((c) => c.name).join(", ");
  const others = R.ranking.filter((r) => r.rank !== 1);
  const groups = [];
  others.forEach((r) => { const g = groups.find((x) => x.rank === r.rank); g ? g.list.push(r) : groups.push({ rank: r.rank, out: r.out, list: [r] }); });
  app.innerHTML = `<div class="result">
    <span class="kicker">🤖 가위바위보 서바이벌 결과 · 개인전</span>
    <div class="headline pxtext">${champs.length > 1 ? "공동 우승" : "우승"} ${esc(names || "-")}</div>
    <div class="awards" style="grid-template-columns:1fr">
      <div class="award first"><span class="lbl">👑 최후의 생존자${champs.length > 1 ? ` ${champs.length}명` : ""}</span>
        <div class="people">${champs.slice(0, 12).map((c) => personHtml(c.pid, c.name, c.team, "cheer")).join("")}</div>
        <div class="sb">${R.rounds}라운드 생존 · 참가 ${R.ranking.length}명</div></div></div>
    <div class="tables" style="grid-template-columns:1fr"><div class="tbl"><h3>탈락 순서 (늦게 탈락할수록 높은 순위)</h3>
      ${groups.slice(0, 6).map((g) => `<div class="r" style="grid-template-columns:3.4em 7em 1fr"><span>${g.rank}위</span><span class="muted">${g.out}라운드 탈락</span><span>${esc(g.list.map((x) => x.name).join(", "))}</span></div>`).join("")}</div></div>
  </div>`;
  celebrate();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 하기", on: () => startGame("rpss") }
  ]);
}

// ---------- 결과 ----------
function resultView() {
  const R = S.results;
  if (!R?.ranking) { app.innerHTML = ""; viewKey = ""; return; }   // 결과 데이터가 다 도착할 때까지 기다림
  if (R.kind === "solo") return soloResultView(R);
  if (R.kind === "tug") return tugResultView(R);
  if (SOLO) return podiumResultView(R);              // 송년회: 모든 게임 개인 시상
  if (R.kind !== "race") return teamResultView(R);   // 100M 달리기 외 게임은 단체전 결과만
  const w = R.winners || [], top = R.teams?.[0];
  const topTeams = (R.teams || []).filter((t) => t.rank === 1);
  const winNames = w.map((x) => x.name).join(", ") || "-";
  const teamNames = topTeams.map((t) => t.name).join(", ") || "-";
  const members = R.ranking.filter((r) => topTeams.some((t) => t.key === r.team)).slice(0, 8);
  app.innerHTML = `<div class="result">
    <span class="kicker">🏃 100M 달리기 결과</span>
    <div class="headline pxtext">1등 ${esc(winNames)}, 우승${TEAM_WORD} ${esc(teamNames)}</div>
    <div class="awards">
      <div class="award first"><span class="lbl">🥇 1등</span>
        <div class="people">${w.map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm">${esc(winNames)}</div>
        <div class="sb">${esc(w.map((x) => infoOf(x.team)?.name || "").join(", "))} · ${fmt(w[0]?.t)}</div></div>
      <div class="award"><span class="lbl">🏆 우승${TEAM_WORD}</span>
        <div class="people">${members.map((x) => personHtml(x.pid, x.name, x.team, "cheer")).join("")}</div>
        <div class="nm">${esc(teamNames)}</div>
        <div class="sb">통과 시간 평균 ${fmt(top?.avg)} · ${top?.count || 0}명</div></div>
    </div>
    <div class="tables">
      <div class="tbl"><h3>${TEAM_WORD === "팀" ? "팀" : "부서"} 순위 (통과 시간 평균, 짧을수록 1위)</h3>
        ${(R.teams || []).map((t) => `<div class="r"><span>${t.rank}위</span><span>${esc(t.name)} <span class="muted">(${t.count}명)</span></span><b>${fmt(t.avg)}</b></div>`).join("")}</div>
      <div class="tbl"><h3>개인 기록 TOP 10</h3>
        ${R.ranking.slice(0, 10).map((r) => `<div class="r"><span>${r.rank ? r.rank + "등" : "-"}</span><span>${esc(r.name)} <span class="muted">${esc(infoOf(r.team)?.name || "")}</span></span><b>${r.t != null ? fmt(r.t) : "미완주"}</b></div>`).join("")}</div>
    </div></div>`;
  celebrate();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 달리기", on: () => startRace(R.key || "race") }
  ]);
}

// 개인전 결과 (송년회): 1·2·3위 사람 시상대 + 4~10위
function personPodium(groups, scoreOf) {
  const slot = (g, place) => {
    if (!g) return `<div class="pod empty"></div>`;
    const c = ["", "#E9B92F", "#9AA6B8", "#C47A3C"][place];
    const names = g.length > 3 ? `${g.slice(0, 3).map((x) => x.name).join(", ")} 외 ${g.length - 3}명` : g.map((x) => x.name).join(", ");
    return `<div class="pod p${place}">
      <div class="pod-people">${g.slice(0, 6).map((m) => personHtml(m.pid, m.name, m.team, place === 1 ? "cheer" : "idle")).join("")}</div>
      <div class="pod-name" style="--c:${c}">${esc(names)}</div>
      <div class="pod-score">${esc(scoreOf(g[0]))}</div>
      <div class="pod-blk" style="--c:${c}"><span>${place}위</span></div></div>`;
  };
  return `<div class="podium">${slot(groups[2], 2)}${slot(groups[1], 1)}${slot(groups[3], 3)}</div>`;
}
const groupBy = (rows) => { const g = {}; rows.forEach((r) => (g[r.prank] = g[r.prank] || []).push(r)); return g; };

function podiumResultView(R) {
  const rows = staffPodium(R);
  const groups = groupBy(rows.filter((r) => r.prank <= 3));
  const race = R.kind === "race";
  const scoreOf = (r) => (race ? fmt(r.t) : `${r.pts}${R.unit || "점"}`);
  const firsts = (groups[1] || []).map((r) => r.name);
  const head = firsts.length > 3 ? `${firsts.slice(0, 3).join(", ")} 외 ${firsts.length - 3}명` : firsts.join(", ");
  const rest = rows.filter((r) => r.prank > 3 && r.prank <= 10);
  const icon = race ? (R.mode === "shake" ? "📳" : "🏃") : GAMES[R.game]?.icon || "";
  app.innerHTML = `<div class="result team-result">
    <span class="kicker">${icon} ${esc(race ? R.title || "100M 달리기" : R.title || "")} 결과 · 개인전</span>
    <div class="headline pxtext">${race && R.raceKind === "final" ? "🏆 우승" : race && R.raceKind === "heat" && PRELIM ? "결승 진출" : "1위"} ${esc(head || "-")}</div>
    ${personPodium(groups, scoreOf)}
    ${rest.length ? `<div class="rest-strip">${rest.map((r) => `<span><b>${r.prank}위</b> ${esc(r.name)} <i>${esc(scoreOf(r))}</i></span>`).join("")}</div>` : ""}
  </div>`;
  celebrate();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 하기", on: () => (race ? startRace(R.key || "race") : startGame(R.game, R.mode)) }
  ]);
}

// 송년회 개인 종합 결과
function overallSoloView() {
  const os = computeOverallSolo(S.history, { prelimOnly: !!FINAL });
  const rows = os.people.map((p) => ({ ...p, prank: p.rank }));
  const groups = groupBy(rows.filter((r) => r.prank <= 3));
  const firsts = (groups[1] || []).map((r) => r.name);
  const head = firsts.length > 3 ? `${firsts.slice(0, 3).join(", ")} 외 ${firsts.length - 3}명` : firsts.join(", ");
  // 결승 버전: 예선 상위 N명 (경계 동점자까지 포함)
  const q = PRELIM ? qualifiers(S.history) : [];
  const cut = FINAL && !PRELIM ? rows[Math.min(FINAL.size, rows.length) - 1]?.rank : 0;
  const finalists = PRELIM ? q.filter((x) => x.pid).map((x) => ({ ...x, rank: 0 })) : FINAL ? rows.filter((r) => r.rank <= cut) : [];
  const isFin = (r) => (PRELIM ? !!q.find((x) => x.pid === r.pid) : FINAL && r.rank <= cut);
  const finalCards = `<div class="finalists">${q.map((x, i) => `<div class="fl-card pxbox">
      <div class="fl-src">예선 ${i + 1} · ${esc(x.label)}${x.r > 1 ? ` <span class="muted">(${x.r}위)</span>` : ""}</div>
      <div class="fl-person">${x.pid ? personHtml(x.pid, x.name, x.team || S.players[x.pid]?.team || "", "cheer") : `<div class="fl-none">?</div>`}</div>
      <div class="fl-name">${x.pid ? esc(x.name) : "아직 경기 전"}</div></div>`).join("")}</div>`;
  const scoreBody = `<div class="ov-body">
      ${personPodium(groups, (r) => `${r.total}점 · 1위 ${r.wins}회`)}
      <div class="tbl ov-tbl"><h3>${FINAL ? "예선" : "개인 종합"} TOP 10 (게임마다 1위 ${RANK_PTS[1]} · 2위 ${RANK_PTS[2]} · 3위 ${RANK_PTS[3]}점)</h3>
        ${rows.slice(0, 10).map((r) => `<div class="r ${isFin(r) ? "fin" : ""}" style="grid-template-columns:3.4em 1fr 4.6em 5.6em"><span>${r.rank}위</span><span>${esc(r.name)} <span class="muted">${esc(TEAMS[r.team]?.short || "")}</span></span><b>${r.total}점</b><span class="muted">1위 ${r.wins}회</span></div>`).join("") || `<div class="r"><span>아직 기록이 없어요</span></div>`}
        <div class="muted" style="margin-top:8px">${os.games.length}개 게임 집계: ${esc(os.games.map((g) => g.title).join(" · "))}</div>
      </div></div>`;
  app.innerHTML = `<div class="result team-result overall">
    <span class="kicker">🎁 ${esc(TITLE_FULL)} ${FINAL ? "예선 결과" : "종합 결과 · 개인"}</span>
    <div class="headline pxtext">${FINAL ? `결승 진출 ${esc(finalists.map((r) => r.name).join(", ") || "-")}` : `종합 1위 ${esc(head || "-")}`}</div>
    ${PRELIM ? finalCards : scoreBody}
  </div>`;
  sfx.drumroll(1.6);
  setTimeout(() => { sfx.fanfare(); startFireworks(14000); }, 1650);
  setControls([{ label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) }]);
}

// 단체전 결과 (1·2·3위 과 시상대)
function teamResultView(R) {
  const teams = R.teams || [];
  const firsts = teams.filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  const slot = (t) => {
    if (!t) return `<div class="pod empty"></div>`;
    const members = plist().filter((p) => p.team === t.key).slice(0, 6);
    return `<div class="pod p${Math.min(t.rank, 3)}">
      <div class="pod-people">${members.map((m) => personHtml(m.pid, m.name, m.team, t.rank === 1 ? "cheer" : "idle")).join("")}</div>
      <div class="pod-name" style="--c:${TEAMS[t.key].color}">${esc(t.name)}</div>
      <div class="pod-score">평균 ${t.avg}${R.unit || "점"}</div>
      <div class="pod-blk" style="--c:${TEAMS[t.key].color}"><span>${t.rank}위</span></div></div>`;
  };
  app.innerHTML = `<div class="result team-result">
    <span class="kicker">${GAMES[R.game]?.icon || ""} ${esc(R.title || "")} 결과 · 단체전</span>
    <div class="headline pxtext">우승${TEAM_WORD} ${esc(firsts)}</div>
    <div class="podium">${slot(teams[1])}${slot(teams[0])}${slot(teams[2])}</div>
  </div>`;
  celebrate();
  setControls([
    { label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) },
    { label: "🔁 다시 하기", on: () => startGame(R.game, R.mode) }
  ]);
}

// ---------- 종합 결과 (순위 점수 합계) ----------
function overallView() {
  if (SOLO) return overallSoloView();
  const ov = computeOverall(S.history);
  const champs = ov.teams.filter((t) => t.rank === 1).map((t) => t.name).join(", ") || "-";
  const slot = (t) => {
    if (!t) return `<div class="pod empty"></div>`;
    const members = plist().filter((p) => p.team === t.key).slice(0, 8);
    return `<div class="pod p${Math.min(t.rank, 3)}">
      <div class="pod-people">${members.map((m) => personHtml(m.pid, m.name, m.team, t.rank === 1 ? "cheer" : "idle")).join("")}</div>
      <div class="pod-name" style="--c:${TEAMS[t.key].color}">${esc(t.name)}</div>
      <div class="pod-score">종합 ${t.total}점 · 우승 ${t.wins}회</div>
      <div class="pod-blk" style="--c:${TEAMS[t.key].color}"><span>${t.rank}위</span></div></div>`;
  };
  app.innerHTML = `<div class="result team-result overall">
    <span class="kicker">🏆 ${esc(TITLE_FULL)} 종합 결과</span>
    <div class="headline pxtext">종합 우승 ${esc(champs)}</div>
    <div class="ov-body">
      <div class="podium">${slot(ov.teams[1])}${slot(ov.teams[0])}${slot(ov.teams[2])}</div>
      <div class="tbl ov-tbl"><h3>게임별 순위 점수 (1위 ${RANK_PTS[1]} · 2위 ${RANK_PTS[2]} · 3위 ${RANK_PTS[3]}점)</h3>
        <div class="r head" style="grid-template-columns:minmax(9em,1fr) repeat(${ov.teams.length},${ov.teams.length > 3 ? 3.4 : 5.2}em)"><span>게임</span>${ov.teams.map((t) => `<b style="color:${TEAMS[t.key].color}">${esc(TEAMS[t.key].short)}</b>`).join("")}</div>
        ${ov.games.map((g, i) => `<div class="r" style="grid-template-columns:minmax(9em,1fr) repeat(${ov.teams.length},${ov.teams.length > 3 ? 3.4 : 5.2}em)"><span>${esc(g.title)}</span>${ov.teams.map((t) => `<b>${t.per[i]}</b>`).join("")}</div>`).join("")}
        <div class="r total" style="grid-template-columns:minmax(9em,1fr) repeat(${ov.teams.length},${ov.teams.length > 3 ? 3.4 : 5.2}em)"><span>합계</span>${ov.teams.map((t) => `<b>${t.total}</b>`).join("")}</div>
      </div></div>
  </div>`;
  sfx.drumroll(1.6);
  setTimeout(() => { sfx.fanfare(); startFireworks(14000); }, 1650);
  setControls([{ label: "로비로", cls: "ghost", on: () => db.update("", { state: { phase: "lobby" } }) }]);
}

function celebrate() { sfx.fanfare(); startFireworks(); }

// ---------- 폭죽 (결과 화면 양옆에서 발사) ----------
const fx = document.getElementById("fx"), ctx = fx.getContext("2d");
const FX_COLORS = ["#FFD84A", "#FF6B5B", "#4FD1A5", "#5AA9FF", "#C084FC", "#FFFFFF", "#FF9F43"];
let fxRun = null, lastPop = 0;

function startFireworks(ms = 9000) {
  stopFireworks();
  const dpr = window.devicePixelRatio || 1;
  const W = fx.width = innerWidth * dpr, H = fx.height = innerHeight * dpr;
  const rockets = [], sparks = [];
  const until = performance.now() + ms;
  let nextL = 600, nextR = 900, last = performance.now();
  nextL += last; nextR += last;
  const launch = (side) => {
    const x0 = side === "L" ? W * 0.03 : W * 0.97;
    const tx = side === "L" ? W * (0.05 + Math.random() * 0.17) : W * (0.78 + Math.random() * 0.17);
    const ty = H * (0.12 + Math.random() * 0.3);
    const t = 0.9 + Math.random() * 0.3;   // 올라가는 데 걸리는 초
    rockets.push({ x: x0, y: H, vx: (tx - x0) / t, vy: -(H - ty) / t - 0.5 * 900 * dpr * t, g: 900 * dpr, life: t, color: FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)] });
  };
  const burst = (r) => {
    const now = performance.now();
    if (now - lastPop > 250) { lastPop = now; sfx.pop(); }
    const n = 70 + Math.floor(Math.random() * 40), sp = (260 + Math.random() * 200) * dpr;
    const c2 = FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, v = sp * (0.55 + Math.random() * 0.45);
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2 + Math.random() * 0.6, color: i % 3 ? r.color : c2 });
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
