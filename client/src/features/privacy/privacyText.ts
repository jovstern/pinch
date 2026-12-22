import type { Language } from "@pinch/shared";

// The privacy page's text (design §14, D55), in both languages. Here, in the page's lazy chunk,
// not in locales/: it's the longest text in the app and almost no one opens it, so in en.ts and
// he.ts it would be on every page's first load (§16.10). Each claim is true of the code: what the
// collections keep and for how long (§6, db/), what goes to the platforms and to Gemini (§4.1,
// worker/geminiExtract.ts), the shared links cache (§4.6), the cookies (§8.3, session.ts) and the
// browser's storage. A change to any of those changes this text too.
type Section = { heading: string; text?: string; items?: readonly string[]; after?: string };
type PrivacyText = { title: string; intro: string; sections: readonly Section[] };

export const privacyText: Record<Language, PrivacyText> = {
  en: {
    title: "Privacy",
    intro:
      "Pinch saves recipes from reels. This page says what it keeps about you, who else sees it, and how to delete it. In short: only what your recipes need. No ads, no tracking, and nothing is sold.",
    sections: [
      {
        heading: "What Pinch keeps",
        items: [
          "Your account: your name, email, language and chosen avatar. With a password, Pinch keeps only a scrambled form of it (a hash), never the password itself. With Google, it keeps your Google account's ID and the address of your Google profile picture, for your avatar.",
          "Your recipes, with their pictures and the link to the post each one came from.",
          "What you send it to read: a link, text you pasted, or photos you uploaded. Photos are kept only until the recipe is read; the first one, made small, becomes the recipe's picture. The rest is deleted when you save or discard the draft, or after 7 days.",
          "How many recipes you pinched today, for the daily limit. Each day's count is deleted two days later.",
          "Your sessions: one for each browser you're logged in on, so you stay logged in. Each ends after 30 days, or when you log out.",
          "For two minutes, how many times someone tried to log in to an email or from a network address, to stop password guessing.",
          "The server's log of each request (what was asked for, when, and the answer), without passwords or cookies, to keep Pinch running and fix what breaks.",
        ],
      },
      {
        heading: "Who else sees it",
        items: [
          "Gemini, Google's AI, reads each post to write its recipe. Pinch sends it what you sent: a YouTube video's link; an Instagram, Facebook or TikTok video, which Pinch downloads, uploads to Gemini, and deletes from both once it's done (Google deletes its copy within 48 hours at the latest); the post's caption; the text you pasted; your photos. Google's terms for the Gemini API apply to what it gets.",
          "Recipes read from a link are shared. Pinch keeps the recipe it read from a post, with the post's picture, so the next person who pinches the same post gets it at once, and shows the ones people saved in All recipes, with how many saved each. That copy doesn't say who pinched it, and doesn't keep the link you pasted, only which post it is. Pasted text and photos are never shared.",
          "To read a post, Pinch opens the link you pasted at YouTube, Instagram, Facebook or TikTok, as a browser would.",
          "Your own recipes are private: no one else can see them.",
          "Apart from Gemini, those sites, and the servers Pinch runs on, no one gets your data, and Pinch never sells it.",
        ],
      },
      {
        heading: "Cookies and storage",
        text: "Pinch has no analytics, no ads and no trackers, and loads nothing from other sites but your Google profile picture. Its cookies:",
        items: [
          "pinch_session keeps you logged in, for 30 days or until you log out. The page's scripts can't read it.",
          "pinch_signed_in tells the page you're logged in before it asks. It holds no secret.",
          "pinch_lang remembers your language, for a year.",
          "pinch_google lasts as long as a Google sign-in, ten minutes at most.",
        ],
        after:
          "In your browser, Pinch also remembers your theme (Light or Dark), in that tab only, until it's back or the tab is closed, a recipe you were writing while you went to sign in with Google, and a note that stops a page from reloading itself over and over after an update.",
      },
      {
        heading: "How long",
        text: "Your account and recipes stay until you delete them. What you sent to read goes within 7 days, sessions after 30, daily counts after two. A recipe or draft you delete can be undone for a moment, and is gone for good about an hour later. Deleting your account can't be undone.",
      },
      {
        heading: "Deleting your account",
        text: "Open the menu on your avatar, in the top corner, and choose Delete account…: it deletes your account, recipes, drafts, daily counts and sessions, at once and for good. Only the shared recipes read from posts stay, as they never said who you are, and the server's log, which never names an account.",
      },
    ],
  },
  // No gendered imperatives, as he.ts: an action in the infinitive or the passive.
  he: {
    title: "פרטיות",
    intro:
      "Pinch שומר מתכונים מסרטונים. כאן כתוב מה הוא שומר עליך, מי עוד רואה את זה ואיך מוחקים. בקצרה: רק מה שהמתכונים צריכים. בלי פרסומות, בלי מעקב, ושום דבר לא נמכר.",
    sections: [
      {
        heading: "מה Pinch שומר",
        items: [
          "החשבון: השם, האימייל, השפה והאווטאר שנבחר. בהרשמה עם סיסמה נשמרת רק גרסה מעורבלת שלה (hash), אף פעם לא הסיסמה עצמה. בהתחברות עם Google נשמרים המזהה של חשבון ה‑Google והכתובת של תמונת הפרופיל, בשביל האווטאר.",
          "המתכונים, עם התמונות שלהם והקישור לפוסט שממנו הגיע כל אחד.",
          "מה ששולחים ל‑Pinch לקריאה: קישור, טקסט שהודבק או תמונות שהועלו. התמונות נשמרות רק עד שהמתכון נקרא; הראשונה, בגודל קטן, הופכת לתמונה של המתכון. כל השאר נמחק כשהטיוטה נשמרת או נמחקת, או אחרי 7 ימים.",
          "כמה מתכונים נשמרו היום, בשביל המכסה היומית. הספירה של כל יום נמחקת יומיים אחר כך.",
          "החיבורים: אחד לכל דפדפן מחובר, כדי להישאר מחוברים. כל חיבור נגמר אחרי 30 ימים או בהתנתקות.",
          "למשך שתי דקות: כמה ניסיונות התחברות היו לכל אימייל ומכל כתובת רשת, כדי לעצור ניחוש של סיסמאות.",
          "יומן השרת של כל בקשה (מה התבקש, מתי ומה הייתה התשובה), בלי סיסמאות ובלי עוגיות, כדי ש‑Pinch ימשיך לעבוד ואפשר יהיה לתקן תקלות.",
        ],
      },
      {
        heading: "מי עוד רואה",
        items: [
          "Gemini, הבינה המלאכותית של Google, קורא כל פוסט וכותב ממנו את המתכון. Pinch שולח אליו את מה שנשלח: קישור לסרטון ב‑YouTube; סרטון מ‑Instagram, מ‑Facebook או מ‑TikTok, ש‑Pinch מוריד, מעלה ל‑Gemini ומוחק משניהם בסוף (Google מוחקת את העותק שלה תוך 48 שעות לכל היותר); הכיתוב של הפוסט; הטקסט שהודבק; התמונות. על מה ש‑Gemini מקבל חלים התנאים של Google ל‑Gemini API.",
          "מתכונים מקישורים משותפים. Pinch שומר את המתכון שקרא מפוסט, עם התמונה שלו, כדי שמי ששומר את אותו הפוסט אחר כך יקבל אותו מיד, ומציג את אלה ששמרו ב„כל המתכונים”, עם מספר השומרים של כל אחד. העותק הזה לא אומר מי שמר אותו ולא שומר את הקישור שהודבק, רק איזה פוסט זה. טקסט שהודבק ותמונות שהועלו אף פעם לא משותפים.",
          "כדי לקרוא פוסט, Pinch פותח את הקישור שהודבק ב‑YouTube, ב‑Instagram, ב‑Facebook או ב‑TikTok, כמו דפדפן.",
          "המתכונים שלך פרטיים: אף אחד אחר לא יכול לראות אותם.",
          "חוץ מ‑Gemini, מהאתרים האלה ומהשרתים ש‑Pinch רץ עליהם, אף אחד לא מקבל את המידע, ו‑Pinch אף פעם לא מוכר אותו.",
        ],
      },
      {
        heading: "עוגיות ואחסון",
        text: "ב‑Pinch אין כלי ניתוח, אין פרסומות ואין מעקב, והוא לא טוען שום דבר מאתרים אחרים חוץ מתמונת הפרופיל ב‑Google. העוגיות שלו:",
        items: [
          "pinch_session שומרת על החיבור, ל‑30 ימים או עד ההתנתקות. הסקריפטים של הדף לא יכולים לקרוא אותה.",
          "pinch_signed_in אומרת לדף שיש חיבור, עוד לפני שהוא שואל. אין בה שום סוד.",
          "pinch_lang זוכרת את השפה, לשנה.",
          "pinch_google נשארת רק בזמן ההתחברות עם Google, עשר דקות לכל היותר.",
        ],
        after:
          "בדפדפן Pinch זוכר גם את המראה (בהיר או כהה), רק בלשונית הזאת, עד שהוא חוזר או שהלשונית נסגרת, מתכון שנכתב בזמן ההתחברות עם Google, ופתק קטן שמונע מדף לטעון את עצמו שוב ושוב אחרי עדכון.",
      },
      {
        heading: "כמה זמן",
        text: "החשבון והמתכונים נשארים עד שמוחקים אותם. מה שנשלח לקריאה נמחק תוך 7 ימים, חיבורים אחרי 30, הספירות היומיות אחרי יומיים. מחיקה של מתכון או טיוטה אפשר לבטל לרגע קצר, ובערך שעה אחר כך הם נעלמים לגמרי. מחיקת החשבון היא סופית.",
      },
      {
        heading: "מחיקת החשבון",
        text: "בתפריט של האווטאר, בפינה העליונה, בוחרים „למחוק את החשבון…”. זה מוחק את החשבון, המתכונים, הטיוטות, הספירות היומיות והחיבורים, מיד ולתמיד. נשארים רק המתכונים המשותפים שנקראו מפוסטים, כי הם אף פעם לא אמרו מי שמר אותם, ויומן השרת, שאף פעם לא מציין חשבון.",
      },
    ],
  },
};
