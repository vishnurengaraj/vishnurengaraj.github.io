import test from "node:test";
import assert from "node:assert/strict";
import { areaFromQuery, areaHref, areaQuery, formatTrail, redmondCriteria, redmondView, rushFactor, sourceHost } from "../../src/housing/areas.js";

test("area query parsing defaults to South Bay", () => {
  assert.equal(areaFromQuery(undefined), "southbay");
  assert.equal(areaFromQuery("redmond"), "redmond");
  assert.equal(areaFromQuery(["redmond"]), "redmond");
  assert.equal(areaFromQuery("REDMOND"), "southbay");
  assert.deepEqual(areaQuery("southbay"), {});
  assert.deepEqual(areaQuery("redmond"), { area: "redmond" });
  assert.equal(areaHref("southbay"), "/housing");
  assert.equal(areaHref("redmond"), "/housing?area=redmond");
});

test("Redmond copy helpers", () => {
  assert.equal(formatTrail("PSE Trail (trail)"), "PSE Trail");
  assert.equal(formatTrail("Brookhaven Park"), "Brookhaven Park");
  assert.equal(formatTrail("Bear Creek (nature reserve)"), "Bear Creek, nature reserve");
  assert.equal(rushFactor({ commute: "rush = OSRM free-flow x 1.4" }), 1.4);
  assert.equal(sourceHost("https://seattle.craigslist.org/x"), "Craigslist");
  assert.equal(sourceHost("https://www.zillow.com/x"), "Zillow");
  const lines = redmondCriteria({
    beds_min: 1,
    baths_min: 1,
    pets: "cats must be allowed",
    parking: "parking for 1 car (no motorcycle)",
    commute: "about 25 minutes or less at rush hour",
    city: "downtown Seattle reachable in about 40 minutes or less",
    nature: "near trails",
    budget_usd: 2500,
    max_listing_age_days: 14,
  });
  assert.deepEqual(lines, [
    "1 bed / 1 bath",
    "Cats allowed",
    "Parking for 1 car",
    "About 25 min to SpaceX at rush hour",
    "Seattle within 40 min",
    "Near trails",
    "$2,500/month",
    "Listed in the last 14 days",
  ]);
  const view = redmondView({ facility: { name: "SpaceX Redmond", address: "22630 NE Marketplace Dr" } });
  const l = { lat: 47.6, lng: -122.1, city: "Kirkland", drive_min_to_spacex: 16, drive_min_to_spacex_rush: 23, drive_km_to_spacex: 12.04, nearest_trail_or_park: "PSE Trail (trail)" };
  assert.equal(view.spacexLine(l), "16 min (23 min rush hour) · 12 km");
  assert.match(view.spacexHref(l), /destination=SpaceX\+Redmond%2C\+22630/);
  assert.match(view.trailHref(l), /destination=PSE\+Trail%2C\+Kirkland%2C\+WA/);
  assert.equal(view.spacexHref({ ...l, lat: null, lng: null }), "");
});
