/** ภาพประกอบวาดเอง: ปั่นจักรยานกลางคืนหน้าวัดเปิดไฟ (ไม่ได้อิงภาพถ่ายของใคร) */

function Cyclist({ x, y, s = 1, shirt, bike }: { x: number; y: number; s?: number; shirt: string; bike: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {/* ลำแสงไฟหน้า */}
      <path d="M46 -20 L96 -30 L96 2 Z" fill="url(#nr-beam)" />
      {/* ล้อ */}
      <circle cx="0" cy="0" r="13" fill="none" stroke={bike} strokeWidth="3.2" />
      <circle cx="40" cy="0" r="13" fill="none" stroke={bike} strokeWidth="3.2" />
      {/* โครงจักรยาน */}
      <path d="M0 0 L16 -18 L34 -18 L40 0 M16 -18 L22 0 L0 0 M34 -18 L37 -27 M32 -27 L42 -27 M14 -21 h8" stroke={bike} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* ตะกร้าหน้า */}
      <rect x="38" y="-25" width="10" height="7" rx="2" fill={bike} opacity="0.85" />
      {/* ไฟหน้า-ท้าย */}
      <circle cx="46" cy="-20" r="2.6" fill="#fff6d6" />
      <circle cx="-3" cy="-16" r="2.6" fill="#ff4d3d" />
      {/* ขา */}
      <path d="M18 -22 L28 -11 L23 0" stroke="#29271e" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* ลำตัวโน้มไปข้างหน้า */}
      <path d="M18 -22 L30 -39" stroke={shirt} strokeWidth="8" strokeLinecap="round" />
      {/* แขนจับแฮนด์ */}
      <path d="M30 -38 L39 -28" stroke="#e9c9a4" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="35" cy="-46" r="5.4" fill="#e9c9a4" />
      {/* หมวกกันน็อก */}
      <path d="M29 -47 Q35 -57 42 -47 Z" fill="#fffcf7" />
    </g>
  );
}

function Lamp({ x, h = 92 }: { x: number; h?: number }) {
  return (
    <g>
      <circle cx={x} cy={222 - h} r="16" fill="#f6cd62" opacity="0.18" />
      <rect x={x - 1.5} y={222 - h} width="3" height={h} fill="#3a3a3a" />
      <path d={`M${x - 5} ${222 - h} h10 l-2 -8 h-6 z`} fill="#3a3a3a" />
      <circle cx={x} cy={222 - h - 3} r="4" fill="#fff1bd" />
    </g>
  );
}

export function NightRideScene({ className, title = "ภาพประกอบ: ปั่นจักรยานกลางคืนหน้าวัดที่เปิดไฟ" }: { className?: string; title?: string }) {
  const stars = [
    [30, 22], [72, 40], [118, 16], [168, 34], [300, 20], [352, 44], [380, 14], [250, 50], [205, 14],
  ];
  return (
    <svg viewBox="0 0 400 300" className={className} role="img" aria-label={title} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="nr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15202b" />
          <stop offset="0.7" stopColor="#2b2a44" />
          <stop offset="1" stopColor="#3d2f3a" />
        </linearGradient>
        <radialGradient id="nr-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f6cd62" stopOpacity="0.55" />
          <stop offset="1" stopColor="#f6cd62" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nr-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c99a3a" />
          <stop offset="0.5" stopColor="#f6cd62" />
          <stop offset="1" stopColor="#c99a3a" />
        </linearGradient>
        <linearGradient id="nr-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="nr-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2730" />
          <stop offset="1" stopColor="#18161c" />
        </linearGradient>
      </defs>

      <rect width="400" height="300" fill="url(#nr-sky)" />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 1 : 1.6} fill="#fffcf7" opacity="0.8" />
      ))}
      <circle cx="340" cy="58" r="13" fill="#fff6dc" />
      <circle cx="346" cy="54" r="12" fill="#22263a" />

      {/* แสงฟุ้งรอบวัด */}
      <ellipse cx="190" cy="150" rx="150" ry="95" fill="url(#nr-glow)" />

      {/* เจดีย์เล็กสองข้าง */}
      {[118, 262].map((cx) => (
        <g key={cx}>
          <path d={`M${cx - 14} 176 L${cx - 9} 128 Q${cx} 112 ${cx + 9} 128 L${cx + 14} 176 Z`} fill="url(#nr-gold)" />
          <path d={`M${cx - 3} 118 L${cx} 82 L${cx + 3} 118 Z`} fill="#f6cd62" />
          <path d={`M${cx - 10} 140 h20 M${cx - 12} 156 h24`} stroke="#a67b2c" strokeWidth="1.5" />
        </g>
      ))}

      {/* ปรางค์องค์กลาง */}
      <g>
        <path d="M160 180 L166 150 L214 150 L220 180 Z" fill="#c99a3a" />
        <path d="M168 150 L172 124 L208 124 L212 150 Z" fill="url(#nr-gold)" />
        <path d="M174 124 L177 100 L203 100 L206 124 Z" fill="url(#nr-gold)" />
        <path d="M179 100 L182 80 L198 80 L201 100 Z" fill="url(#nr-gold)" />
        <path d="M183 80 Q190 52 197 80 Z" fill="#f6cd62" />
        <path d="M189 56 L190 28 L191 56 Z" fill="#fff1bd" />
        {[150, 124, 100, 80].map((y) => (
          <path key={y} d={`M${166 + (150 - y) * 0.2} ${y} h${48 - (150 - y) * 0.45}`} stroke="#a67b2c" strokeWidth="2" />
        ))}
        <rect x="185" y="160" width="10" height="20" rx="5" fill="#5b3a12" />
      </g>

      {/* หลังคาโบสถ์ทางขวา */}
      <g>
        <path d="M282 182 L300 150 L366 150 L384 182 Z" fill="#c4572a" />
        <path d="M292 158 L310 132 L356 132 L374 158 Z" fill="#e87a28" />
        <path d="M300 150 L310 132 M366 150 L356 132" stroke="#f6cd62" strokeWidth="2.5" />
        <path d="M316 132 L333 116 L350 132 Z" fill="#c4572a" stroke="#f6cd62" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M306 128 l-6 -10 M360 128 l6 -10" stroke="#f6cd62" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      {/* กำแพงขาว */}
      <rect x="0" y="176" width="400" height="30" fill="#efe9de" />
      <rect x="0" y="176" width="400" height="5" fill="#fffcf7" />
      {Array.from({ length: 14 }).map((_, i) => (
        <rect key={i} x={i * 30 + 6} y="172" width="18" height="6" rx="2" fill="#fffcf7" />
      ))}

      {/* โคมไฟถนน */}
      <Lamp x={34} h={96} />
      <Lamp x={366} h={96} />

      {/* ถนน + เส้นไฟรถ */}
      <rect x="0" y="206" width="400" height="94" fill="url(#nr-road)" />
      <path d="M0 236 C120 228 280 228 400 236" stroke="#ff5a3c" strokeWidth="2.5" opacity="0.55" fill="none" />
      <path d="M0 244 C120 238 280 238 400 244" stroke="#f6cd62" strokeWidth="2" opacity="0.45" fill="none" />
      <path d="M0 290 C140 280 260 280 400 292" stroke="#ff8a3c" strokeWidth="3" opacity="0.35" fill="none" />
      {Array.from({ length: 9 }).map((_, i) => (
        <rect key={i} x={i * 48 + 6} y="262" width="24" height="4" rx="2" fill="#f6cd62" opacity="0.9" />
      ))}

      {/* นักปั่น */}
      <Cyclist x={64} y={256} s={0.95} shirt="#f6cd62" bike="#7ccf5a" />
      <Cyclist x={170} y={252} s={0.9} shirt="#fffcf7" bike="#4f8fe0" />
      <Cyclist x={272} y={258} s={1} shirt="#e87a28" bike="#7ccf5a" />
    </svg>
  );
}
