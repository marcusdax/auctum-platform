/** Device-local store for Community Compositions drafts + my commitments (used until the migration is applied). */
import type { Composition, ShareKg } from "@/lib/foundry";

export const LS = "auctum.community-compositions.v1";
export const LS_COMMITS = "auctum.community-commits.v1";

export interface MyCommit {
  compositionId: string;
  title: string;
  kg: number;
  share: ShareKg;
  perKg: number;
  at: string;
  localOnly?: boolean;
}

export function readLS<T>(k: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "[]") as T[];
  } catch {
    return [];
  }
}

/** Save a locally-started composition so Market shows it even before the migration is applied. */
export function rememberComposition(c: Composition) {
  localStorage.setItem(LS, JSON.stringify([c, ...readLS<Composition>(LS).filter((x) => x.id !== c.id)]));
}

export function readMyCommits(): MyCommit[] {
  return readLS<MyCommit>(LS_COMMITS);
}

