/**
 * Built-in field forms (ODK Collect XLSForm semantics, src/lib/xlsform.ts).
 * They are the shared versions in public.form_definitions — seeded by
 * scripts/gen-forms-migration.ts — that both the web form and real ODK Collect
 * phones download (supabase/functions/odk). A co-op can publish its own
 * versions; a submission always records the version it was made with.
 */
import { CONSTANTS, MOISTURE_BAND } from "./education/policy.ts";
import type { SurveyRow } from "./xlsform.ts";

export interface FormDefinition {
  form_id: string;
  version: number;
  title: string;
  survey: SurveyRow[];
}

export const HARVEST_FORM: FormDefinition = {
  form_id: "harvest",
  version: 2,
  title: "Harvest log",
  survey: [
    { type: "select_one", name: "plot", label: "Plot", required: true, choices: [] },
    { type: "date", name: "harvest_date", label: "Harvest date", required: true, constraint: ". <= ${today_iso}", constraint_message: "Harvest date cannot be in the future." },
    {
      type: "select_one",
      name: "stage",
      label: "What are you weighing?",
      required: true,
      choices: [
        { value: "cherry", label: "Fresh cherry" },
        { value: "parchment", label: "Wet parchment" },
        { value: "dried", label: "Dried green / dry parchment" },
      ],
    },
    { type: "decimal", name: "weight_kg", label: "Weight (kg)", required: true, constraint: ". > 0 and . <= 5000", constraint_message: "Weight must be between 0 and 5,000 kg per entry." },
    { type: "decimal", name: "brix", label: "Cherry Brix (°Bx)", relevant: "${stage} = 'cherry'", constraint: ". >= 5 and . <= 35", constraint_message: "Brix outside 5–35 — re-check the refractometer.", hint: "Ripe red cherry usually reads 18–26." },
    { type: "decimal", name: "ph", label: "Ferment pH", relevant: "${stage} != 'dried'", constraint: ". >= 2.5 and . <= 7.5", constraint_message: "pH outside 2.5–7.5 — re-calibrate the probe." },
    { type: "decimal", name: "temp_c", label: "Ferment / bed temperature (°C)", constraint: ". >= -5 and . <= 60", constraint_message: "Temperature outside −5–60 °C." },
    // the Exhibit A band and the floor come from the education policy module — one edit changes form, QC and training
    { type: "decimal", name: "moisture_pct", label: "Moisture (%)", relevant: "${stage} != 'cherry'", required: true, constraint: `if(\${stage} = 'dried', . >= ${MOISTURE_BAND.min} and . <= ${MOISTURE_BAND.max}, . >= ${MOISTURE_BAND.min} and . <= 60)`, constraint_message: `Dried coffee must read ${MOISTURE_BAND.min}–${MOISTURE_BAND.max}% before bagging (Revenue Share Exhibit A).` },
    {
      type: "select_multiple",
      name: "defects",
      label: "Defects seen (tick all)",
      relevant: "${stage} != 'cherry'",
      choices: [
        { value: "insect", label: "Insect damage" },
        { value: "mould", label: "Mould" },
        { value: "black", label: "Black beans" },
        { value: "broken", label: "Broken / chipped" },
        { value: "foreign", label: "Stones, sticks" },
      ],
    },
    { type: "geopoint", name: "gps", label: "Where was this weighed? (GPS)", hint: "Optional — fixes the harvest to the plot for EUDR evidence." },
    { type: "image", name: "photo", label: "Photo of the load or the scale", hint: "Optional — stored with the record as evidence." },
    { type: "begin_repeat", name: "pickers", label: "Pickers paid for this load" },
    { type: "text", name: "picker_name", label: "Picker", required: true },
    { type: "decimal", name: "picker_kg", label: "Kg picked", required: true, constraint: ". > 0 and . <= 500", constraint_message: "0–500 kg per picker." },
    { type: "end_repeat", name: "pickers_end", label: "" },
    { type: "calculate", name: "pickers_kg", label: "Kg picked in total", calculation: "sum(${picker_kg})" },
    { type: "calculate", name: "green_lb", label: "Green-equivalent lb", relevant: "${stage} = 'dried'", calculation: "round(${weight_kg} * 2.20462, 1)" },
    { type: "calculate", name: "floor_usd", label: `Floor value @ $${CONSTANTS.floorPerLb}/lb`, relevant: "${stage} = 'dried'", calculation: `round(\${green_lb} * ${CONSTANTS.floorPerLb}, 2)` },
    { type: "text", name: "note", label: "Note", constraint: "string-length(.) <= 280", constraint_message: "Keep notes to 280 characters." },
  ],
};

/** farmOS fermentation series: one record with timed readings (hours, °C, pH, °Bx). */
export const FERMENTATION_FORM: FormDefinition = {
  form_id: "fermentation",
  version: 1,
  title: "Fermentation log",
  survey: [
    { type: "select_one", name: "plot", label: "Plot", required: true, choices: [] },
    { type: "date", name: "started", label: "Fermentation started", required: true, constraint: ". <= ${today_iso}", constraint_message: "Cannot start in the future." },
    {
      type: "select_one",
      name: "method",
      label: "Method",
      required: true,
      choices: [
        { value: "washed", label: "Washed (open tank)" },
        { value: "anaerobic", label: "Anaerobic (sealed)" },
        { value: "honey", label: "Honey" },
        { value: "natural", label: "Natural" },
        { value: "cold_front", label: "Cold-front (R-23)" },
      ],
    },
    { type: "begin_repeat", name: "readings", label: "Readings" },
    { type: "integer", name: "hour", label: "Hours since start", required: true, constraint: ". >= 0 and . <= 400", constraint_message: "0–400 h." },
    { type: "decimal", name: "temp", label: "Temperature (°C)", required: true, constraint: ". >= -5 and . <= 60", constraint_message: "−5–60 °C." },
    { type: "decimal", name: "reading_ph", label: "pH", constraint: ". >= 2.5 and . <= 7.5", constraint_message: "2.5–7.5." },
    { type: "decimal", name: "reading_brix", label: "Brix (°Bx)", constraint: ". >= 0 and . <= 35", constraint_message: "0–35 °Bx." },
    { type: "end_repeat", name: "readings_end", label: "" },
    { type: "calculate", name: "reading_count", label: "Readings recorded", calculation: "count(${hour})" },
    { type: "text", name: "note", label: "Note", constraint: "string-length(.) <= 280", constraint_message: "Keep notes to 280 characters." },
  ],
};

export const BUILT_IN_FORMS: FormDefinition[] = [HARVEST_FORM, FERMENTATION_FORM];
