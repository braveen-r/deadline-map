import { useState } from "react";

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
          <span style={{ fontSize: 12, color: "#86EFAC" }}>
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

  return (
    <div
      style={{
        background: "#090B10",
        border: "1px solid #252B36",
        borderRadius: 8,
        padding: 14,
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
          <div style={{ fontSize: 13, fontWeight: 600 }}>Dispatch Test Alert Now</div>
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
            padding: "7px 14px",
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
            marginTop: 10,
            padding: "8px 10px",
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
        <div
          style={{
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 6,
            background: "#11151D",
            border: "1px solid #252B36",
            fontSize: 12,
          }}
        >
          <div style={{ fontWeight: 600, color: "#E5E7EB" }}>
            Dispatched count: <span style={{ color: "#668BFF" }}>{result.sent_count}</span>
          </div>
          {Array.isArray(result.channels) && result.channels.length > 0 ? (
            <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "#8993A4" }}>
              {result.channels.map((entry, idx) => (
                <li key={idx} style={{ whiteSpace: "pre-line", marginTop: 4 }}>
                  {entry}
                </li>
              ))}
            </ul>
          ) : (
            <div style={{ marginTop: 4, color: "#8993A4" }}>
              No alert payloads triggered for the current window/configuration.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AlertDispatchButton;
