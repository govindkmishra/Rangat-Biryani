import { useMemo } from 'preact/hooks';
import { Scallop, Crown } from './ui.jsx';
import { isBooked } from '../../shared/rules.js';
// "Rangat" is the amber that real dum gives the rice. The order's progress is
// shown the same way: pale grains take colour as the food gets closer.
const STEPS = ['Received', 'On dum', 'On the way', 'Delivered'];
const AMBER = ['#E9A825', '#D4941A', '#C97A12', '#F0BC4E', '#B8600E'];
function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
export function progress(o, now) {
  if (o.status === 'placed') return .07;
  if (isBooked(o, now)) return .16;
  if (o.status === 'cooking') { const start = Math.max(o.events.findLast((e) => e.s === 'cooking')?.at || now, o.slot ? o.slot - 2.25 * 3600e3 : 0), end = Math.max(start + 1, o.eta || now); return .28 + .42 * Math.min(1, Math.max(0, (now - start) / (end - start))); }
  return { out: .88, delivered: 1 }[o.status] ?? 0;
}
export function Tracker({ o, now }) {
  const grains = useMemo(() => {
    const r = rnd(977), g = [];
    for (let i = 0; i < 230; i++) { const a = i * 2.39996, d = 76 * Math.sqrt((i + .5) / 230); g.push({ x: 100 + Math.cos(a) * d + (r() - .5) * 5, y: 100 + Math.sin(a) * d + (r() - .5) * 5, a: r() * 180, l: 5.5 + r() * 3, at: r(), c: AMBER[Math.floor(r() * 5)] }); }
    return g;
  }, []);
  const p = progress(o, now), dead = ['cancelled', 'expired'].includes(o.status);
  const step = { placed: 0, cooking: 1, out: 2, delivered: 3 }[o.status] ?? -1;
  const names = isBooked(o, now) ? ['Received', 'Confirmed', ...STEPS.slice(2)] : STEPS;
  return <div class={'tracker' + (dead ? ' dead' : '')}>
    <svg viewBox="0 0 200 200" role="img" aria-label={step >= 0 ? `Step ${step + 1} of 4: ${names[step]}` : 'Not active'}>
      <Scallop n={44} d={7} /><circle cx="100" cy="100" r="86" fill="#171009" stroke="#8B5E0C" stroke-width="2" />
      {grains.map((g, i) => <rect key={i} x={g.x - g.l} y={g.y - 1.500} width={g.l * 2} height="3" rx="1.500" transform={`rotate(${g.a.toFixed(0)} ${g.x.toFixed(1)} ${g.y.toFixed(1)})`} style={{ fill: !dead && g.at < p ? g.c : '#EFE3C8', transitionDelay: `${(g.at * .9).toFixed(2)}s` }} />)}
    </svg>
    {o.status === 'delivered' && <span class="crowned"><Crown s={54} /></span>}
    {step >= 0 && <ol class="steps">{names.map((s, i) => <li key={s} class={i < step ? 'done' : i === step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}>{s}</li>)}</ol>}
  </div>;
}
