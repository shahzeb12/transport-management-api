import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  bookingId: string | null;
  readAt: string | null;
  createdAt: string;
}

const PAGE_SIZE = 20;

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const fetchNotifications = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (unreadOnly) params.set("unreadOnly", "true");

    api
      .get<{ data: { notifications: Notification[]; unreadCount: number; pagination: any } }>(
        `/notifications?${params.toString()}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setNotifications(res.data.data.notifications);
          setUnreadCount(res.data.data.unreadCount);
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
  }, [page, unreadOnly]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markRead = async (id: string) => {
    const res = await api.patch(`/notifications/${id}/read`);
    if (res.status === 200) {
      fetchNotifications();
    }
  };

  const markAllRead = async () => {
    const res = await api.patch("/notifications/read-all");
    if (res.status === 200) {
      fetchNotifications();
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>
          Notifications{" "}
          {unreadCount > 0 && (
            <span className="badge badge-blue" style={{ marginLeft: 8 }}>
              {unreadCount} new
            </span>
          )}
        </h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn btn-outline"
            onClick={() => {
              setUnreadOnly(!unreadOnly);
              setPage(1);
            }}
          >
            {unreadOnly ? "Show all" : "Unread only"}
          </button>
          <button
            className="btn btn-primary"
            onClick={markAllRead}
            disabled={unreadCount === 0}
          >
            Mark all read
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <TableSkeleton />
        ) : notifications.length === 0 ? (
          <div className="empty-state">
            <p>No notifications yet</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius)",
                  padding: 14,
                  background: n.readAt ? "transparent" : "rgba(59,130,246,0.06)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 4,
                  }}
                >
                  <strong style={{ fontSize: 14 }}>{n.title}</strong>
                  <span
                    style={{ fontSize: 11, color: "var(--text-muted)" }}
                  >
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {n.body}
                </p>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 8,
                    alignItems: "center",
                  }}
                >
                  <span className="badge badge-gray">{n.type}</span>
                  {!n.readAt && (
                    <button
                      className="btn btn-outline"
                      style={{ padding: "3px 10px", fontSize: 12 }}
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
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
