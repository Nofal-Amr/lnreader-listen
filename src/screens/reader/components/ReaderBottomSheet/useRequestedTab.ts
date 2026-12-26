import { useState } from 'react';

/** An explicit open request selects its tab, even after manual tab changes. */
export const useRequestedTab = (requestedIndex: number, serial: number) => {
  const [index, setIndex] = useState(requestedIndex);
  const [lastRequest, setLastRequest] = useState(serial);
  if (lastRequest !== serial) {
    setLastRequest(serial);
    setIndex(requestedIndex);
  }
  return [index, setIndex] as const;
};
