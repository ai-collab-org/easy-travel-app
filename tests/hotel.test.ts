import assert from "node:assert/strict";
import test from "node:test";
import {
  inBudget,
  isAllowedPhotoUrl,
  nearestOffers,
  normaliseRates,
  rankOffers,
  recommendOffer,
  dayRangeLabel,
  daysForHotel,
  groupOffersByPlace,
} from "../lib/hotel.ts";

const content = [
  {
    id: "h1",
    name: "Hotel One",
    address: "1 Main Street",
    stars: 4,
    rating: 8.5,
    main_photo: "https://static.cupid.travel/hotels/1.jpg",
  },
  {
    id: "h2",
    name: "Hotel Two",
    address: "2 Main Street",
    stars: 3,
    rating: 9,
    main_photo: "https://example.com/two.jpg",
  },
];

const rates = {
  data: [
    {
      hotelId: "h1",
      roomTypes: [
        {
          offerId: "offer-1",
          offerRetailRate: { amount: 200, currency: "USD" },
          rates: [
            {
              name: "Double Room",
              mappedRoomId: "r1",
              retailRate: {
                total: [{ amount: 100, currency: "USD" }],
                taxesAndFees: [
                  { description: "City tax", included: true, amount: 10, currency: "USD" },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      hotelId: "h2",
      roomTypes: [
        {
          offerId: "offer-2",
          offerRetailRate: { amount: 150, currency: "USD" },
          rates: [
            {
              name: "Single",
              mappedRoomId: "r2",
              retailRate: { total: [{ amount: 150, currency: "USD" }] },
            },
          ],
        },
      ],
    },
  ],
};

test("merges content, totals the offer and keeps the mapped room", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  assert.equal(offers.length, 2);
  const first = offers.find((o) => o.hotelId === "h1");
  assert.ok(first);
  assert.equal(first.total, 200);
  assert.equal(first.perNight, 100);
  assert.equal(first.roomId, "r1");
  assert.equal(first.photoUrl, "https://static.cupid.travel/hotels/1.jpg");
  assert.equal(first.currency, "USD");
  assert.equal(first.taxes[0].description, "City tax");
});

test("keeps a supplier photo from another public https host", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const second = offers.find((o) => o.hotelId === "h2");
  assert.ok(second);
  assert.equal(second.photoUrl, "https://example.com/two.jpg");
});

test("drops a hotel with no content rather than inventing one", () => {
  const offers = normaliseRates(
    { data: [{ hotelId: "missing", roomTypes: rates.data[0].roomTypes }] },
    content,
    2,
    "2026-12-01T10:00:00Z",
  );
  assert.equal(offers.length, 0);
});

test("leisure ranks the higher rating first", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const ranked = rankOffers(offers, "leisure");
  assert.equal(ranked[0].hotelId, "h2");
});

test("work ranks the higher star rating first", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const ranked = rankOffers(offers, "work");
  assert.equal(ranked[0].hotelId, "h1");
});

test("photo check rejects http, local and private hosts", () => {
  assert.equal(isAllowedPhotoUrl("https://static.cupid.travel/a.jpg"), true);
  assert.equal(isAllowedPhotoUrl("https://q-xx.bstatic.com/a.jpg"), true);
  assert.equal(isAllowedPhotoUrl("http://static.cupid.travel/a.jpg"), false);
  assert.equal(isAllowedPhotoUrl("https://localhost/a.jpg"), false);
  assert.equal(isAllowedPhotoUrl("https://192.168.1.1/a.jpg"), false);
  assert.equal(isAllowedPhotoUrl("https://printer.local/a.jpg"), false);
});


test("budget filtering is inclusive and unbounded when blank", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const first = offers.find((o) => o.hotelId === "h1")!;
  const second = offers.find((o) => o.hotelId === "h2")!;
  assert.equal(inBudget(first, { min: 100, max: 100 }), true);
  assert.equal(inBudget(first, { min: 101, max: null }), false);
  assert.equal(inBudget(first, { min: null, max: 99 }), false);
  assert.equal(inBudget(second, { min: null, max: null }), true);
  assert.deepEqual(
    nearestOffers(offers, { min: 1000, max: 2000 }, 3).map((o) => o.hotelId),
    ["h1", "h2"],
  );
});

test("recommendation uses rating per price, then rating, then total", () => {
  const offers = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  // h2 has 9.0 at 75/night, h1 has 8.5 at 100/night.
  assert.equal(recommendOffer(offers)?.hotelId, "h2");
  const noRatings = offers.map((o) => ({ ...o, rating: null }));
  assert.equal(recommendOffer(noRatings)?.hotelId, "h2");
  assert.equal(recommendOffer([]), null);
});

test("groupOffersByPlace keeps each searched place in its own segment", () => {
  const base = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const siliguriOne = { ...base[0], offerId: "s1", hotelId: "hs1", place: "Siliguri" };
  const siliguriTwo = { ...base[1], offerId: "s2", hotelId: "hs2", place: null };
  const gangtokOne = { ...base[0], offerId: "g1", hotelId: "hg1", place: "Gangtok" };
  const gangtokTwo = { ...base[1], offerId: "g2", hotelId: "hg2", place: "Gangtok" };
  const offers = [gangtokOne, siliguriOne, gangtokTwo, siliguriTwo];
  const days = [
    { date: "2026-12-20", hotelId: "s1" },
    { date: "2026-12-21", hotelId: "hs2" },
    { date: "2026-12-22", hotelId: "g1" },
    { date: "2026-12-24", hotelId: "hg2" },
  ];
  const groups = groupOffersByPlace(offers, days, [], "Siliguri");
  assert.deepEqual(
    groups.map((group) => group.place),
    ["Siliguri", "Gangtok"],
  );
  assert.deepEqual(
    groups[0].offers.map((offer) => offer.offerId),
    ["s1", "s2"],
  );
  assert.deepEqual(groups[0].days, [1, 2]);
  assert.deepEqual(
    groups[1].offers.map((offer) => offer.offerId),
    ["g1", "g2"],
  );
  assert.deepEqual(groups[1].days, [3, 4]);
});

test("groupOffersByPlace orders by destination then day segment, and reads place from selected stays", () => {
  const base = normaliseRates(rates, content, 2, "2026-12-01T10:00:00Z");
  const unknown = { ...base[0], offerId: "u1", hotelId: "hu1", place: null };
  const selected = { offerId: "u1", hotelId: "hu1", place: "Darjeeling" };
  const other = { ...base[1], offerId: "o1", hotelId: "ho1", place: "Kolkata" };
  const days = [{ date: "2026-12-20", hotelId: "hu1" }];
  const groups = groupOffersByPlace([unknown, other], days, [selected], "Siliguri");
  assert.deepEqual(
    groups.map((group) => group.place),
    ["Darjeeling", "Kolkata"],
  );
  assert.deepEqual(groups[0].days, [1]);
  assert.deepEqual(groups[1].days, []);
});

test("dayRangeLabel summarises single, contiguous and mixed day numbers", () => {
  assert.equal(dayRangeLabel([]), "");
  assert.equal(dayRangeLabel([2]), "Day 2");
  assert.equal(dayRangeLabel([1, 2]), "Days 1–2");
  assert.equal(dayRangeLabel([4, 2, 3, 2]), "Days 2–4");
  assert.equal(dayRangeLabel([1, 3, 5]), "Days 1, 3, 5");
});

test("daysForHotel matches both offerId and hotelId references", () => {
  const days = [
    { date: "2026-12-20", hotelId: "offer-1" },
    { date: "2026-12-21", hotelId: null },
    { date: "2026-12-22", hotelId: "h1" },
  ];
  assert.deepEqual(daysForHotel(days, { offerId: "offer-1", hotelId: "h1" }), [1, 3]);
  assert.deepEqual(daysForHotel(days, { offerId: "nope", hotelId: "nope" }), []);
});
