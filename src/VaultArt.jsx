import React from 'react';

export function VaultMark() {
  return <svg className="vault-mark" width="34" height="36" viewBox="0 0 34 36" aria-hidden="true">
    <path fill="currentColor" d="M17 0 32 8.5v17L20 32.6V21a6.5 6.5 0 1 0-6 0v11.6L2 25.5v-17Z"/>
    <path fill="currentColor" d="M15.5 34V18.2a3.2 3.2 0 1 1 3 0V34L17 35Z"/>
  </svg>;
}

// A fan of curves creates the mesh. Only the enclosing layer moves.
const contours = Array.from({ length: 48 }, (_, index) => {
  const t = index / 47;
  return <path key={index} opacity={0.22 + 0.58 * (1-t)}
    d={`M0 ${126 - 90*t}
        C165 ${134 - 36*t} ${215 + 80*t} ${28 + 150*t} ${360 + 60*t} ${75 + 43*t}
        S${547 - 95*t} ${156 - 95*t} ${688 + 97*t} ${56 + 41*t}
        S${850 + 125*t} ${74 + 140*t} 1050 ${54 - 55*t}`}/>;
});

export function Wave({ paused }) {
  return <div className={`ambient-background ${paused ? 'is-paused' : ''}`} aria-hidden="true">
    <svg className="orb-mint" viewBox="0 0 1000 160" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id="thread">
          <stop stopColor="#b6ff69" stopOpacity="0"/>
          <stop offset=".32" stopColor="#a5dc60" stopOpacity=".58"/>
          <stop offset=".52" stopColor="#648735" stopOpacity=".7"/>
          <stop offset=".74" stopColor="#c2fc68"/>
          <stop offset="1" stopColor="#94bd54" stopOpacity=".34"/>
        </linearGradient>
        <pattern id="points" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r=".8" fill="#d7f7a8" opacity=".24"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#points)"/>
      <g stroke="url(#thread)" strokeWidth=".85">{contours}</g>
      <g stroke="#d2ff77" opacity=".8">
        <path d="M327 38h7m-3.5 -3.5v7M609 65h7m-3.5 -3.5v7M901 60h7m-3.5 -3.5v7M798 128h7m-3.5 -3.5v7"/>
      </g>
    </svg>
  </div>;
}
