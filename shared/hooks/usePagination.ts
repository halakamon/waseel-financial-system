import { useCallback, useState } from 'react';

export function usePagination(initialPage = 1, initialLimit = 25) {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimitState] = useState(initialLimit);

  const resetPage = useCallback(() => setPage(1), []);

  const setLimit = useCallback((nextLimit: number) => {
    setLimitState(nextLimit);
    setPage(1);
  }, []);

  return { page, limit, setPage, setLimit, resetPage };
}