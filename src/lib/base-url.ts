export function publicBaseUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  if (typeof process !== "undefined") {
    const configured = process.env["PUBLIC_BASE_URL"];
    if (configured) return configured;
  }
  return "http://localhost:8080";
}
