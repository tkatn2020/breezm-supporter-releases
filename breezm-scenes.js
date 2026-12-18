/* 브리즘 다운로드 페이지 — 3D 렌즈 씬 (Claude Design 시안)
   Three.js 기반 웹 컴포넌트 <lens-scene>. 드래그로 렌즈를 돌릴 수 있다. */

// 보안 감사 D(2026-12-18): jsdelivr 대신 이 페이지 옆의 사본(npm three@0.160.1, 같은 판)을 쓴다 — 설치 버튼이 있는 페이지라 바깥 스크립트를 들이지 않는다
import * as THREE from "./vendor/three.module.js";

const lerp = (a, b, t) => a + (b - a) * t;

function blob(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function envTex(paint) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  paint(c.getContext("2d"), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class SceneEl extends HTMLElement {
  static get observedAttributes() {
    return ["speed", "wireframe"];
  }

  connectedCallback() {
    if (this._booted) return;
    this._booted = true;
    this.style.display = "block";
    this.style.position = "absolute";
    this.style.inset = "0";
    this.style.width = "100%";
    this.style.height = "100%";
    this.style.touchAction = "pan-y";
    this.style.cursor = "grab";

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const cv = this.renderer.domElement;
    cv.style.display = "block";
    cv.style.position = "absolute";
    cv.style.inset = "0";
    cv.style.width = "100%";
    cv.style.height = "100%";
    this.appendChild(cv);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.ptr = { x: 0, y: 0 };
    this.p = { x: 0, y: 0 };
    this.drag = { on: false, x: 0, y: 0, vx: 0, vy: 0 };
    this.spinY = 0;
    this.spinX = 0;
    this.t = 0;
    this.speed = 1;
    this.visible = true;
    this.clock = new THREE.Clock();

    this.build();
    this.applyAttrs();

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this);
    this._io = new IntersectionObserver(
      (e) => {
        this.visible = e[0].isIntersecting;
      },
      { threshold: 0.01 }
    );
    this._io.observe(this);

    this.addEventListener("pointermove", (e) => {
      const r = this.getBoundingClientRect();
      this.ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.ptr.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (this.drag.on) {
        this.drag.vx += (e.clientX - this.drag.x) * 0.0035;
        this.drag.vy += (e.clientY - this.drag.y) * 0.0025;
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
      }
    });
    this.addEventListener("pointerdown", (e) => {
      this.drag.on = true;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.style.cursor = "grabbing";
      try {
        this.setPointerCapture(e.pointerId);
      } catch (_) {
        /* noop */
      }
    });
    const off = () => {
      this.drag.on = false;
      this.style.cursor = "grab";
    };
    this.addEventListener("pointerup", off);
    this.addEventListener("pointercancel", off);
    this.addEventListener("pointerleave", () => {
      off();
      this.ptr.x = 0;
      this.ptr.y = 0;
    });

    this.resize();
    const tick = () => {
      this._raf = requestAnimationFrame(tick);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      if (!this.visible || document.hidden) return;
      this.t += dt;
      this.p.x = lerp(this.p.x, this.ptr.x, 0.08);
      this.p.y = lerp(this.p.y, this.ptr.y, 0.08);
      this.spinY += this.speed * 0.18 * dt + this.drag.vx;
      this.spinX += this.drag.vy;
      this.drag.vx *= 0.9;
      this.drag.vy *= 0.9;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  attributeChangedCallback() {
    if (this._booted) this.applyAttrs();
  }

  applyAttrs() {
    const s = parseFloat(this.getAttribute("speed"));
    this.speed = Number.isFinite(s) ? s : 1;
    const w = this.getAttribute("wireframe");
    const wire = w !== null && w !== "false" && w !== "";
    this.scene.traverse((o) => {
      if (o.material && "wireframe" in o.material) o.material.wireframe = wire;
    });
  }

  resize() {
    const w = this.clientWidth || 1;
    const h = this.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  disconnectedCallback() {
    cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    if (this.renderer) this.renderer.dispose();
    this._booted = false;
  }

  build() {}
  update() {}
}

/* 유리 렌즈 씬 */
class LensScene extends SceneEl {
  build() {
    this.camera.position.set(0, 0, 7.0);
    this.scene.environment = envTex((ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#8fb4ff");
      g.addColorStop(0.45, "#1b3a86");
      g.addColorStop(1, "#050a18");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      blob(ctx, w * 0.24, h * 0.28, 150, "rgba(255,255,255,0.95)");
      blob(ctx, w * 0.78, h * 0.42, 120, "rgba(90,140,255,0.9)");
      blob(ctx, w * 0.52, h * 0.86, 110, "rgba(255,255,255,0.35)");
    });

    const g = new THREE.Group();
    this.obj = g;
    this.scene.add(g);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(1.32, 72, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0xdce8ff,
        transmission: 1,
        thickness: 1.4,
        roughness: 0.06,
        ior: 1.5,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.4,
      })
    );
    lens.scale.set(1, 1, 0.26);
    g.add(lens);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.33, 0.055, 24, 140),
      new THREE.MeshStandardMaterial({
        color: 0x3366ff,
        metalness: 0.95,
        roughness: 0.22,
        envMapIntensity: 1.2,
      })
    );
    g.add(rim);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.92, 0.006, 8, 180),
      new THREE.MeshBasicMaterial({
        color: 0x7ea2ff,
        transparent: true,
        opacity: 0.8,
      })
    );
    halo.rotation.x = 0.5;
    g.add(halo);
    this.halo = halo;

    this.dots = [];
    const dm = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x2b53c9,
      metalness: 0.6,
      roughness: 0.3,
    });
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 20), dm);
      g.add(d);
      this.dots.push(d);
    }

    this.scene.add(new THREE.AmbientLight(0xbcd0ff, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(-3, 3.4, 4);
    this.scene.add(key);
    const fill = new THREE.PointLight(0x3366ff, 26, 12);
    fill.position.set(3.2, -1.6, 2.4);
    this.scene.add(fill);
  }

  update() {
    const o = this.obj;
    o.rotation.y = this.spinY + this.p.x * 0.5;
    o.rotation.x =
      this.spinX + -this.p.y * 0.38 + Math.sin(this.t * 0.5) * 0.05;
    o.position.y = Math.sin(this.t * 0.7) * 0.06;
    this.halo.rotation.z = this.t * 0.25;
    this.dots.forEach((d, i) => {
      const a = this.t * (0.5 + i * 0.16) + i * 2.1;
      d.position.set(
        Math.cos(a) * 1.85,
        Math.sin(a * 1.3) * 0.85,
        Math.sin(a) * 1.85
      );
    });
  }
}

if (!customElements.get("lens-scene")) customElements.define("lens-scene", LensScene);
