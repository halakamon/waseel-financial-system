import { useCallback, useEffect, useState } from "react";
import { api } from "@/core/api";
import type { Transfer } from "../../../../../shared/types";
import type { TransferStatus } from "../../../../../shared/types/enums";

const PAGE_SIZE = 20;

export function useTransfers(search: string, status?: TransferStatus) {
  const [items, setItems] = useState<Transfer[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await api.transfers.list({
          page: 1,
          limit: PAGE_SIZE,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(status ? { status } : {}),
        });

        if (!active) return;

        setItems(result.items);
        setPage(result.meta.page);
        setTotalPages(result.meta.totalPages);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "تعذر تحميل الحوالات");
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [search, status, refreshKey]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((value) => value + 1);
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || page >= totalPages) return;

    setLoadingMore(true);

    try {
      const nextPage = page + 1;

      const result = await api.transfers.list({
        page: nextPage,
        limit: PAGE_SIZE,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(status ? { status } : {}),
      });

      setItems((current) => [...current, ...result.items]);
      setPage(result.meta.page);
      setTotalPages(result.meta.totalPages);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر تحميل المزيد من الحوالات",
      );
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loading, page, totalPages, search, status]);

  return {
    items,
    loading,
    refreshing,
    loadingMore,
    error,
    hasMore: page < totalPages,
    refresh,
    loadMore,
  };
}
