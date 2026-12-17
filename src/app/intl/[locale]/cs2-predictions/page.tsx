import { PredictionHub, predictionMeta } from "@/components/predictions/Hub";
import { requirePage } from "@/i18n/route";
import { HUB } from "@/lib/predictions/plan";

type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props) {
  return predictionMeta(requirePage((await params).locale, HUB));
}
export default async function Predictions({ params }: Props) {
  return <PredictionHub locale={requirePage((await params).locale, HUB)} />;
}
