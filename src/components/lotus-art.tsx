/** ภาพประกอบวาดเอง: ช่อดอกบัวพับกลีบห่อใบบัว ริมเจ้าพระยายามเย็น (ไม่ได้อิงภาพถ่ายของใคร) */

/** ดอกบัวพับกลีบ มองจากด้านบน — กลีบนอกพับปลายแหลม กลีบในสีอ่อน */
function Lotus({ x, y, r = 15 }: { x: number; y: number; r?: number }) {
  const petal = (len: number, w: number) => `M0 0 Q${-w} ${-len * 0.55} 0 ${-len} Q${w} ${-len * 0.55} 0 0 Z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r * 0.95} fill="#c23a6e" />
      {Array.from({ length: 9 }).map((_, i) => (
        <g key={i} transform={`rotate(${i * 40})`}>
          <path d={petal(r * 1.08, r * 0.42)} fill="#e0508a" />
          <path d={`M0 ${-r * 0.2} L0 ${-r * 0.9}`} stroke="#f7a6c4" strokeWidth={r * 0.08} strokeLinecap="round" />
        </g>
      ))}
      {Array.from({ length: 7 }).map((_, i) => (
        <path key={i} d={petal(r * 0.62, r * 0.28)} fill="#f48db3" transform={`rotate(${i * 51 + 20})`} />
      ))}
      {Array.from({ length: 5 }).map((_, i) => (
        <path key={i} d={petal(r * 0.34, r * 0.18)} fill="#fde3ec" transform={`rotate(${i * 72})`} />
      ))}
      <circle r={r * 0.13} fill="#f6cd62" />
    </g>
  );
}

/** ช่อบัวห่อใบบัว */
function Bouquet({ x, y, s = 1, tilt = 0 }: { x: number; y: number; s?: number; tilt?: number }) {
  const flowers: [number, number][] = [
    [-15, -30], [15, -30], [-28, -4], [0, -6], [28, -4], [-14, 20], [14, 20],
  ];
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${s})`}>
      {/* ใบบัวห่อด้านหลัง */}
      <path d="M-58 -10 Q-60 -64 0 -66 Q60 -64 58 -10 Q40 50 0 66 Q-40 50 -58 -10 Z" fill="#5f8f3e" />
      <path d="M-50 -12 Q-52 -56 0 -58 Q52 -56 50 -12 Q34 42 0 56 Q-34 42 -50 -12 Z" fill="#d8e3b4" />
      {Array.from({ length: 7 }).map((_, i) => (
        <path key={i} d={`M0 56 L${-46 + i * 15} -40`} stroke="#b9c98c" strokeWidth="1.2" />
      ))}
      {flowers.map(([fx, fy], i) => (
        <Lotus key={i} x={fx} y={fy} r={15} />
      ))}
      {/* ใบบัวห่อด้านหน้า */}
      <path d="M-58 -10 Q-52 40 0 66 Q-18 30 -24 6 Q-40 8 -58 -10 Z" fill="#4e7d33" />
      <path d="M58 -10 Q52 40 0 66 Q18 30 24 6 Q40 8 58 -10 Z" fill="#6a9a46" />
    </g>
  );
}

export function LotusScene({ className, title = "ภาพประกอบ: ช่อดอกบัวพับกลีบในตลาดดอกไม้ริมเจ้าพระยา" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 400 300" className={className} role="img" aria-label={title} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="lt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f5e2c5" />
          <stop offset="1" stopColor="#f6cd62" />
        </linearGradient>
        <linearGradient id="lt-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c99a5a" />
          <stop offset="1" stopColor="#8a6a46" />
        </linearGradient>
        <radialGradient id="lt-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ท้องฟ้ายามเย็น + ดวงอาทิตย์ */}
      <rect width="400" height="300" fill="url(#lt-sky)" />
      <circle cx="300" cy="78" r="60" fill="url(#lt-sun)" />
      <circle cx="300" cy="78" r="16" fill="#fff6dc" />

      {/* ฝั่งตรงข้ามแม่น้ำ (เงาอาคารทั่วไป) */}
      <path d="M0 104 h40 v-12 h30 v8 h26 v-18 h22 v22 h40 v-10 h34 v-14 l8 -10 l8 10 v24 h46 v-8 h40 v12 h40 v-6 h66 v20 H0 Z" fill="#a69056" opacity="0.75" />

      {/* แม่น้ำ + แสงสะท้อน */}
      <rect x="0" y="122" width="400" height="66" fill="url(#lt-river)" />
      {[[250, 132, 60], [270, 144, 80], [240, 156, 50], [290, 168, 70], [210, 140, 30], [320, 152, 40]].map(([x, y, w], i) => (
        <rect key={i} x={x} y={y} width={w} height="3" rx="1.5" fill="#fff6dc" opacity={0.75 - i * 0.08} />
      ))}

      {/* คานใต้สะพานด้านบน (ตลาดอยู่ใต้สะพาน) */}
      <rect x="0" y="0" width="400" height="16" fill="#5b5427" />
      <rect x="0" y="16" width="400" height="5" fill="#46411d" />

      {/* แผงตลาด */}
      <rect x="0" y="186" width="400" height="114" fill="#8a5a2b" />
      <rect x="0" y="186" width="400" height="8" fill="#a8743a" />

      {/* ถังดอกไม้ด้านหลัง */}
      <g>
        <path d="M18 220 h64 l-6 60 h-52 Z" fill="#e8e2d4" />
        {[[36, 206], [52, 200], [68, 208], [44, 216], [62, 218]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="9" ry="12" fill="#fffcf7" stroke="#d6d0c0" />
        ))}
        <path d="M318 222 h64 l-6 60 h-52 Z" fill="#e8e2d4" />
        {[[334, 208], [350, 202], [366, 210], [342, 218], [360, 220]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="9" fill="#9cc65a" stroke="#7aa63e" />
        ))}
      </g>

      {/* ช่อบัว 3 ช่อ */}
      <Bouquet x={128} y={228} s={0.8} tilt={-10} />
      <Bouquet x={272} y={228} s={0.8} tilt={10} />
      <Bouquet x={200} y={216} s={0.95} />
    </svg>
  );
}
