import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FabricTextureControl } from "@/components/settings/FabricTextureControl";
import { OPEN_THEME_STUDIO_EVENT } from "@/lib/fabricTheme";
import { useAuth } from "@/lib/auth";

export default function ThemeStudioDrawer() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_THEME_STUDIO_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_THEME_STUDIO_EVENT, onOpen);
  }, []);

  if (!user) return null;

  return (
    <>
      <div className="fixed bottom-4 left-4 z-40 print:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open burlap weave and color palette studio"
          className="bg-burlap-card flex cursor-pointer items-center gap-2 border border-[var(--ink)]/25 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink shadow-md transition-transform hover:-translate-y-0.5"
        >
          <Palette className="h-3.5 w-3.5 text-oxblood" aria-hidden="true" />
          <span className="hidden sm:inline">PALETTE &amp; WEAVE</span>
          <span className="sm:hidden">THEME</span>
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl text-ink">
              AUCTUM Color Palette &amp; Burlap Weave Studio
            </DialogTitle>
            <DialogDescription className="text-sm text-slate">
              Customize your ledger colors and coffee-sack burlap textures across every desk, workbench,
              form, and dialog. Changes save automatically in this browser.
            </DialogDescription>
          </DialogHeader>
          <FabricTextureControl accent="var(--oxblood)" compact />
        </DialogContent>
      </Dialog>
    </>
  );
}
