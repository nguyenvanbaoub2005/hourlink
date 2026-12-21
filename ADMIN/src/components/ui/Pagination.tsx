import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const numberFormatter = new Intl.NumberFormat('vi-VN');

export interface PaginationProps {
  page: number; // 0-indexed
  totalPages: number;
  onPageChange: (page: number) => void;
  totalElements?: number;
  itemLabel?: string;
  variant?: 'card-footer' | 'inline';
  maxVisible?: number;
  hideIfEmpty?: boolean;
  hideIfSinglePage?: boolean;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  totalElements,
  itemLabel,
  variant = 'card-footer',
  maxVisible = 5,
  hideIfEmpty = false,
  hideIfSinglePage = false,
  className = '',
}: PaginationProps) {
  if (hideIfEmpty && totalPages <= 0) return null;
  if (hideIfSinglePage && totalPages <= 1) return null;

  const safeTotalPages = Math.max(totalPages, 1);
  const currentPage = Math.min(Math.max(page, 0), safeTotalPages - 1);

  let startPage = Math.max(0, currentPage - Math.floor(maxVisible / 2));
  let endPage = startPage + maxVisible - 1;
  if (endPage >= safeTotalPages) {
    endPage = safeTotalPages - 1;
    startPage = Math.max(0, endPage - maxVisible + 1);
  }

  const pageNumbers: number[] = [];
  for (let i = startPage; i <= endPage; i++) {
    pageNumbers.push(i);
  }

  const variantClasses =
    variant === 'inline'
      ? 'flex flex-col gap-3 mt-6 sm:flex-row sm:items-center sm:justify-between'
      : 'flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between';

  const navButtonClasses =
    'inline-flex items-center justify-center w-8 h-8 rounded-md text-text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <nav
      aria-label="Phân trang"
      className={`${variantClasses}${className ? ` ${className}` : ''}`}
    >
      <div className="text-sm text-text-muted">
        Trang <span className="font-semibold text-text">{currentPage + 1}</span> / {safeTotalPages}
        {totalElements !== undefined && (
          <>
            <span className="mx-2 text-border">·</span>
            <span>
              {numberFormatter.format(totalElements)}
              {itemLabel ? ` ${itemLabel}` : ''}
            </span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(0)}
          disabled={currentPage <= 0}
          aria-label="Trang đầu"
          className={navButtonClasses}
        >
          <ChevronsLeft size={18} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(0, currentPage - 1))}
          disabled={currentPage <= 0}
          aria-label="Trang trước"
          className={navButtonClasses}
        >
          <ChevronLeft size={18} />
        </button>

        <div className="flex items-center gap-1 mx-1 sm:mx-2">
          {pageNumbers.map((pageIndex) => {
            const isActive = currentPage === pageIndex;
            return (
              <button
                key={pageIndex}
                type="button"
                onClick={() => onPageChange(pageIndex)}
                aria-label={`Trang ${pageIndex + 1}`}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-md text-sm font-medium transition ${
                  isActive
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text-muted hover:bg-surface-2 hover:text-text'
                }`}
              >
                {pageIndex + 1}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotalPages - 1, currentPage + 1))}
          disabled={currentPage >= safeTotalPages - 1}
          aria-label="Trang sau"
          className={navButtonClasses}
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safeTotalPages - 1)}
          disabled={currentPage >= safeTotalPages - 1}
          aria-label="Trang cuối"
          className={navButtonClasses}
        >
          <ChevronsRight size={18} />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
