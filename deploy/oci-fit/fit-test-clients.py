#!/usr/bin/env python3
"""Create, seed, or remove the two synthetic Aura FIT test clients (#475).

Run on the OCI FIT host as root, next to a running API:

    sudo python3 fit-test-clients.py seed     # create missing accounts, add sample records
    sudo python3 fit-test-clients.py status   # show accounts and how many test records each has
    sudo python3 fit-test-clients.py remove   # back up FIT data, then delete both accounts

Design constraints (see docs/deployment/oci-fit-host.md, "FIT test clients"):
  * Everything goes through the API's ordinary register/login/onboarding/mood endpoints on
    the loopback address, so records match what the UI would create.
  * Credentials live only in a root-only file on the host (CREDENTIALS_FILE). Passwords are
    generated here on first use and are never printed. The same JSON shape is what the
    Pages secret AURA_DEV_TEST_CLIENTS_JSON expects (exactly two clients, ids, labels that
    say "test"/"synthetic", @example.test emails).
  * All names, emails, and journal text are fictional and marked "(TEST)" / "[FIT TEST]".
  * Seeding is idempotent: a client that already has any "[FIT TEST]" entry is skipped.
  * Removal touches only the two @example.test accounts; their rows cascade through the
    schema's ON DELETE CASCADE foreign keys. A full FIT backup is taken first.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import secrets
import subprocess
import sys
import urllib.error
import urllib.request

API = os.environ.get("AURA_FIT_API", "http://127.0.0.1:5082")
CREDENTIALS_FILE = os.environ.get("AURA_FIT_TEST_CLIENTS", "/etc/aura-api/fit-test-accounts.json")
DATABASE = os.environ.get("AURA_FIT_DB", "/var/lib/aura-fit/auralogbook-fit.db")
MARKER = "[FIT TEST]"

# Fixed, fictional identities. Juniper stays un-onboarded so the first-run flow can be tested;
# Rowan is an established user with onboarding done and three weeks of history.
CLIENTS = [
    {
        "id": "fit-client-a",
        "label": "Synthetic test client A (Juniper)",
        "email": "juniper.test@example.test",
        "displayName": "Juniper (TEST)",
        "onboarding": None,
        # (days ago, mood keys, impact topics from MoodService.AllowedImpactTopics, note)
        "entries": [
            (6, ["Restless", "Scattered"], ["Work"], "Too many tabs open, in the browser and in my head."),
            (4, ["Weary"], ["Self-care"], "Short night. Made tea and took the slow route in."),
            (3, ["Centered"], [], "Ten quiet minutes by the window before anyone else was up."),
            (1, ["Charged", "Visionary"], ["Hobbies"], "Sketched a garden plan for the balcony."),
            (0, ["Neutral"], [], "An ordinary day, and that felt fine."),
        ],
    },
    {
        "id": "fit-client-b",
        "label": "Synthetic test client B (Rowan)",
        "email": "rowan.test@example.test",
        "displayName": "Rowan (TEST)",
        "onboarding": {"selectedPathway": "Energy", "answers": []},
        "entries": [
            (20, ["Heavy", "Disconnected"], ["Friends"], "Missed a call from an old friend and felt it all day."),
            (18, ["Tense"], ["Work"], "Deadline week for the fictional lantern project."),
            (17, ["Frustrated", "Tense"], ["Work"], "The printer jammed three times. Laughed eventually."),
            (15, ["Weary"], ["Self-care"], "Slept in. Body asked for rest, so I listened."),
            (13, ["Flowing"], ["Fitness"], "Long walk along the river path; lost track of time."),
            (12, ["Harmonious", "Centered"], ["Friends"], "Shared soup with a neighbour from the story club."),
            (10, ["Empowered"], ["Work"], "Presented the lantern design and it landed well."),
            (9, ["Abundant"], ["Spirituality"], "Wrote down three small good things."),
            (7, ["Blocked"], ["Hobbies"], "Stared at a blank page for an hour."),
            (6, ["Restless", "Charged"], ["Hobbies"], "Then the idea arrived on the bus home."),
            (4, ["Centered"], ["Fitness"], "Morning stretch, then a slow breakfast."),
            (3, ["Flowing", "Visionary"], ["Hobbies"], "Finished the first chapter of the made-up novel."),
            (1, ["Harmonious"], ["Friends"], "Board-game night; nobody kept score."),
            (0, ["Neutral", "Centered"], [], "Quiet evening. Nothing to report, which is its own report."),
        ],
    },
]


def call(method: str, path: str, body: object | None = None, token: str | None = None) -> tuple[int, object]:
    """Calls the loopback API and returns (status, parsed JSON or text).

    HTTP error statuses are returned, not raised. If the API cannot be reached at all (service
    stopped, wrong AURA_FIT_API, timeout), exits with status 1 and a one-line hint instead of a
    traceback; nothing has been changed at that point for the request that failed.
    """
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode() or "null"
            status = resp.status
    except urllib.error.HTTPError as err:
        raw, status = err.read().decode(), err.code
    except (urllib.error.URLError, TimeoutError) as err:
        reason = getattr(err, "reason", err)
        sys.exit(f"Cannot reach the Aura API at {API} ({reason}). Check: systemctl status aura-api")
    try:
        return status, json.loads(raw)
    except json.JSONDecodeError:
        return status, raw


def load_credentials() -> dict[str, str]:
    """Returns {email: password}, creating the root-only file with new random passwords if needed."""
    if os.path.exists(CREDENTIALS_FILE):
        with open(CREDENTIALS_FILE) as fh:
            return {c["email"]: c["password"] for c in json.load(fh)["clients"]}
    creds = {c["email"]: f"Fit-{secrets.token_urlsafe(24)}9a" for c in CLIENTS}
    payload = {"clients": [{"id": c["id"], "label": c["label"], "email": c["email"], "password": creds[c["email"]]} for c in CLIENTS]}
    old = os.umask(0o077)
    try:
        with open(CREDENTIALS_FILE, "w") as fh:
            json.dump(payload, fh, separators=(",", ":"))
    finally:
        os.umask(old)
    os.chmod(CREDENTIALS_FILE, 0o600)
    print(f"Created {CREDENTIALS_FILE} (root-only). Copy it into the Pages secret AURA_DEV_TEST_CLIENTS_JSON.")
    return creds


def login(email: str, password: str) -> str | None:
    status, body = call("POST", "/api/auth/login", {"email": email, "password": password})
    return body.get("token") if status == 200 and isinstance(body, dict) else None


def seed() -> int:
    creds = load_credentials()
    today = dt.date.today()
    failures = 0
    for client in CLIENTS:
        email, password = client["email"], creds[client["email"]]
        token = login(email, password)
        if not token:
            status, _ = call("POST", "/api/auth/register", {"email": email, "password": password, "displayName": client["displayName"]})
            token = login(email, password) if status < 300 else None
            print(f"{client['id']}: registered (HTTP {status})")
        if not token:
            print(f"{client['id']}: cannot sign in; check {CREDENTIALS_FILE} against the database.", file=sys.stderr)
            failures += 1
            continue
        status, moods = call("GET", "/api/mood", token=token)
        existing = [m for m in moods if isinstance(m, dict) and str(m.get("comment") or "").startswith(MARKER)] if status == 200 and isinstance(moods, list) else []
        if existing:
            print(f"{client['id']}: already has {len(existing)} test entries; skipped.")
            continue
        if client["onboarding"]:
            status, _ = call("PUT", "/api/auth/me/onboarding", client["onboarding"], token)
            print(f"{client['id']}: onboarding HTTP {status}")
        created = 0
        for days_ago, mood_keys, topics, note in client["entries"]:
            day = today - dt.timedelta(days=days_ago)
            status, body = call("POST", "/api/mood", {"date": day.isoformat(), "moods": mood_keys, "impactTopics": topics, "comment": f"{MARKER} {note}"}, token)
            if status < 300:
                created += 1
            else:
                failures += 1
                print(f"{client['id']}: entry for {day} failed (HTTP {status}): {str(body)[:160]}", file=sys.stderr)
        print(f"{client['id']}: created {created} test entries.")
    return 1 if failures else 0


def status() -> int:
    creds = load_credentials() if os.path.exists(CREDENTIALS_FILE) else {}
    for client in CLIENTS:
        token = login(client["email"], creds.get(client["email"], "")) if creds else None
        if not token:
            print(f"{client['id']}: not signed in (missing account or credentials)")
            continue
        _, me = call("GET", "/api/auth/me", token=token)
        _, moods = call("GET", "/api/mood", token=token)
        count = sum(1 for m in moods if isinstance(m, dict) and str(m.get("comment") or "").startswith(MARKER)) if isinstance(moods, list) else 0
        print(f"{client['id']}: {me.get('email') if isinstance(me, dict) else '?'}, {count} test entries")
    return 0


def remove() -> int:
    """Backs up FIT data, then deletes both synthetic users; ON DELETE CASCADE removes their records.

    The DELETE runs through the sqlite3 CLI as the `aura` service user so any journal file SQLite
    creates stays owned by the account the API runs as.
    """
    subprocess.run(["systemctl", "start", "aura-fit-backup.service"], check=True)
    emails = ",".join(f"'{c['email']}'" for c in CLIENTS)  # fixed constants above, not user input
    sql = f"PRAGMA foreign_keys = ON; DELETE FROM Users WHERE Email IN ({emails}); SELECT changes();"
    result = subprocess.run(["runuser", "-u", "aura", "--", "sqlite3", DATABASE, sql], check=True, capture_output=True, text=True)
    print(f"Deleted {result.stdout.strip()} synthetic account(s) and their cascaded records (backup taken first).")
    print(f"{CREDENTIALS_FILE} kept; run 'seed' to recreate the same accounts.")
    return 0


if __name__ == "__main__":
    actions = {"seed": seed, "status": status, "remove": remove}
    if len(sys.argv) != 2 or sys.argv[1] not in actions:
        print(__doc__)
        sys.exit(2)
    if os.geteuid() != 0:
        sys.exit("Run with sudo: the credentials file and database are root/aura-only.")
    # Synthetic accounts are FIT-only (#475, #507). bootstrap-host.sh records the host's
    # environment; without the file (pre-#507 host or lost marker) it is FIT only when
    # FIT data exists and Production data does not. Anything else is refused.
    try:
        with open("/etc/aura-api/host-env") as fh:
            host_env = fh.read().strip()
    except FileNotFoundError:
        fit_dir, prod_dir = os.path.isdir("/var/lib/aura-fit"), os.path.isdir("/var/lib/aura-prod")
        host_env = "fit" if fit_dir and not prod_dir else "unknown"
    if host_env != "fit":
        sys.exit(f"Refusing: this host is '{host_env}'. Test clients exist only on FIT.")
    sys.exit(actions[sys.argv[1]]())
