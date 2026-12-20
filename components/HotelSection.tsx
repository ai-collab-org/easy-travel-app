"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  apiCompleteCheckout,
  apiFetchBooking,
  apiSearchHotels,
  apiVerifyHotel,
} from "@/lib/api";
import {
  checkoutReturn,
  clearCheckoutDraft,
  loadCheckoutDraft,
} from "@/lib/booking";
import { splitOccupancies } from "@/lib/input";
import { formatMoney, isCurrency } from "@/lib/money";
import {
  dayRangeLabel,
  daysForHotel,
  groupOffersByPlace,
  hasBudget,
  inBudget,
  nearestOffers,
  recommendOffer,
  type Booking,
  type BudgetRange,
  type HotelOffer,
  type HotelSnapshot,
} from "@/lib/hotel";
import type { PlanRow } from "@/lib/screen";
import PhotoGallery from "@/components/PhotoGallery";
import BookingDialog from "@/components/BookingDialog";

const SANDBOX = process.env.NEXT_PUBLIC_HOTEL_SANDBOX !== "0";

function timeOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function dayMonth(iso: string): { day: string; month: string } | null {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return {
    day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone: "UTC" }),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
  };
}

function dateSpan(isoDates: string[]): string {
  const parts = isoDates
    .map(dayMonth)
    .filter((part): part is { day: string; month: string } => part !== null);
  if (parts.length === 0) return "";
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length === 1) return `${first.day} ${first.month}`;
  if (first.month === last.month) {
    return `${first.day}–${last.day} ${first.month}`;
  }
  return `${first.day} ${first.month} – ${last.day} ${last.month}`;
}

function taxesLine(hotel: HotelOffer | HotelSnapshot): string {
  const first = hotel.taxes.find((tax) => tax.amount !== null);
  if (!first || first.amount === null) {
    return "Taxes and fees as returned by the hotel supplier.";
  }
  const taxCurrency = isCurrency(first.currency)
    ? first.currency
    : hotel.currency;
  return `${first.description}${first.included ? " (included)" : ""}: ${formatMoney(
    first.amount,
    taxCurrency,
    2,
  )}`;
}

function HotelPhoto({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <div className="hotel-photo hotel-photo-empty">No photo</div>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="hotel-photo"
      src={src}
      alt={alt}
      width={480}
      height={320}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export default function HotelSection({
  row,
  onPlanUpdated,
}: {
  row: PlanRow;
  onPlanUpdated?: (row: PlanRow) => void;
}) {
  const router = useRouter();
  const initialOffers = row.hotel_offers ?? [];
  const [offers, setOffers] = useState<HotelOffer[]>(initialOffers);
  const [open, setOpen] = useState(!row.hotel || initialOffers.length > 0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(initialOffers.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [gallery, setGallery] = useState<{
    hotelId: string;
    roomId: string | null;
    roomName: string;
    hotelName: string;
  } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingHotel, setBookingHotel] = useState<HotelSnapshot | null>(null);
  const [confirming, setConfirming] = useState(false);

  const split = splitOccupancies(row.adults, row.children_ages, row.rooms);
  const summary = split.ok ? split.summary.join(" · ") : split.message;
  const budget: BudgetRange = { min: row.budget_min, max: row.budget_max };
  const filtered = useMemo(
    () => offers.filter((offer) => inBudget(offer, budget)),
    [offers, budget.min, budget.max],
  );
  const outCount = offers.length - filtered.length;
  const filteredActive = hasBudget(budget);
  const noMatch = filteredActive && offers.length > 0 && filtered.length === 0;
  const recommended =
    filtered.length > 0 ? recommendOffer(filtered) : null;
  const nearest = noMatch ? nearestOffers(offers, budget, 3) : [];
  const visible = showAll ? offers : noMatch ? nearest : filtered;
  const budgetText = filteredActive
    ? row.budget_min !== null && row.budget_max !== null
      ? `${formatMoney(row.budget_min, row.currency)}–${formatMoney(
          row.budget_max,
          row.currency,
        )} per night`
      : row.budget_min !== null
        ? `from ${formatMoney(row.budget_min, row.currency)} per night`
        : `up to ${formatMoney(row.budget_max ?? 0, row.currency)} per night`
    : null;

  const search = useCallback(async () => {
    if (!row.place_id) {
      setError(
        "Live hotels need a destination picked from the hotel list. Pick the place again.",
      );
      return;
    }
    setLoading(true);
    setError(null);
    setNote(null);
    setShowAll(false);
    try {
      const result = await apiSearchHotels({
        placeId: row.place_id,
        start: row.start_date,
        end: row.end_date,
        adults: row.adults,
        childrenAges: row.children_ages,
        rooms: row.rooms,
        nationality: row.nationality,
        purpose: row.purpose,
        currency: row.currency,
      });
      if (!result.ok) throw new Error(result.message);
      setOffers(
        result.offers.map((offer) => ({ ...offer, place: offer.place ?? row.place })),
      );
      setSearched(true);
      if (result.offers.length === 0) {
        setError("No hotels available for these dates. Try changing dates or rooms.");
      }
    } catch (err) {
      setSearched(true);
      setError(
        err instanceof Error ? err.message : "Hotels are unavailable right now.",
      );
    } finally {
      setLoading(false);
    }
  }, [row]);

  useEffect(() => {
    let alive = true;
    void apiFetchBooking(row.id).then((result) => {
      if (alive && result.ok) setBooking(result.booking);
    });
    return () => {
      alive = false;
    };
  }, [row.id]);

  useEffect(() => {
    const outcome = checkoutReturn(window.location.search);
    if (!outcome) return;
    const clean = new URL(window.location.href);
    clean.searchParams.delete("checkout");
    clean.searchParams.delete("session_id");
    window.history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
    if (outcome.kind === "cancel") {
      setNote("Payment cancelled. Nothing was charged.");
      return;
    }
    const draft = loadCheckoutDraft(row.id);
    if (!draft) {
      setError(
        "The payment came back without the traveller details. The holder is only authorized; nothing was charged.",
      );
      return;
    }
    let alive = true;
    setConfirming(true);
    setError(null);
    void apiCompleteCheckout(row.id, {
      sessionId: outcome.sessionId,
      holder: draft.holder,
      guests: draft.guests,
    }).then((result) => {
      if (!alive) return;
      setConfirming(false);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      clearCheckoutDraft(row.id);
      setBooking(result.booking);
      setEmailSent(result.emailSent);
      router.refresh();
    });
    return () => {
      alive = false;
    };
    // Respond to the Stripe return once per plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id]);

  useEffect(() => {
    const stored = row.hotel_offers ?? [];
    setOpen(!row.hotel || stored.length > 0);
    setOffers(stored);
    setSearched(stored.length > 0);
    setShowAll(false);
    if (!row.hotel && !row.place_id) {
      setError(
        "Live hotels are unavailable for this plan. Pick the destination again and generate a new plan.",
      );
    }
    // Run once per plan id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id]);

  async function select(offer: HotelOffer) {
    setVerifying(offer.offerId);
    setError(null);
    setNote(null);
    try {
      const result = await apiVerifyHotel(row.id, offer);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (
        result.hotel.searchTotal &&
        Math.abs(result.hotel.searchTotal - result.hotel.total) >= 1
      ) {
        setNote(
          `Price updated from ${formatMoney(
            result.hotel.searchTotal,
            result.hotel.currency,
          )} to ${formatMoney(
            result.hotel.total,
            result.hotel.currency,
          )} at verification.`,
        );
      } else {
        setNote("Price verified with the hotel supplier.");
      }
      setOpen(false);
      setBookingHotel(result.hotel);
      setBookingOpen(true);
      onPlanUpdated?.({
        ...row,
        hotel: result.hotels[0] ?? result.hotel,
        hotels: result.hotels,
        plan: result.plan ?? row.plan,
      });
      router.refresh();
    } catch {
      setError("Could not verify that price. Search again.");
    } finally {
      setVerifying(null);
    }
  }

  const selectedList = row.hotels ?? (row.hotel ? [row.hotel] : []);
  const selected = selectedList[0] ?? null;
  const groups = groupOffersByPlace(
    visible,
    row.plan.days,
    selectedList,
    row.place,
  );
  const datesForDays = (dayNumbers: number[]): string => {
    const sorted = [...new Set(dayNumbers)].sort((a, b) => a - b);
    const runs: number[][] = [];
    for (const number of sorted) {
      const last = runs[runs.length - 1];
      if (last && number === last[last.length - 1] + 1) last.push(number);
      else runs.push([number]);
    }
    return runs
      .map((run) =>
        dateSpan(
          run
            .map((number) => row.plan.days[number - 1]?.date)
            .filter((date): date is string => Boolean(date)),
        ),
      )
      .filter(Boolean)
      .join(", ");
  };
  const daysForOffer = (offer: HotelOffer): string => {
    const dayNumbers = daysForHotel(row.plan.days, offer);
    return dayNumbers.map((number) => `Day ${number}`).join(", ");
  };

  return (
    <section className="hotels" id="hotels" aria-labelledby="hotels-title">
      <div className="hotels-head">
        <div>
          <p className="eyebrow">Stay</p>
          <h3 className="hotels-title" id="hotels-title">
            {selectedList.length > 1
              ? `Your stays (${selectedList.length})`
              : selected
                ? selected.name
                : "Choose your hotel"}
          </h3>
          <p className="hotels-sub">
            {row.start_date} → {row.end_date} · {summary}
          </p>
          {budgetText ? (
            <p className="hotels-sub">Nightly budget: {budgetText}</p>
          ) : null}
        </div>
        {selected ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setOpen((value) => !value);
              if (!open && !searched) void search();
            }}
          >
            {open ? "Hide hotel list" : "Change hotel"}
          </button>
        ) : null}
      </div>

      {selectedList.length > 1 ? (
        <p className="hotels-sub">
          Selected stays:{" "}
          {selectedList.map((h) => h.name).join(" · ")}
        </p>
      ) : null}
      {selectedList.length > 0 ? (
        <div className="hotel-selected-stays">
          {selectedList.map((hotel, index) => {
            const cardBooking =
              booking &&
              (!booking.hotel_name || booking.hotel_name === hotel.name)
                ? booking
                : null;
            const key =
              hotel.offerId || hotel.hotelId || `${hotel.name}-${index}`;
            const stayDays = daysForHotel(row.plan.days, hotel);
            const stayPlace = hotel.place?.trim() || row.place;
            const staySpan = datesForDays(stayDays);
            const staySegment = stayDays.length
              ? `${stayPlace} · ${dayRangeLabel(stayDays)}${staySpan ? ` (${staySpan})` : ""}`
              : selectedList.length > 1
                ? `${stayPlace} · Not assigned to days`
                : stayPlace;
            return (
              <article className="hotel-selected" key={key}>
                <HotelPhoto
                  src={hotel.photoUrl}
                  alt={`${hotel.name} photo`}
                />
                <div className="hotel-selected-body">
                  <p className="hotel-stay-segment">{staySegment}</p>
                  <p className="hotel-name">{hotel.name}</p>
                  <p className="hotel-meta">
                    {hotel.stars ? `${hotel.stars}★ · ` : ""}
                    {hotel.rating ? `${hotel.rating}/10 · ` : ""}
                    {hotel.address}
                  </p>
                  <p className="hotel-room">{hotel.roomName}</p>
                  <p className="hotel-price">
                    {formatMoney(hotel.total, hotel.currency)}
                    <span>
                      total for {hotel.nights}{" "}
                      {hotel.nights === 1 ? "night" : "nights"} · about{" "}
                      {formatMoney(hotel.perNight, hotel.currency)} per night ·{" "}
                      {hotel.currency}
                    </span>
                  </p>
                  <p className="hotel-fine">{taxesLine(hotel)}</p>
                  <p className="hotel-fine">
                    {hotel.verifiedAt
                      ? `Price verified with the hotel at ${timeOf(hotel.verifiedAt)}.`
                      : `Live price searched at ${timeOf(hotel.searchedAt)}.`}
                  </p>
                  {SANDBOX ? (
                    <p className="hotel-sandbox">
                      Sandbox rates — test bookings only
                    </p>
                  ) : null}
                  {confirming ? (
                    <div className="hotel-booking">
                      <p className="hotel-booking-title">
                        Payment authorized — confirming the booking with the
                        hotel…
                      </p>
                    </div>
                  ) : null}
                  {cardBooking ? (
                    <div className="hotel-booking">
                      <p className="hotel-booking-title">
                        Booked · {cardBooking.status}
                        {cardBooking.booking_id
                          ? ` · ${cardBooking.booking_id}`
                          : ""}
                      </p>
                      <p className="hotel-fine">
                        {cardBooking.hotel_name
                          ? `${cardBooking.hotel_name} · `
                          : ""}
                        {cardBooking.checkin}
                        {cardBooking.checkout
                          ? ` → ${cardBooking.checkout}`
                          : ""}
                        {cardBooking.price !== null && cardBooking.currency
                          ? ` · ${formatMoney(
                              cardBooking.price,
                              isCurrency(cardBooking.currency)
                                ? cardBooking.currency
                                : "USD",
                            )}`
                          : ""}
                      </p>
                      {emailSent ? (
                        <p className="hotel-fine">
                          Confirmation email sent to you.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="hotel-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        setGallery({
                          hotelId: hotel.hotelId,
                          roomId: hotel.roomId,
                          roomName: hotel.roomName,
                          hotelName: hotel.name,
                        })
                      }
                    >
                      View photos
                    </button>
                    {hotel.verifiedAt && !cardBooking ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setBookingHotel(hotel);
                          setBookingOpen(true);
                        }}
                      >
                        Book this hotel
                      </button>
                    ) : hotel.verifiedAt ? (
                      <span className="hotel-badge">Verified</span>
                    ) : (
                      <span className="hotel-badge hotel-badge-muted">
                        Not verified yet
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="hotels-sub">
          Prices are live from Nuitee. Selecting a hotel verifies the final
          price, then opens secure payment and booking.
        </p>
      )}

      {note ? (
        <p className="form-notice" role="status">
          {note}
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {open ? (
        <div className="hotel-list-wrap">
          <div className="hotel-list-head">
            <p className="hotel-list-title">
              {loading
                ? "Searching live hotel prices…"
                : offers.length
                  ? `${visible.length} ${
                      noMatch || showAll ? "offers" : "in your range"
                    }`
                  : "Live hotels"}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void search()}
              disabled={loading}
            >
              {loading ? "Searching…" : searched ? "Search again" : "Search hotels"}
            </button>
          </div>

          {filteredActive && offers.length > 0 ? (
            <div className="budget-note">
              <span>
                {noMatch
                  ? "No hotels inside your range — showing the nearest offers."
                  : `${filtered.length} inside your range · ${outCount} outside`}
              </span>
              {outCount > 0 ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowAll((value) => !value)}
                >
                  {showAll
                    ? noMatch
                      ? "Show nearest only"
                      : "Show in-range only"
                    : "Show all offers"}
                </button>
              ) : null}
            </div>
          ) : null}

          {groups.length > 0 ? (
            <div className="hotel-groups">
              {groups.map((group) => {
                const span = datesForDays(group.days);
                const dayLabel = dayRangeLabel(group.days);
                const meta = dayLabel
                  ? `${dayLabel}${span ? ` · ${span}` : ""}`
                  : group.place === row.place.trim()
                    ? "Your destination"
                    : "Also searched for your trip";
                return (
                <section
                  className="hotel-segment"
                  key={group.place}
                  aria-label={`Hotels in ${group.place}`}
                >
                  <header className="hotel-segment-head">
                    <div>
                      <h4 className="hotel-group-title">{group.place}</h4>
                      <p className="hotel-group-meta">{meta}</p>
                    </div>
                    <span className="hotel-group-count">
                      {group.offers.length}{" "}
                      {group.offers.length === 1 ? "offer" : "offers"}
                    </span>
                  </header>
                  <ul className="hotel-list">
              {group.offers.map((offer) => (
                <li key={offer.offerId} className="hotel-card">
                  <HotelPhoto
                    src={offer.photoUrl}
                    alt={`${offer.name} photo`}
                  />
                  <div className="hotel-card-body">
                    <p className="hotel-name">{offer.name}</p>
                    <p className="hotel-meta">
                      {offer.stars ? `${offer.stars}★ · ` : ""}
                      {offer.rating ? `${offer.rating}/10 · ` : ""}
                      {offer.address}
                    </p>
                    <p className="hotel-room">{offer.roomName}</p>
                    <p className="hotel-price">
                      {formatMoney(offer.total, offer.currency)}
                      <span>
                        total · about {formatMoney(offer.perNight, offer.currency)}{" "}
                        per night · {offer.currency}
                      </span>
                    </p>
                    <p className="hotel-fine">{taxesLine(offer)}</p>
                    <p className="hotel-fine">
                      Searched at {timeOf(offer.searchedAt)}
                    </p>
                    {SANDBOX ? (
                      <p className="hotel-sandbox">Sandbox rates — test bookings only</p>
                    ) : null}
                    {row.recommended_hotel_id === offer.hotelId ? (
                      <p className="hotel-badge hotel-badge-value">
                        AI recommendation
                      </p>
                    ) : recommended?.offerId === offer.offerId ? (
                      <p className="hotel-badge hotel-badge-value">
                        {filteredActive
                          ? "Best value in your range"
                          : "Best value"}
                      </p>
                    ) : null}
                    {!inBudget(offer, budget) ? (
                      <p className="hotel-badge hotel-badge-muted">
                        Outside your range
                      </p>
                    ) : null}
                    {daysForOffer(offer) ? (
                      <p className="hotel-badge hotel-badge-value">
                        Assigned to {daysForOffer(offer)}
                      </p>
                    ) : null}
                    <div className="hotel-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() =>
                          setGallery({
                            hotelId: offer.hotelId,
                            roomId: offer.roomId,
                            roomName: offer.roomName,
                            hotelName: offer.name,
                          })
                        }
                      >
                        View photos
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void select(offer)}
                        disabled={verifying !== null}
                      >
                        {verifying === offer.offerId
                          ? "Verifying price…"
                          : "Select & verify"}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
                  </ul>
                </section>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {bookingOpen && (bookingHotel ?? selected) ? (
        <BookingDialog
          planId={row.id}
          hotel={(bookingHotel ?? selected) as HotelSnapshot}
          rooms={row.rooms}
          checkin={row.start_date}
          checkout={row.end_date}
          sandbox={SANDBOX}
          onClose={() => {
            setBookingOpen(false);
            setBookingHotel(null);
          }}
        />
      ) : null}

      {gallery ? (
        <PhotoGallery
          hotelId={gallery.hotelId}
          roomId={gallery.roomId}
          roomName={gallery.roomName}
          hotelName={gallery.hotelName}
          onClose={() => setGallery(null)}
        />
      ) : null}
    </section>
  );
}
