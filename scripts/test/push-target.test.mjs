// #3: `npm run schema:push` / `perms:push` must go to the backend the app talks to, not to Instant Cloud.
// Runs the real npm scripts against a local recording server with a made-up app id and token.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../..");
const APP = "00000000-0000-4000-8000-000000000000";

async function requestsFrom(script) {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url} app=${req.headers["app-id"] ?? ""}`);
    res.writeHead(500, { "content-type": "application/json" });
    res.end('{"message":"recording server: nothing is pushed"}');
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const env = {
    ...process.env,
    INSTANT_API_URI: `http://127.0.0.1:${server.address().port}`,
    INSTANT_APP_ID: APP,
    INSTANT_ADMIN_TOKEN: "made-up-token",
    INSTANT_CLI_AUTH_TOKEN: "made-up-token", // wins over any saved `instant-cli login`
  };
  delete env.INSTANT_CLI_API_URI;
  delete env.INSTANT_APP_ADMIN_TOKEN;
  try {
    await new Promise((done) => {
      const child = spawn("npm", ["run", script, "--", "--yes"], { cwd: root, env, stdio: "ignore" });
      const timer = setTimeout(() => child.kill("SIGKILL"), 90_000);
      child.on("close", () => (clearTimeout(timer), done()));
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
  return seen;
}

for (const script of ["schema:push", "perms:push"]) {
  test(`${script} talks to INSTANT_API_URI`, { timeout: 120_000 }, async () => {
    const seen = await requestsFrom(script);
    assert.ok(seen.some((r) => r.includes(APP)), `no request for the app reached the server: ${JSON.stringify(seen)}`);
  });
}

test("with no INSTANT_API_URI the CLI uses the app's own default backend", async () => {
  delete process.env.INSTANT_API_URI;
  const { default: config } = await import(pathToFileURL(join(root, "instant.config.ts")).href);
  const app = readFileSync(join(root, "app.config.ts"), "utf8");
  assert.equal(config.apiURI, /INSTANT_API_URI \|\| "([^"]+)"/.exec(app)[1]);
});

// The CLI reads schema.web.ts and the native app reads schema.ts: only comments and the `i` import may differ.
test("schema.ts and schema.web.ts declare the same schema", () => {
  const code = (f) =>
    readFileSync(join(root, "src/db", f), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/^import \{ i \} from .*$/m, "")
      .replace(/\n\s*\n/g, "\n")
      .trim();
  assert.equal(code("schema.web.ts"), code("schema.ts"));
});
