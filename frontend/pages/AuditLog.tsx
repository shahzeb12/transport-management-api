import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";

interface AuditLog {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  companyId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  method: string;
  path: string;
  statusCode: number;
  requestId: string | null;
  createdAt: string;
}

const PAGE_SIZE = 20;

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [method, setMethod] = useState("");
  const [statusClass, setStatusClass] = useState("");
  const [search, setSearch] = useState("");

  const fetchLogs = useCallback(() => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (method) params.set("method", method);
    if (statusClass) params.set("statusClass", statusClass);
    if (search) params.set("search", search);

    api
      .get<{ data: { data: AuditLog[]; pagination: any } }>(
        `/audit-logs?${params.toString()}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setLogs(res.data.data.data);
          setTotalPages(res.data.data.pagination.totalPages);
          setTotal(res.data.data.pagination.total);
        } else {
          setError(formatApiError(res.data));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Network error"),
      )
      .finally(() => setLoading(false));
  }, [page, method, statusClass, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  const statusBadge = (code: number) => {
    if (code >= 500) return "badge-red";
    if (code >= 400) return "badge-yellow";
    if (code >= 300) return "badge-gray";
    return "badge-green";
  };

  const methodBadge = (m: string) => {
    const map: Record<string, string> = {
      POST: "badge-green",
      PATCH: "badge-blue",
      PUT: "badge-blue",
      DELETE: "badge-red",
    };
    return map[m] ?? "badge-gray";
  };

  return (
    <div>
      <div className="page-header">
        <h1>Audit Log</h1>
        <button className="btn btn-outline" onClick={fetchLogs}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form onSubmit={applyFilters} style={{ marginBottom: 16 }}>
          <div className="grid-3">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">All methods</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Status</label>
              <select
                value={statusClass}
                onChange={(e) => setStatusClass(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="2xx">2xx success</option>
                <option value="4xx">4xx client error</option>
                <option value="5xx">5xx server error</option>
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Search</label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Path, action, actor, entity id"
              />
            </div>
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary">
              Apply
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setMethod("");
                setStatusClass("");
                setSearch("");
                setPage(1);
              }}
            >
              Clear
            </button>
          </div>
        </form>

        {loading ? (
          <TableSkeleton />
        ) : logs.length === 0 ? (
          <div className="empty-state">
            <p>No audit log entries match</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Method</th>
                  <th>Path</th>
                  <th>Status</th>
                  <th>Actor</th>
                  <th>Entity</th>
                  <th>Request ID</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <span className={methodBadge(log.method)}>
                        {log.method}
                      </span>
                    </td>
                    <td
                      style={{
                        fontFamily: "monospace",
                        fontSize: 12,
                        maxWidth: 260,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                      title={log.path}
                    >
                      {log.path}
                    </td>
                    <td>
                      <span className={statusBadge(log.statusCode)}>
                        {log.statusCode}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {log.actorRole ?? "anonymous"}
                      {log.actorId && (
                        <div
                          style={{
                            color: "var(--text-muted)",
                            fontFamily: "monospace",
                          }}
                          title={log.actorId}
                        >
                          {log.actorId.slice(0, 8)}…
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {log.entityType ?? "—"}
                      {log.entityId && (
                        <div
                          style={{
                            color: "var(--text-muted)",
                            fontFamily: "monospace",
                          }}
                          title={log.entityId}
                        >
                          {log.entityId.slice(0, 8)}…
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        fontFamily: "monospace",
                        fontSize: 11,
                        color: "var(--text-muted)",
                      }}
                      title={log.requestId ?? ""}
                    >
                      {log.requestId ? log.requestId.slice(0, 8) + "…" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
