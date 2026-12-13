import { isAxiosError } from "axios";
import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  History,
  CarFront,
  Search,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  User,
  X,
  CheckCircle2,
} from "lucide-react";

import { api } from "../services/api";

import "./VehiclesPage.css";


interface Vehicle {

  id: number;

  user_id: number | null;

  plate_number: string;

  brand: string | null;

  model: string | null;

  created_at: string;

  updated_at: string;

}


interface VehicleSummary {

  total_vehicles: number;

  registered_vehicles: number;

  anonymous_vehicles: number;

}


interface VehicleForm {

  user_id: string;

  plate_number: string;

  brand: string;

  model: string;

}


const emptyForm: VehicleForm = {

  user_id: "",

  plate_number: "",

  brand: "",

  model: "",

};


interface Visit {
  reference: string;
  place_code: string;
  status: string;
  entry_at: string | null;
  exit_at: string | null;
}

function VehiclesPage() {
  const [visits, setVisits] = useState<{plate: string; rows: Visit[]} | null>(null);
  const [checking, setChecking] = useState(false);
  const historyFor = async (vehicle: Vehicle) => {
    setChecking(true);
    setError("");
    try {
      const response = await api.get<{ sessions: Visit[] }>(`/api/v1/vehicles/${vehicle.id}/sessions`);
      setVisits({plate: vehicle.plate_number, rows: response.data.sessions});
    } catch (err) {
      setError(apiError(err) || "Unable to load vehicle history.");
    } finally {
      setChecking(false);
    }
  };

  const [vehicles, setVehicles] =
    useState<Vehicle[]>([]);

  const [summary, setSummary] =
    useState<VehicleSummary | null>(null);

  const [form, setForm] =
    useState<VehicleForm>(emptyForm);

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [showForm, setShowForm] =
    useState(false);

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");


  // =====================================
  // LOAD VEHICLES
  // =====================================

  const loadVehicles = async () => {

    try {

      setLoading(true);

      const [
        vehiclesResponse,
        summaryResponse,
      ] = await Promise.all([

        api.get<Vehicle[]>(
          "/api/v1/vehicles/",
          {
            params: {
              limit: 500,
            },
          }
        ),

        api.get<VehicleSummary>(
          "/api/v1/vehicles/summary"
        ),

      ]);

      setVehicles(vehiclesResponse.data);

      setSummary(summaryResponse.data);

      setError("");

    } catch {

      setError(
        "Unable to load vehicles from the server."
      );

    } finally {

      setLoading(false);

    }

  };


  useEffect(() => {

    const timer = window.setTimeout(() => void loadVehicles(), 0);
    return () => window.clearTimeout(timer);

  }, []);


  // =====================================
  // OPEN CREATE FORM
  // =====================================

  const openCreateForm = () => {

    setEditingId(null);

    setForm(emptyForm);

    setError("");

    setSuccess("");

    setShowForm(true);

  };


  // =====================================
  // OPEN EDIT FORM
  // =====================================

  const openEditForm = (
    vehicle: Vehicle
  ) => {

    setEditingId(vehicle.id);

    setForm({

      user_id: vehicle.user_id?.toString() || "",

      plate_number: vehicle.plate_number,

      brand: vehicle.brand || "",

      model: vehicle.model || "",

    });

    setError("");

    setSuccess("");

    setShowForm(true);

  };


  // =====================================
  // SAVE VEHICLE
  // =====================================

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {

    event.preventDefault();

    try {

      setSaving(true);

      setError("");

      setSuccess("");

      const payload = {

        user_id: form.user_id
          ? Number(form.user_id)
          : null,

        plate_number: form.plate_number
          .trim()
          .toUpperCase(),

        brand: form.brand.trim() || null,

        model: form.model.trim() || null,

      };


      if (editingId !== null) {

        await api.patch(
          `/api/v1/vehicles/${editingId}`,
          payload
        );

        setSuccess(
          "Vehicle updated successfully."
        );

      } else {

        await api.post(
          "/api/v1/vehicles/",
          payload
        );

        setSuccess(
          "Vehicle registered successfully."
        );

      }

      setShowForm(false);

      setForm(emptyForm);

      await loadVehicles();

    } catch (err) {

      setError(

        apiError(err) ||

        "Unable to save vehicle."

      );

    } finally {

      setSaving(false);

    }

  };


  // =====================================
  // DELETE VEHICLE
  // =====================================

  const handleDelete = async (
    vehicle: Vehicle
  ) => {

    const confirmed = window.confirm(

      `Delete vehicle ${vehicle.plate_number}?`

    );

    if (!confirmed) return;

    try {

      setError("");

      setSuccess("");

      await api.delete(
        `/api/v1/vehicles/${vehicle.id}`
      );

      setSuccess(
        "Vehicle deleted successfully."
      );

      await loadVehicles();

    } catch (err) {

      setError(

        apiError(err) ||

        "Unable to delete vehicle."

      );

    }

  };


  // =====================================
  // FILTER VEHICLES
  // =====================================

  const filteredVehicles = vehicles.filter(
    (vehicle) => {

      const value = search.toLowerCase();

      return (

        vehicle.plate_number
          .toLowerCase()
          .includes(value)

        ||

        (vehicle.brand || "")
          .toLowerCase()
          .includes(value)

        ||

        (vehicle.model || "")
          .toLowerCase()
          .includes(value)

      );

    }
  );


  // =====================================
  // RENDER
  // =====================================

  return (

    <div className="vehicles-page">

      {/* HEADER */}

      <div className="vehicles-header">

        <div>

          <span className="vehicles-eyebrow">
            MANAGEMENT
          </span>

          <h1>Vehicles Management</h1>

          <p>
            Manage registered vehicles and
            their identification information.
          </p>

        </div>


        <div className="vehicles-header-actions">

          <button
            className="vehicle-refresh"
            onClick={loadVehicles}
          >

            <RefreshCw size={17} />

            Refresh

          </button>


          <button
            className="vehicle-add"
            onClick={openCreateForm}
          >

            <Plus size={18} />

            Add Vehicle

          </button>

        </div>

      </div>


      {/* NOTIFICATIONS */}

      {error && (

        <div className="vehicle-message vehicle-error">

          {error}

        </div>

      )}


      {success && (

        <div className="vehicle-message vehicle-success">

          <CheckCircle2 size={17} />

          {success}

        </div>

      )}


      {/* STATISTICS */}

      <div className="vehicles-stats">

        <div className="vehicle-stat-card">

          <CarFront size={23} />

          <div>

            <span>Total Vehicles</span>

            <strong>
              {summary?.total_vehicles ?? 0}
            </strong>

          </div>

        </div>


        <div className="vehicle-stat-card">

          <User size={23} />

          <div>

            <span>Registered Vehicles</span>

            <strong>
              {summary?.registered_vehicles ?? 0}
            </strong>

          </div>

        </div>


        <div className="vehicle-stat-card">

          <CarFront size={23} />

          <div>

            <span>Anonymous Vehicles</span>

            <strong>
              {summary?.anonymous_vehicles ?? 0}
            </strong>

          </div>

        </div>

      </div>


      {/* FORM */}

      {visits && (
        <dialog ref={node => { if (node && !node.open) node.showModal(); }}
          onClose={() => setVisits(null)} aria-label="Vehicle history"
          style={{width:"min(560px, 90vw)", maxHeight:"75vh", border:"0", borderRadius:16, padding:24, color:"#152541"}}>
          <form method="dialog" style={{float:"right"}}><button aria-label="Close history"><X size={20}/></button></form>
          <h2>{visits.plate}</h2>
          <p>Recent sessions · Up to 100 visits</p>
          {!visits.rows.length && <p>No sessions recorded.</p>}
          {visits.rows.map(row => (
            <section key={row.reference} style={{borderTop:"1px solid #dde5ef", padding:"16px 0"}}>
              <strong>{row.reference} · {row.place_code}</strong>
              <p>{row.status.replaceAll("_", " ")}</p>
              <small>{row.entry_at ? new Date(row.entry_at).toLocaleString("fr-FR") : "Awaiting entry"}
              {" → "}{row.exit_at ? new Date(row.exit_at).toLocaleString("fr-FR") : "—"}</small>
            </section>
          ))}
        </dialog>
      )}
      {showForm && (

        <form
          className="vehicle-form"
          onSubmit={handleSubmit}
        >

          <div className="vehicle-form-header">

            <div>

              <h2>
                {editingId
                  ? "Edit Vehicle"
                  : "Register New Vehicle"
                }
              </h2>

              <p>
                Enter the vehicle identification details.
              </p>

            </div>


            <button
              type="button"
              className="vehicle-close"
              onClick={() => setShowForm(false)}
            >

              <X size={20} />

            </button>

          </div>


          <div className="vehicle-form-grid">

            <div className="vehicle-field">

              <label>Registration Plate *</label>

              <input

                value={form.plate_number}

                onChange={(e) =>
                  setForm({
                    ...form,
                    plate_number: e.target.value,
                  })
                }

                placeholder="Example: 12345-A-6"

                required

                minLength={2}

                maxLength={30}

              />

            </div>


            <div className="vehicle-field">

              <label>Brand</label>

              <input

                value={form.brand}

                onChange={(e) =>
                  setForm({
                    ...form,
                    brand: e.target.value,
                  })
                }

                placeholder="Example: Toyota"

              />

            </div>


            <div className="vehicle-field">

              <label>Model</label>

              <input

                value={form.model}

                onChange={(e) =>
                  setForm({
                    ...form,
                    model: e.target.value,
                  })
                }

                placeholder="Example: Corolla"

              />

            </div>


            <div className="vehicle-field">

              <label>Owner ID (Optional)</label>

              <input

                type="number"

                min="1"

                value={form.user_id}

                onChange={(e) =>
                  setForm({
                    ...form,
                    user_id: e.target.value,
                  })
                }

                placeholder="Leave empty for anonymous"

              />

            </div>

          </div>


          <div className="vehicle-form-footer">

            <button
              type="button"
              className="vehicle-cancel"
              onClick={() => setShowForm(false)}
            >

              Cancel

            </button>


            <button
              type="submit"
              className="vehicle-submit"
              disabled={saving}
            >

              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Register Vehicle"
              }

            </button>

          </div>

        </form>

      )}


      {/* VEHICLE TABLE */}

      <div className="vehicles-table-panel">

        <div className="vehicles-table-header">

          <div>

            <h2>Vehicle Directory</h2>

            <span>
              {filteredVehicles.length} vehicles displayed
            </span>

          </div>


          <div className="vehicle-search">

            <Search size={18} />

            <input

              value={search}

              onChange={(e) =>
                setSearch(e.target.value)
              }

              placeholder="Search plate, brand or model..."

            />

          </div>

        </div>


        {loading ? (

          <div className="vehicle-empty">
            Loading vehicles...
          </div>

        ) : filteredVehicles.length === 0 ? (

          <div className="vehicle-empty">

            <CarFront size={38} />

            <h3>No vehicles found</h3>

            <p>
              Register a vehicle to get started.
            </p>

          </div>

        ) : (

          <div className="vehicle-table-scroll">

            <table className="vehicle-table">

              <thead>

                <tr>

                  <th>Vehicle</th>

                  <th>Registration Plate</th>

                  <th>Owner</th>

                  <th>Registered At</th>

                  <th>Actions</th>

                </tr>

              </thead>


              <tbody>

                {filteredVehicles.map((vehicle) => (

                  <tr key={vehicle.id}>

                    <td>

                      <div className="vehicle-identity">

                        <div className="vehicle-icon">

                          <CarFront size={19} />

                        </div>

                        <div>

                          <strong>
                            {vehicle.brand || "Unknown Brand"}
                          </strong>

                          <span>
                            {vehicle.model || "Model not specified"}
                          </span>

                        </div>

                      </div>

                    </td>


                    <td>

                      <span className="vehicle-plate">

                        {vehicle.plate_number}

                      </span>

                    </td>


                    <td>

                      {vehicle.user_id !== null ? (

                        <span className="vehicle-owner">

                          <User size={14} />

                          User #{vehicle.user_id}

                        </span>

                      ) : (

                        <span className="vehicle-anonymous">

                          Anonymous

                        </span>

                      )}

                    </td>


                    <td>

                      {new Date(
                        vehicle.created_at
                      ).toLocaleDateString("fr-FR")}

                    </td>


                    <td>

                      <div className="vehicle-actions">
                        <button title="Session history" aria-label={`History for ${vehicle.plate_number}`}
                          disabled={checking} onClick={() => void historyFor(vehicle)}>
                          <History size={16} />
                        </button>

                        <button

                          title="Edit vehicle"

                          onClick={() =>
                            openEditForm(vehicle)
                          }

                        >

                          <Pencil size={16} />

                        </button>


                        <button

                          title="Delete vehicle"

                          className="vehicle-delete"

                          onClick={() =>
                            handleDelete(vehicle)
                          }

                        >

                          <Trash2 size={16} />

                        </button>

                      </div>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </div>

    </div>

  );

}


export default VehiclesPage;
function apiError(error: unknown): string {
  if (!isAxiosError(error)) return "";
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return Array.isArray(detail) ? detail.map(item => item.msg).join(" · ") : "";
}
