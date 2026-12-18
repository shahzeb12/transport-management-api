import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";

interface Driver {
  id: string;
  licenseNo: string | null;
  licenseType: string | null;
  licenseExpiry: string | null;
  isAvailable: boolean;
  userId: string | null;
  createdAt: string;
}

const PAGE_SIZE = 10;
const EMPTY_FORM = { licenseNo: "", licenseType: "", licenseExpiry: "" };

export function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchDrivers = useCallback(() => {
    setLoading(true);
    api
      .get<{ data: { drivers: Driver[]; pagination: any } }>(
        `/drivers?page=${page}&limit=${PAGE_SIZE}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setDrivers(res.data.data.drivers);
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
  }, [page]);

  useEffect(() => {
    fetchDrivers();
  }, [fetchDrivers]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);

    const payload = {
      licenseNo: form.licenseNo,
      ...(form.licenseType ? { licenseType: form.licenseType } : {}),
      ...(form.licenseExpiry ? { licenseExpiry: form.licenseExpiry } : {}),
    };

    try {
      const res = editingId
        ? await api.patch(`/drivers/${editingId}`, payload)
        : await api.post("/drivers", payload);

      if (res.status === 200 || res.status === 201) {
        setMessage(editingId ? "Driver updated" : "Driver created");
        resetForm();
        fetchDrivers();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (d: Driver) => {
    setEditingId(d.id);
    setForm({
      licenseNo: d.licenseNo ?? "",
      licenseType: d.licenseType ?? "",
      licenseExpiry: d.licenseExpiry ? d.licenseExpiry.slice(0, 10) : "",
    });
  };

  const toggleAvailable = async (d: Driver) => {
    const res = await api.patch(`/drivers/${d.id}`, {
      isAvailable: !d.isAvailable,
    });
    if (res.status === 200) {
      fetchDrivers();
    } else {
      setError(formatApiError(res.data));
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Drivers</h1>
        <button className="btn btn-outline" onClick={fetchDrivers}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="card-title">
          {editingId ? "Edit Driver" : "Add Driver"}
        </div>
        <form onSubmit={handleSubmit}>
          <div className="grid-3">
            <div className="form-group">
              <label>License No *</label>
              <input
                value={form.licenseNo}
                onChange={(e) => setForm({ ...form, licenseNo: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>License Type</label>
              <input
                value={form.licenseType}
                onChange={(e) =>
                  setForm({ ...form, licenseType: e.target.value })
                }
                placeholder="e.g. LTV"
              />
            </div>
            <div className="form-group">
              <label>License Expiry</label>
              <input
                type="date"
                value={form.licenseExpiry}
                onChange={(e) =>
                  setForm({ ...form, licenseExpiry: e.target.value })
                }
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Update Driver" : "Add Driver"}
            </button>
            {editingId && (
              <button type="button" className="btn btn-outline" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-title">Driver Roster</div>
        {loading ? (
          <TableSkeleton />
        ) : drivers.length === 0 ? (
          <div className="empty-state">
            <p>No drivers yet</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>License No</th>
                  <th>Type</th>
                  <th>Expiry</th>
                  <th>Availability</th>
                  <th>Linked User</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 13 }}>
                      {d.licenseNo ?? "—"}
                    </td>
                    <td>{d.licenseType ?? "—"}</td>
                    <td style={{ fontSize: 13 }}>
                      {d.licenseExpiry
                        ? new Date(d.licenseExpiry).toLocaleDateString()
                        : "—"}
                    </td>
                    <td>
                      <span
                        className={
                          d.isAvailable ? "badge badge-green" : "badge badge-yellow"
                        }
                      >
                        {d.isAvailable ? "AVAILABLE" : "ON TRIP / OFF"}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace", fontSize: 11 }}>
                      {d.userId ? d.userId.slice(0, 8) + "…" : "—"}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="btn btn-outline"
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => startEdit(d)}
                        >
                          Edit
                        </button>
                        <button
                          className={
                            d.isAvailable ? "btn btn-danger" : "btn btn-primary"
                          }
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => toggleAvailable(d)}
                        >
                          {d.isAvailable ? "Mark Unavailable" : "Mark Available"}
                        </button>
                      </div>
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
