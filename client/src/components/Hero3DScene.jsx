import { useEffect, useRef } from "react";

/**
 * Interactive 3D projected routing mesh rendered on a crisp HiDPI canvas
 * styled for a bright white SaaS marketing hero.
 */
export function Hero3DScene() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const phi = (1 + Math.sqrt(5)) / 2;
    const rawOuter = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
    ];
    const outerNodes = rawOuter.map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return { x: (x / len) * 1.35, y: (y / len) * 1.35, z: (z / len) * 1.35 };
    });

    const outerEdges = [];
    for (let i = 0; i < outerNodes.length; i++) {
      for (let j = i + 1; j < outerNodes.length; j++) {
        const d = Math.hypot(
          outerNodes[i].x - outerNodes[j].x,
          outerNodes[i].y - outerNodes[j].y,
          outerNodes[i].z - outerNodes[j].z
        );
        if (d < 1.55) outerEdges.push([i, j]);
      }
    }

    const innerNodes = [
      { x: 0.58, y: 0, z: 0 }, { x: -0.58, y: 0, z: 0 },
      { x: 0, y: 0.58, z: 0 }, { x: 0, y: -0.58, z: 0 },
      { x: 0, y: 0, z: 0.58 }, { x: 0, y: 0, z: -0.58 },
    ];
    const innerEdges = [];
    for (let i = 0; i < innerNodes.length; i++) {
      for (let j = i + 1; j < innerNodes.length; j++) {
        const d = Math.hypot(
          innerNodes[i].x - innerNodes[j].x,
          innerNodes[i].y - innerNodes[j].y,
          innerNodes[i].z - innerNodes[j].z
        );
        if (d < 0.95) innerEdges.push([i, j]);
      }
    }

    const packets = Array.from({ length: 18 }, (_, idx) => ({
      angle: (idx / 18) * Math.PI * 2,
      radius: 1.55 + (idx % 3) * 0.22,
      tilt: ((idx % 5) - 2) * 0.35,
      speed: 0.008 + (idx % 4) * 0.003,
      color: idx % 3 === 0 ? "#0284c7" : "#059669",
    }));

    let rotY = 0.5;
    let rotX = 0.32;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let rafId = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function project(pt, rx, ry, cx, cy, scale) {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = pt.x * cosY - pt.z * sinY;
      const z1 = pt.x * sinY + pt.z * cosY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = pt.y * cosX - z1 * sinX;
      const z2 = pt.y * sinX + z1 * cosX;

      const cameraDist = 4.2;
      const factor = cameraDist / (cameraDist - z2);
      return {
        sx: cx + x1 * scale * factor,
        sy: cy + y2 * scale * factor,
        z: z2,
        factor,
      };
    }

    function drawFrame() {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w === 0 || h === 0) return;

      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const scale = Math.min(w, h) * 0.27;

      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, scale * 1.9);
      glow.addColorStop(0, "rgba(16, 185, 129, 0.20)");
      glow.addColorStop(0.55, "rgba(14, 165, 233, 0.10)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const rx = rotX + targetTiltX * 0.35;
      const ry = rotY + targetTiltY * 0.45;

      const projOuter = outerNodes.map((n) => project(n, rx, ry, cx, cy, scale));
      const projInner = innerNodes.map((n) =>
        project(n, -rx * 1.2, -ry * 1.4, cx, cy, scale)
      );

      const sortedOuterEdges = outerEdges
        .map(([a, b]) => ({
          a: projOuter[a],
          b: projOuter[b],
          depth: (projOuter[a].z + projOuter[b].z) / 2,
        }))
        .sort((e1, e2) => e1.depth - e2.depth);

      for (const edge of sortedOuterEdges) {
        const alpha = Math.max(0.16, Math.min(0.48, 0.26 + edge.depth * 0.15));
        ctx.strokeStyle = `rgba(51, 65, 85, ${alpha})`;
        ctx.lineWidth = edge.depth > 0 ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(edge.a.sx, edge.a.sy);
        ctx.lineTo(edge.b.sx, edge.b.sy);
        ctx.stroke();
      }

      for (let i = 0; i < projInner.length; i++) {
        const outerPt = projOuter[(i * 2) % projOuter.length];
        const innerPt = projInner[i];
        ctx.strokeStyle = "rgba(5, 150, 105, 0.28)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(outerPt.sx, outerPt.sy);
        ctx.lineTo(innerPt.sx, innerPt.sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (const [ia, ib] of innerEdges) {
        const a = projInner[ia];
        const b = projInner[ib];
        ctx.strokeStyle = "rgba(5, 150, 105, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }

      const renderPoints = [];
      for (const p of projOuter) {
        renderPoints.push({
          sx: p.sx,
          sy: p.sy,
          z: p.z,
          r: Math.max(2.4, 3.8 * p.factor),
          color: "#475569",
        });
      }
      for (const p of projInner) {
        renderPoints.push({
          sx: p.sx,
          sy: p.sy,
          z: p.z,
          r: Math.max(3.4, 5 * p.factor),
          color: "#059669",
        });
      }
      for (const pkt of packets) {
        const pt3d = {
          x: Math.cos(pkt.angle) * pkt.radius,
          y: Math.sin(pkt.angle) * pkt.radius * Math.sin(pkt.tilt),
          z: Math.sin(pkt.angle) * pkt.radius * Math.cos(pkt.tilt),
        };
        const p = project(pt3d, rx, ry, cx, cy, scale);
        renderPoints.push({
          sx: p.sx,
          sy: p.sy,
          z: p.z,
          r: Math.max(2.2, 3.4 * p.factor),
          color: pkt.color,
        });
        if (!prefersReducedMotion) {
          pkt.angle += pkt.speed;
        }
      }

      renderPoints.sort((a, b) => a.z - b.z);
      for (const pt of renderPoints) {
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.r, 0, Math.PI * 2);
        ctx.fillStyle = pt.color;
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rotY += 0.0055;
        rotX += 0.002;
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    function handlePointerMove(e) {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetTiltY = nx;
      targetTiltX = -ny;
    }

    function handlePointerLeave() {
      targetTiltX = 0;
      targetTiltY = 0;
    }

    resize();
    drawFrame();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerleave", handlePointerLeave);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  return (
    <div className="perspective-1200 relative w-full h-[300px] sm:h-[340px] rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50 to-emerald-50/60 overflow-hidden shadow-xl shadow-slate-200/70">
      <div className="absolute inset-0 bg-grid-3d opacity-80 pointer-events-none" />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
      />

      <div className="animate-float-slow pointer-events-none absolute top-4 left-4 z-20 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 backdrop-blur shadow-md">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Frontier Shell
        </p>
        <p className="text-xs font-bold text-slate-900 tabular-nums">
          $4.00 / $20.00 per 1M
        </p>
      </div>

      <div
        className="animate-float-slow pointer-events-none absolute bottom-4 right-4 z-20 rounded-xl border border-emerald-200 bg-emerald-50/95 px-3.5 py-2 backdrop-blur shadow-md"
        style={{ animationDelay: "1.4s" }}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
          Routed Core + Meterline
        </p>
        <p className="text-xs font-bold text-emerald-950 tabular-nums">
          Up to 68%–85% Lower Spend
        </p>
      </div>
    </div>
  );
}
