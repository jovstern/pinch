import { messages } from "@pinch/shared";

// Every word the interface says, in English (design §16.3, D39): one object, keys grouped by
// area. Its own chunk, as Hebrew's: fetched only by a page in English. Hebrew (he.ts) has the
// same keys, which tsc checks. A plural is written whole in each form (_one, _other), and
// i18next picks one by count. The strings move here area by area (M10's slices); the rest are
// still in the components.
export const en = {
  // The app's frame: the logo, the tabs, Write a recipe and the avatar's menu (Header, UserMenu).
  header: {
    home: "Pinch, Add recipe",
    nav: "Main",
    addRecipe: "Add recipe",
    // After the tab's count, for a screen reader: "Add recipe 2 in the queue".
    inQueue: "in the queue",
    myRecipes: "My recipes",
    allRecipes: "All recipes",
    writeRecipe: "Write a recipe",
    account: "Your account",
    // The drawn avatars (AvatarPicker, D62): the chosen one's name shows beside the label;
    // screen readers hear each one's name with what is drawn.
    avatar: "Avatar",
    avatarNames: {
      dumpling: "Dumpling",
      leo: "Leo",
      emma: "Emma",
      ruby: "Ruby",
      lina: "Lina",
      alex: "Alex",
      rose: "Rose",
      sam: "Sam",
      robin: "Robin",
      bob: "Bob",
      mia: "Mia",
      adam: "Adam",
      aria: "Aria",
      theo: "Theo",
      zoe: "Zoe",
      tomato: "Tomato",
    },
    avatars: {
      dumpling: "Dumpling",
      leo: "Leo, cook with a moustache and a chef's hat",
      emma: "Emma, cook with dark curls and a mustard headscarf",
      ruby: "Ruby, cook with a ginger bob and a chef's hat",
      lina: "Lina, cook with a teal hijab",
      alex: "Alex, cook with black hair and a red headband",
      rose: "Rose, cook with a grey bun and red glasses",
      sam: "Sam, cook with a dark beard and a chef's hat",
      robin: "Robin, cook with short blonde hair and a green kerchief",
      bob: "Bob, bald cook with a brown beard",
      mia: "Mia, cook with a black bob and a fringe",
      adam: "Adam, cook with a red beret",
      aria: "Aria, cook with long blonde hair",
      theo: "Theo, cook with long locs tied up and a full beard",
      zoe: "Zoe, cook with short pink hair",
      tomato: "Tomato",
    },
    language: "Language",
    // The theme's choices (lib/theme.ts): the system's, or one of the two always.
    theme: "Theme",
    themeSystem: "System",
    themeLight: "Light",
    themeDark: "Dark",
    logOut: "Log out",
  },
  // Delete account, in the avatar's menu (DeleteAccountDialog, D54): the question counts the
  // recipes that go with it; until the count is in, "all your recipes".
  account: {
    delete: "Delete account…",
    deleteQuestion_zero: "Delete your account?",
    deleteQuestion_one: "Delete your account and your 1 recipe?",
    deleteQuestion_other: "Delete your account and all {{count}} recipes?",
    deleteQuestionAll: "Delete your account and all your recipes?",
    cantUndo: "This can't be undone.",
    couldntDelete: "It couldn't be deleted. Try again.",
    keepIt: "Keep my account",
    deleteIt: "Delete account",
    deleting: "Deleting…",
  },
  // The frame's own pages: an address with nothing at it, and a page that failed to render
  // (NotFoundPage, ErrorBoundary).
  frame: {
    notFound: "Page not found",
    nothingHere: "There is nothing at this address.",
    backToRecipes: "Back to My recipes",
    didntLoad: "This page didn't load",
    checkAndReload: "Check your connection, then reload the page.",
    reload: "Reload",
  },
  // All recipes (design §14.1, D61).
  explore: {
    // Under the page's title (PageTitle), as recipes.intro: what it's for.
    intro: "Recipes people saved from posts, to look through and make your own.",
    order: "Order",
    popular: "Popular",
    newest: "Newest",
    language: "Language",
    pageLanguage: "English",
    allLanguages: "All languages",
    // A no-break space: the count never wraps away from its word (design §16.9, as a number and
    // its unit).
    savedBy_one: "1\u00A0saved",
    savedBy_other: "{{count}}\u00A0saved",
    loading: "Loading the recipes…",
    couldntLoad: "We couldn't load All recipes",
    nothingYet: "No recipes here yet",
    nothingYetLine: "When people save recipes from posts, they show up here.",
    noneInLanguage: "No recipes in English yet",
    noneInLanguageLine: "There are some in other languages.",
    showAllLanguages: "Show all languages",
    // A preview whose post nobody has saved any more (or never did): its own page, not "Page not
    // found", and the way back to the shelf it came from.
    gone: "This recipe isn't shared any more",
    goneLine: "Nobody has it saved now. There are others in All recipes.",
    backToAll: "Back to All recipes",
    // A post the user has a copy of: its card's mark (read out, a ✓ on screen), and on its
    // preview the link to their recipe in place of Save.
    inMine: "In My recipes",
    openMine: "Open in My recipes",
  },
  // Log in, Sign up and the session's error (SessionError), with what a failed submit says
  // (submitError). A field's own messages are the shared schemas' (validation, design §16.7).
  auth: {
    // The pages' headings and titles: a name, where the buttons say the action.
    logInTitle: "Log in",
    signUpTitle: "Sign up",
    logIn: "Log in",
    loggingIn: "Logging in…",
    // A recipe form's Save found the session ended (LogInToSave).
    logInToSave: "Log in to save",
    logInToSaveWhy: "As {{email}}. Your recipe stays as it is, and is saved once you're in.",
    logInAndSave: "Log in and save",
    newToPinch: "New to Pinch?",
    signUp: "Sign up",
    signingUp: "Signing up…",
    haveAccount: "Already have an account?",
    // Under the card, beside the language switch: the privacy page (D55).
    privacy: "Privacy",
    name: "Name",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters.",
    // Between the form's button and Google's.
    or: "or",
    continueWithGoogle: "Continue with Google",
    googleFailed: "Couldn't sign in with Google. Try again.",
    noMatch: "That email and password don't match.",
    // Followed by a link, Log in.
    emailTaken: "An account already uses this email.",
    tooManyTries: "Too many tries. Wait a minute and try again.",
    unreachable: "We couldn't reach Pinch. Try again.",
    somethingWrong: "Something went wrong. Try again.",
    // SessionGate's page, when who's signed in can't be asked.
    cantReach: "We couldn't reach Pinch",
    checkAndTryAgain: "Check your connection, then try again.",
    tryAgain: "Try again",
    trying: "Trying…",
  },
  // Add recipe, at /: the paste box, its photos' dialog and the queue under it (ImportPage,
  // ImportForm, PhotosDialog, ImportList, ImportActions). Its toasts stay English (D46): they
  // are in lib/toasts.tsx and useImportToasts, not here.
  imports: {
    // The paste box's label, for a screen reader, and its hint (the placeholder isn't read).
    pasteLabel: "Pinch a recipe from a reel",
    pasteHint:
      "Paste a YouTube short, a TikTok video, a Facebook or Instagram reel, or a recipe as text",
    // Above the paste box once something is typed (ImportForm): what it takes. One line, so short:
    // no "photos", which have their button in the box.
    worksWith: "Instagram · Facebook · TikTok · YouTube · free text",
    sending: "Sending…",
    couldntSend: "We couldn't send this. Try again.",
    // The day's caps (D22, D30), as the API's 429 says them (shared's dailyLimitMessage and
    // globalLimitMessage, which the toasts show), chosen by its code (design §16.7).
    dailyLimit: "You've pinched {{cap}} recipes today. Try again tomorrow.",
    globalLimit: "Pinch has read all it can for today. Try again tomorrow.",
    // The photos' dialog (PhotosDialog), opened from the picture button in the paste box: the
    // button's and dialog's name (with photos waiting, their count), what to send, the drop zone
    // (dragged, or chosen on a touch screen), the limits, then the chosen ones: their list, each
    // one, its ✕, and what comes of them. Full, and a pick that would go past it or isn't a picture.
    photos: {
      upload: "Upload photos of a recipe",
      uploadWaiting_one: "Upload photos of a recipe: 1 photo waiting",
      uploadWaiting_other: "Upload photos of a recipe: {{count}} photos waiting",
      what: "A photo of a cookbook page or a handwritten card, or screenshots of a post whose link doesn't work.",
      drop: "Drag photos here, or choose them",
      choose: "Choose photos",
      limits: "Up to {{max}} for one recipe: PNG, JPEG or WebP, up to {{megabytes}}\u00A0MB each.",
      chosen: "Chosen photos",
      photo: "Photo {{number}}",
      remove: "Remove photo {{number}}",
      after:
        "Pinch reads them into one draft for you to review. The first photo becomes the recipe's picture.",
      full: "{{max}} photos, the most for one recipe",
      refused: "Up to {{max}} photos in all (PNG, JPEG or WebP), up to {{megabytes}}\u00A0MB each.",
    },
    couldntSendThese: "We couldn't send these. Try again.",
    // The (i) under Pinch it (LazyPasteHelp; hidden for now, ImportPage): its name, then where on each app the share menu is (its
    // steps, "Share → Copy link", are English in both languages, in LazyPasteHelp: D46), and the
    // other thing the box takes.
    pasteHelp: {
      label: "Where to find the link",
      instagram: "On a reel:",
      facebook: "On a video or reel:",
      youtube: "On a Short or video:",
      tiktok: "On a video:",
      text: "Or paste the recipe's text, from a post's caption or a website.",
    },
    couldntLoad: "We couldn't load the recipes you're pinching",
    // The queue's heading, "2 ready · 1 in progress · 1 failed", each part left out when none.
    ready_one: "{{count}} ready to review",
    ready_other: "{{count}} ready to review",
    inProgress_one: "{{count}} in progress",
    inProgress_other: "{{count}} in progress",
    failed_one: "{{count}} failed",
    failed_other: "{{count}} failed",
    forTomorrow_one: "{{count}} for tomorrow",
    forTomorrow_other: "{{count}} for tomorrow",
    // A card's title until its draft has one: what it was made from.
    platformLink: "{{platform}} link",
    pastedText: "Pasted text",
    screenshots: "Photos",
    images_one: "1 photo",
    images_other: "{{count}} photos",
    // A card's status: waiting → fetching → analyzing → ready to review, or why it failed.
    stuck: "Stuck: nothing has worked on this for a while. Dismiss it and send it again later.",
    waiting: "Waiting to start…",
    retryingSoon: "That didn't work. Trying again soon…",
    retryingBlocked: "{{site}} isn't letting Pinch in. Trying again in a few minutes…",
    fetching: "Fetching the video…",
    analyzing: "Reading the recipe…",
    working: "Working on it…",
    // While the worker has it, these follow the step, shuffled (WorkingText): what Pinch does to
    // any recipe, never what's in this one (no onions it may not have).
    workingLines: [
      "Finding the ingredients…",
      "Working out the amounts…",
      "Writing down the steps…",
      "Putting the steps in order…",
      "Checking the times…",
      "Choosing a name for it…",
      "Tidying it up…",
      "Finding the servings…",
      "Checking the temperatures…",
      "Sorting the tools…",
      "Grouping the ingredients…",
      "Checking the units…",
      "Spotting the tips…",
      "Breaking down the prep…",
      "Formatting the list…",
      "Double-checking the details…",
      "Wrapping things up…",
    ],
    readyToReview: "Ready to review",
    thingsToLookAt_one: "1 thing to look at",
    thingsToLookAt_other: "{{count}} things to look at",
    // Without a reason; the worker's reasons are shared's (validation).
    didntWork: "That didn't work.",
    // A card's actions.
    dismiss: "Dismiss",
    dismissing: "Dismissing…",
    retry: "Retry",
    retrying: "Retrying…",
    couldntRetry: "It couldn't be retried. Try again.",
  },
  // My recipes, at /recipes (RecipeListPage, ListFilters, TagChips, RecipeCard). Its page title
  // and heading are the header's My recipes.
  recipes: {
    intro: "The recipes you saved, ready when you are.",
    skipFilters: "Skip the filters",
    // The search box's name, for a screen reader, and what it shows while empty.
    searchLabel: "Search your recipes",
    searchPlaceholder: "Search recipes",
    commonTags: "Common tags",
    // An applied filter's ✕, beside the grid: "Remove Vegetarian".
    removeFilter: "Remove {{label}}",
    clearAll: "Clear all",
    loading: "Loading your recipes…",
    couldntLoad: "We couldn't load your recipes",
    // How many a search or the filters left (a page at a time; a search answers its best 50).
    noneMatch: "No recipes match.",
    moreThan: "More than {{count}} recipes match.",
    bestMatches: "The {{count}} best matches.",
    matches_one: "1 recipe matches.",
    matches_other: "{{count}} recipes match.",
    // Nothing matched: what to clear. {{q}} is what was searched, in its own <bdi> (§16.5).
    noMatch: "No recipes match",
    // The search, quoted, first in the line of what was asked: “soup”, Italian.
    searched: "“{{q}}”",
    clearSearch: "Clear search",
    clearFilters: "Clear filters",
    searchAll: "Search all recipes for “{{q}}”",
    // Before the first recipe.
    noRecipesYet: "No recipes yet",
    pinchOrWrite: "Pinch one from a reel, or write your own.",
    pinchRecipe: "Pinch a recipe",
    couldntLoadMore: "We couldn't load more recipes. Press Show more to try again.",
    showMore: "Show more",
    loadingMore: "Loading…",
    // A card's line under its title: "10 min · 2 ingredients" (the numbers through Intl, §16.3).
    minutes: "{{minutes}}\u00A0min",
    ingredients_one: "1 ingredient",
    ingredients_other: "{{count}} ingredients",
  },
  // My recipes' Filters: the panel from 1024 px, the sheet below, and Sort (FiltersPanel,
  // FiltersSheet, FiltersButton, FilterChoices, filterLabels). The tags' names are tags'.
  filters: {
    filters: "Filters",
    // After the Filters button's count, for a screen reader: "Filters 2 applied".
    applied: "applied",
    clear: "Clear",
    sort: "Sort",
    // Sort's choices: the API's own order first (Newest, or Best match while searching).
    newest: "Newest",
    quickest: "Quickest",
    az: "A–Z",
    bestMatch: "Best match",
    time: "Time",
    anyTime: "Any",
    upTo15: "15\u00A0min or less",
    upTo30: "30\u00A0min or less",
    upTo60: "1\u00A0hour or less",
    source: "Source",
    image: "Photos",
    byMe: "By me",
    byTags: "Filter by tags",
    // The sheet's button, which closes it: how many are left, as the page's count says it.
    showRecipes: "Show recipes",
    showMore: "Show {{count}}+ recipes",
    showBest: "Show the {{count}} best",
    show_one: "Show 1 recipe",
    show_other: "Show {{count}} recipes",
  },
  // The tags (design §7, D10): stored and in the address by their code ("cuisine:middle-eastern"),
  // named on screen here, by facet and value (tagLabels). In English, the value in words, in
  // sentence case as every label is (a lower-case "italian" beside "Newest" read as a typo).
  tags: {
    facets: {
      cuisine: "Cuisine",
      meal: "Meal",
      diet: "Diet",
      flavor: "Flavor",
      fit: "Good for",
    },
    cuisine: {
      italian: "Italian",
      asian: "Asian",
      "middle-eastern": "Middle eastern",
      mexican: "Mexican",
      american: "American",
      french: "French",
      indian: "Indian",
      mediterranean: "Mediterranean",
      other: "Other",
    },
    meal: {
      breakfast: "Breakfast",
      lunch: "Lunch",
      dinner: "Dinner",
      snack: "Snack",
      dessert: "Dessert",
      drink: "Drink",
    },
    diet: {
      vegetarian: "Vegetarian",
      vegan: "Vegan",
      "gluten-free": "Gluten free",
      "dairy-free": "Dairy free",
      "kosher-dairy": "Kosher dairy",
      "kosher-meat": "Kosher meat",
      parve: "Parve",
    },
    flavor: {
      sweet: "Sweet",
      savory: "Savory",
      spicy: "Spicy",
      sour: "Sour",
      smoky: "Smoky",
      fresh: "Fresh",
    },
    fit: {
      quick: "Quick",
      weeknight: "Weeknight",
      "meal-prep": "Meal prep",
      party: "Party",
      kids: "Kids",
      healthy: "Healthy",
      comfort: "Comfort",
    },
  },
  // A recipe's page, at /recipes/:id: its subtitle, sections, ⋯ menu, Delete's question, and
  // while it loads or if it doesn't (RecipePage, RecipeSource, RecipeMenu, DeleteRecipeDialog,
  // RecipeLoadError, RecipeSkeleton). Its title is the recipe's own.
  recipe: {
    loading: "Loading the recipe…",
    notLoaded: "Recipe not loaded",
    couldntLoad: "We couldn't load this recipe",
    // Where it came from, first in the subtitle (also in cook mode). A post's site is its name.
    writtenByYou: "Written by you",
    // After the source of a recipe Pinch read, once it was changed (D50); on its card too.
    edited: "Edited",
    fromText: "From pasted text",
    fromScreenshots: "From photos",
    opensInNewTab: "(opens in a new tab)",
    // "Serves 4 · Prep 10 min · Cook 25 min" (the numbers through Intl, §16.3).
    serves_one: "Serves 1",
    serves_other: "Serves {{count}}",
    prep: "Prep {{minutes}}\u00A0min",
    cookTime: "Cook {{minutes}}\u00A0min",
    // "≈ 520 kcal · 18 g protein · 92 g carbs · 8 g fat per serving (estimate)": Gemini's guess.
    calories: "≈ {{amount}}\u00A0kcal",
    protein: "{{amount}}\u00A0g protein",
    carbs: "{{amount}}\u00A0g carbs",
    fat: "{{amount}}\u00A0g fat",
    perServing: "per serving (estimate)",
    tags: "Tags",
    cook: "Cook",
    ingredients: "Ingredients",
    steps: "Steps",
    // The amounts for more or fewer people (D48), never saved: "Cooking for [4 people]", or
    // "Amounts [×2]" when the recipe doesn't say how many it serves.
    servingsLabel: "Cooking for",
    amountsLabel: "Amounts",
    people_one: "{{count}} person",
    people_other: "{{count}} people",
    original: "{{option}} (original)",
    scaledFrom_one: "Amounts changed · the original recipe is for 1",
    scaledFrom_other: "Amounts changed · the original recipe is for {{count}}",
    noServings: "The recipe doesn't say how many it serves.",
    // {{times}} is "×2", in its isolate.
    scaledTimes: "Amounts changed · {{times}} the original",
    // Up to four of the user's other recipes, under the steps (D51).
    similar: "Similar recipes of yours",
    comments: "Comments",
    commentsSoon: "Coming soon: notes from whoever you share this recipe with.",
    // ⋯ and its menu.
    moreActions: "More actions",
    edit: "Edit",
    print: "Print or save as PDF",
    shareSoon: "Share · coming soon",
    delete: "Delete…",
    // Delete's question. {{title}} is the recipe's, in its own <bdi> (§16.5).
    deleteQuestion: "Delete this recipe?",
    willBeDeleted: "“{{title}}” will be deleted from My recipes.",
    couldntDelete: "It couldn't be deleted. Try again.",
    keepIt: "Keep it",
    deleteIt: "Delete",
    deleting: "Deleting…",
  },
  // The editor: writing a recipe, editing one, reviewing a draft (NewRecipePage, EditRecipePage,
  // ReviewImportPage, DraftBanner, RecipeForm, RecipeTags, TagsSheet, LeaveDialog). Its sections'
  // names are the recipe's (recipe.ingredients, recipe.steps, recipe.tags); its toasts stay
  // English (D46). A field's own messages are the shared schemas' (validation).
  editor: {
    // Write a recipe's page: its title, breadcrumb and heading are the header's Write a recipe.
    gotText: "Got the recipe as text?",
    pasteIt: "Paste it on Add recipe",
    fillsIn: "and Pinch fills this in.",
    loadingForm: "Loading the form…",
    // Edit's page. {{title}} is the recipe's, in isolates in the page's title and in its own
    // <bdi> in the heading (§16.5).
    edit: "Edit",
    editTitle: "Edit {{title}}",
    // Review's page: a draft, or an address with none.
    reviewTitle: "Review {{title}}",
    reviewCrumb: "Review: {{title}}",
    noDraft: "No draft to review",
    noDraftWhy: "There's no recipe to review here: it's still cooking, it failed, or it's gone.",
    backToAdd: "Back to Add recipe",
    // A draft's banner: where Pinch read it (a platform's name stays as it is, D46).
    readFromPlatform: "Pinch read this from {{platform}}",
    readFromText: "Pinch read this from the text you pasted",
    readFromScreenshots: "Pinch read this from your photos",
    checkThenSave: "Check it, then save.",
    watchVideo: "Watch the video",
    // A draft's other pictures, to choose instead of the cover (design D58).
    otherPictures: "Other pictures",
    coverPicture: "The post's picture",
    otherPicture: "Picture {{n}}",
    // A draft in another language (design D56); the language's name comes from Intl.
    inLanguage: "This recipe is in {{language}}.",
    translate: "Translate to English",
    translating: "Translating to English…",
    translatedFrom: "Translated from {{language}}, its units converted.",
    showOriginal: "Show the original",
    couldntTranslate: "Couldn't translate it. Try again.",
    translateLimit: "This recipe can't be translated again.",
    replacesChanges: "This replaces the changes you made.",
    replaceThem: "Replace them",
    // A draft's things to look at (design §14), counted under the banner and noted under each
    // field; the reasons are the model's, in the recipe's language (§16.7).
    lookAt_one: "1 thing to look at, marked below",
    lookAt_other: "{{count}} things to look at, marked below",
    goToFirst: "Go to the first",
    // Before a field's note, for a screen reader.
    toLookAt: "To look at:",
    // The fields. Amount's example is a number, the same in both languages.
    title: "Title",
    titlePlaceholder: "e.g. Red lentil soup",
    description: "Description",
    amount: "Amount",
    unit: "Unit",
    unitPlaceholder: "g",
    // The unit's suggestions (design §16.12, D47), as recipes in English write them: weights and
    // volumes, metric first (g, kg, ml, L: a capital, as "l" reads as "1"); the spoons and the cup; then what's counted (a clove
    // of garlic, a slice, a can, a piece, a bunch of herbs) and the cook's own measures (a pinch,
    // a handful). One form each, short or singular: "cup" is a tap, and "cups" is two more keys.
    units: [
      "g",
      "kg",
      "ml",
      "L",
      "tsp",
      "tbsp",
      "cup",
      "pinch",
      "handful",
      "clove",
      "slice",
      "can",
      "piece",
      "bunch",
    ],
    // The list's name, for a screen reader.
    unitSuggestions: "Suggestions",
    ingredient: "Ingredient",
    ingredientPlaceholder: "e.g. flour",
    note: "Note",
    notePlaceholder: "Note (optional)",
    // A row, for a screen reader: "Ingredient 2", "Remove ingredient 2".
    ingredientRow: "Ingredient {{position}}",
    removeIngredient: "Remove ingredient {{position}}",
    addIngredient: "Add ingredient",
    // Also cook mode's dots, for a screen reader.
    step: "Step {{position}}",
    stepPlaceholder: "e.g. Rinse the lentils and soften the onion.",
    removeStep: "Remove step {{position}}",
    addStep: "Add step",
    // Followed by where it came from (recipe.writtenByYou, a site's name…).
    source: "Source:",
    serves: "Serves",
    prepMinutes: "Prep (min)",
    cookMinutes: "Cook (min)",
    // A tag's ✕: "Remove Vegetarian".
    removeTag: "Remove {{tag}}",
    addTag: "Add tag",
    // A tag of the user's own, in the Tags sheet (D53): the group of their tags, the button
    // that adds one ("Add +", then a bare +) and its field's name, and what the line under them
    // says when the tag is already there.
    ownTag: "Add a tag of your own",
    add: "Add",
    ownTags: "Your tags",
    tagAlreadyAdded: "This recipe already has “{{tag}}”.",
    tagTooLong: "A tag can have up to {{max}} characters.",
    tagInList: "“{{tag}}” is in the list, so it was ticked there.",
    // The tags' sheet: they apply as they're ticked, so Done only closes it.
    done: "Done",
    // By Save: what's left to fix, and a save that failed for the whole form.
    toFix_one: "1 thing to fix before saving",
    toFix_other: "{{count}} things to fix before saving",
    couldntSave: "It couldn't be saved. Try again.",
    signedOut: "You were signed out, so it wasn't saved.",
    restored: "Your recipe is back as it was. It isn't saved yet.",
    saveRecipe: "Save recipe",
    saveChanges: "Save changes",
    saveToMyRecipes: "Save to My recipes",
    saving: "Saving…",
    // The way out, and its question (LeaveDialog). {{title}} is the draft's, in its own <bdi>.
    cancel: "Cancel",
    discardChangesQuestion: "Discard your changes?",
    changesWontBeSaved: "What you've changed here won't be saved.",
    discardChanges: "Discard changes",
    keepEditing: "Keep editing",
    discard: "Discard",
    discarding: "Discarding…",
    discardDraftQuestion: "Discard this draft?",
    titleWontBeSaved: "“{{title}}” won't be saved.",
    wontBeSaved: "It won't be saved.",
    discardDraft: "Discard draft",
    keepReviewing: "Keep reviewing",
  },
  // Cook mode, at /recipes/:id/cook (CookPage, StepCarousel, StepCard, TimerBar, CookSkeleton).
  // A timer's time is the step's own words ("20 min"), in its own <bdi> (§16.5); the clock
  // ("19:58") is digits in both languages (§16.3).
  cook: {
    cook: "Cook",
    // The page's title. {{title}} is the recipe's, in isolates (§16.3).
    pageTitle: "Cooking {{title}}",
    // After the source: whether the browser keeps the screen on (the Wake Lock API).
    screenOn: "The screen stays on.",
    mayLock: "This browser may let the screen lock.",
    allIngredients: "All ingredients ({{number}})",
    // The amounts chosen on the recipe's page (D48).
    scaledFor_one: "Amounts for 1 person · the original recipe is for {{servings}}",
    scaledFor_other: "Amounts for {{count}} people · the original recipe is for {{servings}}",
    forThisStep: "For this step",
    // The counter over the cards: the same words for any number of steps, in both languages.
    stepOf: "Step {{position}} of {{total}}",
    back: "Back",
    next: "Next",
    done: "Done",
    keys: "or the ← → keys",
    // A step's timer button, then the running timers. {{time}} is in words, in the interface's
    // language (timeInWords): "2 minutes", "1 hour 30 minutes".
    timer: "Timer: {{time}}",
    running: "Running: {{time}}",
    timers: "Timers",
    // "19:58 left of 20 minutes": the time left first.
    left: "{{clock}} left of {{time}}",
    timerDone: "Time's up: {{time}}",
    stop: "Stop",
    dismiss: "Dismiss",
    // Named for its timer: with two running, "Stop" alone wouldn't say which.
    stopTimer: "Stop the timer for {{time}}",
    dismissTimer: "Dismiss the timer for {{time}}",
    // A timer's time, its parts joined: the join's count is the second part's (Hebrew's "and"
    // takes a hyphen before a number).
    hours_one: "{{count}}\u00A0hour",
    hours_other: "{{count}}\u00A0hours",
    minutes_one: "{{count}}\u00A0minute",
    minutes_other: "{{count}}\u00A0minutes",
    seconds_one: "{{count}}\u00A0second",
    seconds_other: "{{count}}\u00A0seconds",
    and_one: "{{first}} {{second}}",
    and_other: "{{first}} {{second}}",
  },
  // The shared components' own words (components/ui): a sheet's ✕, a breadcrumb's landmark.
  ui: {
    close: "Close",
    breadcrumb: "Breadcrumb",
  },
  // What the server says that the user reads: the fields' messages and why an import failed
  // (shared/src/messages.ts, design §16.7). shared's object itself, one English source; the
  // client finds a message's name by its text (lib/serverMessage).
  validation: messages,
} as const;
