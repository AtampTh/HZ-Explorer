// เสียงบรรยากาศอวกาศ สร้างสดด้วย Web Audio (เล่นต่อเนื่อง ไม่มีไฟล์เสียง)
(function () {
  let ctx = null, master = null, on = false;
  const VOLUME = 0.18;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.connect(master);
    // คอร์ดลากยาว แต่ละเสียงค่อย ๆ ดังเบาไม่พร้อมกัน
    [110, 164.81, 220.6, 246.94, 329.63, 493.88].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      osc.type = i < 2 ? "triangle" : "sine";
      osc.frequency.value = freq;
      gain.gain.value = 0.22 / (1 + i * 0.35);
      lfo.frequency.value = 0.031 + i * 0.017;
      depth.gain.value = gain.gain.value * 0.85;
      lfo.connect(depth).connect(gain.gain);
      osc.connect(gain).connect(filter);
      osc.start();
      lfo.start();
    });
  }

  function setOn(value, button) {
    on = value;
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
  setOn(false, button);
})();
