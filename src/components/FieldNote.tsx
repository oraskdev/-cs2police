import Link from "next/link";
import { fieldNotes } from "@/content/field-notes";
import { TimingComparison } from "./TimingComparison";

export function FieldNote({ path }: { path: string }) {
  const note = fieldNotes[path];
  if (!note) return null;
  return <section className="panel my-6 p-5" data-field-note={path}>
    <h2 className="!mt-0 text-xl font-bold">{note.title}</h2>
    <p className="mt-2 leading-relaxed text-mute">{note.text}</p>
    {note.timing && <TimingComparison />}
    <Link href={note.href} prefetch={false} className="mt-3 inline-block text-sm font-semibold text-blue-2 underline underline-offset-4">{note.label}</Link>
  </section>;
}
