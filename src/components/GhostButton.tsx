import { Link } from "react-router-dom";
import type { ReactNode } from "react";

interface GhostButtonProps {
  to?: string;
  href?: string;
  variant?: "light" | "dark";
  /** tier-color border override for persona surfaces (e.g. var(--c-farmer)) */
  accent?: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * §5.9 GhostButton — transparent, 1px border, mono uppercase label + →.
 * Hover fills border color at 8% and nudges the arrow 4px.
 */
export default function GhostButton({
  to,
  href,
  variant = "light",
  accent,
  children,
  className = "",
  onClick,
}: GhostButtonProps) {
  const style = accent
    ? ({ borderColor: accent, color: accent } as const)
    : undefined;
  const classes = `ghost-btn ${accent ? "" : variant === "dark" ? "ghost-btn-dark" : "ghost-btn-light"} ${className}`;
  const inner = (
    <>
      <span>{children}</span>
      <span className="ghost-arrow" aria-hidden="true">
        →
      </span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className={classes} style={style} onClick={onClick}>
        {inner}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} style={style} onClick={onClick}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" className={classes} style={style} onClick={onClick}>
      {inner}
    </button>
  );
}
