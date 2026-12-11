import type { ToolComponent } from "../types";
import catalog from "./catalog.json";
import { WorkshopWidget } from "./Widget";

export const workshopComponents: Record<string, ToolComponent> = Object.fromEntries(catalog.map((tool) => [
  tool.slug,
  function WorkshopTool() {
    return <WorkshopWidget slug={tool.slug} fields={tool.fields} result={tool.result}
      reward={tool.slug.includes("reward") || tool.slug === "passive-income-with-cs2police"} />;
  },
]));
