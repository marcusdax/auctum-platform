import { db } from "./index.ts";
import { users, type UserRecord } from "./schema.ts";

export interface FirebaseIdentity {
  uid: string;
  email: string;
  displayName?: string | null;
}

export async function getOrCreateUser(
  identity: FirebaseIdentity,
  opts?: { personaTier?: string; currency?: string }
): Promise<UserRecord> {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: identity.uid,
        email: identity.email,
        displayName: identity.displayName ?? null,
        personaTier: opts?.personaTier ?? "farmer",
        currency: opts?.currency ?? "USD",
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: identity.email,
          displayName: identity.displayName ?? undefined,
          ...(opts?.personaTier ? { personaTier: opts.personaTier } : {}),
          ...(opts?.currency ? { currency: opts.currency } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    throw new Error("Failed to sync user profile in database", { cause: error });
  }
}
