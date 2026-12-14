import { C, mono } from './anim';

/** Line-art pieces shared by the explanation scenes. All are drawn around (0, 0) and placed with x, y. */

export function Person({
  x,
  y,
  name,
  color,
  note,
  opacity = 1,
}: {
  x: number;
  y: number;
  name: string;
  color: string;
  note?: string;
  opacity?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <circle cx={0} cy={-36} r={13} fill={C.ink} stroke={color} strokeWidth={2.5} />
      <path
        d="M -23 4 C -23 -14 -12 -19 0 -19 C 12 -19 23 -14 23 4"
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <text y={30} textAnchor="middle" fill={C.text} style={mono} fontSize={18}>
        {name}
      </text>
      {note && (
        <text y={52} textAnchor="middle" fill={C.text3} style={mono} fontSize={14}>
          {note}
        </text>
      )}
    </g>
  );
}

/** open runs from 0 (snapped shut) to 1 (shackle lifted and free on the right). */
export function Padlock({
  x,
  y,
  open = 0,
  color,
  scale = 1,
  opacity = 1,
}: {
  x: number;
  y: number;
  open?: number;
  color: string;
  scale?: number;
  opacity?: number;
}) {
  const lift = open * 9;
  const rightEnd = -13 - open * 15;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <path
        d={`M -10 -13 V ${-23 - lift} A 10 10 0 0 1 10 ${-23 - lift} V ${rightEnd}`}
        fill="none"
        stroke={color}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
      <rect x={-17} y={-13} width={34} height={27} rx={3} fill={C.ink} stroke={color} strokeWidth={2.5} />
      <circle cx={0} cy={-2} r={3} fill={color} />
      <path d="M 0 0 V 6" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    </g>
  );
}

export function Key({
  x,
  y,
  color,
  scale = 1,
  rotate = 0,
  opacity = 1,
}: {
  x: number;
  y: number;
  color: string;
  scale?: number;
  rotate?: number;
  opacity?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      <circle cx={-14} cy={0} r={7} fill="none" stroke={color} strokeWidth={3} />
      <path d="M -7 0 H 17 M 11 0 V 7 M 16 0 V 6" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

/** A small box; lid from 0 (closed) to 1 (open). */
export function Box({
  x,
  y,
  color,
  lid = 0,
  opacity = 1,
  scale = 1,
}: {
  x: number;
  y: number;
  color: string;
  lid?: number;
  opacity?: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <rect x={-25} y={-14} width={50} height={32} rx={2} fill={C.surface} stroke={color} strokeWidth={2.5} />
      <g transform={`rotate(${-lid * 38} -25 -14)`}>
        <rect x={-27} y={-22} width={54} height={9} rx={2} fill={C.elevated} stroke={color} strokeWidth={2.5} />
      </g>
    </g>
  );
}

/** A pot of paint: a rounded jar with the paint level drawn in. */
export function Pot({ x, y, fill, label, opacity = 1 }: { x: number; y: number; fill: string; label?: string; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <path d="M -22 -20 H 22 V 16 Q 22 26 12 26 H -12 Q -22 26 -22 16 Z" fill={C.ink} stroke={C.text3} strokeWidth={2} />
      <path d="M -20 -6 H 20 V 15 Q 20 24 11 24 H -11 Q -20 24 -20 15 Z" fill={fill} />
      <rect x={-25} y={-25} width={50} height={6} rx={2} fill={C.surface} stroke={C.text3} strokeWidth={2} />
      {label && (
        <text y={50} textAnchor="middle" fill={C.text2} style={mono} fontSize={15}>
          {label}
        </text>
      )}
    </g>
  );
}

/** A copy that Eve keeps: the same shape, dimmed, with a small "copy" tag. */
export function CopyTag({ x, y, opacity = 1 }: { x: number; y: number; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <rect x={-22} y={-10} width={44} height={20} rx={2} fill={C.ink} stroke={C.red} strokeWidth={1.5} />
      <text y={5} textAnchor="middle" fill={C.red} style={mono} fontSize={12}>
        copy
      </text>
    </g>
  );
}