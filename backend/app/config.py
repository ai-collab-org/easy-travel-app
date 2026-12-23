from pathlib import Path
from dotenv import load_dotenv
import os

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def env(name: str, default: str = "") -> str:
    return (os.getenv(name) or default).strip()


class Settings:
    supabase_url = env("SUPABASE_URL")
    supabase_key = env("SUPABASE_KEY")
    model_api_key = env("MODEL_API_KEY")
    model_id = env("MODEL_ID", "deepseek-chat")
    model_base_url = env("MODEL_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    photon_base_url = env("PHOTON_BASE_URL", "https://photon.komoot.io").rstrip("/")
    nominatim_base_url = env("NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org").rstrip("/")
    geocoding_provider = env("GEOCODING_PROVIDER", "photon").lower()
    osrm_base_url = env("OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/")
    nominatim_base_url = env("NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org").rstrip("/")
    hotel_api_key = env("HOTEL_API_KEY")
    hotel_base_url = env("HOTEL_API_BASE_URL", "https://api.liteapi.travel/v3.0").rstrip("/")
    book_base_url = env("BOOK_API_BASE_URL", "https://book.liteapi.travel/v3.0").rstrip("/")
    composio_api_key = env("COMPOSIO_API_KEY")
    composio_connected_account_id = env("COMPOSIO_CONNECTED_ACCOUNT_ID")
    composio_user_id = env("COMPOSIO_USER_ID")
    stripe_secret_key = env("STRIPE_SECRET_KEY")
    app_base_url = env("APP_BASE_URL")
    internal_token = env("INTERNAL_API_TOKEN")
    approver_email = env("APPROVER_EMAIL")
    cors_origins = [o.strip() for o in env("CORS_ORIGINS").split(",") if o.strip()]
    sandbox = hotel_api_key.startswith("sand_")


settings = Settings()
