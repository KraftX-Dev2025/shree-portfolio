/* 3D hero: a dark "void" floor with glowing shapes drifting toward the camera.
   Ported from the vanilla Three.js void scene built for the Violate site, recoloured to this site's palette.
   Loaded lazily by app.js (dynamic import) only on desktop, with motion allowed and WebGL available.
   The 2D placeholder reel in app.js stays underneath as the fallback. */
import * as THREE from "https://unpkg.com/three@0.170.0/build/three.module.js";

const INK = 0x07080c;
// Site palette: diamond (accent), spark (warm), plus the scene colours used in the story illustrations.
const SHAPES = [
  { color: 0x9b8cff, shape: "knot",   x: 3.4 },
  { color: 0xffb547, shape: "ico",    x: 2.5 },
  { color: 0x3aa37a, shape: "sphere", x: 4.2 },
  { color: 0xe85d5d, shape: "torus",  x: 2.8 },
  { color: 0xeeeae2, shape: "octa",   x: 3.8 },
  { color: 0x9b8cff, shape: "cube",   x: 2.6 }
];
const SPACING = 15, SPAN = SHAPES.length * SPACING, NEAR = 7.6; // shapes loop through z in [NEAR - SPAN, NEAR]

const glowTexture = (color, a0, mid, a1) => {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const ctx = c.getContext("2d"), col = new THREE.Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0, `rgba(${rgb},${a0})`); g.addColorStop(mid, `rgba(${rgb},${a1})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
};

const geometry = (shape) => {
  switch (shape) {
    case "knot": return new THREE.TorusKnotGeometry(0.7, 0.22, 128, 16);
    case "ico": return new THREE.IcosahedronGeometry(0.9, 0);
    case "sphere": return new THREE.SphereGeometry(0.85, 48, 48);
    case "torus": return new THREE.TorusGeometry(0.7, 0.24, 24, 64);
    case "octa": return new THREE.OctahedronGeometry(0.95, 0);
    default: return new THREE.BoxGeometry(1.1, 1.1, 1.1);
  }
};

/** Mounts the scene into `host` (the .hero header). Throws if WebGL can't start; calls onLost if the context dies later. */
export function mount(host, { onLost } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "hero3d"; canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.Fog(INK, 14, 80);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: 0x0b0c12, roughness: 0.92, metalness: 0.1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
  const grid = new THREE.GridHelper(240, 120, 0x3a3d55, 0x1a1c28); // 2-unit cells, so moving it by z % 2 loops seamlessly
  grid.material.transparent = true; grid.material.opacity = 0.6; grid.material.depthWrite = false; scene.add(grid);

  scene.add(new THREE.AmbientLight(0xffffff, 0.06));
  const rim1 = new THREE.DirectionalLight(0x9b8cff, 0.35); rim1.position.set(6, 4, 3); scene.add(rim1);
  const rim2 = new THREE.DirectionalLight(0xffb547, 0.2); rim2.position.set(-6, 4, -3); scene.add(rim2);

  const items = SHAPES.map((p, i) => {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(geometry(p.shape), new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 1.1, metalness: 0.5, roughness: 0.35 }));
    mesh.position.y = 1.7; group.add(mesh);
    const light = new THREE.PointLight(p.color, 1.6, 8); light.position.y = 1.7; group.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(p.color, 0.8, 0.5, 0.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(5.2, 5.2, 1); glow.position.set(0, 1.7, 0.01); group.add(glow);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({ map: glowTexture(p.color, 0.45, 0.6, 0.07), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.002; group.add(disc);
    group.position.x = p.x; scene.add(group);
    return { group, mesh, z0: NEAR - (i + 1) * SPACING };
  });

  // Input: mouse parallax, and page scroll pushes the camera deeper into the void.
  let mx = 0, my = 0, scroll = 0, smooth = 0;
  const onMove = (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; };
  const onScroll = () => { scroll = Math.min(scrollY, host.offsetHeight); };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  // Only render while the hero is on screen and the tab is visible.
  let onScreen = true, raf = 0, last = 0, t = 0;
  const loop = (now) => {
    raf = 0; if (!onScreen || document.hidden) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now; t += dt;
    smooth += (scroll * 0.03 - smooth) * 0.08;
    const travel = t * 1.4 + smooth; // world units the camera has "moved" forward
    camera.position.set(mx * 0.8, 1.7 - my * 0.3, 8);
    camera.lookAt(0.8 + mx * 0.4, 1.6, 3);
    grid.position.z = travel % 2;
    items.forEach(({ group, mesh, z0 }, i) => {
      group.position.z = NEAR - SPAN + ((((z0 + travel) - (NEAR - SPAN)) % SPAN) + SPAN) % SPAN;
      mesh.rotation.y = t * 0.3 + i; mesh.rotation.x = t * 0.18 + i * 0.4;
      mesh.position.y = 1.7 + Math.sin(t + i) * 0.13;
    });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && onScreen && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; kick(); });
  io.observe(host);
  document.addEventListener("visibilitychange", kick);

  const destroy = () => {
    if (raf) cancelAnimationFrame(raf); raf = 0; onScreen = false;
    io.disconnect(); ro.disconnect();
    removeEventListener("pointermove", onMove); removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", kick);
    scene.traverse((o) => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } });
    renderer.dispose(); canvas.remove();
  };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); destroy(); onLost?.(); });

  // Draw one frame before showing, so the fade-in never reveals an empty canvas.
  loop(performance.now());
  host.querySelector(".shade").before(canvas);
  requestAnimationFrame(() => canvas.classList.add("on"));
  return { destroy };
}
