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
      earth:          { ground: "#2d4a2d", sky: "#5aa0e0", skyHorizon: "#a0d0f0", atmosphere: "N2/O2", hasClouds: true,  solid: true,  contrast: 1.4 },
      temperate_rocky:{ ground: "#4a5a3a", sky: "#7ab0e0", skyHorizon: "#b0d0f0", atmosphere: "thin",   hasClouds: true,  solid: true,  contrast: 1.3 },
      ocean_world:    { ground: "#0a3a5a", sky: "#4a88d0", skyHorizon: "#80b0e8", atmosphere: "H2O",    hasClouds: true,  solid: true,  contrast: 1.5 },
      arid_terran:    { ground: "#8a6030", sky: "#d0b080", skyHorizon: "#e8c8a0", atmosphere: "dust",   hasClouds: false, solid: true,  contrast: 1.2 },
      tundra_world:   { ground: "#c0d8e0", sky: "#c0d8e8", skyHorizon: "#e0f0f8", atmosphere: "thin",   hasClouds: false, solid: true,  contrast: 1.1 },
      mars:           { ground: "#8a4020", sky: "#e09070", skyHorizon: "#f0b090", atmosphere: "CO2 thin", hasClouds: false, solid: true, contrast: 1.3 },
      venus:          { ground: "#a06030", sky: "#f0b050", skyHorizon: "#ffc070", atmosphere: "CO2 thick", hasClouds: true, solid: true, contrast: 1.4 },
      cratered:       { ground: "#4a4a4a", sky: "#000000", skyHorizon: "#0a0a12", atmosphere: "none",   hasClouds: false, solid: true,  contrast: 2.0 },
      rocky:          { ground: "#5a4a3a", sky: "#5a7a9a", skyHorizon: "#8aa8c0", atmosphere: "thin",   hasClouds: false, solid: true,  contrast: 1.3 },
      ice_world:      { ground: "#d0e8f0", sky: "#b0d0e8", skyHorizon: "#e0f0f8", atmosphere: "thin",   hasClouds: false, solid: true,  contrast: 1.2 },
      lava:           { ground: "#a02010", sky: "#ff5020", skyHorizon: "#ff8040", atmosphere: "hot",    hasClouds: false, solid: true,  contrast: 1.6 },
      jupiter:        { ground: "#a07040", sky: "#e0b070", skyHorizon: "#f0c890", atmosphere: "H/He",   hasClouds: true,  solid: false, contrast: 1.2 },
      gas_giant:      { ground: "#906030", sky: "#d0a060", skyHorizon: "#e8b880", atmosphere: "H/He",   hasClouds: true,  solid: false, contrast: 1.2 },
      saturn:         { ground: "#c0a060", sky: "#f0d0a0", skyHorizon: "#f8e0b0", atmosphere: "H/He",   hasClouds: true,  solid: false, contrast: 1.1 },
      uranus:         { ground: "#50a0c0", sky: "#70c0e0", skyHorizon: "#b0e0f0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, contrast: 1.3 },
      neptune:        { ground: "#204080", sky: "#3060b0", skyHorizon: "#6080d0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, contrast: 1.4 },
      ice_giant:      { ground: "#306090", sky: "#4080b0", skyHorizon: "#80b0e0", atmosphere: "H/He/CH4", hasClouds: true, solid: false, contrast: 1.3 }
    };

    const base = profiles[biome] || profiles.rocky;
    let sky = base.sky;
    if (starTemp > 6500) sky = blendHex(sky, "#a0c8ff", 0.25);
    else if (starTemp < 3800) sky = blendHex(sky, "#ff7040", 0.3);
    else if (starTemp < 4500) sky = blendHex(sky, "#ffb060", 0.2);

    return { ...base, sky, starColor, starTemp, angularDiameterDeg, angularRadius, au, biome, isGas: !base.solid, contrast: base.contrast || 1.3 };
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
  }

  function initSurfaceScene(profile) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    surfaceRenderer = new THREE.WebGLRenderer({ canvas: surfaceCanvas, antialias: true });
    surfaceRenderer.setSize(w, h);
    surfaceRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    surfaceRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    surfaceRenderer.toneMappingExposure = 1.35;

    surfaceScene = new THREE.Scene();
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), profile.isGas ? 0.007 : 0.011);

    surfaceCamera = new THREE.PerspectiveCamera(70, w / h, 0.1, 1800);
    surfaceCamera.position.set(0, 2.4, 0);

    // Ground with stronger contrast
    const groundGeo = new THREE.PlaneGeometry(900, 900, 100, 100);
    const groundMat = new THREE.MeshStandardMaterial({
      color: profile.ground,
      roughness: 0.92,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    surfaceScene.add(ground);

    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let n = Math.sin(x * 0.06) * Math.cos(z * 0.05) * 2.4;
      n += Math.sin(x * 0.18 + z * 0.15) * 0.9;
      n += Math.sin(x * 0.4 + z * 0.35) * 0.3;
      if (profile.biome === "earth" || profile.biome === "temperate_rocky") {
        n += Math.sin(x * 0.9 + z * 0.7) * 0.15;
      }
      pos.setY(i, n * (profile.contrast || 1));
    }
    ground.geometry.computeVertexNormals();

    // Sky
    const skyGeo = new THREE.SphereGeometry(850, 36, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(profile.sky) },
        uHorizon: { value: new THREE.Color(profile.skyHorizon) },
        uBottom: { value: new THREE.Color(profile.isGas ? profile.sky : "#0a0a14") }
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
            ? mix(uHorizon, uTop, pow(max(h, 0.0), 0.5))
            : mix(uHorizon, uBottom, pow(max(-h, 0.0), 0.4));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    surfaceScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Star — bigger visual presence + strong glow
    const starDist = 380;
    const starRadius = Math.max(1.2, starDist * Math.tan(profile.angularRadius) * 1.8);
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(starRadius, 32, 24),
      new THREE.MeshBasicMaterial({ color: profile.starColor, toneMapped: false })
    );
    star.position.set(0, 110, -starDist);
    surfaceScene.add(star);

    // Stronger multi-layer glow
    function makeGlow(size, inner, mid) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
      g.addColorStop(0, inner);
      g.addColorStop(0.2, mid);
      g.addColorStop(1, "rgba(255,200,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      spr.scale.set(size, size, 1);
      spr.position.copy(star.position);
      return spr;
    }
    surfaceScene.add(makeGlow(starRadius * 12, "rgba(255,255,240,1)", "rgba(255,220,140,0.6)"));
    surfaceScene.add(makeGlow(starRadius * 22, "rgba(255,240,180,0.7)", "rgba(255,180,80,0.25)"));

    const lightIntensity = profile.atmosphere === "none" ? 2.4 : (profile.isGas ? 1.6 : 2.1);
    const sunLight = new THREE.DirectionalLight(profile.starColor, lightIntensity);
    sunLight.position.copy(star.position);
    surfaceScene.add(sunLight);

    const ambIntensity = profile.atmosphere === "none" ? 0.08 : 0.28;
    surfaceScene.add(new THREE.AmbientLight(0x506080, ambIntensity));

    // Better clouds
    if (profile.hasClouds && !profile.isGas) {
      for (let i = 0; i < 22; i++) {
        const size = 10 + Math.random() * 22;
        const cloud = new THREE.Mesh(
          new THREE.SphereGeometry(size, 10, 8),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.45 + Math.random() * 0.3,
            roughness: 1,
            metalness: 0
          })
        );
        cloud.position.set(
          (Math.random() - 0.5) * 380,
          35 + Math.random() * 55,
          (Math.random() - 0.5) * 380
        );
        cloud.scale.set(1.6 + Math.random() * 1.2, 0.32, 1.4 + Math.random() * 0.8);
        surfaceScene.add(cloud);
      }
    }

    if (profile.isGas) {
      for (let i = 0; i < 7; i++) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(700, 20 + Math.random() * 28),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(profile.ground).offsetHSL(0, 0, (Math.random() - 0.5) * 0.22),
            transparent: true,
            opacity: 0.55
          })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.y = 5 + i * 8;
        band.position.z = -40 - i * 40;
        surfaceScene.add(band);
      }
    }

    window.addEventListener("resize", onSurfaceResize);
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
      lookYaw += dx * 0.0042;
      lookPitch = Math.max(-0.85, Math.min(1.15, lookPitch + dy * 0.0032));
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
    function loop() {
      if (!surfaceActive || !surfaceRenderer) return;
      surfaceAnimId = requestAnimationFrame(loop);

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

  // Expose globally so engine.js can call it
  window.enterSurfaceView = enterSurfaceView;
  window.exitSurfaceView = exitSurfaceView;
})();
