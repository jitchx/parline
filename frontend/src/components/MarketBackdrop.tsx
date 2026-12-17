"use client";

import { useEffect, useRef } from "react";

interface WaveConfig {
  color: string;
  alpha: number;
  amp: number;
  freq: number;
  speed: number;
  phase: number;
  offsetY: number;
  width: number;
}

const WAVES: WaveConfig[] = [
  {
    color: "16, 185, 129", // emerald
    alpha: 0.22,
    amp: 34,
    freq: 0.0055,
    speed: 0.00055,
    phase: 0.4,
    offsetY: -0.08,
    width: 1.5,
  },
  {
    color: "225, 29, 72", // rose
    alpha: 0.16,
    amp: 28,
    freq: 0.0048,
    speed: 0.00042,
    phase: 2.3,
    offsetY: 0.1,
    width: 1.25,
  },
  {
    color: "37, 99, 235", // cobalt
    alpha: 0.15,
    amp: 22,
    freq: 0.0068,
    speed: 0.00065,
    phase: 4.1,
    offsetY: 0.02,
    width: 1.25,
  },
  {
    color: "9, 9, 11", // ink
    alpha: 0.09,
    amp: 18,
    freq: 0.004,
    speed: 0.0003,
    phase: 1.2,
    offsetY: -0.02,
    width: 1,
  },
];

export default function MarketBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const pointer = {
      x: -1000,
      y: -1000,
      active: false,
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        pointer.x = x;
        pointer.y = y;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    window.addEventListener("mouseleave", handlePointerLeave);

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);

      const parY = height * 0.54;
      const gridStep = 64;

      // Subtle architectural grid
      ctx.strokeStyle = "rgba(9, 9, 11, 0.032)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = gridStep; x < width; x += gridStep) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = gridStep; y < height; y += gridStep) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Dashed 0.00% par reference line
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "rgba(113, 113, 122, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, parY + 0.5);
      ctx.lineTo(width, parY + 0.5);
      ctx.stroke();
      ctx.restore();

      // Normalized relative-strength market curves
      for (const wave of WAVES) {
        ctx.beginPath();
        const step = 10;
        let first = true;

        for (let x = 0; x <= width + step; x += step) {
          const t = time * wave.speed + wave.phase;
          const harmonic1 = Math.sin(x * wave.freq + t) * wave.amp;
          const harmonic2 =
            Math.cos(x * wave.freq * 2.15 - t * 1.4) * (wave.amp * 0.35);
          const harmonic3 =
            Math.sin(x * wave.freq * 0.45 + t * 0.6) * (wave.amp * 0.5);

          let y = parY + height * wave.offsetY + harmonic1 + harmonic2 + harmonic3;

          // Subtle magnetic deflection near cursor
          if (pointer.active) {
            const dx = x - pointer.x;
            const dist = Math.abs(dx);
            if (dist < 160) {
              const pull = Math.cos((dist / 160) * (Math.PI / 2));
              y += (pointer.y - y) * 0.12 * pull;
            }
          }

          if (first) {
            ctx.moveTo(x, y);
            first = false;
          } else {
            ctx.lineTo(x, y);
          }
        }

        ctx.strokeStyle = `rgba(${wave.color}, ${wave.alpha})`;
        ctx.lineWidth = wave.width;
        ctx.stroke();
      }

      // Interactive cursor crosshair + live % par coordinate
      if (pointer.active) {
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = "rgba(9, 9, 11, 0.16)";
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(pointer.x + 0.5, 0);
        ctx.lineTo(pointer.x + 0.5, height);
        ctx.moveTo(0, pointer.y + 0.5);
        ctx.lineTo(width, pointer.y + 0.5);
        ctx.stroke();
        ctx.restore();

        // Crosshair node
        const relPct = ((parY - pointer.y) / (height * 0.38)) * 3.5;
        const pctLabel = `${relPct >= 0 ? "+" : ""}${relPct.toFixed(2)}%`;
        const isPos = relPct >= 0;

        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = isPos ? "#059669" : "#E11D48";
        ctx.fill();

        // Floating axis readout chip
        const labelX = Math.min(pointer.x + 12, width - 74);
        const labelY = Math.max(pointer.y - 12, 22);
        ctx.fillStyle = "rgba(9, 9, 11, 0.86)";
        ctx.fillRect(labelX - 5, labelY - 12, 58, 18);
        ctx.fillStyle = isPos ? "#34D399" : "#FB7185";
        ctx.font = "500 10px ui-monospace, SFMono-Regular, monospace";
        ctx.fillText(pctLabel, labelX, labelY);
      }

      animationId = window.requestAnimationFrame(draw);
    };

    animationId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseleave", handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}