// ============================================================================
// SURFACE VIEW MODE — First-person planetary surface explorer
// (Button is created by engine.js via ensureSurfaceViewButton)
// ============================================================================
(function () {
  "use strict";

  let surfaceActive = false;
  let surfaceRenderer = null;
  let surfaceScene = null;
  let surfaceCamera = null;
  let surfaceCanvas = null;
  let surfaceAnimId = null;
  let lookYaw = 0;
  let lookPitch = 0.12;
  let isDragging = false;
  let lastPointer = { x: 0, y: 0 };
  let clouds = [];
  let dustParticles = null;
  let rainParticles = null;
  let trees = [];
  let waveMesh = null;
  let stormBands = [];
  let windOffset = 0;

  function getSurfaceProfile(planet, sys) {
    const comp = typeof analyzePlanetComposition === "function"
      ? analyzePlanetComposition(planet)
      : { biome: "rocky" };

    const biome = comp.biome || "rocky";
    const au = planet._resolvedAU || (typeof resolvePlanetAU === "function" ? resolvePlanetAU(sys, planet) : 1);
    const starTemp = parseStarTemp(sys?.star?.temp);
    const starColor = sys?.star?.color || "#ffaa00";
    const starRadiusSolar = sys?.star?.realRadiusSolar || 1.0;

    const AU_KM = 149597870.7;
    const R_SUN_KM = 695700;
    const distKm = Math.max(0.01, au) * AU_KM;
    const starRadiusKm = starRadiusSolar * R_SUN_KM;
    const angularRadius = Math.atan(starRadiusKm / distKm);
    const angularDiameterDeg = angularRadius * 2 * (180 / Math.PI);

    const profiles = {
      earth:          { ground: "#5aaa45", sky: "#7ab8f5", skyHorizon: "#c0e8ff", atmosphere: "N2/O2", hasClouds: true,  solid: true,  hasTrees: true,  hasWaves: true,  hasDust: false, hasRain: true,  hasStorm: false, wind: 0.4 },
      temperate_rocky:{ ground: "#5a6a4a", sky: "#7ab0e0", skyHorizon: "#b0d0f0", atmosphere: "thin",   hasClouds: true,  solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.3 },
      ocean_world:    { ground: "#0a3a58", sky: "#4a88d0", skyHorizon: "#80b0e8", atmosphere: "H2O",    hasClouds: true,  solid: true,  hasTrees: false, hasWaves: true,  hasDust: false, hasRain: true,  hasStorm: false, wind: 0.6 },
      arid_terran:    { ground: "#8a5830", sky: "#d0b080", skyHorizon: "#e8c8a0", atmosphere: "dust",   hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.8 },
      tundra_world:   { ground: "#b8d0dc", sky: "#c0d8e8", skyHorizon: "#e0f0f8", atmosphere: "thin",   hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.5 },
      mars:           { ground: "#8a3a20", sky: "#e09070", skyHorizon: "#f0b090", atmosphere: "CO2 thin", hasClouds: false, solid: true, hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 1.2 },
      venus:          { ground: "#a05830", sky: "#f0b050", skyHorizon: "#ffc070", atmosphere: "CO2 thick", hasClouds: true, solid: true, hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.3 },
      cratered:       { ground: "#6a6a6a", sky: "#000000", skyHorizon: "#101018", atmosphere: "none",   hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.1 },
      rocky:          { ground: "#4a3a2a", sky: "#5a7a9a", skyHorizon: "#8aa8c0", atmosphere: "thin",   hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.3 },
      ice_world:      { ground: "#c8e0ec", sky: "#b0d0e8", skyHorizon: "#e0f0f8", atmosphere: "thin",   hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.4 },
      lava:           { ground: "#a01810", sky: "#ff5020", skyHorizon: "#ff8040", atmosphere: "hot",    hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.5 },
      jupiter:        { ground: "#a06838", sky: "#e0b070", skyHorizon: "#f0c890", atmosphere: "H/He",   hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.8 },
      gas_giant:      { ground: "#906030", sky: "#d0a060", skyHorizon: "#e8b880", atmosphere: "H/He",   hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.6 },
      saturn:         { ground: "#c09858", sky: "#f0d0a0", skyHorizon: "#f8e0b0", atmosphere: "H/He",   hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.4 },
      uranus:         { ground: "#48a0c0", sky: "#70c0e0", skyHorizon: "#b0e0f0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.0 },
      neptune:        { ground: "#203870", sky: "#3060b0", skyHorizon: "#6080d0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.2 },
      ice_giant:      { ground: "#306090", sky: "#4080b0", skyHorizon: "#80b0e0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.1 }
    };

    const base = profiles[biome] || profiles.rocky;
    let sky = base.sky;
    if (starTemp > 6500) sky = blendHex(sky, "#a0c8ff", 0.22);
    else if (starTemp < 3800) sky = blendHex(sky, "#ff7040", 0.28);
    else if (starTemp < 4500) sky = blendHex(sky, "#ffb060", 0.18);

    return { ...base, sky, starColor, starTemp, angularDiameterDeg, angularRadius, au, biome, isGas: !base.solid };
  }

  function parseStarTemp(tempStr) {
    if (!tempStr) return 5800;
    const m = String(tempStr).replace(/,/g, "").match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 5800;
  }

  function blendHex(a, b, t) {
    const pa = hexToRgb(a), pb = hexToRgb(b);
    const r = Math.round(pa.r + (pb.r - pa.r) * t);
    const g = Math.round(pa.g + (pb.g - pa.g) * t);
    const bl = Math.round(pa.b + (pb.b - pa.b) * t);
    return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function enterSurfaceView(planet, sys) {
    if (surfaceActive) exitSurfaceView();
    surfaceActive = true;
    clouds = [];
    trees = [];
    stormBands = [];
    dustParticles = null;
    rainParticles = null;
    waveMesh = null;
    windOffset = 0;

    const profile = getSurfaceProfile(planet, sys);

    surfaceCanvas = document.createElement("canvas");
    surfaceCanvas.id = "surface-view-canvas";
    surfaceCanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:80;background:#000;touch-action:none;cursor:grab;";
    document.body.appendChild(surfaceCanvas);

    const exitBtn = document.createElement("button");
    exitBtn.id = "btn-exit-surface";
    exitBtn.innerHTML = `<i class="fa-solid fa-arrow-left"></i> กลับสู่ระบบดาว`;
    exitBtn.className = "fixed top-4 left-4 z-[85] px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-slate-800 transition-all";
    exitBtn.onclick = exitSurfaceView;
    document.body.appendChild(exitBtn);

    const info = document.createElement("div");
    info.id = "surface-info-overlay";
    info.className = "fixed top-4 right-4 z-[85] glass-panel px-4 py-3 rounded-xl text-xs text-slate-200 max-w-xs pointer-events-none";
    const name = typeof getDisplayPlanetName === "function" ? getDisplayPlanetName(planet) : planet.name;
    info.innerHTML = `
      <div class="font-bold text-white text-sm mb-1">${name}</div>
      <div class="text-[11px] text-cyan-300">${profile.biome} • ${profile.atmosphere}</div>
      <div class="text-[11px] text-slate-400 mt-1">ดาวฤกษ์ขนาดปรากฏ ≈ ${profile.angularDiameterDeg.toFixed(2)}°</div>
      <div class="text-[10px] text-slate-500 mt-1">ลากเมาส์ / สัมผัสเพื่อมองรอบ</div>
    `;
    document.body.appendChild(info);

    initSurfaceScene(profile);
    startSurfaceLoop();
    bindLookControls();
  }

  function exitSurfaceView() {
    surfaceActive = false;
    if (surfaceAnimId) cancelAnimationFrame(surfaceAnimId);
    if (surfaceRenderer) {
      surfaceRenderer.dispose();
      surfaceRenderer = null;
    }
    surfaceCanvas?.remove();
    document.getElementById("btn-exit-surface")?.remove();
    document.getElementById("surface-info-overlay")?.remove();
    surfaceCanvas = null;
    surfaceScene = null;
    surfaceCamera = null;
    lookYaw = 0;
    lookPitch = 0.12;
    clouds = [];
    trees = [];
    stormBands = [];
  }

  function initSurfaceScene(profile) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    surfaceRenderer = new THREE.WebGLRenderer({ canvas: surfaceCanvas, antialias: true });
    surfaceRenderer.setSize(w, h);
    surfaceRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    surfaceRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    surfaceRenderer.toneMappingExposure = 1.65;

    surfaceScene = new THREE.Scene();
    // Less fog for Earth so surface is clearer; more for distant/gas
    const fogDensity = profile.biome === "earth" ? 0.0004 : (profile.isGas ? 0.0025 : 0.0035);
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), fogDensity);

    surfaceCamera = new THREE.PerspectiveCamera(72, w / h, 0.1, 2200);
    surfaceCamera.position.set(0, 5.5, 0);

    // === GROUND ===
    const groundGeo = new THREE.PlaneGeometry(1400, 1400, 160, 160);
    const groundMat = new THREE.MeshStandardMaterial({
      color: profile.ground,
      roughness: 0.9,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    surfaceScene.add(ground);

    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      let n = 0;

      // Base terrain — stronger
      n += Math.sin(x * 0.032) * Math.cos(z * 0.028) * 6.5;
      n += Math.sin(x * 0.09 + z * 0.07) * 2.8;
      n += Math.sin(x * 0.2 + z * 0.17) * 1.1;

      // Mountains for rocky / earth / mars types — taller
      if (["earth", "temperate_rocky", "rocky", "arid_terran", "mars", "cratered"].includes(profile.biome)) {
        n += Math.sin(x * 0.012 + 1.1) * Math.cos(z * 0.01) * 16.0 * Math.exp(-dist * 0.002);
        n += Math.sin(x * 0.048 + z * 0.042) * 4.2;
      }

      // Craters for airless — deeper
      if (profile.biome === "cratered" || profile.atmosphere === "none") {
        for (let c = 0; c < 8; c++) {
          const cx = Math.sin(c * 13.1) * 380;
          const cz = Math.cos(c * 10.3) * 380;
          const cd = Math.hypot(x - cx, z - cz);
          const r = 36 + c * 12;
          if (cd < r) {
            n -= Math.max(0, Math.cos((cd / r) * Math.PI) * (5.0 + c * 0.5));
          }
        }
      }

      // Ocean waves base (will be animated)
      if (profile.hasWaves) {
        n = Math.sin(x * 0.08 + z * 0.06) * 0.4;
      }

      n += Math.sin(x * 1.2 + z * 0.95) * 0.08;
      pos.setY(i, n);
    }
    ground.geometry.computeVertexNormals();

    // Ocean surface overlay
    if (profile.hasWaves) {
      const waveGeo = new THREE.PlaneGeometry(1400, 1400, 80, 80);
      const waveMat = new THREE.MeshStandardMaterial({
        color: 0x1a6a9a,
        transparent: true,
        opacity: 0.65,
        roughness: 0.3,
        metalness: 0.1
      });
      waveMesh = new THREE.Mesh(waveGeo, waveMat);
      waveMesh.rotation.x = -Math.PI / 2;
      waveMesh.position.y = 0.3;
      surfaceScene.add(waveMesh);
    }

    // === TREES (Earth-like) ===
    if (profile.hasTrees) {
      for (let i = 0; i < 60; i++) {
        const tree = createTree();
        const dist = 8 + Math.random() * 400;
        const ang = Math.random() * Math.PI * 2;
        tree.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
        surfaceScene.add(tree);
        trees.push(tree);
      }
    }

    // === SKY ===
    const skyGeo = new THREE.SphereGeometry(1000, 44, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(profile.sky) },
        uHorizon: { value: new THREE.Color(profile.skyHorizon) },
        uBottom: { value: new THREE.Color(profile.isGas ? profile.sky : "#030308") }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h > 0.0
            ? mix(uHorizon, uTop, pow(max(h, 0.0), 0.44))
            : mix(uHorizon, uBottom, pow(max(-h, 0.0), 0.34));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    surfaceScene.add(new THREE.Mesh(skyGeo, skyMat));

    // === STAR (solid bright, correct color, no black disk) ===
    const starDist = 420;
    const visualScale = Math.max(0.5, Math.min(3.0, 1.4 / Math.max(0.12, profile.au)));
    const starRadius = Math.max(1.5, starDist * Math.tan(profile.angularRadius) * visualScale);

    // Force a bright color so it never renders black
    let starCol = new THREE.Color(profile.starColor || "#ffaa00");
    if (starCol.getHex() < 0x333333) starCol = new THREE.Color("#ffcc66");
    starCol.multiplyScalar(5.0);

    const star = new THREE.Mesh(
      new THREE.SphereGeometry(starRadius, 32, 24),
      new THREE.MeshBasicMaterial({ color: starCol, toneMapped: false })
    );
    star.position.set(0, 130, -starDist);
    surfaceScene.add(star);

    // Soft outer glow only
    function makeSoftGlow(size, rgba, opacity) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.4, rgba);
      g.addColorStop(1, "rgba(255,220,120,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        opacity: opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      spr.scale.set(size, size, 1);
      spr.position.copy(star.position);
      return spr;
    }
    surfaceScene.add(makeSoftGlow(starRadius * 5, "rgba(255,255,220,0.55)", 0.45));

    // Lighting: closer planets MUCH brighter, never pure black
    const au = Math.max(0.08, profile.au || 1);
    // Aggressive inverse-square with high floor for close-in worlds
    const distFactor = Math.max(0.25, Math.min(6.0, 3.5 / (au * au)));
    const lightIntensity = (profile.atmosphere === "none" ? 4.0 : 2.2) * distFactor;
    const sunLight = new THREE.DirectionalLight(profile.starColor || "#ffaa00", lightIntensity);
    sunLight.position.copy(star.position);
    surfaceScene.add(sunLight);

    // Strong fill so ground is always visible (especially airless close planets)
    const fillIntensity = profile.atmosphere === "none" ? 0.85 : 0.45;
    surfaceScene.add(new THREE.HemisphereLight(0xaaccdd, 0x445566, fillIntensity));
    surfaceScene.add(new THREE.AmbientLight(0x708090, 0.5));

    // === CLOUDS (moving) ===
    if (profile.hasClouds && !profile.isGas) {
      for (let i = 0; i < 28; i++) {
        const size = 14 + Math.random() * 30;
        const cloud = new THREE.Mesh(
          new THREE.SphereGeometry(size, 10, 8),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.38 + Math.random() * 0.25,
            roughness: 1
          })
        );
        cloud.position.set((Math.random() - 0.5) * 500, 42 + Math.random() * 70, (Math.random() - 0.5) * 500);
        cloud.scale.set(1.8 + Math.random() * 1.2, 0.28, 1.6 + Math.random() * 1.0);
        cloud.userData.speed = (0.15 + Math.random() * 0.35) * (profile.wind || 0.5);
        surfaceScene.add(cloud);
        clouds.push(cloud);
      }
    }

    // === GAS STORM BANDS ===
    if (profile.hasStorm) {
      for (let i = 0; i < 10; i++) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(800, 24 + Math.random() * 36),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(profile.ground).offsetHSL(0, 0, (Math.random() - 0.5) * 0.25),
            transparent: true,
            opacity: 0.45 + Math.random() * 0.2
          })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.y = 6 + i * 10;
        band.position.z = -50 - i * 45;
        band.userData.speed = (0.4 + Math.random() * 0.6) * (profile.wind || 1);
        surfaceScene.add(band);
        stormBands.push(band);
      }
    }

    // === DUST PARTICLES (Mars / arid) ===
    if (profile.hasDust) {
      const dustGeo = new THREE.BufferGeometry();
      const dustCount = 1800;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 600;
        dustPos[i * 3 + 1] = Math.random() * 40;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 600;
      }
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dustMat = new THREE.PointsMaterial({
        color: profile.biome === "mars" ? 0xc07040 : 0xa08050,
        size: 0.35,
        transparent: true,
        opacity: 0.45
      });
      dustParticles = new THREE.Points(dustGeo, dustMat);
      surfaceScene.add(dustParticles);
    }

    // === RAIN ===
    if (profile.hasRain) {
      const rainGeo = new THREE.BufferGeometry();
      const rainCount = 1200;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = (Math.random() - 0.5) * 400;
        rainPos[i * 3 + 1] = Math.random() * 80;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 400;
      }
      rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
      const rainMat = new THREE.PointsMaterial({
        color: 0xa0c0e0,
        size: 0.12,
        transparent: true,
        opacity: 0.5
      });
      rainParticles = new THREE.Points(rainGeo, rainMat);
      surfaceScene.add(rainParticles);
    }

    window.addEventListener("resize", onSurfaceResize);
  }

  function createTree() {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.22, 1.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x5a3a20 })
    );
    trunk.position.y = 0.9;
    group.add(trunk);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(1.1 + Math.random() * 0.6, 7, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a6a2a })
    );
    crown.position.y = 2.2 + Math.random() * 0.4;
    group.add(crown);
    return group;
  }

  function onSurfaceResize() {
    if (!surfaceRenderer || !surfaceCamera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    surfaceCamera.aspect = w / h;
    surfaceCamera.updateProjectionMatrix();
    surfaceRenderer.setSize(w, h);
  }

  function bindLookControls() {
    const el = surfaceCanvas;
    if (!el) return;

    const onDown = (e) => {
      isDragging = true;
      const p = e.touches ? e.touches[0] : e;
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
      el.style.cursor = "grabbing";
    };
    const onMove = (e) => {
      if (!isDragging) return;
      const p = e.touches ? e.touches[0] : e;
      const dx = p.clientX - lastPointer.x;
      const dy = p.clientY - lastPointer.y;
      lookYaw += dx * 0.004;
      lookPitch = Math.max(-0.8, Math.min(1.1, lookPitch - dy * 0.003));
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
    };
    const onUp = () => {
      isDragging = false;
      if (el) el.style.cursor = "grab";
    };

    el.addEventListener("mousedown", onDown);
    el.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    el.addEventListener("touchstart", onDown, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onUp);
  }

  function startSurfaceLoop() {
    let t = 0;
    function loop() {
      if (!surfaceActive || !surfaceRenderer) return;
      surfaceAnimId = requestAnimationFrame(loop);
      t += 0.016;
      windOffset += 0.02;

      // Move clouds
      clouds.forEach(c => {
        c.position.x += c.userData.speed * 0.4;
        if (c.position.x > 280) c.position.x = -280;
      });

      // Animate waves
      if (waveMesh) {
        const wp = waveMesh.geometry.attributes.position;
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i);
          const z = wp.getZ(i);
          wp.setY(i, Math.sin(x * 0.06 + t * 1.2) * Math.cos(z * 0.05 + t * 0.8) * 0.35);
        }
        wp.needsUpdate = true;
        waveMesh.geometry.computeVertexNormals();
      }

      // Dust wind
      if (dustParticles) {
        const dp = dustParticles.geometry.attributes.position;
        for (let i = 0; i < dp.count; i++) {
          dp.setX(i, dp.getX(i) + 0.08);
          if (dp.getX(i) > 320) dp.setX(i, -320);
          dp.setY(i, dp.getY(i) + Math.sin(t + i) * 0.02);
        }
        dp.needsUpdate = true;
      }

      // Rain
      if (rainParticles) {
        const rp = rainParticles.geometry.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          rp.setY(i, rp.getY(i) - 0.8);
          if (rp.getY(i) < 0) rp.setY(i, 70 + Math.random() * 20);
        }
        rp.needsUpdate = true;
      }

      // Storm bands
      stormBands.forEach(b => {
        b.position.x += b.userData.speed * 0.3;
        if (b.position.x > 200) b.position.x = -200;
      });

      // Camera look
      const cy = Math.cos(lookYaw);
      const sy = Math.sin(lookYaw);
      const cp = Math.cos(lookPitch);
      const sp = Math.sin(lookPitch);
      const dir = new THREE.Vector3(sy * cp, sp, -cy * cp);
      surfaceCamera.lookAt(
        surfaceCamera.position.x + dir.x,
        surfaceCamera.position.y + dir.y,
        surfaceCamera.position.z + dir.z
      );

      surfaceRenderer.render(surfaceScene, surfaceCamera);
    }
    loop();
  }

  window.enterSurfaceView = enterSurfaceView;
  window.exitSurfaceView = exitSurfaceView;
})();
