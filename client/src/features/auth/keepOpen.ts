// For what keeps the avatar's menu open when pressed: Avatar, which unfolds there, and a choice. A
// language shows its save under way there, until the page reloads; a theme or an avatar shows at
// once, so another can be tried.
export function keepOpen(event: Event) {
  event.preventDefault();
}
