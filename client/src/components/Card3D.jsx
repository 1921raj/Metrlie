import { useRef } from "react";

/**
 * Interactive 3D tilt container with smooth specular glare highlight.
 * Automatically stays flat on reduced-motion preferences.
 */
export function Card3D({
  children,
  className = "",
  maxTilt = 6,
  ...rest
}) {
  const cardRef = useRef(null);

  function handlePointerMove(e) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const rotY = (px - 0.5) * maxTilt * 2;
    const rotX = (0.5 - py) * maxTilt * 2;

    el.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(6px)`;
    el.style.setProperty("--mouse-x", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--mouse-y", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-opacity", "1");
  }

  function handlePointerLeave() {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform =
      "perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)";
    el.style.setProperty("--glare-opacity", "0");
  }

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`card-3d ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
