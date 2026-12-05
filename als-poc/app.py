"""Local demo server and replaceable synthetic data adapter."""

import json
import os
import random
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import linear_regression
from urllib.parse import urlsplit

GROUPS = {
    "Bulbar": ["Speech", "Salivation", "Swallowing"],
    "Fine motor": ["Handwriting", "Cutting food and handling utensils", "Dressing and hygiene"],
    "Gross motor": ["Turning in bed and adjusting bed clothes", "Walking", "Climbing stairs"],
    "Respiratory": ["Dyspnea", "Orthopnea", "Respiratory insufficiency"],
}
SIGNALS = {
    "weight": ("Weight", "kg"),
    "loss": ("Weight loss from first measured visit", "%"),
    "fvc": ("Forced vital capacity", "% predicted"),
    "total": ("ALSFRS-R total", "/48"),
    **{group: (group + " subscore", "/12") for group in GROUPS},
    **{item: (item, "/4") for items in GROUPS.values() for item in items},
}


def complete_sum(values):
    return sum(values) if None not in values else None


def derive(visits):
    baseline = next((visit["weight"] for visit in visits if visit["weight"] is not None), None)
    for visit in visits:
        visit["loss"] = (
            round(100 * (baseline - visit["weight"]) / baseline, 1)
            if baseline and visit["weight"] is not None else None
        )
        for group, items in GROUPS.items():
            visit[group] = complete_sum([visit[item] for item in items])
        visit["total"] = complete_sum([visit[group] for group in GROUPS])


def trend(visits, signal):
    """Illustrative linear extrapolation for continuous synthetic measures."""
    points = [(v["month"], v[signal]) for v in visits if v[signal] is not None][-4:]
    if len(points) < 3:
        return []
    months, values = zip(*points)
    slope, _ = linear_regression(months, values)
    latest_month, latest_value = points[-1]
    return [
        {"month": latest_month, "value": latest_value},
        {"month": latest_month + 3, "value": round(latest_value + 3 * slope, 1)},
    ]


def demo_data():
    randomizer = random.Random(26)
    patients = []
    profiles = [
        ("Earlier bulbar change", 62, "Female", 9, 69, 84, 0.60, 0.9, [0.20, 0.06, 0.05, 0.08]),
        ("Earlier respiratory change", 58, "Male", 14, 81, 92, 0.25, 2.3, [0.06, 0.08, 0.09, 0.19]),
        ("Sparse follow-up", 71, "Female", 20, 64, 77, 0.35, 1.1, [0.09, 0.10, 0.17, 0.09]),
    ]
    # Scripted percentages for reviewing the forecast UI before integrating a model.
    peg_examples = [[12, 21, 33, 54, 72], [9, 14, 23, 36, 48], [16, None, None, 58]]
    for index, (label, age, sex, duration, weight, fvc, weight_rate, fvc_rate, rates) in enumerate(profiles):
        visits = []
        months = [0, 3, 5, 8, 11] if index < 2 else [0, 4, 10, 14]
        for month in months:
            visit = {
                "month": month,
                "weight": round(weight - weight_rate * month + randomizer.uniform(-0.6, 0.6), 1),
                "fvc": round(fvc - fvc_rate * month + randomizer.uniform(-2, 2), 1),
                "cutting_form": "5a",
            }
            for items, rate in zip(GROUPS.values(), rates):
                for item in items:
                    visit[item] = max(0, min(4, round(4 - rate * month - randomizer.random())))
            if index == 2 and month in (4, 10):
                visit["fvc"] = None
                visit["Orthopnea"] = None
            visits.append(visit)
        derive(visits)
        patients.append({
            "id": f"Demo {index + 1}", "label": label, "age": age, "sex": sex,
            "months_since_onset": duration, "visits": visits,
            "peg_forecast": [
                {"month": month, "value": value}
                for month, value in zip(months, peg_examples[index], strict=True)
            ],
            "trends": {signal: trend(visits, signal) for signal in ("weight", "fvc")},
        })
    return {"patients": patients, "signals": SIGNALS, "groups": GROUPS}


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        self.serve_als(send_body=True)

    def do_HEAD(self):
        self.serve_als(send_body=False)

    def serve_als(self, *, send_body):
        path = urlsplit(self.path).path
        if path == "/healthz":
            payload = b'{"status":"ok"}'
        elif path == "/api/demo":
            payload = json.dumps(demo_data()).encode()
        elif path in ("/", "/index.html", "/style.css", "/dashboard.js"):
            return super().do_GET() if send_body else super().do_HEAD()
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if send_body:
            self.wfile.write(payload)


if __name__ == "__main__":
    handler = partial(Handler, directory=Path(__file__).parent / "web")
    port = os.environ.get("PORT")
    host = "0.0.0.0" if port else "127.0.0.1"
    with ThreadingHTTPServer((host, int(port) if port else 8765), handler) as server:
        print(f"ALS PoC listening on {host}:{server.server_port}", flush=True)
        server.serve_forever()
