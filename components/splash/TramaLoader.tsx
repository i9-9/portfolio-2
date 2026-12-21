"use client";

import { useEffect, useRef } from "react";
import { useIsPresent } from "framer-motion";
import { cn } from "@/lib/utils";
import { tramaPatternGlsl } from "@/lib/trama/pattern";

/** Líneas a lo alto de la pantalla. Mantener igual que `.splash-trama` en globals.css. */
const LINE_COUNT = 40;
/** Tope de píxeles por cuadro (4K) para no ahogar la GPU en pantallas enormes. */
const MAX_PIXELS = 3840 * 2160;

const vertexShader = /* glsl */ `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

/**
 * La trama de Información a pantalla completa. Arranca como líneas rectas y finas
 * (uInk = 0) y se entinta hasta el grabado completo (uInk = 1).
 */
const fragmentShader = /* glsl */ `#extension GL_OES_standard_derivatives : enable
  precision highp float;

  uniform vec2 uRes;    // px de dispositivo
  uniform float uTime;
  uniform float uInk;   // 0..1
  uniform vec2 uLens;   // misma unidad que p

  const vec3 INK = vec3(0.13);

  ${tramaPatternGlsl}

  void main() {
    // La unidad es el alto de pantalla, así la trama no se estira.
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y + 0.5;

    vec2 dlt = p - uLens;
    float k = smoothstep(0.0, 0.3, length(dlt));
    vec2 q = uLens + dlt * mix(1.0, mix(0.38, 1.0, k), uInk);

    float v = clamp(pattern(q, 0.0, uTime) * 0.5 + 0.5, 0.0, 1.0);
    float bend = (v - 0.5) * 0.9 + sin(q.x * 6.2831 + uTime * 0.3) * 0.15;
    float s = q.y * ${LINE_COUNT}.0 + bend * uInk;
    float dist = abs(fract(s) - 0.5);
    float halfWidth = mix(0.04, mix(0.04, 0.54, v * v), uInk);

    // Borde de un píxel, medido sobre s (continua) para no dejar costuras entre líneas.
    float px = max(fwidth(s), 1e-5);
    float ink = clamp((halfWidth - dist) / px + 0.5, 0.0, 1.0);

    gl_FragColor = vec4(INK * ink, ink);
  }
`;

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("Trama loader shader failed:", gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}

/** WebGL directo, sin three.js: el loader no puede esperar a que baje una librería. */
export function TramaLoader() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();
  const presentRef = useRef(isPresent);

  useEffect(() => {
    presentRef.current = isPresent;
  }, [isPresent]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 block h-full w-full";
    const gl = canvas.getContext("webgl", { antialias: false, depth: false });
    // Sin WebGL quedan las líneas finas de CSS.
    if (!gl || !gl.getExtension("OES_standard_derivatives")) return;
    const program = createProgram(gl);
    if (!program) return;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uInk = gl.getUniformLocation(program, "uInk");
    const uLens = gl.getUniformLocation(program, "uLens");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lens = { x: 0.5, y: 0.5 };
    let pointer: { x: number; y: number } | null = null;
    let ink = reduced ? 1 : 0;
    let start = 0;
    let last = 0;
    let raf = 0;

    const draw = (now: number) => {
      if (!start) start = last = now;
      const t = reduced ? 2 : (now - start) / 1000;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (!reduced) {
        // Al salir, la tinta se retira y vuelven las líneas finas.
        ink += ((presentRef.current ? 1 : 0) - ink) * (1 - Math.exp(-dt * 6));
      }
      const halfWidth = canvas.width / canvas.height / 2;
      const target = pointer ?? {
        x: 0.5 + Math.sin(t * 0.7) * halfWidth * 0.55,
        y: 0.5 + Math.sin(t * 0.9 + 1.3) * 0.22,
      };
      const follow = reduced ? 1 : 1 - Math.exp(-dt * 5);
      lens.x += (target.x - lens.x) * follow;
      lens.y += (target.y - lens.y) * follow;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uInk, ink);
      gl.uniform2f(uLens, lens.x, lens.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      if (!width || !height) return;
      // Resolución nativa de la pantalla: un píxel del canvas por píxel físico.
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        Math.sqrt(MAX_PIXELS / (width * height)),
      );
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      draw(performance.now());
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    container.appendChild(canvas);
    container.classList.remove("splash-trama");

    const onMove = (e: PointerEvent) => {
      const { left, top, width, height } = container.getBoundingClientRect();
      pointer = {
        x: (e.clientX - left - width / 2) / height + 0.5,
        y: 1 - (e.clientY - top) / height,
      };
    };
    const loop = (now: number) => {
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    if (!reduced) {
      window.addEventListener("pointermove", onMove);
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.remove();
      container.classList.add("splash-trama");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <div ref={containerRef} className="splash-trama absolute inset-0 overflow-hidden" aria-hidden />;
}

export function TramaLoaderScreen({
  className,
  zClassName = "z-[10000]",
}: {
  className?: string;
  zClassName?: string;
}) {
  return (
    <div
      className={cn(
        "fixed inset-0 min-h-dvh bg-background select-none",
        zClassName,
        className,
      )}
      role="status"
      aria-label="Loading"
    >
      <TramaLoader />
    </div>
  );
}
