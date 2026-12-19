"""End-to-end FastAPI API tests covering seeding, reviews, compare, memory, and feedback->retain."""
from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.database as db_mod
from app.demo_seeder import ensure_demo_workspace
from app.main import app
from app.models import Base


def _build_client() -> TestClient:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    db_mod.engine = engine
    db_mod.SessionLocal = TestingSession

    with TestingSession() as db:
        ensure_demo_workspace(db)
        db.commit()

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[db_mod.get_db] = override_get_db
    return TestClient(app, raise_server_exceptions=True)


def test_end_to_end_enterprise_routes():
    client = _build_client()

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["github"]["read_only"] is True

    repos = client.get("/api/v1/repositories").json()
    assert len(repos) == 1
    repo = repos[0]
    assert repo["full_name"] == "acme-fintech/ledger-core"

    pulls = client.get(f"/api/v1/repositories/{repo['id']}/pulls").json()
    assert len(pulls) == 3

    reviews = client.get("/api/v1/reviews").json()
    assert len(reviews) == 3

    detail = client.get(f"/api/v1/reviews/{reviews[0]['id']}").json()
    assert "findings" in detail
    assert len(detail["findings"]) >= 1

    # Submit developer feedback and confirm it retains into Hindsight memory!
    finding_id = detail["findings"][0]["id"]
    fb = client.post(
        f"/api/v1/findings/{finding_id}/feedback",
        json={
            "verdict": "false_positive",
            "comment": "Intentional batch pattern",
            "rule_extracted": "Allow intentional batch pattern in ledger",
        },
    )
    assert fb.status_code == 201
    assert fb.json()["retained_in_hindsight"] is True

    items = client.get(f"/api/v1/memory/items?bank_id={repo['hindsight_bank_id']}").json()
    assert any("Allow intentional batch pattern" in item["title"] for item in items)

    # Test Memory Studio recall & reflect
    recall = client.post(
        "/api/v1/memory/recall",
        json={"bank_id": repo["hindsight_bank_id"], "query": "batch pattern"},
    )
    assert recall.status_code == 200
    assert len(recall.json()["memories"]) >= 1

    reflect = client.post(
        "/api/v1/memory/reflect",
        json={"bank_id": repo["hindsight_bank_id"], "query": "What rules apply?"},
    )
    assert reflect.status_code == 200
    assert reflect.json()["summary"]

    # Analytics endpoint
    analytics = client.get("/api/v1/analytics/overview")
    assert analytics.status_code == 200
    assert analytics.json()["kpis"]["reviews_completed"] == 3

    # Paired Before/After Hindsight ablation endpoint
    cmp_res = client.post(
        "/api/v1/reviews/compare",
        json={"repository_id": repo["id"], "pr_number": 124},
    )
    assert cmp_res.status_code == 202
    cmp_body = cmp_res.json()
    stateless_det = client.get(f"/api/v1/reviews/{cmp_body['stateless_review_id']}").json()
    hindsight_det = client.get(f"/api/v1/reviews/{cmp_body['hindsight_review_id']}").json()
    assert stateless_det["status"] == "done"
    assert hindsight_det["status"] == "done"
    assert stateless_det["suppressed_by_memory_count"] == 0
    assert hindsight_det["suppressed_by_memory_count"] >= 1
    app.dependency_overrides.clear()
