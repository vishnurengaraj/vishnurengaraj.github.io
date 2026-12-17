<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import southBay from "../data/housing/housing.json";
import HousingPage from "./HousingPage.vue";
import { DEFAULT_AREA, areaFromQuery, loadRedmond } from "../housing/areas.js";

const route = useRoute();
const wanted = computed(() => areaFromQuery(route.query.area));
// The prerendered HTML is always South Bay. Switch after mount so hydration matches the server markup.
const area = ref(DEFAULT_AREA);
const redmond = shallowRef(null);
const failed = ref("");
let ready = false;

/** index.html hides a prerendered South Bay page while a Redmond deep link loads. */
function revealDeepLink() {
  if (typeof document !== "undefined") delete document.documentElement.dataset.housingArea;
}

async function apply() {
  const want = wanted.value;
  failed.value = "";
  if (want === "redmond" && !redmond.value) {
    try {
      redmond.value = await loadRedmond();
    } catch (error) {
      console.warn(error);
      if (wanted.value === want) failed.value = "Redmond listings didn’t load. Showing South Bay. Reload to try again.";
      area.value = DEFAULT_AREA;
      return;
    }
  }
  if (wanted.value !== want) return;
  area.value = want;
}

onMounted(async () => {
  ready = true;
  await apply();
  await nextTick();
  revealDeepLink();
});

onUnmounted(revealDeepLink);

watch(wanted, () => {
  if (ready) apply();
});

const data = computed(() => (area.value === "redmond" && redmond.value ? redmond.value : southBay));
const shownArea = computed(() => (data.value === southBay ? DEFAULT_AREA : area.value));
</script>

<template>
  <HousingPage :key="shownArea" :area-id="shownArea" :data="data" :notice="failed" />
</template>
