import React, { useEffect, useRef } from 'react';
import type { Club, LiveMatchState } from '../../shared/types';

interface Pitch2DCanvasProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
}

export const Pitch2DCanvas: React.FC<Pitch2DCanvasProps> = ({
  match,
  homeClub,
  awayClub,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef(match);
  const smoothPosRef = useRef<Record<string, { x: number; y: number }>>({});
  const smoothBallRef = useRef({ x: 50, y: 50 });

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const m = matchRef.current;
      const w = canvas.width;
      const h = canvas.height;
      const pad = 26;
      const pw = w - pad * 2;
      const ph = h - pad * 2;

      // Mowed stripes
      const stripes = 12;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#114228' : '#144D2F';
        ctx.fillRect(i * sw, 0, sw + 1, h);
      }

      // Chalk lines
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, pw, ph);
      ctx.beginPath();
      ctx.moveTo(w / 2, pad);
      ctx.lineTo(w / 2, h - pad);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w / 2, h / 2, ph * 0.14, 0, Math.PI * 2);
      ctx.stroke();

      // Penalty areas
      const boxW = pw * 0.15;
      const boxH = ph * 0.54;
      ctx.strokeRect(pad, h / 2 - boxH / 2, boxW, boxH);
      ctx.strokeRect(w - pad - boxW, h / 2 - boxH / 2, boxW, boxH);

      // Players
      for (const p of m.players) {
        if (p.hasRed) continue;
        const prev = smoothPosRef.current[p.id] ?? { x: p.x, y: p.y };
        prev.x += (p.x - prev.x) * 0.25;
        prev.y += (p.y - prev.y) * 0.25;
        smoothPosRef.current[p.id] = prev;

        const px = pad + (prev.x / 100) * pw;
        const py = pad + (prev.y / 100) * ph;

        const club = p.clubId === homeClub.id ? homeClub : awayClub;
        const fill = p.pos === 'GOL' ? (p.clubId === homeClub.id ? '#F59E0B' : '#06B6D4') : club.primaryColor;

        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.id === m.ball.ownerId ? '#FBBF24' : '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle =
          fill.toLowerCase() === '#f8fafc' ? '#0F172A' : '#FFFFFF';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(p.number), px, py);

        // Surname label
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(p.name.split(' ').slice(-1)[0], px, py + 19);
      }

      // Ball
      smoothBallRef.current.x += (m.ball.x - smoothBallRef.current.x) * 0.35;
      smoothBallRef.current.y += (m.ball.y - smoothBallRef.current.y) * 0.35;
      const bx = pad + (smoothBallRef.current.x / 100) * pw;
      const by = pad + (smoothBallRef.current.y / 100) * ph;

      ctx.beginPath();
      ctx.arc(bx, by, 5.5 + m.ball.z * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [homeClub, awayClub]);

  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={580}
      className="w-full h-full object-contain bg-[#0E3620]"
    />
  );
};
