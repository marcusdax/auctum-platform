/**
 * Settings → Map: put yourself on the member map. Use the phone's location, tap the map, or (for
 * farmers) use the centre of your mapped plots; choose hidden, approximate (≈ 5 km) or exact.
 */
import { lazy, Suspense, useEffect, useState } from "react";
import { LocateFixed } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { MapFallback } from "@/components/map/Location";
import { Btn, Cap, Err, Receipt } from "@/components/oss/kit";

const MapView = lazy(() => import("@/components/map/MapView"));

interface Mine { lat: number | null; lng: number | null; source: string | null; visibility: "hidden" | "area" | "exact"; plotCentre: { lat: number | null; lng: number | null } | null }

const VIS: [Mine["visibility"], string, string][] = [
  ["area", "APPROXIMATE", "Shown within about 5 km — buyers find your area, not your door. Recommended for farms and homes."],
  ["exact", "EXACT", "Your exact point — best for a roastery, shop or bar people visit."],
  ["hidden", "HIDDEN", "You do not appear on the map."],
];

export default function MapSettings({ accent, profileId, persona }: { accent: string; profileId: string | null; persona: string }) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [pt, setPt] = useState<{ lat: number; lng: number } | null>(null);
  const [source, setSource] = useState<"gps" | "map">("map");
  const [vis, setVis] = useState<Mine["visibility"]>("area");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const load = async () => {
    const { data } = await supabase.rpc("my_map_pin");
    const m = data as Mine | null;
    setMine(m);
    if (m) {
      setVis(m.visibility);
      setPt(m.lat != null && m.lng != null ? { lat: Number(m.lat), lng: Number(m.lng) } : null);
    }
  };
  useEffect(() => { void load(); }, []);

  if (!profileId) return <Cap>YOUR ACCOUNT HAS NO PUBLIC PROFILE YET — SAVE THE PROFILE SECTION FIRST.</Cap>;

  const useGps = () => {
    setErr(null);
    if (!navigator.geolocation) return setErr("THIS DEVICE CANNOT SHARE ITS LOCATION — TAP THE MAP INSTEAD.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPt({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }); setSource("gps"); setLocating(false); },
      () => { setErr("LOCATION PERMISSION WAS NOT GIVEN — TAP THE MAP TO PLACE YOUR PIN."); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const save = async (clear = false) => {
    setErr(null);
    setMsg(null);
    const patch = clear ? { geo_lat: null, geo_lng: null, map_visibility: vis } : { geo_lat: pt?.lat ?? null, geo_lng: pt?.lng ?? null, geo_source: source, map_visibility: vis };
    const { error } = await supabase.from("profiles").update(patch).eq("id", profileId);
    if (error) return setErr(error.message.toUpperCase());
    setMsg(clear ? "PIN REMOVED" : vis === "hidden" ? "SAVED — YOU ARE HIDDEN FROM THE MAP" : "SAVED — YOU ARE ON THE MAP");
    void load();
  };

  const centre = mine?.plotCentre?.lat != null ? { lat: Number(mine.plotCentre.lat), lng: Number(mine.plotCentre.lng) } : null;

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink">Put your {persona === "farmer" ? "farm" : persona === "consumer" ? "town" : "business"} on the member map so buyers, roasters and coffee drinkers can find you.</p>
      <div className="flex flex-wrap gap-2">
        <Btn accent={accent} onClick={useGps} disabled={locating}><span className="inline-flex items-center gap-1"><LocateFixed size={12} /> {locating ? "FINDING YOU…" : "USE MY PHONE'S LOCATION"}</span></Btn>
        {persona === "farmer" && centre && (
          <Btn onClick={() => void save(true)}>USE THE CENTRE OF MY MAPPED PLOTS</Btn>
        )}
      </div>
      <Cap>OR TAP THE MAP WHERE YOU ARE</Cap>
      <Suspense fallback={<MapFallback height={340} />}>
        <MapView pins={[]} height={340} picked={pt ?? centre} onPick={(lat, lng) => { setPt({ lat, lng }); setSource("map"); }} />
      </Suspense>
      {pt && <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">PIN {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)} · {source === "gps" ? "FROM YOUR PHONE" : "PLACED ON THE MAP"}</p>}
      {!pt && centre && <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SHOWN AT THE CENTRE OF YOUR MAPPED PLOTS</p>}

      <fieldset>
        <legend className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">WHO SEES IT</legend>
        <div className="mt-2 space-y-2">
          {VIS.map(([v, label, help]) => (
            <label key={v} className="flex cursor-pointer items-start gap-2 border border-[var(--hairline)] p-2" style={vis === v ? { borderColor: accent } : undefined}>
              <input type="radio" name="map-visibility" value={v} checked={vis === v} onChange={() => setVis(v)} className="mt-1" />
              <span><span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">{label}</span><span className="block text-sm text-slate">{help}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Btn solid accent={accent} onClick={() => void save()} disabled={!pt && vis !== "hidden" && !centre}>SAVE</Btn>
        {mine?.lat != null && <Btn onClick={() => { setPt(null); void save(true); }}>REMOVE MY PIN</Btn>}
      </div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <p className="text-xs text-slate">Farms show as “verified origin” when mapped plots and a lot with a verified origin badge back them up. Other pins say how they were set.</p>
    </div>
  );
}
