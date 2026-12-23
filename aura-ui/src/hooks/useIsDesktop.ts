import { useEffect, useState } from "react";

/** True at the `md` breakpoint (900px) and up, and updates when the window crosses it. */
export function useIsDesktop() {
  const query = "(min-width: 900px)";
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return matches;
}
