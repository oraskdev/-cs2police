import { workshopComponents } from "./workshop/components";
import type { ToolComponent } from "./types";
import { steamComponents } from "./groups/steam.components";
import { sensComponents } from "./groups/sens.components";
import { configComponents } from "./groups/config.components";
import { gameplayComponents } from "./groups/gameplay.components";
import { practiceComponents } from "./groups/practice.components";
import { dataComponents } from "./groups/data.components";
import { faceitComponents } from "./groups/faceit.components";
import { expansionComponents } from "./expansion/components";
import { researchComponents } from "./groups/research.components";
import { trainingComponents } from "./groups/training.components";

/** slug → lazily loaded interactive component (each tool ships as its own chunk). */
export const TOOL_COMPONENTS: Record<string, ToolComponent> = {
  ...steamComponents, ...sensComponents, ...configComponents, ...gameplayComponents, ...practiceComponents, ...dataComponents, ...faceitComponents, ...expansionComponents, ...researchComponents, ...trainingComponents, ...workshopComponents,
};
