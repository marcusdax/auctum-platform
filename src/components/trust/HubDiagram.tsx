import { motion } from "framer-motion";

/**
 * trust.md S1 — the hub diagram. Four small outlined nodes at compass points
 * (FARMER green · ROASTER teal · SHOP navy ring · CONSUMER purple), each
 * connected by a hairline down to the central seal: TRUST — THE HUB.
 * Nodes fade in, then hairlines draw (stroke-dashoffset), staggered.
 */

const NODES = [
  { id: "FARMER", color: "var(--c-farmer)", cx: 240, cy: 46, labelDx: 0, labelDy: -22 },
  { id: "ROASTER", color: "var(--c-roaster)", cx: 424, cy: 205, labelDx: 0, labelDy: 42 },
  { id: "SHOP", color: "#3f66a8", cx: 240, cy: 364, labelDx: 0, labelDy: 46 },
  { id: "CONSUMER", color: "var(--c-consumer)", cx: 56, cy: 205, labelDx: 0, labelDy: 42 },
] as const;

const CENTER = { x: 240, y: 205 };
const NODE_R = 26;
const SEAL_R = 46;

export default function HubDiagram() {
  return (
    <figure className="mx-auto w-full max-w-[480px]" aria-label="Trust hub diagram — feeds all four personas">
      <svg viewBox="0 0 480 410" className="w-full" role="img" aria-label="The Auctum hub: farmers, roasters, shops and coffee drinkers connected through one verification ledger">
        {/* hairlines from each node to the central seal — draw in, staggered */}
        {NODES.map((n, i) => {
          const dx = CENTER.x - n.cx;
          const dy = CENTER.y - n.cy;
          const len = Math.hypot(dx, dy);
          const ux = dx / len;
          const uy = dy / len;
          return (
            <motion.line
              key={`line-${n.id}`}
              x1={n.cx + ux * (NODE_R + 4)}
              y1={n.cy + uy * (NODE_R + 4)}
              x2={CENTER.x - ux * (SEAL_R + 6)}
              y2={CENTER.y - uy * (SEAL_R + 6)}
              stroke="var(--hairline-dark)"
              strokeWidth="1"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8, delay: 0.5 + i * 0.15, ease: "linear" }}
            />
          );
        })}

        {/* compass nodes */}
        {NODES.map((n, i) => (
          <motion.g
            key={n.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: i * 0.12 }}
          >
            <circle cx={n.cx} cy={n.cy} r={NODE_R} fill="none" stroke={n.color} strokeWidth="1.5" />
            <circle cx={n.cx} cy={n.cy} r={3} fill={n.color} />
            <text
              x={n.cx + n.labelDx}
              y={n.cy + n.labelDy}
              textAnchor="middle"
              fontFamily="'IBM Plex Mono', monospace"
              fontSize="10"
              letterSpacing="2"
              fill={n.color}
            >
              {n.id}
            </text>
          </motion.g>
        ))}

        {/* central seal — TRUST — THE HUB */}
        <motion.g
          className="animate-seal-spin"
          style={{ transformOrigin: `${CENTER.x}px ${CENTER.y}px` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.35 }}
        >
          <circle cx={CENTER.x} cy={CENTER.y} r={SEAL_R} fill="none" stroke="var(--parchment)" strokeWidth="1.2" strokeDasharray="4 5" />
          <circle cx={CENTER.x} cy={CENTER.y} r={SEAL_R - 9} fill="none" stroke="var(--parchment)" strokeWidth="0.8" strokeDasharray="2 4" />
          <path
            d={`M${CENTER.x} ${CENTER.y - 22} L${CENTER.x + 4} ${CENTER.y - 4} L${CENTER.x} ${CENTER.y} L${CENTER.x - 4} ${CENTER.y - 4} Z`}
            fill="var(--parchment)"
          />
          <line x1={CENTER.x} y1={CENTER.y} x2={CENTER.x} y2={CENTER.y + 24} stroke="var(--parchment)" strokeWidth="1" />
        </motion.g>
        <motion.text
          x={CENTER.x}
          y={CENTER.y + SEAL_R + 22}
          textAnchor="middle"
          fontFamily="'IBM Plex Mono', monospace"
          fontSize="10"
          letterSpacing="2.4"
          fill="var(--parchment)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 1.1 }}
        >
          TRUST — THE HUB
        </motion.text>
      </svg>
      <figcaption className="caption mt-4 text-center !text-[var(--sage)]">FEEDS ALL FOUR · GATED BY NONE</figcaption>
    </figure>
  );
}
