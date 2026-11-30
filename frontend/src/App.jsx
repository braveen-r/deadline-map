import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./styles/theme.css";
import AlertDispatchButton from "./components/AlertDispatchButton";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "deadlines", label: "Deadlines" },
  { id: "graph", label: "Blast Radius" },
  { id: "history", label: "History" },
  { id: "alerts", label: "Alerts & Metrics" },
];

function normalizeStatus(status) {
  return String(status || "unknown").toLowerCase();
}

function statusBadgeStyle(status) {
  const s = normalizeStatus(status);
  if (s === "expired" || s === "critical" || s === "error") {
    return {
      bg: "var(--crit-bg)",
      text: "var(--crit-text)",
      border: "var(--crit-border)",
    };
  }
  if (s === "warning") {
    return {
      bg: "var(--warn-bg)",
      text: "var(--warn-text)",
      border: "var(--warn-border)",
    };
  }
  return {
    bg: "var(--ok-bg)",
    text: "var(--ok-text)",
    border: "var(--ok-border)",
  };
}

function formatDays(days) {
  if (days === null || days === undefined || Number.isNaN(Number(days))) return "—";
  const n = Number(days);
  if (n < 0) return `${Math.abs(n)}d overdue`;
  if (n === 0) return "Today (0d)";
  return `in ${n}d`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [windowDays, setWindowDays] = useState(14);
  const [offline, setOffline] = useState(() => {
    try {
      const saved = localStorage.getItem("deadline-map-offline");
      if (saved === "true") return true;
      if (saved === "false") return false;
    } catch (_) {}
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem("deadline-map-offline", String(offline));
    } catch (_) {}
  }, [offline]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [statusData, setStatusData] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [metricsText, setMetricsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        window: String(windowDays),
        offline: String(Boolean(offline)),
      });
      const [statusRes, historyRes, metricsRes] = await Promise.all([
        fetch(`/api/status?${qs.toString()}`),
        fetch("/api/history?limit=25"),
        fetch("/metrics").catch(() => null),
      ]);

      if (!statusRes.ok) {
        throw new Error(`Status endpoint returned ${statusRes.status}`);
      }
      const statusJson = await statusRes.json();
      setStatusData(statusJson);

      if (historyRes.ok) {
        const histJson = await historyRes.json();
        setHistoryData(
          Array.isArray(histJson) ? histJson : histJson.snapshots || histJson.items || []
        );
      }

      if (metricsRes && metricsRes.ok) {
        setMetricsText(await metricsRes.text());
      }

      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err?.message || "Unable to reach deadline-map backend");
    } finally {
      setLoading(false);
    }
  }, [windowDays, offline]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const impacts = useMemo(() => {
    if (!statusData) return [];
    return Array.isArray(statusData.impacts)
      ? statusData.impacts
      : Array.isArray(statusData.deadlines)
      ? statusData.deadlines
      : [];
  }, [statusData]);

  const filteredImpacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return impacts.filter((item) => {
      const st = normalizeStatus(item.status);
      if (statusFilter === "at_risk" && !["expired", "critical", "warning", "error"].includes(st)) {
        return false;
      } else if (statusFilter !== "all" && statusFilter !== "at_risk" && st !== statusFilter) {
        return false;
      }

      if (!q) return true;
      const servicesStr = Array.isArray(item.affected_services)
        ? item.affected_services.map((s) => `${s.service_name} ${s.impact}`).join(" ")
        : "";
      const hay = [
        item.resource_id,
        item.kind,
        item.owner,
        item.status,
        item.severity,
        item.renewal_hint,
        servicesStr,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [impacts, search, statusFilter]);

  const servicesSummary = useMemo(() => {
    const map = new Map();
    for (const item of impacts) {
      const list = Array.isArray(item.affected_services) ? item.affected_services : [];
      for (const svc of list) {
        const key = svc.service_name || "unknown-service";
        if (!map.has(key)) {
          map.set(key, {
            name: key,
            criticality: svc.criticality || "medium",
            dependencies: [],
          });
        }
        map.get(key).dependencies.push({
          resource_id: item.resource_id,
          kind: item.kind,
          status: item.status,
          days_remaining: item.days_remaining,
          priority_score: item.priority_score,
          impact: svc.impact,
          renewal_hint: item.renewal_hint,
        });
      }
    }
    return Array.from(map.values());
  }, [impacts]);

  const counts = useMemo(() => {
    let criticalOrExpired = 0;
    let warning = 0;
    let healthy = 0;
    for (const item of impacts) {
      const s = normalizeStatus(item.status);
      if (s === "expired" || s === "critical" || s === "error") criticalOrExpired += 1;
      else if (s === "warning") warning += 1;
      else healthy += 1;
    }
    return {
      total: impacts.length,
      criticalOrExpired,
      warning,
      healthy,
      servicesAtRisk: statusData?.services_at_risk_count ?? 0,
      inWindow: statusData?.deadlines_in_window_count ?? 0,
      healthScore: statusData?.health_score ?? "—",
    };
  }, [impacts, statusData]);

  return (
    <div style={{ minHeight: "100vh", width: "100%", display: "flex", flexDirection: "column" }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          background: "var(--bg-surface)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div
          style={{
            width: "100%",
            padding: "12px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 28,
            flexWrap: "wrap",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          {/* Left: Brand & Telemetry */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 320 }}>
            <div
              aria-hidden="true"
              style={{
                width: 36,
                height: 36,
                flexShrink: 0,
                borderRadius: 9,
                background: "var(--accent-soft)",
                border: "1px solid var(--accent-border)",
                display: "grid",
                placeItems: "center",
                color: "var(--accent)",
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="8" />
                <polyline points="12 7 12 12 15.5 14" />
              </svg>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, fontSize: 16.5, letterSpacing: "-0.015em" }}>
                  deadline-map
                </span>
                <span style={{ color: "var(--text-muted)", fontSize: 13 }}>/</span>
                <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
                  Infrastructure Blast-Radius &amp; Expiry Monitor
                </span>
              </div>

              <div
                className="mono"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 11.5,
                  color: "var(--text-muted)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    flexShrink: 0,
                    borderRadius: "50%",
                    background: error ? "var(--crit-text)" : "var(--ok-text)",
                    display: "inline-block",
                  }}
                />
                <span style={{ minWidth: 116 }}>
                  {error ? "BACKEND DOWN" : "MONITOR ACTIVE"}
                </span>
                <span>·</span>
                <span style={{ minWidth: 104 }}>
                  {offline ? "MODE: OFFLINE" : "MODE: LIVE"}
                </span>
                {lastUpdated && (
                  <>
                    <span>·</span>
                    <span
                      style={{
                        minWidth: 148,
                        textAlign: "center",
                        padding: "2px 8px",
                        borderRadius: 6,
                        background: "var(--accent-soft)",
                        border: "1px solid var(--accent-border)",
                        color: "var(--accent)",
                        fontWeight: 600,
                      }}
                    >
                      LAST SYNC {lastUpdated}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Spaced Controls */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              flexWrap: "wrap",
              marginLeft: "auto",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 12px",
                borderRadius: 8,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                fontSize: 12.5,
                color: "var(--text-secondary)",
              }}
            >
              <span>Lookahead</span>
              <select
                value={windowDays}
                onChange={(e) => setWindowDays(Number(e.target.value))}
                className="mono"
                style={{
                  minWidth: 74,
                  background: "var(--bg-subtle)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 6,
                  padding: "3px 8px",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
              </select>
            </div>

            <label
              style={{
                minWidth: 138,
                justifyContent: "center",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 12px",
                borderRadius: 8,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                fontSize: 12.5,
                color: "var(--text-secondary)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <input
                type="checkbox"
                checked={offline}
                onChange={(e) => setOffline(e.target.checked)}
                style={{ accentColor: "var(--accent)", cursor: "pointer" }}
              />
              <span>Offline Probes</span>
            </label>

            <button
              type="button"
              onClick={loadDashboard}
              style={{
                minWidth: 96,
                padding: "7px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elevated)",
                color: "var(--text-primary)",
                fontSize: 12.5,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              {loading ? "Syncing..." : "Sync Now"}
            </button>

            <div
              style={{
                width: 1,
                height: 24,
                background: "var(--border-subtle)",
                margin: "0 2px",
              }}
            />

            <AlertDispatchButton
              compact
              windowDays={windowDays}
              offline={offline}
              onDispatched={() => {
                setActiveTab("alerts");
                loadDashboard();
              }}
            />
          </div>
        </div>

        {/* Navigation Rail */}
        <nav
          aria-label="Primary sections"
          style={{
            width: "100%",
            padding: "0 32px",
            display: "flex",
            alignItems: "center",
            gap: 6,
            overflowX: "auto",
          }}
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: "11px 16px",
                  border: "none",
                  borderBottom: selected
                    ? "2px solid var(--accent)"
                    : "2px solid transparent",
                  background: selected ? "var(--accent-soft)" : "transparent",
                  color: selected ? "var(--text-primary)" : "var(--text-secondary)",
                  fontWeight: selected ? 600 : 500,
                  fontSize: 13,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main
        style={{
          flex: 1,
          width: "100%",
          padding: "24px 28px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {error && (
          <div
            role="alert"
            style={{
              padding: "14px 16px",
              borderRadius: 10,
              background: "var(--crit-bg)",
              border: "1px solid var(--crit-border)",
              color: "var(--crit-text)",
              fontSize: 13.5,
            }}
          >
            <strong>Connection issue:</strong> {error}
          </div>
        )}

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 16,
          }}
        >
          <KpiCard
            label="Health Score"
            value={counts.healthScore}
            sub="Inventory resilience"
            accent="var(--accent)"
          />
          <KpiCard
            label="Urgent / Expired"
            value={counts.criticalOrExpired}
            sub="Critical or expired items"
            accent="var(--crit-text)"
          />
          <KpiCard
            label={`Due in ${windowDays}d Window`}
            value={counts.inWindow}
            sub={`${counts.servicesAtRisk} service(s) at risk`}
            accent="var(--warn-text)"
          />
          <KpiCard
            label="Tracked Deadlines"
            value={counts.total}
            sub={`${counts.healthy} healthy`}
            accent="var(--ok-text)"
          />
        </section>

        {activeTab === "overview" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
              gap: 18,
            }}
          >
            <SurfaceCard title="Priority Deadlines" subtitle="Sorted by urgency and blast radius">
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {impacts.length === 0 ? (
                  <EmptyState text="No deadlines found in inventory." />
                ) : (
                  impacts.slice(0, 6).map((item) => {
                    const badge = statusBadgeStyle(item.status);
                    return (
                      <div
                        key={item.resource_id}
                        style={{
                          padding: "12px 14px",
                          borderRadius: 10,
                          background: "var(--bg-subtle)",
                          border: "1px solid var(--border-subtle)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              className="mono"
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 7px",
                                borderRadius: 6,
                                background: badge.bg,
                                color: badge.text,
                                border: `1px solid ${badge.border}`,
                              }}
                            >
                              {String(item.status || "").toUpperCase()}
                            </span>
                            <strong style={{ fontSize: 14 }}>{item.resource_id}</strong>
                          </div>
                          <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                            {formatDays(item.days_remaining)}
                          </span>
                        </div>

                        <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                          {item.kind} · Owner: {item.owner || "—"} · Priority:{" "}
                          <span className="mono">{item.priority_score ?? "—"}</span>
                        </div>

                        {Array.isArray(item.affected_services) &&
                          item.affected_services.length > 0 && (
                            <div style={{ fontSize: 12.5 }}>
                              <strong>Breaks:</strong>{" "}
                              {item.affected_services
                                .map((s) => `${s.service_name} (${s.impact})`)
                                .join(", ")}
                            </div>
                          )}
                      </div>
                    );
                  })
                )}
              </div>
            </SurfaceCard>

            <SurfaceCard
              title="Service Blast Radius"
              subtitle="Dependent services and what fails on expiry"
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {servicesSummary.length === 0 ? (
                  <EmptyState text="No mapped service dependencies in inventory." />
                ) : (
                  servicesSummary.map((svc) => (
                    <div
                      key={svc.name}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "var(--bg-subtle)",
                        border: "1px solid var(--border-subtle)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <strong style={{ fontSize: 14 }}>{svc.name}</strong>
                        <span
                          className="mono"
                          style={{
                            fontSize: 11,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: "var(--accent-soft)",
                            color: "var(--accent)",
                            border: "1px solid var(--accent-border)",
                          }}
                        >
                          criticality: {svc.criticality}
                        </span>
                      </div>
                      {svc.dependencies.map((dep, idx) => (
                        <div
                          key={`${svc.name}-${dep.resource_id}-${idx}`}
                          style={{ fontSize: 12.5, color: "var(--text-secondary)" }}
                        >
                          <span className="mono" style={{ color: "var(--text-primary)" }}>
                            {dep.resource_id}
                          </span>{" "}
                          ({formatDays(dep.days_remaining)}) — {dep.impact}
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </SurfaceCard>
          </div>
        )}

        {activeTab === "deadlines" && (
          <SurfaceCard
            title="All Tracked Deadlines"
            subtitle="Filter by status or search resources, owners, and services"
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 14,
              }}
            >
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[
                  ["all", "All"],
                  ["at_risk", "Needs Action"],
                  ["expired", "Expired"],
                  ["critical", "Critical"],
                  ["warning", "Warning"],
                  ["ok", "Healthy"],
                ].map(([key, label]) => {
                  const active = statusFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      style={{
                        padding: "6px 11px",
                        borderRadius: 999,
                        border: active
                          ? "1px solid var(--accent-border)"
                          : "1px solid var(--border-subtle)",
                        background: active ? "var(--accent-soft)" : "var(--bg-subtle)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                        fontSize: 12,
                        fontWeight: active ? 600 : 500,
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search resource, owner, service..."
                style={{
                  minWidth: 260,
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-subtle)",
                  color: "var(--text-primary)",
                  fontSize: 13,
                }}
              />
            </div>

            {filteredImpacts.length === 0 ? (
              <EmptyState text="No deadlines match the active filter." />
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 13,
                    textAlign: "left",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid var(--border-strong)",
                        color: "var(--text-secondary)",
                        fontSize: 11.5,
                        textTransform: "uppercase",
                      }}
                    >
                      <th style={{ padding: "10px 12px" }}>Status</th>
                      <th style={{ padding: "10px 12px" }}>Resource</th>
                      <th style={{ padding: "10px 12px" }}>Remaining</th>
                      <th style={{ padding: "10px 12px" }}>Priority</th>
                      <th style={{ padding: "10px 12px" }}>Impacted Services</th>
                      <th style={{ padding: "10px 12px" }}>Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredImpacts.map((item) => {
                      const badge = statusBadgeStyle(item.status);
                      return (
                        <tr
                          key={item.resource_id}
                          style={{ borderBottom: "1px solid var(--border-subtle)" }}
                        >
                          <td style={{ padding: "12px" }}>
                            <span
                              className="mono"
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "3px 8px",
                                borderRadius: 6,
                                background: badge.bg,
                                color: badge.text,
                                border: `1px solid ${badge.border}`,
                              }}
                            >
                              {String(item.status || "").toUpperCase()}
                            </span>
                          </td>
                          <td style={{ padding: "12px" }}>
                            <div style={{ fontWeight: 600 }}>{item.resource_id}</div>
                            <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                              {item.kind} · {item.owner || "—"}
                            </div>
                          </td>
                          <td className="mono" style={{ padding: "12px", whiteSpace: "nowrap" }}>
                            {formatDays(item.days_remaining)}
                          </td>
                          <td className="mono" style={{ padding: "12px" }}>
                            {item.priority_score ?? "—"}
                          </td>
                          <td style={{ padding: "12px" }}>
                            {Array.isArray(item.affected_services) &&
                            item.affected_services.length > 0
                              ? item.affected_services
                                  .map((s) => `${s.service_name} (${s.impact})`)
                                  .join(", ")
                              : "No mapped services"}
                          </td>
                          <td style={{ padding: "12px", color: "var(--text-secondary)" }}>
                            {item.renewal_hint || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>
        )}

        {activeTab === "graph" && (
          <SurfaceCard
            title="Dependency & Blast-Radius Map"
            subtitle="Visualizing which services break when each upstream deadline lapses"
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: 14,
              }}
            >
              {impacts.map((item) => {
                const badge = statusBadgeStyle(item.status);
                const deps = Array.isArray(item.affected_services) ? item.affected_services : [];
                return (
                  <div
                    key={item.resource_id}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: "var(--bg-subtle)",
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{item.resource_id}</div>
                        <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {item.kind} · {formatDays(item.days_remaining)}
                        </div>
                      </div>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "2px 7px",
                          borderRadius: 6,
                          background: badge.bg,
                          color: badge.text,
                          border: `1px solid ${badge.border}`,
                        }}
                      >
                        {String(item.status || "").toUpperCase()}
                      </span>
                    </div>

                    <div
                      style={{
                        paddingLeft: 12,
                        borderLeft: "2px solid var(--accent-border)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      {deps.length === 0 ? (
                        <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                          No downstream services mapped
                        </span>
                      ) : (
                        deps.map((d, i) => (
                          <div key={`${item.resource_id}-${i}`} style={{ fontSize: 12.5 }}>
                            <strong>{d.service_name}</strong>{" "}
                            <span className="mono" style={{ color: "var(--accent)", fontSize: 11 }}>
                              [{d.criticality}]
                            </span>
                            <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
                              {d.impact}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfaceCard>
        )}

        {activeTab === "history" && (
          <SurfaceCard
            title="DuckDB Snapshot History"
            subtitle="Historical runs recorded by CLI or systemd timer"
          >
            {historyData.length === 0 ? (
              <EmptyState text="No snapshots recorded yet. Run deadline-map status --db snapshots.duckdb to log snapshots." />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {historyData.map((row, idx) => (
                  <div
                    key={row.id || row.recorded_at || idx}
                    className="mono"
                    style={{
                      padding: "11px 14px",
                      borderRadius: 8,
                      background: "var(--bg-subtle)",
                      border: "1px solid var(--border-subtle)",
                      fontSize: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      {row.recorded_at || row.timestamp || row.as_of || `Snapshot #${idx + 1}`}
                    </span>
                    <span style={{ color: "var(--text-secondary)" }}>
                      health: {row.health_score ?? "—"} · window: {row.window_days ?? windowDays}d ·
                      at risk: {row.services_at_risk_count ?? "—"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        )}

        {activeTab === "alerts" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
              gap: 18,
            }}
          >
            <SurfaceCard
              title="Webhook & Alert Dispatch"
              subtitle="Trigger alerts via POST /api/alerts/dispatch and preview formatted items"
            >
              <AlertDispatchButton
                windowDays={windowDays}
                offline={offline}
                onDispatched={loadDashboard}
              />
            </SurfaceCard>

            <SurfaceCard
              title="Prometheus Metrics (/metrics)"
              subtitle="Live gauge output scraped by Prometheus or node exporter textfile collector"
            >
              <pre
                className="mono"
                style={{
                  margin: 0,
                  padding: 14,
                  borderRadius: 8,
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: 11.5,
                  lineHeight: 1.5,
                  overflowX: "auto",
                  maxHeight: 360,
                  color: "var(--text-secondary)",
                }}
              >
                {metricsText || "# Metrics endpoint not available or empty"}
              </pre>
            </SurfaceCard>
          </div>
        )}
      </main>
    </div>
  );
}

function KpiCard({ label, value, sub, accent }) {
  return (
    <div
      style={{
        padding: "16px 18px",
        borderRadius: 10,
        background: "var(--bg-elevated)",
        border: "1px solid var(--border-subtle)",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>
        {label}
      </span>
      <span
        className="mono"
        style={{ fontSize: 26, fontWeight: 700, color: accent || "var(--text-primary)" }}
      >
        {value}
      </span>
      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{sub}</span>
    </div>
  );
}

function SurfaceCard({ title, subtitle, children }) {
  return (
    <section
      style={{
        padding: 18,
        borderRadius: 12,
        background: "var(--bg-elevated)",
        border: "1px solid var(--border-subtle)",
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 650 }}>{title}</h2>
        {subtitle && (
          <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
            {subtitle}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

function EmptyState({ text }) {
  return (
    <div
      style={{
        padding: "18px 14px",
        borderRadius: 8,
        background: "var(--bg-subtle)",
        border: "1px dashed var(--border-strong)",
        color: "var(--text-secondary)",
        fontSize: 13,
        textAlign: "center",
      }}
    >
      {text}
    </div>
  );
}
