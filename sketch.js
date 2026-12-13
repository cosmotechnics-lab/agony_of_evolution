// Homeostasis — generative art (p5.js 1.9.4)
// 世界座標は 16:9（約1778×1000）。パネルを除いた範囲に収まるよう拡大縮小する。
// index.html（完成版・UI なし）と _index.html（調整パネル付き）から読み込まれる。p5.js のグローバルモードで動く。
// ページに #panel があれば調整版、なければ完成版として動く。
// スライダーで値をリアルタイムに変えられるようにし、BGM・プリセット・タイムラインを加えた版。

const WH = 1000, WW = WH * 16 / 9;   // 16:9。高さ 1000 を基準にし、膜の大きさは元の版と同じ
const BG = [8, 9, 13];

let bubble, S = 1;
let tips = [], breathTags = [];
let nextCreak = 0, breathFired = false, lastTap = 0;
let agit = 0;          // 動揺。タップで溜まり、ゆっくり引いていく

// スライダーで調整する値（index.html のパネルから書き換える）
const DEFAULTS = {
  hold: 7,      // ひびが消え始めるまでの秒数
  smooth: 1,    // ひびのなめらかさ（大きいほどまっすぐ。1 が元の値）
  len: 1,       // ひびの長さの倍率
  grow: 1,      // ひびが伸びる速さの倍率（1 で 1フレームに3歩）
  shrink: 1,    // ひびが縮んで消える速さの倍率（1 で伸びたときと同じ速さ）
  freq: 1,      // 自動でひびが入る頻度の倍率（2 で間隔が半分）
  spread: 90,   // 自動のひびの起点が◯の縁からどれだけ散らばるか（正規分布の標準偏差。世界座標、高さ=1000）。500 で元の版と同じ一様分布
  gap: 1.5,     // ひびとひびの最短間隔（秒）。0 より大きいと、同時に複数のひびは入らない
  branch: 0.6,  // 枝分かれの多さの倍率（1 で元の細かさ）
  root: 1.75,   // ひびの根元（起点から最初に枝分かれするまで）の太さの倍率
  vary: 0.6,    // 消えるときの速さのばらつき（0 で枝ごとの差なし）
  fade: 0.6,    // 消えながら細く・薄くなる強さ（0 で太さも濃さも変わらない）
  ring: 0.7,    // ◯の線の太さ
  jag: 1,       // ◯が歪むときのギザギザの強さの倍率
  wobble: 0.5,  // ◯の輪郭の細かな揺らぎ（ビヨビヨ感）の倍率（1 で元の強さ）
  bgm: 0.5,     // BGM の音量
  xfade: 3,     // タイムラインでプリセットが切り替わるときにかける秒数
};
const P = Object.assign({}, DEFAULTS);

const F = (c, a = 255) => fill(c[0], c[1], c[2], a);
const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

// 描画画面の右にパネルを置くので、その幅を除いた範囲で正方形の大きさを決める
function canvasSize() {
  const pn = document.getElementById('panel');
  const pw = pn && !pn.classList.contains('hide') ? pn.offsetWidth + 20 : 0;
  // S はキャンバスの幅。高さは S × 9/16
  return Math.max(160, Math.min(windowWidth - pw, windowHeight * 16 / 9));
}

window.setup = function () {
  S = canvasSize();
  pixelDensity(Math.min(2, displayDensity()));
  const cnv = createCanvas(S, S * 9 / 16);
  cnv.parent('stage');
  cnv.elt.addEventListener('pointerdown', onPointerDown);
  cnv.elt.addEventListener('pointerup', unlockAudio);
  cnv.elt.addEventListener('touchend', unlockAudio);
  frameRate(60);
  textFont('monospace');

  bubble = new Bubble(WW * 0.5, WH * 0.5);
  for (let i = 0; i < (P.gap > 0 ? 1 : 3); i++) creakAt(...randomOrigin(), false);
  scheduleCreak();
  background(...BG);
};

window.windowResized = function () {
  S = canvasSize();
  resizeCanvas(S, S * 9 / 16);
  background(...BG);
};

window.draw = function () {
  updateTimeline();
  scale(S / WW);
  noStroke();
  F(BG, 70);
  rect(0, 0, WW, WH);

  agit *= 0.9985;
  const breath = sin(frameCount * 0.0105);
  updateBreath(breath);
  if (frameCount >= nextCreak) {
    const big = random(1) < 0.18 + agit * 0.1;
    creakAt(...randomOrigin(), true, big);
    // 最短間隔が 0 のときだけ、元の版のように同時にもう一つ入ることがある
    if (P.gap <= 0 && random(1) < 0.5 + agit * 0.2) creakAt(...randomOrigin(), false);
    scheduleCreak();
  }

  push();
  translate(WW / 2, WH / 2);
  scale(1 + 0.004 * breath);
  translate(-WW / 2, -WH / 2);

  drawIce();
  bubble.draw(breath);          // 膜はひびの上に浮かぶ
  for (let i = breathTags.length - 1; i >= 0; i--) {
    if (!breathTags[i].update()) breathTags.splice(i, 1); else breathTags[i].draw();
  }
  pop();
};

// タップ／クリック：ポインタイベントで直接受ける（iPhone・iPad でも確実に反応させる）
function onPointerDown(e) {
  e.preventDefault();
  if (e.pointerType === 'mouse') unlockAudio();
  const now = millis();
  if (now - lastTap < 120) return;
  lastTap = now;
  const rect = e.currentTarget.getBoundingClientRect();
  const x = constrain((e.clientX - rect.left) / rect.width * WW, 0, WW);
  const y = constrain((e.clientY - rect.top) / rect.height * WH, 0, WH);
  agit = Math.min(3, agit + 0.35);
  creakAt(x, y, true, true, true);
  // 最短間隔が 0 のときだけ、タップと同時にほかの場所にも小さなひびが入る
  if (P.gap <= 0) {
    const extra = 1 + floor(agit);
    for (let i = 0; i < extra; i++) creakAt(...randomOrigin(), false, false);
  }
  nextCreak = Math.max(Math.min(nextCreak, frameCount + 10), frameCount + Math.round(P.gap * 60));
}

// iOS では、指を離した瞬間でないと音を有効にできない
function unlockAudio() {
  if (!actx) setSound(true);
  else if (soundOn && actx.state !== 'running') actx.resume();
}

// ---------------- 割れそうで割れない膜 ----------------

class Bubble {
  constructor(x, y) {
    this.x = x; this.y = y; this.R = 440;
    this.impacts = [];   // ひびから受けた衝撃：その方向の縁が凹み、波打ちながら戻る
  }
  hit(px, py, amp, w, sign = 1) {
    const a = Math.atan2(py - this.y, px - this.x);
    const d = dist(px, py, this.x, this.y);
    const near = constrain(map(Math.abs(d - this.R), 0, 600, 1.4, 0.35), 0.35, 1.4);
    this.impacts.push({ a, amp: amp * near, w, age: 0, ph: random(TWO_PI), sg: sign });
    if (this.impacts.length > 80) this.impacts.shift();
  }
  heartbeat() {
    const p = (frameCount % 70) / 70;
    return Math.exp(-sq((p - 0.08) * 28)) + 0.6 * Math.exp(-sq((p - 0.24) * 28));
  }
  edge(a, R, hb, vi = -1) {
    const g = agit, t = frameCount;
    const n = noise(cos(a) * 1.6 + 10, sin(a) * 1.6 + 10, t * (0.004 + 0.003 * g));
    let r = R * (1 + (0.11 + 0.09 * g) * (n - 0.5) + (0.018 + 0.01 * g) * hb);
    // 限界の震え：波はほとんど回らず、その場でゆっくり脈打つ
    // 細かな揺らぎ（ビヨビヨ感）はまとめて P.wobble 倍する
    const wb = P.wobble;
    const m = noise(cos(a) * 2.2 + 40, sin(a) * 2.2 + 40, t * 0.003) * 2;   // 場所ごとに強弱をつける
    r += wb * R * (0.010 + 0.010 * g) * m * sin(a * 37 + t * 0.035) * sin(t * 0.05);
    r += wb * R * (0.010 + 0.016 * g) * sin(a * 11 - t * 0.02) * sin(t * 0.031 + 1);
    r += wb * R * (0.003 + 0.005 * g) * m * sin(a * 83 + t * 0.05) * sin(t * 0.07 + 2);
    r += wb * R * (0.0008 + 0.004 * g) * (Math.random() - 0.5);
    // 頂点ごとの細かなギザギザ（ゆっくり入れ替わる）
    const jt = vi >= 0 ? hash(vi, floor(t / 8)) : 0;
    r += wb * R * (0.004 + 0.003 * g) * jt;
    // ひびの衝撃
    for (const im of this.impacts) {
      let d = a - im.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const env = Math.exp(-(d * d) / (im.w * im.w));
      const envJ = Math.exp(-(d * d) / (im.w * im.w * 2.2));
      if (envJ < 0.01) continue;
      const decay = Math.exp(-im.age / 150);
      r -= im.sg * R * im.amp * decay * env * (0.6 + 0.4 * Math.cos(im.age * 0.06 + d * 9 + im.ph));
    }
    return r;
  }
  // 歪んだ場所の細かなギザギザ。一瞬鋭く現れ、約0.2秒で滑らかに戻る
  jag(a, R, si) {
    let r = 0;
    for (const im of this.impacts) {
      const fade = Math.exp(-im.age / 4);
      if (fade < 0.02) continue;
      let d = a - im.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const envJ = Math.exp(-(d * d) / (im.w * im.w * 2.2));
      if (envJ < 0.01) continue;
      r += R * im.amp * 0.42 * P.jag * fade * envJ * hash(si, im.ph * 1000 + floor(im.age / 3));
    }
    return r;
  }
  draw(breath) {
    const hb = this.heartbeat(), x = this.x, y = this.y;
    const R = this.R = 440 * (1 + 0.08 * Math.sin(millis() / 4000 * TWO_PI));   // 4秒周期の呼吸
    for (const im of this.impacts) im.age++;
    this.impacts = this.impacts.filter(im => im.age < 700);
    noFill();
    // ひびと同じ太さ・同じ色の線
    stroke(228, 240, 255, 115);
    strokeWeight(P.ring);
    // 輪郭は200点の折れ線。その間を細かく分割し、衝撃のギザギザだけを細かい刻みで乗せる
    const N = 200, SUB = 4, base = [];
    for (let i = 0; i <= N; i++) base.push(i < N ? this.edge(TWO_PI * i / N, R, hb, i) : 0);
    base[N] = base[0];
    beginShape();
    for (let i = 0; i < N; i++) {
      for (let s = 0; s < SUB; s++) {
        const u = s / SUB, a = TWO_PI * (i + u) / N;
        const r = base[i] + (base[i + 1] - base[i]) * u + this.jag(a, R, i * SUB + s);
        vertex(x + cos(a) * r, y + sin(a) * r);
      }
    }
    endShape(CLOSE);
  }
}

// ---------------- 薄氷と緊張の膜 ----------------

// ひびは「出来事（event）」ごとに線分を記録する。
// 走り終えてしばらく経つと、枝の先端から根元へ向かって縮んで消える（無音）。
// 枝（branch）ごとに線分を持ち、子の枝が消えきるまで親の枝は分岐点より先へは縮まない。
// そのため細い枝先から先に消え、太い根元が最後に残る。枝ごとに速さがばらつき、全体は細く薄くなっていく。
// ひびが入ってから縮み始めるまでの時間は P.hold（秒）で決まる。
// 伸び終えてからも最低 20 フレーム（約 0.33 秒）は残すが、P.hold がそれより短ければ P.hold に合わせる（0 なら伸び終えた瞬間から縮む）
const NB = 40;               // 線幅のまとめ数（0.3〜4.2 を 0.1 刻み。根元を太くしても収まるよう広げた）
let events = [];

// 自動で入るひびの起点は、画面中央の正方形（画面の高さ×高さ）の中に限る
const SQ0 = WW / 2 - WH / 2, SQ1 = WW / 2 + WH / 2;
const inSquare = (x, y) => x >= SQ0 && x <= SQ1 && y >= 0 && y <= WH;
function randomOrigin() {
  if (P.spread >= 500) return [random(SQ0, SQ1), random(WH)];   // 最大値では元の版と同じく正方形の中で一様に
  // ◯の縁からの距離が正規分布になるように選ぶ。正方形からはみ出したら選び直す
  for (let n = 0; n < 20; n++) {
    const a = random(TWO_PI), r = Math.abs(bubble.R + randomGaussian(0, P.spread));
    const x = bubble.x + Math.cos(a) * r, y = bubble.y + Math.sin(a) * r;
    if (inSquare(x, y)) return [x, y];
  }
  return [random(SQ0, SQ1), random(WH)];
}

function randomScar() {
  for (let n = 0; n < 6; n++) {
    const e = random(events);
    const br = e && random(e.branches);
    if (br && br.segs.length) {
      const s = random(br.segs);
      if (inSquare(s[2], s[3])) return [s[2], s[3]];   // 正方形の外に伸びた傷からは起こさない
    }
  }
  return null;
}

function creakAt(px, py, withShake, big = false, anchored = false) {
  if (!anchored && events.length > 3 && random(1) < 0.65) {
    const p = randomScar(); if (p) { px = p[0]; py = p[1]; }
  }
  bubble.hit(px, py, big ? 0.07 + agit * 0.015 : 0.025, big ? 0.55 : 0.32);
  const ev = { branches: [], tips: 0, E: null, R0: null, S: frameCount, total: 0, left: 0 };
  events.push(ev);
  const k = floor(random(big ? 5 : 3, big ? 10 : 7));
  for (let i = 0; i < k; i++) {
    const t = new CrackTip(ev, px, py, random(TWO_PI),
      random(big ? 140 : 70, big ? 420 : 260) * P.len, random(big ? 0.9 : 0.55, big ? 1.5 : 1.0));
    t.root = true;
    tips.push(t);
  }
  if (withShake) {
    creakSound(big, px);
  }
}

function scheduleCreak() {
  // 時間がたつほど、そして動揺が大きいほど、軋みの間隔は詰まっていく
  const base = Math.max(10, 120 - frameCount / 40) / (1 + agit * 1.5);
  // P.freq 倍の頻度にする（間隔を P.freq で割る）
  nextCreak = frameCount + Math.max(1, floor(Math.max(4, base * random(0.5, 1.5)) / P.freq), Math.round(P.gap * 60));
}

function drawIce() {
  const born = [];
  for (let i = tips.length - 1; i >= 0; i--) {
    if (!tips[i].grow(born)) { tips[i].ev.tips--; tips.splice(i, 1); }
  }
  tips.push(...born);

  const f = frameCount;
  const AB = 8;                                      // 濃さの段階数
  const paths = new Map();                           // 線幅と濃さの組ごとに Path2D をまとめる
  const vary = P.vary;
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev.E === null && ev.tips <= 0) { ev.E = f; ev.R0 = Math.max(f + Math.min(20, Math.round(P.hold * 60)), ev.S + Math.round(P.hold * 60)); }
    let shrinking = ev.R0 !== null && f > ev.R0;
    if (shrinking) {
      if (!ev.total) { ev.total = 0; for (const br of ev.branches) ev.total += br.segs.length; ev.total = Math.max(1, ev.total); }
      // 子の枝が残っている間は、親の枝はその分岐点より先へは縮まない
      for (const br of ev.branches) br.lim = 0;
      for (const br of ev.branches) if (br.parent && br.segs.length) br.parent.lim = Math.max(br.parent.lim, br.at);
      ev.left = 0;
      for (const br of ev.branches) {
        if (br.segs.length > br.lim) {
          // 速さ：基本は伸びたときと同じ（1フレーム3歩）× P.shrink。枝ごとの差とノイズの揺らぎを vary で強める
          const wob = 1 + 0.9 * vary * (noise(br.seed, f * 0.025) * 2 - 1);
          const k = Math.max(0.08, (1 + 0.8 * vary * br.u) * wob);
          br.acc += 3 * P.shrink * k;
          let n = Math.floor(br.acc); br.acc -= n;
          while (n-- > 0 && br.segs.length > br.lim) br.segs.pop();
        }
        ev.left += br.segs.length;
      }
      if (ev.left === 0) { events.splice(i, 1); continue; }
    }
    // 消え進んだ割合に応じて、細く・薄くする
    const pr = shrinking ? 1 - ev.left / ev.total : 0;
    const wMul = 1 - 0.7 * P.fade * pr;
    const ab = Math.min(AB - 1, Math.floor(P.fade * pr * AB));
    for (const br of ev.branches) {
      for (const sg of br.segs) {
        const wb = wMul < 1 ? Math.max(0, Math.round(((0.3 + sg[5] * 0.1) * wMul - 0.3) / 0.1)) : sg[5];
        const key = wb * AB + ab;
        let p = paths.get(key); if (!p) { p = new Path2D(); paths.set(key, p); }
        p.moveTo(sg[0], sg[1]); p.lineTo(sg[2], sg[3]);
      }
    }
  }
  const ctx = drawingContext;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const [key, p] of paths) {
    const wb = Math.floor(key / AB), ab = key % AB;
    const wMinAlpha = 0.45 * (1 - 0.85 * (ab / (AB - 1)));
    ctx.lineWidth = 0.3 + wb * 0.1;
    ctx.strokeStyle = `rgba(228,240,255,${wMinAlpha.toFixed(3)})`;
    ctx.stroke(p);
  }
  ctx.restore();
}

// 枝：線分の列。parent の at 番目の線分の先から分かれた
function newBranch(ev, parent) {
  const br = { segs: [], parent, at: parent ? parent.segs.length : 0, lim: 0, acc: 0, seed: random(1000), u: random(-1, 1) };
  ev.branches.push(br);
  return br;
}

class CrackTip {
  constructor(ev, x, y, a, maxLen, w, parentBr = null) {
    Object.assign(this, { ev, x, y, a, maxLen, w });
    this.br = newBranch(ev, parentBr);
    this.len = 0; this.seed = random(1000); this.cool = 0; this.acc = 0;
    this.root = false;   // 起点から伸びる最初の先端だけ true。最初に枝分かれしたら false になる
    ev.tips++;
  }
  grow(born) {
    // 1フレームに進む歩数は 3 × P.grow。端数は次のフレームに持ち越す
    this.acc += 3 * P.grow;
    const steps = Math.floor(this.acc);
    this.acc -= steps;
    for (let k = 0; k < steps; k++) {
      const step = random(2.2, 4.8);
      const rough = Math.max(0, 2 - P.smooth);                           // なめらかさ 1 で元の曲がり方、2 でまっすぐ
      this.a += ((noise(this.x * 0.01, this.y * 0.01, this.seed) - 0.5) * 0.28 + random(-0.26, 0.26)) * rough;
      if (random(1) < 0.06 * Math.min(1, rough)) this.a += random(-0.5, 0.5) * rough;   // ときどき鋭く折れる
      const zig = random(-1.1, 1.1) * rough;                               // 進路は保ったまま、横にわずかにぶれる
      const nx = this.x + cos(this.a) * step - sin(this.a) * zig;
      const ny = this.y + sin(this.a) * step + cos(this.a) * zig;
      const taper = 1 - (this.len / this.maxLen) * 0.65;
      const lw = Math.max(0.3, this.w * taper) * (this.root ? P.root : 1);   // 根元は P.root 倍の太さ
      const wb = constrain(Math.round((lw - 0.3) / 0.1), 0, NB - 1);
      this.br.segs.push([this.x, this.y, nx, ny, frameCount, wb]);
      this.x = nx; this.y = ny; this.len += step;
      // 膜に触れたひびは、その場所を大きく歪ませる（押し込むか、引き裂くように突き出す）
      if (this.cool > 0) this.cool--;
      else if (Math.abs(dist(nx, ny, bubble.x, bubble.y) - bubble.R) < 7) {
        bubble.hit(nx, ny, random(0.05, 0.09) * (0.6 + this.w * 0.5), random(0.16, 0.3), random(1) < 0.7 ? 1 : -1);
        this.cool = 25;
      }
      if (random(1) < 0.045 * P.branch && this.w > 0.3 && tips.length + born.length < 420) {
        this.root = false;   // 最初の枝分かれから先は元の太さに戻す
        born.push(new CrackTip(this.ev, nx, ny, this.a + random(0.5, 1.3) * (random(1) < 0.5 ? 1 : -1),
          (this.maxLen - this.len) * random(0.4, 0.8), this.w * 0.72, this.br));
      }
      if (this.len >= this.maxLen || nx < -10 || nx > WW + 10 || ny < -10 || ny > WH + 10) return false;
    }
    return true;
  }
}

// 次の呼吸さえも値踏みされる
function updateBreath(breath) {
  if (breath > 0.999 && !breathFired) {
    breathFired = true;
    const v = 0.01 * Math.pow(1.0006, frameCount / 10);
    const k = floor(random(1, 4));
    for (let i = 0; i < k; i++)
      breathTags.push(new BreathTag(random(WW * 0.2, WW * 0.8), random(WH * 0.9, WH * 0.94), v * random(0.97, 1.05)));
  }
  if (breath < 0.9) breathFired = false;
}

class BreathTag {
  constructor(x, y, v) { this.x = x; this.y = y; this.v = v; this.age = 0; this.a = 0; }
  update() {
    this.age++; this.y -= 0.15;
    this.a = this.age < 30 ? this.age * 6 : Math.max(0, 180 - (this.age - 30) * 1.3);
    return this.age < 200;
  }
  draw() {
    textAlign(CENTER, CENTER); textSize(11); noStroke();
    fill(210, 225, 255, this.a); text(this.v.toFixed(4), this.x, this.y);
    noFill(); stroke(210, 225, 255, this.a * 0.4); strokeWeight(1);
    ellipse(this.x, this.y + 12, 5, 5);
  }
}

// ---------------- 音（Web Audio で合成） ----------------

let actx = null, master = null, verb = null, soundOn = false, lastSound = 0;

function makeImpulse(sec) {
  const sr = actx.sampleRate, n = Math.floor(sr * sec);
  const buf = actx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  }
  return buf;
}

function initAudio() {
  if (actx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  const comp = actx.createDynamicsCompressor();
  master = actx.createGain();
  master.gain.value = 0;
  master.connect(comp); comp.connect(actx.destination);
  verb = actx.createConvolver();
  verb.buffer = makeImpulse(2.4);
  const vg = actx.createGain(); vg.gain.value = 0.55;
  verb.connect(vg); vg.connect(master);
}

function out(node, px, wet = 0.3) {
  let n = node;
  if (actx.createStereoPanner) {
    const p = actx.createStereoPanner();
    p.pan.value = constrain((px / WW) * 2 - 1, -0.9, 0.9);
    node.connect(p); n = p;
  }
  n.connect(master);
  const s = actx.createGain(); s.gain.value = wet;
  n.connect(s); s.connect(verb);
}

// 氷が割れる音：鋭い破断音 → 微小な破断が連なるパチパチ音
function creakSound(big, px = WW / 2) {
  if (!soundOn || !actx) return;
  const now = actx.currentTime;
  if (now - lastSound < 0.07) return;
  lastSound = now;
  const sr = actx.sampleRate;
  const dur = big ? random(1.4, 2.2) : random(0.35, 0.9);
  const n = Math.floor(sr * dur);
  const buf = actx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const rnd = () => Math.random() * 2 - 1;
  const click = (t0, amp, tauSec) => {
    const tau = Math.max(1, sr * tauSec), len = Math.floor(tau * 6);
    for (let i = 0; i < len && t0 + i < n; i++) d[t0 + i] += amp * rnd() * Math.exp(-i / tau);
  };

  // 1) 破断の瞬間：密集した数発のクリック
  const snaps = big ? 5 + floor(random(5)) : 2 + floor(random(3));
  for (let k = 0; k < snaps; k++) {
    click(Math.floor(sr * random(0, big ? 0.03 : 0.015)), random(0.6, 1.0) * (k === 0 ? 1.3 : 1), random(0.0002, 0.0012));
  }

  // 2) 微小破断の連鎖：最初は密に、だんだんまばらに。大半は小さく、たまに大きい
  const rate0 = big ? random(500, 900) : random(250, 550);
  const tauRate = big ? random(0.25, 0.5) : random(0.08, 0.2);
  let t = sr * 0.005;
  while (t < n) {
    const sec = t / sr;
    const rate = rate0 * Math.exp(-sec / tauRate) + (big ? 12 : 4);
    t += sr * (-Math.log(1 - Math.random()) / rate);
    const amp = Math.pow(Math.random(), 3) * 0.7 * Math.exp(-sec / (tauRate * 3));
    click(Math.floor(t), amp, random(0.00005, 0.0004));
  }

  // 正規化して、端を軽くフェード
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  const k = peak > 0 ? 0.95 / peak : 1;
  const fade = Math.floor(sr * 0.05);
  for (let i = 0; i < n; i++) d[i] *= k * (i > n - fade ? (n - i) / fade : 1);

  const src = actx.createBufferSource(); src.buffer = buf;
  const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = big ? 180 : 260;
  const pk = actx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = random(1800, 3200); pk.Q.value = 1.2; pk.gain.value = 4;
  const g = actx.createGain(); g.gain.value = (big ? 0.85 : 0.45) * random(0.75, 1);
  src.connect(hp); hp.connect(pk); pk.connect(g);
  out(g, px, big ? 0.22 : 0.14);
  src.start(now);
}

function setSound(on) {
  if (on) {
    initAudio();
    if (actx) {
      if (actx.state !== 'running') actx.resume();
      const b = actx.createBufferSource(); b.buffer = actx.createBuffer(1, 1, 22050);   // iOS の音声ロック解除
      b.connect(actx.destination); b.start(0);
    }
  }
  soundOn = on && !!actx;
  if (actx) master.gain.setTargetAtTime(soundOn ? 0.9 : 0, actx.currentTime, 0.25);
  // BGM はひびの音と一緒にオン／オフする
  const bgm = document.getElementById('bgm');
  if (bgm) {
    bgm.volume = P.bgm;
    if (soundOn) { const pr = bgm.play(); if (pr) pr.catch(() => {}); }
    else bgm.pause();
  }
  const snd = document.getElementById('snd');
  if (snd) snd.textContent = soundOn ? '音を消す' : '音を出す';
}
{ const snd = document.getElementById('snd'); if (snd) snd.addEventListener('click', e => { e.stopPropagation(); setSound(!soundOn); }); }

// ---------------- 調整パネル ----------------

// data-k の名前で P を書き換える。値は表示欄にも出す
function initPanel() {
  const inputs = document.querySelectorAll('#panel input[type=range]');
  const show = el => { const o = el.parentElement.querySelector('output'); if (o) o.textContent = (+el.value).toFixed(el.dataset.d !== undefined ? +el.dataset.d : 2) + (el.dataset.u || ''); };
  inputs.forEach(el => {
    el.value = P[el.dataset.k]; show(el);
    el.addEventListener('input', () => {
      P[el.dataset.k] = +el.value; show(el);
      if (el.dataset.k === 'bgm') document.getElementById('bgm').volume = P.bgm;
      if (el.dataset.k === 'freq') scheduleCreak();   // 頻度を変えたらすぐ次のひびの時刻を決め直す
    });
  });
  // P の値をスライダーと音量に反映する
  // 外から P を書き換えたとき（タイムライン）にスライダーの表示を合わせる
  syncPanel = () => inputs.forEach(el => { if (document.activeElement !== el) { el.value = P[el.dataset.k]; show(el); } });
  const apply = vals => {
    for (const k in DEFAULTS) if (typeof vals[k] === 'number' && isFinite(vals[k])) P[k] = vals[k];
    inputs.forEach(el => { el.value = P[el.dataset.k]; show(el); });
    document.getElementById('bgm').volume = P.bgm;
    scheduleCreak();
  };
  document.getElementById('reset').addEventListener('click', () => apply(DEFAULTS));
  initPresets(apply);
  initTimeline();
  // H キーでパネルを隠す／出す（展示のとき用）
  window.addEventListener('keydown', e => {
    if (e.key === 'h' || e.key === 'H') { document.getElementById('panel').classList.toggle('hide'); windowResized(); }
  });
}

// ---------------- プリセット（8つのスロット） ----------------
// serve.py で開いたとき（http://localhost:8000/index.html）は、フォルダーの parameter.txt に直接読み書きする。
//   起動時に parameter.txt からスロットを読み込み、スロットに保存するたびに parameter.txt を上書きする。ダイアログは出ない。
// それ以外（index.html を直接開いたときなど）は、これまでどおりブラウザ（localStorage）に残し、
//   「テキストに保存」で保存先を選ぶか（Chrome・Edge）、ダウンロードする。

const PRESET_KEY = 'homeostasis-presets';
const PRESET_FILE = 'parameter.txt';
const NSLOT = 8;   // スロットの数
let presets = Array(NSLOT).fill(null);
let fileHandle = null;
let serverMode = false;   // serve.py 経由で parameter.txt に書き込めるとき true

function presetText() {
  return JSON.stringify({ app: 'Homeostasis', version: 1, savedAt: new Date().toISOString(), slots: presets }, null, 2) + '\n';
}

async function writePresetFile() {
  if (serverMode) {
    try {
      const r = await fetch(PRESET_FILE, { method: 'POST', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: presetText() });
      return r.ok;
    } catch (e) { console.warn(e); return false; }
  }
  if (!fileHandle) return false;
  try {
    const w = await fileHandle.createWritable();
    await w.write(presetText()); await w.close();
    return true;
  } catch (e) { console.warn(e); return false; }
}

function downloadPresetFile() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([presetText()], { type: 'text/plain' }));
  a.download = PRESET_FILE;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function initPresets(apply) {
  const status = document.getElementById('pstatus');
  const say = t => { status.textContent = t; };
  try { const v = JSON.parse(localStorage.getItem(PRESET_KEY)); if (v && Array.isArray(v.slots)) presets = v.slots.slice(0, NSLOT).concat(Array(NSLOT).fill(null)).slice(0, NSLOT); } catch (e) {}
  const keep = () => { try { localStorage.setItem(PRESET_KEY, presetText()); } catch (e) {} };
  const mark = () => document.querySelectorAll('#presets [data-load]').forEach(b => { b.disabled = !presets[+b.dataset.load]; });
  mark();

  // http で開いているなら（serve.py でも GitHub Pages でも）、起動時に parameter.txt からスロットを読み込む
  if (location.protocol.startsWith('http')) {
    fetch(PRESET_FILE, { cache: 'no-store' }).then(async r => {
      if (!r.ok) return;
      let v = null;
      try { v = JSON.parse(await r.text()); } catch (e) {}
      const slots = v && Array.isArray(v.slots) ? v.slots.slice(0, NSLOT) : [];
      // 起動時は parameter.txt の値を使う（ブラウザに残っていたスロットより優先）
      if (slots.length) { presets = slots.concat(Array(NSLOT).fill(null)).slice(0, NSLOT); keep(); mark(); }
      if (r.headers.get('X-Homeostasis-Save') !== '1') {
        // GitHub Pages などで開いたとき：保存はブラウザ内だけ。次に開くとまた parameter.txt に戻る
        if (slots.length) say('parameter.txt を読み込みました');
        return;
      }
      serverMode = true;
      say('parameter.txt に自動で保存します');
    }).catch(() => {});
  }

  document.querySelectorAll('#presets [data-save]').forEach(b => b.addEventListener('click', async () => {
    const i = +b.dataset.save;
    presets[i] = Object.assign({}, P);
    keep(); mark();
    say((await writePresetFile()) ? `スロット${i + 1}に保存し、ファイルにも書き込みました` : `スロット${i + 1}に保存しました`);
  }));
  document.querySelectorAll('#presets [data-load]').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.load;
    if (presets[i]) { apply(presets[i]); say(`スロット${i + 1}を読み込みました`); }
  }));

  // 書き出す：Chrome・Edge では保存先を選び、以後は自動で書き込む。それ以外はダウンロード
  document.getElementById('pexport').addEventListener('click', async () => {
    if (serverMode) { say((await writePresetFile()) ? 'parameter.txt に保存しました' : 'parameter.txt に保存できませんでした'); return; }
    if (window.showSaveFilePicker) {
      try {
        fileHandle = await window.showSaveFilePicker({ suggestedName: PRESET_FILE, types: [{ description: 'テキスト', accept: { 'text/plain': ['.txt'] } }] });
        if (await writePresetFile()) say('ファイルに書き込みました。以後、保存するたびに自動で書き込みます');
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    downloadPresetFile(); say(`${PRESET_FILE} をダウンロードしました`);
  });

  // 読み込む：書き出したテキストファイルからスロットを復元する
  const fin = document.getElementById('pfile');
  document.getElementById('pimport').addEventListener('click', () => fin.click());
  fin.addEventListener('change', async () => {
    const f = fin.files[0]; fin.value = '';
    if (!f) return;
    try {
      const v = JSON.parse(await f.text());
      if (!v || !Array.isArray(v.slots)) throw new Error('slots がない');
      presets = v.slots.slice(0, NSLOT).concat(Array(NSLOT).fill(null)).slice(0, NSLOT);
      keep(); mark(); say(`${f.name} からスロットを読み込みました`);
    } catch (e) { say('読み込めませんでした（形式が違います）'); }
  });
}

// ---------------- タイムライン（BGM に合わせてプリセットを切り替える） ----------------
// timeline.txt の「開始時刻 プリセット番号」に従い、BGM の再生位置（currentTime）でプリセットを選ぶ。
// 切り替わるときは P.xfade 秒かけて、今の値から次のプリセットの値へなめらかに移る。
// 早送り・巻き戻し・ループしても、再生位置から毎フレーム選び直すので追従する。

const TIMELINE_FILE = 'timeline.txt';
// timeline.txt が読めないとき（index.html を直接開いたときなど）に使う既定値
const TIMELINE_DEFAULT = '0:00 1\n0:36 2\n2:36 1\n2:54 2\n3:54 1\n';
const TL_SKIP = { bgm: 1, xfade: 1 };   // タイムラインでは動かさない値（音量と切り替え時間）
let timeline = [], tlOn = false, tlCur = -1, tlFrom = null, tlTo = null, tlT0 = 0;
let syncPanel = () => {};

function parseTimeline(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const m = line.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)\s+([1-8])$/);
    if (!m) continue;
    out.push({ t: (m[1] ? +m[1] * 60 : 0) + +m[2], slot: +m[3] - 1 });
  }
  return out.sort((a, b) => a.t - b.t);
}

const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

async function loadTimeline() {
  let text = null;
  try {
    const r = await fetch(TIMELINE_FILE, { cache: 'no-store' });
    if (r.ok) text = await r.text();
  } catch (e) {}
  timeline = parseTimeline(text || TIMELINE_DEFAULT);
  tlCur = -1;
  return text !== null;
}

function initTimeline() {
  const box = document.getElementById('tlon'), info = document.getElementById('tlinfo');
  box.addEventListener('change', () => { tlOn = box.checked; tlCur = -1; if (!tlOn) info.textContent = ''; });
  document.getElementById('tlreload').addEventListener('click', async () => {
    const ok = await loadTimeline();
    info.textContent = ok ? `timeline.txt を読み込みました（${timeline.length} 区間）` : 'timeline.txt を読めないので既定のタイムラインを使います';
  });
  loadTimeline();
}

function updateTimeline() {
  if (!tlOn || !timeline.length) return;
  const bgm = document.getElementById('bgm');
  const now = bgm ? bgm.currentTime : 0;
  // 今の再生位置を含む区間を探す
  let idx = 0;
  for (let i = 0; i < timeline.length; i++) if (timeline[i].t <= now) idx = i;
  const slot = timeline[idx].slot;
  const target = presets[slot];
  if (idx !== tlCur) {
    tlCur = idx;
    if (target) { tlFrom = Object.assign({}, P); tlTo = target; tlT0 = millis(); }
  }
  if (tlFrom && tlTo) {
    const u = P.xfade > 0 ? Math.min(1, (millis() - tlT0) / (P.xfade * 1000)) : 1;
    const e = u * u * (3 - 2 * u);   // なめらかに加速・減速する
    for (const k in DEFAULTS) {
      if (TL_SKIP[k] || typeof tlTo[k] !== 'number') continue;
      P[k] = tlFrom[k] + (tlTo[k] - tlFrom[k]) * e;
    }
    if (u >= 1) { tlFrom = tlTo = null; }   // 移り終えたら、次の区間までは手で動かしてもよい
  }
  if (frameCount % 10 === 0) {
    syncPanel();
    const next = timeline[idx + 1];
    const info = document.getElementById('tlinfo');
    if (info) info.textContent =
      `♪ ${fmtTime(now)}　プリセット${slot + 1}${target ? '' : '（空）'}` + (next ? `　次は ${fmtTime(next.t)} からプリセット${next.slot + 1}` : '');
  }
}

// ---------------- 完成版（UI なし） ----------------
// 起動時に parameter.txt（プリセット）と timeline.txt を読み込み、タイムラインに従って動く。
// 音はブラウザの決まりで、画面を一度クリック／タップしたときに BGM と一緒に始まる。F キーで全画面。

async function initFinal() {
  try {
    const r = await fetch(PRESET_FILE, { cache: 'no-store' });
    if (r.ok) {
      const v = JSON.parse(await r.text());
      if (v && Array.isArray(v.slots)) presets = v.slots.slice(0, NSLOT).concat(Array(NSLOT).fill(null)).slice(0, NSLOT);
    }
  } catch (e) { console.warn('parameter.txt を読めませんでした。serve.py（start.command）で開いてください', e); }
  await loadTimeline();
  // 最初の区間のプリセットを、切り替えの時間をかけずにそのまま使う
  const first = timeline.length && presets[timeline[0].slot];
  if (first) for (const k in DEFAULTS) if (typeof first[k] === 'number') P[k] = first[k];
  const bgm = document.getElementById('bgm');
  if (bgm) bgm.volume = P.bgm;
  tlOn = true; tlCur = 0; tlFrom = tlTo = null;
  if (typeof frameCount === 'number') scheduleCreak();   // p5 の準備がまだなら、setup() で決まる
  window.addEventListener('keydown', e => {
    if (e.key === 'f' || e.key === 'F') {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
    }
  });
}

if (document.getElementById('panel')) initPanel(); else initFinal();
