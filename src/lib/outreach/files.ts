import { parse } from "papaparse";
import { strToU8, zipSync } from "fflate";
import {
  importContact,
  contactPage,
  deck,
  identity,
  type Contact,
  type Lead,
} from "./model";

export function importRows(
  text: string,
  category: Contact["category"],
  existing: Lead[],
) {
  const csv = parse<string[]>(text.trim(), {
    skipEmptyLines: "greedy",
    delimiter: text.split(/\r?\n/)[0].includes("\t") ? "\t" : ",",
  });
  if (csv.errors.length)
    throw new Error("Invalid CSV. Check the quotation marks.");
  const keys = csv.data[0]?.map((x) => x.trim().toLowerCase()) ?? [];
  const header =
    keys.includes("website") || keys.includes("source") || keys.includes("url");
  const columns = header
    ? keys
    : keys.length === 1
      ? ["website"]
      : ["name", "website", "email", "category"];
  const domains = new Set(existing.map(identity));
  const emails = new Set(
    existing.map((x) => x.email.toLowerCase()).filter(Boolean),
  );
  const rows: Contact[] = [];
  let skipped = 0;
  for (const [i, line] of csv.data.entries()) {
    if (!i && header) continue;
    const c = Object.fromEntries(
      columns.map((k, j) => [k, line[j]?.trim() ?? ""]),
    );
    const raw = c.website || c.source || c.url;
    const source = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
    const test = importContact.safeParse({
      name: c.name || raw,
      source,
      email: c.email ?? "",
      category: c.category || category,
      channel: "Unverified",
    });
    if (!test.success || !raw)
      throw new Error(
        "Check the website, category or email on row " + (i + 1) + ".",
      );
    const l = test.data;
    if (domains.has(identity(l)) || emails.has(l.email.toLowerCase())) {
      skipped++;
      continue;
    }
    domains.add(identity(l));
    if (l.email) emails.add(l.email.toLowerCase());
    rows.push(l);
  }
  if (rows.length > 250)
    throw new Error("Import up to 250 new sites at a time.");
  return { rows, skipped };
}
type Attachment = { filename: string; mime: string; data: Uint8Array };
function encode(bytes: Uint8Array) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(raw);
}
const wrapped = (b: Uint8Array) =>
  encode(b)
    .match(/.{1,76}/g)
    ?.join("\r\n") ?? "";
function subject(s: string) {
  const words: string[] = [];
  let part = "";
  for (const ch of s) {
    if (strToU8(part + ch).length > 42) {
      words.push(part);
      part = "";
    }
    part += ch;
  }
  return [...words, part]
    .map((w) => "=?UTF-8?B?" + encode(strToU8(w)) + "?=")
    .join("\r\n ");
}
export function eml(l: Lead, files: Attachment[]) {
  const boundary = "cs2police_" + crypto.randomUUID();
  return [
    "X-Unsent: 1",
    "To: " + l.email,
    "Subject: " + subject(l.subject),
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    "",
    "--" + boundary,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapped(strToU8(l.message.replace(/\r?\n/g, "\r\n"))),
    ...files.flatMap((f) => [
      "--" + boundary,
      "Content-Type: " + f.mime,
      'Content-Disposition: attachment; filename="' + f.filename + '"',
      "Content-Transfer-Encoding: base64",
      "",
      wrapped(f.data),
    ]),
    "--" + boundary + "--",
    "",
  ].join("\r\n");
}
function download(name: string, data: Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function exportDrafts(
  rows: Lead[],
  includeDeck: boolean,
  uploads: File[],
) {
  const files: Attachment[] = [];
  if (includeDeck) {
    const res = await fetch(deck);
    if (
      !res.ok ||
      !res.headers.get("content-type")?.includes("application/pdf")
    )
      throw new Error("PDF unavailable. Retry before exporting.");
    files.push({
      filename: deck.slice(1),
      mime: "application/pdf",
      data: new Uint8Array(await res.arrayBuffer()),
    });
  }
  if (uploads.length > 5 || uploads.reduce((s, f) => s + f.size, 0) > 5_000_000)
    throw new Error("Use up to 5 extra files totalling 5 MB.");
  for (const f of uploads) {
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    const mime = new Map([
      ["pdf", "application/pdf"],
      ["png", "image/png"],
      ["jpg", "image/jpeg"],
      ["jpeg", "image/jpeg"],
    ]).get(ext);
    if (!mime) throw new Error("Choose PDF, PNG or JPEG files.");
    files.push({
      filename:
        files.length + "-" + f.name.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(-90),
      mime,
      data: new Uint8Array(await f.arrayBuffer()),
    });
  }
  if (
    files.reduce((s, f) => s + f.data.length, 0) *
      (1 + rows.filter((l) => l.email).length) >
    25_000_000
  )
    throw new Error(
      "Select fewer sites or smaller attachments for this batch.",
    );
  const data: Record<string, Uint8Array> = {};
  for (const l of rows) {
    const path = l.category + "/" + identity(l);
    data[path + ".txt"] = strToU8(
      [l.name, contactPage(l), l.email, l.subject, "", l.message].join("\r\n"),
    );
    if (l.email) data[path + ".eml"] = strToU8(eml(l, files));
  }
  if (rows.length === 1 && rows[0].email)
    return download(
      identity(rows[0]) + ".eml",
      data[rows[0].category + "/" + identity(rows[0]) + ".eml"],
      "message/rfc822",
    );
  for (const f of files) data["Attachments/" + f.filename] = f.data;
  download(
    "CS2Police-outreach.zip",
    zipSync(data, { level: 0 }),
    "application/zip",
  );
}
