// @vitest-environment node
// Checks the adapter's table, column and RPC argument names against the real migrations.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createSupabaseBillingService,
  DB,
  BILLING_METHOD_NAMES,
  THERAPIST_NOTIFICATION_COLUMNS,
  THERAPIST_PACKAGE_COLUMNS,
  THERAPIST_SERVICE_COLUMNS,
  THERAPIST_SESSION_COLUMNS,
} from "../src/services/billingService";

const db = new PGlite();

beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to authenticated, anon;`);
  const files = readdirSync("supabase/migrations").filter((n) =>
    n.endsWith(".sql"),
  );
  for (const name of files.sort())
    await db.exec(
      readFileSync(`supabase/migrations/${name}`, "utf8").replace(
        "create extension if not exists pgcrypto;",
        "",
      ),
    );
}, 60000);
afterAll(async () => {
  await db.close();
});

const columnsOf = async (table: string) =>
  (
    await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema='public' and table_name=$1",
      [table],
    )
  ).rows.map((row) => row.column_name);

describe("adapter matches the database", () => {
  it("references only existing tables, views and functions", async () => {
    for (const table of Object.values(DB.tables))
      expect((await columnsOf(table)).length, table).toBeGreaterThan(0);
    for (const name of Object.values(DB.rpc)) {
      const { rows } = await db.query(
        "select 1 from pg_proc where proname=$1",
        [name],
      );
      expect(rows.length, name).toBeGreaterThan(0);
    }
  });

  it.each([
    [DB.tables.therapistSessions, THERAPIST_SESSION_COLUMNS],
    [DB.tables.therapistPackages, THERAPIST_PACKAGE_COLUMNS],
    [DB.tables.therapistServices, THERAPIST_SERVICE_COLUMNS],
    [DB.tables.notifications, THERAPIST_NOTIFICATION_COLUMNS],
  ])("selects existing columns from %s", async (table, wanted) => {
    expect(await columnsOf(table)).toEqual(expect.arrayContaining([...wanted]));
  });

  it("sends argument names that every RPC accepts", async () => {
    const calls: { name: string; args: string[] }[] = [];
    const client = createClient("https://test.supabase.co", "public-test-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const rpc = String(input).match(/rpc\/(\w+)/)?.[1];
          if (rpc)
            calls.push({
              name: rpc,
              args: Object.keys(JSON.parse(String(init?.body ?? "{}"))),
            });
          return new Response("null", {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    });
    const service = createSupabaseBillingService(client);
    // Every input field gets a value, so no argument disappears from the JSON body.
    const sample = {
      ...Object.fromEntries(
        "id code name category billing_unit rate package_id client_id therapist_id service_type_id schedule_id session_id service_date duration_minutes quota start_month stopped_on expected_updated_at new_date attendance_code received_on amount method referenced_month target_type target_id amount_delta reason"
          .split(" ")
          .map((field) => [field, "x"]),
      ),
      dates: [],
      allocations: [],
    };
    for (const method of BILLING_METHOD_NAMES) {
      const call = service[method] as (...a: unknown[]) => Promise<unknown>;
      const args = /Month|Attendance|Finance/.test(method)
        ? [2027, 1]
        : [sample, sample];
      // Mock responses are empty, so some methods reject after sending the request.
      await call(...args).catch(() => undefined);
    }
    expect(calls.length).toBeGreaterThan(10);
    for (const { name, args } of calls) {
      const { rows } = await db.query<{
        names: string[] | null;
        total: number;
        defaults: number;
      }>(
        "select proargnames as names, pronargs::int as total, pronargdefaults::int as defaults from pg_proc where proname=$1",
        [name],
      );
      const inputs = (rows[0].names ?? []).slice(0, rows[0].total);
      const required = inputs.slice(0, rows[0].total - rows[0].defaults);
      expect(inputs, name).toEqual(expect.arrayContaining(args));
      expect(args, name).toEqual(expect.arrayContaining(required));
    }
  });
});
