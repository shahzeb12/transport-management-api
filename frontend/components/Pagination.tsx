import React from "react";

interface Props {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, onPageChange }: Props) {
  if (totalPages <= 1) {
    return (
      <div className="pagination">
        <span className="pagination-info">{total} record(s)</span>
      </div>
    );
  }

  return (
    <div className="pagination">
      <span className="pagination-info">
        Page {page} of {totalPages} · {total} record(s)
      </span>
      <div className="pagination-buttons">
        <button
          className="btn btn-outline"
          style={{ padding: "6px 12px", fontSize: 13 }}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <button
          className="btn btn-outline"
          style={{ padding: "6px 12px", fontSize: 13 }}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
