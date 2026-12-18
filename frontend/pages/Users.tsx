import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";

interface User {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  isActive: boolean;
  companyId: string | null;
  createdAt: string;
}

const PAGE_SIZE = 10;

export function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");

  const fetchUsers = useCallback(() => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search) params.set("search", search);

    api
      .get<{ data: { users: User[]; pagination: any } }>(
        `/users?${params.toString()}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setUsers(res.data.data.users);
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
  }, [page, search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const roleBadge = (role: string) => {
    const map: Record<string, string> = {
      SUPER_ADMIN: "badge-red",
      COMPANY_ADMIN: "badge-blue",
      DISPATCHER: "badge-yellow",
      DRIVER: "badge-green",
      PASSENGER: "badge-gray",
    };
    return map[role] ?? "badge-gray";
  };

  return (
    <div>
      <div className="page-header">
        <h1>Users</h1>
        <button className="btn btn-outline" onClick={fetchUsers}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            fetchUsers();
          }}
          style={{ marginBottom: 16 }}
        >
          <div className="form-group" style={{ marginBottom: 0, maxWidth: 360 }}>
            <label>Search</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or email"
              />
              <button type="submit" className="btn btn-primary">
                Search
              </button>
            </div>
          </div>
        </form>

        {loading ? (
          <TableSkeleton />
        ) : users.length === 0 ? (
          <div className="empty-state">
            <p>No users found</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Company</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name ?? "—"}</td>
                    <td style={{ fontSize: 13 }}>{u.email ?? "—"}</td>
                    <td>
                      <span className={roleBadge(u.role)}>{u.role}</span>
                    </td>
                    <td>
                      <span
                        className={u.isActive ? "badge badge-green" : "badge badge-red"}
                      >
                        {u.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace", fontSize: 11 }}>
                      {u.companyId ? u.companyId.slice(0, 8) + "…" : "—"}
                    </td>
                    <td style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {new Date(u.createdAt).toLocaleDateString()}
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
