// 8비트 효과음 + 로비 배경음 (소리 파일 없이 브라우저에서 바로 만들어요)
// 브라우저는 화면을 한 번 누른 뒤에야 소리를 낼 수 있어요. 첫 클릭·터치 때 자동으로 켜집니다.
let ac = null;
let muted = false;
try { muted = localStorage.getItem("sfx-muted") === "1"; } catch {}

function ctx() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ac = new C();
  }
  if (ac.state === "suspended") ac.resume();
  return ac;
}
["pointerdown", "keydown", "touchstart"].forEach((ev) =>
  window.addEventListener(ev, () => ctx(), { capture: true, passive: true }));

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem("sfx-muted", v ? "1" : "0"); } catch {}
  if (muted) bgm.stop();
}

// 기본 음 하나: 사각파(8비트 느낌)
function tone(freq, dur, { type = "square", vol = 0.12, at = 0, to = null } = {}) {
  const a = ctx();
  if (!a || muted) return;
  const t0 = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

// 짧은 잡음 (북·폭죽 소리)
function noise(dur, { vol = 0.15, at = 0, hp = 800 } = {}) {
  const a = ctx();
  if (!a || muted) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = "highpass"; f.frequency.value = hp;
  src.buffer = buf;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + at);
}

const seq = (notes, step = 0.09, opts = {}) =>
  notes.forEach((f, i) => f && tone(f, step * 1.3, { ...opts, at: i * step + (opts.at || 0) }));

// 음 이름 → 주파수
const N = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, E6: 1319, G6: 1568 };

export const sfx = {
  click: () => tone(N.A5, 0.05, { vol: 0.06 }),
  join: () => { tone(N.B5, 0.08, { vol: 0.08 }); tone(N.E6, 0.22, { vol: 0.08, at: 0.08 }); },        // 코인 소리
  beep: () => tone(N.A4, 0.18, { vol: 0.12 }),                                                      // 3·2·1
  go: () => { tone(N.A5, 0.45, { vol: 0.13 }); tone(N.E6, 0.45, { vol: 0.06, type: "triangle" }); }, // 출발!
  tap: () => tone(180 + Math.random() * 40, 0.03, { vol: 0.05, type: "triangle" }),
  goal: () => seq([N.C5, N.E5, N.G5, N.C6], 0.07, { vol: 0.08 }),
  tick: () => tone(N.E5, 0.05, { vol: 0.08, type: "triangle" }),
  start: () => seq([N.G4, N.C5, N.E5, N.G5], 0.08, { vol: 0.1 }),
  pick: () => tone(N.C6, 0.06, { vol: 0.07 }),
  drumroll: (sec = 1.2) => { for (let i = 0; i < sec / 0.06; i++) noise(0.05, { vol: 0.05 + i * 0.004, at: i * 0.06, hp: 1500 }); },
  reveal: (at = 0) => { tone(N.C5, 0.5, { vol: 0.1, at }); tone(N.E5, 0.5, { vol: 0.08, at }); tone(N.G5, 0.5, { vol: 0.08, at }); noise(0.25, { vol: 0.18, at, hp: 400 }); },
  win: () => seq([N.E5, N.G5, N.C6, N.G5, N.C6, N.E6], 0.08, { vol: 0.09 }),
  lose: () => tone(N.G4, 0.5, { vol: 0.1, type: "sawtooth", to: 110 }),
  draw: () => seq([N.E5, N.E5], 0.12, { vol: 0.07 }),
  stop: () => { tone(N.C5, 0.08, { vol: 0.1 }); tone(N.C4, 0.12, { vol: 0.1, at: 0.06 }); },
  shuffle: () => { for (let i = 0; i < 6; i++) tone(500 + i * 60, 0.05, { vol: 0.05, at: i * 0.07, type: "triangle" }); },
  fanfare: () => {
    const m = [N.G4, N.C5, N.E5, N.G5, 0, N.E5, N.G5, 0, 0, N.C6, N.C6, N.C6];
    seq(m, 0.11, { vol: 0.1 });
    seq([N.C4, 0, 0, N.C4, 0, N.G4, 0, 0, 0, N.C5], 0.11, { vol: 0.07, type: "triangle" });
  },
  pop: () => { noise(0.18, { vol: 0.12, hp: 300 }); tone(1200 + Math.random() * 600, 0.12, { vol: 0.03, to: 300 }); }
};

// 메인 화면(로비)용 경쾌한 8비트 배경음 루프
const BGM_LEAD = [
  N.C5, N.E5, N.G5, N.E5, N.A5, N.G5, N.E5, N.D5,
  N.C5, N.E5, N.G5, N.C6, N.B5, N.A5, N.G5, 0,
  N.F5, N.A5, N.C6, N.A5, N.G5, N.E5, N.D5, N.E5,
  N.C5, N.G4, N.A4, N.B4, N.C5, 0,    N.G4, 0
];
const BGM_BASS = [
  N.C4, 0, N.G4, 0, N.A4, 0, N.E4, 0,
  N.C4, 0, N.G4, 0, N.G4, 0, N.D4, 0,
  N.F4, 0, N.C4, 0, N.G4, 0, N.D4, 0,
  N.C4, 0, N.G4, 0, N.C4, 0, N.G4, 0
];

let bgmTimer = null;
let bgmStep = 0;
let bgmRunning = false;

export const bgm = {
  start() {
    if (bgmRunning || muted) return;
    const a = ctx();
    if (!a) return;
    bgmRunning = true;
    clearInterval(bgmTimer);
    bgmTimer = setInterval(() => {
      if (muted) {
        bgm.stop();
        return;
      }
      const curCtx = ctx();
      if (!curCtx || curCtx.state !== "running") return;

      const idx = bgmStep % BGM_LEAD.length;
      const lead = BGM_LEAD[idx];
      const bass = BGM_BASS[idx];

      if (lead) tone(lead, 0.15, { type: "square", vol: 0.022 });
      if (bass) tone(bass, 0.22, { type: "triangle", vol: 0.035 });
      bgmStep += 1;
    }, 200);
  },
  stop() {
    bgmRunning = false;
    clearInterval(bgmTimer);
    bgmTimer = null;
  },
  isPlaying: () => bgmRunning
};
