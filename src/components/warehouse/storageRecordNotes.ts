/** A short label and a sentence, shown on the card, in print and in Excel when the record isn't a saved one. */
export type RecordNote = readonly [label: string, sentence: string];
export const SAMPLE_NOTE: RecordNote = ["Sample data", "Every figure is invented and doesn't describe a real warehouse."];
export const FILE_NOTE: RecordNote = ["From your file", "These readings were not saved to AUCTUM."];
