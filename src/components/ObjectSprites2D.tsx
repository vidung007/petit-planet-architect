import React from 'react';
import type { PlacedObject } from '../types/blueprint';

export type SeasonTheme = 'meadow' | 'winter';

interface SpriteProps {
  obj: PlacedObject;
  x: number;
  y: number;
  w: number;
  h: number;
  season: SeasonTheme;
  isHighlighted: boolean;
  dimmed: boolean;
  onClick: (e: React.MouseEvent) => void;
}

/**
 * Hand-crafted top-down cozy architectural illustrations for every Petit Planet item.
 * Designed for instant visual recognition with zero cramped text boxes.
 */
export const ObjectSprite2D: React.FC<SpriteProps> = ({
  obj,
  x,
  y,
  w,
  h,
  season,
  isHighlighted,
  dimmed,
  onClick,
}) => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const isWinter = season === 'winter';
  const r = Math.min(w, h) / 2;

  const renderArtwork = () => {
    switch (obj.catalogId) {
      case 'luca_arbor':
        return (
          <g>
            {/* Radiant celestial aura */}
            <circle cx={cx} cy={cy} r={r * 1.45} fill="url(#lucaAura2D)" />
            {/* Ornate stone planter ring */}
            <circle cx={cx} cy={cy} r={r * 0.9} fill="#94a3b8" stroke="#475569" strokeWidth={1.6} />
            <circle cx={cx} cy={cy} r={r * 0.68} fill="#475569" />
            {/* Glowing crystal branches radiating out */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const len = deg % 90 === 0 ? r * 0.88 : r * 0.68;
              return (
                <g key={deg}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx + Math.cos(rad) * len}
                    y2={cy + Math.sin(rad) * len}
                    stroke="#38bdf8"
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={cx + Math.cos(rad) * len}
                    cy={cy + Math.sin(rad) * len}
                    r={3.2}
                    fill="#e0f2fe"
                  />
                </g>
              );
            })}
            <circle cx={cx} cy={cy} r={r * 0.34} fill="#0ea5e9" stroke="#bae6fd" strokeWidth={1.5} />
            <circle cx={cx} cy={cy} r={r * 0.16} fill="#ffffff" />
          </g>
        );

      case 'player_cottage':
      case 'neighbor_house': {
        const isMain = obj.catalogId === 'player_cottage';
        const roofBase = isWinter ? '#e8f1fa' : isMain ? '#c96f4b' : '#b86e58';
        const roofShade = isWinter ? '#c7d9ec' : isMain ? '#a65334' : '#94523f';
        const ridgeColor = isWinter ? '#94a3b8' : '#78350f';
        const wallTrim = '#f5e6cc';
        return (
          <g>
            {/* Soft ground drop shadow */}
            <rect x={x + 5} y={y + 6} width={w - 4} height={h - 4} rx={7} fill="rgba(15,23,42,0.28)" />
            {/* Porch / doorstep mat at bottom center */}
            <rect
              x={cx - w * 0.16}
              y={y + h - 5}
              width={w * 0.32}
              height={7}
              rx={2}
              fill="#d6a56e"
              stroke="#7c4a21"
              strokeWidth={1}
            />
            {/* Wall eave frame */}
            <rect
              x={x + 2}
              y={y + 2}
              width={w - 4}
              height={h - 5}
              rx={6}
              fill={wallTrim}
              stroke="#5c4033"
              strokeWidth={1.4}
            />
            {/* Top gabled roof half (lit) */}
            <path
              d={`M ${x + 4} ${y + 4} L ${x + w - 4} ${y + 4} L ${x + w - 4} ${cy - 1} L ${x + 4} ${cy - 1} Z`}
              fill={roofBase}
            />
            {/* Bottom gabled roof half (shaded) */}
            <path
              d={`M ${x + 4} ${cy - 1} L ${x + w - 4} ${cy - 1} L ${x + w - 4} ${y + h - 5} L ${x + 4} ${y + h - 5} Z`}
              fill={roofShade}
            />
            {/* Subtle shingle lines */}
            <line x1={x + 6} y1={y + h * 0.25} x2={x + w - 6} y2={y + h * 0.25} stroke="rgba(0,0,0,0.12)" strokeWidth={1} />
            <line x1={x + 6} y1={y + h * 0.72} x2={x + w - 6} y2={y + h * 0.72} stroke="rgba(0,0,0,0.12)" strokeWidth={1} />
            {/* Center roof ridge beam */}
            <line
              x1={x + 3}
              y1={cy - 1}
              x2={x + w - 3}
              y2={cy - 1}
              stroke={ridgeColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
            {/* Warm glowing dormer / skylight accent */}
            <rect
              x={cx - 7}
              y={cy + 4}
              width={14}
              height={8}
              rx={2}
              fill="#fde68a"
              stroke="#92400e"
              strokeWidth={1}
            />
            {/* Cozy stone chimney */}
            <rect
              x={x + w - 18}
              y={y + 8}
              width={10}
              height={10}
              rx={2}
              fill="#64748b"
              stroke="#334155"
              strokeWidth={1.2}
            />
            <rect x={x + w - 16} y={y + 10} width={6} height={6} rx={1} fill="#334155" />
          </g>
        );
      }

      case 'gazebo_pavilion':
        return (
          <g>
            {/* Octagonal shadow */}
            <polygon
              points={`${cx + 3},${y + 5} ${x + w - 3},${cy + 3} ${cx + 3},${y + h - 1} ${x + 5},${cy + 3}`}
              fill="rgba(15,23,42,0.28)"
            />
            {/* Outer flared pagoda roof */}
            <polygon
              points={`${cx},${y + 1} ${x + w - 4},${y + h * 0.22} ${x + w - 1},${cy} ${x + w - 4},${y + h * 0.78} ${cx},${y + h - 1} ${x + 4},${y + h * 0.78} ${x + 1},${cy} ${x + 4},${y + h * 0.22}`}
              fill={isWinter ? '#dbeafe' : '#8b5cf6'}
              stroke={isWinter ? '#475569' : '#4c1d95'}
              strokeWidth={1.6}
            />
            {/* Roof ribs */}
            <line x1={x + 2} y1={cy} x2={x + w - 2} y2={cy} stroke="rgba(15,23,42,0.22)" strokeWidth={1.1} />
            <line x1={cx} y1={y + 2} x2={cx} y2={y + h - 2} stroke="rgba(15,23,42,0.22)" strokeWidth={1.1} />
            <line x1={x + 6} y1={y + 6} x2={x + w - 6} y2={y + h - 6} stroke="rgba(15,23,42,0.18)" strokeWidth={1.1} />
            <line x1={x + w - 6} y1={y + 6} x2={x + 6} y2={y + h - 6} stroke="rgba(15,23,42,0.18)" strokeWidth={1.1} />
            {/* Inner tiered roof cap */}
            <circle cx={cx} cy={cy} r={r * 0.45} fill={isWinter ? '#93c5fd' : '#a78bfa'} stroke="#4c1d95" strokeWidth={1.2} />
            {/* Golden temple finial */}
            <circle cx={cx} cy={cy} r={4.2} fill="#fbbf24" stroke="#78350f" strokeWidth={1.2} />
          </g>
        );

      case 'simple_wooden_bridge': {
        const horiz = w >= h;
        const plankCount = Math.max(6, Math.round((horiz ? w : h) / 10));
        return (
          <g>
            {/* Water shadow beneath bridge */}
            <rect x={x + 2} y={y + 5} width={w - 4} height={h - 2} rx={3} fill="rgba(15,23,42,0.3)" />
            {/* Timber deck */}
            <rect
              x={x + 1}
              y={y + 2}
              width={w - 2}
              height={h - 4}
              rx={3}
              fill="#c2854d"
              stroke="#6b3e1b"
              strokeWidth={1.5}
            />
            {/* Individual wood planks */}
            {Array.from({ length: plankCount }, (_, i) =>
              horiz ? (
                <line
                  key={i}
                  x1={x + ((i + 1) * w) / (plankCount + 1)}
                  y1={y + 4}
                  x2={x + ((i + 1) * w) / (plankCount + 1)}
                  y2={y + h - 4}
                  stroke="#7c4a21"
                  strokeWidth={1.1}
                />
              ) : (
                <line
                  key={i}
                  x1={x + 4}
                  y1={y + ((i + 1) * h) / (plankCount + 1)}
                  x2={x + w - 4}
                  y2={y + ((i + 1) * h) / (plankCount + 1)}
                  stroke="#7c4a21"
                  strokeWidth={1.1}
                />
              )
            )}
            {/* Top & bottom bridge handrails + corner posts */}
            {horiz ? (
              <>
                <rect x={x} y={y + 1} width={w} height={3.5} rx={1.5} fill="#8c5425" />
                <rect x={x} y={y + h - 4.5} width={w} height={3.5} rx={1.5} fill="#8c5425" />
                {[x + 3, cx, x + w - 3].map((px, idx) => (
                  <g key={idx}>
                    <circle cx={px} cy={y + 2.8} r={2.6} fill="#fde68a" stroke="#78350f" strokeWidth={0.9} />
                    <circle cx={px} cy={y + h - 2.8} r={2.6} fill="#fde68a" stroke="#78350f" strokeWidth={0.9} />
                  </g>
                ))}
              </>
            ) : (
              <>
                <rect x={x + 1} y={y} width={3.5} height={h} rx={1.5} fill="#8c5425" />
                <rect x={x + w - 4.5} y={y} width={3.5} height={h} rx={1.5} fill="#8c5425" />
              </>
            )}
          </g>
        );
      }

      case 'simple_wooden_ramp':
        return (
          <g>
            <rect
              x={x + 1}
              y={y + 2}
              width={w - 2}
              height={h - 4}
              rx={3}
              fill="#d69e66"
              stroke="#784212"
              strokeWidth={1.4}
            />
            {/* Stepped stair treads */}
            {[0.2, 0.4, 0.6, 0.8].map((t) => (
              <line
                key={t}
                x1={x + w * t}
                y1={y + 3}
                x2={x + w * t}
                y2={y + h - 3}
                stroke="#8c5425"
                strokeWidth={1.3}
              />
            ))}
            {/* Clear directional UP chevron pointing toward the highland cliff */}
            <path
              d={`M ${cx - 8} ${cy - 4} L ${cx - 2} ${cy} L ${cx - 8} ${cy + 4} M ${cx + 1} ${cy - 4} L ${cx + 7} ${cy} L ${cx + 1} ${cy + 4}`}
              fill="none"
              stroke="#fffbeb"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );

      case 'pine_tree': {
        const darkLeaf = isWinter ? '#235949' : '#1b5e36';
        const midLeaf = isWinter ? '#2f7a62' : '#2d8649';
        const capFill = isWinter ? '#eaf5ff' : '#4ab568';
        return (
          <g>
            <ellipse cx={cx + 3} cy={cy + 4} rx={r * 0.88} ry={r * 0.82} fill="rgba(15,23,42,0.22)" />
            {/* Outer evergreen star boughs */}
            <circle cx={cx} cy={cy} r={r * 0.84} fill={darkLeaf} stroke="#143d24" strokeWidth={1.2} />
            {[0, 60, 120, 180, 240, 300].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={cx + Math.cos(rad) * (r * 0.48)}
                  cy={cy + Math.sin(rad) * (r * 0.48)}
                  r={r * 0.36}
                  fill={midLeaf}
                />
              );
            })}
            {/* Upper crown / snow cap */}
            <circle cx={cx - 1.5} cy={cy - 1.5} r={r * 0.42} fill={capFill} />
            <circle cx={cx - 2} cy={cy - 2} r={r * 0.16} fill={isWinter ? '#ffffff' : '#86efac'} />
          </g>
        );
      }

      case 'blossom_tree':
        return (
          <g>
            <ellipse cx={cx + 3} cy={cy + 4} rx={r * 0.88} ry={r * 0.82} fill="rgba(15,23,42,0.2)" />
            {/* Fluffy pink cherry blossom puffs */}
            {[
              [-0.36, -0.25, 0.48, '#f472b6'],
              [0.36, -0.22, 0.46, '#ec4899'],
              [-0.32, 0.32, 0.44, '#db2777'],
              [0.34, 0.3, 0.46, '#f472b6'],
              [0, 0, 0.52, '#f9a8d4'],
            ].map(([dx, dy, sr, col], idx) => (
              <circle
                key={idx}
                cx={cx + (dx as number) * r}
                cy={cy + (dy as number) * r}
                r={(sr as number) * r}
                fill={col as string}
                stroke={idx < 4 ? '#9d174d' : 'none'}
                strokeWidth={0.8}
              />
            ))}
            {/* Snow dusting or bright sunlit blossom highlights */}
            <circle cx={cx - r * 0.18} cy={cy - r * 0.22} r={r * 0.2} fill={isWinter ? '#ffffff' : '#fce7f3'} opacity={0.85} />
            <circle cx={cx + r * 0.2} cy={cy + r * 0.08} r={r * 0.11} fill="#ffffff" opacity={0.75} />
          </g>
        );

      case 'fruit_tree':
        return (
          <g>
            <ellipse cx={cx + 3} cy={cy + 4} rx={r * 0.86} ry={r * 0.8} fill="rgba(15,23,42,0.22)" />
            <circle cx={cx} cy={cy} r={r * 0.82} fill="#4d8f3c" stroke="#2d5a22" strokeWidth={1.2} />
            <circle cx={cx - r * 0.15} cy={cy - r * 0.15} r={r * 0.56} fill={isWinter ? '#d8e8c8' : '#74b855'} />
            {/* Bright golden fruit dots */}
            {[
              [-0.35, -0.15],
              [0.32, -0.26],
              [0.12, 0.34],
              [-0.24, 0.3],
              [0.36, 0.14],
            ].map(([dx, dy], idx) => (
              <circle
                key={idx}
                cx={cx + dx * r}
                cy={cy + dy * r}
                r={3.1}
                fill="#facc15"
                stroke="#a16207"
                strokeWidth={0.8}
              />
            ))}
          </g>
        );

      case 'crop_patch_3x3':
        return (
          <g>
            {/* Rich tilled soil bed */}
            <rect
              x={x + 2}
              y={y + 2}
              width={w - 4}
              height={h - 4}
              rx={5}
              fill="#6f472b"
              stroke="#4a2d18"
              strokeWidth={1.5}
            />
            {/* 3×3 neat crop sprouts */}
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => {
                const sx = x + ((col + 0.5) * w) / 3;
                const sy = y + ((row + 0.5) * h) / 3;
                return (
                  <g key={`${row}-${col}`}>
                    <rect
                      x={sx - 7}
                      y={sy - 5}
                      width={14}
                      height={10}
                      rx={3}
                      fill="#5a3820"
                    />
                    <circle cx={sx - 2.5} cy={sy} r={3.2} fill="#4ade80" stroke="#166534" strokeWidth={0.8} />
                    <circle cx={sx + 2.5} cy={sy - 1} r={3} fill="#22c55e" stroke="#166534" strokeWidth={0.8} />
                  </g>
                );
              })
            )}
          </g>
        );

      case 'market_stall':
        return (
          <g>
            <rect x={x + 4} y={y + 5} width={w - 4} height={h - 4} rx={5} fill="rgba(15,23,42,0.24)" />
            {/* Cozy striped awning */}
            <rect
              x={x + 2}
              y={y + 2}
              width={w - 4}
              height={h - 4}
              rx={5}
              fill="#fff7ed"
              stroke="#9a3412"
              strokeWidth={1.4}
            />
            {[0, 2, 4].map((idx) => (
              <rect
                key={idx}
                x={x + 3 + (idx * (w - 6)) / 5}
                y={y + 3}
                width={(w - 6) / 5}
                height={h - 6}
                rx={1.5}
                fill="#ea580c"
              />
            ))}
            <line x1={x + 3} y1={y + h - 7} x2={x + w - 3} y2={y + h - 7} stroke="#7c2d12" strokeWidth={1.5} />
          </g>
        );

      case 'campfire_hearth':
        return (
          <g>
            <circle cx={cx} cy={cy} r={r * 1.6} fill="url(#warmGlow2D)" pointerEvents="none" />
            {/* Stone fire ring */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={cx + Math.cos(rad) * (r * 0.65)}
                  cy={cy + Math.sin(rad) * (r * 0.65)}
                  r={4}
                  fill="#94a3b8"
                  stroke="#475569"
                  strokeWidth={0.9}
                />
              );
            })}
            {/* Crossed logs */}
            <line x1={cx - 8} y1={cy - 6} x2={cx + 8} y2={cy + 6} stroke="#78350f" strokeWidth={3.2} strokeLinecap="round" />
            <line x1={cx + 8} y1={cy - 6} x2={cx - 8} y2={cy + 6} stroke="#92400e" strokeWidth={3.2} strokeLinecap="round" />
            {/* Glowing ember flame */}
            <circle cx={cx} cy={cy} r={6.5} fill="#f97316" />
            <circle cx={cx} cy={cy} r={3.6} fill="#fef08a" />
          </g>
        );

      case 'stone_lantern':
        return (
          <g>
            <circle cx={cx} cy={cy} r={r * 2.5} fill="url(#warmGlow2D)" pointerEvents="none" />
            <rect
              x={cx - 6.5}
              y={cy - 6.5}
              width={13}
              height={13}
              rx={3}
              fill="#cbd5e1"
              stroke="#475569"
              strokeWidth={1.3}
            />
            <circle cx={cx} cy={cy} r={4} fill="#fbbf24" />
            <circle cx={cx} cy={cy} r={1.8} fill="#fffbeb" />
          </g>
        );

      case 'cafe_round_table':
        return (
          <g>
            <circle cx={cx + 2} cy={cy + 3} r={r * 0.78} fill="rgba(15,23,42,0.22)" />
            <circle cx={cx} cy={cy} r={r * 0.78} fill="#fef3c7" stroke="#b45309" strokeWidth={1.5} />
            <circle cx={cx} cy={cy} r={r * 0.56} fill="#fde68a" stroke="#d97706" strokeWidth={0.8} strokeDasharray="3 2" />
            {/* Little teacup & fruit */}
            <circle cx={cx - 4} cy={cy - 2} r={2.5} fill="#ffffff" stroke="#64748b" strokeWidth={0.7} />
            <circle cx={cx + 4} cy={cy + 2} r={2.8} fill="#e11d48" />
          </g>
        );

      case 'garden_sofa':
        return (
          <g>
            <rect x={x + 2} y={y + 3} width={w - 4} height={h - 5} rx={5} fill="#2dd4bf" stroke="#115e59" strokeWidth={1.4} />
            {/* Backrest cushion & armrests */}
            <rect x={x + 4} y={y + 4} width={w - 8} height={h * 0.35} rx={3} fill="#0f766e" />
            <line x1={cx} y1={y + h * 0.42} x2={cx} y2={y + h - 3} stroke="#0f766e" strokeWidth={1} />
          </g>
        );

      case 'outdoor_stove':
        return (
          <g>
            <rect x={x + 2} y={y + 3} width={w - 4} height={h - 5} rx={4} fill="#e2e8f0" stroke="#334155" strokeWidth={1.4} />
            <circle cx={x + w * 0.32} cy={cy} r={4} fill="#1e293b" stroke="#64748b" strokeWidth={1} />
            <circle cx={x + w * 0.68} cy={cy} r={4} fill="#1e293b" stroke="#64748b" strokeWidth={1} />
          </g>
        );

      case 'crafting_workbench':
        return (
          <g>
            <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} rx={3} fill="#b47b48" stroke="#5c3a1e" strokeWidth={1.4} />
            {/* Green cutting mat */}
            <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} rx={2} fill="#15803d" stroke="#86efac" strokeWidth={0.8} />
          </g>
        );

      case 'vending_kiosk':
        return (
          <g>
            <rect x={x + 2} y={y + 3} width={w - 4} height={h - 5} rx={4} fill="#2563eb" stroke="#1e3a8a" strokeWidth={1.4} />
            <rect x={x + 5} y={y + 5} width={w * 0.55} height={h - 9} rx={2} fill="#bae6fd" />
          </g>
        );

      case 'vintage_mailbox':
        return (
          <g>
            <circle cx={cx + 1.5} cy={cy + 2} r={7} fill="rgba(15,23,42,0.22)" />
            <circle cx={cx} cy={cy} r={7} fill="#dc2626" stroke="#7f1d1d" strokeWidth={1.3} />
            <rect x={cx - 3.5} y={cy - 1.5} width={7} height={3} rx={1} fill="#fef2f2" />
          </g>
        );

      case 'wooden_stool':
        return (
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.34} fill="#d97706" stroke="#78350f" strokeWidth={1.3} />
        );

      case 'potted_fern':
        return (
          <g>
            <circle cx={cx} cy={cy} r={6.5} fill="#15803d" stroke="#14532d" strokeWidth={1.1} />
            <circle cx={cx - 2.5} cy={cy - 2} r={3.5} fill="#4ade80" />
            <circle cx={cx + 2.5} cy={cy + 2} r={3} fill="#22c55e" />
          </g>
        );

      case 'flower_bed':
        return (
          <g>
            {[
              [-4, -3, '#818cf8'],
              [4, -2, '#38bdf8'],
              [0, 3.5, '#f472b6'],
              [-3.5, 3, '#facc15'],
              [3.5, 3.5, '#a78bfa'],
            ].map(([dx, dy, col], i) => (
              <circle key={i} cx={cx + (dx as number)} cy={cy + (dy as number)} r={2.7} fill={col as string} />
            ))}
          </g>
        );

      case 'mossy_boulder':
        return (
          <g>
            <ellipse cx={cx + 1.5} cy={cy + 2.5} rx={8} ry={6.5} fill="rgba(15,23,42,0.25)" />
            <polygon
              points={`${cx - 7},${cy + 2} ${cx - 4},${cy - 6} ${cx + 5},${cy - 5} ${cx + 8},${cy + 2} ${cx + 2},${cy + 7} ${cx - 5},${cy + 6}`}
              fill="#7c8a99"
              stroke="#475569"
              strokeWidth={1.2}
            />
            {/* Mossy top accent */}
            <ellipse cx={cx - 1.5} cy={cy - 2} rx={4.2} ry={2.8} fill={isWinter ? '#f1f5f9' : '#4ade80'} opacity={0.85} />
          </g>
        );

      case 'cliff_shrub':
        return (
          <g>
            <circle cx={cx + 1} cy={cy + 2} r={8} fill="rgba(15,23,42,0.2)" />
            <circle cx={cx - 3.5} cy={cy} r={5.2} fill={isWinter ? '#2c6b54' : '#15803d'} />
            <circle cx={cx + 3.5} cy={cy + 1} r={5} fill={isWinter ? '#388569' : '#16a34a'} />
            <circle cx={cx} cy={cy - 2.5} r={5} fill={isWinter ? '#e2f0fa' : '#4ade80'} />
          </g>
        );

      case 'palm_beach_tree':
        return (
          <g>
            <ellipse cx={cx + 3} cy={cy + 4} rx={r * 0.88} ry={r * 0.8} fill="rgba(15,23,42,0.2)" />
            {[0, 51, 102, 154, 205, 257, 308].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={cx}
                  y1={cy}
                  x2={cx + Math.cos(rad) * (r * 0.92)}
                  y2={cy + Math.sin(rad) * (r * 0.92)}
                  stroke={deg % 2 === 0 ? '#16a34a' : '#22c55e'}
                  strokeWidth={4.5}
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx={cx} cy={cy} r={4} fill="#854d0e" stroke="#451a03" strokeWidth={1} />
          </g>
        );

      case 'glenn_shop':
        return (
          <g>
            <rect x={x + 4} y={y + 5} width={w - 4} height={h - 4} rx={6} fill="rgba(15,23,42,0.26)" />
            <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} rx={6} fill="#f59e0b" stroke="#78350f" strokeWidth={1.6} />
            <rect x={x + 6} y={y + 6} width={w - 12} height={h * 0.45} rx={3} fill="#fef3c7" />
            <line x1={x + 4} y1={y + h - 8} x2={x + w - 4} y2={y + h - 8} stroke="#92400e" strokeWidth={3} />
          </g>
        );

      default:
        return (
          <rect
            x={x + 2}
            y={y + 2}
            width={w - 4}
            height={h - 4}
            rx={5}
            fill={obj.color ?? '#94a3b8'}
            stroke="#1e293b"
            strokeWidth={1.3}
          />
        );
    }
  };

  return (
    <g
      onClick={onClick}
      className="cursor-pointer"
      opacity={dimmed ? 0.28 : 1}
      style={{ transition: 'opacity 180ms ease' }}
    >
      {renderArtwork()}
      {isHighlighted && (
        <rect
          x={x - 2}
          y={y - 2}
          width={w + 4}
          height={h + 4}
          rx={7}
          fill="none"
          stroke="#facc15"
          strokeWidth={2.6}
          strokeDasharray="5 3"
        />
      )}
    </g>
  );
};
