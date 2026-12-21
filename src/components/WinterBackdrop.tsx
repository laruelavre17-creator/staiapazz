import { useEffect, useRef } from "react";

export function WinterBackdrop() {
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const backdrop = backdropRef.current;
    if (!backdrop || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let frameId = 0;
    const moveCamera = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;

      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const x = event.clientX / window.innerWidth - 0.5;
        const y = event.clientY / window.innerHeight - 0.5;
        backdrop.style.setProperty("--camera-x", `${x * -8}px`);
        backdrop.style.setProperty("--camera-y", `${y * -5}px`);
      });
    };
    const resetCamera = () => {
      backdrop.style.setProperty("--camera-x", "0px");
      backdrop.style.setProperty("--camera-y", "0px");
    };

    window.addEventListener("pointermove", moveCamera, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetCamera);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", moveCamera);
      document.documentElement.removeEventListener("pointerleave", resetCamera);
    };
  }, []);

  return (
    <div ref={backdropRef} className="winter-backdrop" aria-hidden="true">
      <picture className="winter-backdrop-image">
        <source
          media="(max-width: 760px)"
          srcSet="/Gemini_Generated_Image_28209e516ffde1ec.jpeg"
        />
        <img
          src="/Gemini_Generated_Image_ac7f4fba11682683.jpeg"
          alt=""
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <div className="winter-haze" />
    </div>
  );
}
