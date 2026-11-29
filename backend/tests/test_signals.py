import hashlib
import hmac
import importlib.util
import json
import time
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import connect, init_db
from app.signals import (
    BERLIN,
    announces_strike,
    ensure_schema,
    parse_strike_dates,
    read_strike,
    router,
    strike_for,
)

PARAMS = {"from": "Hamburg Hbf", "to": "Berlin Hbf", "date": "2026-11-15"}


def result(n: int, host: str = "news.example", **summary) -> dict:
    s = {
        "kind": "strike",
        "relevant": True,
        "affects_long_distance_on_route": True,
        "date_from": "2026-11-15",
        "date_to": None,
        "reason": f"r{n}",
    }
    return {
        "title": f"t{n}",
        "url": f"https://{host}/{n}",
        "publishedDate": "2026-11-10T08:00:00.000Z",
        "summary": json.dumps({**s, **summary}),
    }


class Exa:
    def __init__(self, results: list[dict]):
        self.results, self.bodies = results, []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.bodies.append(json.loads(request.content))
        return httpx.Response(200, json={"results": self.results})


def make_client(tmp_path, exa: Exa | None, key: str = "k"):
    settings = Settings(db_path=tmp_path / "t.sqlite", exa_key=key, loop=False)
    init_db(settings.db_path)
    app = FastAPI()
    app.state.settings = settings
    app.state.signals_transport = httpx.MockTransport(exa) if exa else None
    app.include_router(router)
    return TestClient(app)


def test_missing_key_is_unavailable_not_an_error(tmp_path):
    exa = Exa([])
    r = make_client(tmp_path, exa, key="").get("/api/signals", params=PARAMS)
    assert r.status_code == 200
    assert r.json()["status"] == "unavailable" and r.json()["items"] == []
    assert exa.bodies == []


def test_filters_and_cap(tmp_path):
    results = [
        result(0, "www.bahn.de"),
        result(1, "reiseauskunft.bahn.de"),
        result(2, relevant=False),
        result(3, date_from="2026-10-01", kind="works", date_to="2026-10-02"),
        result(4, kind="bogus"),
        *[result(i) for i in range(5, 12)],
    ]
    exa = Exa(results)
    body = make_client(tmp_path, exa).get("/api/signals", params=PARAMS).json()
    assert body["status"] == "ok"
    assert [i["reason"] for i in body["items"]] == ["r4", "r5", "r6", "r7", "r8"]
    assert body["items"][0] == {
        "kind": "other",
        "reason": "r4",
        "source": "news.example",
        "published": "2026-11-10",
        "url": "https://news.example/4",
    }
    sent = exa.bodies[0]
    assert "bahn.de" in sent["excludeDomains"] and "Hamburg Berlin" in sent["query"]


def test_nothing_relevant_is_empty(tmp_path):
    exa = Exa([result(1, relevant=False)])
    c = make_client(tmp_path, exa)
    for _ in range(2):
        body = c.get("/api/signals", params=PARAMS).json()
        assert body["status"] == "empty" and body["items"] == []
    assert len(exa.bodies) == 1


def test_empty_from_malformed_summaries_is_not_cached(tmp_path):
    bad = [{**result(1), "summary": "not json"}, result(2, relevant="maybe")]
    exa = Exa(bad)
    c = make_client(tmp_path, exa)
    for _ in range(2):
        assert c.get("/api/signals", params=PARAMS).json()["status"] == "empty"
    assert len(exa.bodies) == 2


def test_second_call_hits_cache(tmp_path):
    exa = Exa([result(1)])
    c = make_client(tmp_path, exa)
    c.get("/api/signals", params=PARAMS)
    again = {**PARAMS, "from": "hamburg", "to": "BERLIN Hauptbahnhof"}
    assert c.get("/api/signals", params=again).json()["items"][0]["reason"] == "r1"
    assert len(exa.bodies) == 1


def signed(secret: str, payload: dict, ts: int | None = None) -> tuple[bytes, dict]:
    raw = json.dumps(payload).encode()
    ts = ts or int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    return raw, {"X-Context-Signature": f"t={ts},v1={sig}", "X-Context-Id": payload["id"]}


def test_webhook_stores_signed_and_rejects_forged(tmp_path, monkeypatch):
    detected = (datetime.now(UTC) - timedelta(days=1)).replace(microsecond=0)
    monkeypatch.setenv("CONTEXT_WEBHOOK_SECRET", "whsec_other,whsec_test")
    c = make_client(tmp_path, None, key="")
    change = {
        "url": "https://www.gdl.de/presse/x",
        "title": "Warnstreik",
        "detected_at": detected.isoformat(),
    }
    payload = {"event": "change.detected", "id": "evt_1", "data": {"change": change}}

    raw, headers = signed("whsec_test", payload)
    assert c.post("/hooks/context", content=raw, headers=headers).status_code == 204
    assert c.post("/hooks/context", content=raw, headers=headers).status_code == 204

    forged, fheaders = signed("wrong", {**payload, "id": "evt_2"})
    assert c.post("/hooks/context", content=forged, headers=fheaders).status_code == 401
    old, oheaders = signed("whsec_test", {**payload, "id": "evt_3"}, ts=int(time.time()) - 900)
    assert c.post("/hooks/context", content=old, headers=oheaders).status_code == 401
    assert c.post("/hooks/context", content=raw).status_code == 401

    banners = c.get("/api/signals", params=PARAMS).json()["banners"]
    assert banners == [
        {
            "source": "gdl.de",
            "url": "https://www.gdl.de/presse/x",
            "changed_at": detected.isoformat(),
            "title": "Warnstreik",
            "test": False,
            "is_strike": True,
            "dates": None,
            "covers_date": False,
        }
    ]


def test_webhook_without_configured_secret_is_401(tmp_path, monkeypatch):
    monkeypatch.delenv("CONTEXT_WEBHOOK_SECRET", raising=False)
    raw, headers = signed("", {"event": "change.detected", "id": "evt_1", "data": {}})
    assert (
        make_client(tmp_path, None).post("/hooks/context", content=raw, headers=headers).status_code
        == 401
    )


@pytest.mark.parametrize("status", [429, 500])
def test_exa_failure_is_unavailable(tmp_path, status):
    c = make_client(tmp_path, lambda request: httpx.Response(status))
    assert c.get("/api/signals", params=PARAMS).json()["status"] == "unavailable"


def test_exa_daily_budget_caps_paid_calls(tmp_path, monkeypatch):
    monkeypatch.setenv("SPAETKAUF_EXA_BUDGET", "2")
    exa = Exa([])
    c = make_client(tmp_path, exa)
    answers = [
        c.get("/api/signals", params={**PARAMS, "date": f"2026-11-{d}"}).json()["status"]
        for d in (15, 16, 17)
    ]
    assert answers == ["empty", "empty", "capped"] and len(exa.bodies) == 2


def test_exa_rejection_gives_the_budget_back_to_the_reserved_day(tmp_path, monkeypatch):
    now = [datetime(2026, 11, 14, 23, 59, 59, tzinfo=UTC)]

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return now[0].astimezone(tz)

    def exa(request):
        if len(replies) == 2:  # the first call fails just after UTC midnight
            now[0] += timedelta(seconds=2)
        return replies.pop(0)

    monkeypatch.setattr("app.signals.datetime", Clock)
    monkeypatch.setenv("SPAETKAUF_EXA_BUDGET", "1")
    replies = [httpx.Response(503), httpx.Response(200, json={"results": [result(1)]})]
    c = make_client(tmp_path, exa)
    assert c.get("/api/signals", params=PARAMS).json()["status"] == "unavailable"
    conn = connect(c.app.state.settings.db_path)
    assert dict(conn.execute("SELECT day, used FROM exa_budget").fetchall()) == {
        "2026-11-14": 0
    }
    conn.close()
    assert c.get("/api/signals", params=PARAMS).json()["status"] == "ok"
    assert replies == []


KEEP = [
    "Not only regional trains are affected: ICE services are cancelled nationwide",
    "regional trains only will run; all ICE services are cancelled",
    "Strike affects only regional trains and ICE services.",
    "Strike: only regional trains run, no EC to Zürich.",
    "Track closure at Lindau diverts EC trains to Zürich.",
]


def test_only_items_on_the_route_for_long_distance_are_kept(tmp_path):
    params = {"from": "München Hbf", "to": "Zürich HB", "date": "2026-11-22"}
    on_route = {"date_from": "2026-11-22"}
    exa = Exa([
        result(1, **on_route, affects_long_distance_on_route=False,
               reason="The Nürnberg–Ingolstadt line is closed; ICEs run via Augsburg."),
        result(3, **on_route, reason="Works on the S-Bahn trunk line; not long-distance."),
        result(4, **on_route, reason="Die Sperrung betrifft nicht den Fernverkehr."),
        result(5, **on_route, reason="Track works affect only S-Bahn and RE trains near Lindau."),
        result(6, **on_route, reason="Die Sperrung betrifft nur die S-Bahn München."),
        *(result(10 + n, **on_route, reason=r) for n, r in enumerate(KEEP)),
    ])
    c = make_client(tmp_path, exa)
    items = c.get("/api/signals", params=params).json()["items"]
    assert [i["reason"] for i in items] == KEEP
    schema = exa.bodies[0]["contents"]["summary"]["schema"]
    question = schema["properties"]["affects_long_distance_on_route"]["description"]
    assert "affects_long_distance_on_route" in schema["required"]
    assert all(w in question for w in ("München", "Zürich", "2026-11-22"))


def test_unreadable_route_flag_keeps_the_item(tmp_path):
    missing = result(5)
    missing["summary"] = json.dumps(
        {k: v for k, v in json.loads(missing["summary"]).items()
         if k != "affects_long_distance_on_route"}
    )
    exa = Exa([
        result(1, affects_long_distance_on_route=False),
        result(2, affects_long_distance_on_route="false"),
        result(3, affects_long_distance_on_route="True"),
        result(4, affects_long_distance_on_route=None),
        missing,
    ])
    items = make_client(tmp_path, exa).get("/api/signals", params=PARAMS).json()["items"]
    assert [i["reason"] for i in items] == ["r3", "r4", "r5"]


def test_answers_cached_before_the_route_check_are_not_served(tmp_path):
    exa = Exa([result(1)])
    c = make_client(tmp_path, exa)
    conn = connect(c.app.state.settings.db_path)
    ensure_schema(conn)
    old = hashlib.sha256(b"hamburg|berlin|2026-11-15").hexdigest()
    with conn:
        conn.execute(
            "INSERT INTO signals_cache(key, fetched_at, items) VALUES (?, ?, ?)",
            (old, time.time(), json.dumps([{"reason": "Old off-route closure."}])),
        )
    conn.close()
    assert c.get("/api/signals", params=PARAMS).json()["items"][0]["reason"] == "r1"
    assert len(exa.bodies) == 1


REF = date(2026, 11, 14)


@pytest.mark.parametrize(
    "text, want",
    [
        ("Streik am 16. November", ["2026-11-16"]),
        ("Warnstreik am 16.11.", ["2026-11-16"]),
        ("Streik am 16.11.2026 ab 2 Uhr", ["2026-11-16"]),
        ("Streik vom 16. bis 18. November", ["2026-11-16", "2026-11-17", "2026-11-18"]),
        ("Streik 16.–18.11.", ["2026-11-16", "2026-11-17", "2026-11-18"]),
        ("Streik vom 16.11. bis zum 17.11.2026", ["2026-11-16", "2026-11-17"]),
        ("GDL: Montag, 16. November, Streik", ["2026-11-16"]),
        ("Rail strike on 16 November", ["2026-11-16"]),
        ("Rail strike on November 16th, 2026", ["2026-11-16"]),
        ("strike from 16 to 18 November", ["2026-11-16", "2026-11-17", "2026-11-18"]),
        ("Streik am 16. und 18. Nov.", ["2026-11-16", "2026-11-18"]),
        ("Streik 30. November bis 1. Dezember", ["2026-11-30", "2026-12-01"]),
        ("Streik am 5. Januar", ["2027-01-05"]),
        ("Streik ab 16.00 Uhr, Termin offen", None),
        ("GDL kündigt Streiks an", None),
    ],
)
def test_parse_strike_dates(text, want):
    assert parse_strike_dates(text, REF) == want


def test_announces_strike():
    assert announces_strike("Keine Einigung: GDL ruft zum Warnstreik auf")
    assert announces_strike("EVG calls a strike")
    assert not announces_strike("Kein neuer Streik vor Weihnachten")
    assert not announces_strike("Tarifverhandlungen werden fortgesetzt")


def test_past_strike_is_not_an_unclear_warning(tmp_path, monkeypatch):
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 11, 14, 12, tzinfo=UTC).astimezone(tz)

    monkeypatch.setattr("app.signals.datetime", Clock)
    row = {
        "title": "GDL-Streik vom 10. bis 12. Januar 2024 beendet",
        "changed_at": "2026-11-14T10:00:00+00:00",
        "source": "gdl.de",
        "url": "https://www.gdl.de/presse/x",
    }
    assert read_strike(row) is None
    db = tmp_path / "t.sqlite"
    conn = connect(db)
    try:
        ensure_schema(conn)
        with conn:
            conn.execute(
                "INSERT INTO context_changes(id, title, changed_at, source, url) "
                "VALUES ('past', :title, :changed_at, :source, :url)",
                row,
            )
        assert strike_for(conn, date(2026, 11, 15), today=REF) is None
    finally:
        conn.close()


def load_script():
    path = Path(__file__).parents[1] / "scripts" / "send_test_change.py"
    spec = importlib.util.spec_from_file_location("send_test_change", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_signed_test_change_round_trip(tmp_path, monkeypatch):
    monkeypatch.setenv("CONTEXT_WEBHOOK_SECRET", "whsec_other,whsec_test")
    script = load_script()
    day = datetime.now(BERLIN).date() + timedelta(days=2)
    c = make_client(tmp_path, None, key="")
    sent = []

    async def notify(db_path, row, payload):
        sent.append((row["id"], payload))

    c.app.state.notify = notify
    db = c.app.state.settings.db_path
    pick = {"dep": f"{day}T08:00:00Z", "arr": f"{day}T12:00:00Z", "legs": []}
    conn = connect(db)
    with conn:
        conn.execute(
            "INSERT INTO trips(id, pick, created_at) VALUES ('t1', ?, '2026-11-14T00:00:00Z')",
            (json.dumps(pick),),
        )
    conn.close()

    for _ in range(2):  # the second change does not alert the trip again
        raw, headers = script.signed(script.sample_change(day), "whsec_test")
        assert c.post("/hooks/context", content=raw, headers=headers).status_code == 204
    body = c.get("/api/signals", params={**PARAMS, "date": day.isoformat()}).json()
    strike = body["strike"]
    assert strike["title"].startswith("TEST: GDL ruft zum Streik")
    assert (strike["dates"], strike["covers_date"], strike["test"]) == (
        [day.isoformat()],
        True,
        True,
    )
    assert body["banners"][0]["test"] and body["banners"][0]["covers_date"]
    assert [(tid, p["body"]) for tid, p in sent] == [
        ("t1", f"Strike announced for your travel day: {strike['title']}")
    ]

    raw, headers = script.signed(script.clear_event(), "whsec_wrong")
    assert c.post("/hooks/context", content=raw, headers=headers).status_code == 401
    raw, headers = script.signed(script.clear_event(), "whsec_test")
    assert c.post("/hooks/context", content=raw, headers=headers).status_code == 204
    body = c.get("/api/signals", params={**PARAMS, "date": day.isoformat()}).json()
    assert body["strike"] is None and body["banners"] == []
    conn = connect(db)
    assert conn.execute("SELECT COUNT(*) FROM trip_alerts").fetchone()[0] == 0
    conn.close()


@pytest.mark.parametrize(
    "text, covered",
    [
        *[(f"GDL-Streik am 16. November {word}", False) for word in (
            "abgesagt", "ausgesetzt", "beendet", "abgewendet", "Einigung",
            "called off", "cancelled", "canceled", "suspended", "agreement",
        )],
        (("Pressemitteilung vom 16. November 2026\n"
         "GDL-Streik vom 10. bis 12. Januar 2024"), False),
        ("GDL-Streik: Pressemitteilung vom 16. November 2026", False),
        ("Kein Streik am 16. November. GDL-Streik am 18. November", False),
        ("BVG-Streik am 16. November; Fernverkehr nicht betroffen", False),
        ("BVG-Streik am 16. November", False),
        ("GDL-Streik am 18. November 2026. Sitzung am 16. November", False),
        ("Rail strike on 16 November; long-distance not affected", False),
        ("GDL-Streik vom 16. bis 18. November", True),
        ("Keine Einigung: GDL-Streik am 16. November", True),
        ("BVG und Deutsche Bahn: Streik am 16. November", True),
    ],
)
def test_strike_text_covers_only_announced_rail_dates(text, covered):
    strike = read_strike({
        "title": text, "source": "news.example", "url": "https://news.example/strike",
        "changed_at": "2026-11-14T10:00:00+00:00",
    })
    assert bool(strike and strike["dates"] and "2026-11-16" in strike["dates"]) == covered
    if text.startswith("GDL-Streik am 16.") or any(
        word in text for word in ("BVG-Streik", "not affected")
    ):
        assert strike is None


@pytest.fixture
def strike_db(tmp_path, monkeypatch):
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 11, 14, 12, tzinfo=UTC).astimezone(tz)

    monkeypatch.setattr("app.signals.datetime", Clock)
    conn = connect(tmp_path / "strikes.sqlite")
    ensure_schema(conn)

    def add(id, title, source="gdl.de", hour=9):
        with conn:
            conn.execute(
                "INSERT INTO context_changes(id, title, source, url, changed_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (id, title, source, f"https://{source}/{id}",
                 f"2026-11-14T{hour:02}:00:00+00:00"),
            )

    yield conn, add
    conn.close()


@pytest.mark.parametrize("dated", [True, False])
def test_newer_cancellation_removes_older_announcement(strike_db, dated):
    conn, add = strike_db
    add("old", "GDL-Streik vom 16. bis 18. November")
    add("cancel", "Streik abgesagt" + (" am 16. November" if dated else ""), hour=10)
    strike = strike_for(conn, date(2026, 11, 16), today=REF)
    if dated:
        assert strike["dates"] == ["2026-11-17", "2026-11-18"]
        assert not strike["covers_date"]
        add("rest", "Einigung: Streik am 17. und 18. November abgesagt", hour=11)
        assert strike_for(conn, date(2026, 11, 16), today=REF) is None
    else:
        assert strike is None
    # A later announcement remains active despite the older cancellation.
    add("new", "GDL-Streik am 16. November", hour=12)
    assert strike_for(conn, date(2026, 11, 16), today=REF)["covers_date"]


def test_try_date_skips_other_active_announcement(strike_db):
    conn, add = strike_db
    add("first", "GDL-Streik am 18. November", hour=10)
    add("second", "EVG-Streik am 17. November", source="evg.org")
    strike = strike_for(conn, date(2026, 11, 18), today=REF)
    assert strike["try_date"] == "2026-11-16"
    assert "No strike is announced for Mon 16 Nov" in strike["note"]


def test_contradictory_or_malformed_reasons_are_dropped_including_cache(tmp_path):
    exa = Exa([
        result(1, reason="RE1 works have no long-distance implications."),
        result(2, reason="This is not a long-distance Worcester, nor a strike."),
        result(3, reason={"text": "Track closure"}),
        result(4, reason="Long-distance trains are not affected."),
        result(5, reason="Track closure diverts ICE trains on this route."),
        result(6, reason="GDL strike: no long-distance trains run between the two cities."),
        result(7, reason="Wegen des Streiks fährt kein Fernverkehr auf der Strecke."),
    ])
    c = make_client(tmp_path, exa)
    expected = [
        "Track closure diverts ICE trains on this route.",
        "GDL strike: no long-distance trains run between the two cities.",
        "Wegen des Streiks fährt kein Fernverkehr auf der Strecke.",
    ]
    assert [i["reason"] for i in c.get("/api/signals", params=PARAMS).json()["items"]] == expected
    conn = connect(c.app.state.settings.db_path)
    with conn:
        conn.execute("UPDATE signals_cache SET items = ?", (json.dumps([
            {"reason": "No long-distance implications."}, *({"reason": r} for r in expected),
        ]),))
    conn.close()
    assert [i["reason"] for i in c.get("/api/signals", params=PARAMS).json()["items"]] == expected
    assert len(exa.bodies) == 1
