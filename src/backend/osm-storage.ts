import { S3Client } from "@aws-sdk/client-s3";

export const osmStorage = new S3Client({ forcePathStyle: true });
