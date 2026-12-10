import { RegionalSchedule, regionMetadata } from "@/components/esports/RegionalSchedule";

export const revalidate = 300;
type Props = { params: Promise<{ country: string }> };
export async function generateMetadata({ params }: Props) {
  const p = await params;
  return regionMetadata("en", p.country);
}
export default async function Schedule({ params }: Props) {
  const p = await params;
  return <RegionalSchedule locale={"en"} country={p.country} />;
}
