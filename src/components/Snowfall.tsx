import { useEffect, useRef } from "react";

type Flake = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  phase: number;
  opacity: number;
  depth: number;
};

type Sparkle = {
  x: number;
  y: number;
  phase: number;
  speed: number;
  radius: number;
  opacity: number;
};

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;

    let width = Math.max(window.innerWidth, 1);
    let height = Math.max(window.innerHeight, 1);
    let frameId: number | null = null;
    let lastTime = performance.now();
    let flakes: Flake[] = [];
    let sparkles: Sparkle[] = [];

    const lowPower =
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

    // Mutazione in-place: evita allocazioni ad ogni respawn
    const initFlake = (flake: Flake, randomY: boolean): void => {
      const depth = Math.random();
      flake.x = Math.random() * width;
      flake.y = randomY ? Math.random() * height : -8;
      flake.radius = 0.55 + depth * 2.7;
      flake.speed = 22 + depth * 72;
      flake.drift = 5 + depth * 23;
      flake.phase = Math.random() * Math.PI * 2;
      flake.opacity = 0.2 + depth * 0.56;
      flake.depth = depth;
    };

    const createFlake = (randomY = true): Flake => {
      const flake: Flake = {
        x: 0, y: 0, radius: 0, speed: 0, drift: 0, phase: 0, opacity: 0, depth: 0,
      };
      initFlake(flake, randomY);
      return flake;
    };

    const createSparkle = (): Sparkle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      phase: Math.random() * Math.PI * 2,
      speed: 0.35 + Math.random() * 0.7,
      radius: 0.6 + Math.random() * 1.1,
      opacity: 0.15 + Math.random() * 0.3,
    });

    const resize = () => {
      const nextWidth = Math.max(window.innerWidth, 1);
      const nextHeight = Math.max(window.innerHeight, 1);
      // Evita riallocazione buffer canvas se dimensioni invariate
      if (nextWidth === width && nextHeight === height) return;

      const previousWidth = width;
      const previousHeight = height;
      width = nextWidth;
      height = nextHeight;

      const pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const baseCount = width < 700 ? 40 : 88;
      const flakeCount = lowPower ? Math.round(baseCount * 0.58) : baseCount;
      const sparkleCount = lowPower ? 5 : 10;

      const scaleX = width / previousWidth;
      const scaleY = height / previousHeight;

      if (flakes.length === 0) {
        flakes = Array.from({ length: flakeCount }, () => createFlake());
      } else {
        for (const flake of flakes) {
          flake.x *= scaleX;
          flake.y *= scaleY;
        }
        if (flakes.length > flakeCount) {
          flakes.length = flakeCount;
        } else {
          while (flakes.length < flakeCount) flakes.push(createFlake());
        }
      }

      if (sparkles.length === 0) {
        sparkles = Array.from({ length: sparkleCount }, createSparkle);
      } else {
        for (const sparkle of sparkles) {
          sparkle.x *= scaleX;
          sparkle.y *= scaleY;
        }
        if (sparkles.length > sparkleCount) {
          sparkles.length = sparkleCount;
        } else {
          while (sparkles.length < sparkleCount) sparkles.push(createSparkle());
        }
      }
    };

    // Cache stato shadowBlur tra fiocchi consecutivi
    let shadowBlurCache = 0;

    const animate = (now: number) => {
      if (document.hidden) {
        frameId = null;
        return;
      }

      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      context.clearRect(0, 0, width, height);

      const wind = Math.sin(now * 0.00016) * 7 + Math.sin(now * 0.00007) * 3;
      // shadowColor è costante per tutti i fiocchi: impostato una sola volta per frame
      context.shadowColor = "rgba(220, 238, 255, 0.72)";

      for (const flake of flakes) {
        flake.phase += delta * (0.8 + flake.depth * 1.1);
        flake.y += flake.speed * delta;
        flake.x += (wind * flake.depth * 0.45 + Math.sin(flake.phase) * flake.drift) * delta;

        if (flake.y > height + 12) initFlake(flake, false);
        if (flake.x < -12) flake.x = width + 8;
        else if (flake.x > width + 12) flake.x = -8;

        const targetBlur = flake.depth > 0.78 ? flake.radius * 1.6 : 0;
        if (targetBlur !== shadowBlurCache) {
          context.shadowBlur = targetBlur;
          shadowBlurCache = targetBlur;
        }

        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(238, 248, 255, ${flake.opacity})`;
        context.fill();
      }

      if (shadowBlurCache !== 0) {
        context.shadowBlur = 0;
        shadowBlurCache = 0;
      }

      // fillStyle costante per tutte le sparkle: impostato una volta
      context.fillStyle = "rgba(220, 238, 255, 1)";
      for (const sparkle of sparkles) {
        sparkle.phase += delta * sparkle.speed;
        const opacity = Math.max(0, Math.sin(sparkle.phase)) * sparkle.opacity;
        if (opacity < 0.025) continue;

        context.globalAlpha = opacity;
        const r = sparkle.radius;
        context.fillRect(sparkle.x - r * 1.8, sparkle.y - 0.35, r * 3.6, 0.7);
        context.fillRect(sparkle.x - 0.35, sparkle.y - r * 1.8, 0.7, r * 3.6);
      }
      context.globalAlpha = 1;
      frameId = window.requestAnimationFrame(animate);
    };

    const start = () => {
      if (frameId !== null || document.hidden) return;
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(animate);
    };
    const stop = () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = null;
    };
    const handleVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

    // Coalescing resize: max 1 chiamata per frame
    let resizeScheduled = false;
    const scheduleResize = () => {
      if (resizeScheduled) return;
      resizeScheduled = true;
      requestAnimationFrame(() => {
        resize();
        resizeScheduled = false;
      });
    };

    resize();
    window.addEventListener("resize", scheduleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    start();

    return () => {
      stop();
      window.removeEventListener("resize", scheduleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="snowfall-canvas" aria-hidden="true" />;
}