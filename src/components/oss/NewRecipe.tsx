/**
 * "Create your first recipe" — one control used by Recipe Versioning (Versions tab), Flavor Foundry (Roast tab)
 * and, through the same createRecipe, Artisan Import. A recipe is the container versions chain onto; without one a
 * new roaster has nowhere to save a roast.
 *
 *  - `empty`: the roaster has no recipes yet. Shows an explanation, a name field and a primary button.
 *  - otherwise: a compact "+ New recipe" disclosure that sits next to the recipe picker.
 * RLS: the insert is `owner_id = the signed-in profile` (policy "write recipes"), so it works for any new account
 * and can never create a recipe for someone else. Signed-out visitors are sent to sign in instead.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Btn, Cap, Err, In } from "@/components/oss/kit";
import { DEFAULT_RECIPE_NAME, RECIPE_NAME_MAX, checkRecipeName } from "@/lib/recipeName";

export function NewRecipe({
  existing,
  onCreate,
  signedIn,
  empty = false,
  accent = "var(--c-roaster)",
}: {
  existing: readonly string[];
  /** Resolves to the new recipe id, or null when the write failed. */
  onCreate: (name: string) => Promise<string | null>;
  signedIn: boolean;
  empty?: boolean;
  accent?: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!signedIn)
    return (
      <p data-testid="new-recipe-signin" className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
        <Link to="/account" className="underline">Sign in</Link> to create a recipe and chain roast versions onto it.
      </p>
    );

  const submit = async () => {
    const chk = checkRecipeName(name || (empty ? DEFAULT_RECIPE_NAME : ""), existing);
    if (!chk.ok) return setErr(chk.error);
    setBusy(true);
    setErr(null);
    const rid = await onCreate(chk.name);
    setBusy(false);
    if (!rid) return setErr("Could not create the recipe. Check your connection and try again.");
    setName("");
    setOpen(false);
  };

  const form = (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <In
        aria-label="New recipe name"
        placeholder={empty ? `e.g. ${DEFAULT_RECIPE_NAME} · House espresso` : "Recipe name, e.g. Washed Ethiopia filter"}
        value={name}
        maxLength={RECIPE_NAME_MAX}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }}
        className="min-w-[200px] max-w-[320px] flex-1"
      />
      <Btn accent={accent} solid onClick={() => void submit()} disabled={busy}>{busy ? "CREATING…" : empty ? "CREATE YOUR FIRST RECIPE" : "CREATE RECIPE"}</Btn>
      {!empty && <Btn accent={accent} onClick={() => { setOpen(false); setErr(null); }}>CANCEL</Btn>}
      <Err msg={err} />
    </div>
  );

  if (empty)
    return (
      <div data-testid="new-recipe-empty" className="mb-6 border border-dashed border-[var(--hairline)] p-4">
        <Cap>NO RECIPES YET</Cap>
        <p className="mt-2 max-w-[56ch] font-sans text-sm text-ink">
          A recipe is the roast you keep refining, such as “House espresso”. Every save adds a version to it, chained to the one before. Name your first one and you can start saving from Flavor Foundry, Artisan imports and the Versions tab.
        </p>
        {form}
      </div>
    );

  return (
    <div>
      {!open ? (
        <Btn accent={accent} onClick={() => setOpen(true)}>＋ NEW RECIPE</Btn>
      ) : (
        form
      )}
    </div>
  );
}
