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

export default function HotelSection({ row }: { row: PlanRow }) {
  const router = useRouter();
  const [offers, setOffers] = useState<HotelOffer[]>([]);
  const [open, setOpen] = useState(!row.hotel);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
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
      setOffers(result.offers);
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
    setOpen(!row.hotel);
    setOffers([]);
    setSearched(false);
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
      router.refresh();
    } catch {
      setError("Could not verify that price. Search again.");
    } finally {
      setVerifying(null);
    }
  }

  const selectedList = row.hotels ?? (row.hotel ? [row.hotel] : []);
  const selected = selectedList[0] ?? null;

  return (
    <section className="hotels" id="hotels" aria-labelledby="hotels-title">
      <div className="hotels-head">
        <div>
          <p className="eyebrow">Stay</p>
          <h3 className="hotels-title" id="hotels-title">
            {selected ? selected.name : "Choose your hotel"}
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
      {selected ? (
        <article className="hotel-selected">
          <HotelPhoto
            src={selected.photoUrl}
            alt={`${selected.name} photo`}
          />
          <div className="hotel-selected-body">
            <p className="hotel-name">{selected.name}</p>
            <p className="hotel-meta">
              {selected.stars ? `${selected.stars}★ · ` : ""}
              {selected.rating ? `${selected.rating}/10 · ` : ""}
              {selected.address}
            </p>
            <p className="hotel-room">{selected.roomName}</p>
            <p className="hotel-price">
              {formatMoney(selected.total, selected.currency)}
              <span>
                total for {selected.nights}{" "}
                {selected.nights === 1 ? "night" : "nights"} · about{" "}
                {formatMoney(selected.perNight, selected.currency)} per night ·{" "}
                {selected.currency}
              </span>
            </p>
            <p className="hotel-fine">{taxesLine(selected)}</p>
            <p className="hotel-fine">
              {selected.verifiedAt
                ? `Price verified with the hotel at ${timeOf(selected.verifiedAt)}.`
                : `Live price searched at ${timeOf(selected.searchedAt)}.`}
            </p>
            {SANDBOX ? (
              <p className="hotel-sandbox">Sandbox rates — test bookings only</p>
            ) : null}
            {confirming ? (
              <div className="hotel-booking">
                <p className="hotel-booking-title">
                  Payment authorized — confirming the booking with the hotel…
                </p>
              </div>
            ) : null}
            {booking ? (
              <div className="hotel-booking">
                <p className="hotel-booking-title">
                  Booked · {booking.status}
                  {booking.booking_id ? ` · ${booking.booking_id}` : ""}
                </p>
                <p className="hotel-fine">
                  {booking.hotel_name ? `${booking.hotel_name} · ` : ""}
                  {booking.checkin}
                  {booking.checkout ? ` → ${booking.checkout}` : ""}
                  {booking.price !== null && booking.currency
                    ? ` · ${formatMoney(booking.price, isCurrency(booking.currency) ? booking.currency : "USD")}`
                    : ""}
                </p>
                {emailSent ? (
                  <p className="hotel-fine">Confirmation email sent to you.</p>
                ) : null}
              </div>
            ) : null}
            <div className="hotel-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  setGallery({
                    hotelId: selected.hotelId,
                    roomId: selected.roomId,
                    roomName: selected.roomName,
                    hotelName: selected.name,
                  })
                }
              >
                View photos
              </button>
              {selected.verifiedAt && !booking ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setBookingHotel(selected);
                    setBookingOpen(true);
                  }}
                >
                  Book this hotel
                </button>
              ) : selected.verifiedAt ? (
                <span className="hotel-badge">Verified</span>
              ) : (
                <span className="hotel-badge hotel-badge-muted">
                  Not verified yet
                </span>
              )}
            </div>
          </div>
        </article>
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

          {visible.length > 0 ? (
            <ul className="hotel-list">
              {visible.map((offer) => (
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
                          : "Select & book"}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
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
