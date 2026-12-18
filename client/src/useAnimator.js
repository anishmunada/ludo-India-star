import { useCallback, useRef, useState } from 'react';
import { tokenPoint } from './board';
import * as sfx from './sound';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = (g) => ({ tokens: g.players.map((p) => [...p.tokens]), turn: g.turn, phase: g.phase, legal: [...g.legal], dice: g.dice, rolling: false });

/**
 * Plays server events (roll / move / capture) one after another so the board animates smoothly,
 * then snaps to the authoritative server state. `vis.phase === 'x'` means "animating".
 */
export function useAnimator() {
  const [vis, setVis] = useState(null);
  const [fx, setFx] = useState([]);
  const chain = useRef(Promise.resolve());
  const cur = useRef(null);
  const gen = useRef(0);
  const set = (v) => { cur.current = v; setVis(v); };

  const ingest = useCallback((room, events, animate) => {
    const my = gen.current;
    chain.current = chain.current.then(async () => {
      if (my !== gen.current) return;
      const g = room.game;
      if (!g) { set(null); return; }
      if (animate && cur.current && events && events.length) {
        let v = { ...cur.current, tokens: cur.current.tokens.map((t) => [...t]), phase: 'x', legal: [] };
        const show = (patch = {}) => { v = { ...v, ...patch, tokens: v.tokens.map((t) => [...t]) }; set(v); };
        for (const ev of events) {
          if (my !== gen.current) return;
          if (ev.type === 'roll') { show({ dice: ev.value, rolling: true }); sfx.roll(); await sleep(750); show({ rolling: false }); }
          else if (ev.type === 'move') {
            const path = ev.from === -1 ? [0] : Array.from({ length: ev.to - ev.from }, (_, i) => ev.from + 1 + i);
            for (const pos of path) { v.tokens[ev.player][ev.token] = pos; show(); sfx.stepSfx(); await sleep(135); }
            for (const c of ev.captured || []) {
              const ci = room.game.players[c.player].ci;
              const pt = tokenPoint(ci, v.tokens[c.player][c.token], c.token);
              const id = Math.random();
              setFx((f) => [...f, { id, ...pt, color: room.game.players[ev.player].color }]);
              setTimeout(() => setFx((f) => f.filter((x) => x.id !== id)), 800);
              sfx.capture(); await sleep(250);
              v.tokens[c.player][c.token] = -1; show(); await sleep(450);
            }
            if (ev.reached) { sfx.home(); await sleep(300); }
          } else if (ev.type === 'no-move' || ev.type === 'triple-six') { sfx.fail(); await sleep(650); }
          else if (ev.type === 'finish') { sfx.home(); }
        }
      }
      set(snap(g));
    }).catch(() => {});
  }, []);

  const reset = useCallback(() => { gen.current++; chain.current = Promise.resolve(); cur.current = null; setVis(null); setFx([]); }, []);
  return { vis, fx, ingest, reset };
}
