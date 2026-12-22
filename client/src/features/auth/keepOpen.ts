// For a choice in the avatar's menu: picking it keeps the menu open. A language shows its save under
// way there, until the page reloads; a theme or an avatar shows at once, so another can be tried.
export function keepOpen(event: Event) {
  event.preventDefault();
}
