"""Check static exports against the real source databases."""

import json
import shutil
import sqlite3
import subprocess
import sys
from collections import defaultdict
from datetime import UTC, date, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import duckdb
import pytest

ROOT = Path(__file__).resolve().parent.parent
HISTORY = ROOT / "data/history.duckdb"
CREDIT = "Deutsche Bahn (DB InfraGO Timetables API) via piebro/deutsche-bahn-data, CC BY 4.0, aggregated by Kurt. https://kurtfaehrt.de/impressum"
COUNTS = ("n", "n_cancel", "ge5", "ge10", "ge15", "ge20", "ge30", "ge45", "ge60", "ge90", "ge120")


@pytest.fixture(scope="module")
def odds_export(tmp_path_factory):
    out = tmp_path_factory.mktemp("static-odds")
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "scripts/export_static.py"),
            "--odds",
            str(ROOT / "data/odds.sqlite"),
            "--out",
            str(out),
        ],
        check=True,
    )
    return out / "odds"


def test_train_shard_matches_sqlite(odds_export):
    with sqlite3.connect(ROOT / "data/odds.sqlite") as db:
        train = db.execute(
            "SELECT train_type, train_number FROM train_stop_stats "
            "ORDER BY train_type = 'ICE' AND train_number = '785' DESC LIMIT 1"
        ).fetchone()
        expected = db.execute(
            f"SELECT station_key, weekday, {', '.join(f'SUM({c})' for c in COUNTS)} "
            "FROM train_stop_stats WHERE train_type = ? AND train_number = ? GROUP BY 1, 2",
            train,
        ).fetchall()
    shard = json.loads((odds_export / "trains" / f"{train[0]}-{train[1]}.json").read_text())
    assert (shard["type"], shard["number"]) == train
    assert shard["rows"] == sorted(shard["rows"], key=lambda r: (r[0], r[3], r[1]))
    actual = defaultdict(lambda: [0] * len(COUNTS))
    for row in shard["rows"]:
        for i, count in enumerate(row[4:15]):
            actual[row[0], row[3]][i] += count
    assert dict(actual) == {(key, wd): list(counts) for key, wd, *counts in expected}


def test_index_numbers_cover_every_train(odds_export):
    index = json.loads((odds_export / "index-v2.json").read_text())
    with sqlite3.connect(ROOT / "data/odds.sqlite") as db:
        trains = db.execute("SELECT DISTINCT train_type, train_number FROM train_stop_stats")
        for kind, number in trains:
            assert kind in index["numbers"][number]
            assert (odds_export / "trains" / f"{kind}-{number}.json").is_file()


def test_parquet_parts_under_limit(tmp_path):
    if not HISTORY.is_file():
        pytest.skip(f"History source not present: {HISTORY}")
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "scripts/export_static.py"),
            "--history",
            str(HISTORY),
            "--out",
            str(tmp_path),
        ],
        check=True,
    )
    parts = sorted((tmp_path / "history").glob("*.parquet"))
    assert parts
    meta = json.loads((tmp_path / "history/meta.json").read_text())
    assert meta["files"] == [p.name for p in parts]
    assert meta["source"] == CREDIT
    assert all(p.stat().st_size < 20 * 1024 * 1024 for p in parts)
    events = sorted((tmp_path / "history").glob("events-*.parquet"))
    assert events
    with duckdb.connect(str(HISTORY), read_only=True) as db:
        expected = db.execute("SELECT count(*) FROM events").fetchone()[0]
        actual = db.execute(
            "SELECT count(*) FROM read_parquet(?)", [[str(p) for p in events]]
        ).fetchone()[0]
        max_group = db.execute(
            "SELECT max(row_group_num_rows) FROM parquet_metadata(?)", [[str(p) for p in events]]
        ).fetchone()[0]
    assert actual == expected
    assert max_group <= 8192


def test_odds_export_with_system_python(tmp_path):
    subprocess.run(
        [
            "/usr/bin/python3",
            "-I",
            str(ROOT / "scripts/export_static.py"),
            "--odds",
            str(ROOT / "data/odds.sqlite"),
            "--out",
            str(tmp_path),
        ],
        check=True,
    )
    assert (tmp_path / "odds/index.json").is_file()


@pytest.mark.parametrize("sql", [
    "WITH f AS mode(j.dep_min) ORDER BY n DESC LIMIT 100",
    "WITH f AS mode(j.dep_min), mode(j.arr_min) ORDER BY changed LIMIT 100",
    "SELECT e.dep_delay, e.dep_cancelled ORDER BY changed LIMIT 1001",
])
def test_golden_export_rejects_changed_backend_sql(sql):
    from export_history_golden import OrderedHistory

    with pytest.raises(ValueError, match="Backend history SQL changed"):
        OrderedHistory(None).execute(sql)


def test_route_counts_match_history(tmp_path):
    if not HISTORY.is_file():
        pytest.skip(f"History source not present: {HISTORY}")
    sys.path.insert(0, str(ROOT / "scripts"))
    from export_static import export_routes, route_file

    export_routes(HISTORY, tmp_path)
    shard = json.loads((tmp_path / route_file("frankfurt main")).read_text())
    route = shard["berlin"]
    with duckdb.connect(str(HISTORY), read_only=True) as db:
        n, late20, trains = db.execute("""
            SELECT count(*), sum((d.arr_cancelled OR d.arr_delay >= 20)::INT), count(DISTINCT d.train_id)
            FROM events d JOIN stops ds ON ds.id = d.stop_id
            WHERE ds.station_key = 'berlin' AND d.arr_planned IS NOT NULL AND EXISTS (
                SELECT 1 FROM events o JOIN stops os ON os.id = o.stop_id
                WHERE o.run_id = d.run_id AND o.seq < d.seq AND os.station_key = 'frankfurt main'
                  AND o.dep_planned IS NOT NULL)
        """).fetchone()
    assert route["trains"] == trains
    assert sum(r[1] for r in route["rows"]) == n
    assert sum(r[6] for r in route["rows"]) == late20


def test_legacy_index_lists_no_trains_from_the_timetable_change(tmp_path):
    sys.path.insert(0, str(ROOT / "scripts"))
    from export_static import export_odds

    for day, emptied in ((date(2026, 12, 12), False), (date(2026, 12, 13), True)):
        export_odds(ROOT / "data/odds.sqlite", tmp_path, day)
        full = json.loads((tmp_path / "index-v2.json").read_text())
        assert full["numbers"]
        assert full["meta"]["source"] == CREDIT
        assert json.loads((tmp_path / "index.json").read_text()) == ({**full, "numbers": {}} if emptied else full)


def test_similar_counts_coupled_trains_once_and_skips_excluded_operators(tmp_path):
    sys.path.insert(0, str(ROOT / "scripts"))
    from export_static import export_similar

    source = tmp_path / "history.duckdb"
    with duckdb.connect(str(source)) as db:
        db.execute("""
            CREATE TABLE meta AS SELECT * FROM (VALUES ('date_from', '2026-01-01'), ('date_to', '2026-01-31')) t(key, value);
            CREATE TABLE trains AS SELECT * FROM (VALUES (1, 'ICE'), (2, 'IC'), (3, 'FLX')) t(id, train_type);
            CREATE TABLE stops AS SELECT * FROM (VALUES (1, 'ulm'), (2, 'berlin')) t(id, station_key);
            CREATE TABLE runs AS
                SELECT d * 10 + t AS run_id, t AS train_id, TIMESTAMP '2026-01-01 23:50' + to_days(d) AS dep,
                       CASE t WHEN 1 THEN 25 ELSE 0 END AS delay
                FROM range(10) days(d), range(1, 4) trains(t);
            CREATE TABLE events AS
                SELECT run_id, train_id, 1 AS stop_id, 1 AS seq, dep AS dep_planned, NULL::TIMESTAMP AS arr_planned,
                       NULL::INT AS arr_delay, false AS arr_cancelled FROM runs
                UNION ALL
                SELECT run_id, train_id, 2, 2, NULL, dep + INTERVAL 1 HOUR, delay, false FROM runs;
            UPDATE events SET arr_delay = NULL, arr_cancelled = true WHERE run_id = 1 AND seq = 2;
        """)
    export_similar(source, tmp_path / "similar", tmp_path / "miss")
    # Arrivals run from Friday 2 January 00:50 to Sunday 11 January; the ICE has the lower run ID.
    days = [1, 1, 1, 1, 2, 2, 2]
    assert json.loads((tmp_path / "similar/from/ulm.json").read_text()) == {"berlin": {"IC": [[1430, *days, *days]]}}
    meta = json.loads((tmp_path / "similar/meta.json").read_text())
    assert meta["type_rates"] == {"IC": 0, "ICE": 1}  # not deduplicated
    assert meta["rate"] == 0.5
    assert meta["source"] == CREDIT
    # The same 10 runs, all 25 min late but one cancelled, which counts as late at every threshold.
    assert json.loads((tmp_path / "miss/from/ulm.json").read_text()) == {
        "berlin": {"IC": [[1430, sum(days), 10, 10, 10, 10, 1, 1]]}}  # fmt: skip
    miss_meta = json.loads((tmp_path / "miss/meta.json").read_text())
    assert miss_meta["type_rates"] == {"IC": [0] * 6, "ICE": [1, 1, 1, 1, 0.1, 0.1]}
    assert miss_meta["date_to"] == meta["date_to"]


def test_typescript_estimator_matches_history(tmp_path):
    """Exported files read by the TypeScript code against the formula run on the raw events."""
    if not HISTORY.is_file() or not shutil.which("node"):
        pytest.skip("Needs the history source and Node")
    sys.path.insert(0, str(ROOT / "scripts"))
    from export_static import export_similar

    export_similar(HISTORY, tmp_path / "odds/similar-v1", tmp_path / "odds/similar-miss-v1")
    families = {"ICE": ("ICE", "IC"), "IC": ("ICE", "IC"), "EC": ("EC", "ECE"), "ECE": ("EC", "ECE"),
                "RJ": ("RJ", "RJX"), "RJX": ("RJ", "RJX"), "EN": ("EN", "NJ"), "NJ": ("EN", "NJ")}  # fmt: skip
    trips, expected = [], []
    with duckdb.connect(str(HISTORY), read_only=True) as db:
        # Half the trips as they ran, half one per route, so rare routes with too few runs are checked too.
        samples = db.execute("""
            WITH trips AS (
                SELECT t.train_type::VARCHAR kind, os.station_key origin, ds.station_key stop, o.dep_planned dep,
                       d.arr_planned arr, hash(o.run_id, o.seq, d.seq) h
                FROM events o JOIN events d ON d.run_id = o.run_id AND d.seq > o.seq
                JOIN trains t ON t.id = o.train_id JOIN stops os ON os.id = o.stop_id JOIN stops ds ON ds.id = d.stop_id
                WHERE hash(o.run_id) % 500 = 0 AND o.dep_planned IS NOT NULL AND d.arr_planned >= o.dep_planned
                  AND os.station_key <> ds.station_key AND os.station_key <> '' AND ds.station_key <> ''
                  AND t.train_type NOT IN ('FLX', 'WB', 'ES', 'EST', 'EUR')
            ), routes AS (SELECT * FROM trips QUALIFY row_number() OVER (PARTITION BY kind, origin, stop ORDER BY h) = 1)
            (SELECT kind, origin, stop, dep, arr FROM trips ORDER BY h LIMIT 75)
            UNION ALL (SELECT kind, origin, stop, dep, arr FROM routes ORDER BY h DESC LIMIT 75)
        """).fetchall()
        rates = dict(db.execute("""
            SELECT t.train_type::VARCHAR, avg(coalesce(arr_cancelled OR arr_delay >= 20, false)::INT)
            FROM events e JOIN trains t ON t.id = e.train_id JOIN stops s ON s.id = e.stop_id
            WHERE arr_planned IS NOT NULL AND run_id IS NOT NULL AND s.station_key <> '' GROUP BY 1
        """).fetchall())
        for kind, origin, stop, dep, arr in samples:
            rate = rates[kind]
            found = db.execute("""
                SELECT d.run_id, d.seq - o.seq, o.seq, o.dep_planned, d.arr_planned,
                       d.arr_cancelled IS TRUE OR coalesce(d.arr_delay, 0) >= 20
                FROM events o JOIN events d ON d.run_id = o.run_id AND d.seq > o.seq
                WHERE o.stop_id IN (SELECT id FROM stops WHERE station_key = ?)
                  AND d.stop_id IN (SELECT id FROM stops WHERE station_key = ?)
                  AND o.train_id IN (SELECT id FROM trains WHERE list_contains(?, train_type::VARCHAR))
                  AND o.dep_planned IS NOT NULL AND d.arr_planned >= o.dep_planned
                ORDER BY 1, 2, 3
            """, [origin, stop, list(families.get(kind, (kind,)))]).fetchall()
            closest, runs = {}, {}
            for run, _, _, *pair in found:
                closest.setdefault(run, pair)
            for run_dep, run_arr, late in closest.values():  # by run ID
                runs.setdefault((run_dep, run_arr), late)
            # One year later on the same weekday, so every trip is in the new timetable.
            trip_dep, trip_arr = dep + timedelta(days=728), arr + timedelta(days=728)
            near = []
            for (run_dep, run_arr), late in runs.items():
                gap = abs((run_dep.hour - dep.hour) * 60 + run_dep.minute - dep.minute)
                if min(gap, 1440 - gap) <= 120:
                    near.append((run_arr.weekday(), late))
            value = None
            if len(near) >= 10:
                day = [late for wd, late in near if wd == trip_arr.weekday()]
                pooled = (sum(late for _, late in near) + 50 * rate) / (len(near) + 50)
                value = (sum(day) + 50 * pooled) / (len(day) + 50)
            expected.append((value, len(near) if value is not None else None))
            local = [t.replace(tzinfo=ZoneInfo("Europe/Berlin")).astimezone(UTC).isoformat() for t in (trip_dep, trip_arr)]
            trips.append({"train": f"{kind} 1", "from": origin, "to": stop, "dep": local[0], "arr": local[1]})
    script = f"""
        import {{ readFileSync, existsSync }} from 'node:fs'
        import {{ tripOdds }} from '{ROOT}/frontend/src/core/similar.ts'
        const base = '{tmp_path}/odds/similar-v1/'
        const read = async file => existsSync(base + file) ? JSON.parse(readFileSync(base + file, 'utf8')) : null
        const src = {{ index: async () => ({{ stations: {{}} }}), similarMeta: () => read('meta.json'), similar: key => read('from/' + key.replaceAll(' ', '_') + '.json') }}
        const out = []
        for (const leg of JSON.parse(readFileSync(0, 'utf8'))) out.push(await tripOdds(src, [leg]))
        console.log(JSON.stringify(out.map(o => [o.p20, o.n])))
    """
    done = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(trips),
                          capture_output=True, text=True, check=True)  # fmt: skip
    shown = 0
    for trip, (p, n), (want, want_n) in zip(trips, json.loads(done.stdout), expected, strict=True):
        assert n == want_n, trip
        assert (p is None) == (want is None), trip
        if want is not None:
            shown += 1
            assert abs(p - want) <= 0.0000501, trip
    print(f"{shown} of {len(trips)} trips have odds")
    assert 0 < shown
