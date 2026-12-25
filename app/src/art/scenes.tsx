/**
 * The two people in the sample call, drawn by hand as SVG. `open` runs from 0 to 1 and moves the mouth; it comes from
 * the loudness of the recording, so they speak in time with it.
 */
interface Props { open: number; talking: boolean }

const Mouth = ({ x, y, open, width, lip }: { x: number; y: number; open: number; width: number; lip: string }) => {
  const h = 2 + open * 21;
  const w = width - open * 7;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${-w} 0 Q0 ${-3 - open * 5} ${w} 0 Q${w * 0.8} ${h} 0 ${h + 3} Q${-w * 0.8} ${h} ${-w} 0Z`} fill="#5b1420" />
      {open > 0.25 && <path d={`M${-w * 0.72} ${-1 - open * 2} Q0 ${-3 - open * 5} ${w * 0.72} ${-1 - open * 2} L${w * 0.6} ${3 + open * 2} Q0 ${5 + open * 2} ${-w * 0.6} ${3 + open * 2}Z`} fill="#fff" />}
      {open > 0.45 && <ellipse cx="0" cy={h - 1} rx={w * 0.45} ry={open * 5} fill="#e0606a" />}
      <path d={`M${-w - 3} -1 Q0 ${3 - open * 7} ${w + 3} -1`} fill="none" stroke={lip} strokeWidth="3.5" strokeLinecap="round" />
    </g>
  );
};

export function Carmen({ open, talking }: Props) {
  return (
    <svg viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" className={`scene ${talking ? 'talking' : ''}`} aria-hidden="true">
      {/* Her kitchen, in daylight */}
      <rect width="640" height="480" fill="#f7a823" />
      <rect y="300" width="640" height="180" fill="#fff3d6" />
      {Array.from({ length: 22 }, (_, i) => (
        <g key={i} transform={`translate(${(i % 11) * 60 - 10} ${304 + Math.floor(i / 11) * 60})`}>
          <rect width="56" height="56" fill="#fffaf0" />
          <path d="M28 8 L48 28 L28 48 L8 28Z" fill={(i + Math.floor(i / 11)) % 2 ? '#1f45d6' : '#e8542f'} />
          <circle cx="28" cy="28" r="6.5" fill="#fffaf0" />
        </g>
      ))}
      <g transform="translate(38 40)">
        <rect width="150" height="190" rx="4" fill="#fffaf0" />
        <rect x="11" y="11" width="60" height="168" fill="#a9dcf5" />
        <rect x="79" y="11" width="60" height="168" fill="#a9dcf5" />
        <path d="M11 122 Q40 96 71 118 V179 H11Z M79 114 Q112 92 139 112 V179 H79Z" fill="#4c9b5c" />
        <circle cx="112" cy="50" r="17" fill="#fff0a8" />
        <rect x="-10" y="188" width="170" height="13" fill="#d98a12" />
        <path d="M22 188 L27 154 H63 L68 188Z" fill="#c9431f" />
        <path d="M45 156 Q14 138 18 106 Q38 116 45 140 Q46 104 68 96 Q74 128 45 156Z" fill="#23693a" />
      </g>
      <g transform="translate(508 30)">
        <path d="M-52 0 H112" stroke="#8d4d0b" strokeWidth="7" strokeLinecap="round" />
        <path d="M-20 0 V34 M36 0 V26 M88 0 V40" stroke="#8d4d0b" strokeWidth="4" />
        <circle cx="-20" cy="70" r="37" fill="#c9431f" /><circle cx="-20" cy="70" r="28" fill="#e8542f" />
        <path d="M22 26 H50 V50 Q50 92 36 118 Q22 92 22 50Z" fill="#fffaf0" />
        <path d="M22 48 Q36 56 50 48 M22 66 Q36 74 50 66 M25 84 Q36 91 47 84" stroke="#dccfae" strokeWidth="3" fill="none" />
        <circle cx="88" cy="68" r="28" fill="#1b2c55" /><circle cx="88" cy="68" r="20" fill="#2b4180" />
      </g>
      <g className="body">
        <path d="M118 480 Q126 372 232 346 L320 330 L408 346 Q514 372 522 480Z" fill="#d23b4e" />
        <path d="M252 340 L320 432 L388 340 L372 322 H268Z" fill="#fffaf0" />
        <path d="M252 340 L232 352 L286 480 H320 L262 344Z M388 340 L408 352 L354 480 H320 L378 344Z" fill="#b22a3d" />
        <circle cx="320" cy="452" r="6" fill="#f7c948" />
      </g>
      <g className="head">
        <path d="M284 280 H356 V336 Q320 372 284 336Z" fill="#cf8f66" />
        <circle cx="320" cy="72" r="43" fill="#dfe3ea" />
        <path d="M290 58 Q320 36 350 58 M284 78 Q320 52 356 78" stroke="#bcc4d1" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M212 214 Q198 92 320 88 Q442 92 428 214 Q424 246 408 250 H232 Q216 246 212 214Z" fill="#dfe3ea" />
        <ellipse cx="229" cy="216" rx="15" ry="24" fill="#cf8f66" /><ellipse cx="411" cy="216" rx="15" ry="24" fill="#cf8f66" />
        <circle cx="227" cy="250" r="9" fill="#f7c948" /><circle cx="413" cy="250" r="9" fill="#f7c948" />
        <path d="M236 196 Q236 126 320 126 Q404 126 404 196 V230 Q402 312 320 322 Q238 312 236 230Z" fill="#e4a77c" />
        <path d="M236 200 Q246 146 312 132 Q288 162 236 200Z M404 200 Q394 146 312 132 Q352 166 404 200Z" fill="#dfe3ea" />
        <path d="M246 240 Q256 222 272 238 M368 238 Q384 222 394 240" stroke="#cf8f66" strokeWidth="0" fill="none" />
        <ellipse cx="258" cy="258" rx="17" ry="11" fill="#e98a72" opacity="0.75" /><ellipse cx="382" cy="258" rx="17" ry="11" fill="#e98a72" opacity="0.75" />
        <path d="M262 184 Q280 174 298 183 M342 183 Q360 174 378 184" stroke="#aeb6c4" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g className="eyes"><ellipse cx="281" cy="214" rx="6.5" ry="8" fill="#2a1b17" /><ellipse cx="359" cy="214" rx="6.5" ry="8" fill="#2a1b17" /><circle cx="283.5" cy="211" r="2.2" fill="#fff" /><circle cx="361.5" cy="211" r="2.2" fill="#fff" /></g>
        <g fill="none" stroke="#1b2c55" strokeWidth="5"><circle cx="281" cy="214" r="28" /><circle cx="359" cy="214" r="28" /><path d="M309 210 Q320 203 331 210 M253 208 L236 202 M387 208 L404 202" /></g>
        <path d="M320 222 Q310 244 316 250 Q322 254 330 249" stroke="#c57f57" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M280 258 Q274 270 279 282 M360 258 Q366 270 361 282" stroke="#cf8f66" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <Mouth x={320} y={274} open={open} width={25} lip="#b8434c" />
      </g>
    </svg>
  );
}

export function Sam({ open, talking }: Props) {
  return (
    <svg viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" className={`scene ${talking ? 'talking' : ''}`} aria-hidden="true">
      {/* His kitchen, at night */}
      <rect width="640" height="480" fill="#1f45d6" />
      <rect y="372" width="640" height="108" fill="#17339f" />
      <g transform="translate(30 44)">
        <rect width="168" height="136" rx="4" fill="#0f2272" />
        <rect x="9" y="9" width="150" height="118" fill="#0a1747" />
        <path d="M9 127 V78 H34 V58 H58 V88 H78 V48 H104 V94 H124 V70 H146 V84 H159 V127Z" fill="#14276f" />
        <g fill="#ffd166"><rect x="40" y="66" width="6" height="8" /><rect x="84" y="58" width="6" height="8" /><rect x="94" y="72" width="6" height="8" /><rect x="130" y="80" width="6" height="8" /><rect x="16" y="90" width="6" height="8" /><rect x="86" y="96" width="6" height="8" /></g>
        <circle cx="134" cy="32" r="11" fill="#fff3d6" /><circle cx="129" cy="29" r="10" fill="#0a1747" />
      </g>
      <g transform="translate(446 92)">
        <rect y="74" width="176" height="11" fill="#fffaf0" />
        <rect x="8" y="26" width="34" height="48" rx="4" fill="#e8542f" /><rect x="12" y="17" width="26" height="11" fill="#fffaf0" />
        <rect x="50" y="38" width="38" height="36" rx="4" fill="#f7a823" /><rect x="54" y="29" width="30" height="11" fill="#fffaf0" />
        <rect x="98" y="12" width="17" height="62" fill="#fffaf0" /><rect x="117" y="20" width="14" height="54" fill="#f28fb0" /><rect x="133" y="8" width="20" height="66" fill="#ffd166" />
        <rect y="178" width="176" height="11" fill="#fffaf0" />
        <path d="M14 178 V146 H56 V178Z" fill="#fffaf0" /><path d="M56 152 Q72 152 70 164 Q68 173 56 171" stroke="#fffaf0" strokeWidth="6" fill="none" />
        <path d="M96 178 L100 150 H142 L146 178Z" fill="#c9431f" /><path d="M121 152 Q86 132 92 104 Q114 114 121 138 Q122 100 148 98 Q152 130 121 152Z" fill="#57b06a" />
      </g>
      <path d="M320 0 V22" stroke="#0a1747" strokeWidth="5" /><path d="M270 50 Q276 20 320 20 Q364 20 370 50Z" fill="#f7a823" /><ellipse cx="320" cy="50" rx="50" ry="7" fill="#fff3d6" />
      <g className="body">
        <path d="M112 480 Q120 388 226 360 L320 342 L414 360 Q520 388 528 480Z" fill="#ffbf2e" />
        <path d="M262 350 Q320 408 378 350 L392 356 Q322 442 248 356Z" fill="#e59d0c" />
        <path d="M292 392 V446 M348 392 V446" stroke="#fffaf0" strokeWidth="6" strokeLinecap="round" />
      </g>
      <g className="head">
        <path d="M284 286 H356 V346 Q320 384 284 346Z" fill="#8c5231" />
        <ellipse cx="226" cy="222" rx="14" ry="23" fill="#8c5231" /><ellipse cx="414" cy="222" rx="14" ry="23" fill="#8c5231" />
        <path d="M232 190 Q234 116 320 116 Q406 116 408 190 V240 Q404 326 320 334 Q236 326 232 240Z" fill="#a9683f" />
        <path d="M232 244 Q240 318 320 334 Q400 318 408 244 Q398 276 366 272 Q320 258 274 272 Q242 276 232 244Z" fill="#7b4526" opacity="0.55" />
        <g fill="#1c1420"><circle cx="246" cy="142" r="34" /><circle cx="284" cy="112" r="38" /><circle cx="332" cy="102" r="40" /><circle cx="378" cy="120" r="36" /><circle cx="400" cy="154" r="28" /><circle cx="232" cy="172" r="22" /><circle cx="296" cy="140" r="26" /><circle cx="350" cy="138" r="24" /><circle cx="410" cy="182" r="15" /></g>
        <g fill="none" stroke="#3a2b40" strokeWidth="5" strokeLinecap="round"><path d="M262 118 q10 -16 24 -8" /><path d="M318 92 q14 -14 28 -2" /><path d="M368 112 q14 -6 20 8" /></g>
        <path d="M256 196 Q274 182 298 193 M342 193 Q366 182 384 196" stroke="#1c1420" strokeWidth="8" fill="none" strokeLinecap="round" />
        <g className="eyes"><ellipse cx="280" cy="222" rx="7.5" ry="9.5" fill="#1c1420" /><ellipse cx="360" cy="222" rx="7.5" ry="9.5" fill="#1c1420" /><circle cx="283" cy="218.5" r="2.6" fill="#fff" /><circle cx="363" cy="218.5" r="2.6" fill="#fff" /></g>
        <path d="M320 228 Q308 252 315 259 Q323 264 333 257" stroke="#7b4526" strokeWidth="5" fill="none" strokeLinecap="round" />
        <Mouth x={320} y={284} open={open} width={27} lip="#5f2b22" />
        <path d="M218 214 Q210 74 320 72 Q430 74 422 214" stroke="#fffaf0" strokeWidth="13" fill="none" />
        <rect x="203" y="192" width="32" height="66" rx="15" fill="#fffaf0" /><rect x="405" y="192" width="32" height="66" rx="15" fill="#fffaf0" />
        <path d="M221 256 Q226 312 272 312" stroke="#fffaf0" strokeWidth="5" fill="none" /><ellipse cx="277" cy="312" rx="10" ry="6" fill="#fffaf0" />
      </g>
      {/* The tortilla that keeps falling apart */}
      <g transform="translate(446 392)">
        <path d="M112 30 L214 -4" stroke="#1c1420" strokeWidth="17" strokeLinecap="round" />
        <ellipse cx="48" cy="44" rx="98" ry="29" fill="#1c1420" /><ellipse cx="48" cy="37" rx="98" ry="29" fill="#33334a" /><ellipse cx="48" cy="37" rx="84" ry="22" fill="#23233a" />
        <path d="M-22 34 L6 18 L30 22 L26 40 L-6 46Z M40 20 L82 20 L76 34 L48 38Z M36 46 L72 40 L104 36 L92 50 L54 56Z M88 22 L112 28 L98 33Z" fill="#ffd166" />
        <path d="M-10 33 l10 -6 M54 27 l12 0 M62 49 l14 -4 M12 36 l6 -5" stroke="#e59d0c" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}
