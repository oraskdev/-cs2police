/** Keep the old report assistant usable without advertising its noindex alias. */
export function toolPath(slug: string) {
  return slug === "report-cs2-player" ? "/report-now" : `/${slug}`;
}
