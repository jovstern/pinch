import { z } from "zod";
import { messages } from "./messages.ts";

// Accounts (design §8.3). Emails are kept lowercase, so one address is one account whatever the
// case it's typed in.
const EmailSchema = z
  .string(messages.emailRequired)
  .trim()
  .toLowerCase()
  .min(1, messages.emailRequired)
  .pipe(z.email(messages.emailInvalid).max(254, messages.emailTooLong));

// The interface's language (design §16.1, D40): on the account, in me, and in the pinch_lang cookie.
export const LanguageSchema = z.enum(["en", "he"]);
export type Language = z.infer<typeof LanguageSchema>;

// The drawn avatars (design §14, D62), in the picker's order: each is client/public/avatars/<id>.svg.
export const AvatarSchema = z.enum([
  "dumpling",
  "leo",
  "emma",
  "ruby",
  "lina",
  "alex",
  "rose",
  "sam",
  "robin",
  "bob",
  "mia",
  "adam",
  "aria",
  "theo",
  "zoe",
  "tomato",
]);
export type AvatarId = z.infer<typeof AvatarSchema>;

// The body of POST /api/auth/signup. At least 8 characters and no other rules (§8.3); the cap
// keeps hashing cheap.
export const SignupInputSchema = z.object({
  email: EmailSchema,
  password: z
    .string(messages.passwordChoose)
    .min(8, messages.passwordTooShort)
    .max(200, messages.passwordTooLong),
  name: z
    .string(messages.nameRequired)
    .trim()
    .min(1, messages.nameRequired)
    .max(100, messages.nameTooLong),
  // The language the page was in: the new account keeps it (§16.1). None is English.
  language: LanguageSchema.optional(),
});
export type SignupInput = z.infer<typeof SignupInputSchema>;

// The body of POST /api/auth/forgot (§8.3): the email to send a reset link to.
export const ForgotInputSchema = z.object({ email: EmailSchema });
export type ForgotInput = z.infer<typeof ForgotInputSchema>;

// The body of POST /api/auth/reset: the link's token and the new password, by sign-up's rules.
// The token is 32 bytes in base64url, 43 characters; the cap keeps a huge one from being hashed.
export const ResetInputSchema = z.object({
  token: z.string().min(1).max(100),
  password: SignupInputSchema.shape.password,
});
export type ResetInput = z.infer<typeof ResetInputSchema>;

// The body of POST /api/auth/login. No minimum beyond one character, so an old short password
// isn't refused before it's checked; the same cap as signup's, so a huge one isn't hashed.
export const LoginInputSchema = z.object({
  email: EmailSchema,
  password: z
    .string(messages.passwordRequired)
    .min(1, messages.passwordRequired)
    .max(200, messages.passwordTooLong),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

// The signed-in user: what signup, login and GET /api/auth/me answer.
export const MeSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  language: LanguageSchema,
  // The drawn avatar they picked. null: none, so Google's picture, or the dumpling without one.
  avatar: AvatarSchema.nullable(),
  // Google's profile picture, for the avatar; none for an account that never signed in with Google.
  // A plain string: the server checks it at sign-in (§8.3), and the avatar's onError covers an
  // address that doesn't load; a stricter parse here would fail me, and with it the whole app.
  picture: z.string().optional(),
});
export type Me = z.infer<typeof MeSchema>;

// The body of PATCH /api/auth/me: the language or the avatar (null: back to Google's picture),
// and nothing else (a 400 for any other field, or for none).
export const MePatchSchema = z
  .strictObject({ language: LanguageSchema.optional(), avatar: AvatarSchema.nullable().optional() })
  .refine((patch) => Object.keys(patch).length > 0, { path: ["avatar"] });
export type MePatch = z.infer<typeof MePatchSchema>;

// GET /api/auth/providers: the ways to sign in besides a password. Google is on only when the
// API has its settings (§8.3).
export const ProvidersSchema = z.object({ google: z.boolean() });
export type Providers = z.infer<typeof ProvidersSchema>;
