"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as THREE from 'three';

interface GeometricFlowCardProps {
  fullScreen?: boolean;
}

const GeometricFlowCard = ({ fullScreen = false }: GeometricFlowCardProps) => {
  const [isMounted, setIsMounted] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | undefined>(undefined);
  const rendererRef = useRef<THREE.WebGLRenderer | undefined>(undefined);
  const cameraRef = useRef<THREE.OrthographicCamera | undefined>(undefined);
  const particlesRef = useRef<THREE.Points | undefined>(undefined);
  const animationFrameRef = useRef<number | undefined>(undefined);
  const startTimeRef = useRef<number | undefined>(undefined);
  const materialRef = useRef<THREE.ShaderMaterial | undefined>(undefined);
  const resizeObserverRef = useRef<ResizeObserver | undefined>(undefined);
  const initialPatternRef = useRef<number>(fullScreen ? Math.floor(Math.random() * 6) : 0);

  useEffect(() => {
    setIsMounted(true);
    setIsVisible(true);
  }, []);

  // Configuración para halftone grid - optimized for performance
  const config = useMemo(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    // Reducir partículas en mobile para mejor rendimiento: 30x30 = 900 en mobile vs 60x60 = 3600 en desktop
    // Card: pocas celdas grandes. La trama llena el canvas de borde a borde,
    // así el bloque cae exacto sobre las columnas del layout.
    // Desktop (lg+): banda 2:1 de 32×16 celdas sobre las columnas Contact + En/Es.
    // Debajo de lg: cuadrado de 16×16 a ancho completo.
    const isWide = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const COLS = fullScreen ? (isMobile ? 30 : 60) : isWide ? 32 : 16;
    const ROWS = fullScreen ? COLS : 16;
    const PARTICLE_COUNT = COLS * ROWS;

    return {
      COLS,
      ROWS,
      ASPECT: COLS / ROWS,
      PARTICLE_COUNT,
      // Intensidad de la cruz por celda: 0 = "+" fino, 1 = celda llena (se funden en manchas)
      MIN_SIZE: 0,
      MAX_SIZE: 1,
      isMobile,
    };
  }, [fullScreen]);

  // Inicializar Three.js para halftone dots
  const initThreeJS = useCallback(() => {
    if (!containerRef.current || sceneRef.current) return;

    try {
      const { COLS, ROWS, PARTICLE_COUNT } = config;

      // Scene
      const scene = new THREE.Scene();
      scene.background = null;

      // Camera ortográfica para vista 2D perfecta como tu original
      const camera = new THREE.OrthographicCamera(
        -COLS / 2, COLS / 2, ROWS / 2, -ROWS / 2, 0.1, 1000
      );
      camera.position.set(0, 0, 10);

      // Renderer
      const renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "high-performance"
      });
      const updateRendererSize = () => {
        if (!containerRef.current || !renderer) return;
        const rect = containerRef.current.getBoundingClientRect();
        const width = rect.width || 320;
        const height = width / config.ASPECT;
        // Limitar pixelRatio en móvil para mejor rendimiento
        const isMobile = window.innerWidth < 768;
        const dpr = isMobile ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height);
        // Tamaño de celda en píxeles de dispositivo: los puntos escalan con el canvas
        if (materialRef.current) {
          materialRef.current.uniforms.cellPx.value = (width * dpr) / config.COLS;
        }
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
      };

      renderer.domElement.style.display = 'block';
      containerRef.current.appendChild(renderer.domElement);

      // Crear grid de puntos halftone
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(PARTICLE_COUNT * 3);
      const sizes = new Float32Array(PARTICLE_COUNT);
      const originalPositions = new Float32Array(PARTICLE_COUNT * 2);

      // Configurar grid exactamente como tu original
      let index = 0;
      // Centros de celda sobre todo el frustum (en unidades de celda): sin margen interno
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const x = col + 0.5 - COLS / 2;
          const y = row + 0.5 - ROWS / 2;

          positions[index * 3] = x;
          positions[index * 3 + 1] = y;
          positions[index * 3 + 2] = 0;

          // Coordenadas del patrón normalizadas al lado largo: círculos redondos en la banda
          const span = Math.max(COLS, ROWS);
          originalPositions[index * 2] = 0.5 + (col + 0.5 - COLS / 2) / span;
          originalPositions[index * 2 + 1] = 0.5 + (row + 0.5 - ROWS / 2) / span;

          sizes[index] = config.MIN_SIZE;
          index++;
        }
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

      // Material shader para puntos halftone perfectos
      const material = new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          cellPx: { value: 1 },
        },
        vertexShader: `
          attribute float size;
          uniform float cellPx;
          varying float vT;
          varying float vPx;

          // El quad cubre un poco más que la celda para que las cruces llenas se toquen
          const float QUAD = 1.06;

          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = cellPx * QUAD;
            vT = size;
            vPx = cellPx;
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          precision highp float;
          varying float vT;
          varying float vPx;

          const float QUAD = 1.06;

          void main() {
            // Coordenadas en unidades de celda, centradas
            vec2 p = abs(gl_PointCoord - vec2(0.5)) * QUAD;
            float t = clamp(vT, 0.0, 1.0);

            // "+" : brazos que se alargan y engrosan hasta llenar la celda
            float armLen = mix(0.22, 0.53, t);
            float armHalf = mix(0.035, 0.53, t * t);

            float dH = max(p.x - armLen, p.y - armHalf);
            float dV = max(p.y - armLen, p.x - armHalf);
            float d = min(dH, dV);

            // ~1px de antialias
            float aa = 1.0 / vPx;
            float alpha = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, d);
            if (alpha <= 0.0) discard;
            gl_FragColor = vec4(0.2, 0.2, 0.2, alpha);
          }
        `,
        transparent: true
      });

      const particles = new THREE.Points(geometry, material);
      scene.add(particles);

      // Referencias
      sceneRef.current = scene;
      rendererRef.current = renderer;
      cameraRef.current = camera;
      particlesRef.current = particles;
      materialRef.current = material;
      particles.userData = { originalPositions };

      updateRendererSize();

      // ResizeObserver para actualizar el tamaño cuando cambie el contenedor
      resizeObserverRef.current = new ResizeObserver(() => {
        updateRendererSize();
      });
      resizeObserverRef.current.observe(containerRef.current);
    } catch (error) {
      console.error('Three.js initialization failed:', error);
    }
  }, [config]);

  // Tus patrones originales exactos
  const getCurrentPattern = useCallback((x: number, y: number, type: number, time: number, timeOffset = 0) => {
    const adjustedTime = time + timeOffset;
    const centerX = 0.5;
    const centerY = 0.5;

    switch (type) {
      case 0: {
        const angle = Math.atan2(y - centerY, x - centerX);
        const distance = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
        const spiral = Math.sin(angle * 4 + distance * 20 - adjustedTime * 2);
        const radialWave = Math.sin(distance * 15 - adjustedTime * 1.5);
        return (spiral + radialWave) * 0.5;
      }
      case 1: {
        const wave1 = Math.sin(y * 12 + adjustedTime * 1.5);
        const wave2 = Math.sin(y * 8 + x * 4 + adjustedTime * 1.2);
        const wave3 = Math.sin(y * 15 + x * 2 - adjustedTime * 2);
        return (wave1 + wave2 * 0.7 + wave3 * 0.5) / 2.2;
      }
      case 2: {
        const curve = Math.sin(x * 10 + adjustedTime * 1.5);
        const flow = Math.sin((y + curve * 0.2) * 12 - adjustedTime * 1.8);
        const secondary = Math.cos(x * 6 + y * 3 + adjustedTime);
        return (flow + secondary * 0.6) / 1.6;
      }
      case 3: {
        const distance = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
        const circles = Math.sin(distance * 25 - adjustedTime * 2);
        const wobble = Math.sin(distance * 10 + adjustedTime * 1.2) * 0.3;
        return circles + wobble;
      }
      case 4: {
        const diag1 = Math.sin((x + y) * 12 - adjustedTime * 1.5);
        const diag2 = Math.sin((x - y) * 10 + adjustedTime * 1.3);
        const grid = Math.sin(x * 15) * Math.sin(y * 15) * 0.3;
        return (diag1 + diag2) * 0.5 + grid;
      }
      case 5: {
        const wave1 = Math.sin(x * 8 + adjustedTime * 1.2);
        const wave2 = Math.sin(y * 10 - adjustedTime * 1.5);
        const wave3 = Math.sin((x + y) * 6 + adjustedTime);
        const wave4 = Math.sin((x - y) * 7 - adjustedTime * 1.3);
        return (wave1 + wave2 + wave3 * 0.7 + wave4 * 0.7) / 3.4;
      }
      default:
        return 0;
    }
  }, []);

  // Actualizar patrones halftone
  const updateHalftonePattern = useCallback((time: number, patternType: number, transitionProgress: number) => {
    if (!particlesRef.current) return;

    const geometry = particlesRef.current.geometry;
    const sizes = geometry.attributes.size.array as Float32Array;
    const originalPositions = particlesRef.current.userData.originalPositions as Float32Array;
    const { MIN_SIZE, MAX_SIZE } = config;

    let index = 0;
    for (let row = 0; row < config.ROWS; row++) {
      for (let col = 0; col < config.COLS; col++) {
        const x = originalPositions[index * 2];
        const y = originalPositions[index * 2 + 1];

        let influence: number;

        if (transitionProgress > 0) {
          const nextPattern = (patternType + 1) % 6;
          const currentInfluence = getCurrentPattern(x, y, patternType, time, -transitionProgress * 0.2);
          const nextInfluence = getCurrentPattern(x, y, nextPattern, time, (1 - transitionProgress) * 0.2);
          influence = currentInfluence * (1 - transitionProgress) + nextInfluence * transitionProgress;
        } else {
          influence = getCurrentPattern(x, y, patternType, time);
        }

        // Convertir a tamaño como tu original
        let size = MIN_SIZE + (influence * 0.5 + 0.5) * (MAX_SIZE - MIN_SIZE);
        size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, size));
        
        sizes[index] = size;
        index++;
      }
    }

    geometry.attributes.size.needsUpdate = true;
  }, [config, getCurrentPattern]);


  // Intersection Observer para performance
  useEffect(() => {
    if (!containerRef.current) return;
    
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.1 }
    );
    
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Inicializar y manejar la animación
  useEffect(() => {
    if (!isMounted || !isVisible) return;

    // Copiar ref al inicio para usar en cleanup
    const container = containerRef.current;

    // Usar requestIdleCallback para inicializar cuando el navegador esté libre
    const initWhenIdle = () => {
      if ('requestIdleCallback' in window) {
        requestIdleCallback(() => {
          initThreeJS();
          startAnimation();
        }, { timeout: 2000 });
      } else {
        // Fallback para navegadores sin requestIdleCallback
        setTimeout(() => {
          initThreeJS();
          startAnimation();
        }, 100);
      }
    };

    const startAnimation = () => {
      let lastFrameTime = 0;
      const targetFPS = 30; // Reducir a 30 FPS para mejor rendimiento
      const frameInterval = 1000 / targetFPS;
      
      const animateLoop = (currentTime: number) => {
        if (!sceneRef.current || !rendererRef.current || !cameraRef.current || !isVisible) return;

        // Throttle a 30 FPS para reducir carga en móvil
        const elapsed = currentTime - lastFrameTime;
        if (elapsed < frameInterval) {
          animationFrameRef.current = requestAnimationFrame(animateLoop);
          return;
        }
        lastFrameTime = currentTime - (elapsed % frameInterval);

        if (!startTimeRef.current) startTimeRef.current = currentTime;
        const deltaTime = (currentTime - startTimeRef.current) / 1000;

        // Sistema de cambio automático de patrones (cada 8 segundos)
        const PATTERN_DURATION = 6; // 6 segundos por patrón
        const TRANSITION_DURATION = 2; // 2 segundos de transición
        const TOTAL_CYCLE = PATTERN_DURATION + TRANSITION_DURATION; // 8 segundos total

        const cyclePosition = deltaTime % TOTAL_CYCLE;
        const currentPatternIndex = (initialPatternRef.current + Math.floor(deltaTime / TOTAL_CYCLE)) % 6;
        
        // Calcular progreso de transición
        let currentTransitionProgress = 0;
        if (cyclePosition > PATTERN_DURATION) {
          const transitionTime = cyclePosition - PATTERN_DURATION;
          currentTransitionProgress = transitionTime / TRANSITION_DURATION;
          currentTransitionProgress = (1 - Math.cos(currentTransitionProgress * Math.PI)) / 2;
        }

        // Actualizar uniforms
        if (materialRef.current) {
          materialRef.current.uniforms.time.value = deltaTime;
        }

        // Actualizar patrones con valores actuales
        updateHalftonePattern(deltaTime, currentPatternIndex, currentTransitionProgress);

        // Render
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        animationFrameRef.current = requestAnimationFrame(animateLoop);
      };

      animationFrameRef.current = requestAnimationFrame(animateLoop);
    };
    
    initWhenIdle();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      // Cleanup ResizeObserver
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = undefined;
      }
      
      // Cleanup Three.js
      if (rendererRef.current) {
        try {
          if (sceneRef.current) sceneRef.current.clear();
          if (particlesRef.current) {
            particlesRef.current.geometry.dispose();
            if (particlesRef.current.material instanceof THREE.Material) {
              particlesRef.current.material.dispose();
            } else if (Array.isArray(particlesRef.current.material)) {
              particlesRef.current.material.forEach(mat => mat.dispose());
            }
          }

          const canvas = rendererRef.current.domElement;
          if (canvas && container && container.contains(canvas)) {
            container.removeChild(canvas);
          }
          
          rendererRef.current.dispose();
        } catch (error) {
          console.warn('Three.js cleanup warning:', error);
        }
        
        rendererRef.current = undefined;
        sceneRef.current = undefined;
        particlesRef.current = undefined;
        materialRef.current = undefined;
      }
    };
  }, [isMounted, isVisible, fullScreen, config, initThreeJS, updateHalftonePattern]);

  if (!isMounted) return null;

  if (fullScreen) {
    return (
      <div className="w-screen h-screen bg-background overflow-hidden m-0 p-0 flex items-center justify-center">
        <div
          ref={containerRef}
          className="m-0 p-0"
          style={{
            boxSizing: 'border-box',
            width: 'max(100vw, 100vh)',
            height: 'max(100vw, 100vh)'
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full aspect-square lg:aspect-[2/1] bg-background overflow-hidden max-w-full box-border">
      <div className="relative w-full h-full flex items-center justify-center box-border">
        <div
          ref={containerRef}
          className="relative w-full h-full max-w-full max-h-full box-border"
          style={{ boxSizing: 'border-box' }}
        />
      </div>
    </div>
  );
};

export default GeometricFlowCard;