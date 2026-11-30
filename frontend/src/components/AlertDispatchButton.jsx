import React, { useState } from "react";

function parseAlertCard(rawText, index) {
  const lines = String(rawText || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const header = lines[0] || `Alert #${index + 1}`;
  const match = header.match(
    /^\[([^\]]+)\]\s+([^\s(]+)\s*\(([^)]+)\)\s*[—-]\s*(.+)$/
  );

  const badge = match ? match[1] : "ALERT";
  const resourceId = match ? match[2] : header;
  const kind = match ? match[3] : "resource";
  const timing = match ? match[4] : "";

  let owner = "";
  let priority = "";
  let breaks = "";
  let action = "";

  for (const line of lines.slice(1)) {
    if (line.startsWith("Owner:")) {
      const parts = line.split("|").map((p) => p.trim());
      owner = parts[0].replace(/^Owner:\s*/i, "");
      const prioPart = parts.find((p) => p.toLowerCase().startsWith("priority:"));
      if (prioPart) priority = prioPart.replace(/^Priority:\s*/i, "");
    } else if (line.startsWith("Breaks:")) {
      breaks = line.replace(/^Breaks:\s*/i, "");
    } else if (line.toLowerCase().startsWith("recommended action:")) {
      action = line.replace(/^Recommended action:\s*/i, "");
    }
  }

  const isCritical =
    badge.toUpperCase().includes("CRITICAL") ||
    badge.toUpperCase().includes("EXPIRED") ||
    badge.toUpperCase().includes("ERROR");

  return {
    id: `${resourceId}-${index}`,
    badge,
    resourceId,
    kind,
    timing,
    owner,
    priority,
    breaks,
    action,
    isCritical,
  };
}

export default function AlertDispatchButton({
  windowDays = 14,
  offline = true,
  onDispatched,
  compact = false,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function handleSendAlert() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        window: String(windowDays),
        offline: String(Boolean(offline)),
      });
      const res = await fetch(`/api/alerts/dispatch?${params.toString()}`, {
        method: "POST",
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setResult(data);
      if (typeof onDispatched === "function") {
        onDispatched(data);
      }
    } catch (err) {
      setError(err?.message || "Failed to dispatch alert");
    } finally {
      setLoading(false);
    }
  }

  const parsedCards = Array.isArray(result?.sent_messages)
    ? result.sent_messages.map(parseAlertCard)
    : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={handleSendAlert}
          disabled={loading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: compact ? "7px 13px" : "9px 15px",
            borderRadius: 8,
            border: "1px solid var(--accent-border)",
            background: loading ? "var(--accent-deep)" : "var(--accent)",
            color: "var(--on-accent)",
            fontSize: compact ? 12.5 : 13.5,
            fontWeight: 600,
            cursor: loading ? "wait" : "pointer",
          }}
        >
          <span>{loading ? "Dispatching..." : "Send Test Alert"}</span>
        </button>

        {result && !compact && (
          <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Dispatched {result.dispatched_count ?? parsedCards.length} alert(s)
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--crit-bg)",
            border: "1px solid var(--crit-border)",
            color: "var(--crit-text)",
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}

      {!compact && result && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {parsedCards.length === 0 ? (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 8,
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-subtle)",
                color: "var(--text-secondary)",
                fontSize: 13,
              }}
            >
              No deadlines matched the current alert thresholds for window={windowDays}d.
            </div>
          ) : (
            parsedCards.map((card) => (
              <div
                key={card.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: 8,
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border-subtle)",
                  borderLeft: `4px solid ${
                    card.isCritical ? "var(--crit-text)" : "var(--warn-text)"
                  }`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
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
                        background: card.isCritical ? "var(--crit-bg)" : "var(--warn-bg)",
                        color: card.isCritical ? "var(--crit-text)" : "var(--warn-text)",
                        border: `1px solid ${
                          card.isCritical ? "var(--crit-border)" : "var(--warn-border)"
                        }`,
                      }}
                    >
                      {card.badge}
                    </span>
                    <strong style={{ fontSize: 13.5 }}>{card.resourceId}</strong>
                    <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      ({card.kind})
                    </span>
                  </div>
                  {card.timing && (
                    <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {card.timing}
                    </span>
                  )}
                </div>

                {(card.owner || card.priority) && (
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {card.owner && <span>Owner: {card.owner}</span>}
                    {card.owner && card.priority && <span> · </span>}
                    {card.priority && <span className="mono">Priority: {card.priority}</span>}
                  </div>
                )}

                {card.breaks && (
                  <div style={{ fontSize: 12.5 }}>
                    <strong>Breaks:</strong> {card.breaks}
                  </div>
                )}

                {card.action && (
                  <div
                    className="mono"
                    style={{
                      fontSize: 11.5,
                      padding: "7px 10px",
                      borderRadius: 6,
                      background: "var(--bg-elevated)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Action: {card.action}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
