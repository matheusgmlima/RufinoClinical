/** Order number as the store shows it: "#0001". Grows past four digits on its own. */
export function formatOrderNumber(number: number): string {
  return `#${String(number).padStart(4, "0")}`;
}
