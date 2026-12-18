import React, { useEffect, useRef } from 'react';

export default function Confetti({ active }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active) return undefined;
    const cv = ref.current, cx = cv.getContext('2d');
    const fit = () => { cv.width = window.innerWidth; cv.height = window.innerHeight; };
    fit(); window.addEventListener('resize', fit);
    const cols = ['#e8404b', '#2fb457', '#f6b800', '#2f7fe8', '#ff4f9a', '#19c3b1', '#fff'];
    const bits = Array.from({ length: 170 }, () => ({
      x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.6, w: 6 + Math.random() * 7, h: 4 + Math.random() * 6,
      vy: 2 + Math.random() * 4, vx: -1.5 + Math.random() * 3, rot: Math.random() * 6, vr: -0.2 + Math.random() * 0.4, c: cols[(Math.random() * cols.length) | 0],
    }));
    let raf; const end = Date.now() + 7000;
    const loop = () => {
      cx.clearRect(0, 0, cv.width, cv.height);
      for (const b of bits) {
        b.x += b.vx + Math.sin(b.y / 40); b.y += b.vy; b.rot += b.vr;
        if (b.y > cv.height + 20 && Date.now() < end) { b.y = -20; b.x = Math.random() * cv.width; }
        cx.save(); cx.translate(b.x, b.y); cx.rotate(b.rot); cx.fillStyle = b.c; cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cx.restore();
      }
      if (Date.now() < end + 2500) raf = requestAnimationFrame(loop); else cx.clearRect(0, 0, cv.width, cv.height);
    };
    loop();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); };
  }, [active]);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}
