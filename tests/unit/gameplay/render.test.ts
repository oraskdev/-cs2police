import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BuyRoundPlanner from "@/tools/gameplay/BuyRoundPlanner";
import DemoBookmarks from "@/tools/gameplay/DemoBookmarks";
import DemoMetadataParser from "@/tools/gameplay/DemoMetadataParser";
import EconomyCalculator from "@/tools/gameplay/EconomyCalculator";
import ErrorCodeFinder from "@/tools/gameplay/ErrorCodeFinder";
import FloatCalculator from "@/tools/gameplay/FloatCalculator";
import GameplayReview from "@/tools/gameplay/GameplayReview";
import RoundTimers from "@/tools/gameplay/RoundTimers";

/** Server-render smoke test: every tool renders its initial state without throwing and labels its inputs. */
const TOOLS: [string, ComponentType, RegExp[]][] = [
  ["EconomyCalculator", EconomyCalculator, [/Next: round <!-- -->1|Next: round 1/, /\$1,900/, /Kill rewards/]],
  ["BuyRoundPlanner", BuyRoundPlanner, [/Player <!-- -->5|Player 5/, /AK-47/, /Team summary/]],
  ["RoundTimers", RoundTimers, [/role="progressbar"/, /C4 timer/, /Can I still defuse/]],
  ["FloatCalculator", FloatCalculator, [/Factory New/, /Trade Up Contract output float/, /role="img"/]],
  ["ErrorCodeFinder", ErrorCodeFinder, [/VAC was unable to verify your game session\./, /role="status"/]],
  ["DemoMetadataParser", DemoMetadataParser, [/never leaves this device/, /type="file"/]],
  ["DemoBookmarks", DemoBookmarks, [/demo_gototick/, /Add bookmark/]],
  ["GameplayReview", GameplayReview, [/Self-assessment/, /Crosshair placement/, /type="range"/]],
];

describe("gameplay tool components", () => {
  for (const [name, Component, expected] of TOOLS) {
    it(`${name} renders`, () => {
      const html = renderToString(createElement(Component));
      for (const re of expected) expect(html, String(re)).toMatch(re);
      expect(html).not.toMatch(/<h1/);
      // every visible form control has an id that a <label for> points at, or an aria-label
      const ids = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
      for (const tag of ids) {
        const id = /\bid="([^"]+)"/.exec(tag)?.[1];
        const labelled = /aria-label=/.test(tag) || (id !== undefined && html.includes(`for="${id}"`));
        expect(labelled, tag).toBe(true);
      }
    });
  }
});
