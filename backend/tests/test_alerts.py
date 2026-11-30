from datetime import date, timedelta
from pathlib import Path

from app.alerts.config import alert_config_from_env
from app.alerts.notifier import dispatch_report_alerts
from app.graph.blast_radius import compute_blast_radius, evaluate_manual_resource
from app.inventory.models import load_inventory_from_text
from app.probes.models import ProbeResult


def test_dispatch_report_alerts_webhooks_telegram_and_email():
    today = date(2026, 11, 30)
    crit_date = (today + timedelta(days=7)).isoformat()
    warn_date = (today + timedelta(days=14)).isoformat()

    inventory = load_inventory_from_text(
        f"""
thresholds:
  warning_days: 30
  critical_days: 7
resources:
  - id: token-ghcr-ci
    kind: token
    owner: Braveen R
    expires_on: "{crit_date}"
    renewal_hint: Rotate GHCR token and update GitHub Actions secrets
  - id: trial-cloud-db
    kind: trial
    owner: Braveen R
    expires_on: "{warn_date}"
    renewal_hint: Export DuckDB backup before trial ends
services:
  - name: gitops-devsecops-k8s
    criticality: high
    depends_on:
      - resource: token-ghcr-ci
        impact: CI container image push fails
  - name: focus-ledger-demo
    criticality: medium
    depends_on:
      - resource: trial-cloud-db
        impact: Demo database pauses
"""
    )

    probe_results: dict[str, ProbeResult] = {}
    for res in inventory.resources:
        manual = res.resolved_manual_expiry()
        if manual is not None:
            probe_results[res.id] = evaluate_manual_resource(res, inventory.thresholds, today)
        else:
            probe_results[res.id] = ProbeResult(
                resource_id=res.id,
                kind=res.kind,
                status="ok",
                days_remaining=60,
                expires_on=date(2027, 1, 29),
                detail=f"{res.kind} '{res.id}' healthy in offline test",
            )

    report = compute_blast_radius(inventory, probe_results=probe_results, today=today, window_days=30)

    calls: list[tuple[str, dict]] = []
    emails: list[tuple[str, str, str, str]] = []

    def fake_sender(url: str, payload: dict) -> int:
        calls.append((url, payload))
        return 200

    def fake_email(smtp_host: str, recipient: str, subject: str, body: str) -> None:
        emails.append((smtp_host, recipient, subject, body))

    sent = dispatch_report_alerts(
        report,
        telegram_token="123:ABC",
        telegram_chat_id="-100999",
        discord_webhook_url="https://discord.com/api/webhooks/123/abc",
        slack_webhook_url="https://hooks.slack.com/services/T00/B00/XXX",
        teams_webhook_url="https://outlook.office.com/webhook/abc",
        email_recipient="oncall@example.com",
        smtp_host="localhost",
        sender=fake_sender,
        email_sender=fake_email,
    )

    assert len(sent) == 2
    assert any(url.startswith("https://api.telegram.org/bot123:ABC/sendMessage") for url, _ in calls)

    discord_calls = [payload for url, payload in calls if url == "https://discord.com/api/webhooks/123/abc"]
    assert len(discord_calls) == len(sent)
    for payload in discord_calls:
        assert payload["username"] == "deadline-map"
        assert "embeds" in payload and len(payload["embeds"]) == 1
        embed = payload["embeds"][0]
        assert isinstance(embed["title"], str) and embed["title"]
        assert isinstance(embed["color"], int)
        assert isinstance(embed["fields"], list) and len(embed["fields"]) >= 4
        field_names = {field["name"] for field in embed["fields"]}
        assert {"Timing", "Priority", "Owner", "Impacted Services"}.issubset(field_names)
        assert embed["footer"]["text"] == "deadline-map · Blast-Radius & Expiry Monitor"

    assert any(url == "https://hooks.slack.com/services/T00/B00/XXX" and "text" in payload for url, payload in calls)
    assert any(url == "https://outlook.office.com/webhook/abc" and "text" in payload for url, payload in calls)
    assert len(emails) == len(sent)


def test_alert_config_from_env_loads_dotenv(tmp_path: Path, monkeypatch):
    for key in [
        "TELEGRAM_BOT_TOKEN",
        "TELEGRAM_CHAT_ID",
        "DISCORD_WEBHOOK_URL",
        "SLACK_WEBHOOK_URL",
        "TEAMS_WEBHOOK_URL",
        "ALERT_EMAIL_RECIPIENT",
        "SMTP_HOST",
        "ALERT_DAYS",
    ]:
        monkeypatch.delenv(key, raising=False)

    env_file = tmp_path / ".env"
    env_file.write_text(
        "TELEGRAM_BOT_TOKEN=tok_from_env\n"
        "TELEGRAM_CHAT_ID=4242\n"
        "SLACK_WEBHOOK_URL=https://hooks.slack.com/services/A/B/C\n"
        "ALERT_EMAIL_RECIPIENT=alerts@example.com\n"
        "SMTP_HOST=smtp.example.local\n"
        "ALERT_DAYS=30,7,1\n",
        encoding="utf-8",
    )

    cfg = alert_config_from_env(env_file)
    assert cfg["telegram_token"] == "tok_from_env"
    assert cfg["telegram_chat_id"] == "4242"
    assert cfg["discord_webhook_url"] is None
    assert cfg["slack_webhook_url"] == "https://hooks.slack.com/services/A/B/C"
    assert cfg["email_recipient"] == "alerts@example.com"
    assert cfg["smtp_host"] == "smtp.example.local"
    assert cfg["alert_days"] == (30, 7, 1)
