const { test } = require("node:test");
const assert = require("node:assert/strict");
const { errorHandler } = require("../src/middleware/Authentication/errorMiddleware");

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("unexpected lesson material errors get an actionable message without leaking details", (t) => {
  t.mock.method(console, "error", () => {});
  const response = createResponse();

  errorHandler(
    new Error("private database connection details"),
    {
      method: "POST",
      originalUrl: "/courses/material/post",
    },
    response,
    () => {},
  );

  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, {
    message:
      "Could not add this lesson material. Check the material details and try again.",
  });
  assert.equal(JSON.stringify(response.body).includes("private database"), false);
});

test("unexpected errors outside known routes use a plain-language fallback", (t) => {
  t.mock.method(console, "error", () => {});
  const response = createResponse();

  errorHandler(
    new Error("private SQL details"),
    { method: "GET", originalUrl: "/unknown" },
    response,
    () => {},
  );

  assert.equal(response.statusCode, 500);
  assert.equal(
    response.body.message,
    "The server could not complete this request. Please try again. If the problem continues, contact support.",
  );
  assert.equal(JSON.stringify(response.body).includes("private SQL"), false);
});
