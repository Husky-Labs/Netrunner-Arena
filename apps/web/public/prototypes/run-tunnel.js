// Run tunnel prototype (#109). A scripted run on Remote 2 to judge how a run
// feels as a journey: zoom into the server, ice as gates in a tunnel, the
// camera moving forward past each one, breach at the far end. Standalone — no
// engine; the Corp always rezzes, and the numbers are the System Gateway cards'.

const $ = (sel, el = document) => el.querySelector(sel);
const IMG = (code) => `https://card-images.netrunnerdb.com/v2/large/${code}.jpg`;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const speed = () => ($("#slow").checked ? 3 : reduced ? 0.01 : 1);
const wait = (ms) => new Promise((r) => setTimeout(r, ms * speed()));

const END = (msg) => ({ end: true, msg });

// Remote 2's ice, outermost (approached first) to innermost.
const ICE = [
  { code: "30074", name: "Whitespace", type: "Code Gate", str: 0, rezCost: 2, rezzed: false, subs: [
    { text: "The Runner loses 3c.", fire: (s) => { s.credits = Math.max(0, s.credits - 3); hitCredits(); return "You lose 3c."; } },
    { text: "If the Runner has 6c or less, end the run.", fire: (s) => (s.credits <= 6 ? END("You have 6c or less. Whitespace ends the run.") : `You have ${s.credits}c, more than 6. The run goes on.`) },
  ] },
  { code: "30072", name: "Palisade", type: "Barrier", str: 4, strNote: "2 printed, +2 while protecting a remote", rezzed: true, subs: [
    { text: "End the run.", fire: () => END("Palisade ends the run.") },
  ] },
  { code: "30046", name: "Diviner", type: "Code Gate", str: 3, rezCost: 2, rezzed: false, subs: [
    { text: "Do 1 net damage. If you trash a card this way with a printed play or install cost that is an odd number, end the run.",
      fire: (s) => { s.grip = Math.max(0, s.grip - 1); return END("1 net damage trashes Sure Gamble from your grip. Its play cost is 5, odd, so the run ends."); } },
  ] },
];
const ROOT = { code: "30067", name: "Offworld Office", detail: "Agenda · 2 points" };
const BREAKERS = [
  { code: "30006", name: "Cleaver", type: "Fracter", breaks: "Barrier", base: 3, boost: { cost: 2, amt: 1 }, brk: { cost: 1, n: 2 } },
  { code: "30026", name: "Unity", type: "Decoder", breaks: "Code Gate", base: 1, boost: { cost: 1, amt: 3 }, brk: { cost: 1, n: 1 } },
  { code: "30032", name: "Mayfly", type: "AI", breaks: "any", base: 1, boost: { cost: 1, amt: 1 }, brk: { cost: 1, n: 1 } },
];

let s;
let zoomAnim = null;
function fresh() {
  return {
    mode: "table", phase: null, k: 0, pos: -1, busy: false,
    rezzed: ICE.map((i) => i.rezzed),
    subs: ICE.map((i) => i.subs.map(() => "open")),
    str: Object.fromEntries(BREAKERS.map((b) => [b.name, b.base])),
    credits: 12, clicks: 3, grip: 5, agenda: 0, stolen: false, mayflyUsed: false, endedAt: null,
  };
}

/* ---------------- Table ---------------- */

const back = () => `<div class="back"></div>`;
const tcard = (code, faceUp) => `<div class="tcard">${faceUp ? `<img src="${IMG(code)}" alt="" referrerpolicy="no-referrer">` : back()}</div>`;
const tice = (code, faceUp) => `<div class="tice">${tcard(code, faceUp)}</div>`;

function renderTable() {
  const col = (label, root, ice, target) => `
    <div class="col ${target ? "target" : ""}">
      <span class="col-label">${label}</span>
      ${root}
      ${ice.join("")}
      <button class="run-btn" type="button" ${target && s.mode === "table" ? "" : "disabled"}>Run</button>
    </div>`;
  // On the table, innermost ice sits next to the root.
  const remote2Ice = ICE.map((ice, i) => tice(ice.code, s.rezzed[i])).reverse();
  $("#table").innerHTML = `
    <div class="readout corp"><div class="badge">7c</div><div><div class="name">The Syndicate: Profit over Principle</div><div class="rsub">Clicks 0 · Agenda 0 · Bad Pub 0</div></div></div>
    <div class="servers">
      ${col("Archives", tcard("", false), [], false)}
      ${col("R&amp;D", tcard("", false), [], false)}
      ${col("HQ", tcard("", false), [tice("30073", true)], false)}
      ${col("Remote 1", tcard("30037", true), [tice("30047", false)], false)}
      ${col("Remote 2", s.stolen ? `<div class="tcard" style="border-style:dashed;background:transparent"></div>` : tcard(ROOT.code, false), remote2Ice, true)}
    </div>
    <div class="midline"></div>
    <div class="rig-table">${BREAKERS.map((b) => tcard(b.code, true)).join("")}</div>
    <div class="readout runner"><div class="badge">${s.credits}c</div><div><div class="name">The Catalyst: Convention Breaker</div><div class="rsub">Clicks ${s.clicks} · Agenda ${s.agenda} · Grip ${s.grip}</div></div></div>`;
  $("#table .col.target .run-btn").addEventListener("click", startRun);
}

/* ---------------- Tunnel ---------------- */

const N = ICE.length; // the root sits at depth N

function buildGates() {
  $("#corridor").querySelectorAll(".gate").forEach((g) => g.remove());
  for (let i = 0; i <= N; i++) {
    const isRoot = i === N;
    const code = isRoot ? ROOT.code : ICE[i].code;
    const down = isRoot ? true : !s.rezzed[i];
    const g = document.createElement("div");
    g.className = `gate ${isRoot ? "core" : ""}`;
    g.dataset.i = i;
    g.innerHTML = `
      <div class="card3d ${down ? "down" : ""}">
        <div class="face f"><img src="${IMG(code)}" alt="${isRoot ? ROOT.name : ICE[i].name}" referrerpolicy="no-referrer"></div>
        <div class="face b">${back()}</div>
      </div>
      <div class="gate-tag"></div>`;
    $("#corridor").appendChild(g);
  }
}

function gateTransform(d) {
  if (d < 0) {
    const t = Math.min(1, -d * 2);
    return { transform: `translate3d(0, ${t * 60}vh, ${t * 420}px) rotateX(${-t * 28}deg)`, opacity: 1 - t, filter: "none" };
  }
  return {
    // A slight drift right with depth, so the ice ahead peeks out from behind the gate you face.
    transform: `translate3d(${d * 7}vw, ${-d * 8}vh, ${-d * 950}px)`,
    opacity: Math.max(0.12, 1 - d * 0.3),
    filter: `brightness(${Math.max(0.35, 1 - d * 0.22)})`,
  };
}

function layoutGates() {
  document.querySelectorAll(".gate").forEach((g) => {
    const i = Number(g.dataset.i);
    const d = i - s.pos;
    Object.assign(g.style, gateTransform(d));
    g.style.zIndex = String(100 - i);
    g.classList.toggle("current", Math.abs(d) < 0.01 && s.phase !== "breach");
    const tag = $(".gate-tag", g);
    if (i === N) tag.innerHTML = s.phase === "breach" ? `<b>${ROOT.name}</b> · ${ROOT.detail}` : `<b>Remote 2</b> · root`;
    else tag.innerHTML = s.rezzed[i] ? `<b>${ICE[i].name}</b> · ${ICE[i].type} · str ${ICE[i].str}` : `<b>Unrezzed ice</b>`;
  });
  const y = Math.max(0, s.pos) * 450;
  $("#floor").style.backgroundPosition = `0 ${y}px, 0 ${y}px, 0 0`;
}

/* ---------------- HUD, panel, rig ---------------- */

const STEP = { approach: "approach", encounter: "encounter", movement: "movement", server: "movement", breach: "breach" };

function renderHud() {
  const past = (i) => (s.phase === "server" || s.phase === "breach" ? true : i < s.k || (i === s.k && s.phase === "movement"));
  const nodes = ICE.map((ice, i) => {
    const cls = past(i) ? "passed" : i === s.k && (s.phase === "approach" || s.phase === "encounter" || (s.phase === "ended" && s.endedAt === i)) ? "current" : "";
    return `<li class="node ${cls}"><span class="dot"></span>${s.rezzed[i] ? ice.name : "Ice"}</li>`;
  });
  const serverCls = s.phase === "server" || s.phase === "breach" ? "current" : "";
  $("#track").innerHTML = nodes.join("") + `<li class="node server ${serverCls}"><span class="dot"></span>Remote 2</li>`;
  const step = STEP[s.phase];
  document.querySelectorAll("#steps li").forEach((li) => li.classList.toggle("on", li.dataset.step === step));
}

function place(i) {
  return i === 0 ? `Outermost of ${N} ice` : i === N - 1 ? `Innermost of ${N} ice` : `Ice ${i + 1} of ${N}`;
}

function renderPanel() {
  const p = $("#panel");
  const ice = ICE[s.k];
  p.classList.remove("quiet");
  switch (s.phase) {
    case "approach":
      p.innerHTML = `<span class="eyebrow">${place(s.k)}</span><h2>${s.rezzed[s.k] ? ice.name : "Unrezzed ice"}</h2>
        <p>${s.rezzed[s.k] ? "Already rezzed. Continue to encounter it." : "Face down. The Corp can rez it now. If they don't, you pass it for free."}</p>`;
      break;
    case "encounter": {
      const best = BREAKERS.filter((b) => b.breaks === "any" || b.breaks === ice.type).sort((a, b) => s.str[b.name] - s.str[a.name])[0];
      p.innerHTML = `<span class="eyebrow">${place(s.k)} · ${ice.type}</span><h2>${ice.name}</h2>
        <div class="vs"><span class="pill">Ice str ${ice.str}</span>${ice.strNote ? `<span>${ice.strNote}</span>` : ""}</div>
        <ul class="subs">${ice.subs.map((sub, j) => `<li class="sub ${s.subs[s.k][j]}" data-sub="${j}"><span class="ic">${s.subs[s.k][j] === "broken" ? "✓" : s.subs[s.k][j] === "fired" ? "!" : "↳"}</span><span>${sub.text}</span></li>`).join("")}</ul>
        <p>${best ? `Match its strength with a breaker, then break. Anything left unbroken fires when you continue.` : "Nothing in your rig can break this."}</p>`;
      break;
    }
    case "movement": {
      const left = N - 1 - s.k;
      p.innerHTML = `<span class="eyebrow">Movement</span><h2>Past ${ice.name}</h2>
        <p>${left > 0 ? `${left} more ice between you and Remote 2.` : "No ice left between you and Remote 2."} You can jack out now, before going on.</p>`;
      break;
    }
    case "server":
      p.innerHTML = `<span class="eyebrow">Approach server</span><h2>Remote 2</h2><p>You're through the ice. The Corp's last chance to rez anything in the root, then you breach.</p>`;
      break;
    case "breach":
      p.innerHTML = `<span class="eyebrow">Breach</span><h2>${ROOT.name}</h2><p>You access the root: a 2-point agenda. You steal it.</p>`;
      break;
    case "ended":
      p.innerHTML = `<span class="eyebrow">Run over</span><h2>${s.endTitle}</h2><p>${s.endMsg}</p>`;
      break;
    default:
      p.classList.add("quiet");
  }
}

function renderRig() {
  $("#stats").innerHTML = `
    <div class="credits">${s.credits}c</div>
    <div class="stat-list">
      <span>Clicks <span class="pips">${[0, 1, 2, 3].map((i) => `<i class="${i < 4 - s.clicks ? "spent" : ""}"></i>`).join("")}</span></span>
      <span>Grip ${s.grip} · Agenda ${s.agenda}</span>
    </div>`;
  const ice = ICE[s.k];
  const encountering = s.phase === "encounter" && !s.busy;
  $("#breakers").innerHTML = BREAKERS.map((b) => {
    const str = s.str[b.name];
    const matches = s.phase === "encounter" && (b.breaks === "any" || b.breaks === ice.type);
    const cls = s.phase !== "encounter" ? "" : matches ? "usable" : "off";
    let body = "";
    if (s.phase === "encounter" && !matches) body = `<span class="why">Breaks ${b.breaks.toLowerCase()}s only</span>`;
    if (matches) {
      const open = s.subs[s.k].filter((x) => x === "open").length;
      const strong = str >= ice.str;
      body = `<div class="acts">
          <button class="btn-small" data-act="boost" data-b="${b.name}" type="button" ${encountering && !strong && s.credits >= b.boost.cost ? "" : "disabled"}>+${b.boost.amt} str · ${b.boost.cost}c</button>
          <button class="btn-small" data-act="break" data-b="${b.name}" type="button" ${encountering && strong && open > 0 && s.credits >= b.brk.cost ? "" : "disabled"}>Break${b.brk.n > 1 ? " 2" : ""} · ${b.brk.cost}c</button>
        </div>`;
    }
    const pill = matches ? `<span class="pill ${str >= ice.str ? "ok" : "low"}">${str} vs ${ice.str}</span>` : `<span class="pill">${str}</span>`;
    return `<div class="breaker ${cls}" data-breaker="${b.name}">
        <div class="thumb"><img src="${IMG(b.code)}" alt="" referrerpolicy="no-referrer"></div>
        <div class="nm"><span>${b.name}</span>${pill}</div>
        <span class="ty">${b.type}${b.name === "Mayfly" && s.mayflyUsed ? " · trashed when the run ends" : ""}</span>
        ${body}
      </div>`;
  }).join("");
  $("#breakers").querySelectorAll("button[data-act]").forEach((btn) =>
    btn.addEventListener("click", () => (btn.dataset.act === "boost" ? boost(btn.dataset.b) : breakSubs(btn.dataset.b))),
  );

  const pr = primary();
  const btn = $("#primary");
  $(".t", btn).textContent = pr.t;
  $(".d", btn).textContent = pr.d ?? "";
  btn.disabled = s.busy || !pr.fn;
  btn.onclick = pr.fn;
  const jack = $("#jack");
  jack.hidden = s.phase === "breach" || s.phase === "ended";
  jack.disabled = s.busy || s.phase !== "movement";
}

function render() {
  renderHud();
  renderPanel();
  renderRig();
  layoutGates();
}

function caption(text, tone = "") {
  const c = $("#caption");
  c.className = `caption ${tone}`;
  c.textContent = text;
}

function hitCredits() {
  requestAnimationFrame(() => {
    const c = $(".credits");
    c?.classList.remove("hit");
    void c?.offsetWidth;
    c?.classList.add("hit");
  });
}

/* ---------------- The run's flow ---------------- */

function primary() {
  const ice = ICE[s.k];
  switch (s.phase) {
    case "approach":
      return { t: "Continue", d: s.rezzed[s.k] ? `encounter ${ice.name}` : "the Corp may rez it", fn: approachIce };
    case "encounter": {
      const open = s.subs[s.k].filter((x) => x === "open").length;
      return { t: "Continue", d: open ? `resolve ${open} unbroken subroutine${open === 1 ? "" : "s"}` : "every subroutine is broken", fn: resolveEncounter };
    }
    case "movement":
      return { t: "Continue", d: s.k + 1 < N ? "to the next ice" : "to the server", fn: move };
    case "server":
      return { t: "Breach", d: "access Remote 2", fn: breach };
    case "breach":
    case "ended":
      return { t: "Back to table", fn: zoomOut };
    default:
      return { t: "Continue", fn: null };
  }
}

async function startRun() {
  if (s.mode !== "table") return;
  s.mode = "run";
  s.clicks -= 1;
  s.busy = true;
  renderTable();

  const table = $("#table");
  const r = $("#table .col.target").getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  table.style.transformOrigin = `${cx}px ${cy}px`;
  zoomAnim = table.animate(
    [
      { transform: "translate(0, 0) scale(1)", filter: "blur(0px) brightness(1)" },
      { transform: `translate(${innerWidth * 0.38 - cx}px, ${innerHeight * 0.45 - cy}px) scale(3.6)`, filter: "blur(6px) brightness(0.3)" },
    ],
    { duration: 1000 * speed(), easing: "cubic-bezier(.55,0,.2,1)", fill: "forwards" },
  );

  await wait(380);
  const scene = $("#scene");
  scene.hidden = false;
  scene.classList.remove("ended");
  $("#banner").hidden = true;
  buildGates();
  s.phase = null;
  render();
  // Ice rises out of the zooming column and stands up into the tunnel, outermost first.
  document.querySelectorAll(".gate").forEach((g) => {
    g.classList.add("instant");
    Object.assign(g.style, { transform: "translate3d(0, 55vh, 0) rotateZ(90deg) scale(0.3)", opacity: 0 });
  });
  void scene.offsetWidth;
  scene.classList.add("open");
  s.pos = 0;
  document.querySelectorAll(".gate").forEach((g) => {
    g.classList.remove("instant");
    g.style.transitionDelay = `${Number(g.dataset.i) * 110 * speed()}ms`;
  });
  layoutGates();
  await wait(1000 + N * 110);
  document.querySelectorAll(".gate").forEach((g) => (g.style.transitionDelay = ""));

  s.phase = "approach";
  s.busy = false;
  caption(`You approach the outermost ice protecting Remote 2.`);
  render();
}

async function approachIce() {
  const i = s.k;
  s.busy = true;
  render();
  if (!s.rezzed[i]) {
    caption(`The Corp rezzes ${ICE[i].name} for ${ICE[i].rezCost}c.`, "bad");
    s.rezzed[i] = true;
    $(`.gate[data-i="${i}"] .card3d`).classList.remove("down");
    await wait(750);
  } else {
    caption(`${ICE[i].name} is already rezzed.`);
  }
  s.phase = "encounter";
  s.busy = false;
  caption(`You encounter ${ICE[i].name}.`);
  render();
}

function boost(name) {
  const b = BREAKERS.find((x) => x.name === name);
  s.credits -= b.boost.cost;
  s.str[name] += b.boost.amt;
  caption(`${name} gets +${b.boost.amt} strength for ${b.boost.cost}c.`);
  render();
}

async function breakSubs(name) {
  const b = BREAKERS.find((x) => x.name === name);
  const subs = s.subs[s.k];
  const targets = subs.map((x, j) => (x === "open" ? j : -1)).filter((j) => j >= 0).slice(0, b.brk.n);
  if (!targets.length) return;
  s.credits -= b.brk.cost;
  if (name === "Mayfly") s.mayflyUsed = true;
  const from = $(`.breaker[data-breaker="${name}"]`);
  targets.forEach((j) => beam(from, $(`.sub[data-sub="${j}"]`)));
  s.busy = true;
  render();
  await wait(380);
  targets.forEach((j) => (subs[j] = "broken"));
  s.busy = false;
  caption(`${name} breaks ${targets.length === 1 ? `“${ICE[s.k].subs[targets[0]].text}”` : `${targets.length} subroutines`}`);
  render();
}

function beam(fromEl, toEl) {
  if (!fromEl || !toEl) return;
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const x1 = a.left + a.width / 2, y1 = a.top;
  const x2 = b.left, y2 = b.top + b.height / 2;
  const d = `M ${x1} ${y1} C ${x1} ${y1 - 160}, ${x2 - 160} ${y2}, ${x2} ${y2}`;
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  $("#beams").appendChild(path);
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len}`;
  path
    .animate([{ strokeDashoffset: len, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.55 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 900 * speed(), easing: "ease-out" })
    .finished.then(() => path.remove());
}

async function resolveEncounter() {
  const ice = ICE[s.k];
  s.busy = true;
  render();
  for (let j = 0; j < ice.subs.length; j++) {
    if (s.subs[s.k][j] !== "open") continue;
    s.subs[s.k][j] = "fired";
    const out = ice.subs[j].fire(s);
    const msg = typeof out === "string" ? out : out.msg;
    caption(msg, "bad");
    $(`.gate[data-i="${s.k}"]`).classList.add("hostile");
    render();
    await wait(900);
    if (typeof out === "object" && out.end) return endRun("Run ended", msg, "bad");
  }
  $(`.gate[data-i="${s.k}"]`).classList.remove("hostile");
  BREAKERS.forEach((b) => (s.str[b.name] = b.base)); // boosts last for the encounter
  s.phase = "movement";
  s.pos = s.k + 0.5;
  s.busy = false;
  caption(`You pass ${ice.name}.`);
  render();
}

async function move() {
  s.busy = true;
  if (s.k + 1 < N) {
    s.k += 1;
    s.pos = s.k;
    s.phase = "approach";
    render();
    await wait(700);
    caption(`You approach ${s.rezzed[s.k] ? ICE[s.k].name : "the next ice"}.`);
  } else {
    s.pos = N;
    s.phase = "server";
    render();
    await wait(700);
    caption("You approach Remote 2.");
  }
  s.busy = false;
  render();
}

async function breach() {
  s.busy = true;
  s.phase = "breach";
  render();
  await wait(300);
  $(`.gate[data-i="${N}"] .card3d`).classList.remove("down");
  await wait(750);
  const gate = $(`.gate[data-i="${N}"]`);
  gate.insertAdjacentHTML("beforeend", `<div class="stamp good">Stolen</div>`);
  s.agenda += 2;
  s.stolen = true;
  showBanner("Run successful", "good");
  caption(`You steal ${ROOT.name}. +2 agenda points.`, "good");
  s.busy = false;
  render();
}

async function endRun(title, msg, tone) {
  s.endedAt = s.k;
  s.endTitle = title;
  s.endMsg = msg;
  s.phase = "ended";
  const gate = $(`.gate[data-i="${s.k}"]`);
  if (tone === "bad") {
    $("#scene").classList.add("ended");
    gate?.classList.add("shake");
    gate?.insertAdjacentHTML("beforeend", `<div class="stamp bad">Run ended</div>`);
  }
  showBanner(title, tone);
  caption(msg, tone);
  s.busy = false;
  render();
}

function showBanner(text, tone) {
  const b = $("#banner");
  b.className = `banner ${tone}`;
  b.textContent = text;
  b.hidden = false;
}

async function jackOut() {
  if (s.phase !== "movement") return;
  await endRun("Jacked out", "You jack out. The run is unsuccessful, but nothing else happens to you.", "");
}

async function zoomOut() {
  s.busy = true;
  render();
  document.querySelectorAll(".gate").forEach((g) => {
    g.style.transitionDelay = `${(N - Number(g.dataset.i)) * 70 * speed()}ms`;
    Object.assign(g.style, { transform: "translate3d(0, 55vh, 0) rotateZ(90deg) scale(0.3)", opacity: 0 });
  });
  $("#scene").classList.remove("open");
  await wait(420);
  s.mode = "table";
  s.phase = null;
  renderTable();
  zoomAnim?.reverse();
  await wait(1000);
  $("#scene").hidden = true;
  zoomAnim?.cancel();
  zoomAnim = null;
  s.busy = false;
  // A fresh run on the same board — keeps the rezzed ice, for trying the path again.
  if (!s.stolen) {
    Object.assign(s, { k: 0, pos: -1, subs: ICE.map((i) => i.subs.map(() => "open")), endedAt: null });
    BREAKERS.forEach((b) => (s.str[b.name] = b.base));
  }
  renderTable();
}

/* ---------------- Boot ---------------- */

$("#jack").addEventListener("click", jackOut);
$("#restart").addEventListener("click", () => location.reload());
$("#slow").addEventListener("change", (e) => document.documentElement.style.setProperty("--speed", e.target.checked ? "3" : reduced ? "0.01" : "1"));
addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" && s.mode === "run") $("#primary").click();
  if (e.key === "Escape" && s.mode === "run" && s.phase === "movement") jackOut();
});

s = fresh();
renderTable();
