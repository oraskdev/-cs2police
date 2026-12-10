import { RegionalSchedule, regionMetadata } from "@/components/esports/RegionalSchedule";

export const revalidate = 300;
type Props = { params: Promise<{ country: string; locale: string }> };
export async function generateMetadata({ params }: Props) {
  const p = await params;
  return regionMetadata(p.locale, p.country);
}
export default async function Schedule({ params }: Props) {
  const p = await params;
  return <RegionalSchedule locale={p.locale} country={p.country} />;
}
