const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET = "audit-log-api-test-secret-only";
const app = require("../src/server");
const auditLogModel = require("../src/models/AuditLog/auditLogModel");
const auditLogService = require("../src/services/AuditLog/auditLogService");
const { generateToken } = require("../src/services/Authentication/tokenService");

const admin = { id: "1", role: "admin" };
const learner = { id: "2", role: "learner" };
const storedLog = {
  id: "100", actor_id: "1", actor_role_snapshot: "admin", action: "suspend_user",
  entity_type: "account", entity_id: "42", before_data: { status: "active" },
  after_data: { status: "suspended" }, reason: "Spam", created_at: "2026-12-03T00:00:00.000Z",
  actor: { id: "1", full_name: "Admin", email: "admin@example.com" },
};

let server;
let baseUrl;
let calls;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/audit-logs`;
});

after(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  calls = { create: [], list: [], findById: [] };
  auditLogModel.create = async (entry, client) => {
    calls.create.push({ entry, client });
    return "100";
  };
  auditLogModel.list = async (filters) => {
    calls.list.push(filters);
    return [storedLog, { ...storedLog, id: "99" }];
  };
  auditLogModel.findById = async (id) => {
    calls.findById.push(id);
    return id === "100" ? storedLog : null;
  };
});

async function request(method, path = "", { body, user = admin, rawBody } = {}) {
  const headers = {};
  if (user) headers.Authorization = `Bearer ${generateToken(user)}`;
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await response.text();
  const isJson = response.headers.get("content-type")?.includes("application/json");
  return { status: response.status, body: isJson ? JSON.parse(text) : text };
}

test("requires authentication and admin role", async () => {
  assert.equal((await request("GET", "", { user: null })).status, 401);
  assert.equal((await request("GET", "", { user: learner })).status, 403);
  assert.equal((await request("POST", "", { user: learner, body: {} })).status, 403);
});

test("POST creates a log with actor from the token and redacts secrets", async () => {
  const res = await request("POST", "", {
    body: {
      action: " suspend_user ",
      entity_type: "account",
      entity_id: 42,
      before_data: { status: "active", password_hash: "x", nested: [{ refresh_token: "y" }] },
      after_data: { status: "suspended" },
      reason: "Spam",
    },
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.data.id, "100");
  const { entry } = calls.create[0];
  assert.equal(entry.actor_id, "1");
  assert.equal(entry.actor_role_snapshot, "admin");
  assert.equal(entry.action, "suspend_user");
  assert.equal(entry.entity_id, "42");
  assert.deepEqual(JSON.parse(entry.before_data), {
    status: "active", password_hash: "[REDACTED]", nested: [{ refresh_token: "[REDACTED]" }],
  });
  assert.equal(entry.reason, "Spam");
});

test("POST rejects invalid bodies", async () => {
  const valid = { action: "a", entity_type: "account", entity_id: "1" };
  const cases = [
    {},
    { ...valid, action: "" },
    { ...valid, action: "x".repeat(81) },
    { ...valid, entity_type: 5 },
    { ...valid, entity_id: 1.5 },
    { ...valid, before_data: "text" },
    { ...valid, actor_id: "999" },
    { ...valid, created_at: "2020-01-01" },
  ];
  for (const body of cases) {
    const res = await request("POST", "", { body });
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal((await request("POST", "", { body: [] })).status, 400);
  assert.equal((await request("POST", "", { rawBody: "{bad" })).status, 400);
  assert.equal(calls.create.length, 0);
});

test("GET lists with filters and pagination", async () => {
  const res = await request(
    "GET",
    "?limit=1&offset=5&actor_id=1&action=suspend_user&entity_type=account&entity_id=42&from=2026-12-01&to=2026-12-31T23:59:59Z",
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.deepEqual(res.body.pagination, { limit: 1, offset: 5, has_more: true });
  assert.deepEqual(calls.list[0], {
    actor_id: "1", action: "suspend_user", entity_type: "account", entity_id: "42",
    from: "2026-12-01T00:00:00.000Z", to: "2026-12-31T23:59:59.000Z", limit: 1, offset: 5,
  });

  const defaults = await request("GET");
  assert.deepEqual(defaults.body.pagination, { limit: 20, offset: 0, has_more: false });
});

test("GET rejects invalid query values", async () => {
  for (const query of ["?limit=0", "?limit=101", "?offset=-1", "?actor_id=abc",
    "?from=not-a-date", "?from=2026-12-31&to=2026-01-01", "?action=a&action=b"]) {
    assert.equal((await request("GET", query)).status, 400, query);
  }
});

test("GET /:id returns one log, 404 when missing, 400 when invalid", async () => {
  const found = await request("GET", "/100");
  assert.equal(found.status, 200);
  assert.equal(found.body.data.action, "suspend_user");
  assert.equal((await request("GET", "/101")).status, 404);
  assert.equal((await request("GET", "/abc")).status, 400);
});

test("no update or delete endpoints (append-only)", async () => {
  assert.equal((await request("PUT", "/100", { body: {} })).status, 404);
  assert.equal((await request("DELETE", "/100")).status, 404);
});

test("record() lets other modules log inside their transaction", async () => {
  const client = { name: "tx" };
  await auditLogService.record(
    { actor: admin, action: "approve_instructor", entityType: "role_application",
      entityId: 7, after: { status: "approved", token: "t" } },
    client,
  );
  const { entry, client: usedClient } = calls.create[0];
  assert.equal(usedClient, client);
  assert.equal(entry.entity_id, "7");
  assert.equal(entry.before_data, null);
  assert.deepEqual(JSON.parse(entry.after_data), { status: "approved", token: "[REDACTED]" });

  await auditLogService.record({ action: "cleanup", entityType: "system", entityId: "job-1" });
  assert.equal(calls.create[1].entry.actor_id, null);
});
