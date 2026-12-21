"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Trama de la sección Información: trama de líneas tipo grabado sobre un campo
 * animado (6 patrones que se encadenan), con una lupa sin contorno que sigue al
 * cursor (o al dedo) y deriva sola cuando no hay puntero. Un solo shader por píxel.
 */

const vertexShader = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform vec2 uRes;        // px de dispositivo
  uniform float uTime;
  uniform float uPattern;   // patrón actual (0..5)
  uniform float uMix;       // transición al siguiente (0..1)
  uniform vec2 uMouse;      // uv 0..1
  uniform float uMouseOn;   // 0..1

  const vec3 INK = vec3(0.13);

  float pattern(vec2 p, float type, float t) {
    vec2 c = vec2(0.5);
    float d = length(p - c);
    if (type < 0.5) {
      // Interferencia de dos fuentes
      float d1 = length(p - vec2(0.3, 0.35));
      float d2 = length(p - vec2(0.7, 0.65));
      return (sin(d1 * 18.0 - t * 1.8) + sin(d2 * 18.0 - t * 1.5)) * 0.5;
    } else if (type < 1.5) {
      return (sin(p.y * 12.0 + t * 1.5) + sin(p.y * 8.0 + p.x * 4.0 + t * 1.2) * 0.7
        + sin(p.y * 15.0 + p.x * 2.0 - t * 2.0) * 0.5) / 2.2;
    } else if (type < 2.5) {
      float curve = sin(p.x * 10.0 + t * 1.5);
      float flow = sin((p.y + curve * 0.2) * 12.0 - t * 1.8);
      return (flow + cos(p.x * 6.0 + p.y * 3.0 + t) * 0.6) / 1.6;
    } else if (type < 3.5) {
      return sin(d * 25.0 - t * 2.0) + sin(d * 10.0 + t * 1.2) * 0.3;
    } else if (type < 4.5) {
      return (sin((p.x + p.y) * 12.0 - t * 1.5) + sin((p.x - p.y) * 10.0 + t * 1.3)) * 0.5
        + sin(p.x * 15.0) * sin(p.y * 15.0) * 0.3;
    }
    return (sin(p.x * 8.0 + t * 1.2) + sin(p.y * 10.0 - t * 1.5)
      + sin((p.x + p.y) * 6.0 + t) * 0.7 + sin((p.x - p.y) * 7.0 - t * 1.3) * 0.7) / 3.4;
  }

  // Tono 0..1 (1 = tinta plena)
  float field(vec2 p) {
    float next = mod(uPattern + 1.0, 6.0);
    float a = pattern(p, uPattern, uTime - uMix * 0.2);
    float b = pattern(p, next, uTime + (1.0 - uMix) * 0.2);
    return clamp(mix(a, b, uMix) * 0.5 + 0.5, 0.0, 1.0);
  }

  // Cobertura antialiasada de "dentro si d < 0"
  float cover(float d) {
    float w = fwidth(d);
    return 1.0 - smoothstep(-w, w, d);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uRes;

    // Lupa: bajo el cursor la trama se agranda, sin contorno.
    vec2 dlt = uv - uMouse;
    float k = smoothstep(0.0, 0.26, length(dlt));
    float mag = mix(mix(1.0, 0.38, uMouseOn), 1.0, k);
    vec2 q = uMouse + dlt * mag;

    // Grabado: líneas horizontales que se curvan con el campo;
    // el grosor de cada línea es el tono.
    float lines = 34.0;
    float v = field(q);
    float s = q.y * lines + (v - 0.5) * 0.9 + sin(q.x * 6.2831 + uTime * 0.3) * 0.15;
    float dist = abs(fract(s) - 0.5);           // 0 en el centro de la línea
    float half_ = mix(0.04, 0.5, v * v);        // medio grosor en unidades de período
    float ink = cover(dist - half_);

    gl_FragColor = vec4(INK, clamp(ink, 0.0, 1.0));
  }
`;

const GeometricFlowCard = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isMobile = window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false });
    } catch (error) {
      console.error("Three.js initialization failed:", error);
      return;
    }
    renderer.setPixelRatio(dpr);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uPattern: { value: 0 },
      uMix: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uMouseOn: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true });
    const geometry = new THREE.PlaneGeometry(2, 2);
    scene.add(new THREE.Mesh(geometry, material));

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const size = Math.max(1, Math.round(rect.width));
      renderer.setSize(size, size, false);
      uniforms.uRes.value.set(size * dpr, size * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Lente: sigue al puntero; sin puntero, deriva sola por la trama
    const target = new THREE.Vector2(0.5, 0.5);
    let pointerInside = false;
    let lastPointer = 0;
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      target.set((e.clientX - rect.left) / rect.width, 1 - (e.clientY - rect.top) / rect.height);
      pointerInside = true;
      lastPointer = performance.now();
    };
    const onLeave = () => {
      pointerInside = false;
    };
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerdown", onMove);
    container.addEventListener("pointerleave", onLeave);

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    }, { threshold: 0.05 });
    io.observe(container);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const PATTERN_DURATION = 6;
    const TRANSITION_DURATION = 2;
    const CYCLE = PATTERN_DURATION + TRANSITION_DURATION;
    const frameInterval = 1000 / 30;
    let start = 0;
    let last = 0;
    let raf = 0;

    const draw = (now: number) => {
      if (!start) start = now;
      const t = reduced ? 2 : (now - start) / 1000;
      const cyclePos = t % CYCLE;
      uniforms.uTime.value = t;
      uniforms.uPattern.value = Math.floor(t / CYCLE) % 6;
      const tr = cyclePos > PATTERN_DURATION ? (cyclePos - PATTERN_DURATION) / TRANSITION_DURATION : 0;
      uniforms.uMix.value = (1 - Math.cos(tr * Math.PI)) / 2;

      const idle = !pointerInside || now - lastPointer > 2500;
      if (idle) {
        target.set(0.5 + Math.sin(t * 0.37) * 0.28, 0.5 + Math.sin(t * 0.53 + 1.3) * 0.28);
      }
      uniforms.uMouse.value.lerp(target, 0.12);
      uniforms.uMouseOn.value += (1 - uniforms.uMouseOn.value) * 0.08;

      renderer.render(scene, camera);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < frameInterval) return;
      last = now;
      draw(now);
    };
    draw(performance.now());
    if (!reduced) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerdown", onMove);
      container.removeEventListener("pointerleave", onLeave);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="w-full aspect-square bg-background overflow-hidden">
      <div ref={containerRef} className="relative h-full w-full touch-pan-y" />
    </div>
  );
};

export default GeometricFlowCard;
