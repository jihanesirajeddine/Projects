import {liveStatus} from "../services/live";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  AlertCircle,
  Car,
  CheckCircle2,
  Clock3,
  Gauge,
  ParkingCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { api } from "../services/api";
import "./ParkingPage.css";

// ==========================================
// 1. TYPES
// ==========================================

interface ParkingPlace {
  id: number;
  place_code: string;
  status: string;
  last_changed_at: string | null;
  updated_at: string | null;
}

interface ParkingStatusResponse {
  total_places: number;
  free_places: number;
  occupied_places: number;
  places: ParkingPlace[];
}

interface SensorReading {
  id: number;
  sensor_number: number;
  distance_cm: string | number | null;
  detected: boolean;
  measured_at: string;
}

type PlaceFilter = "all" | "free" | "occupied" | "unknown";

type PlaceStatus = "free" | "occupied" | "unknown";

// ==========================================
// 2. UTILITAIRES
// ==========================================

function normalizeStatus(status: string): PlaceStatus {
  if (status === "free") return "free";
  if (status === "occupied") return "occupied";
  return "unknown";
}

function getStatusLabel(status: PlaceStatus,raw?:unknown) {
  if(status==="unknown" && (Number(raw)>400 || (Number(raw)>0&&Number(raw)<2))) return "OUT OF RANGE";
  switch (status) {
    case "free":
      return "AVAILABLE";
    case "occupied":
      return "OCCUPIED";
    default:
      return "NO RECENT SIGNAL";
  }
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDistance(value?: string | number | null) {
  if (value === null || value === undefined) return "--";

  const distance = Number(value);

  if (!Number.isFinite(distance) || distance < 0) {
    return "--";
  }

  return `${distance.toFixed(1)} cm`;
}

// ==========================================
// 3. PARKING PAGE
// ==========================================

function ParkingPage() {
  const [parkingData, setParkingData] =
    useState<ParkingStatusResponse | null>(null);

  const [sensors, setSensors] = useState<SensorReading[]>([]);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [sensorWarning, setSensorWarning] =
    useState<string | null>(null);

  const [search, setSearch] = useState("");

  const [filter, setFilter] = useState<PlaceFilter>("all");

  const [selectedPlace, setSelectedPlace] =
    useState<ParkingPlace | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);

  const [detailError, setDetailError] =
    useState<string | null>(null);

  const [lastUpdated, setLastUpdated] =
    useState<Date | null>(null);

  // ========================================
  // 4. CHARGEMENT DES DONNEES
  // ========================================

  const loadParkingData = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) {
        setRefreshing(true);
      }

      try {
        const [statusResponse, sensorsResponse] =
          await Promise.all([
            api.get<ParkingStatusResponse>(
              "/api/v1/parking/status"
            ),

            api
              .get<SensorReading[]>(
                "/api/v1/sensors/latest"
              )
              .catch(() => null),
          ]);

        const places=statusResponse.data.places.map(p=>({...p,status:liveStatus(sensorsResponse?.data.find(r=>r.sensor_number===Number(p.place_code.slice(1))))}));
        setSelectedPlace(old=>old ? places.find(p=>p.place_code===old.place_code)??null : null);
        setParkingData({...statusResponse.data,places,free_places:places.filter(p=>p.status==="free").length,occupied_places:places.filter(p=>p.status==="occupied").length});

        if (sensorsResponse) {
          setSensors(sensorsResponse.data);
          setSensorWarning(null);
        } else {
          setSensorWarning(
            "Parking data is available, but sensor measurements could not be loaded."
          );
        }

        setError(null);
        setLastUpdated(new Date());

      } catch (err) {
        setParkingData(null);setSensors([]);setSelectedPlace(null);console.error("Parking loading error:", err);

        setError(
          "Unable to load parking data. Please check the backend connection."
        );

      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // ========================================
  // 5. ACTUALISATION AUTOMATIQUE
  // ========================================

  useEffect(() => {
    const initial = window.setTimeout(() => void loadParkingData(true), 0);

    const interval = window.setInterval(() => {
      void loadParkingData(false);
    }, 5000);

    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [loadParkingData]);

  // ========================================
  // 6. STATISTIQUES
  // ========================================

  const totalPlaces = parkingData?.total_places ?? 0;

  const freePlaces = parkingData?.free_places ?? 0;

  const occupiedPlaces =
    parkingData?.occupied_places ?? 0;

  const occupancyRate =
    totalPlaces > 0
      ? (occupiedPlaces / totalPlaces) * 100
      : 0;

  const places = useMemo(() => parkingData?.places ?? [], [parkingData]);

  // ========================================
  // 7. RECHERCHE ET FILTRAGE
  // ========================================

  const filteredPlaces = useMemo(() => {
    return places.filter((place) => {
      const matchesSearch = place.place_code
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const status = normalizeStatus(place.status);

      const matchesFilter =
        filter === "all" || status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [places, search, filter]);

  // ========================================
  // 8. DETAILS D'UNE PLACE
  // ========================================

  const openPlaceDetails = async (place: ParkingPlace) => {
    setSelectedPlace(place);
    setDetailLoading(true);
    setDetailError(null);

    try {
      const response = await api.get<ParkingPlace>(
        `/api/v1/parking/places/${encodeURIComponent(
          place.place_code
        )}`
      );

      setSelectedPlace(old=>old?.place_code===place.place_code?{...response.data,status:old.status}:old);

    } catch (err) {
      console.error("Place details error:", err);

      setDetailError(
        "Unable to retrieve updated place details."
      );

    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetails = () => {
    setSelectedPlace(null);
    setDetailError(null);
  };

  const selectedSensorNumber = selectedPlace
    ? Number(selectedPlace.place_code.replace("P", ""))
    : null;

  const selectedSensor = sensors.find(
    (sensor) =>
      sensor.sensor_number === selectedSensorNumber
  );

  // ========================================
  // 9. AFFICHAGE
  // ========================================

  return (
    <div className="parking-page">

      {/* PAGE HEADER */}

      <section className="welcome-section">

        <div>
          <h2>Parking Management</h2>

          <p>
            Monitor and manage all configured parking spaces.
          </p>
        </div>

        <div className="parking-refresh-area">

          <div className="last-update">
            <Clock3 size={15} />

            Last update:{" "}
            {lastUpdated
              ? lastUpdated.toLocaleTimeString("fr-FR")
              : "--:--"}
          </div>

          <button
            className="icon-button"
            onClick={() => void loadParkingData(true)}
            disabled={refreshing}
            title="Refresh parking data"
          >
            <RefreshCw
              size={17}
              className={refreshing ? "spin" : ""}
            />
          </button>

        </div>

      </section>

      {/* ERROR */}

      {error && (
        <div className="error-banner">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {sensorWarning && (
        <div className="error-banner">
          <AlertCircle size={18} />
          {sensorWarning}
        </div>
      )}

      {/* STATISTICS */}

      <section className="stats-grid">

        <div className="stat-card">
          <div className="stat-top">
            <span>Total Spaces</span>

            <div className="stat-icon blue">
              <ParkingCircle size={21} />
            </div>
          </div>

          <h3>{loading ? "--" : totalPlaces}</h3>

          <p className="stat-description">
            Registered parking spaces
          </p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Available Spaces</span>

            <div className="stat-icon green">
              <CheckCircle2 size={21} />
            </div>
          </div>

          <h3>{loading ? "--" : freePlaces}</h3>

          <p className="stat-description">
            Currently available
          </p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Occupied Spaces</span>

            <div className="stat-icon red">
              <Car size={21} />
            </div>
          </div>

          <h3>{loading ? "--" : occupiedPlaces}</h3>

          <p className="stat-description">
            Currently occupied
          </p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Occupancy Rate</span>

            <div className="stat-icon purple">
              <Gauge size={21} />
            </div>
          </div>

          <h3>
            {loading ? "--" : `${occupancyRate.toFixed(1)}%`}
          </h3>

          <p className="stat-description">
            Current parking utilization
          </p>
        </div>

      </section>

      {/* PARKING LAYOUT */}

      <section className="panel parking-management-panel">

        <div className="panel-header">

          <div>
            <h3>Parking Layout</h3>

            <p>
              Real-time status from the backend database.
            </p>
          </div>

          <span className="parking-total-badge">
            {places.length} spaces
          </span>

        </div>

        {/* SEARCH AND FILTER */}

        <div className="parking-toolbar">

          <div className="parking-search">

            <Search size={17} />

            <input
              type="text"
              placeholder="Search parking place..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

          </div>

          <select
            className="parking-filter"
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value as PlaceFilter)
            }
          >
            <option value="all">All statuses</option>
            <option value="free">Available</option>
            <option value="occupied">Occupied</option>
            <option value="unknown">Unknown</option>
          </select>

        </div>

        {/* LEGEND */}

        <div className="parking-legend">

          <span>
            <i className="legend-dot free-dot" />
            Available
          </span>

          <span>
            <i className="legend-dot occupied-dot" />
            Occupied
          </span>

          <span>
            <i className="legend-dot unknown-dot" />
            Unknown
          </span>

        </div>

        {/* PARKING SPACES */}

        {loading ? (

          <div className="parking-empty">
            Loading parking data...
          </div>

        ) : filteredPlaces.length === 0 ? (

          <div className="parking-empty">
            <AlertCircle size={25} />

            <strong>No parking places found.</strong>

            <span>
              Try changing your search or filter.
            </span>
          </div>

        ) : (

          <div className="parking-grid parking-grid-large">

            {filteredPlaces.map((place) => {

              const status = normalizeStatus(place.status);

              const sensorNumber = Number(
                place.place_code.replace("P", "")
              );

              const sensor = sensors.find(
                (item) =>
                  item.sensor_number === sensorNumber
              );

              return (
                <button
                  type="button"
                  key={place.id}
                  className={`parking-space parking-space-button ${status}`}
                  onClick={() => void openPlaceDetails(place)}
                  aria-label={`View details for ${place.place_code}`}
                >

                  <div className="space-top">

                    <span>{place.place_code}</span>

                    {status === "occupied" ? (
                      <Car size={23} />
                    ) : status === "free" ? (
                      <CheckCircle2 size={23} />
                    ) : (
                      <AlertCircle size={23} />
                    )}

                  </div>

                  <div className="space-status">
                    {getStatusLabel(status,sensor?.distance_cm)}
                  </div>

                  <div className="space-distance">

                    Sensor S{sensorNumber} ·{" "}

                    {formatDistance(sensor?.distance_cm)}

                  </div>

                </button>
              );
            })}

          </div>
        )}

        {/* FOOTER */}

        <div className="parking-footer">
          <ParkingCircle size={16} />

          Parking zone A

          <span>·</span>

          Showing {filteredPlaces.length} of {places.length} spaces

        </div>

      </section>

      {/* PLACE DETAILS MODAL */}

      {selectedPlace && (

        <div className="parking-modal-backdrop">

          <section
            className="panel parking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="parking-modal-title"
          >

            <div className="parking-modal-header">

              <div>
                <span className="parking-modal-subtitle">
                  PARKING PLACE DETAILS
                </span>

                <h2 id="parking-modal-title">
                  {selectedPlace.place_code}
                </h2>
              </div>

              <button
                className="parking-modal-close"
                onClick={closeDetails}
                aria-label="Close details"
              >
                <X size={20} />
              </button>

            </div>

            {detailLoading && (
              <p className="parking-detail-message">
                Loading details...
              </p>
            )}

            {detailError && (
              <div className="error-banner">
                <AlertCircle size={17} />
                {detailError}
              </div>
            )}

            <div className="parking-detail-status">

              <span
                className={`parking-status-chip ${normalizeStatus(
                  selectedPlace.status
                )}`}
              >
                {getStatusLabel(
                  normalizeStatus(selectedPlace.status),selectedSensor?.distance_cm
                )}
              </span>

            </div>

            <div className="parking-detail-grid">

              <div className="parking-detail-item">
                <span>Place ID</span>
                <strong>{selectedPlace.id}</strong>
              </div>

              <div className="parking-detail-item">
                <span>Parking Code</span>
                <strong>{selectedPlace.place_code}</strong>
              </div>

              <div className="parking-detail-item">
                <span>Associated Sensor</span>
                <strong>
                  S{selectedSensorNumber}
                </strong>
              </div>

              <div className="parking-detail-item">
                <span>Sensor Distance</span>
                <strong>
                  {formatDistance(selectedSensor?.distance_cm)}
                </strong>
              </div>

              <div className="parking-detail-item">
                <span>Last Status Change</span>
                <strong>
                  {formatDate(selectedPlace.last_changed_at)}
                </strong>
              </div>

              <div className="parking-detail-item">
                <span>Last Update</span>
                <strong>
                  {formatDate(selectedPlace.updated_at)}
                </strong>
              </div>

            </div>

            <button
              className="primary-button parking-modal-button"
              onClick={closeDetails}
            >
              Close Details
            </button>

          </section>

        </div>

      )}

    </div>
  );
}

export default ParkingPage;
