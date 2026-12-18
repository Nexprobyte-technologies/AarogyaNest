import { useEffect, useMemo, useState } from 'react';

/**
 * Client-side pagination for admin tables and card grids.
 *
 * - `resetKey` should be a string that changes whenever filters/search/sort change,
 *   so the view jumps back to page 1 instead of showing an empty page.
 * - The current page is clamped automatically when items are deleted or filtered out.
 */
export function usePagination(items, { pageSize: initialPageSize = 8, resetKey = '' } = {}) {
  const list = Array.isArray(items) ? items : [];
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [page, setPage] = useState(1);

  const total = list.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // Filters, search or page size changed → go back to the first page.
  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  // List shrank (delete, refresh, filter) → keep the page within range.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const safePage = Math.min(Math.max(1, page), pageCount);
  const startIndex = total === 0 ? 0 : (safePage - 1) * pageSize;

  const pageItems = useMemo(
    () => list.slice(startIndex, startIndex + pageSize),
    [list, startIndex, pageSize],
  );

  const setPageSize = (size) => {
    setPageSizeState(size);
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    pageCount,
    pageItems,
    total,
    start: total === 0 ? 0 : startIndex + 1,
    end: total === 0 ? 0 : Math.min(total, startIndex + pageSize),
    pageSize,
    setPageSize,
    startIndex,
  };
}

/** Build a compact page list like [1, '…', 4, 5, 6, '…', 12]. */
export function pageList(page, pageCount) {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, page - 1);
  const right = Math.min(pageCount - 1, page + 1);
  if (left > 2) pages.push('…');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < pageCount - 1) pages.push('…');
  pages.push(pageCount);
  return pages;
}
