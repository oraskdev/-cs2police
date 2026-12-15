import { calculate, type WorkshopField } from "./logic";
import notes from "./notes.json";

const format = (v: string | number) => typeof v === "number" ? String(Number(v.toFixed(6))) : v;
type Spec = { method: string; slug: string; fields: WorkshopField[]; result: string };

export function workedExamples(tool: Spec) {
  const { fields, result, slug } = tool;
  const baseline = fields.map((f) => f.initial);
  const original = calculate(slug, fields, baseline.map(String));
  if (original === null) throw Error("Invalid example for " + slug);
  const sections = [{
    heading: "How to interpret the result",
    body: [(notes as Record<string, string>)[slug]],
  }];
  sections.push({
    heading: "Input limits",
    body: fields.map((f) => "For “" + f.label + "”, enter " + (f.integer ? "a whole number" : "a number") +
      (f.max == null ? " of at least " + f.min : " between " + f.min + " and " + f.max) + "."),
  });
  const examples = [{
    title: "Starting values",
    body: fields.map((f) => f.label + " = " + f.initial).join(", ") + ". " + result + " = " + format(original) + ".",
  }];
  // Exercise the same cross-field validation and rounding as the interactive widget.
  const variations = fields.map((f, index) => {
    const step = f.integer ? 1 : 0.01;
    const offsets = [0.25, -0.25, 0.5, -0.5, 1, -0.75, 0.05, -0.05, 0.02, -0.02];
    const seen = new Set([original]);
    return offsets.flatMap((fraction) => {
      const shift = Math.sign(fraction) * Math.max(step, Math.round(Math.abs(fraction * f.initial) / step) * step);
      const next = Number((f.initial + shift).toFixed(6));
      const values = [...baseline];
      values[index] = next;
      const answer = calculate(slug, fields, values.map(String));
      if (answer === null || seen.has(answer) || format(answer) === format(original)) return [];
      seen.add(answer);
      const delta = typeof answer === "number" && typeof original === "number" ? answer - original : null;
      const change = delta === null ? "" : " That is " + format(Math.abs(delta)) + (delta > 0 ? " above" : " below") + " the starting result of " + format(original) + ".";
      return [{
        title: f.label + " = " + next,
        body: "Change “" + f.label + "” from " + f.initial + " to " + next +
          (fields.length > 1 ? " and leave the other inputs at their starting values" : "") +
          ". The new output for “" + result + "” is " + format(answer) + "." + change,
      }];
    });
  });
  for (let round = 0; round < 3 && examples.length < 4; round++) {
    for (const choices of variations) {
      if (choices[round] && examples.length < 4) examples.push(choices[round]);
    }
  }
  sections.push({
    heading: "Reproducing the examples",
    body: ["Restore the starting inputs before each comparison. The examples below change one field at a time, so you can trace the difference to a single value."],
  });
  return { sections, examples, howTo: [
    "Start with “" + fields[0].label + "” and replace the example " + fields[0].initial + " with your own value. Check the remaining inputs against your measurements.",
    tool.method,
  ] };
}
