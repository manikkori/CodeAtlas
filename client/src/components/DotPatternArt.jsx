/**
 * Subtle geometric dot-matrix SVG artwork matching the matte dark showcase cards in QDT.
 */
export default function DotPatternArt({ variant = 'orbital', className = '' }) {
  if (variant === 'spiral') {
    const dots = [];
    for (let ring = 1; ring <= 6; ring += 1) {
      const r = ring * 13;
      const count = 8 + ring * 5;
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + ring * 0.22;
        const x = 110 + Math.cos(a) * r;
        const y = 90 + Math.sin(a) * r;
        dots.push(
          <circle
            key={`${ring}-${i}`}
            cx={x.toFixed(1)}
            cy={y.toFixed(1)}
            r={ring > 4 ? 2.1 : 1.5}
            fill={ring === 5 ? '#7FC5D4' : '#94A3B8'}
            fillOpacity={0.18 + (ring / 6) * 0.52}
          />
        );
      }
    }
    return (
      <svg aria-hidden="true" viewBox="0 0 220 180" className={className} fill="none">
        {dots}
      </svg>
    );
  }

  if (variant === 'grid') {
    const dots = [];
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 9; col += 1) {
        const wave = Math.sin(col * 0.65 + row * 0.55) * 0.5 + 0.5;
        dots.push(
          <circle
            key={`${row}-${col}`}
            cx={24 + col * 21}
            cy={22 + row * 21}
            r={1.4 + wave * 2.2}
            fill={wave > 0.65 ? '#7FC5D4' : '#CBD5E1'}
            fillOpacity={0.15 + wave * 0.55}
          />
        );
      }
    }
    return (
      <svg aria-hidden="true" viewBox="0 0 220 180" className={className} fill="none">
        {dots}
      </svg>
    );
  }

  if (variant === 'layers') {
    const dots = [];
    for (let layer = 0; layer < 4; layer += 1) {
      const scale = 32 + layer * 22;
      for (let s = 0; s < 7; s += 1) {
        const t = s / 6;
        // top edge
        dots.push(
          <circle
            key={`t-${layer}-${s}`}
            cx={110 - scale + t * scale * 2}
            cy={90 - scale * 0.72}
            r={1.6}
            fill={layer === 2 ? '#7FC5D4' : '#CBD5E1'}
            fillOpacity={0.25 + layer * 0.14}
          />
        );
        // right edge
        dots.push(
          <circle
            key={`r-${layer}-${s}`}
            cx={110 + scale}
            cy={90 - scale * 0.72 + t * scale * 1.44}
            r={1.6}
            fill={layer === 2 ? '#7FC5D4' : '#CBD5E1'}
            fillOpacity={0.25 + layer * 0.14}
          />
        );
      }
    }
    return (
      <svg aria-hidden="true" viewBox="0 0 220 180" className={className} fill="none">
        {dots}
      </svg>
    );
  }

  // Default orbital ring cluster
  const orbitalDots = [];
  for (let i = 0; i < 42; i += 1) {
    const a = (i / 42) * Math.PI * 2;
    const x = 110 + Math.cos(a) * 62;
    const y = 90 + Math.sin(a) * 44;
    const highlight = i % 7 === 0 || i % 7 === 1;
    orbitalDots.push(
      <circle
        key={`o-${i}`}
        cx={x.toFixed(1)}
        cy={y.toFixed(1)}
        r={highlight ? 2.6 : 1.7}
        fill={highlight ? '#7FC5D4' : '#94A3B8'}
        fillOpacity={highlight ? 0.75 : 0.35}
      />
    );
  }
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const x = 110 + Math.cos(a) * 36;
    const y = 90 + Math.sin(a) * 26;
    orbitalDots.push(
      <circle
        key={`i-${i}`}
        cx={x.toFixed(1)}
        cy={y.toFixed(1)}
        r={1.4}
        fill="#E2E8F0"
        fillOpacity={0.28}
      />
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 220 180" className={className} fill="none">
      {orbitalDots}
    </svg>
  );
}
