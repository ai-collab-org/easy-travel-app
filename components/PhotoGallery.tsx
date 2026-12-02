"use client";

import { useEffect, useRef, useState } from "react";

type Photo = { url: string; hd: string; caption: string };

type PhotosResponse = {
  hotelId: string;
  hotelPhotos: Photo[];
  rooms: Record<string, { roomName: string; photos: Photo[] }>;
  error?: string;
};

type Item = Photo & { key: string; kind: "hotel" | "room" };

export default function PhotoGallery({
  hotelId,
  roomId,
  roomName,
  hotelName,
  onClose,
}: {
  hotelId: string;
  roomId: string | null;
  roomName: string;
  hotelName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [broken, setBroken] = useState<Record<string, boolean>>({});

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

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetch(`/api/hotels/photos?hotelId=${encodeURIComponent(hotelId)}`)
      .then(async (res) => {
        const json = (await res.json()) as PhotosResponse;
        if (!res.ok) throw new Error(json.error ?? "Photos unavailable");
        return json;
      })
      .then((json) => {
        if (!alive) return;
        const next: Item[] = json.hotelPhotos.map((photo, i) => ({
          ...photo,
          key: `hotel-${i}`,
          kind: "hotel",
        }));
        const room = roomId ? json.rooms[roomId] : undefined;
        const roomPhotos = room?.photos ?? [];
        roomPhotos.slice(0, 4).forEach((photo, i) => {
          next.push({
            ...photo,
            key: `room-${i}`,
            kind: "room",
          });
        });
        setItems(next);
      })
      .catch((err: unknown) => {
        if (alive) {
          setError(
            err instanceof Error ? err.message : "Photos unavailable right now.",
          );
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [hotelId, roomId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (index === null || items.length === 0) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((index + 1) % items.length);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((index - 1 + items.length) % items.length);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, items.length]);

  const active = index === null ? null : items[index];
  const current = index ?? 0;
  const room = roomId ? roomName : null;

  return (
    <dialog
      ref={dialogRef}
      className="photo-dialog"
      aria-label={`Photos of ${hotelName}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="photo-sheet">
        <header className="photo-head">
          <div>
            <p className="eyebrow">{active ? "Photo" : "Real photos"}</p>
            <h2 className="photo-title">
              {active ? active.caption : hotelName}
            </h2>
            {!active ? (
              <p className="photo-sub">
                {items.filter((i) => i.kind === "hotel").length} hotel photos
                {room ? ` · ${room} room photos` : ""}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="photo-close"
            onClick={() => {
              if (index !== null) setIndex(null);
              else onClose();
            }}
            aria-label={index !== null ? "Back to all photos" : "Close photos"}
          >
            {index !== null ? "Back" : "Close"}
          </button>
        </header>

        {active ? (
          <div className="photo-view">
            <div className="photo-frame">
              {broken[active.key] ? (
                <span className="photo-broken">Photo unavailable</span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={active.hd || active.url}
                  alt={active.caption}
                  width={1200}
                  height={800}
                  onError={() =>
                    setBroken((prev) => ({ ...prev, [active.key]: true }))
                  }
                />
              )}
            </div>
            <div className="photo-nav">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  setIndex((current - 1 + items.length) % items.length)
                }
                disabled={items.length < 2}
              >
                Previous
              </button>
              <span className="photo-count">
                {current + 1} of {items.length}
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIndex((current + 1) % items.length)}
                disabled={items.length < 2}
              >
                Next
              </button>
            </div>
            <p className="photo-caption">{active.caption}</p>
          </div>
        ) : loading ? (
          <p className="photo-state" role="status">
            Loading photos…
          </p>
        ) : error ? (
          <p className="photo-state" role="alert">
            {error}
          </p>
        ) : items.length === 0 ? (
          <p className="photo-state">More photos are unavailable right now.</p>
        ) : (
          <ul className="photo-grid">
            {items.map((item, i) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="photo-thumb"
                  onClick={() => setIndex(i)}
                  aria-label={`Open photo ${i + 1}: ${item.caption}`}
                >
                  {broken[item.key] ? (
                    <span className="photo-broken">Photo unavailable</span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.url}
                      alt={item.caption}
                      width={400}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBroken((prev) => ({ ...prev, [item.key]: true }))
                      }
                    />
                  )}
                  <span className="photo-kind">
                    {item.kind === "room" ? (room ?? "Room") : "Hotel"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="photo-credit">Photos: Nuitee</p>
      </div>
    </dialog>
  );
}
