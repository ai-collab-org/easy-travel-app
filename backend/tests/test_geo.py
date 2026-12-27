import httpx
import pytest
import respx
from fastapi import HTTPException

from app import geo, plan_service
from app.config import settings


@pytest.mark.asyncio
async def test_city_autocomplete_uses_geoapify_and_normalizes_results(monkeypatch):
    monkeypatch.setattr(settings, "geoapify_api_key", "test-key")
    geo._place_cache.clear()
    with respx.mock() as mock:
        request = mock.get(
            "https://api.geoapify.com/v1/geocode/autocomplete"
        ).mock(
            return_value=httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "name": "Paris",
                            "formatted": "Paris, Île-de-France, France",
                            "country": "France",
                            "state": "Île-de-France",
                            "lat": 48.8566,
                            "lon": 2.3522,
                            "timezone": {"name": "Europe/Paris"},
                        }
                    ]
                },
            )
        )
        results = await geo.search_places("Paris", city_only=True)

    assert request.called
    params = request.calls[0].request.url.params
    assert params["text"] == "Paris"
    assert params["type"] == "city"
    assert params["apiKey"] == "test-key"
    assert results == [
        {
            "placeId": "",
            "name": "Paris",
            "address": "Paris, Île-de-France, France",
            "country": "France",
            "admin1": "Île-de-France",
            "lat": 48.8566,
            "lon": 2.3522,
            "timezone": "Europe/Paris",
            "source": "geoapify",
            "isAirport": False,
            "osmKey": None,
            "osmValue": None,
        }
    ]


@pytest.mark.asyncio
async def test_destination_suggestions_use_city_only_search(monkeypatch):
    calls = []

    async def search(query, *, city_only):
        calls.append((query, city_only))
        return []

    monkeypatch.setattr(plan_service, "search_places", search)

    assert await plan_service.suggest_places("Paris") == []
    assert calls == [("Paris", True)]


@pytest.mark.asyncio
async def test_airport_search_uses_geoapify_category_and_proximity(monkeypatch):
    monkeypatch.setattr(settings, "geoapify_api_key", "test-key")
    geo._place_cache.clear()
    with respx.mock() as mock:
        request = mock.get("https://api.geoapify.com/v2/places").mock(
            return_value=httpx.Response(
                200,
                json={
                    "features": [
                        {
                            "type": "Feature",
                            "properties": {
                                "name": "Paris Airport",
                                "formatted": "Paris Airport, France",
                                "categories": ["airport", "airport.international"],
                            },
                            "geometry": {
                                "type": "Point",
                                "coordinates": [2.55, 49.0],
                            },
                        },
                        {
                            "type": "Feature",
                            "properties": {
                                "name": "Not an airport",
                                "categories": ["building"],
                            },
                            "geometry": {
                                "type": "Point",
                                "coordinates": [2.4, 48.9],
                            },
                        },
                    ]
                },
            )
        )
        results = await geo.search_places(
            "", airport_only=True, near=(48.86, 2.35)
        )

    assert request.called
    params = request.calls[0].request.url.params
    assert params["categories"] == "airport"
    assert params["bias"] == "proximity:2.35,48.86"
    assert "name" not in params
    assert [item["name"] for item in results] == ["Paris Airport"]
    assert results[0]["isAirport"] is True


@pytest.mark.asyncio
async def test_missing_geoapify_key_returns_clear_configuration_error(monkeypatch):
    monkeypatch.setattr(settings, "geoapify_api_key", "")
    geo._place_cache.clear()

    with pytest.raises(HTTPException) as error:
        await geo.search_places("Paris", city_only=True)

    assert error.value.status_code == 503
    assert "GEOAPIFY_API_KEY" in error.value.detail


@pytest.mark.asyncio
async def test_rejected_geoapify_key_returns_service_unavailable(monkeypatch):
    monkeypatch.setattr(settings, "geoapify_api_key", "invalid-key")
    geo._place_cache.clear()
    with respx.mock() as mock:
        mock.get(
            "https://api.geoapify.com/v1/geocode/autocomplete"
        ).mock(return_value=httpx.Response(401, json={"message": "unauthorized"}))

        with pytest.raises(HTTPException) as error:
            await geo.search_places("Paris", city_only=True)

    assert error.value.status_code == 503
    assert "API key" in error.value.detail
