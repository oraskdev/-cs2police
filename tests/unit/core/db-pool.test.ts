import { describe, expect, it } from "vitest";
import { pooledUrl } from "@/lib/db";

describe("database pool cap", () => {
  it("adds a connection limit and pool timeout", () => {
    const u = new URL(pooledUrl("postgresql://u:p@host:5432/db?sslmode=require")!);
    expect(u.searchParams.get("connection_limit")).toBe("5");
    expect(u.searchParams.get("pool_timeout")).toBe("20");
    expect(u.searchParams.get("sslmode")).toBe("require");
  });
  it("keeps an explicit limit and passes through empty values", () => {
    expect(new URL(pooledUrl("postgresql://h/db?connection_limit=9")!).searchParams.get("connection_limit")).toBe("9");
    expect(pooledUrl(undefined)).toBeUndefined();
  });
});
