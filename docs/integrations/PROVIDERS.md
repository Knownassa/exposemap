# Geographic and organization providers

This document records research, not an enabled integration. The production path
currently searches ExposeMap's own PostGIS records.

- **Geoapify:** [Places documentation](https://apidocs.geoapify.com/docs/places/) and
  [terms](https://www.geoapify.com/terms-and-conditions/). The Places FAQ permits
  caching, storage and redistribution subject to attribution. The terms require
  OpenStreetMap attribution, plus Geoapify attribution on the free plan, and warn
  that excess usage can result in overage charges. The specific rights and billing
  limits of each other endpoint still need independent verification. No key or
  shared credit budget has been configured.
- **Overture:** [Places guide](https://docs.overturemaps.org/guides/places/).
  Places data carries CDLA Permissive 2.0 or Apache 2.0 depending on source. Its
  November 2026 schema uses `taxonomy` and `basic_category`; source-level
  attribution must be retained. Mixing with OSM may create ODbL obligations.
- **OSM:** existing Bloomsbury extract remains attributed to OpenStreetMap.
  Do not use public Nominatim for bulk or autocomplete or public Overpass for
  production map movement.
- **Wikidata / Tavily:** not implemented. Never use name-only identity matches;
  snippets are leads, not verified facts. No search credentials configured.
- **Basemap:** OpenFreeMap / MapLibre remains separate from place discovery and
  persistence. Keep attribution visible.

Do not enable unbounded API calls, use exact user location without consent, or store
external candidate data until source-specific terms and the canonical resolver have
been reviewed.
