import { useEffect, useState } from "react";

// What isn't urgent (My recipes' count in its title) is asked for a second after the page
// starts, out of the way of its own first requests: asked with them, the count cost My recipes
// 0.2 s of LCP (docs/metrics/m08.md). A timer: something outside React.
const delay = 1000;
export function useAfterStart() {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setStarted(true);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return started;
}
