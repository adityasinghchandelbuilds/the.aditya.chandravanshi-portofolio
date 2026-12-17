import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

function createMonogramTexture() {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  ctx.clearRect(0, 0, size, size);

  // Subtle glowing circular badge
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 220);
  grad.addColorStop(0, "rgba(34, 211, 238, 0.35)");
  grad.addColorStop(0.55, "rgba(59, 130, 246, 0.16)");
  grad.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 220, 0, Math.PI * 2);
  ctx.fill();

  // Outer crisp ring
  ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp glowing "AS" initials
  ctx.font = "700 170px 'Space Grotesk', Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(34, 211, 238, 0.9)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("AS", 256, 266);

  const texture = new THREE.CanvasTexture(c);
  texture.needsUpdate = true;
  return texture;
}

function initBackgroundScene() {
  const canvas = document.getElementById("three-bg-canvas");
  if (!canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch {
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.z = 16;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Starfield / Particle Nebula
  const particleCount = 480;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const cyan = new THREE.Color(0x22d3ee);
  const blue = new THREE.Color(0x3b82f6);

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 38;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 26;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 22;

    const mixed = cyan.clone().lerp(blue, Math.random());
    colors[i * 3] = mixed.r;
    colors[i * 3 + 1] = mixed.g;
    colors[i * 3 + 2] = mixed.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.09,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // Floating 3D Geometric Objects
  const floaters = [];
  const geoSpecs = [
    {
      geo: new THREE.IcosahedronGeometry(1.35, 0),
      color: 0x22d3ee,
      pos: [-9.5, 4.2, -3.5],
      speed: [0.22, 0.3],
    },
    {
      geo: new THREE.OctahedronGeometry(1.05, 0),
      color: 0x3b82f6,
      pos: [9.2, -3.6, -2.5],
      speed: [0.28, -0.22],
    },
    {
      geo: new THREE.TorusKnotGeometry(0.9, 0.24, 64, 10),
      color: 0x0ea5e9,
      pos: [-8.4, -4.8, -4.2],
      speed: [-0.18, 0.25],
    },
    {
      geo: new THREE.TetrahedronGeometry(1.1, 0),
      color: 0x22d3ee,
      pos: [8.6, 5.2, -5.0],
      speed: [0.2, 0.35],
    },
  ];

  geoSpecs.forEach((spec, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      color: spec.color,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const mesh = new THREE.Mesh(spec.geo, mat);
    mesh.position.set(...spec.pos);
    mesh.userData = {
      baseY: spec.pos[1],
      phase: idx * 1.4,
      speed: spec.speed,
    };
    scene.add(mesh);
    floaters.push(mesh);
  });

  let mouseX = 0;
  let mouseY = 0;

  window.addEventListener(
    "pointermove",
    (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();

  function animate() {
    const elapsed = clock.getElapsedTime();
    const scrollProgress = window.__portfolioScrollProgress || 0;

    if (!prefersReducedMotion) {
      particles.rotation.y = elapsed * 0.025 + scrollProgress * 0.45;
      particles.rotation.x = scrollProgress * 0.22;

      floaters.forEach((mesh) => {
        const { baseY, phase, speed } = mesh.userData;
        mesh.rotation.x += 0.004 * speed[0] * 3;
        mesh.rotation.y += 0.004 * speed[1] * 3;
        mesh.position.y = baseY + Math.sin(elapsed * 0.9 + phase) * 0.45;
      });

      camera.position.x += (mouseX * 0.9 - camera.position.x) * 0.04;
      camera.position.y += (-mouseY * 0.65 - camera.position.y) * 0.04;
      camera.position.z = 16 - scrollProgress * 2.4;
      camera.lookAt(0, 0, 0);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  animate();
}

function initAvatarScene() {
  const stage = document.getElementById("avatar-stage");
  const canvas = document.getElementById("three-avatar-canvas");
  if (!stage || !canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch {
    return;
  }

  stage.classList.add("is-webgl-ready");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
  camera.position.z = 6.2;

  function resizeAvatar() {
    const w = stage.clientWidth || 380;
    const h = stage.clientHeight || 380;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resizeAvatar();

  const ambient = new THREE.AmbientLight(0x94a3b8, 1.2);
  scene.add(ambient);

  const keyLight = new THREE.PointLight(0x22d3ee, 28, 20);
  keyLight.position.set(3.5, 3.2, 4.5);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x3b82f6, 22, 20);
  rimLight.position.set(-3.5, -2.5, 3.5);
  scene.add(rimLight);

  const avatarGroup = new THREE.Group();
  scene.add(avatarGroup);

  // Dark metallic geometric core
  const coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: 0x07142b,
      metalness: 0.8,
      roughness: 0.22,
      transparent: true,
      opacity: 0.85,
    })
  );
  avatarGroup.add(coreMesh);

  // Glowing cyan wireframe shell
  const shellMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.32, 1),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    })
  );
  avatarGroup.add(shellMesh);

  // Glowing orbital rings
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.032, 16, 100),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    })
  );
  ring1.rotation.x = Math.PI * 0.34;
  ring1.rotation.y = Math.PI * 0.16;
  avatarGroup.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.025, 16, 100),
    new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.72,
    })
  );
  ring2.rotation.x = -Math.PI * 0.28;
  ring2.rotation.y = -Math.PI * 0.3;
  avatarGroup.add(ring2);

  const ring3 = new THREE.Mesh(
    new THREE.TorusGeometry(1.48, 0.018, 12, 80),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.5,
    })
  );
  ring3.rotation.y = Math.PI * 0.45;
  avatarGroup.add(ring3);

  // Orbiting geometric satellite nodes
  const nodesGroup = new THREE.Group();
  const nodeGeo = new THREE.OctahedronGeometry(0.11, 0);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, nodeMat);
    node.position.set(
      Math.cos(angle) * 2.05,
      Math.sin(angle * 2) * 0.55,
      Math.sin(angle) * 2.05
    );
    nodesGroup.add(node);
  }
  avatarGroup.add(nodesGroup);

  // Glowing "AS" Monogram Disc in Front
  const monogramMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 1.85),
    new THREE.MeshBasicMaterial({
      map: createMonogramTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  monogramMesh.position.z = 1.42;
  scene.add(monogramMesh);

  let targetRotX = 0;
  let targetRotY = 0;

  stage.addEventListener(
    "pointermove",
    (e) => {
      const rect = stage.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetRotY = nx * 0.6;
      targetRotX = ny * 0.45;
    },
    { passive: true }
  );

  stage.addEventListener("pointerleave", () => {
    targetRotX = 0;
    targetRotY = 0;
  });

  window.addEventListener("resize", resizeAvatar);

  const clock = new THREE.Clock();

  function animateAvatar() {
    const t = clock.getElapsedTime();
    const scrollProgress = window.__portfolioScrollProgress || 0;

    if (!prefersReducedMotion) {
      coreMesh.rotation.y = t * 0.35;
      coreMesh.rotation.x = t * 0.2;
      shellMesh.rotation.y = -t * 0.22;

      ring1.rotation.z = t * 0.45;
      ring2.rotation.z = -t * 0.35;
      ring3.rotation.x = t * 0.4;
      nodesGroup.rotation.y = t * 0.5;

      avatarGroup.rotation.y +=
        (targetRotY + scrollProgress * 1.4 - avatarGroup.rotation.y) * 0.06;
      avatarGroup.rotation.x += (targetRotX - avatarGroup.rotation.x) * 0.06;

      monogramMesh.position.y = Math.sin(t * 1.6) * 0.05;
      monogramMesh.rotation.y = targetRotY * 0.35;
      monogramMesh.rotation.x = -targetRotX * 0.25;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(animateAvatar);
  }

  animateAvatar();
}

initBackgroundScene();
initAvatarScene();
