const NAIROBI = "Africa/Nairobi";

export function formatNairobiDateTime(value: Date | string | null | undefined): string {
  if (!value) return "not set";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "not set";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: NAIROBI,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatNairobiDate(value: Date | string | null | undefined): string {
  if (!value) return "not set";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "not set";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: NAIROBI,
    dateStyle: "medium",
  }).format(date);
}
