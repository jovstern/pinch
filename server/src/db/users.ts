import type { AvatarId, Language, Me } from "@pinch/shared";
import { MongoServerError, ObjectId, type Db } from "mongodb";
import { importsCollection } from "./imports.ts";
import { passwordResetsCollection } from "./passwordResets.ts";
import { recipesCollection } from "./recipes.ts";
import { sessionsCollection } from "./sessions.ts";
import { usageCollection } from "./usage.ts";

// An account (design §6, §8.3). The email is lowercase (the schema makes it so) and unique.
export type UserDocument = {
  _id: ObjectId;
  email: string;
  name: string;
  // argon2id; an account made with Google has none.
  passwordHash?: string;
  // Google's "sub", set by a Google sign-in (A4).
  googleId?: string;
  // Google's profile picture (an https address on *.googleusercontent.com), for the avatar: set by
  // each Google sign-in, which also removes it when Google has none (§8.3).
  picture?: string;
  // The interface's language (§16.1, M10); an account from before M10 has none: English.
  language?: Language;
  // The drawn avatar the user picked (D62), shown before Google's picture; none (or null, once they
  // go back to Google's) is that picture, else the dumpling.
  avatar?: AvatarId | null;
  createdAt: Date;
};

export function usersCollection(db: Db) {
  return db.collection<UserDocument>("users");
}

// What the API says about the signed-in user: never the hash.
export function toMe(user: UserDocument): Me {
  return {
    id: user._id.toHexString(),
    email: user.email,
    name: user.name,
    language: user.language ?? "en",
    avatar: user.avatar ?? null,
    ...(user.picture && { picture: user.picture }),
  };
}

// The account with this email, for the db: scripts (seed, adopt). None stops the script with a
// message that says what to do.
export async function findAccount(db: Db, email: string) {
  const user = await usersCollection(db).findOne({ email: email.trim().toLowerCase() });
  if (!user) throw new Error(`No account has the email ${email}: sign up in the app first.`);
  return user;
}

// A Google sign-in's account (design §8.3): the one with this Google id; else the one with this
// email, which Google has verified, now linked to it; else a new one, with no password. An email
// whose account is linked to another Google account can't sign in this way: "linked_elsewhere".
// Each sign-in stores Google's picture as it is now (its address can change), or removes it.
export async function googleAccount(
  db: Db,
  {
    googleId,
    email,
    name,
    picture,
    language,
  }: { googleId: string; email: string; name: string; picture?: string; language: Language },
) {
  const users = usersCollection(db);
  const returning = await users.findOneAndUpdate(
    { googleId },
    picture ? { $set: { picture } } : { $unset: { picture: "" } },
    { returnDocument: "after" },
  );
  if (returning) return returning;
  // Google has proved the email is theirs; the account's password proved nothing (anyone can sign
  // up with an email that isn't theirs and wait). So linking drops the password and ends every
  // session it made: whoever set it up is out.
  const linked = await users.findOneAndUpdate(
    { email, googleId: { $exists: false } },
    // A password account has no picture to remove.
    { $set: { googleId, ...(picture && { picture }) }, $unset: { passwordHash: "" } },
    { returnDocument: "after" },
  );
  if (linked) {
    await sessionsCollection(db).deleteMany({ userId: linked._id });
    return linked;
  }
  const user: UserDocument = {
    _id: new ObjectId(),
    email,
    name,
    googleId,
    ...(picture && { picture }),
    language,
    createdAt: new Date(),
  };
  try {
    await users.insertOne(user);
    return user;
  } catch (error) {
    // 11000, a duplicate key: the email has an account linked to another Google id, or this
    // Google id's account was made a moment ago (a sign-in in a second tab).
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    return (await users.findOne({ googleId })) ?? "linked_elsewhere";
  }
}

// Delete account (design §8.3, D54): everything the account owns, a reset link among it. The photos and pictures are in
// its recipes and imports (§5), so they go with them. Not the shared links cache (§4.6), which is
// no one's, nor the global cap's count ("all", D30). No transaction on a standalone Mongo (D9), so
// the order is what keeps a failure midway safe: the sessions first, so a request that starts after
// it can't add to what is being deleted (a save in another tab); the account last, so until then it
// can still log in and delete again. Then the sessions once more: one made by a login meanwhile
// would outlive the account (requireUser reads only the session). A request already under way when
// it starts can still add one document (a known limit, §11).
export async function deleteAccount(db: Db, userId: ObjectId) {
  const sessions = sessionsCollection(db);
  await sessions.deleteMany({ userId });
  await Promise.all([
    recipesCollection(db).deleteMany({ ownerId: userId }),
    importsCollection(db).deleteMany({ ownerId: userId }),
    usageCollection(db).deleteMany({ ownerId: userId }),
    passwordResetsCollection(db).deleteOne({ _id: userId }),
  ]);
  await usersCollection(db).deleteOne({ _id: userId });
  await sessions.deleteMany({ userId });
}
