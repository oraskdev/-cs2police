import { PredictionHub, predictionMeta } from "@/components/predictions/Hub";
export const dynamic = "force-dynamic";
export function generateMetadata() {
  return predictionMeta("en");
}
export default function Predictions() {
  return <PredictionHub locale="en" />;
}
