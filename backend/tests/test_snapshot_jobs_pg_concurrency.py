"""Exercise duplicate delivery of one snapshot against isolated PostgreSQL."""

import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Barrier, local
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.models import Camera, ParkingLot, Snapshot
from app.services import snapshot_jobs


@pytest.mark.skipif(
    not os.getenv("W5_TEST_POSTGRES_URL"),
    reason="Set W5_TEST_POSTGRES_URL to an isolated PostgreSQL test database",
)
def test_only_one_worker_claims_snapshot_and_failed_job_is_not_retried(monkeypatch):
    url = make_url(os.environ["W5_TEST_POSTGRES_URL"])
    assert url.get_backend_name() == "postgresql" and "test" in (url.database or "").lower()
    schema = "snapshot_claim_test_" + uuid4().hex
    master = create_engine(url)
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        with master.begin() as conn:
            conn.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
        Base.metadata.create_all(engine)
        with factory() as db:
            lot = ParkingLot(name="Claim test")
            db.add(lot)
            db.flush()
            camera = Camera(name="Claim test", parking_lot_id=lot.id)
            db.add(camera)
            db.flush()
            job = Snapshot(
                camera_id=camera.id,
                image_path="claim-test.jpg",
                captured_at=datetime.now(timezone.utc),
                camera_config_version=1,
                spots_at_capture=[{"id": str(uuid4())}],
                job_status="queued",
            )
            db.add(job)
            db.commit()
            snapshot_id = job.id

        start = Barrier(2, timeout=10)
        worker = local()
        calls = []

        @event.listens_for(engine, "before_cursor_execute")
        def sync_before_update(_conn, _cursor, statement, _params, _ctx, _many):
            if getattr(worker, "waiting", False) and statement.lower().startswith("update snapshots"):
                worker.waiting = False
                start.wait()

        @event.listens_for(engine, "after_cursor_execute")
        def sync_after_read(_conn, _cursor, statement, _params, _ctx, _many):
            # The old read-then-update must see queued in both workers.
            if getattr(worker, "waiting", False) and statement.lower().startswith("select snapshots."):
                worker.waiting = False
                start.wait()

        def fail_loading(claimed_id, key):
            calls.append((claimed_id, key))
            raise snapshot_jobs.AIJobError("TEST_IMAGE_LOAD_FAILURE")

        def deliver_job():
            worker.waiting = True
            snapshot_jobs.run_snapshot_job(snapshot_id)

        monkeypatch.setattr(snapshot_jobs, "get_session_factory", lambda: factory)
        monkeypatch.setattr(snapshot_jobs, "load_snapshot", fail_loading)
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(deliver_job) for _ in range(2)]
            for future in futures:
                future.result(timeout=20)
        snapshot_jobs.run_snapshot_job(snapshot_id)

        assert calls == [(snapshot_id, "claim-test.jpg")]
        with factory() as db:
            job = db.get(Snapshot, snapshot_id)
            assert job.job_status == "failed"
            assert job.error_code == "TEST_IMAGE_LOAD_FAILURE"
    finally:
        engine.dispose()
        with master.begin() as conn:
            conn.exec_driver_sql(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE')
        master.dispose()
