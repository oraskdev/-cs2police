import { ReportFlow } from "@/components/ReportFlow";
import { REPORT_EN } from "@/i18n/sources/home";
import words from "@/i18n/reporting.json";

export default function ReportAssistant() {
  return <ReportFlow c={REPORT_EN} w={words.en} offer={null} />;
}
