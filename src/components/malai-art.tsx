/** ภาพประกอบวาดเอง: มวยผมพันมาลัย มองจากด้านหลัง (ไม่เห็นหน้า ไม่อิงบุคคลหรือภาพถ่ายของใคร) */

function Bloom({ x, y, r, c1, c2 }: { x: number; y: number; r: number; c1: string; c2: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 6 }).map((_, i) => (
        <ellipse key={i} cx="0" cy={-r * 0.55} rx={r * 0.42} ry={r * 0.6} fill={i % 2 ? c1 : c2} transform={`rotate(${i * 60})`} />
      ))}
      <circle r={r * 0.32} fill="#fff6dc" />
    </g>
  );
}

/** สายมะลิร้อย + พู่ปลาย */
function JasmineStrand({ x, y, n, tassel }: { x: number; y: number; n: number; tassel: string }) {
  return (
    <g>
      {Array.from({ length: n }).map((_, i) => (
        <g key={i} transform={`translate(${x + Math.sin(i * 0.5) * 1.5} ${y + i * 9})`}>
          <path d="M0 -6 Q-6 0 0 6 Q6 0 0 -6 Z" fill="#fffcf7" stroke="#e7dfcf" strokeWidth="0.8" />
          <circle cx="0" cy="-5" r="1.4" fill="#cfe3a8" />
        </g>
      ))}
      {/* พู่ปลาย: ดอกตูมพับกลีบ + กลีบเลี้ยงเขียว */}
      <g transform={`translate(${x} ${y + n * 9 + 6})`}>
        <path d="M-7 -4 L7 -4 L4 2 L-4 2 Z" fill="#6a9a46" />
        <path d="M0 22 Q-11 10 -8 0 L8 0 Q11 10 0 22 Z" fill={tassel} />
        <path d="M0 20 Q-4 10 -3 2 M0 20 Q4 10 3 2" stroke="#fde3ec" strokeWidth="1.2" fill="none" />
      </g>
    </g>
  );
}

export function MalaiScene({ className, title = "ภาพประกอบ: มวยผมพันมาลัยดอกไม้สด มองจากด้านหลัง" }: { className?: string; title?: string }) {
  const bokeh: [number, number, number, string][] = [
    [40, 60, 26, "#f7b9cf"], [92, 210, 18, "#fbd3e2"], [340, 70, 30, "#f6cd62"], [360, 200, 22, "#f7b9cf"],
    [300, 130, 14, "#fffcf7"], [60, 140, 12, "#fffcf7"], [120, 40, 10, "#f6cd62"], [380, 260, 16, "#cfe3a8"], [20, 250, 20, "#cfe3a8"],
  ];
  // พวงดอกไม้รอบโคนมวย (วงรี)
  const ring = Array.from({ length: 12 }).map((_, i) => {
    const t = (i / 12) * Math.PI * 2;
    return { x: 200 + Math.cos(t) * 40, y: 102 + Math.sin(t) * 13, front: Math.sin(t) > -0.2, i };
  });
  const colors: [string, string][] = [
    ["#e85d92", "#f48db3"], ["#d9434f", "#ef6b6b"], ["#fffcf7", "#f5e2c5"],
  ];
  return (
    <svg viewBox="0 0 400 300" className={className} role="img" aria-label={title} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="ml-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="1" stopColor="#f9d5c9" />
        </linearGradient>
        <radialGradient id="ml-hair" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#4a4038" />
          <stop offset="1" stopColor="#1e1a17" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill="url(#ml-bg)" />
      {bokeh.map(([x, y, r, c], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={c} opacity="0.55" />
      ))}

      {/* ไหล่ + เสื้อขาวแขนตุ๊กตา */}
      <path d="M90 300 Q96 238 160 226 L240 226 Q304 238 310 300 Z" fill="#fffcf7" />
      <path d="M96 262 Q92 236 128 228 Q142 246 130 268 Q112 276 96 262 Z" fill="#f5efe4" />
      <path d="M304 262 Q308 236 272 228 Q258 246 270 268 Q288 276 304 262 Z" fill="#f5efe4" />
      {Array.from({ length: 9 }).map((_, i) => (
        <circle key={i} cx={164 + i * 9} cy="228" r="4.5" fill="#fffcf7" stroke="#ece3d3" />
      ))}
      {/* คอ */}
      <path d="M178 196 L176 228 L224 228 L222 196 Z" fill="#e9c9a4" />
      <path d="M180 214 Q200 222 220 214" stroke="#d8b28a" strokeWidth="1.5" fill="none" />

      {/* ศีรษะด้านหลัง (ผม) */}
      <ellipse cx="200" cy="150" rx="58" ry="62" fill="url(#ml-hair)" />
      <path d="M152 172 Q164 204 188 206 L212 206 Q236 204 248 172 Q226 192 200 192 Q174 192 152 172 Z" fill="#2a241f" />
      {/* หู */}
      <ellipse cx="143" cy="160" rx="7" ry="12" fill="#e9c9a4" />
      <ellipse cx="257" cy="160" rx="7" ry="12" fill="#e9c9a4" />
      {/* เส้นผมรวบขึ้นมวย */}
      {[-30, -15, 0, 15, 30].map((dx) => (
        <path key={dx} d={`M${200 + dx * 1.6} 200 Q${200 + dx * 1.1} 150 ${200 + dx * 0.4} 108`} stroke="#5a4e45" strokeWidth="1.2" fill="none" opacity="0.6" />
      ))}

      {/* ดอกไม้หลังมวย (ครึ่งหลังของวง) */}
      {ring.filter((p) => !p.front).map((p) => (
        <Bloom key={p.i} x={p.x} y={p.y} r={10} c1={colors[p.i % 3][0]} c2={colors[p.i % 3][1]} />
      ))}
      {/* มวยผม */}
      <circle cx="200" cy="76" r="32" fill="url(#ml-hair)" />
      <path d="M176 70 Q200 52 224 70 M180 86 Q200 72 220 88" stroke="#5a4e45" strokeWidth="1.4" fill="none" opacity="0.6" />
      {/* ดอกไม้หน้ามวย */}
      {ring.filter((p) => p.front).map((p) => (
        <Bloom key={p.i} x={p.x} y={p.y} r={11} c1={colors[p.i % 3][0]} c2={colors[p.i % 3][1]} />
      ))}
      {/* ใบเตยแทรก */}
      <path d="M158 104 l-10 6 M242 104 l10 6" stroke="#6a9a46" strokeWidth="4" strokeLinecap="round" />

      {/* สายมะลิห้อยสองเส้น */}
      <path d="M236 108 Q250 112 258 120" stroke="#cfe3a8" strokeWidth="1.5" fill="none" />
      <JasmineStrand x={260} y={124} n={10} tassel="#e85d92" />
      <JasmineStrand x={273} y={120} n={8} tassel="#d9434f" />
    </svg>
  );
}
