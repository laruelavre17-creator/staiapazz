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
      window.innerWidth < 700 ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

    const createFlake = (randomY = true): Flake => {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -8,
        radius: 0.55 + depth * 2.7,
        speed: 22 + depth * 72,
        drift: 5 + depth * 23,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.2 + depth * 0.56,
        depth,
      };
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
      const previousWidth = width;
      const previousHeight = height;
      width = Math.max(window.innerWidth, 1);
      height = Math.max(window.innerHeight, 1);

      const pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const baseCount = width < 700 ? 40 : 88;
      const flakeCount = lowPower ? Math.round(baseCount * 0.58) : baseCount;
      const sparkleCount = lowPower ? 5 : 10;

      if (flakes.length === 0) {
        flakes = Array.from({ length: flakeCount }, () => createFlake());
      } else {
        for (const flake of flakes) {
          flake.x = (flake.x / previousWidth) * width;
          flake.y = (flake.y / previousHeight) * height;
        }
        flakes.length = Math.min(flakes.length, flakeCount);
        while (flakes.length < flakeCount) flakes.push(createFlake());
      }

      if (sparkles.length === 0) {
        sparkles = Array.from({ length: sparkleCount }, createSparkle);
      } else {
        for (const sparkle of sparkles) {
          sparkle.x = (sparkle.x / previousWidth) * width;
          sparkle.y = (sparkle.y / previousHeight) * height;
        }
        sparkles.length = Math.min(sparkles.length, sparkleCount);
        while (sparkles.length < sparkleCount) sparkles.push(createSparkle());
      }
    };

    const animate = (now: number) => {
      if (document.hidden) {
        frameId = null;
        return;
      }

      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      context.clearRect(0, 0, width, height);

      const wind = Math.sin(now * 0.00016) * 7 + Math.sin(now * 0.00007) * 3;
      for (const flake of flakes) {
        flake.phase += delta * (0.8 + flake.depth * 1.1);
        flake.y += flake.speed * delta;
        flake.x += (wind * flake.depth * 0.45 + Math.sin(flake.phase) * flake.drift) * delta;

        if (flake.y > height + 12) Object.assign(flake, createFlake(false));
        if (flake.x < -12) flake.x = width + 8;
        if (flake.x > width + 12) flake.x = -8;

        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(238, 248, 255, ${flake.opacity})`;
        context.shadowColor = lowPower ? "transparent" : "rgba(220, 238, 255, 0.72)";
        context.shadowBlur = !lowPower && flake.depth > 0.78 ? flake.radius * 1.6 : 0;
        context.fill();
      }

      context.shadowBlur = 0;
      for (const sparkle of sparkles) {
        sparkle.phase += delta * sparkle.speed;
        const opacity = Math.max(0, Math.sin(sparkle.phase)) * sparkle.opacity;
        if (opacity < 0.025) continue;

        context.globalAlpha = opacity;
        context.fillStyle = "rgba(220, 238, 255, 1)";
        context.fillRect(
          sparkle.x - sparkle.radius * 1.8,
          sparkle.y - 0.35,
          sparkle.radius * 3.6,
          0.7,
        );
        context.fillRect(
          sparkle.x - 0.35,
          sparkle.y - sparkle.radius * 1.8,
          0.7,
          sparkle.radius * 3.6,
        );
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

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    start();

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="snowfall-canvas" aria-hidden="true" />;
}
