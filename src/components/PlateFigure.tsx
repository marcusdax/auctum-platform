import WaxSeal from "@/components/WaxSeal";

interface PlateFigureProps {
  src: string;
  caption: string;
  /** 4:3, 3:2 or 4:5 only (§5.10) */
  ratio?: "4/3" | "3/2" | "4/5";
  withSeal?: boolean;
  className?: string;
}

/**
 * §5.10 PlateFigure — framed photography: 1px ink border, 12px parchment mat,
 * mono caption strip below, optional wax seal overlapping top-right at −16px.
 */
export default function PlateFigure({
  src,
  caption,
  ratio = "4/3",
  withSeal = true,
  className = "",
}: PlateFigureProps) {
  return (
    <figure className={`relative ${className}`}>
      <div className="border border-[var(--ink)] bg-[var(--parchment)] p-3">
        <img
          src={src}
          alt={caption}
          loading="lazy"
          className="block w-full object-cover"
          style={{ aspectRatio: ratio }}
        />
      </div>
      {withSeal && (
        <span className="absolute -right-4 -top-4">
          <WaxSeal variant="light" size={56} />
        </span>
      )}
      <figcaption className="caption mt-2">{caption}</figcaption>
    </figure>
  );
}
