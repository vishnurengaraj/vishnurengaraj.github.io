/** The two /housing searches. South Bay is the default; ?area=redmond picks Redmond. */
import { formatKm, formatMins, formatRent } from "./format.js";

export const DEFAULT_AREA = "southbay";
export const AREAS = [
  { id: "southbay", label: "South Bay" },
  { id: "redmond", label: "Redmond" },
];

export function areaFromQuery(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "redmond" ? "redmond" : DEFAULT_AREA;
}

/** Query for an area link. South Bay has no param so existing links stay canonical. */
export function areaQuery(id) {
  return id === DEFAULT_AREA ? {} : { area: id };
}

export function areaHref(id) {
  return id === DEFAULT_AREA ? "/housing" : `/housing?area=${encodeURIComponent(id)}`;
}

let redmondPromise = null;

/** Redmond data is a separate chunk so the South Bay page payload does not grow. */
export function loadRedmond() {
  if (!redmondPromise) {
    redmondPromise = import("../data/housing/redmond.json").then((mod) => mod.default || mod);
    redmondPromise.catch(() => {
      redmondPromise = null;
    });
  }
  return redmondPromise;
}

/** Set by the toggle so the remounted page can put focus back on it. */
export const areaFocus = { pending: false };

function firstNumber(text, re) {
  const match = String(text || "").match(re);
  return match ? Number(match[1]) : null;
}

function withRush(mins, rush, km) {
  const base = formatMins(mins);
  const rushText = rush != null ? ` (${formatMins(rush)} rush hour)` : "";
  const kmText = formatKm(km);
  return kmText ? `${base}${rushText} · ${kmText}` : `${base}${rushText}`;
}

function mapsDir(listing, destination, travelmode) {
  if (listing?.lat == null || listing?.lng == null || !destination) return "";
  const params = new URLSearchParams({
    api: "1",
    origin: `${listing.lat},${listing.lng}`,
    destination,
    travelmode,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** "PSE Trail (trail)" → { name: "PSE Trail", kind: "trail" }. */
export function trailParts(value) {
  const text = String(value || "").trim();
  if (!text) return { name: "", kind: "" };
  const match = text.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!match) return { name: text, kind: "" };
  return { name: match[1].trim(), kind: match[2].trim() };
}

export function formatTrail(value) {
  const { name, kind } = trailParts(value);
  if (!name) return "";
  if (!kind || name.toLowerCase().includes(kind.toLowerCase())) return name;
  return `${name}, ${kind}`;
}

export function redmondCriteria(criteria) {
  if (!criteria || typeof criteria !== "object") return [];
  const lines = [];
  const beds = criteria.beds_min != null ? `${criteria.beds_min} bed` : null;
  const baths = criteria.baths_min != null ? `${criteria.baths_min} bath` : null;
  const size = [beds, baths].filter(Boolean).join(" / ");
  if (size) lines.push(size);
  if (criteria.pets) lines.push(/cat/i.test(String(criteria.pets)) ? "Cats allowed" : String(criteria.pets));
  const cars = firstNumber(criteria.parking, /parking for (\d+) car/i);
  if (cars != null) lines.push(`Parking for ${cars} car${cars === 1 ? "" : "s"}`);
  const commute = firstNumber(criteria.commute, /(\d+)\s*minutes?/i);
  if (commute != null) lines.push(`About ${commute} min to SpaceX at rush hour`);
  const city = firstNumber(criteria.city, /(\d+)\s*minutes?/i);
  if (city != null) lines.push(`Seattle within ${city} min`);
  if (criteria.nature) lines.push("Near trails");
  if (criteria.budget_usd != null) lines.push(`${formatRent(criteria.budget_usd)}/month`);
  if (criteria.max_listing_age_days != null) lines.push(`Listed in the last ${criteria.max_listing_age_days} days`);
  return lines;
}

export function redmondPlaces(criteria) {
  const move = criteria?.move_in ? `Move-in ${criteria.move_in}` : "";
  const list = Array.isArray(criteria?.areas_considered) ? criteria.areas_considered : Array.isArray(criteria?.areas) ? criteria.areas : [];
  return [move, list.join(", ")].filter(Boolean).join(" · ");
}

/** Rush factor from "rush = OSRM free-flow x 1.4", if the shortlist states one. */
export function rushFactor(criteria) {
  const n = firstNumber(criteria?.commute, /x\s*([\d.]+)/i);
  return Number.isFinite(n) ? n : null;
}

export function sourceHost(url) {
  const host = String(url || "").toLowerCase();
  if (host.includes("craigslist.")) return "Craigslist";
  if (host.includes("redfin.")) return "Redfin";
  return "Zillow";
}

/** Redmond-only view helpers. South Bay keeps its original code paths in HousingPage. */
export function redmondView(data) {
  const facility = data?.facility || {};
  const facilityName = facility.name || data?.landmarks?.spacex?.label || "SpaceX Redmond";
  const facilityDest = [facilityName, facility.address].filter(Boolean).join(", ");
  return {
    facilityName,
    facilityAddress: facility.address || "",
    rushFactor: rushFactor(data?.criteria),
    spacexLine: (l) => withRush(l.drive_min_to_spacex, l.drive_min_to_spacex_rush, l.drive_km_to_spacex),
    seattleLine: (l) => withRush(l.drive_min_to_downtown_seattle, l.drive_min_to_downtown_seattle_rush, l.drive_km_to_downtown_seattle),
    trailLine: (l) => {
      const mins = formatMins(l.walk_min_to_trail);
      const km = formatKm(l.walk_km_to_trail);
      return km ? `${mins} · ${km}` : mins;
    },
    spacexHref: (l) => mapsDir(l, facilityDest, "driving"),
    seattleHref: (l) => mapsDir(l, "Downtown Seattle, WA", "driving"),
    trailHref: (l) => {
      const { name } = trailParts(l.nearest_trail_or_park);
      return mapsDir(l, name ? `${name}, ${l.city}, WA` : "", "walking");
    },
  };
}
