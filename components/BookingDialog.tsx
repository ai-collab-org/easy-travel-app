"use client";

import { useEffect, useRef, useState } from "react";
import { apiStartCheckout } from "@/lib/api";
import {
  buildGuests,
  digitsOnly,
  saveCheckoutDraft,
  validateTraveller,
} from "@/lib/booking";
import type { HotelSnapshot } from "@/lib/hotel";

export default function BookingDialog({
  planId,
  hotel,
  rooms,
  checkin,
  checkout,
  sandbox,
  onClose,
}: {
  planId: string;
  hotel: HotelSnapshot;
  rooms: number;
  checkin: string;
  checkout: string;
  sandbox: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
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

  async function submit() {
    const traveller = { firstName, lastName, email, phone };
    const problem = validateTraveller(traveller);
    if (problem) {
      setError(problem);
      return;
    }
    const holder = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: digitsOnly(phone),
    };
    const guests = buildGuests(traveller, rooms);
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiStartCheckout(planId, { holder, guests });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      saveCheckoutDraft(planId, {
        holder,
        guests,
        hotelName: hotel.name,
      });
      window.location.assign(result.url);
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

        <div className="booking-step">
          <h3 className="booking-step-title">Traveller details</h3>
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
          <p className="booking-hint">
            Payment is taken on Stripe&apos;s secure page. Your card details never
            touch Travio&apos;s servers.
            {sandbox
              ? " Test mode — use card 4242 4242 4242 4242, any future expiry and CVC."
              : ""}
          </p>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="booking-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void submit()}
              disabled={submitting}
            >
              {submitting ? "Opening payment…" : "Continue to payment"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
