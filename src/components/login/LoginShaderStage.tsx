"use client";

import React, { useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/config";

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_mouseActive;
uniform sampler2D u_logo;
uniform float u_logoReady;
uniform float u_logoAspect;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * noise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return value;
}

void main() {
  vec2 res = max(u_resolution, vec2(1.0));
  float minDim = min(res.x, res.y);
  vec2 uv = gl_FragCoord.xy / res;
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / minDim;

  vec2 mouseCentered = (u_mouse - 0.5) * (res / minDim);
  float t = u_time;

  // --- Layer 1: Obsidian Liquid-Silk Backdrop (Domain-Warped FBM) ---
  vec2 silkUv = p * 1.75 + vec2(0.0, -t * 0.025);
  vec2 mousePull = (mouseCentered - p) * 0.09 * u_mouseActive;
  vec2 q = vec2(
    fbm(silkUv + mousePull + vec2(t * 0.075, -t * 0.045)),
    fbm(silkUv + vec2(4.2, 1.8) + vec2(-t * 0.055, t * 0.04))
  );
  vec2 r = vec2(
    fbm(silkUv * 1.25 + 2.1 * q + vec2(1.7, 9.2) + t * 0.05),
    fbm(silkUv * 1.25 + 2.1 * q + vec2(8.3, 2.8) - t * 0.045)
  );
  float f = fbm(silkUv + 1.65 * r);

  // Sculpt crisp silk caustic folds in pure monochrome obsidian + faint cobalt edge
  float ridge = pow(clamp(1.0 - abs(f * 2.0 - 1.0), 0.0, 1.0), 3.4);
  float secondaryRidge = pow(clamp(length(r - 0.5) * 1.6, 0.0, 1.0), 2.2);

  vec3 baseObsidian = vec3(0.020, 0.021, 0.028); // #050507
  vec3 graphiteSilk = vec3(0.082, 0.088, 0.112); // cool brushed graphite
  vec3 silverCaustic = vec3(0.28, 0.30, 0.36);   // platinum hairline sheen
  vec3 subtleCobalt = vec3(0.11, 0.24, 0.52);    // restrained brand cobalt

  vec3 col = mix(baseObsidian, graphiteSilk, smoothstep(0.22, 0.85, f));
  col += silverCaustic * ridge * 0.26;
  col += subtleCobalt * secondaryRidge * ridge * 0.22;

  // Cursor spotlight warming the obsidian silk folds
  float mouseDist = length(p - mouseCentered);
  float cursorGlow = exp(-mouseDist * mouseDist * 5.5) * u_mouseActive;
  col += (vec3(0.16, 0.18, 0.24) + subtleCobalt * 0.25) * cursorGlow * (0.35 + ridge * 0.9);

  // Subtle architectural micro-dot matrix illuminated near center & cursor
  vec2 gridCell = fract(gl_FragCoord.xy / 30.0) - 0.5;
  float dotMask = smoothstep(0.065, 0.02, length(gridCell));
  float centerProximity = exp(-dot(p, p) * 2.8) + cursorGlow * 0.9;
  col += vec3(0.32, 0.35, 0.42) * dotMask * centerProximity * 0.14;

  // --- Layer 2: Volumetric Studio Halo & Orbital Watch-Bezel Ring ---
  float isCompact = step(res.y, 440.0);
  float floatY = sin(t * 1.15) * 0.008;
  vec2 logoParallax = -mouseCentered * 0.018 * u_mouseActive;
  vec2 logoCenter = vec2(0.0, floatY) + logoParallax;
  vec2 dp = p - logoCenter;
  float distToCenter = length(dp);

  // Soft studio rim glow directly behind the E emblem
  float halo = exp(-distToCenter * distToCenter * 9.5);
  col += vec3(0.20, 0.22, 0.27) * halo * 0.55;
  col += subtleCobalt * exp(-distToCenter * distToCenter * 4.5) * 0.18;

  // Ultra-crisp subtle orbital hairline ring (luxury chronometer aesthetic)
  float ringRadius = mix(0.285, 0.33, isCompact);
  float ringDist = abs(distToCenter - ringRadius);
  float ringLine = smoothstep(0.0032, 0.0005, ringDist);
  float angle = atan(dp.y, dp.x);
  float orbitArc = pow(0.5 + 0.5 * cos(angle - t * 0.55), 10.0);
  float orbitCounter = pow(0.5 + 0.5 * cos(angle + t * 0.32 + 3.14159), 14.0);
  col += vec3(0.14, 0.15, 0.19) * ringLine * 0.55;
  col += vec3(0.75, 0.80, 0.92) * ringLine * orbitArc * 0.85;
  col += subtleCobalt * 1.6 * ringLine * orbitCounter * 0.65;

  // --- Layer 3: GPU Texture-Lit Brushed-Chrome E Emblem ---
  float logoScale = mix(0.35, 0.40, isCompact);
  vec2 logoLocal = dp / vec2(logoScale * max(u_logoAspect, 0.5), logoScale);
  vec2 logoUv = vec2(logoLocal.x + 0.5, 0.5 - logoLocal.y);
  float inBounds =
    step(0.0, logoUv.x) * step(logoUv.x, 1.0) *
    step(0.0, logoUv.y) * step(logoUv.y, 1.0);

  if (u_logoReady > 0.001 && inBounds > 0.5) {
    vec2 safeUv = clamp(logoUv, 0.002, 0.998);
    vec4 tex = texture2D(u_logo, safeUv);
    float alpha = tex.a * inBounds;

    if (alpha > 0.01) {
      // Procedural micro-bevel normals via 4-tap luminance + alpha gradient
      float eps = 0.0065;
      vec4 tL = texture2D(u_logo, clamp(safeUv - vec2(eps, 0.0), 0.002, 0.998));
      vec4 tR = texture2D(u_logo, clamp(safeUv + vec2(eps, 0.0), 0.002, 0.998));
      vec4 tU = texture2D(u_logo, clamp(safeUv - vec2(0.0, eps), 0.002, 0.998));
      vec4 tD = texture2D(u_logo, clamp(safeUv + vec2(0.0, eps), 0.002, 0.998));

      float lumL = dot(tL.rgb, vec3(0.299, 0.587, 0.114)) * tL.a;
      float lumR = dot(tR.rgb, vec3(0.299, 0.587, 0.114)) * tR.a;
      float lumU = dot(tU.rgb, vec3(0.299, 0.587, 0.114)) * tU.a;
      float lumD = dot(tD.rgb, vec3(0.299, 0.587, 0.114)) * tD.a;

      vec3 normal = normalize(vec3(
        (lumL - lumR) * 2.2 + (tL.a - tR.a) * 1.9,
        (lumD - lumU) * 2.2 + (tD.a - tU.a) * 1.9,
        1.0
      ));

      // Edge bevel mask (highlights the exact crisp silhouette of the E strokes)
      float edgeGrad = clamp(length(vec2(tL.a - tR.a, tD.a - tU.a)) * 2.2, 0.0, 1.0);

      // View vector & Studio Light 1: Interactive cursor light (or gentle idle orbit)
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec2 idleLightPos = vec2(cos(t * 0.45) * 0.35, sin(t * 0.35) * 0.25 + 0.15);
      vec2 lightPos = mix(idleLightPos, mouseCentered, u_mouseActive);
      vec3 L1 = normalize(vec3(lightPos - p, 0.48));
      vec3 H1 = normalize(L1 + V);
      float diff1 = max(dot(normal, L1), 0.0);
      float spec1 = pow(max(dot(normal, H1), 0.0), 34.0);

      // Studio Light 2: Periodic diagonal platinum light sweep gliding across chrome E
      float cycle = mod(t * 0.45, 3.2) - 1.1;
      float diagCoord = logoLocal.x * 0.82 - logoLocal.y * 0.57;
      float sweepBand = exp(-pow((diagCoord - cycle) * 6.5, 2.0));
      float sweepCore = exp(-pow((diagCoord - cycle) * 18.0, 2.0));

      // Combine base brushed-silver texture with dynamic GPU lighting
      vec3 baseChrome = tex.rgb * (0.88 + 0.20 * diff1);
      vec3 studioSpec = vec3(0.95, 0.97, 1.0) * spec1 * 0.55;
      vec3 sweepGlint = vec3(1.0, 1.0, 1.0) * (sweepBand * 0.32 + sweepCore * 0.45);
      vec3 edgeHighlight = mix(vec3(0.78, 0.84, 0.96), vec3(0.45, 0.68, 1.0), 0.22) * edgeGrad * (0.28 + spec1 * 0.6 + sweepBand * 0.5);

      vec3 litLogo = clamp(baseChrome + studioSpec + sweepGlint + edgeHighlight, 0.0, 1.0);
      col = mix(col, litLogo, alpha * u_logoReady);
    }
  }

  // Subtle dark edge vignette + micro-dither to eliminate 8-bit banding
  float vig = smoothstep(1.32, 0.24, length(p));
  col *= mix(0.62, 1.0, vig);
  col += (hash21(gl_FragCoord.xy + fract(t)) - 0.5) * (1.0 / 255.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function LoginShaderStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setFallbackMode(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setFallbackMode(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setFallbackMode(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setFallbackMode(true);
      return;
    }

    gl.useProgram(program);

    // Fullscreen clip-space quad
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uMouseActive = gl.getUniformLocation(program, "u_mouseActive");
    const uLogo = gl.getUniformLocation(program, "u_logo");
    const uLogoReady = gl.getUniformLocation(program, "u_logoReady");
    const uLogoAspect = gl.getUniformLocation(program, "u_logoAspect");

    // Initialize 1x1 transparent placeholder texture immediately to avoid GL warnings
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0])
    );
    gl.uniform1i(uLogo, 0);

    let logoLoaded = false;
    let logoFade = 0;
    let logoAspect = 1.0;
    let disposed = false;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (disposed) return;
      logoAspect = img.naturalWidth > 0 && img.naturalHeight > 0
        ? img.naturalWidth / img.naturalHeight
        : 1.0;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      logoLoaded = true;
      if (prefersReducedMotion) {
        logoFade = 1.0;
        renderFrame(1.4);
      }
    };
    img.onerror = () => {
      if (!disposed) setFallbackMode(true);
    };
    img.src = `${BASE_PATH}/ess-logo.png`;

    // Pointer tracking with smooth spring damping
    let targetMouseX = 0.5;
    let targetMouseY = 0.5;
    let currentMouseX = 0.5;
    let currentMouseY = 0.5;
    let targetMouseActive = 0;
    let currentMouseActive = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetMouseX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      targetMouseY = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
      targetMouseActive = 1;
    };

    const onPointerLeave = () => {
      targetMouseActive = 0;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const renderFrame = (elapsedSec: number) => {
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsedSec);
      gl.uniform2f(uMouse, currentMouseX, currentMouseY);
      gl.uniform1f(uMouseActive, currentMouseActive);
      gl.uniform1f(uLogoReady, logoFade);
      gl.uniform1f(uLogoAspect, logoAspect);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };

    canvas.addEventListener("webglcontextlost", onContextLost);
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (prefersReducedMotion) renderFrame(1.4);
    });
    resizeObserver.observe(container);
    resize();

    let rafId = 0;
    let startTime = performance.now();
    let pausedAt = 0;

    const tick = (now: number) => {
      if (disposed) return;
      const elapsed = (now - startTime) * 0.001;

      // Exponential smoothing for buttery pointer tracking
      currentMouseX += (targetMouseX - currentMouseX) * 0.08;
      currentMouseY += (targetMouseY - currentMouseY) * 0.08;
      currentMouseActive += (targetMouseActive - currentMouseActive) * 0.06;

      if (logoLoaded && logoFade < 1) {
        logoFade = Math.min(1, logoFade + 0.045);
      }

      renderFrame(elapsed);
      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (prefersReducedMotion) return;
      if (document.hidden) {
        pausedAt = performance.now();
        cancelAnimationFrame(rafId);
      } else {
        if (pausedAt > 0) {
          startTime += performance.now() - pausedAt;
          pausedAt = 0;
        }
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    if (prefersReducedMotion) {
      renderFrame(1.4);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[240px] lg:min-h-screen bg-[#050507] overflow-hidden select-none border-b lg:border-b-0 lg:border-r border-zinc-800/80"
    >
      {/* WebGL Shader Canvas or Graceful CSS Fallback */}
      {!fallbackMode ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full block"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_50%,rgba(37,99,235,0.14),rgba(5,5,7,1)_68%)]"
        >
          <div className="relative w-32 h-32 sm:w-44 sm:h-44 flex items-center justify-center">
            <img
              src={`${BASE_PATH}/ess-logo.png`}
              alt=""
              className="w-full h-full object-contain chrome-sheen-fallback"
            />
          </div>
        </div>
      )}
    </div>
  );
}
