"use client";

import { useEffect, useRef, useState } from "react";
import { apiBookHotel } from "@/lib/api";
import {
  buildGuests,
  digitsOnly,
  splitExpiry,
  validateCard,
  validateTraveller,
} from "@/lib/booking";
import type { Booking, HotelSnapshot } from "@/lib/hotel";

export default function BookingDialog({
  planId,
  hotel,
  rooms,
  checkin,
  checkout,
  sandbox,
  onClose,
  onBooked,
}: {
  planId: string;
  hotel: HotelSnapshot;
  rooms: number;
  checkin: string;
  checkout: string;
  sandbox: boolean;
  onClose: () => void;
  onBooked: (booking: Booking, emailSent: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [step, setStep] = useState<"pay" | "details">("pay");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      document.body.style.overflow = previous;
      if (dialog.open) dialog.close();
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus();
    };
  }, []);

  function continueToDetails() {
    const expiryParts = splitExpiry(expiry);
    const problem = validateCard({
      number: cardNumber,
      cvc,
      expiryMonth: expiryParts.month,
      expiryYear: expiryParts.year,
    });
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep("details");
  }

  async function submit() {
    const traveller = { firstName, lastName, email, phone };
    const problem = validateTraveller(traveller);
    if (problem) {
      setError(problem);
      return;
    }
    const expiryParts = splitExpiry(expiry);
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiBookHotel(planId, {
        card: {
          number: digitsOnly(cardNumber),
          cvc: cvc.trim(),
          expiryMonth: expiryParts.month,
          expiryYear: expiryParts.year,
        },
        holder: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: digitsOnly(phone),
        },
        guests: buildGuests(traveller, rooms),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onBooked(result.booking, result.emailSent);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog className="booking-dialog" ref={dialogRef} aria-labelledby="booking-title">
      <div className="booking-sheet">
        <div className="booking-head">
          <div>
            <p className="eyebrow">Secure booking</p>
            <h2 className="booking-title" id="booking-title">
              {hotel.name}
            </h2>
            <p className="booking-sub">
              {checkin} → {checkout} · {hotel.nights}{" "}
              {hotel.nights === 1 ? "night" : "nights"} · {rooms}{" "}
              {rooms === 1 ? "room" : "rooms"}
            </p>
          </div>
          <button type="button" className="photo-close" onClick={onClose}>
            Close
          </button>
        </div>

        <p className="booking-price">
          {hotel.currency} {hotel.total.toFixed(2)}
          <span>final price verified with the hotel</span>
        </p>

        {step === "pay" ? (
          <div className="booking-step">
            <h3 className="booking-step-title">1 · Payment</h3>
            <div className="form-grid-3">
              <div className="field field-wide">
                <label htmlFor="card-number">Card number</label>
                <input
                  id="card-number"
                  className="input"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  value={cardNumber}
                  onChange={(event) => setCardNumber(event.target.value)}
                  placeholder="4242 4242 4242 4242"
                />
              </div>
              <div className="field">
                <label htmlFor="card-expiry">Expiry (MM/YY)</label>
                <input
                  id="card-expiry"
                  className="input"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  value={expiry}
                  onChange={(event) => setExpiry(event.target.value)}
                  placeholder="12/30"
                />
              </div>
              <div className="field">
                <label htmlFor="card-cvc">Security code</label>
                <input
                  id="card-cvc"
                  className="input"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  value={cvc}
                  onChange={(event) => setCvc(event.target.value)}
                  placeholder="123"
                />
              </div>
            </div>
            {sandbox ? (
              <p className="booking-hint">
                Sandbox — use test card 4242 4242 4242 4242, any 3 digits for
                the security code and any future expiry. No real charge is made.
              </p>
            ) : (
              <p className="booking-hint">
                Your card details are handled by the hotel payment service.
              </p>
            )}
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="booking-actions">
              <button type="button" className="btn btn-primary" onClick={continueToDetails}>
                Continue to traveller details
              </button>
            </div>
          </div>
        ) : (
          <div className="booking-step">
            <h3 className="booking-step-title">2 · Traveller details</h3>
            <p className="booking-hint">
              The same traveller details are used for the booking holder and for
              each of the {rooms === 1 ? "1 room" : `${rooms} rooms`}.
            </p>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="first-name">First name</label>
                <input
                  id="first-name"
                  className="input"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="last-name">Last name</label>
                <input
                  id="last-name"
                  className="input"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="booking-email">Email</label>
                <input
                  id="booking-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="booking-phone">Phone</label>
                <input
                  id="booking-phone"
                  className="input"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="booking-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStep("pay")}
                disabled={submitting}
              >
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void submit()}
                disabled={submitting}
              >
                {submitting ? "Booking…" : "Pay & book"}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
