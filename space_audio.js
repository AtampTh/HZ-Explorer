// เสียงบรรยากาศอวกาศ เล่นไฟล์ lobby_calm.mp3 วนต่อเนื่องด้วย Web Audio
(function () {
  let ctx = null, master = null, on = false;
  const VOLUME = 0.5;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    fetch("lobby_calm.mp3")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
      .then((buffer) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = 1;   // ไฟล์เผื่อหัวท้ายไว้ด้านละ 1 วินาที ให้วนไร้รอยต่อ
        source.loopEnd = 193;
        source.connect(master);
        source.start(0, 1);
      })
      .catch((e) => console.warn("โหลดเสียงไม่ได้", e));
  }

  function setOn(value, button) {
    on = value;
    try { localStorage.setItem("hz-audio", on ? "on" : "off"); } catch (e) {}
    if (on && !ctx) build();
    if (ctx) {
      if (on) ctx.resume();
      master.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, 0.6);
    }
    button.textContent = on ? "🔊 เสียงอวกาศ: เปิด" : "🔇 เสียงอวกาศ: ปิด";
    button.setAttribute("aria-pressed", String(on));
  }

  const panel = document.getElementById("settings-panel");
  if (!panel) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "btn-space-audio";
  button.className = "w-full mt-3 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-semibold";
  button.onclick = () => setOn(!on, button);
  panel.appendChild(button);
  let wanted = true;
  try { wanted = localStorage.getItem("hz-audio") !== "off"; } catch (e) {}
  button.textContent = wanted ? "🔊 เสียงอวกาศ: เปิด" : "🔇 เสียงอวกาศ: ปิด";
  on = wanted;

  // เริ่มเพลงเมื่อหน้าโหลดหายไป ถ้าเบราว์เซอร์ยังไม่ยอม จะเริ่มตอนแตะครั้งแรก
  const unlock = () => { if (on && ctx && ctx.state !== "running") ctx.resume(); };
  ["click", "touchend", "keydown"].forEach((type) => document.addEventListener(type, unlock, true));
  const wait = setInterval(() => {
    const loader = document.getElementById("hz-preloader");
    if (loader && getComputedStyle(loader).visibility !== "hidden" && getComputedStyle(loader).display !== "none") return;
    clearInterval(wait);
    if (on) setOn(true, button);
  }, 200);
})();
