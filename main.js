import * as T from "three";
const $ = (s) => document.getElementById(s),
  { sin, cos, hypot, random, PI, min, max, floor } = Math,
  rand = (n) => random() * n,
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
const renderer = new T.WebGLRenderer({ antialias: true }),
  scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180);
document.body.prepend(renderer.domElement);
scene.background = new T.Color(0x99be58);
const sun = new T.DirectionalLight(0xffebbe, 2.25);
sun.position.set(-8, 14, 4);
scene.add(sun, new T.HemisphereLight(0xfff9ef, 0x9a8baf, 1.9));
// Batch repeated primitives into one draw call per geometry
const shapes = [
  new T.BoxGeometry(),
  new T.DodecahedronGeometry(0.57),
  new T.ConeGeometry(0.57, 1, 7),
  new T.CylinderGeometry(0.5, 0.5, 1, 12),
  new T.CircleGeometry(0.5, 16),
];
const batches = shapes.map((g, i) => {
  const m = new T.InstancedMesh(
    g,
    i === 4
      ? new T.MeshBasicMaterial({
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        })
      : new T.MeshStandardMaterial({ flatShading: true }),
    12000,
  );
  m.frustumCulled = false;
  scene.add(m);
  return m;
});
const obj = new T.Object3D(),
  color = new T.Color();
function part(k, c, x, y, z, w, h, d, rz = 0, rx = 0, ry = 0) {
  const m = batches[k];
  if (m.count >= 12000) return;
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  obj.scale.set(w, h, d);
  obj.updateMatrix();
  m.setMatrixAt(m.count, obj.matrix);
  m.setColorAt(m.count++, color.set(c));
}
const box = (...a) => part(0, ...a),
  rock = (...a) => part(1, ...a),
  cone = (...a) => part(2, ...a),
  shadow = (x, z, w, d) =>
    part(4, 0x263230, x + 0.15, 0.04, z, w, d, 1, 0, -PI / 2);
const wood = 0x77412b,
  dark = 0x32232a,
  gold = 0xffbc21,
  cream = 0xffe6b2,
  red = 0xc22b32,
  green = 0x13745a;
let state = "home",
  p,
  carts,
  foes,
  loot,
  fx,
  t,
  spawn,
  nextBoss,
  kills,
  robbed,
  bosses,
  allies,
  lost,
  notice,
  heat,
  span,
  aspect,
  sim = 0;
let record = { best: 0, medals: [], runs: [] };
try {
  Object.assign(record, JSON.parse(localStorage.korovany));
} catch {}
const music = new Audio("chase.mp3");
music.loop = true;
music.volume = 0.28;
let audio,
  mute = false;
function sound(f, end, d = 0.1, type = "sine") {
  if (mute || !audio) return;
  const o = audio.createOscillator(),
    v = audio.createGain(),
    now = audio.currentTime;
  o.type = type;
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(end, now + d);
  v.gain.value = 0.065;
  v.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(v).connect(audio.destination);
  o.start();
  o.stop(now + d);
}
function play() {
  if (!mute) {
    audio ??= new AudioContext();
    audio.resume();
    music.play().catch(() => {});
  }
}
$("sound").onclick = () => {
  mute = !mute;
  $("sound").textContent = mute ? "♫ Выкл" : "♫ Вкл";
  if (mute) music.pause();
  else play();
};
const keys = new Set();
let touch = null,
  dx = 0,
  dz = 0;
function resetInput() {
  keys.clear();
  touch = null;
  dx = dz = 0;
  $("joy").hidden = true;
}
function screen(mode, html = "") {
  state = mode;
  resetInput();
  $("veil").className = mode === "home" ? "home" : "";
  $("veil").hidden = mode === "run";
  $("panel").innerHTML = html;
  $("hud").hidden = $("pause").hidden = mode !== "run";
  if (mode === "run") play();
  else music.pause();
}
function button(label, fn, cls = "go") {
  const b = document.createElement("button");
  b.innerHTML = label;
  b.className = cls;
  b.onclick = fn;
  $("panel").append(b);
}
function home() {
  screen(
    "home",
    "<small>◆　 ЛЕСНОЙ РАЗБОЙ 　◆</small><h1>ГРАБИТЬ<br><b>КОРОВАНЫ</b></h1>",
  );
  button("▶　В ЛЕС", start);
  button("Рекорды", records, "");
  $("panel").insertAdjacentHTML(
    "beforeend",
    "<p>WASD / палец — бежать　 •　 Пробел — рывок<br>Подойди к повозке. Топор сам всё сделает.</p>",
  );
}
const badges = [
  "Первый корован",
  "Пять за раз",
  "Гроза воевод",
  "Сто золотых",
  "Три минуты на воле",
];
function records() {
  screen(
    "records",
    "<h2>Лесная слава</h2>" +
      (record.runs
        .map(
          (r, i) =>
            "<p>" +
            (i + 1) +
            ".　" +
            r.gold +
            " зол.　 •　" +
            r.c +
            " кор.　 •　" +
            time(r.t) +
            "</p>",
        )
        .join("") || "Пока тихо") +
      "<p>" +
      badges
        .map((s, i) => (record.medals.includes(i) ? "★ " : "☆ ") + s)
        .join("<br>") +
      "</p>",
  );
  button("Назад", home);
}
function pause() {
  if (state === "run") {
    screen(
      "pause",
      "<h2>Привал</h2><p>Золотая стрелка ведёт к повозке.<br>Синие кристаллы дают опыт. Рывок спасает от ударов.</p>",
    );
    button("Продолжить", () => screen("run"));
    button("В меню", home, "");
  } else if (state === "pause") screen("run");
}
$("pause").onclick = pause;
onblur = () => {
  resetInput();
  if (state === "run") pause();
};
onkeydown = (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "Escape") pause();
  if (e.code === "Space") {
    e.preventDefault();
    dash();
  }
};
onkeyup = (e) => keys.delete(e.code);
onpointerdown = (e) => {
  if (state !== "run" || touch || e.target.closest("button")) return;
  touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  let j = $("joy");
  j.hidden = false;
  j.style.left = touch.x - 48 + "px";
  j.style.top = touch.y - 48 + "px";
  j.firstChild.style.transform = "none";
};
onpointermove = (e) => {
  if (touch?.id !== e.pointerId) return;
  let x = e.clientX - touch.x,
    y = e.clientY - touch.y,
    s = max(35, hypot(x, y));
  dx = x / s;
  dz = y / s;
  $("joy").firstChild.style.transform =
    "translate(" + dx * 30 + "px," + dz * 30 + "px)";
};
onpointerup = onpointercancel = (e) => {
  if (touch?.id === e.pointerId) resetInput();
};
function dash() {
  if (state === "run" && p.cd <= 0) {
    p.cd = 2.5;
    p.rush = 0.18;
    p.safe = 0.32;
    sound(430, 60, 0.2, "triangle");
  }
}
$("dash").onpointerdown = dash;
const time = (s) =>
  [floor(s / 60), floor(s % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
function start() {
  p = {
    x: 0,
    z: 1,
    vx: 1,
    vz: 0,
    hp: 100,
    max: 100,
    level: 1,
    xp: 0,
    need: 9,
    gold: 0,
    speed: 5.7,
    power: 12,
    range: 2.6,
    delay: 0.55,
    attack: 0,
    safe: 0,
    rush: 0,
    cd: 0,
    magnet: 3,
  };
  t = kills = robbed = bosses = lost = 0;
  heat = 1;
  spawn = 2;
  nextBoss = 50;
  foes = [];
  loot = [];
  fx = [];
  allies = [];
  carts = [];
  cart(-4, 0, 1);
  cart(8, 12, -1);
  cart(-9, -12, 1);
  say("Бей повозки и собирай золото!");
  screen("run");
}
function say(s) {
  $("note").textContent = s;
  notice = t + 3;
}
function enemy(x, z, boss = false) {
  const fast = random() < 0.3,
    hp = boss ? 125 + t * 1.6 : 16 + floor(t / 15) * 4;
  foes.push({
    x,
    z,
    boss,
    fast,
    hp,
    max: hp,
    speed: (boss ? 2.45 : fast ? 3.5 : 2) + t * 0.013,
    hit: 0,
    flash: 0,
  });
}
function cart(x, z, dir) {
  carts.push({ x, z, dir, hp: 45, max: 45, cart: true });
  for (let i = 0; i < min(heat, 4); i++)
    enemy(x - dir * (2 + i), z + 1.4 * (i % 2 ? 1 : -1));
}
function end() {
  let fresh = [];
  [robbed >= 1, robbed >= 5, bosses, p.gold >= 100, t >= 180].forEach(
    (v, i) => {
      if (v && !record.medals.includes(i)) {
        record.medals.push(i);
        fresh.push(badges[i]);
      }
    },
  );
  record.runs.push({ gold: p.gold, t, c: robbed });
  record.runs.sort((a, b) => b.gold - a.gold || b.t - a.t);
  record.runs.length = min(5, record.runs.length);
  try {
    localStorage.korovany = JSON.stringify(record);
  } catch {}
  sound(270, 36, 1, "triangle");
  screen(
    "end",
    "<h2>ДОИГРАЛСЯ</h2><b>" +
      p.gold +
      " золотых　 •　" +
      time(t) +
      "</b><p>Ограблено корованов — " +
      robbed +
      "<br>Побеждено стражников — " +
      kills +
      "<br>Потеряно мужиков — " +
      lost +
      "<br>Рекорд — " +
      record.runs[0].gold +
      " зол.</p><b>" +
      fresh.join(" • ") +
      "</b><p>«А мог бы просто жить в лесу…»</p>",
  );
  button("Ещё один корован", start);
  button("В меню", home, "");
}
function upgrade() {
  p.xp -= p.need;
  p.need += 5;
  p.level++;
  sound(440, 1320, 0.5);
  screen("up", "<small>УРОВЕНЬ " + p.level + "</small><h2>Выбери добычу</h2>");
  const pool = [
    ["Колун", "+8 к урону", () => (p.power += 8)],
    [
      "Ветер в рукавах",
      "На 15% меньше пауза между ударами",
      () => (p.delay *= 0.85),
    ],
    ["Длинная ручка", "+0,55 к радиусу удара", () => (p.range += 0.55)],
    [
      "Второй завтрак",
      "+25 к запасу жизни и лечение на 55",
      () => {
        p.max += 25;
        p.hp = min(p.max, p.hp + 55);
      },
    ],
    ["Липкие руки", "+2 к радиусу сбора", () => (p.magnet += 2)],
    ["Сапоги", "+12% к скорости", () => (p.speed *= 1.12)],
    [
      "Кум Василий",
      "Ещё один боец в шайке",
      () => allies.push({ x: p.x, z: p.z, hp: 65, attack: 0 }),
    ],
  ];
  for (let i = 0; i < 3; i++) {
    let [name, info, apply] = pool.splice(floor(rand(pool.length)), 1)[0];
    button(
      "<b>" + name + "</b>" + info,
      () => {
        apply();
        screen("run");
      },
      "choice",
    );
  }
}
function burst(a, c, n = 7) {
  for (let i = 0; i < n; i++)
    fx.push({
      x: a.x,
      z: a.z,
      c,
      vx: rand(6) - 3,
      vz: rand(6) - 3,
      life: 0.36,
    });
}
function strike(a, range, dmg) {
  let hit = false;
  for (const e of [...foes, ...carts]) {
    if (e.hp <= 0 || dist(a, e) > range + (e.cart ? 0.6 : 0)) continue;
    hit = true;
    e.hp -= dmg;
    e.flash = 0.12;
    burst(e, cream, 3);
    if (e.hp > 0) continue;
    if (e.cart) {
      robbed++;
      say(["Казна наша!", "Купец подал жалобу", "Опять репа!"][robbed % 3]);
      sound(250, 700, 0.3);
    } else {
      kills++;
      if (e.boss) {
        bosses++;
        say("Воевода ушёл на пенсию!");
      }
    }
    burst(e, e.cart ? gold : red, 14);
    const count = e.cart ? 10 : e.boss ? 14 : 1;
    for (let i = 0; i < count; i++)
      loot.push({
        x: e.x + rand(2) - 1,
        z: e.z + rand(2) - 1,
        coin: !!e.cart || i % 2 === 1,
        life: 30,
      });
    if (e.cart || random() < 0.045)
      loot.push({ x: e.x, z: e.z, heal: true, life: 25 });
  }
  if (hit) {
    sound(165, 43, 0.13, "triangle");
    fx.push({ x: a.x, z: a.z, r: range, life: 0.22 });
  }
  return hit;
}
function move(a, b, s) {
  let d = dist(a, b) || 1;
  a.x += ((b.x - a.x) * s) / d;
  a.z += ((b.z - a.z) * s) / d;
}
function update(dt) {
  t += dt;
  heat = min(5, 1 + floor(robbed / 2 + t / 50));
  for (const k of ["attack", "rush", "safe", "cd"]) p[k] -= dt;
  const key = (a, b) => +(keys.has("Key" + a) || keys.has("Arrow" + b));
  let x = dx + key("D", "Right") - key("A", "Left"),
    z = dz + key("S", "Down") - key("W", "Up"),
    len = hypot(x, z);
  if (len && p.rush <= 0) {
    p.vx = x / len;
    p.vz = z / len;
  }
  p.running = len > 0 || p.rush > 0;
  if (p.running) {
    const step = dt * p.speed * (p.rush > 0 ? 4.3 : 1);
    p.x += step * p.vx;
    p.z += step * p.vz;
    if (p.rush > 0) burst(p, cream, 2);
  }
  if ((spawn -= dt) < 0) {
    spawn = max(0.24, 2.1 - t * 0.013 - heat * 0.14);
    let angle = rand(PI * 2);
    enemy(p.x + cos(angle) * 13, p.z + sin(angle) * 13);
  }
  if (t >= nextBoss) {
    nextBoss += 50;
    enemy(p.x + 9, p.z - 7, true);
    say("Воевода вышел на охоту!");
  }
  for (let a of carts) {
    a.x += a.dir * dt * 1.65;
    a.flash -= dt;
  }
  if (p.attack <= 0 && strike(p, p.range, p.power)) p.attack = p.delay;
  allies.forEach((a, i) => {
    let angle = i * 2.4 + t * 0.6;
    let target = { x: p.x + 2 * cos(angle), z: p.z + 2 * sin(angle) };
    if (dist(a, target) > 0.2) move(a, target, dt * (p.speed + 2));
    if ((a.attack -= dt) <= 0 && strike(a, 2.1, p.power * 0.65))
      a.attack = 0.75;
  });
  carts = carts.filter((a) => a.hp > 0 && dist(p, a) < 30);
  foes = foes.filter((a) => a.hp > 0 && (a.boss || dist(a, p) < 32));
  while (carts.length < 4) {
    let dir = random() < 0.5 ? 1 : -1,
      z = 12 * (Math.round(p.z / 12) + floor(rand(3)) - 1);
    cart(p.x - dir * (12 + rand(9)), z, dir);
  }
  for (let [i, e] of foes.entries()) {
    e.hit -= dt;
    e.flash -= dt;
    let target = p;
    for (const a of allies)
      if (a.hp > 0 && dist(a, e) < dist(target, e)) target = a;
    for (let j = 0; j < i; j++) {
      let d = dist(e, foes[j]);
      if (d < 0.89) move(e, foes[j], -(0.89 - d) * 0.45);
    }
    if (dist(e, target) > (e.boss ? 1.6 : 1)) move(e, target, dt * e.speed);
    else if (e.hit <= 0 && !(target.safe > 0)) {
      e.hit = 0.95;
      target.hp -= e.boss ? 30 : 8 + heat;
      burst(target, red);
      if (target === p) {
        p.safe = 0.47;
        sound(99, 28, 0.32, "sawtooth");
      }
    }
  }
  lost += allies.filter((a) => a.hp <= 0).length;
  allies = allies.filter((a) => a.hp > 0);
  if (p.hp <= 0) return end();
  loot = loot.filter((a) => {
    if (dist(a, p) < p.magnet) move(a, p, min(dt * 14, dist(a, p)));
    if (dist(a, p) < 0.65) {
      if (a.heal) p.hp = min(p.max, p.hp + 12);
      else {
        p.xp += a.coin ? 1 : 2;
        if (a.coin) p.gold += 5;
      }
      sound(a.coin ? 980 : 570, 1500);
      return false;
    }
    return (a.life -= dt) > 0;
  });
  fx = fx.filter((a) => (a.life -= dt) > 0);
  $("hp").value = p.hp / p.max;
  $("xp").value = p.xp / p.need;
  $("score").textContent = "♥ " + p.hp + "　 ◆ " + p.gold + "　 Ур. " + p.level;
  $("rank").textContent = "Розыск " + "★".repeat(heat) + "☆".repeat(5 - heat);
  $("clock").textContent = time(t) + "　 •　 Корованы " + robbed;
  $("dash").textContent = p.cd > 0 ? p.cd.toFixed(1) : "Рывок";
  if (t > notice) $("note").textContent = "";
  if (p.xp >= p.need) upgrade();
}
function man(a, kind, s = 1) {
  const { x, z } = a,
    hero = kind === 0,
    bandit = kind < 2,
    boss = kind === 3,
    coat =
      a.flash > 0
        ? 0xffffff
        : hero
          ? green
          : bandit
            ? 0x359d9a
            : boss
              ? 0x702d86
              : a.fast
                ? red
                : 0x35578e;
  let bounce = hero && !a.running ? 0 : sin(sim * 15 + x) * 0.15;
  shadow(x, z, 1.35 * s, 0.85 * s);
  function cube(c, u, v, w, l, h, d, r = 0) {
    box(
      c,
      x + u * s,
      (v + Math.abs(bounce) * 0.48) * s,
      z + w * s,
      l * s,
      h * s,
      d * s,
      r,
    );
  }
  for (let i of [-1, 1]) {
    cube(dark, i * 0.185, 0.18 + i * bounce, 0, 0.26, 0.34, 0.4);
    cube(coat, i * 0.4, 0.79, -i * bounce, 0.23, 0.47, 0.35, i * 0.28);
    cube(0xf7a264, i * 0.47, 0.65, -i * bounce + 0.12, 0.24, 0.23, 0.24);
  }
  cube(coat, 0, 0.76, 0, 0.72, 0.83, 0.5);
  cube(dark, 0, 0.57, 0, 0.76, 0.14, 0.53);
  cube(gold, 0, 0.57, 0.28, 0.18, 0.16, 0.05);
  cube(0xffbb79, 0, 1.4, 0, 0.86, 0.72, 0.66);
  cube(bandit ? dark : 0x543839, 0, 1.47, 0.34, 0.88, 0.22, 0.04);
  for (let i of [-1, 1])
    cube(0xffffd6, i * 0.19, 1.48, 0.37, 0.14, 0.08, 0.04, i * 0.23);
  cube(0xf08c50, 0, 1.32, 0.4, 0.18, 0.18, 0.2);
  cube(bandit ? red : wood, 0, 1.13, 0.23, 0.86, 0.24, 0.44);
  if (bandit) {
    cube(coat, 0, 1.81, -0.04, 1, 0.28, 0.82);
    cube(coat, -0.17, 2, -0.08, 0.73, 0.25, 0.58, 0.21);
    cube(red, -0.61, 2.08, 0, 0.57, 0.16, 0.16, 0.6);
    cube(gold, 0.28, 1.86, 0.39, 0.11, 0.14, 0.08);
    cube(red, -0.63, 1.12, -0.15, 0.63, 0.17, 0.12, sin(sim * 6) * 0.2);
  } else {
    cube(0x8997aa, 0, 1.81, 0, 0.98, 0.37, 0.81);
    cube(boss ? gold : 0x4c566d, 0, 1.67, 0, 1.06, 0.13, 0.86);
    cube(boss ? gold : red, 0, 2.09, 0, 0.22, 0.32, 0.49);
  }
  const cooldown = hero ? a.delay : 0.75;
  const swing =
    bandit && a.attack > cooldown - 0.23
      ? 1.45 * sin((PI * (cooldown - a.attack)) / 0.23)
      : 0;
  function axe(c, u, v, w, l, h, d, r) {
    const dx = u - 0.47,
      dy = v - 0.65;
    cube(
      c,
      0.47 + dx * cos(swing) + dy * sin(swing),
      0.65 + dy * cos(swing) - dx * sin(swing),
      w,
      l,
      h,
      d,
      r - swing,
    );
  }
  axe(wood, 0.63, 1, 0.18, 0.095, 1.33, 0.1, -0.28);
  axe(0xe4eff4, 0.89, 1.5, 0.18, 0.49, 0.39, 0.17, -0.28);
  axe(0x93aebf, 1.12, 1.43, 0.18, 0.13, 0.52, 0.2, -0.28);
}
function wagon(a) {
  let { x, z, dir: d } = a,
    h = x + d * 2.2;
  shadow(x, z, 3.2, 1.9);
  shadow(h, z, 1.8, 0.85);
  box(wood, x, 0.68, z, 2.45, 0.64, 1.32);
  box(gold, x, 1, z, 2.48, 0.1, 1.38);
  for (let i = -1; i <= 1; i++)
    part(
      3,
      a.flash > 0 ? 0xffffff : i ? cream : 0xe74d32,
      x + i * 0.76,
      1.1,
      z,
      1.56,
      0.77,
      1.57,
      PI / 2,
    );
  for (let i of [-1, 1]) {
    for (let j of [-1, 1]) {
      part(
        3,
        dark,
        x + i * 0.76,
        0.45,
        z + j * 0.73,
        0.92,
        0.19,
        0.92,
        0,
        PI / 2,
      );
      part(
        3,
        0xc17b3d,
        x + i * 0.76,
        0.45,
        z + j * 0.74,
        0.68,
        0.22,
        0.68,
        0,
        PI / 2,
      );
      box(gold, x + i * 0.76, 0.45, z + j * 0.86, 0.18, 0.18, 0.1);
      box(
        dark,
        h + i * 0.43,
        0.4,
        z + j * 0.18,
        0.18,
        0.8,
        0.17,
        sin(sim * 10) * i * j * 0.38,
      );
    }
    box(wood, h - d * 0.42, 0.72, z + i * 0.35, 1.38, 0.09, 0.09);
  }
  box(0xa65229, h, 0.95, z, 1.38, 0.73, 0.59);
  box(wood, h + 0.58 * d, 1.38, z, 0.48, 0.97, 0.56, 0.27 * d);
  box(0xae5d31, h + 0.87 * d, 1.68, z, 0.93, 0.49, 0.54);
  box(dark, h + d, 1.68, z, 0.1, 0.51, 0.56);
  box(dark, h - 0.8 * d, 0.88, z, 0.21, 0.94, 0.33, -0.4 * d);
  for (let i of [-1, 1]) {
    box(dark, h + d * 0.72, 1.74, z + i * 0.28, 0.1, 0.1, 0.04);
    box(wood, h + d * 0.53, 2, z + i * 0.17, 0.14, 0.32, 0.13);
  }
}
function landscape(cx, cz, r) {
  box(0x91bd58, cx, -0.15, cz, 160, 0.28, 160);
  for (
    let row = Math.round(cz / 12) - 4;
    row <= Math.round(cz / 12) + 4;
    row++
  ) {
    let z = row * 12;
    box(0xe4b976, cx, 0, z, 160, 0.025, 4.6);
    for (let i of [-1, 1])
      box(0xd6a96a, cx, 0.015, z + i * 0.84, 160, 0.01, 0.28);
  }
  for (let i = floor((cx - r) / 3); i <= (cx + r) / 3; i++)
    for (let j = floor((cz - r) / 3); j <= (cz + r) / 3; j++) {
      let seed = Math.imul(i, 17239) ^ Math.imul(j, 348791) ^ 7243;
      function noise() {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        return (seed >>> 0) / 4294967296;
      }
      let x = i * 3 + noise() * 3,
        z = j * 3 + noise() * 3,
        road = Math.abs(z - Math.round(z / 12) * 12) < 2.6;
      for (let k = 0; k < 4; k++)
        box(
          road ? 0xefca89 : noise() < 0.5 ? 0xb4d967 : 0x79a94f,
          x + noise() * 2,
          0.024,
          z + noise() * 1.5,
          0.12 + noise() * 0.39,
          0.013,
          0.12,
        );
      if (road || (state === "home" && Math.abs(x) < 4 && z > 0)) continue;
      let s = 0.64 + noise() * 0.72,
        q = noise();
      if (state !== "home" && hypot(x - cx, z - cz - 1) < 3.6) s *= 0.19;
      if (q < 0.32) {
        shadow(x, z, 2.4 * s, 1.9 * s);
        box(wood, x, 0.7 * s, z, 0.46 * s, 1.4 * s, 0.46 * s);
        for (let k = 0; k < 3; k++)
          cone(
            [0x176345, 0x268450, 0x51a84d][k],
            x,
            (1.6 + k * 0.87) * s,
            z,
            (2.75 - k * 0.49) * s,
            2.2 * s,
            (2.75 - k * 0.49) * s,
          );
      } else if (q < 0.36) {
        shadow(x, z, 3 * s, 2 * s);
        box(cream, x, 0.94 * s, z, 2.5 * s, 1.9 * s, 2 * s);
        cone(0xc74529, x, 2.45 * s, z, 3.8 * s, 1.6 * s, 3.8 * s);
        box(wood, x, 0.65 * s, z + s, 0.77 * s, 1.32 * s, 0.14 * s);
        box(wood, x + 0.85 * s, 2.49 * s, z, 0.35 * s, 1.6 * s, 0.36 * s);
      } else if (q < 0.59) {
        shadow(x, z, s * 1.6, s);
        rock(q < 0.44 ? 0x96a099 : 0x579736, x, s * 0.32, z, s * 1.43, s, s);
      } else
        for (let k = 0; k < 3; k++) {
          let u = x + noise() * 0.8,
            v = z + noise() * 0.7;
          box(0x568b3c, u, 0.14, v, 0.065, 0.28, 0.07, 0.2);
          if (q > 0.81) rock(k ? cream : gold, u, 0.31, v, 0.21, 0.17, 0.19);
        }
    }
}
function draw() {
  for (const m of batches) m.count = 0;
  const menu = state === "home" || state === "records",
    compact = innerWidth <= 720 || innerHeight <= 490;
  aspect = innerWidth / innerHeight;
  span = menu ? (compact ? max(4.6, 2 / aspect) : 2.95) : max(9, 6 / aspect);
  const x = menu ? (compact ? 0 : -span * aspect * 0.45) : p.x,
    z = menu ? 1 : p.z;
  cam.left = -span * aspect;
  cam.right = -cam.left;
  cam.top = span;
  cam.bottom = -span;
  cam.updateProjectionMatrix();
  cam.position.set(x, menu ? 14 : 40, z + 30);
  cam.lookAt(x, menu ? (compact ? 1.55 : 1.38) : 0, z);
  landscape(x, z, min(40, max(span * aspect, span * 1.5) + 6));
  if (menu) {
    man({ x: 0, z: 1, running: true }, 0, compact ? 1.22 : 1.56);
    wagon({ x: ((sim * 0.68 + 5) % 16) - 8, z: -0.5, dir: 1 });
  } else {
    for (let a of [...foes, ...carts, ...allies, p]) {
      if (a.cart) wagon(a);
      else
        man(
          a,
          a === p ? 0 : a.boss ? 3 : a.max ? 2 : 1,
          a.boss ? 1.65 : a === p ? 1.1 : 0.84,
        );
      if (a !== p && a.hp < a.max) {
        const y = a.boss ? 4 : 2.55;
        box(dark, a.x, y, a.z, 1.52, 0.1, 0.16);
        box(red, a.x, y + 0.035, a.z, (1.5 * a.hp) / a.max, 0.12, 0.17);
      }
    }
    part(3, p.safe > 0 ? red : gold, x, 0.055, z, 1.74, 0.026, 1.74);
    for (const a of loot) {
      const h = 0.47 + 0.12 * sin(sim * 5 + a.x);
      if (a.heal) {
        box(red, a.x, h, a.z, 0.56, 0.58, 0.5);
        box(cream, a.x, h + 0.3, a.z, 0.36, 0.03, 0.11);
        box(cream, a.x, h + 0.31, a.z, 0.11, 0.03, 0.36);
      } else if (a.coin)
        part(3, gold, a.x, h, a.z, 0.59, 0.14, 0.59, 0, 1, sim * 4);
      else rock(0x2eedff, a.x, h, a.z, 0.52, 0.84, 0.52);
    }
    for (const a of fx) {
      if (a.r) {
        for (let i = 0; i < 32; i++) {
          let b = (i * PI) / 16,
            r = a.r * (1 - a.life * 2);
          box(
            cream,
            a.x + cos(b) * r,
            0.7,
            a.z + sin(b) * r,
            0.07,
            0.09,
            r * 0.19,
            0,
            0,
            -b,
          );
        }
      } else {
        let u = 0.36 - a.life;
        box(
          a.c,
          a.x + a.vx * u,
          1 + u * 4 - u * u * 17,
          a.z + a.vz * u,
          0.15,
          0.16,
          0.13,
          u * 9,
        );
      }
    }
    let a = carts.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b)),
      u = (a.x - x) / (span * aspect),
      v = ((a.z - z) * 0.8) / span,
      k = max(1, Math.abs(u) / 0.84, Math.abs(v) / 0.72);
    let el = $("arrow");
    el.hidden = dist(a, p) < 3;
    el.style.left = 50 + (u / k) * 50 + "%";
    el.style.top = 50 + (v / k) * 50 - 3 + "%";
    el.style.transform =
      "translate(-50%,-50%) rotate(" + Math.atan2(v, u * aspect) + "rad)";
  }
  for (let m of batches) {
    if (!m.count) continue;
    m.instanceMatrix.addUpdateRange(0, m.count * 16);
    m.instanceColor.addUpdateRange(0, m.count * 3);
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  renderer.render(scene, cam);
}
onresize = () => {
  renderer.setPixelRatio(min(devicePixelRatio, 1.6));
  renderer.setSize(innerWidth, innerHeight);
};
onresize();
home();
let last = performance.now();
function frame(now) {
  let dt = min(0.05, (now - last) / 1000);
  last = now;
  if (state === "run" || state === "home") sim += dt;
  if (state === "run") update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
