import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const dataComponents: Record<string, ToolComponent> = {
  "cs2-console-commands": dynamic(() => import("../data/CommandSearch")),
};
