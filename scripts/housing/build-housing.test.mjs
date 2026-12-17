import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import {
  criteriaSummary,
  daysOnMarket,
  factBadge,
  filterListings,
  formatListedAgo,
  formatRent,
  formatType,
  formatUpdatedAt,
  typeFilterOptions,
  freshnessColor,
  honorableMentions,
  sortListings,
  driveMapsUrl,
  stepAria,
  stepLabel,
  walkMapsUrl,
  descriptionParagraphs,
  listingDescription,
  listingNotes,
} from "../../src/housing/format.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = path.join(ROOT, "scripts/build-housing.mjs");
const FIXTURE = path.join(ROOT, "qa/housing.fixture.json");

function build(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", cwd: ROOT });
}

test("factBadge maps unknown and unverified to Unverified", () => {
  assert.deepEqual(factBadge("unknown"), { kind: "unverified", label: "Unverified" });
  assert.deepEqual(factBadge("unverified"), { kind: "unverified", label: "Unverified" });
  assert.deepEqual(factBadge(null), { kind: "unverified", label: "Unverified" });
  assert.deepEqual(factBadge(true), { kind: "yes", label: "Yes" });
  assert.deepEqual(factBadge(false), { kind: "no", label: "No" });
  assert.equal(factBadge("Patio").kind, "text");
});

test("format helpers", () => {
  assert.equal(formatRent(4500), "$4,500");
  assert.equal(formatType("SINGLE_FAMILY"), "House");
  assert.equal(formatType("DUPLEX"), "Duplex");
  assert.equal(formatType("MULTI_FAMILY"), "Multi-family");
  assert.equal(formatType("APARTMENT BUILDING"), "Apartment building");
  assert.equal(formatType("CONDO"), "Condo");
  assert.equal(formatType("SOME_OTHER"), "Some Other");
  assert.equal(formatUpdatedAt("2026-11-21T21:42-08:00"), "Nov 21, 2026, 9:42 PM PT");
  assert.ok(criteriaSummary({ beds_min: 2, baths_min: 2, budget_usd: 4500 }).includes("$4,500/month"));
});

test("rejected, stale, and off-market listings are hidden until the toggle is on", () => {
  const list = [
    { id: "a", rank: 1, score: 90, rent_usd: 4000, walk_min_to_beach: 6, status: "new" },
    { id: "b", rank: 2, score: 20, rent_usd: 3000, walk_min_to_beach: 10, status: "rejected" },
    { id: "c", rank: 3, score: 80, rent_usd: 5000, walk_min_to_beach: 25, status: "new" },
    { id: "d", rank: null, score: 70, rent_usd: 3200, walk_min_to_beach: 12, status: "stale" },
    { id: "e", rank: null, score: 91, rent_usd: 5950, walk_min_to_beach: 5, status: "off_market" },
  ];
  const hidden = filterListings(list, { showHidden: false });
  assert.deepEqual(hidden.map((l) => l.id), ["a", "c"]);
  const shown = filterListings(list, { showHidden: true });
  assert.deepEqual(shown.map((l) => l.id), ["a", "b", "c", "d", "e"]);
  const priced = filterListings(list, { maxRent: 4500, showHidden: false });
  assert.deepEqual(priced.map((l) => l.id), ["a"]);
  const walked = filterListings(list, { maxWalk: 20, showHidden: false });
  assert.deepEqual(walked.map((l) => l.id), ["a"]);
  const byRank = sortListings(list, "rank");
  assert.equal(byRank.at(-1).id, "d");
  const byRent = sortListings(list, "rent");
  assert.equal(byRent.at(-1).rank, null);
  assert.deepEqual(byRent.filter((l) => l.rank != null).map((l) => l.id), ["b", "a", "c"]);
});

test("type filter options list only present types in a stable order", () => {
  const opts = typeFilterOptions([
    { type: "CONDO" },
    { type: "APARTMENT" },
    { type: "SINGLE_FAMILY" },
    { type: "CONDO" },
    { type: "MULTI_FAMILY" },
  ]);
  assert.deepEqual(
    opts.map((o) => [o.id, o.label]),
    [
      ["SINGLE_FAMILY", "House"],
      ["CONDO", "Condo"],
      ["APARTMENT", "Apartment"],
      ["MULTI_FAMILY", "Multi-family"],
    ],
  );
});

test("filterListings can restrict by home type, including an empty selection", () => {
  const list = [
    { id: "a", rank: 1, score: 90, rent_usd: 4000, walk_min_to_beach: 6, status: "new", type: "CONDO" },
    { id: "b", rank: 2, score: 80, rent_usd: 3000, walk_min_to_beach: 10, status: "new", type: "APARTMENT" },
    { id: "c", rank: null, score: 20, rent_usd: 2800, walk_min_to_beach: 12, status: "rejected", type: "APARTMENT" },
  ];
  assert.deepEqual(
    filterListings(list, { types: ["CONDO"], showHidden: false }).map((l) => l.id),
    ["a"],
  );
  assert.deepEqual(
    filterListings(list, { types: ["APARTMENT"], showHidden: false }).map((l) => l.id),
    ["b"],
  );
  assert.deepEqual(
    filterListings(list, { types: ["APARTMENT"], showHidden: true }).map((l) => l.id),
    ["b", "c"],
  );
  assert.deepEqual(filterListings(list, { types: [], showHidden: true }).map((l) => l.id), []);
  assert.deepEqual(
    filterListings(list, { showHidden: false }).map((l) => l.id),
    ["a", "b"],
  );
});

test("days on market uses listed_date vs today, then days_on_market", () => {
  assert.equal(daysOnMarket({ listed_date: "2026-11-21" }, "2026-11-21"), 0);
  assert.equal(daysOnMarket({ listed_date: "2026-11-20" }, "2026-11-21"), 1);
  assert.equal(daysOnMarket({ listed_date: "2026-11-07" }, "2026-11-21"), 14);
  assert.equal(daysOnMarket({ days_on_market: 9 }, "2026-11-21"), 9);
  assert.equal(formatListedAgo(0), "Listed today");
  assert.equal(formatListedAgo(1), "Listed 1 day ago");
  assert.equal(formatListedAgo(14), "Listed 14 days ago");
});

test("freshness color is green at 0-1 days and red at 14", () => {
  const fresh0 = freshnessColor(0);
  const fresh1 = freshnessColor(1);
  const mid = freshnessColor(7);
  const stale = freshnessColor(14);
  assert.equal(fresh0, fresh1);
  assert.equal(fresh0, "#1b7a3c");
  assert.equal(stale, "#b3261e");
  assert.notEqual(mid, fresh0);
  assert.notEqual(mid, stale);
  assert.equal(freshnessColor(null), null);
});

test("honorable mentions include rejected and stale listings", () => {
  const list = [
    { id: "a", rank: 1, score: 90, status: "new", honorable_mention: false },
    { id: "b", rank: 13, score: 76, status: "new", honorable_mention: true, honorable_mention_reason: "over budget house" },
    { id: "c", rank: null, score: 33, status: "rejected", honorable_mention: true, honorable_mention_reason: "no pets, good garage" },
    { id: "d", rank: null, score: 15, status: "rejected", honorable_mention: false },
  ];
  const mentions = honorableMentions(list);
  assert.deepEqual(mentions.map((l) => l.id), ["b", "c"]);
  assert.equal(filterListings(list, { showHidden: false }).length, 2);
});

test("build from the sample fixture writes listings and landmarks", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "housing-"));
  const out = path.join(dir, "housing.json");
  const result = build(["--in", FIXTURE, "--out", out]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr + result.stdout, /SAMPLE FIXTURE|fixture/i);
  const data = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(data.source, "fixture");
  assert.equal(data.listings.length, 5);
  assert.equal(data.listings.filter((l) => l.status === "rejected").length, 1);
  assert.equal(data.listings.filter((l) => l.status === "stale").length, 1);
  assert.ok(data.listings.some((l) => l.rank == null && l.status === "new"));
  assert.ok(data.listings[0].score > 100);
  assert.equal(data.listings[0].listed_date, "2026-11-21");
  assert.ok(data.scoring_notes);
  assert.equal(data.criteria.max_listing_age_days, 14);
  assert.equal(data.listings.filter((l) => l.honorable_mention).length, 2);
  assert.ok(data.listings[0].score_breakdown);
  assert.ok(data.listings[0].nearest_beach_access);
  assert.ok(data.listings[0].walk_km_to_beach != null);
  assert.equal(data.listings[1].zpid, null);
  assert.equal(data.listings[1].cats_ok, "unknown");
  assert.ok(data.landmarks.beach.lat);
  assert.ok(data.landmarks.spacex.lat);
  assert.equal(data.landmarks.spacex.address, "1 Rocket Rd, Hawthorne, CA 90250");
});

test("build skips a listing that is missing required fields and reports it", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "housing-"));
  const src = path.join(dir, "shortlist.json");
  const out = path.join(dir, "housing.json");
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  fixture.listings = [fixture.listings[0], { rank: 9, address: "nowhere" }];
  writeFileSync(src, JSON.stringify(fixture));
  const result = build(["--in", src, "--out", out]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /missing required field/);
  const data = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(data.listings.length, 1);
});

test("Google Maps links use walking to the beach and driving to SpaceX", () => {
  const listing = { lat: 33.9, lng: -118.4, nearest_beach_access: "Manhattan Beach 23rd St / The Strand" };
  const walk = walkMapsUrl(listing, { lat: 33.88415, lng: -118.41175 });
  assert.match(walk, /^https:\/\/www\.google\.com\/maps\/dir\/\?/);
  assert.match(walk, /travelmode=walking/);
  assert.match(walk, /origin=33\.9%2C-118\.4|origin=33\.9,-118\.4/);
  assert.match(walk, /23rd/);
  const fallback = walkMapsUrl({ lat: 33.9, lng: -118.4, nearest_beach_access: "" }, { lat: 33.88415, lng: -118.41175 });
  assert.match(fallback, /33\.88415/);
  const drive = driveMapsUrl(listing);
  assert.match(drive, /travelmode=driving/);
  assert.match(drive, /SpaceX/);
  assert.match(drive, /Rocket/);
});

test("prev/next labels use rank or a short mention tag", () => {
  assert.equal(stepLabel({ rank: 3, address: "100 Main St", city: "Hermosa Beach" }, "prev"), "← #3");
  assert.equal(stepLabel({ rank: 5, address: "200 Main St", city: "Hermosa Beach" }, "next"), "#5 →");
  assert.equal(stepLabel({ rank: null, honorable_mention: true, address: "9 Pine", city: "Redondo Beach" }, "prev"), "← HM");
  assert.equal(stepLabel({ rank: null, honorable_mention: false, address: "9 Pine", city: "Redondo Beach" }, "next"), "— →");
  assert.match(stepAria({ rank: 3, address: "100 Main St", city: "Hermosa Beach" }, "prev"), /100 Main St/);
});

test("build converts listing photos into webp under the media dir", (t) => {
  const photo = "/workspace/house-hunt/photos/20421474/1.jpg";
  if (!existsSync(photo)) {
    t.skip("real shortlist photos are not on this machine");
    return;
  }
  const dir = mkdtempSync(path.join(tmpdir(), "housing-"));
  const src = path.join(dir, "shortlist.json");
  const out = path.join(dir, "housing.json");
  const media = path.join(dir, "media");
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  fixture.listings = [
    {
      ...fixture.listings[0],
      photos: ["photos/20421474/1.jpg"],
      photo_source_url: "https://example.com/a.jpg",
      photo_source_urls: ["https://example.com/a.jpg"],
    },
  ];
  writeFileSync(src, JSON.stringify(fixture));
  const result = build(["--in", src, "--out", out, "--media", media]);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(data.listings[0].photos.length, 1);
  assert.equal(data.listings[0].photos[0].src, "/media/housing/20421474/1.webp");
  assert.equal(data.listings[0].photos[0].thumb, "/media/housing/20421474/1.thumb.webp");
  assert.ok(!data.listings[0].source_path);
  assert.ok(existsSync(path.join(media, "20421474", "1.webp")));
  assert.ok(existsSync(path.join(media, "20421474", "1.thumb.webp")));
});

test("listing notes and description helpers skip missing or blank fields", () => {
  assert.equal(listingNotes({}), "");
  assert.equal(listingNotes({ description_notes: null }), "");
  assert.equal(listingNotes({ description_notes: "  " }), "");
  assert.equal(listingNotes({ description_notes: " Short summary. " }), "Short summary.");
  assert.equal(listingDescription({}), "");
  assert.equal(listingDescription({ description: null }), "");
  assert.equal(listingDescription({ description: "  Full text.  " }), "Full text.");
});

test("descriptionParagraphs keeps paragraph breaks as plain text", () => {
  assert.deepEqual(descriptionParagraphs(""), []);
  assert.deepEqual(descriptionParagraphs(null), []);
  assert.deepEqual(descriptionParagraphs("One line"), [["One line"]]);
  assert.deepEqual(descriptionParagraphs("First paragraph.\n\nSecond paragraph."), [
    ["First paragraph."],
    ["Second paragraph."],
  ]);
  assert.deepEqual(descriptionParagraphs("Line one\nLine two\n\nNext para"), [
    ["Line one", "Line two"],
    ["Next para"],
  ]);
  const paras = descriptionParagraphs("Safe <b>bold</b> & <img src=x onerror=alert(1)>");
  assert.deepEqual(paras, [["Safe <b>bold</b> & <img src=x onerror=alert(1)>"]]);
  assert.equal(paras.flat().join(""), "Safe <b>bold</b> & <img src=x onerror=alert(1)>");
});

test("build keeps description and description_notes, including when missing", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "housing-"));
  const src = path.join(dir, "shortlist.json");
  const out = path.join(dir, "housing.json");
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  const [first, second, ...rest] = fixture.listings;
  fixture.listings = [
    {
      ...first,
      description: "Bright unit.\n\nOwner pays utilities.",
      description_notes: "One garage space. Small pets only.",
    },
    { ...second },
    ...rest,
  ];
  delete fixture.listings[1].description;
  delete fixture.listings[1].description_notes;
  writeFileSync(src, JSON.stringify(fixture));
  const result = build(["--in", src, "--out", out, "--media", dir]);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(data.listings[0].description, "Bright unit.\n\nOwner pays utilities.");
  assert.equal(data.listings[0].description_notes, "One garage space. Small pets only.");
  assert.equal(data.listings[1].description, "");
  assert.equal(data.listings[1].description_notes, "");
});

test("--area redmond writes its own JSON, keeps list-only hidden rows, and maps the facility", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "housing-redmond-"));
  const input = path.join(dir, "shortlist.json");
  const out = path.join(dir, "redmond.json");
  const base = {
    score: 90,
    city: "Kirkland",
    rent_usd: 2400,
    beds: 1,
    type: "ADU",
    first_seen: "2026-12-16",
  };
  writeFileSync(
    input,
    JSON.stringify({
      updated_at: "2026-12-16T22:21-08:00",
      facility: { name: "SpaceX Redmond", address: "22630 NE Marketplace Dr, Redmond, WA 98053", lat: 47.69546, lng: -122.03782 },
      criteria: { budget_usd: 2500, commute: "about 25 minutes or less at rush hour (rush = OSRM free-flow x 1.4)" },
      sources: { zillow: "1 result" },
      listings: [
        { ...base, zpid: "1", rank: 1, address: "1 A St", lat: 47.68, lng: -122.16, url: "https://www.zillow.com/homedetails/1_zpid/", status: "new", drive_min_to_spacex_rush: 23, walk_min_to_trail: 13, nearest_trail_or_park: "PSE Trail (trail)" },
        { ...base, address: "2 B St", lat: 47.7, lng: -122.2, url: "https://seattle.craigslist.org/est/apa/d/x/1.html", status: "new", rank: 2 },
        { ...base, zpid: "3", address: "(Undisclosed Address)", lat: null, lng: null, url: "https://www.zillow.com/homedetails/3_zpid/", status: "rejected" },
        { ...base, zpid: "4", address: "4 C St", lat: null, lng: null, url: "https://www.zillow.com/homedetails/4_zpid/", status: "new", rank: 3 },
      ],
    }),
  );
  const res = build(["--area", "redmond", "--in", input, "--out", out, "--media", path.join(dir, "media")]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(data.area, "redmond");
  assert.deepEqual(data.landmarks.spacex, {
    id: "spacex",
    label: "SpaceX Redmond",
    address: "22630 NE Marketplace Dr, Redmond, WA 98053",
    lat: 47.69546,
    lng: -122.03782,
  });
  assert.equal(data.landmarks.beach, undefined);
  assert.deepEqual(
    data.listings.map((l) => l.address),
    ["1 A St", "2 B St", "(Undisclosed Address)"],
    "open rows need coordinates; hidden rows may be list-only",
  );
  assert.equal(data.listings[2].lat, null);
  assert.equal(data.listings[0].walk_min_to_trail, 13);
  assert.doesNotMatch(res.stderr, /craigslist.*not a/i);
});

test("--area redmond with no shortlist writes nothing", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "housing-redmond-missing-"));
  const out = path.join(dir, "redmond.json");
  const res = build(["--area", "redmond", "--in", path.join(dir, "nope.json"), "--out", out]);
  assert.notEqual(res.status, 0);
  assert.equal(existsSync(out), false);
});

test("Redmond sort keys and commute filter", () => {
  const rows = [
    { id: "a", rank: 1, score: 9, rent_usd: 1, status: "new", drive_min_to_spacex_rush: 29, drive_min_to_downtown_seattle: 20, walk_min_to_trail: 3 },
    { id: "b", rank: 2, score: 8, rent_usd: 1, status: "new", drive_min_to_spacex_rush: 12, drive_min_to_downtown_seattle: 35, walk_min_to_trail: 9 },
  ];
  assert.deepEqual(sortListings(rows, "commute").map((r) => r.id), ["b", "a"]);
  assert.deepEqual(sortListings(rows, "seattle").map((r) => r.id), ["a", "b"]);
  assert.deepEqual(sortListings(rows, "trail").map((r) => r.id), ["a", "b"]);
  assert.deepEqual(filterListings(rows, { maxWalk: 20, walkField: "drive_min_to_spacex_rush" }).map((r) => r.id), ["b"]);
});
