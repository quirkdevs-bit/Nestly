import { useEffect, useState } from 'react';

/** What a screen asks for when it opens. Null while it is asked for. Something already shown stays when a later read fails. */
export function useLoaded<T>(load: () => Promise<T | 'away'>) {
  const [loaded, setLoaded] = useState<T | 'away' | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let open = true;
    load().then((next) => open && setLoaded((now) => (next === 'away' && now ? now : next)));
    return () => {
      open = false;
    };
  }, [load, tries]);
  const again = () => {
    setLoaded(null);
    setTries((n) => n + 1);
  };
  return { loaded, again };
}
