/** "DEMO" label for seeded sample / demo-login content. Only admins ever receive such rows. */
export default function DemoPill({ className = "" }: { className?: string }) {
  return (
    <span
      className={`ml-2 inline-block border border-[var(--oxblood,#7a1f1f)] px-1.5 py-0.5 align-middle font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--oxblood,#7a1f1f)] ${className}`}
      title="Sample data — hidden from members. Admin → Demo data can delete it."
    >
      DEMO
    </span>
  );
}
