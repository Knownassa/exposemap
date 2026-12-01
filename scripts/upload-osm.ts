import { readFile } from "node:fs/promises";

import { PutObjectCommand } from "@aws-sdk/client-s3";

import { osmStorage } from "../src/backend/osm-storage";
import { OSM_EXPORT_BUCKET, OSM_EXPORT_KEY } from "../src/domain/osm-export";

if (!process.env.AWS_ENDPOINT_URL_S3 || !process.env.NEON_BRANCH_ID) {
  throw new Error("Load a Neon branch's storage environment before uploading.");
}

const body = await readFile(new URL("../db/seed/places-bloomsbury.json", import.meta.url));
try {
  await osmStorage.send(
    new PutObjectCommand({
      Bucket: OSM_EXPORT_BUCKET,
      Key: OSM_EXPORT_KEY,
      Body: body,
      ContentType: "application/json",
    }),
  );
  console.log(`Uploaded the attributed OSM extract (${body.length} bytes).`);
} finally {
  osmStorage.destroy();
}
