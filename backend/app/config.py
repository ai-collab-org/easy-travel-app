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
    routing_api_key = env("ROUTING_API_KEY")
    google_maps_api_key = env("GOOGLE_MAPS_API_KEY")
    hotel_api_key = env("HOTEL_API_KEY")
    hotel_base_url = env("HOTEL_API_BASE_URL", "https://api.liteapi.travel/v3.0").rstrip("/")
    internal_token = env("INTERNAL_API_TOKEN")
    cors_origins = [o.strip() for o in env("CORS_ORIGINS").split(",") if o.strip()]
    sandbox = hotel_api_key.startswith("sand_")


settings = Settings()
