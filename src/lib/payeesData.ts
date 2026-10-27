/** Payee and payout-plan data access: everything goes through the security-definer RPCs in 20261213000000_payees.sql. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { COLLECTOR_ATTESTATION, isCollector, payeeError, type LotPayoutPlan, type Payee, type PayeeInput } from "@/lib/payees";

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(payeeError(error));
  return data as T;
}

/** The signed-in farmer's own payees (masked account details), `null` while loading. */
export function usePayees() {
  const { user } = useAuth();
  const [payees, setPayees] = useState<Payee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void (async () => {
      try {
        const rows = await rpc<Payee[]>("my_payees");
        if (!alive) return;
        setPayees(rows ?? []);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setPayees([]);
        setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user, tick]);
  return { payees, error, reload };
}

export const savePayee = (i: PayeeInput) =>
  rpc<string>("save_payee", {
    p_id: i.id, p_kind: i.kind, p_display_name: i.displayName, p_legal_name: i.legalName || null, p_country: i.country.trim().toUpperCase(),
    p_rail: i.rail, p_attest: isCollector(i.kind) ? i.attest : false, p_holder: i.holderName || null, p_bank: i.bankName || null,
    p_last4: i.last4 || null, p_currency: i.currency || null, p_note: i.manualNote || null, p_default: i.makeDefault,
  });
export const deletePayee = (id: string) => rpc<void>("delete_payee", { p_id: id });
export const planLotPayouts = (lot: string) => rpc<void>("plan_lot_payouts", { p_lot: lot });
export const setLotPayee = (lot: string, payee: string) => rpc<void>("set_lot_payee", { p_lot: lot, p_payee: payee });
export const lotPayoutPlan = (lot: string) => rpc<LotPayoutPlan>("lot_payout_plan", { p_lot: lot });
export { COLLECTOR_ATTESTATION };
