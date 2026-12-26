// ============================================================================
// PLANETARY SURFACE VIEWER (surface_view.js)
// Realistic sky-view gas-giant rings, ocean wave ripples, ice-world crystals,
// 3D craters/mountains, and star/planet/distance-based lighting.
// ============================================================================

(function () {
  let svScene = null, svCamera = null, svRenderer = null, svAnimId = null, svGroup = null;
  let svPlanet = null, svSystem = null, svClock = 0;
  let svYaw = 0, svPitch = 0.08, svDragging = false, svLastX = 0, svLastY = 0;
  let svWaterMesh = null, svWaterBaseY = -1.35, svRingArchGroup = null, svIceGroup = null;
  let svSunLight = null, svFillLight = null, svHemiLight = null;
  let svResizeHandler = null;

  function seededRand(seedStr) {
    let h = 2166136261 >>> 0;
    const s = String(seedStr || "surface");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 100000) / 100000;
  }

  function hash2D(x, z, seed) {
    const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise2D(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = hash2D(ix, iz, seed);
    const b = hash2D(ix + 1, iz, seed);
    const c = hash2D(ix, iz + 1, seed);
    const d = hash2D(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm2D(x, z, seed, octaves) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < (octaves || 4); i++) {
      sum += amp * valueNoise2D(x * freq, z * freq, seed + i * 19.3);
      norm += amp;
      amp *= 0.5;
      freq *= 2.04;
    }
    return sum / Math.max(0.0001, norm);
  }

  function extractNum(val, fallback) {
    if (typeof val === "number" && !isNaN(val) && val > 0) return val;
    if (!val) return fallback;
    const m = String(val).match(/([0-9]+(?:\.[0-9]+)?)/);
    return m ? parseFloat(m[1]) : fallback;
  }

  function computeStarAndLighting(planet, sys) {
    const star = (sys && sys.star) || {};
    const rSolar = extractNum(star.realRadiusSolar ?? star.st_rad ?? star._parsedSolarR, 1.0);
    const tempK = extractNum(star.st_teff ?? star.temp, 5778);
    const explicitLum = extractNum(star.lumSolar ?? star.st_lum ?? star.luminosity, null);
    const lumSolar = explicitLum !== null
      ? explicitLum
      : Math.pow(Math.max(0.05, rSolar), 2.0) * Math.pow(Math.max(2000, tempK) / 5778, 4.0);

    const au = Math.max(0.01, extractNum(planet._resolvedAU ?? planet.realDistAU ?? planet.pl_orbsmax, 1.0));
    const planetR = Math.max(0.2, extractNum(planet._parsedEarthR ?? planet.realRadiusEarth ?? planet.pl_rade, 1.0));
    const fluxEarth = lumSolar / (au * au);

    // Apparent sun angular radius factor (scaled for sky dome)
    const angRadFactor = Math.max(0.35, Math.min(4.2, (rSolar / au) * 1.15));
    // Planet gravity/size subtly modulates atmospheric scattering thickness
    const atmoFactor = Math.max(0.65, Math.min(1.65, Math.pow(planetR, 0.22)));

    // Perceptual lighting intensity clamped so very close/far exoplanets stay readable yet distinct
    const rawLight = Math.pow(Math.max(0.03, fluxEarth), 0.36) * (0.85 + 0.15 * atmoFactor);
    const sunIntensity = Math.max(0.35, Math.min(3.4, rawLight * 1.55));
    const ambientIntensity = Math.max(0.14, Math.min(0.85, 0.22 + Math.log10(1 + fluxEarth * 2.5) * 0.25));

    const starColor = new THREE.Color(star.color || "#fff2d6");
    if (tempK < 3600) starColor.lerp(new THREE.Color(0xff9b6a), 0.35);
    else if (tempK > 7200) starColor.lerp(new THREE.Color(0xdbeafe), 0.35);

    return {
      rSolar,
      tempK,
      lumSolar,
      au,
      planetR,
      fluxEarth,
      angRadFactor,
      sunIntensity,
      ambientIntensity,
      starColor
    };
  }

  function classifySurfaceBiome(planet, sys) {
    const idL = String(planet.id || "").toLowerCase();
    const nameL = `${planet.name || ""} ${planet.nameEn || ""}`.toLowerCase();
    const txtL = `${planet.desc || ""} ${planet.descEn || ""} ${planet.funFact || ""}`.toLowerCase();
    const earthR = extractNum(planet._parsedEarthR ?? planet.realRadiusEarth ?? planet.pl_rade, 1.0);
    const tempK = extractNum(planet.temp, planet.habitable ? 275 : 320);

    if (idL === "earth" || /\bearth\b|โลก/.test(nameL)) return "earth";
    if (idL === "mars" || /\bmars\b|ดาวอังคาร/.test(nameL)) return "mars";
    if (idL === "venus" || /\bvenus\b|ดาวศุกร์/.test(nameL)) return "venus";
    if (idL === "mercury" || /\bmercury\b|ดาวพุธ/.test(nameL)) return "cratered";
    if (idL === "jupiter" || /\bjupiter\b|ดาวพฤหัสบดี/.test(nameL)) return "jupiter";
    if (idL === "saturn" || /\bsaturn\b|ดาวเสาร์/.test(nameL)) return "saturn";
    if (idL === "uranus" || /\buranus\b|ดาวยูเรนัส/.test(nameL)) return "uranus";
    if (idL === "neptune" || /\bneptune\b|ดาวเนปจูน/.test(nameL)) return "neptune";
    if (earthR >= 6.0 || /gas\s*giant|jovian|ดาวแก๊สยักษ์/.test(txtL)) return "gas_giant";
    if (tempK >= 850 || /lava|ลาวา/.test(txtL)) return "lava";
    if (tempK <= 165 || /ice\s*world|cryo|น้ำแข็ง/.test(txtL)) return "ice_world";
    if (/ocean|water|hycean|มหาสมุทร/.test(txtL) || (planet.habitable && earthR > 1.35)) return "ocean_world";
    if (tempK < 250 && earthR <= 1.4) return "tundra_world";
    if (earthR < 1.15 && tempK < 450 && !planet.habitable) return "cratered";
    return "temperate_rocky";
  }

  function createSkyDome(biome, lighting) {
    const skyGeo = new THREE.SphereGeometry(260, 48, 32);
    const topCol = new THREE.Color(0x040918);
    const horizonCol = new THREE.Color(0x1e3a5f);

    if (biome === "mars") {
      topCol.setHex(0x2b120b);
      horizonCol.setHex(0xb85a3a);
    } else if (biome === "venus") {
      topCol.setHex(0x5c3c12);
      horizonCol.setHex(0xe3b25a);
    } else if (biome === "lava") {
      topCol.setHex(0x1b0505);
      horizonCol.setHex(0x7c1d12);
    } else if (biome === "ice_world") {
      topCol.setHex(0x0a2238);
      horizonCol.setHex(0x67b8d6);
    } else if (biome === "ocean_world" || biome === "earth") {
      topCol.setHex(0x0b2a58);
      horizonCol.setHex(0x67c3f3);
    } else if (biome === "tundra_world") {
      topCol.setHex(0x102236);
      horizonCol.setHex(0x5b7c99);
    } else if (biome === "cratered") {
      topCol.setHex(0x02040a);
      horizonCol.setHex(0x131926);
    } else {
      topCol.setHex(0x09162e);
      horizonCol.setHex(0x3a648c);
    }

    const lightFactor = Math.max(0.25, Math.min(1.45, lighting.sunIntensity * 0.65));
    topCol.multiplyScalar(lightFactor);
    horizonCol.multiplyScalar(lightFactor);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: topCol },
        uHorizon: { value: horizonCol },
        uSunDir: { value: new THREE.Vector3(-0.35, 0.34, -0.87).normalize() },
        uSunColor: { value: lighting.starColor.clone() },
        uSunSize: { value: Math.max(0.015, Math.min(0.11, 0.03 * lighting.angRadFactor)) }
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
        uniform vec3 uTop, uHorizon, uSunDir, uSunColor;
        uniform float uSunSize;
        varying vec3 vWorldPos;
        void main() {
          vec3 d = normalize(vWorldPos);
          float h = clamp(d.y * 1.35, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(h, 0.65));
          float sunDot = max(dot(d, uSunDir), 0.0);
          float halo = pow(sunDot, 12.0) * 0.35 + pow(sunDot, 180.0) * 0.95;
          float disc = smoothstep(1.0 - uSunSize * uSunSize * 0.45, 1.0 - uSunSize * uSunSize * 0.12, sunDot);
          col += uSunColor * (halo + disc * 2.2);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    return new THREE.Mesh(skyGeo, skyMat);
  }

  // Sweeping Saturn-like multi-band ring arch across the sky (no floating slab)
  function createSkyRingArch(planet, biome, lighting) {
    const group = new THREE.Group();
    const isGasOrRinged =
      Boolean(planet.hasRing) ||
      biome === "saturn" ||
      biome === "jupiter" ||
      biome === "uranus" ||
      biome === "neptune" ||
      biome === "gas_giant";

    if (!isGasOrRinged) return group;

    const seed = seededRand(planet.id || planet.name || "ring_arch");
    const ringConfigs = [
      { rIn: 78, rOut: 102, color: 0xb89b72, opacity: 0.24 },
      { rIn: 106, rOut: 146, color: 0xebd5b3, opacity: 0.46 },
      { rIn: 154, rOut: 184, color: 0xd4bc94, opacity: 0.36 },
      { rIn: 188, rOut: 196, color: 0xf6ebd2, opacity: 0.28 }
    ];

    if (biome === "uranus" || biome === "neptune") {
      ringConfigs[0].color = 0x7dd3fc;
      ringConfigs[1].color = 0xbae6fd;
      ringConfigs[2].color = 0x67e8f9;
      ringConfigs[3].color = 0xe0f2fe;
    }

    const lumScale = Math.max(0.55, Math.min(1.35, lighting.sunIntensity * 0.72));
    ringConfigs.forEach((rc, idx) => {
      const geo = new THREE.RingGeometry(rc.rIn, rc.rOut, 128, 1, Math.PI * 0.14, Math.PI * 0.72);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: rc.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: rc.opacity * lumScale,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 12 + idx * 1.4, -36);
      group.add(mesh);
    });

    group.rotation.set(0.32 + (seed - 0.5) * 0.12, 0.15, -0.26 + (seed - 0.5) * 0.14);
    return group;
  }

  function createTerrainMesh(biome, seed, lighting) {
    const size = 240, segs = 140;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // Scatter realistic 3D bowl craters (with raised rims, no flat wire rings)
    const craterCount = biome === "cratered" ? 26 : (biome === "mars" || biome === "tundra_world" ? 14 : 6);
    const craters = [];
    for (let i = 0; i < craterCount; i++) {
      craters.push({
        x: (hash2D(i, 1.3, seed) - 0.5) * size * 0.76,
        z: (hash2D(i, 7.9, seed) - 0.5) * size * 0.76,
        r: 6 + hash2D(i, 13.1, seed) * (biome === "cratered" ? 22 : 14),
        depth: 1.6 + hash2D(i, 21.7, seed) * 3.4
      });
    }

    const baseCol = new THREE.Color(0x6b6764);
    const highCol = new THREE.Color(0x9ca3af);
    const lowCol = new THREE.Color(0x3f3d3b);

    if (biome === "mars") {
      baseCol.setHex(0x9e472a); highCol.setHex(0xc8744d); lowCol.setHex(0x522114);
    } else if (biome === "ice_world") {
      baseCol.setHex(0xa8d5e5); highCol.setHex(0xe0f2fe); lowCol.setHex(0x4b89a8);
    } else if (biome === "tundra_world") {
      baseCol.setHex(0x5e6e7a); highCol.setHex(0xcbd5e1); lowCol.setHex(0x2d3a46);
    } else if (biome === "lava") {
      baseCol.setHex(0x261d1d); highCol.setHex(0x593a32); lowCol.setHex(0xff4d00);
    } else if (biome === "ocean_world" || biome === "earth" || biome === "temperate_rocky") {
      baseCol.setHex(0x3f6f43); highCol.setHex(0x8c857b); lowCol.setHex(0x1d4ed8);
    }

    const tmpCol = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const distCenter = Math.hypot(x, z);
      const flatMask = Math.min(1, Math.max(0, (distCenter - 10) / 38));

      let h = (fbm2D(x * 0.026, z * 0.026, seed, 5) - 0.45) * 18.0;
      // Mountain ridge modulation
      const ridge = 1.0 - Math.abs(fbm2D(x * 0.055 + 3.1, z * 0.055 - 1.7, seed + 5, 3) * 2.0 - 1.0);
      h += Math.pow(Math.max(0, ridge), 2.4) * (biome === "cratered" || biome === "tundra_world" ? 8.5 : 4.5);

      // Realistic 3D crater bowl + raised rim
      let rimBoost = 0;
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        const d = Math.hypot(x - cr.x, z - cr.z);
        if (d < cr.r * 1.35) {
          const u = d / cr.r;
          if (u < 1.0) {
            const bowl = (1.0 - u * u);
            h -= bowl * bowl * cr.depth;
          } else {
            const rim = Math.exp(-Math.pow((u - 1.08) / 0.16, 2));
            h += rim * cr.depth * 0.48;
            rimBoost = Math.max(rimBoost, rim * 0.35);
          }
        }
      }

      h *= flatMask;
      pos.setY(i, h);

      const t = Math.max(0, Math.min(1, (h + 5) / 16));
      if (t < 0.5) tmpCol.copy(lowCol).lerp(baseCol, t * 2);
      else tmpCol.copy(baseCol).lerp(highCol, (t - 0.5) * 2);
      if (rimBoost > 0) tmpCol.lerp(highCol, rimBoost);

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: biome === "ice_world" ? 0.38 : 0.88,
      metalness: biome === "ice_world" ? 0.12 : 0.04,
      flatShading: biome === "cratered"
    });
    return new THREE.Mesh(geo, mat);
  }

  function createWaterMesh(biome) {
    const hasWater = biome === "earth" || biome === "ocean_world" || biome === "temperate_rocky";
    if (!hasWater) return null;
    const geo = new THREE.PlaneGeometry(240, 240, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: biome === "ocean_world" ? 0x0b5f8a : 0x0e4f7a,
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: biome === "ocean_world" ? 0.86 : 0.62
    });
    const mesh = new THREE.Mesh(geo, mat);
    svWaterBaseY = biome === "ocean_world" ? 0.6 : -1.4;
    mesh.position.y = svWaterBaseY;
    return mesh;
  }

  function createIceCrystals(biome, seed) {
    const group = new THREE.Group();
    if (biome !== "ice_world" && biome !== "tundra_world") return group;
    const count = biome === "ice_world" ? 48 : 18;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdcf7ff,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.82
    });
    for (let i = 0; i < count; i++) {
      const h = 1.4 + hash2D(i, 3.1, seed) * 4.5;
      const r = 0.25 + hash2D(i, 9.4, seed) * 0.65;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mat);
      const x = (hash2D(i, 15.2, seed) - 0.5) * 140;
      const z = (hash2D(i, 27.6, seed) - 0.5) * 140;
      shard.position.set(x, h * 0.35 - 1.5, z);
      shard.rotation.set((hash2D(i, 2.2, seed) - 0.5) * 0.35, hash2D(i, 4.4, seed) * Math.PI * 2, (hash2D(i, 6.6, seed) - 0.5) * 0.35);
      group.add(shard);
    }
    return group;
  }

  function buildSurfaceScene(planet, sys) {
    const container = document.getElementById("surface-canvas-container");
    if (!container || typeof THREE === "undefined") return;

    disposeSurfaceScene();

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    svScene = new THREE.Scene();
    svCamera = new THREE.PerspectiveCamera(62, w / h, 0.2, 600);
    svCamera.position.set(0, 5.5, 18);

    svRenderer = new THREE.WebGLRenderer({ antialias: true });
    svRenderer.setSize(w, h);
    svRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    svRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    svRenderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(svRenderer.domElement);

    const biome = classifySurfaceBiome(planet, sys);
    const lighting = computeStarAndLighting(planet, sys);
    const seed = seededRand(planet.id || planet.name || "surface");

    svHemiLight = new THREE.HemisphereLight(lighting.starColor.getHex(), 0x263248, lighting.ambientIntensity);
    svScene.add(svHemiLight);

    svSunLight = new THREE.DirectionalLight(lighting.starColor.getHex(), lighting.sunIntensity);
    svSunLight.position.set(-45, 42, -95);
    svScene.add(svSunLight);

    svFillLight = new THREE.DirectionalLight(0x93c5fd, Math.max(0.15, lighting.ambientIntensity * 0.45));
    svFillLight.position.set(40, 20, 45);
    svScene.add(svFillLight);

    svGroup = new THREE.Group();
    const sky = createSkyDome(biome, lighting);
    svGroup.add(sky);

    svRingArchGroup = createSkyRingArch(planet, biome, lighting);
    svGroup.add(svRingArchGroup);

    const terrain = createTerrainMesh(biome, seed, lighting);
    svGroup.add(terrain);

    svWaterMesh = createWaterMesh(biome);
    if (svWaterMesh) svGroup.add(svWaterMesh);

    svIceGroup = createIceCrystals(biome, seed);
    svGroup.add(svIceGroup);

    svScene.add(svGroup);

    const dom = svRenderer.domElement;
    const onDown = (e) => {
      svDragging = true;
      const pt = e.touches ? e.touches[0] : e;
      svLastX = pt.clientX;
      svLastY = pt.clientY;
    };
    const onMove = (e) => {
      if (!svDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      svYaw -= (pt.clientX - svLastX) * 0.0045;
      svPitch = Math.max(-0.35, Math.min(0.65, svPitch + (pt.clientY - svLastY) * 0.0035));
      svLastX = pt.clientX;
      svLastY = pt.clientY;
    };
    const onUp = () => { svDragging = false; };

    dom.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    dom.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);

    svResizeHandler = () => {
      if (!svRenderer || !svCamera || !container) return;
      const nw = Math.max(1, container.clientWidth || window.innerWidth);
      const nh = Math.max(1, container.clientHeight || window.innerHeight);
      svCamera.aspect = nw / nh;
      svCamera.updateProjectionMatrix();
      svRenderer.setSize(nw, nh);
    };
    window.addEventListener("resize", svResizeHandler);

    function loop() {
      svAnimId = requestAnimationFrame(loop);
      svClock += 0.016;

      if (svCamera) {
        const lookDist = 40;
        const tx = Math.sin(svYaw) * Math.cos(svPitch) * lookDist;
        const ty = 5.5 + Math.sin(svPitch) * lookDist;
        const tz = 18 - Math.cos(svYaw) * Math.cos(svPitch) * lookDist;
        svCamera.lookAt(tx, ty, tz);
      }

      // Sparse animated waves on ocean/water worlds
      if (svWaterMesh) {
        const pos = svWaterMesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), z = pos.getZ(i);
          const wave = Math.sin(x * 0.22 + svClock * 1.9) * Math.cos(z * 0.19 - svClock * 1.4) * 0.35
            + Math.sin((x + z) * 0.45 + svClock * 2.8) * 0.12;
          pos.setY(i, wave);
        }
        pos.needsUpdate = true;
      }

      if (svRenderer && svScene && svCamera) {
        svRenderer.render(svScene, svCamera);
      }
    }
    loop();
  }

  function disposeSurfaceScene() {
    if (svAnimId) { cancelAnimationFrame(svAnimId); svAnimId = null; }
    if (svResizeHandler) { window.removeEventListener("resize", svResizeHandler); svResizeHandler = null; }
    if (svScene) {
      svScene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    svScene = null; svCamera = null; svRenderer = null; svGroup = null;
    svWaterMesh = null; svRingArchGroup = null; svIceGroup = null;
  }

  function openSurfaceView(planet, sys) {
    svPlanet = planet;
    svSystem = sys;
    const modal = document.getElementById("surface-view-modal");
    if (!modal) return;
    modal.classList.remove("hidden");

    const titleEl = document.getElementById("surface-view-title");
    const subEl = document.getElementById("surface-view-subtitle");
    const info = computeStarAndLighting(planet, sys);
    const biome = classifySurfaceBiome(planet, sys);

    if (titleEl) titleEl.textContent = `${planet.nameEn || planet.name} — Surface Sky View`;
    if (subEl) subEl.textContent = `${biome} • ${info.au.toFixed(3)} AU • Flux ${info.fluxEarth.toFixed(2)}× Earth`;

    setTimeout(() => buildSurfaceScene(planet, sys), 20);
  }

  function closeSurfaceView() {
    const modal = document.getElementById("surface-view-modal");
    if (modal) modal.classList.add("hidden");
    disposeSurfaceScene();
  }

  window.openSurfaceView = openSurfaceView;
  window.closeSurfaceView = closeSurfaceView;
})();
