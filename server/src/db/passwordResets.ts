import type { Db, ObjectId } from "mongodb";

// A link to set a new password (design §6, §8.3, D33). The email holds a random token; the
// database keeps only its SHA-256, as a session's (hashToken).
export type PasswordResetDocument = {
  // The user's id: one live link per account, so asking again replaces it.
  _id: ObjectId;
  tokenHash: string;
  createdAt: Date;
  // Deleted by the TTL index once passed; until then, the reset checks it.
  expiresAt: Date;
};

export const RESET_MS = 60 * 60_000;

export function passwordResetsCollection(db: Db) {
  return db.collection<PasswordResetDocument>("passwordResets");
}
