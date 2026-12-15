import { calculate } from "./calculations";
import type { ExpansionSpec } from "./catalog";
import notes from "./notes.json";

const guidance: Record<string, string> = {
  prices: "Check when each quote was collected. A cached reference can lag behind a marketplace, especially after an update. A missing reference means this comparison has no observation for that exact item. Leave it unknown instead of entering a zero. Pattern, wear and attached cosmetics may also explain why two otherwise similar offers have different prices. Review those differences individually.",
  weapons: "The price comparison assumes a fresh purchase in the game. If a teammate already has the item or brings it into the next round, your group may spend fewer credits. Keep that distinction in mind when reviewing a scoreboard. A low equipment value at the end of a round cannot reconstruct the original purchases. Use the buy phase of a match recording for that.",
  routine: "The planner accepts ten to 180 minutes. It rounds one fifth of the time for warmup and another fifth for review, leaving the rest for drills. For example, thirty minutes gives six minutes to warm up, eighteen minutes for the selected focus and six minutes for notes. If you have less time, enter the new total and check the revised split before starting.",
  preview: "Look at the draft as a stranger would. Can someone identify which teammate you are without learning your full name or where you live? Initials can reveal more than intended if you use a real name in the first field. Replace it with a nickname and inspect the new initials before sharing a screenshot. Remember that other services may truncate longer names differently.",
  evidence: "Use a consistent clock for each note. A time on a video player can differ from the match clock, particularly if the video starts halfway through a round. Label the clock you used and give a second reference such as the score at the start of the round. Include the date and time zone when recording matches played near midnight.",
  demo: "If the reader reports an unsupported header, check the file extension and source first. A compressed archive, an incomplete download and a video export are different formats. Renaming any of them will not turn it into a demo. Extract the original demo or download the recording again from the match history before retrying. Keep the copy used for earlier notes.",
  records: "These entries are stored in the current browser. Check that your browser allows local storage before relying on the history. Private windows, clearing site data or switching devices can leave you with an empty list. Keep a separate copy of the original figures and check the dates before removing any row. On a shared computer, clear your own entries when finished.",
  browser: "Close unused tabs that are playing audio or video. Keep the tab in the foreground for the entire run. Discard a trial interrupted by a notification, a window switch or a loading screen. Repeat under the same conditions three times. Take the middle reading as your baseline and keep the high and low readings to judge normal variation.",
  network: "Write down whether you are using Ethernet, Wi-Fi or mobile data before starting. The test makes six requests to CS2Police. Record the successful count alongside latency. A median calculated from only a few successes can hide the severity of interruptions. Avoid comparing runs from different regions or devices until you have a repeatable baseline on one connection.",
  link: "If the address came from a message, keep the original message private. Keep the distinction between a syntactically valid address and a trusted request. Verify the destination through a source you already know. Never enter a password, recovery token, Steam Guard code or private trade URL in this form. A link check does not verify the identity of the person behind a message.",
  checklist: "Start with the least disruptive checks and leave any irreversible changes for last. Note the time, the steps you completed and what changed after each one. The check marks are local to the current session. If the issue persists, a short dated record will help support staff understand what you have already tried. Remove personal data before sharing that record.",
  date: "For an exact comparison, record the original time in UTC as well. Compare the calendar date and time zone with the original record. If somebody sent a screenshot, ask when and where the clock was read. Entering a date from a different time zone without checking it can move the result across midnight. Keep the original timestamp alongside the calculated result.",
};

export function explain(spec: ExpansionSpec) {
  const [note, example] = (notes as Record<string, string[]>)[spec.slug] ?? [];
  if (!note) return { sections: [] };
  const sections = [{ heading: "Choosing a useful comparison", body: [note] }];
  if (guidance[spec.mode]) sections.push({ heading: "Before you repeat the check", body: [guidance[spec.mode]] });
  if (example) return { sections, examples: [{ title: "A practical example", body: example }] };
  const fields = spec.fields ?? [];
  sections.push({
    heading: "Input ranges",
    body: fields.map((f) => "For “" + f.label + "”, use a value from " + f.min + " to " + f.max + " in steps of " + f.step + "."),
  });
  const baseline = fields.map((f) => f.initial);
  const describe = (values: number[]) => calculate(spec.slug, values).map(([k, v]) => k + " = " + v).join(", ");
  const examples = [{
    title: "Starting scenario",
    body: fields.map((f) => f.label + " = " + f.initial).join(", ") + ". " + describe(baseline) + ".",
  }];
  for (const [i, field] of fields.entries()) {
    for (const direction of [1, -1]) {
      const values = [...baseline];
      const step = Math.max(1, Math.round(field.initial / (4 * field.step))) * field.step;
      values[i] = Number((field.initial + step * direction).toFixed(6));
      if (values[i] < field.min || values[i] > field.max) continue;
      let output;
      try { output = describe(values); } catch { continue; } // Some inputs depend on another field.
      examples.push({
        title: "Change “" + field.label + "”",
        body: "Return to the starting scenario and change only “" + field.label + "” from " + field.initial + " to " + values[i] +
          ". With the remaining inputs unchanged, the calculator gives the following result. " + output + ".",
      });
      break;
    }
  }
  return { sections, examples };
}
