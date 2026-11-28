const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function prettyDate(iso: string, long = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const month = long ? MONTHS[d.getUTCMonth()] : MONTHS[d.getUTCMonth()];
  return long
    ? `${WEEK[d.getUTCDay()]}, ${d.getUTCDate()} ${month} ${d.getUTCFullYear()}`
    : `${WEEK[d.getUTCDay()]} ${d.getUTCDate()} ${month}`;
}
