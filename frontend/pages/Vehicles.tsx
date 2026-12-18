import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";

interface Vehicle {
  id: string;
  registrationNo: string;
  make: string | null;
  model: string | null;
  year: number | null;
  capacity: number;
  isActive: boolean;
  createdAt: string;
}

const PAGE_SIZE = 10;
const EMPTY_FORM = { registrationNo: "", make: "", model: "", year: "", capacity: "" };

export function VehiclesPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchVehicles = useCallback(() => {
    setLoading(true);
    api
      .get<{ data: { vehicles: Vehicle[]; pagination: any } }>(
        `/vehicles?page=${page}&limit=${PAGE_SIZE}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setVehicles(res.data.data.vehicles);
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
    fetchVehicles();
  }, [fetchVehicles]);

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
      registrationNo: form.registrationNo,
      ...(form.make ? { make: form.make } : {}),
      ...(form.model ? { model: form.model } : {}),
      ...(form.year ? { year: Number(form.year) } : {}),
      capacity: Number(form.capacity),
    };

    try {
      const res = editingId
        ? await api.patch(`/vehicles/${editingId}`, payload)
        : await api.post("/vehicles", payload);

      if (res.status === 200 || res.status === 201) {
        setMessage(editingId ? "Vehicle updated" : "Vehicle created");
        resetForm();
        fetchVehicles();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setForm({
      registrationNo: v.registrationNo,
      make: v.make ?? "",
      model: v.model ?? "",
      year: v.year ? String(v.year) : "",
      capacity: String(v.capacity),
    });
  };

  const toggleActive = async (v: Vehicle) => {
    const res = await api.patch(`/vehicles/${v.id}`, { isActive: !v.isActive });
    if (res.status === 200) {
      fetchVehicles();
    } else {
      setError(formatApiError(res.data));
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Vehicles</h1>
        <button className="btn btn-outline" onClick={fetchVehicles}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="card-title">
          {editingId ? "Edit Vehicle" : "Add Vehicle"}
        </div>
        <form onSubmit={handleSubmit}>
          <div className="grid-3">
            <div className="form-group">
              <label>Registration No *</label>
              <input
                value={form.registrationNo}
                onChange={(e) =>
                  setForm({ ...form, registrationNo: e.target.value })
                }
                required
              />
            </div>
            <div className="form-group">
              <label>Make</label>
              <input
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Model</label>
              <input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Year</label>
              <input
                type="number"
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                placeholder="2024"
              />
            </div>
            <div className="form-group">
              <label>Capacity *</label>
              <input
                type="number"
                min={1}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                required
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Update Vehicle" : "Add Vehicle"}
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
        <div className="card-title">Fleet</div>
        {loading ? (
          <TableSkeleton />
        ) : vehicles.length === 0 ? (
          <div className="empty-state">
            <p>No vehicles yet</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Registration</th>
                  <th>Make / Model</th>
                  <th>Year</th>
                  <th>Capacity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 13 }}>
                      {v.registrationNo}
                    </td>
                    <td>
                      {[v.make, v.model].filter(Boolean).join(" ") || "—"}
                    </td>
                    <td>{v.year ?? "—"}</td>
                    <td>{v.capacity}</td>
                    <td>
                      <span
                        className={v.isActive ? "badge badge-green" : "badge badge-red"}
                      >
                        {v.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="btn btn-outline"
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => startEdit(v)}
                        >
                          Edit
                        </button>
                        <button
                          className={v.isActive ? "btn btn-danger" : "btn btn-primary"}
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => toggleActive(v)}
                        >
                          {v.isActive ? "Deactivate" : "Activate"}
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
