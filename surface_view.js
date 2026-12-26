// ============================================================================
// SURFACE VIEW MODE — First-person planetary surface explorer (Fixed)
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
  let currentProfile = null;
  let currentGroundMesh = null;
  let boundLookCleanup = null;

  function getSurfaceProfile(planet, sys) {
    const comp = typeof analyzePlanetComposition === "function"
      ? analyzePlanetComposition(planet)
      : { biome: "rocky" };

    const biome = comp.biome || "rocky";
    const isEarth = biome === "earth";
    const au = Math.max(0.005, planet?._resolvedAU || (typeof resolvePlanetAU === "function" ? resolvePlanetAU(sys, planet) : 1));
    const starTemp = parseStarTemp(sys?.star?.temp);
    const starColor = sys?.star?.color || "#ffaa00";
    const starRadiusSolar = Math.max(0.05, Number(sys?.star?.realRadiusSolar) || 1.0);

    // Approximate relative luminosity (L ~ R^2 * (T/Tsun)^4), clamped for stable surface exposure
    const tempRatio = starTemp / 5778;
    const relLuminosity = Math.max(0.0005, Math.min(25, starRadiusSolar * starRadiusSolar * Math.pow(tempRatio, 4)));
    const flux = relLuminosity / (au * au);

    const AU_KM = 149597870.7;
    const R_SUN_KM = 695700;
    const distKm = au * AU_KM;
    const starRadiusKm = starRadiusSolar * R_SUN_KM;
    const angularRadius = Math.atan(starRadiusKm / distKm);
    const angularDiameterDeg = angularRadius * 2 * (180 / Math.PI);

    // Note: Trees are strictly restricted to Earth (biome === "earth")
    const profiles = {
      earth:           { ground: "#3b6e2c", sky: "#4a90e2", skyHorizon: "#a8d5f7", atmosphere: "N2/O2",     hasClouds: true,  solid: true,  hasTrees: true,  hasWaves: true,  hasDust: false, hasRain: false, hasStorm: false, wind: 0.4,  terrainAmp: 3.2 },
      temperate_rocky: { ground: "#5c574f", sky: "#6b8fb3", skyHorizon: "#b4c7d9", atmosphere: "thin",      hasClouds: true,  solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.3,  terrainAmp: 4.5 },
      ocean_world:     { ground: "#092c44", sky: "#3b76bd", skyHorizon: "#7fb0e0", atmosphere: "H2O",       hasClouds: true,  solid: true,  hasTrees: false, hasWaves: true,  hasDust: false, hasRain: true,  hasStorm: false, wind: 0.6,  terrainAmp: 1.2 },
      arid_terran:     { ground: "#8c5a32", sky: "#b89668", skyHorizon: "#dfc29b", atmosphere: "dust",      hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.8,  terrainAmp: 5.5 },
      tundra_world:    { ground: "#9eb4c2", sky: "#9cb8cc", skyHorizon: "#d4e4ee", atmosphere: "thin",      hasClouds: true,  solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.5,  terrainAmp: 3.5 },
      mars:            { ground: "#8a3e24", sky: "#b87458", skyHorizon: "#e0a58b", atmosphere: "CO2 thin",  hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 1.1,  terrainAmp: 5.0 },
      venus:           { ground: "#965a2c", sky: "#c48a3b", skyHorizon: "#e6b468", atmosphere: "CO2 thick", hasClouds: true,  solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.3,  terrainAmp: 3.0 },
      cratered:        { ground: "#4a4a4e", sky: "#030408", skyHorizon: "#12141c", atmosphere: "none",      hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.0,  terrainAmp: 4.2 },
      rocky:           { ground: "#594d42", sky: "#4e6780", skyHorizon: "#879eb3", atmosphere: "thin",      hasClouds: false, solid: true,  hasTrees: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.3,  terrainAmp: 5.2 },
      ice_world:       { ground: "#b4cedc", sky: "#95b8d1", skyHorizon: "#d2e5f2", atmosphere: "thin",      hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: false, wind: 0.4,  terrainAmp: 3.8 },
      lava:            { ground: "#3b1714", sky: "#4a1710", skyHorizon: "#9e371c", atmosphere: "hot",       hasClouds: false, solid: true,  hasTrees: false, hasWaves: false, hasDust: true,  hasRain: false, hasStorm: false, wind: 0.5,  terrainAmp: 5.8 },
      jupiter:         { ground: "#9e6b3e", sky: "#c79a63", skyHorizon: "#e6c395", atmosphere: "H/He",      hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.6,  terrainAmp: 0.4 },
      gas_giant:       { ground: "#8c6138", sky: "#b88d5c", skyHorizon: "#dcb88c", atmosphere: "H/He",      hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.4,  terrainAmp: 0.4 },
      saturn:          { ground: "#b5925a", sky: "#d6bc8c", skyHorizon: "#efe0bf", atmosphere: "H/He",      hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.3,  terrainAmp: 0.4 },
      uranus:          { ground: "#4c9cb8", sky: "#6eb6cf", skyHorizon: "#aad8e8", atmosphere: "H/He/CH4",  hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.0,  terrainAmp: 0.4 },
      neptune:         { ground: "#233d78", sky: "#2b56a6", skyHorizon: "#5d82c7", atmosphere: "H/He/CH4",  hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.1,  terrainAmp: 0.4 },
      ice_giant:       { ground: "#32638f", sky: "#427ba8", skyHorizon: "#7faed1", atmosphere: "H/He/CH4",  hasClouds: true,  solid: false, hasTrees: false, hasWaves: false, hasDust: false, hasRain: false, hasStorm: true,  wind: 1.0,  terrainAmp: 0.4 }
    };

    const base = profiles[biome] || profiles.rocky;
    const hasTrees = isEarth && Boolean(base.hasTrees);

    // Tint sky gently based on star temperature
    let sky = base.sky;
    let skyHorizon = base.skyHorizon;
    if (biome !== "cratered") {
      if (starTemp > 6500) {
        sky = blendHex(sky, "#9ec5ff", 0.2);
        skyHorizon = blendHex(skyHorizon, "#cfe3ff", 0.16);
      } else if (starTemp < 3800) {
        sky = blendHex(sky, "#9e4733", 0.28);
        skyHorizon = blendHex(skyHorizon, "#d98d73", 0.22);
      } else if (starTemp < 4500) {
        sky = blendHex(sky, "#c47c45", 0.16);
        skyHorizon = blendHex(skyHorizon, "#e3be96", 0.14);
      }
    }

    // Distance-aware brightness: closer = brighter, farther = dimmer (smoothly clamped)
    const brightnessFactor = Math.max(0.28, Math.min(1.65, 0.55 + Math.log10(1 + flux * 4.0) * 0.45));

    return {
      ...base,
      hasTrees,
      sky,
      skyHorizon,
      starColor,
      starTemp,
      angularDiameterDeg,
      angularRadius,
      au,
      biome,
      isEarth,
      isGas: !base.solid,
      brightnessFactor
    };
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
    const n = parseInt(String(hex || "#888888").replace("#", ""), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function sampleTerrainHeight(x, z, profile) {
    const dist = Math.hypot(x, z);
    const amp = profile.terrainAmp ?? 3.5;

    if (profile.hasWaves && profile.biome === "ocean_world") {
      return Math.sin(x * 0.045 + z * 0.035) * 0.35;
    }

    let h = 0;
    h += Math.sin(x * 0.018) * Math.cos(z * 0.016) * (amp * 0.55);
    h += Math.sin(x * 0.055 + z * 0.047) * (amp * 0.22);
    h += Math.cos(x * 0.13 - z * 0.11) * (amp * 0.08);

    // Flatten slightly right around the observer so camera doesn't clip through ridges
    const flatten = Math.min(1, Math.max(0, (dist - 12) / 36));
    h *= (0.25 + 0.75 * flatten);

    if (profile.biome === "cratered" || profile.atmosphere === "none") {
      for (let c = 0; c < 6; c++) {
        const cx = Math.sin(c * 13.1) * 260;
        const cz = Math.cos(c * 10.3) * 260;
        const cd = Math.hypot(x - cx, z - cz);
        const r = 34 + c * 9;
        if (cd < r) {
          const t = cd / r;
          h -= Math.cos(t * Math.PI * 0.5) * 3.2;
        }
      }
    }

    return h;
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
    currentGroundMesh = null;
    windOffset = 0;

    const profile = getSurfaceProfile(planet, sys);
    currentProfile = profile;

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
    if (typeof boundLookCleanup === "function") {
      boundLookCleanup();
      boundLookCleanup = null;
    }
    window.removeEventListener("resize", onSurfaceResize);
    if (surfaceScene) {
      surfaceScene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
    }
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
    currentProfile = null;
    currentGroundMesh = null;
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
    surfaceRenderer.toneMappingExposure = Math.max(0.75, Math.min(1.25, profile.brightnessFactor));

    surfaceScene = new THREE.Scene();
    const fogDensity = profile.atmosphere === "none" ? 0.0005 : (profile.isEarth ? 0.0012 : (profile.isGas ? 0.0022 : 0.0025));
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), fogDensity);

    surfaceCamera = new THREE.PerspectiveCamera(72, w / h, 0.1, 2400);
    const startY = sampleTerrainHeight(0, 0, profile) + 4.2;
    surfaceCamera.position.set(0, startY, 0);

    // === GROUND ===
    const groundGeo = new THREE.PlaneGeometry(1400, 1400, 140, 140);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      // After rotation.x = -PI/2, local (x, y) maps to world (x, -y)
      const worldX = pos.getX(i);
      const worldZ = -pos.getY(i);
      pos.setZ(i, sampleTerrainHeight(worldX, worldZ, profile));
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: profile.ground,
      roughness: 0.92,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    surfaceScene.add(ground);
    currentGroundMesh = ground;

    // Ocean overlay
    if (profile.hasWaves) {
      const waveGeo = new THREE.PlaneGeometry(1400, 1400, 80, 80);
      const waveMat = new THREE.MeshStandardMaterial({
        color: profile.isEarth ? 0x165a8a : 0x144e78,
        transparent: true,
        opacity: 0.72,
        roughness: 0.25,
        metalness: 0.15
      });
      waveMesh = new THREE.Mesh(waveGeo, waveMat);
      waveMesh.rotation.x = -Math.PI / 2;
      waveMesh.position.y = 0.2;
      surfaceScene.add(waveMesh);
    }

    // === TREES (Earth only) ===
    if (profile.hasTrees) {
      for (let i = 0; i < 65; i++) {
        const tree = createTree();
        const tx = (Math.random() - 0.5) * 650;
        const tz = (Math.random() - 0.5) * 650;
        if (Math.hypot(tx, tz) < 16) continue;
        const ty = sampleTerrainHeight(tx, tz, profile);
        tree.position.set(tx, ty, tz);
        surfaceScene.add(tree);
        trees.push(tree);
      }
    }

    // === SKY ===
    const skyGeo = new THREE.SphereGeometry(1100, 44, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(profile.sky) },
        uHorizon: { value: new THREE.Color(profile.skyHorizon) },
        uBottom: { value: new THREE.Color(profile.isGas ? profile.sky : "#05070d") }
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
            ? mix(uHorizon, uTop, pow(max(h, 0.0), 0.45))
            : mix(uHorizon, uBottom, pow(max(-h, 0.0), 0.35));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    surfaceScene.add(new THREE.Mesh(skyGeo, skyMat));

    // === STAR (solid bright disc + smooth radial halo, no center cutout) ===
    const starDist = 560;
    const clampedDeg = Math.max(0.6, Math.min(18, profile.angularDiameterDeg || 1.0));
    const starRadius = Math.max(5.5, starDist * Math.tan((clampedDeg * 0.5) * (Math.PI / 180)));
    const starCoreColor = new THREE.Color(profile.starColor).lerp(new THREE.Color(0xffffff), 0.45);

    const star = new THREE.Mesh(
      new THREE.SphereGeometry(starRadius, 32, 24),
      new THREE.MeshBasicMaterial({ color: starCoreColor, fog: false })
    );
    star.position.set(0, 155, -starDist);
    surfaceScene.add(star);

    const haloTex = createRadialHaloTexture(profile.starColor);
    const haloSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    }));
    haloSprite.scale.set(starRadius * 5.2, starRadius * 5.2, 1);
    haloSprite.position.copy(star.position);
    surfaceScene.add(haloSprite);

    // === LIGHTING ===
    const sunLight = new THREE.DirectionalLight(profile.starColor, 1.45 * profile.brightnessFactor);
    sunLight.position.copy(star.position);
    surfaceScene.add(sunLight);

    const ambientColor = profile.atmosphere === "none" ? 0x2a2e38 : 0x7a8a9c;
    const ambientIntensity = profile.atmosphere === "none" ? 0.22 : 0.45 * Math.min(1.3, profile.brightnessFactor);
    surfaceScene.add(new THREE.AmbientLight(ambientColor, ambientIntensity));

    // === CLOUDS (soft layered puffs, no bloated low-poly spheres) ===
    if (profile.hasClouds && !profile.isGas) {
      const cloudTex = createCloudTexture();
      for (let i = 0; i < 24; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: cloudTex,
          color: profile.biome === "venus" ? 0xf2c879 : 0xf4f7fb,
          transparent: true,
          opacity: 0.22 + Math.random() * 0.16,
          depthWrite: false
        }));
        const cw = 90 + Math.random() * 140;
        const ch = 22 + Math.random() * 28;
        sprite.scale.set(cw, ch, 1);
        sprite.position.set(
          (Math.random() - 0.5) * 760,
          75 + Math.random() * 95,
          -120 - Math.random() * 520
        );
        sprite.userData.speed = (0.18 + Math.random() * 0.32) * (profile.wind || 0.3);
        surfaceScene.add(sprite);
        clouds.push(sprite);
      }
    }

    // === GAS STORM BANDS ===
    if (profile.hasStorm) {
      for (let i = 0; i < 8; i++) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(900, 28 + Math.random() * 34),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(profile.ground).offsetHSL(0, 0, (Math.random() - 0.5) * 0.18),
            transparent: true,
            opacity: 0.35 + Math.random() * 0.15,
            side: THREE.DoubleSide
          })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.set(0, 12 + i * 12, -80 - i * 55);
        band.userData.speed = (0.35 + Math.random() * 0.5) * (profile.wind || 1);
        surfaceScene.add(band);
        stormBands.push(band);
      }
    }

    // === DUST PARTICLES ===
    if (profile.hasDust) {
      const dustGeo = new THREE.BufferGeometry();
      const dustCount = 1200;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 500;
        dustPos[i * 3 + 1] = Math.random() * 36;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 500;
      }
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dustMat = new THREE.PointsMaterial({
        color: profile.biome === "mars" ? 0xc77a52 : 0xb5956b,
        size: 0.45,
        transparent: true,
        opacity: 0.38
      });
      dustParticles = new THREE.Points(dustGeo, dustMat);
      surfaceScene.add(dustParticles);
    }

    // === RAIN ===
    if (profile.hasRain) {
      const rainGeo = new THREE.BufferGeometry();
      const rainCount = 900;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = (Math.random() - 0.5) * 350;
        rainPos[i * 3 + 1] = Math.random() * 75;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 350;
      }
      rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
      const rainMat = new THREE.PointsMaterial({
        color: 0xb8d4eb,
        size: 0.16,
        transparent: true,
        opacity: 0.45
      });
      rainParticles = new THREE.Points(rainGeo, rainMat);
      surfaceScene.add(rainParticles);
    }

    window.addEventListener("resize", onSurfaceResize);
  }

  function createRadialHaloTexture(hex) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    const rgb = hexToRgb(hex);
    const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 128);
    g.addColorStop(0, `rgba(255,255,255,0.95)`);
    g.addColorStop(0.28, `rgba(${rgb.r},${rgb.g},${rgb.b},0.55)`);
    g.addColorStop(0.65, `rgba(${rgb.r},${rgb.g},${rgb.b},0.16)`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createCloudTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    const puffs = [
      [128, 66, 56, 0.55],
      [82, 72, 42, 0.42],
      [174, 72, 44, 0.42],
      [112, 54, 38, 0.35],
      [148, 56, 36, 0.35]
    ];
    for (const [px, py, pr, alpha] of puffs) {
      const grad = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createTree() {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.9, 7),
      new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.95 })
    );
    trunk.position.y = 0.95;
    group.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.25 + Math.random() * 0.4, 2.8 + Math.random() * 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x2d6a32, roughness: 0.9 })
    );
    crown.position.y = 2.8;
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
      lookPitch = Math.max(-0.65, Math.min(1.15, lookPitch - dy * 0.003));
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

    boundLookCleanup = () => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      el.removeEventListener("touchstart", onDown);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onUp);
    };
  }

  function startSurfaceLoop() {
    let t = 0;
    function loop() {
      if (!surfaceActive || !surfaceRenderer) return;
      surfaceAnimId = requestAnimationFrame(loop);
      t += 0.016;
      windOffset += 0.02;

      clouds.forEach((c) => {
        c.position.x += c.userData.speed * 0.35;
        if (c.position.x > 460) c.position.x = -460;
      });

      if (waveMesh) {
        const wp = waveMesh.geometry.attributes.position;
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i);
          const z = -wp.getY(i);
          wp.setZ(i, Math.sin(x * 0.05 + t * 1.1) * Math.cos(z * 0.04 + t * 0.8) * 0.25);
        }
        wp.needsUpdate = true;
        waveMesh.geometry.computeVertexNormals();
      }

      if (dustParticles) {
        const dp = dustParticles.geometry.attributes.position;
        for (let i = 0; i < dp.count; i++) {
          dp.setX(i, dp.getX(i) + 0.14);
          if (dp.getX(i) > 250) dp.setX(i, -250);
          dp.setY(i, dp.getY(i) + Math.sin(t + i) * 0.015);
        }
        dp.needsUpdate = true;
      }

      if (rainParticles) {
        const rp = rainParticles.geometry.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          rp.setY(i, rp.getY(i) - 0.9);
          if (rp.getY(i) < 0) rp.setY(i, 70 + Math.random() * 20);
        }
        rp.needsUpdate = true;
      }

      stormBands.forEach((b) => {
        b.position.x += b.userData.speed * 0.3;
        if (b.position.x > 260) b.position.x = -260;
      });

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
