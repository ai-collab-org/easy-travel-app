from __future__ import annotations

import re
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel

Currency = Literal["USD", "INR", "CAD", "AUD", "EUR"]
Purpose = Literal["leisure", "work"]
Pace = Literal["relaxed", "balanced", "packed"]
INTERESTS = {"food", "museums", "history", "nature", "nightlife", "shopping", "family", "relaxation"}


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class PlaceRequest(ApiModel):
    place_id: str = ""
    name: str
    address: str = ""
    country: str | None = None
    lat: float | None = None
    lon: float | None = None
    timezone: str | None = None


class CreatePlanRequest(ApiModel):
    place: PlaceRequest
    start: str
    end: str
    adults: int = Field(ge=1, le=9)
    children_ages: list[int] = Field(default_factory=list)
    rooms: int = Field(ge=1, le=5)
    purpose: Purpose
    interests: list[str] = Field(default_factory=list)
    pace: Pace = "balanced"
    nationality: str
    currency: Currency = "USD"
    budget_min: float | None = None
    budget_max: float | None = None

    @field_validator("children_ages")
    @classmethod
    def children(cls, value: list[int]) -> list[int]:
        if len(value) > 8:
            raise ValueError("Up to 8 children are supported.")
        if any(not isinstance(age, int) or age < 0 or age > 17 for age in value):
            raise ValueError("Choose an age from 0 to 17 for every child.")
        return value

    @field_validator("nationality")
    @classmethod
    def nationality_code(cls, value: str) -> str:
        if len(value) != 2 or not value.isalpha() or value.upper() != value:
            raise ValueError("Nationality must be a two-letter ISO code.")
        return value

    @field_validator("interests")
    @classmethod
    def interests_list(cls, value: list[str]) -> list[str]:
        if any(item not in INTERESTS for item in value):
            raise ValueError("Unknown interest.")
        return value

    @model_validator(mode="after")
    def budget(self):
        if self.budget_min is not None and self.budget_min < 0:
            raise ValueError("The minimum nightly budget must be 0 or more.")
        if self.budget_max is not None and self.budget_max <= 0:
            raise ValueError("The maximum nightly budget must be more than 0.")
        if (
            self.budget_min is not None
            and self.budget_max is not None
            and self.budget_min > self.budget_max
        ):
            raise ValueError("The minimum nightly budget cannot exceed the maximum.")
        return self


class HotelSearchRequest(ApiModel):
    place_id: str
    start: str
    end: str
    adults: int = Field(ge=1, le=9)
    children_ages: list[int] = Field(default_factory=list)
    rooms: int = Field(ge=1, le=5)
    nationality: str
    purpose: Purpose
    currency: Currency


class Weather(ApiModel):
    tmax: float
    tmin: float
    code: int
    precip: float | None = None


class Day(ApiModel):
    date: str
    weather: Weather | None = None
    meals: list[str]
    travel_time: str
    cost: float = Field(gt=0)
    sightseeing: str


class Plan(ApiModel):
    summary: str
    days: list[Day]


class TaxLine(ApiModel):
    description: str = "Tax or fee"
    included: bool = False
    amount: float | None = None
    currency: str = "USD"


class HotelOffer(ApiModel):
    offer_id: str
    hotel_id: str
    name: str
    address: str = ""
    stars: int | None = None
    rating: float | None = None
    photo_url: str | None = None
    room_name: str = "Room"
    room_id: str | None = None
    mapped_room_ids: list[str] = Field(default_factory=list)
    total: float = Field(gt=0)
    per_night: float = Field(gt=0)
    nights: int = Field(gt=0)
    currency: Currency
    taxes: list[TaxLine] = Field(default_factory=list)
    searched_at: str


class HotelSnapshot(HotelOffer):
    search_total: float | None = None
    prebook_id: str | None = None
    prebook_total: float | None = None
    price_difference_percent: float | None = None
    verified_at: str | None = None
    guest_summary: str = ""


class Photo(ApiModel):
    url: str
    hd: str
    caption: str


class RoomPhotos(ApiModel):
    room_name: str
    photos: list[Photo]


class HotelPhotos(ApiModel):
    hotel_id: str
    hotel_photos: list[Photo]
    rooms: dict[str, RoomPhotos]


EMAIL_RE = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class Holder(ApiModel):
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    email: str
    phone: str = Field(min_length=6, max_length=20)

    @field_validator("first_name", "last_name", "phone")
    @classmethod
    def stripped(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required.")
        return value

    @field_validator("email")
    @classmethod
    def email(cls, value: str) -> str:
        value = value.strip()
        if not re.match(EMAIL_RE, value):
            raise ValueError("Enter a valid email address.")
        return value


class Guest(ApiModel):
    occupancy_number: int = Field(ge=1, le=5)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    email: str

    @field_validator("email")
    @classmethod
    def email(cls, value: str) -> str:
        value = value.strip()
        if not re.match(EMAIL_RE, value):
            raise ValueError("Enter a valid email address.")
        return value


class CardDetails(ApiModel):
    number: str
    cvc: str
    expiry_month: str
    expiry_year: str

    @field_validator("number")
    @classmethod
    def number(cls, value: str) -> str:
        value = "".join(ch for ch in value if ch.isdigit())
        if not 13 <= len(value) <= 19:
            raise ValueError("Enter a valid card number.")
        return value

    @field_validator("cvc")
    @classmethod
    def cvc(cls, value: str) -> str:
        value = value.strip()
        if not value.isdigit() or not 3 <= len(value) <= 4:
            raise ValueError("Enter the 3 or 4 digit security code.")
        return value

    @field_validator("expiry_month")
    @classmethod
    def month(cls, value: str) -> str:
        value = value.strip().zfill(2)
        if not value.isdigit() or not 1 <= int(value) <= 12:
            raise ValueError("Enter a valid expiry month.")
        return value

    @field_validator("expiry_year")
    @classmethod
    def year(cls, value: str) -> str:
        value = value.strip()
        if len(value) == 2:
            value = "20" + value
        if not value.isdigit() or len(value) != 4:
            raise ValueError("Enter a valid expiry year.")
        return value


class CreateBookingRequest(ApiModel):
    holder: Holder
    guests: list[Guest]
    card: CardDetails

    @field_validator("guests")
    @classmethod
    def guests_list(cls, value: list[Guest]) -> list[Guest]:
        if not value:
            raise ValueError("At least one guest is required.")
        if len(value) > 5:
            raise ValueError("Up to 5 rooms can be booked.")
        numbers = [guest.occupancy_number for guest in value]
        if len(set(numbers)) != len(numbers):
            raise ValueError("Each room needs its own guest entry.")
        return value


class EmailExportRequest(ApiModel):
    email: str
    format: Literal["xlsx", "pdf"]

    @field_validator("email")
    @classmethod
    def email(cls, value: str) -> str:
        value = value.strip()
        if not re.match(EMAIL_RE, value):
            raise ValueError("Enter a valid email address.")
        return value
