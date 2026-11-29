import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/** Each page opens at its top; Back returns to where you were on the page before. */
export function useScrollMemory(main: HTMLElement | null) {
  const location = useLocation();
  const [positions] = useState(() => new Map<string, number>());
  useEffect(() => {
    if (!main) return;
    main.scrollTop = positions.get(location.key) ?? 0;
    return () => {
      positions.set(location.key, main.scrollTop);
    };
  }, [location.key, main, positions]);
}
