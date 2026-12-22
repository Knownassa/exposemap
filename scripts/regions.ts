export interface RegionConfig {
  name: string;
  bbox: { west: number; south: number; east: number; north: number };
  output: string;
  localityDefault: string;
  countryCode: string;
  osmLocalityFallback: string;
}

export const REGIONS: Record<string, RegionConfig> = {
  bloomsbury: {
    name: "bloomsbury",
    bbox: { west: -0.132, south: 51.516, east: -0.124, north: 51.521 },
    output: "db/seed/places-bloomsbury.json",
    localityDefault: "Bloomsbury, London",
    countryCode: "GB",
    osmLocalityFallback: "Bloomsbury, London",
  },
  dhaka: {
    name: "dhaka",
    bbox: { west: 90.395, south: 23.733, east: 90.405, north: 23.74 },
    output: "db/seed/places-dhaka.json",
    localityDefault: "Dhaka",
    countryCode: "BD",
    osmLocalityFallback: "Dhaka",
  },
};

export function getRegion(name: string): RegionConfig {
  const region = REGIONS[name];
  if (!region)
    throw new Error(`Unknown region: ${name}. Available: ${Object.keys(REGIONS).join(", ")}`);
  return region;
}
