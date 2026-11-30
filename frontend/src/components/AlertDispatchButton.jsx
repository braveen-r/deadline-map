import { useState } from "react";

const BADGE_THEMES = {
  CRITICAL: {
    bg: "rgba(239,68,68,0.14)",
    border: "#EF4444",
    color: "#FCA5A5",
  },
  EXPIRED: {
    bg: "rgba(239,68,68,0.14)",
    border: "#EF4444",
    color: "#FCA5A5",
  },
  WARNING: {
    bg: "rgba(245,158,11,0.14)",
    border: "#F59E0B",
    color: "#FCD34D",
  },
  DEFAULT: {
    bg: "rgba(102,139,255,0.14)",
    border: "#668BFF",
    color: "#93C5FD",
  },
};

function parseAlertEntry(raw) {
  const lines = String(raw)
    .split("\n")
    .map((line) => line.replace(/^-\s*/, "").trim())
    .filter(Boolean);

  const header = lines[0] || "";
  const headerMatch = header.match(
    /^\[([A-Z]+)(?:\s*·\s*severity=([^\]]+))?\]\s*([^\s(]+)\s*\(([^)]+)\)\s*—\s*(.+)$/i
  );

  let level = "DEFAULT";
  let severity = "";
  let resourceId = header;
  let kind = "";
  let timing = "";

  if (headerMatch) {
    level = headerMatch[1].toUpperCase();
    severity = headerMatch[2] || "";
    resourceId = headerMatch[3];
    kind = headerMatch[4];
    timing = headerMatch[5];
  }

  let owner = "";
  let priority = "";
  let breaks = "";
  let action = "";
  const extraLines = [];

  for (const line of lines.slice(1)) {
    if (line.startsWith("Owner:")) {
      const parts = line.split("|").map((p) => p.trim());
      owner = parts[0].replace(/^Owner:\s*/, "");
      if (parts[1]?.startsWith("Priority:")) {
        priority = parts[1].replace(/^Priority:\s*/, "");
      }
    } else if (line.startsWith("Breaks:")) {
      breaks = line.replace(/^Breaks:\s*/, "");
    } else if (line.startsWith("Recommended action:")) {
      action = line.replace(/^Recommended action:\s*/, "");
    } else {
      extraLines.push(line);
    }
  }

  return {
    level,
    severity,
    resourceId,
    kind,
    timing,
    owner,
    priority,
    breaks,
    action,
    extraLines,
    isStructured: Boolean(headerMatch),
  };
}

export function AlertDispatchButton({
  apiBase = "",
  windowDays = 14,
  offline = true,
  compact = false,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function handleSendAlert() {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        window: String(windowDays),
        offline: String(offline),
      });
      const response = await fetch(`${apiBase}/api/alerts/dispatch?${params.toString()}`, {
        method: "POST",
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Dispatch endpoint returned ${response.status}`);
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError(err.message || "Failed to dispatch alerts");
    } finally {
      setLoading(false);
    }
  }

  if (compact) {
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          onClick={handleSendAlert}
          disabled={loading}
          style={{
            background: "rgba(102,139,255,0.16)",
            color: "#E5E7EB",
            border: "1px solid rgba(102,139,255,0.45)",
            borderRadius: 6,
            padding: "6px 12px",
            fontSize: 12,
            fontWeight: 600,
            cursor: loading ? "not-allowed" : "pointer",
            opacity: loading ? 0.65 : 1,
          }}
        >
          {loading ? "Sending..." : "Send Test Alert"}
        </button>
        {result && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 999,
              background: "rgba(34,197,94,0.14)",
              border: "1px solid #22C55E",
              color: "#86EFAC",
            }}
          >
            Sent: {result.sent_count}
          </span>
        )}
        {error && (
          <span style={{ fontSize: 12, color: "#FCA5A5" }}>
            Alert error
          </span>
        )}
      </div>
    );
  }

  const parsedEntries = Array.isArray(result?.channels)
    ? result.channels.map(parseAlertEntry)
    : [];

  return (
    <div
      style={{
        background: "#090B10",
        border: "1px solid #252B36",
        borderRadius: 8,
        padding: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Dispatch Test Alert Now</div>
          <div style={{ fontSize: 12, color: "#8993A4", marginTop: 2 }}>
            Posts to <code>/api/alerts/dispatch</code> with <code>window={windowDays}</code> and{" "}
            <code>offline={String(offline)}</code> using <code>.env</code> / environment variables.
          </div>
        </div>

        <button
          type="button"
          onClick={handleSendAlert}
          disabled={loading}
          style={{
            background: "#668BFF",
            color: "#090B10",
            border: "none",
            borderRadius: 6,
            padding: "8px 14px",
            fontSize: 12,
            fontWeight: 600,
            cursor: loading ? "not-allowed" : "pointer",
            opacity: loading ? 0.65 : 1,
          }}
        >
          {loading ? "Sending Alert..." : "Send Test Alert"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 6,
            background: "rgba(239,68,68,0.14)",
            border: "1px solid #EF4444",
            color: "#FCA5A5",
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingBottom: 10,
              marginBottom: 12,
              borderBottom: "1px solid #252B36",
            }}
          >
            <span style={{ fontSize: 12, color: "#8993A4", fontWeight: 600, letterSpacing: "0.03em" }}>
              DISPATCHED PAYLOADS
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: "2px 10px",
                borderRadius: 999,
                background: "rgba(102,139,255,0.16)",
                border: "1px solid rgba(102,139,255,0.45)",
                color: "#93C5FD",
              }}
            >
              {result.sent_count} Alert{result.sent_count === 1 ? "" : "s"} Sent
            </span>
          </div>

          {parsedEntries.length > 0 ? (
            <div style={{ display: "grid", gap: 10 }}>
              {parsedEntries.map((item, idx) => {
                const theme = BADGE_THEMES[item.level] || BADGE_THEMES.DEFAULT;
                return (
                  <div
                    key={idx}
                    style={{
                      background: "#11151D",
                      border: "1px solid #252B36",
                      borderLeft: `3px solid ${theme.border}`,
                      borderRadius: 7,
                      padding: "12px 14px",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: theme.bg,
                            border: `1px solid ${theme.border}`,
                            color: theme.color,
                          }}
                        >
                          {item.level}
                        </span>
                        <span style={{ fontSize: 14, fontWeight: 600, color: "#E5E7EB" }}>
                          {item.resourceId}
                        </span>
                        {item.kind && (
                          <span
                            style={{
                              fontSize: 11,
                              color: "#8993A4",
                              background: "#090B10",
                              border: "1px solid #252B36",
                              borderRadius: 4,
                              padding: "1px 6px",
                            }}
                          >
                            {item.kind}
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}>
                        {item.timing && (
                          <span style={{ color: theme.color, fontWeight: 600 }}>{item.timing}</span>
                        )}
                        {item.priority && (
                          <span style={{ color: "#8993A4" }}>Priority {item.priority}</span>
                        )}
                      </div>
                    </div>

                    {(item.owner || item.severity) && (
                      <div style={{ fontSize: 12, color: "#8993A4" }}>
                        {item.owner && (
                          <>
                            Owner: <span style={{ color: "#E5E7EB" }}>{item.owner}</span>
                          </>
                        )}
                        {item.owner && item.severity && " · "}
                        {item.severity && (
                          <>
                            Severity: <span style={{ color: "#E5E7EB" }}>{item.severity}</span>
                          </>
                        )}
                      </div>
                    )}

                    {item.breaks && (
                      <div style={{ fontSize: 12, color: "#8993A4" }}>
                        Breaks: <span style={{ color: "#FCA5A5" }}>{item.breaks}</span>
                      </div>
                    )}

                    {item.action && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#93C5FD",
                          background: "rgba(102,139,255,0.08)",
                          border: "1px solid rgba(102,139,255,0.25)",
                          borderRadius: 5,
                          padding: "6px 10px",
                        }}
                      >
                        <strong>Recommended action:</strong> {item.action}
                      </div>
                    )}

                    {item.extraLines.map((extra, extraIdx) => (
                      <div key={extraIdx} style={{ fontSize: 12, color: "#8993A4" }}>
                        {extra}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: "#8993A4" }}>
              No alert payloads triggered for the current window/configuration.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AlertDispatchButton;
