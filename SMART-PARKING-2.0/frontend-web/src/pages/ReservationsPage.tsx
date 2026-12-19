import { isAxiosError } from "axios";
import { useEffect, useState, type FormEvent } from "react";

import {
  CalendarDays,
  Car,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  User,
} from "lucide-react";

import { api } from "../services/api";

import "./ReservationsPage.css";


type ReservationStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CANCELLED"
  | "COMPLETED"
  | "EXPIRED";


interface Reservation {

  id: number;

  reference: string;
  mobile_choice?: {method:"test"|"onsite"|"stripe"|"paypal"|"stripe_ok"|"paypal_ok";cents:number;receipt:string} | null;

  customer_name: string;

  customer_phone: string;

  vehicle_plate: string;

  place_code: string;

  start_at: string;

  end_at: string;

  status: ReservationStatus;

  notes: string | null;
}


interface ReservationForm {

  customer_name: string;

  customer_phone: string;

  vehicle_plate: string;

  place_code: string;

  start_at: string;

  end_at: string;

  notes: string;
}


const initialForm: ReservationForm = {

  customer_name: "",

  customer_phone: "",

  vehicle_plate: "",

  place_code: "P1",

  start_at: "",

  end_at: "",

  notes: "",
};


const statusLabels: Record<ReservationStatus, string> = {

  PENDING: "Pending",

  CONFIRMED: "Confirmed",

  CANCELLED: "Cancelled",

  COMPLETED: "Completed",

  EXPIRED: "Expired",
};


function formatDate(value: string) {

  return new Intl.DateTimeFormat("fr-FR", {

    dateStyle: "medium",

    timeStyle: "short",

  }).format(new Date(value));

}


function ReservationsPage() {

  const [reservations, setReservations] =
    useState<Reservation[]>([]);

  const [form, setForm] =
    useState<ReservationForm>(initialForm);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);


  // =====================================
  // LOAD RESERVATIONS
  // =====================================

  const loadReservations = async (silent = false) => {

    try {

      if (!silent) setLoading(true);

      const response = await api.get<Reservation[]>(
        "/api/v1/reservations/",
        {
          params: {
            limit: 500,
          },
        }
      );

      setReservations(response.data);

      setError("");

    } catch {

      setError("Unable to load reservations.");

    } finally {

      if (!silent) setLoading(false);

    }

  };


  useEffect(() => {

    const timer = window.setTimeout(() => void loadReservations(), 0);
    let polling = false;
    const poll = window.setInterval(async () => {
      if (document.hidden || polling) return;
      polling = true;
      try { await loadReservations(true); }
      finally { polling = false; }
    }, 5000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };

  }, []);


  // =====================================
  // CREATE RESERVATION
  // =====================================

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {

    event.preventDefault();

    try {

      setSubmitting(true);

      setError("");

      await api.post(
        "/api/v1/reservations/",
        {
          ...form,

          start_at: new Date(
            form.start_at
          ).toISOString(),

          end_at: new Date(
            form.end_at
          ).toISOString(),

          notes: form.notes.trim() || null,
        }
      );

      setForm(initialForm);

      setShowForm(false);

      await loadReservations();

    } catch (err) {

      setError(
        apiError(err) ||
        "Unable to create reservation."
      );

    } finally {

      setSubmitting(false);

    }

  };


  // =====================================
  // UPDATE STATUS
  // =====================================

  const updateStatus = async (

    id: number,

    status: ReservationStatus

  ) => {

    try {

      setError("");

      await api.patch(
        `/api/v1/reservations/${id}/status`,
        { status }
      );

      await loadReservations();

    } catch (err) {

      setError(
        apiError(err) ||
        "Unable to update reservation."
      );

    }

  };


  // =====================================
  // SEARCH
  // =====================================

  const filteredReservations = reservations.filter(
    (reservation) => {

      const value = search.toLowerCase();

      return (

        reservation.customer_name
          .toLowerCase()
          .includes(value)

        ||

        reservation.vehicle_plate
          .toLowerCase()
          .includes(value)

        ||

        reservation.reference
          .toLowerCase()
          .includes(value)

      );

    }
  );


  const pendingCount = reservations.filter(
    (r) => r.status === "PENDING"
  ).length;


  const confirmedCount = reservations.filter(
    (r) => r.status === "CONFIRMED"
  ).length;


  const completedCount = reservations.filter(
    (r) => r.status === "COMPLETED"
  ).length;


  return (

    <div className="reservations-page">

      {/* HEADER */}

      <div className="reservations-header">

        <div>

          <span className="reservations-eyebrow">
            MANAGEMENT
          </span>

          <h1>Reservations</h1>

          <p>
            Manage parking reservations and customer bookings.
          </p>

        </div>


        <div className="reservations-header-actions">

          <button
            className="reservation-refresh"
            onClick={() => void loadReservations()}
          >

            <RefreshCw size={17} />

            Refresh

          </button>


          <button
            className="reservation-create"
            onClick={() => setShowForm(!showForm)}
          >

            <Plus size={18} />

            New Reservation

          </button>

        </div>

      </div>


      {/* ERROR */}

      {error && (

        <div className="reservation-error">

          <XCircle size={18} />

          {error}

        </div>

      )}


      {/* STATISTICS */}

      <div className="reservation-stats">

        <div className="reservation-stat">

          <CalendarDays size={22} />

          <div>

            <span>Total Reservations</span>

            <strong>{reservations.length}</strong>

          </div>

        </div>


        <div className="reservation-stat">

          <Clock size={22} />

          <div>

            <span>Pending</span>

            <strong>{pendingCount}</strong>

          </div>

        </div>


        <div className="reservation-stat">

          <CheckCircle2 size={22} />

          <div>

            <span>Confirmed</span>

            <strong>{confirmedCount}</strong>

          </div>

        </div>


        <div className="reservation-stat">

          <Car size={22} />

          <div>

            <span>Completed</span>

            <strong>{completedCount}</strong>

          </div>

        </div>

      </div>


      {/* CREATE FORM */}

      {showForm && (

        <form
          className="reservation-form"
          onSubmit={handleSubmit}
        >

          <div className="reservation-form-header">

            <h2>Create Reservation</h2>

            <button
              type="button"
              onClick={() => setShowForm(false)}
            >
              Close
            </button>

          </div>


          <div className="reservation-form-grid">

            <div className="reservation-field">

              <label>Customer Name</label>

              <input
                required
                minLength={2}
                value={form.customer_name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer_name: e.target.value
                  })
                }
                placeholder="Full name"
              />

            </div>


            <div className="reservation-field">

              <label>Phone Number</label>

              <input
                required
                value={form.customer_phone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer_phone: e.target.value
                  })
                }
                placeholder="+212..."
              />

            </div>


            <div className="reservation-field">

              <label>Vehicle Plate</label>

              <input
                required
                value={form.vehicle_plate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    vehicle_plate: e.target.value
                  })
                }
                placeholder="Vehicle registration"
              />

            </div>


            <div className="reservation-field">

              <label>Parking Place</label>

              <select
                value={form.place_code}
                onChange={(e) =>
                  setForm({
                    ...form,
                    place_code: e.target.value
                  })
                }
              >

                <option value="P1">Place P1</option>

                <option value="P2">Place P2</option>

                <option value="P3">Place P3</option>

                <option value="P4">Place P4</option>

              </select>

            </div>


            <div className="reservation-field">

              <label>Start Date</label>

              <input
                type="datetime-local"
                required
                value={form.start_at}
                onChange={(e) =>
                  setForm({
                    ...form,
                    start_at: e.target.value
                  })
                }
              />

            </div>


            <div className="reservation-field">

              <label>End Date</label>

              <input
                type="datetime-local"
                required
                value={form.end_at}
                onChange={(e) =>
                  setForm({
                    ...form,
                    end_at: e.target.value
                  })
                }
              />

            </div>


            <div className="reservation-field reservation-notes">

              <label>Additional Notes</label>

              <textarea
                value={form.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    notes: e.target.value
                  })
                }
                placeholder="Optional notes..."
              />

            </div>

          </div>


          <button
            className="reservation-submit"
            type="submit"
            disabled={submitting}
          >

            {submitting
              ? "Creating..."
              : "Create Reservation"
            }

          </button>

        </form>

      )}


      {/* RESERVATIONS TABLE */}

      <div className="reservations-table-panel">

        <div className="reservations-table-header">

          <div>

            <h2>Reservation List</h2>

            <span>
              Manage all parking bookings
            </span>

          </div>


          <div className="reservation-search">

            <Search size={17} />

            <input
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              placeholder="Search reservation..."
            />

          </div>

        </div>


        {loading ? (

          <div className="reservation-empty">
            Loading reservations...
          </div>

        ) : filteredReservations.length === 0 ? (

          <div className="reservation-empty">

            <CalendarDays size={35} />

            <p>No reservations found.</p>

          </div>

        ) : (

          <div className="reservation-table-scroll">

            <table className="reservation-table">

              <thead>

                <tr>

                  <th>Reference</th>

                  <th>Customer</th>

                  <th>Vehicle</th>

                  <th>Place</th>

                  <th>Period</th>

                  <th>Status</th>

                  <th>Actions</th>

                </tr>

              </thead>


              <tbody>

                {filteredReservations.map((reservation) => (

                  <tr key={reservation.id}>

                    <td>

                      <strong>
                        {reservation.reference}
                      </strong>
                      {reservation.mobile_choice && <div className="mobile-choice">
                        <span>{reservation.mobile_choice.method==="test"?"Simulation · no charge":reservation.mobile_choice.method==="onsite"?"Pay on site":(reservation.mobile_choice.method.startsWith("stripe")?"Stripe":"PayPal")+(reservation.mobile_choice.method.endsWith("_ok")?" · sandbox verified":" · sandbox pending")}</span>
                        <div>{(reservation.mobile_choice.cents/100).toFixed(2)} MAD · {reservation.status==="CANCELLED"?"Voided":reservation.mobile_choice.receipt}</div>
                      </div>}

                    </td>


                    <td>

                      <div className="reservation-customer">

                        <User size={16} />

                        <div>

                          <strong>
                            {reservation.customer_name}
                          </strong>

                          <span>
                            {reservation.customer_phone}
                          </span>

                        </div>

                      </div>

                    </td>


                    <td>

                      <span className="reservation-plate">

                        {reservation.vehicle_plate}

                      </span>

                    </td>


                    <td>

                      <span className="reservation-place">

                        <MapPin size={14} />

                        {reservation.place_code}

                      </span>

                    </td>


                    <td>

                      <div className="reservation-period">

                        <span>
                          {formatDate(reservation.start_at)}
                        </span>

                        <span>
                          {formatDate(reservation.end_at)}
                        </span>

                      </div>

                    </td>


                    <td>

                      <span
                        className={
                          `reservation-status status-${reservation.status.toLowerCase()}`
                        }
                      >

                        {statusLabels[reservation.status]}

                      </span>

                    </td>


                    <td>

                      <div className="reservation-actions">

                        {reservation.status === "PENDING" && (

                          <>

                            <button
                              className="action-confirm"
                              onClick={() =>
                                updateStatus(
                                  reservation.id,
                                  "CONFIRMED"
                                )
                              }
                            >
                              Confirm
                            </button>

                            <button
                              className="action-cancel"
                              onClick={() =>
                                updateStatus(
                                  reservation.id,
                                  "CANCELLED"
                                )
                              }
                            >
                              Cancel
                            </button>

                          </>

                        )}


                        {reservation.status === "CONFIRMED" && (

                          <>

                            <button
                              className="action-confirm"
                              onClick={() =>
                                updateStatus(
                                  reservation.id,
                                  "COMPLETED"
                                )
                              }
                            >
                              Complete
                            </button>

                            <button
                              className="action-cancel"
                              onClick={() =>
                                updateStatus(
                                  reservation.id,
                                  "CANCELLED"
                                )
                              }
                            >
                              Cancel
                            </button>

                          </>

                        )}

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


export default ReservationsPage;
function apiError(error: unknown): string {
  if (!isAxiosError(error)) return "";
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return Array.isArray(detail) ? detail.map(item => item.msg).join(" · ") : "";
}
