import { HttpError } from "@/lib/session";

// Never let an outdated form modify the current draw after a rollover.
export function selectedDraw(req: Request) {
  const draws = new URL(req.url).searchParams.getAll("draw");
  if (draws.length !== 1 || !draws[0] || draws[0].length > 120) {
    throw new HttpError(409, "Refresh the giveaway page and select a draw.");
  }
  return draws[0];
}
