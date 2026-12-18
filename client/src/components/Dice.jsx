import React, { useEffect, useState } from 'react';

const FACE = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export default function Dice({ value, rolling, onClick, enabled, color }) {
  const [rot, setRot] = useState({ x: -24, y: 28 });
  const v = value || 1;
  useEffect(() => {
    setRot((r) => {
      const [fx, fy] = FACE[v];
      const extra = rolling ? 720 : 0;
      return { x: Math.ceil((r.x - fx) / 360) * 360 + fx + extra, y: Math.ceil((r.y - fy) / 360) * 360 + fy + extra + (rolling ? 360 : 0) };
    });
  }, [rolling, v]);
  return (
    <button className={`dice-btn ${enabled ? 'ready' : ''} ${rolling ? 'rolling' : ''}`} onClick={enabled ? onClick : undefined}
      disabled={!enabled} aria-label={enabled ? 'Roll the dice' : value ? `Dice shows ${value}` : 'Dice'} style={{ '--tint': color }}>
      <div className="scene">
        <div className="cube" style={{ transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className={`face f${n}`}>
              {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[n].includes(i) ? 'pip' : ''} />)}
            </div>
          ))}
        </div>
      </div>
      {enabled && <span className="tap">Tap to roll</span>}
    </button>
  );
}
