'use client';

import { PHRASES, type PaginationMeta } from '@shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

interface PaginationProps {
  meta: PaginationMeta | null;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export function Pagination({ meta, onPageChange, disabled = false }: PaginationProps) {
  if (!meta || meta.total === 0) return null;
  const totalPages = Math.max(1, meta.totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider px-4 py-3 text-[13px] text-text-secondary">
      <div className="tabular-nums">
        {PHRASES.common.page} <span className="font-medium text-text">{meta.page}</span>{' '}
        {PHRASES.common.of} <span className="font-medium text-text">{totalPages}</span> —{' '}
        {PHRASES.common.total} <span className="font-medium text-text">{meta.total}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
          icon={<ChevronRight className="h-4 w-4" strokeWidth={1.75} />}
        >
          {PHRASES.common.previous}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || meta.page >= totalPages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          <span>{PHRASES.common.next}</span>
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}