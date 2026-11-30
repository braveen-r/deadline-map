from __future__ import annotations

from email.message import EmailMessage
import re
import smtplib
from typing import Callable
import httpx

from app.graph.blast_radius import BlastRadiusReport, DeadlineImpact


AlertSender = Callable[[str, dict], int]
EmailSender = Callable[[str, str, str, str], None]

DEFAULT_ALERT_DAYS: tuple[int, ...] = (30, 14, 7, 1)

DISCORD_COLORS: dict[str, int] = {
    "CRITICAL": 0xEF4444,
    "EXPIRED": 0xEF4444,
    "ERROR": 0xEF4444,
    "WARNING": 0xF59E0B,
    "OK": 0x22C55E,
}


def default_post_json(url: str, payload: dict) -> int:
    with httpx.Client(timeout=8.0) as client:
        resp = client.post(url, json=payload)
        resp.raise_for_status()
        return resp.status_code


def default_send_email(smtp_host: str, recipient: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = f"deadline-map@{smtp_host}"
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)
    with smtplib.SMTP(smtp_host, 25, timeout=8.0) as smtp:
        smtp.send_message(msg)


def should_alert(impact: DeadlineImpact, alert_days: tuple[int, ...] = DEFAULT_ALERT_DAYS) -> bool:
    if impact.status in {"expired", "error"}:
        return True
    if impact.days_remaining is None:
        return False
    return impact.days_remaining in alert_days or impact.days_remaining <= max(alert_days)


def format_alert_message(impact: DeadlineImpact) -> str:
    days_text = (
        f"overdue by {abs(impact.days_remaining)}d"
        if impact.days_remaining is not None and impact.days_remaining < 0
        else (f"in {impact.days_remaining}d" if impact.days_remaining is not None else "unknown days")
    )
    services_text = (
        ", ".join(f"{s.service_name} ({s.impact})" for s in impact.affected_services)
        if impact.affected_services
        else "no mapped services"
    )
    hint_line = f"\nRecommended action: {impact.renewal_hint}" if impact.renewal_hint else ""
    return (
        f"[{impact.status.upper()} · severity={impact.severity}] {impact.resource_id} ({impact.kind}) — {days_text}\n"
        f"Owner: {impact.owner} | Priority: {impact.priority_score}\n"
        f"Breaks: {services_text}{hint_line}"
    )


def _build_discord_embed(message: str) -> dict:
    lines = [line.strip() for line in message.splitlines() if line.strip()]
    header = lines[0] if lines else "Deadline Alert"
    match = re.match(
        r"^\[([A-Z]+)(?:\s*·\s*severity=([^\]]+))?\]\s*([^\s(]+)\s*\(([^)]+)\)\s*—\s*(.+)$",
        header,
        re.IGNORECASE,
    )

    level = "DEFAULT"
    severity = "unknown"
    resource_id = header
    kind = "resource"
    timing = "-"

    if match:
        level = match.group(1).upper()
        severity = match.group(2) or "unknown"
        resource_id = match.group(3)
        kind = match.group(4)
        timing = match.group(5)

    owner = "-"
    priority = "-"
    breaks = "None"
    action = ""

    for line in lines[1:]:
        if line.startswith("Owner:"):
            parts = [p.strip() for p in line.split("|")]
            owner = parts[0].replace("Owner:", "", 1).strip()
            if len(parts) > 1 and parts[1].startswith("Priority:"):
                priority = parts[1].replace("Priority:", "", 1).strip()
        elif line.startswith("Breaks:"):
            breaks = line.replace("Breaks:", "", 1).strip()
        elif line.startswith("Recommended action:"):
            action = line.replace("Recommended action:", "", 1).strip()

    color = DISCORD_COLORS.get(level, 0x668BFF)
    badge_icon = "🔴" if level in {"CRITICAL", "EXPIRED", "ERROR"} else ("🟠" if level == "WARNING" else "🔵")

    fields = [
        {"name": "Timing", "value": f"`{timing}`", "inline": True},
        {"name": "Priority", "value": f"`{priority}`", "inline": True},
        {"name": "Owner", "value": owner, "inline": True},
        {"name": "Impacted Services", "value": breaks, "inline": False},
    ]
    if action:
        fields.append({"name": "Recommended Action", "value": f"```text\n{action}\n```", "inline": False})

    return {
        "title": f"{badge_icon} {level}: {resource_id}",
        "description": f"Type: **{kind}** · Severity: **{severity.upper()}**",
        "color": color,
        "fields": fields,
        "footer": {"text": "deadline-map · Blast-Radius & Expiry Monitor"},
    }


def send_telegram_alert(bot_token: str, chat_id: str, message: str, sender: AlertSender = default_post_json) -> int:
    return sender(f"https://api.telegram.org/bot{bot_token}/sendMessage", {"chat_id": chat_id, "text": message})


def send_discord_alert(webhook_url: str, message: str, sender: AlertSender = default_post_json) -> int:
    payload = {
        "username": "deadline-map",
        "embeds": [_build_discord_embed(message)],
    }
    return sender(webhook_url, payload)


def send_slack_alert(webhook_url: str, message: str, sender: AlertSender = default_post_json) -> int:
    return sender(webhook_url, {"text": message})


def send_teams_alert(webhook_url: str, message: str, sender: AlertSender = default_post_json) -> int:
    return sender(webhook_url, {"text": message})


def dispatch_report_alerts(
    report: BlastRadiusReport,
    telegram_token: str | None = None,
    telegram_chat_id: str | None = None,
    discord_webhook_url: str | None = None,
    slack_webhook_url: str | None = None,
    teams_webhook_url: str | None = None,
    email_recipient: str | None = None,
    smtp_host: str = "localhost",
    alert_days: tuple[int, ...] = DEFAULT_ALERT_DAYS,
    sender: AlertSender = default_post_json,
    email_sender: EmailSender = default_send_email,
) -> list[str]:
    sent_messages: list[str] = []
    for item in report.impacts:
        if not should_alert(item, alert_days=alert_days):
            continue
        msg = format_alert_message(item)
        if telegram_token and telegram_chat_id:
            send_telegram_alert(telegram_token, telegram_chat_id, msg, sender=sender)
        if discord_webhook_url:
            send_discord_alert(discord_webhook_url, msg, sender=sender)
        if slack_webhook_url:
            send_slack_alert(slack_webhook_url, msg, sender=sender)
        if teams_webhook_url:
            send_teams_alert(teams_webhook_url, msg, sender=sender)
        if email_recipient:
            email_sender(smtp_host, email_recipient, f"[deadline-map] {item.resource_id} ({item.status})", msg)
        sent_messages.append(msg)
    return sent_messages
