import { isAxiosError } from "axios";
import { useEffect, useState, type FormEvent } from "react";

import {
  Clock,
  Car,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Search,
  Plus,
  MapPin,
  CalendarDays,
  LogOut,
  XCircle,
} from "lucide-react";

import { api } from "../services/api";

import "./SessionsPage.css";


type SessionStatus =
  | "PENDING_ENTRY"
  | "ACTIVE"
  | "PAYMENT_PENDING"
  | "CLOSED"
  | "DISPUTED";


type EntrySource =
  | "RESERVATION"
  | "ANONYMOUS"
  | "MANUAL";


interface ParkingSession {

  id: number;

  reference: string;

  reservation_id: number | null;

  vehicle_plate: string | null;

  place_code: string;

  entry_source: EntrySource;

  status: SessionStatus;

  entry_at: string | null;

  exit_requested_at: string | null;

  exit_at: string | null;

  duration_minutes: number | null;

  amount_due: number | null;

  amount_paid: number;

  balance_due: string | number | null;

  payment_status: string;

  created_at: string;

}


interface SessionSummary {

  total_sessions: number;

  pending_entry: number;

  active_sessions: number;

  payment_pending: number;

  closed_sessions: number;

  disputed_sessions: number;

}


interface SessionForm {

  reservation_id: string;

  vehicle_plate: string;

  place_code: string;

  entry_source: EntrySource;

  notes: string;

}


const initialForm: SessionForm = {

  reservation_id: "",

  vehicle_plate: "",

  place_code: "P1",

  entry_source: "ANONYMOUS",

  notes: "",

};


const statusLabels: Record<SessionStatus, string> = {

  PENDING_ENTRY: "Awaiting Entry",

  ACTIVE: "Active",

  PAYMENT_PENDING: "Payment Pending",

  CLOSED: "Closed",

  DISPUTED: "Disputed",

};


function formatDate(value: string | null) {

  if (!value) return "Not recorded";

  return new Intl.DateTimeFormat("fr-FR", {

    dateStyle: "medium",

    timeStyle: "short",

  }).format(new Date(value));

}


function formatDuration(minutes: number | null) {

  if (minutes === null) return "--";

  const hours = Math.floor(minutes / 60);

  const remainingMinutes = minutes % 60;

  return `${hours}h ${remainingMinutes}min`;

}


interface Booking {
  id: number;
  reference: string;
  place_code: string;
  vehicle_plate: string;
  start_at: string;
  end_at: string;
}

function SessionsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const [sessions, setSessions] =
    useState<ParkingSession[]>([]);

  const [summary, setSummary] =
    useState<SessionSummary | null>(null);

  const [form, setForm] =
    useState<SessionForm>(initialForm);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [showForm, setShowForm] = useState(false);

  const [error, setError] = useState("");


  // =====================================
  // LOAD DATA
  // =====================================

  const loadSessions = async () => {

    try {

      setLoading(true);

      const [sessionsResponse, summaryResponse] =
        await Promise.all([

          api.get<ParkingSession[]>(
            "/api/v1/sessions/",
            {
              params: {
                limit: 500,
              },
            }
          ),

          api.get<SessionSummary>(
            "/api/v1/sessions/summary"
          ),

        ]);

      setSessions(sessionsResponse.data);
      const confirmed = await api.get<Booking[]>("/api/v1/reservations/", {
        params: { status: "CONFIRMED", limit: 500 }
      });
      setBookings(confirmed.data.filter(booking =>
        !sessionsResponse.data.some(row => row.reservation_id === booking.id)
      ));

      setSummary(summaryResponse.data);

      setError("");

    } catch {

      setError("Unable to load parking sessions.");

    } finally {

      setLoading(false);

    }

  };


  useEffect(() => {

    const timer = window.setTimeout(() => void loadSessions(), 0);
    return () => window.clearTimeout(timer);

  }, []);


  // =====================================
  // CREATE SESSION
  // =====================================

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {

    event.preventDefault();

    try {

      setNotice("");
      setSubmitting(true);

      setError("");

      await api.post(
        "/api/v1/sessions/",
        {

          reservation_id:
            form.entry_source === "RESERVATION"
              ? Number(form.reservation_id)
              : null,

          vehicle_plate:
            form.vehicle_plate.trim() || null,

          place_code: form.place_code,

          entry_source: form.entry_source,

          notes: form.notes.trim() || null,

        }
      );

      setForm(initialForm);

      setShowForm(false);

      await loadSessions();

    } catch (err) {

      setError(
        apiError(err) ||
        "Unable to create parking session."
      );

    } finally {

      setSubmitting(false);

    }

  };


  // =====================================
  // REQUEST EXIT
  // =====================================

  const advance = async (session: ParkingSession) => {
    if (busy !== null) return;
    setBusy(session.id);
    setError("");
    setNotice("");
    try {
      const path = `/api/v1/sessions/${session.id}`;
      if (session.status === "ACTIVE") {
        await api.post(path + "/exit-request");
        setNotice("Exit requested. Confirm exit once the space is free.");
      } else {
        const entering = session.status === "PENDING_ENTRY";
        const { data } = await api.get<{ id: number, event_type: string }[]>(
          `/api/v1/parking/history/${session.place_code}`, { params: { limit: 1 } }
        );
        if (data[0]?.event_type !== (entering ? "occupied" : "freed")) {
          setError(`Waiting for ${session.place_code} to be ${entering ? "occupied" : "free"}.`);
          return;
        }
        await api.post(path + (entering ? "/entry-confirmation" : "/exit-confirmation"),
          { event_id: String(data[0].id) });
        setNotice(`${session.reference} · ${entering ? "Entry" : "Exit"} confirmed.`);
      }
      await loadSessions();
    } catch (err) {
      setError(apiError(err) || "Could not update session. Refresh and retry.");
    } finally {
      setBusy(null);
    }
  };

  // SEARCH
  // =====================================

  const filteredSessions = sessions.filter(
    (session) => {

      const value = search.toLowerCase();

      return (

        session.reference
          .toLowerCase()
          .includes(value)

        ||

        (session.vehicle_plate || "")
          .toLowerCase()
          .includes(value)

        ||

        session.place_code
          .toLowerCase()
          .includes(value)

      );

    }
  );


  return (

    <div className="sessions-page">

      {notice && <p role="status" className="session-closed">{notice}</p>}
      {/* HEADER */}

      <div className="sessions-header">

        <div>

          <span className="sessions-eyebrow">
            MANAGEMENT
          </span>

          <h1>Parking Sessions</h1>

          <p>
            Monitor vehicle entries, parking duration and exits.
          </p>

        </div>


        <div className="sessions-header-actions">

          <button
            className="session-refresh"
            onClick={loadSessions}
          >

            <RefreshCw size={17} />

            Refresh

          </button>


          <button
            className="session-create"
            onClick={() => setShowForm(!showForm)}
          >

            <Plus size={18} />

            New Session

          </button>

        </div>

      </div>


      {/* ERROR */}

      {error && (

        <div className="session-error">

          <XCircle size={18} />

          {error}

        </div>

      )}


      {/* STATISTICS */}

      <div className="sessions-stats">

        <div className="session-stat">

          <CalendarDays size={22} />

          <div>

            <span>Total Sessions</span>

            <strong>
              {summary?.total_sessions ?? 0}
            </strong>

          </div>

        </div>


        <div className="session-stat">

          <Clock size={22} />

          <div>

            <span>Awaiting Entry</span>

            <strong>
              {summary?.pending_entry ?? 0}
            </strong>

          </div>

        </div>


        <div className="session-stat">

          <Car size={22} />

          <div>

            <span>Active Sessions</span>

            <strong>
              {summary?.active_sessions ?? 0}
            </strong>

          </div>

        </div>


        <div className="session-stat">

          <CreditCard size={22} />

          <div>

            <span>Payment Pending</span>

            <strong>
              {summary?.payment_pending ?? 0}
            </strong>

          </div>

        </div>


        <div className="session-stat">

          <CheckCircle2 size={22} />

          <div>

            <span>Closed Sessions</span>

            <strong>
              {summary?.closed_sessions ?? 0}
            </strong>

          </div>

        </div>

      </div>


      {/* CREATE SESSION */}

      {showForm && (

        <form
          className="session-form"
          onSubmit={handleSubmit}
        >

          <div className="session-form-header">

            <h2>Create Parking Session</h2>

            <button
              type="button"
              onClick={() => setShowForm(false)}
            >
              Close
            </button>

          </div>


          <div className="session-form-grid">

            <div className="session-field">

              <label>Entry Type</label>

              <select

                value={form.entry_source}

                onChange={(e) =>
                  setForm({
                    ...initialForm,
                    entry_source: e.target.value as EntrySource
                  })
                }

              >

                <option value="ANONYMOUS">
                  Anonymous Driver
                </option>

                <option value="RESERVATION">
                  Existing Reservation
                </option>

                <option value="MANUAL">
                  Manual Assignment
                </option>

              </select>

            </div>


            {form.entry_source === "RESERVATION" && (

              <div className="session-field">

                <label htmlFor="booking">Confirmed reservation</label>
                <select id="booking" required value={form.reservation_id}
                  onChange={e => {
                    const booking = bookings.find(row => row.id === Number(e.target.value));
                    setForm({ ...form, reservation_id: e.target.value,
                      vehicle_plate: booking?.vehicle_plate ?? "",
                      place_code: booking?.place_code ?? "" });
                  }}>
                  <option value="">Select a reservation</option>
                  {bookings.map(row => (
                    <option key={row.id} value={row.id}>
                      {row.reference} · {row.place_code} · {row.vehicle_plate} · {formatDate(row.start_at)} – {formatDate(row.end_at)}
                    </option>
                  ))}
                </select>
                <small>Entry is allowed during the booked time slot.</small>
              </div>

            )}


            <div className="session-field">

              <label>Vehicle Plate</label>

              <input

                disabled={form.entry_source === "RESERVATION"}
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


            <div className="session-field">

              <label>Parking Place</label>

              <select

                disabled={form.entry_source === "RESERVATION"}
                value={form.place_code}

                onChange={(e) =>
                  setForm({
                    ...form,
                    place_code: e.target.value
                  })
                }

              >

                <option value="P1">P1</option>

                <option value="P2">P2</option>

                <option value="P3">P3</option>

                <option value="P4">P4</option>

              </select>

            </div>


            <div className="session-field session-notes">

              <label>Notes</label>

              <textarea

                value={form.notes}

                onChange={(e) =>
                  setForm({
                    ...form,
                    notes: e.target.value
                  })
                }

                placeholder="Optional information..."

              />

            </div>

          </div>


          <p className="session-form-hint">

            A new session starts as PENDING_ENTRY.
            Physical entry confirmation is required
            before activation.

          </p>


          <button
            type="submit"
            className="session-submit"
            disabled={submitting}
          >

            {submitting
              ? "Creating..."
              : "Create Session"
            }

          </button>

        </form>

      )}


      {/* SESSION TABLE */}

      <div className="sessions-table-panel">

        <div className="sessions-table-header">

          <div>

            <h2>Session Records</h2>

            <span>
              All parking sessions
            </span>

          </div>


          <div className="session-search">

            <Search size={17} />

            <input

              value={search}

              onChange={(e) =>
                setSearch(e.target.value)
              }

              placeholder="Search session..."

            />

          </div>

        </div>


        {loading ? (

          <div className="session-empty">
            Loading sessions...
          </div>

        ) : filteredSessions.length === 0 ? (

          <div className="session-empty">

            <Clock size={35} />

            <p>No parking sessions found.</p>

          </div>

        ) : (

          <div className="session-table-scroll">

            <table className="session-table">

              <thead>

                <tr>

                  <th>Reference</th>

                  <th>Vehicle</th>

                  <th>Place</th>

                  <th>Entry</th>

                  <th>Exit</th>

                  <th>Duration</th>

                  <th>Payment</th>

                  <th>Status</th>

                  <th>Actions</th>

                </tr>

              </thead>


              <tbody>

                {filteredSessions.map((session) => (

                  <tr key={session.id}>

                    <td>

                      <strong>
                        {session.reference}
                      </strong>

                    </td>


                    <td>

                      <span className="session-plate">

                        {session.vehicle_plate || "Unknown"}

                      </span>

                    </td>


                    <td>

                      <span className="session-place">

                        <MapPin size={14} />

                        {session.place_code}

                      </span>

                    </td>


                    <td>
                      {formatDate(session.entry_at)}
                    </td>


                    <td>
                      {formatDate(session.exit_at)}
                    </td>


                    <td>

                      {formatDuration(
                        session.duration_minutes
                      )}

                    </td>


                    <td>

                      {session.balance_due === null
                        ? "Not calculated"
                        : `${Number(session.balance_due).toFixed(2)} DH`
                      }

                    </td>


                    <td>

                      <span
                        className={
                          `session-status status-${session.status.toLowerCase()}`
                        }
                      >

                        {statusLabels[session.status]}

                      </span>

                    </td>


                    <td>

                      <div className="session-actions">

                        {(session.status === "PENDING_ENTRY" || session.status === "ACTIVE" ||
                          (session.status === "PAYMENT_PENDING" && !session.exit_at)) && (
                          <button type="button" className="session-exit-button"
                            disabled={busy !== null} onClick={() => void advance(session)}>
                            <LogOut size={14} />
                            {busy === session.id ? "Checking…" :
                              session.status === "PENDING_ENTRY" ? "Confirm Entry" :
                              session.status === "ACTIVE" ? "Request Exit" : "Confirm Exit"}
                          </button>
                        )}
                        {session.status === "PAYMENT_PENDING" && session.exit_at && (
                          <span className="session-waiting">Exit confirmed · Awaiting settlement</span>
                        )}
                        {session.status === "CLOSED" && (

                          <span className="session-closed">

                            <CheckCircle2 size={14} />

                            Completed

                          </span>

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


export default SessionsPage;

function apiError(error: unknown): string {
  if (!isAxiosError(error)) return "";
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return Array.isArray(detail) ? detail.map(item => item.msg).join(" · ") : "";
}
