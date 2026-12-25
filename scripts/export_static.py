"""Export read-only odds and history for the static site.

uv run --project backend python scripts/export_static.py --odds data/odds.sqlite \
    --history data/history.duckdb --out /tmp/kurt-static
Copy /tmp/kurt-static/history/ to data/static/history/ for the committed history.
Either input may be omitted; --history also writes the per-route counts to odds/routes/ and the similar-train
counts to odds/similar-v1/ and odds/similar-miss-v1/. Backtest and replay JSON are copied from data/.
From the timetable change on (build date in Berlin, or --build-date), odds/index.json lists no train numbers, so old
installed extensions stop showing number odds. Current clients read the full odds/index-v2.json.
"""

import argparse
import json
import shutil
import sqlite3
import sys
from datetime import date, datetime
from itertools import groupby
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
GE = ("ge5", "ge10", "ge15", "ge20", "ge30", "ge45", "ge60", "ge90", "ge120")
MISS_GE = GE[:6]
LIMIT = 20 * 1024 * 1024
CUTOFF = date.fromisoformat(json.loads((ROOT / "frontend/src/core/timetable.json").read_text())["cutoff"])
# excludedOperator() in frontend/src/core/matching.ts
EXCLUDED_TYPES = ("FLX", "WB", "ES", "EST", "EUR")
MIN_RUNS = 10
CREDIT = (
    "Deutsche Bahn (DB InfraGO Timetables API) via piebro/deutsche-bahn-data, CC BY 4.0, "
    "aggregated by Kurt. https://kurtfaehrt.de/impressum"
)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def export_odds(source, out, build_date):
    out.mkdir(parents=True, exist_ok=True)
    shutil.rmtree(out / "trains", ignore_errors=True)
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db:
        numbers = {}
        columns = ", ".join(GE)
        rows = db.execute(
            f"SELECT train_type, train_number, station_key, eva, station_name, weekday, n, n_cancel, "
            f"{columns}, first_date, last_date FROM train_stop_stats "
            "ORDER BY train_type, train_number, station_key, weekday, eva"
        )
        for (kind, number), group in groupby(rows, key=lambda r: r[:2]):
            numbers.setdefault(number, []).append(kind)
            write_json(
                out / "trains" / f"{kind}-{number}.json",
                {"type": kind, "number": number, "rows": [r[2:] for r in group]},
            )
        rates = db.execute(
            f"SELECT train_type, SUM(n), {', '.join(f'SUM({c})' for c in GE)} "
            "FROM train_stop_stats GROUP BY 1"
        )
        type_rates = {kind: {c: k / n for c, k in zip(GE, counts)} for kind, n, *counts in rates}
        stations = {}
        names = dict(
            db.execute(
                "SELECT station_key, MIN(station_name) FROM train_stop_stats GROUP BY station_key"
            )
        )
        for key, eva, _ in db.execute(
            "SELECT station_key, eva, SUM(n) FROM train_stop_stats "
            "GROUP BY station_key, eva ORDER BY station_key, SUM(n) DESC, eva"
        ):
            stations.setdefault(key, {"eva": eva.lstrip("0"), "name": names[key]})
        index = {
            "meta": {**dict(db.execute("SELECT key, value FROM meta")), "source": CREDIT},
            "numbers": numbers,
            "type_rates": type_rates,
            "stations": stations,
            "eva_names": dict(
                db.execute("SELECT eva, MIN(station_name) FROM train_stop_stats GROUP BY eva")
            ),
        }
        write_json(out / "index-v2.json", index)
        write_json(out / "index.json", {**index, "numbers": {}} if build_date >= CUTOFF else index)


def export_part(db, query, path, count):
    db.execute(f"COPY ({query}) TO ? (FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE 8192)", [str(path)])
    if path.stat().st_size >= LIMIT:
        path.unlink()
        if count < 2:
            raise ValueError(f"A single row exceeds the Parquet size limit: {path}")
        half = count // 2
        for suffix, offset, size in (("a", 0, half), ("b", half, count - half)):
            export_part(
                db,
                f"SELECT * FROM ({query}) LIMIT {size} OFFSET {offset}",
                path.with_stem(path.stem + "-" + suffix),
                size,
            )


def export_history(source, out):
    import duckdb

    out.mkdir(parents=True, exist_ok=True)
    for pattern in ("events-*.parquet", "trains*.parquet", "stops*.parquet", "meta.json"):
        for old in out.glob(pattern):
            old.unlink()
    with duckdb.connect(str(source), read_only=True) as db:
        meta = dict(db.execute("SELECT key, value FROM meta").fetchall())
        for table, query in (
            (
                "trains",
                "SELECT id, train_type::VARCHAR AS train_type, train_number FROM trains ORDER BY id",
            ),
            ("stops", "SELECT * FROM stops ORDER BY id"),
        ):
            count = db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            export_part(db, query, out / f"{table}.parquet", count)
        months = db.execute(
            "SELECT strftime(day, '%Y-%m'), count(*) FROM events GROUP BY 1 ORDER BY 1"
        ).fetchall()
        for month, count in months:
            query = (
                f"SELECT * FROM events WHERE strftime(day, '%Y-%m') = '{month}' "
                "ORDER BY stop_id, train_id, day, arr_planned, dep_planned, run_id, seq"
            )
            export_part(db, query, out / f"events-{month}.parquet", count)
        write_json(out / "meta.json", {
            **{k: meta[k] for k in ("date_from", "date_to")},
            "source": CREDIT,
            "files": sorted(p.name for p in out.glob("*.parquet")),
        })


def route_file(key):
    """odds/routes/<file>: a station key is lowercase ASCII words joined by spaces."""
    return key.replace(" ", "_") + ".json"


def export_routes(source, out):
    """One file per boarding station: for each later stop, every long-distance run that stopped at both,
    counted at the later stop like the train files ([weekday, n, n_cancel, ge5..ge120] rows)."""
    import duckdb

    shutil.rmtree(out, ignore_errors=True)
    ge = ", ".join(f"sum((arr_cancelled OR arr_delay >= {c[2:]})::INT)" for c in GE)
    with duckdb.connect(str(source), read_only=True) as db:
        db.execute("""
            CREATE TEMP TABLE pairs AS
            WITH e AS (
                SELECT e.*, s.station_key AS k FROM events e JOIN stops s ON s.id = e.stop_id
                WHERE e.run_id IS NOT NULL AND s.station_key <> '')
            SELECT DISTINCT o.k AS ok, d.k AS dk, d.run_id, d.seq, d.train_id,
                   d.arr_planned, d.arr_delay, d.arr_cancelled
            FROM e o JOIN e d ON o.run_id = d.run_id AND o.seq < d.seq AND o.k <> d.k
            WHERE o.dep_planned IS NOT NULL AND d.arr_planned IS NOT NULL
        """)
        trains = {
            (ok, dk): n
            for ok, dk, n in db.execute("SELECT ok, dk, count(DISTINCT train_id) FROM pairs GROUP BY ALL").fetchall()
        }
        rows = db.execute(f"""
            SELECT ok, dk, isodow(arr_planned) - 1, count(*), sum(arr_cancelled::INT), {ge}
            FROM pairs GROUP BY ALL ORDER BY ALL
        """).fetchall()
    for origin, group in groupby(rows, key=lambda r: r[0]):
        routes = {}
        for dest, dest_rows in groupby(group, key=lambda r: r[1]):
            routes[dest] = {"trains": trains[origin, dest], "rows": [list(r[2:]) for r in dest_rows]}
        write_json(out / route_file(origin), routes)


def export_similar(source, out, miss_out):
    """from/<boarding station>.json: {stop: {type family: [[planned departure minute, 7x runs, 7x 20+ min late]]}},
    both Monday to Sunday of the planned arrival. meta.json: 20+ min late rates and the dates covered.
    miss_out has the same files for missed changes, with [planned departure minute, runs, ge5..ge45] rows and rates."""
    import duckdb

    sys.path.insert(0, str(ROOT / "backend"))
    from app.matching import type_family

    shutil.rmtree(out, ignore_errors=True)
    shutil.rmtree(miss_out, ignore_errors=True)
    counts = ", ".join(
        f"count(*) FILTER (wd = {w}{late})" for late in ("", " AND ge20") for w in range(7)
    )
    late = ", ".join(f"coalesce(e.arr_cancelled OR e.arr_delay >= {c[2:]}, false) AS {c}" for c in MISS_GE)
    late_counts = ", ".join(f"count(*) FILTER ({c})" for c in MISS_GE)
    with duckdb.connect(str(source), read_only=True) as db:
        meta = dict(db.execute("SELECT key, value FROM meta").fetchall())
        types = [t for t, in db.execute("SELECT DISTINCT train_type::VARCHAR FROM trains").fetchall() if t not in EXCLUDED_TYPES]
        db.execute("CREATE TEMP TABLE families (type VARCHAR, fam VARCHAR)")
        db.executemany("INSERT INTO families VALUES (?, ?)", [(t, min(type_family(t))) for t in types])
        db.execute(f"""
            CREATE TEMP TABLE e AS
            SELECT f.type, f.fam, s.station_key AS k, e.run_id, e.seq, e.dep_planned, e.arr_planned, {late}
            FROM events e JOIN stops s ON s.id = e.stop_id JOIN trains t ON t.id = e.train_id
            JOIN families f ON f.type = t.train_type::VARCHAR
            WHERE e.run_id IS NOT NULL AND s.station_key <> ''
        """)
        rates = db.execute(
            f"SELECT type, count(*), {late_counts} FROM e WHERE arr_planned IS NOT NULL GROUP BY 1 ORDER BY 1"
        ).fetchall()
        # A repeated stop uses its closest pair. Coupled trains (same family, pair and times) count once.
        rows = db.execute(f"""
            WITH pairs AS (
                SELECT d.fam, o.k AS ok, d.k AS dk, d.run_id, o.dep_planned AS dep, d.arr_planned AS arr,
                       {', '.join(f'd.{c}' for c in MISS_GE)}
                FROM e o JOIN e d ON o.run_id = d.run_id AND o.seq < d.seq AND o.k <> d.k
                WHERE o.dep_planned IS NOT NULL AND d.arr_planned >= o.dep_planned
                QUALIFY row_number() OVER (PARTITION BY d.run_id, ok, dk ORDER BY d.seq - o.seq, o.seq) = 1),
            runs AS (
                SELECT ok, dk, fam, hour(dep) * 60 + minute(dep) AS dep_min, isodow(arr) - 1 AS wd,
                       {', '.join(f'arg_min({c}, run_id) AS {c}' for c in MISS_GE)}
                FROM pairs GROUP BY ok, dk, fam, dep, arr),
            cells AS (SELECT ok, dk, fam, dep_min, {counts}, count(*) AS n, {late_counts}
                      FROM runs GROUP BY ok, dk, fam, dep_min)
            SELECT * FROM cells
            QUALIFY sum(n) OVER (PARTITION BY ok, dk, fam) >= {MIN_RUNS}
            ORDER BY ok, dk, fam, dep_min
        """).fetchall()
    dates = {**{k: meta[k] for k in ("date_from", "date_to")}, "source": CREDIT}
    ge20 = 2 + MISS_GE.index("ge20")
    write_json(out / "meta.json", {
        **dates,
        "rate": sum(r[ge20] for r in rates) / sum(r[1] for r in rates),
        "type_rates": {r[0]: r[ge20] / r[1] for r in rates},
    })
    write_json(miss_out / "meta.json", {**dates, "type_rates": {r[0]: [k / r[1] for k in r[2:]] for r in rates}})
    for origin, group in groupby(rows, key=lambda r: r[0]):
        stops, miss_stops = {}, {}
        for row in group:
            stops.setdefault(row[1], {}).setdefault(row[2], []).append(row[3:18])
            miss_stops.setdefault(row[1], {}).setdefault(row[2], []).append((row[3], *row[18:]))
        write_json(out / "from" / route_file(origin), stops)
        write_json(miss_out / "from" / route_file(origin), miss_stops)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--odds", type=Path)
    parser.add_argument("--history", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--build-date", type=date.fromisoformat, default=datetime.now(ZoneInfo("Europe/Berlin")).date())
    args = parser.parse_args()
    if not args.odds and not args.history:
        parser.error("provide --odds and/or --history")
    if args.odds:
        export_odds(args.odds, args.out / "odds", args.build_date)
    if args.history:
        export_history(args.history, args.out / "history")
        export_routes(args.history, args.out / "odds" / "routes")
        export_similar(args.history, args.out / "odds" / "similar-v1", args.out / "odds" / "similar-miss-v1")
    args.out.mkdir(parents=True, exist_ok=True)
    for name in ("backtest.json", "replays.json"):
        shutil.copyfile(ROOT / "data" / name, args.out / name)


if __name__ == "__main__":
    main()
