import { Link } from "@tanstack/react-router";
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ExposeMap home">
      <svg viewBox="0 0 32 36" fill="none" aria-hidden="true">
        <path
          d="M16 33S4 21 4 14a12 12 0 0 1 24 0c0 7-12 19-12 19Z"
          stroke="currentColor"
          strokeWidth="2.4"
        />
        <path d="M10 13a6 6 0 0 1 12 0M12 17a4 4 0 0 0 8 0" stroke="currentColor" strokeWidth="2" />
        <circle cx="16" cy="14" r="2" fill="currentColor" />
      </svg>
      <span>
        Expose<span className="text-primary">Map</span>
      </span>
    </Link>
  );
}
