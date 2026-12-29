from fastapi.testclient import TestClient

from hn_ml import research_models as rm
from hn_ml import service


def _features(dataset_key):
    x, _, _ = rm.load_research_data(dataset_key)
    return x.iloc[0].where(x.iloc[0].notna(), None).to_dict()


def _client(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_API_KEY", "test-research-key")
    service._research_models.clear()
    return TestClient(service.app)


def test_research_endpoints_require_internal_key(monkeypatch):
    client = _client(monkeypatch)
    for route, key in (("/v1/predict/heart", "heart"), ("/v1/predict/breast-cancer", "breast-cancer")):
        assert client.post(route, json={"features": _features(key)}).status_code == 401


def test_pinned_artifact_versions_are_loaded_and_predictions_disclose_limits(monkeypatch):
    client = _client(monkeypatch)
    headers = {"X-API-Key": "test-research-key"}
    for dataset_key, route, version in (
        ("heart", "/v1/predict/heart", "1.0.1+a74b7efa387b"),
        ("breast-cancer", "/v1/predict/breast-cancer", "1.0.1+d606af411f3e"),
    ):
        response = client.post(route, json={"features": _features(dataset_key)}, headers=headers)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["modelVersion"] == version
        assert body["modelName"]
        assert body["prediction"]["class"] in (0, 1)
        assert body["limitations"]
        assert "research output only" in body["disclaimer"]
        assert "probability" not in body
        assert "researchScore" in body


def test_research_endpoint_rejects_incomplete_extra_and_invalid_values(monkeypatch):
    client = _client(monkeypatch)
    headers = {"X-API-Key": "test-research-key"}
    heart = _features("heart")
    for features in ({k: v for k, v in heart.items() if k != "age"}, {**heart, "num": 0}, {**heart, "age": 0}):
        response = client.post("/v1/predict/heart", json={"features": features}, headers=headers)
        assert response.status_code == 422
    wdbc = _features("breast-cancer")
    for features in ({k: v for k, v in wdbc.items() if k != "radius_mean"}, {**wdbc, "id": 1}, {**wdbc, "diagnosis": "B"}, {**wdbc, "radius_mean": "bad"}):
        response = client.post("/v1/predict/breast-cancer", json={"features": features}, headers=headers)
        assert response.status_code == 422


def test_heart_nullable_ca_and_thal_are_accepted_by_saved_pipeline(monkeypatch):
    client = _client(monkeypatch)
    features = _features("heart")
    features["ca"] = None
    features["thal"] = None
    response = client.post("/v1/predict/heart", json={"features": features}, headers={"X-API-Key": "test-research-key"})
    assert response.status_code == 200, response.text


def test_missing_or_corrupt_pinned_artifact_fails_closed(monkeypatch, tmp_path):
    client = _client(monkeypatch)
    expected = service.RESEARCH_ARTIFACTS["heart"]
    monkeypatch.setitem(service.RESEARCH_ARTIFACTS, "heart", (tmp_path / "missing", expected[1]))
    response = client.post("/v1/predict/heart", json={"features": _features("heart")}, headers={"X-API-Key": "test-research-key"})
    assert response.status_code == 503
    assert "1.0.1" not in response.text


def test_legacy_ilpd_routes_and_artifact_selection_remain_separate(monkeypatch):
    from hn_ml import predict as ilpd

    client = _client(monkeypatch)
    ilpd_features = {"age": 50, "sex": "Male", "total_bilirubin": 1.0, "direct_bilirubin": 0.3,
                     "alp": 200, "alt": 40, "ast": 45, "total_protein": 7.0, "albumin": 3.8}
    response = client.post("/v1/predict", json={"features": ilpd_features}, headers={"X-API-Key": "test-research-key"})
    assert response.status_code == 200 and response.json()["status"] == "ok"
    assert client.get("/v1/model-card", headers={"X-API-Key": "test-research-key"}).status_code == 200
    assert service.RESEARCH_ARTIFACTS["heart"][0].name == "1.0.1-a74b7efa387b"
    assert service.RESEARCH_ARTIFACTS["breast-cancer"][0].name == "1.0.1-d606af411f3e"
