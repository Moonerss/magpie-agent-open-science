import assert from "node:assert/strict";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { discoverRuntime, resolveDesktopRoot } from "./runtime-discovery.js";
import { connectOpenScience } from "./companion.js";
import { ConfigBridge } from "./config-bridge.js";
import { agent, connect } from "./openscience.agent.js";
import pkg from "./package.json" with { type: "json" };
import registry from "./registry.json" with { type: "json" };

const tempRoot = (prefix) => path.join(tmpdir(), `openscience-${prefix}-${crypto.randomUUID()}`);
const runtimeFixture = async (root, files = {}) => {
  const configDir = path.join(root, "runtime", "xdg-config", "opencode");
  const dataDir = path.join(root, "runtime", "xdg-data");
  await mkdir(path.join(configDir, "osd-plugin"), { recursive: true });
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(configDir, "opencode.json"), files.config ?? '{"$schema":"https://opencode.ai/config.json"}');
  await writeFile(path.join(configDir, "osd-plugin", "package.json"), files.marker ?? '{"name":"osd-plugin","version":"0.7.3"}');
};

test("resolves the platform-specific Desktop data root without touching disk", () => {
  assert.equal(resolveDesktopRoot({ platform: "win32", appData: "C:/Users/test/AppData/Roaming" }), "C:/Users/test/AppData/Roaming/com.ai4s.workbench");
  assert.equal(resolveDesktopRoot({ platform: "darwin", home: "/Users/test" }), "/Users/test/Library/Application Support/com.ai4s.workbench");
  assert.equal(resolveDesktopRoot({ platform: "linux", home: "/home/test" }), "/home/test/.local/share/com.ai4s.workbench");
  assert.equal(resolveDesktopRoot({ platform: "linux", home: "/home/test", xdgDataHome: "/tmp/data" }), "/tmp/data/com.ai4s.workbench");
});

test("discovers one verified Desktop runtime and validates its config", async () => {
  const root = tempRoot("discovery");
  await runtimeFixture(root);
  assert.deepEqual(discoverRuntime({ profile: "desktop", platform: "linux", desktopRoot: root }), {
    status: "ready",
    profile: "desktop",
    root,
    version: "0.7.3",
    configFiles: [`${root}/runtime/xdg-config/opencode/opencode.json`],
    effectiveConfigFile: `${root}/runtime/xdg-config/opencode/opencode.json`,
    reload: "reopen",
  });
});

test("resolves explicit server state before OSD_STATE_DIR and never creates it", async () => {
  const root = tempRoot("server");
  const envRoot = tempRoot("env");
  await runtimeFixture(root);
  assert.equal(discoverRuntime({ profile: "server", stateDir: root, env: { OSD_STATE_DIR: envRoot }, platform: "linux" }).status, "ready");
  await assert.rejects(access(path.join(envRoot, "runtime", "xdg-config", "opencode", "opencode.json")));
});

test("does not treat the Desktop root as an unconfigured server state", () => {
  assert.deepEqual(discoverRuntime({ profile: "server", platform: "linux", home: "/home/test" }), { status: "missing", profile: "server", reason: "root" });
});

test("rejects guessed, malformed, unsupported, and ambiguous candidates distinctly", async () => {
  const guessed = tempRoot("guessed");
  const malformed = tempRoot("malformed");
  const first = tempRoot("first");
  const second = tempRoot("second");
  await mkdir(path.join(guessed, "runtime", "xdg-config", "opencode"), { recursive: true });
  await runtimeFixture(malformed, { config: "{ invalid" });
  await runtimeFixture(first);
  await runtimeFixture(second);
  assert.equal(discoverRuntime({ profile: "desktop", desktopRoot: guessed }).status, "missing");
  assert.equal(discoverRuntime({ profile: "desktop", desktopRoot: malformed }).status, "malformed");
  assert.equal(discoverRuntime({ profile: "desktop", candidateRoots: [first, second] }).status, "multiple");
});

test("validates both JSON and JSONC files when both are consumed", async () => {
  const root = tempRoot("both");
  await runtimeFixture(root);
  const jsoncFile = path.join(root, "runtime", "xdg-config", "opencode", "opencode.jsonc");
  await writeFile(jsoncFile, '{"$schema":"https://opencode.ai/config.json", // valid comment\n}');
  assert.equal(discoverRuntime({ profile: "desktop", desktopRoot: root }).status, "ready");
  await writeFile(jsoncFile, "{ broken");
  assert.equal(discoverRuntime({ profile: "desktop", desktopRoot: root }).status, "malformed");
});

test("registers the descriptor as a community agent package", () => {
  assert.equal(pkg.magpie.agent, "./openscience.agent.js");
  assert.ok(registry.plugins.some((item) => item.package === pkg.name && item.kind === "agent" && item.community === true));
});

const fixture = {
  gateway: { v1: "http://127.0.0.1:3425/v1", key: "magpie-openscience" },
  model: "route/research-group",
  models: [
    { value: "route/research-group", label: "Research group", context: 128000 },
    { value: "provider/model", ref: "catalog-entry" },
  ],
  agent: { id: "openscience", version: "0.1.0", profile: "desktop" },
};

test("companion connects descriptor intent and persists only Magpie gateway credentials", async () => {
  const root = tempRoot("connect-e2e");
  await runtimeFixture(root, { config: '{"$schema":"https://opencode.ai/config.json","theme":"dark","mcp":{"keep":true}}' });
  const intent = connect(fixture);
  const result = connectOpenScience(intent, { profile: "desktop", desktopRoot: root, stateDir: path.join(root, "adapter-state") });
  assert.deepEqual(result, { status: "connected", profile: "desktop", reload: "reopen", changed: true, action: "Reopen Open Science to load the Magpie connection." });
  const configFile = path.join(root, "runtime/xdg-config/opencode/opencode.json");
  const saved = JSON.parse(await readFile(configFile, "utf8"));
  assert.equal(saved.provider.magpie.options.baseURL, fixture.gateway.v1);
  assert.equal(saved.provider.magpie.options.apiKey, fixture.gateway.key);
  assert.equal(saved.model, "magpie/route/research-group");
  assert.equal(saved.theme, "dark");
  assert.deepEqual(saved.mcp, { keep: true });
  const artifacts = await readFile(path.join(root, "adapter-state/openscience-config/manifest.json"), "utf8") + await readFile(path.join(root, "adapter-state/openscience-config/original.bak"), "utf8");
  assert.ok(!artifacts.includes("vendor-secret"));
});

test("companion returns actionable discovery, intent, and write-conflict statuses", async () => {
  assert.equal(connectOpenScience({ version: 9, agent: "openscience" }, { profile: "desktop" }).status, "malformed");
  assert.equal(connectOpenScience({ version: 1, agent: "openscience", gateway: fixture.gateway }, { profile: "remote" }).status, "unsupported");
  assert.equal(connectOpenScience({ version: 1, agent: "openscience", gateway: fixture.gateway }, { profile: "desktop", desktopRoot: tempRoot("missing") }).status, "missing");
  const first = tempRoot("ambiguous-a"), second = tempRoot("ambiguous-b");
  await runtimeFixture(first); await runtimeFixture(second);
  assert.equal(connectOpenScience({ version: 1, agent: "openscience", gateway: fixture.gateway }, { profile: "desktop", candidateRoots: [first, second] }).status, "ambiguous");
  const root = tempRoot("conflict");
  await runtimeFixture(root, { config: "{ broken" });
  assert.equal(connectOpenScience({ version: 1, agent: "openscience", gateway: fixture.gateway }, { profile: "desktop", desktopRoot: root }).status, "malformed");
  const conflictRoot = tempRoot("write-conflict"); await runtimeFixture(conflictRoot);
  const conflictState = path.join(conflictRoot, "state", "openscience-config");
  await mkdir(conflictState, { recursive: true });
  await writeFile(path.join(conflictState, "lock"), "held");
  assert.equal(connectOpenScience(connect(fixture), { profile: "desktop", desktopRoot: conflictRoot, stateDir: path.join(conflictRoot, "state") }).status, "conflict");
});

test("does not persist descriptor values outside the supported contract", async () => {
  const root = tempRoot("secret-boundary"); await runtimeFixture(root);
  const contaminated = connect({ ...fixture, vendorCredential: "vendor-secret" });
  const result = connectOpenScience(contaminated, { profile: "desktop", desktopRoot: root, stateDir: path.join(root, "state") });
  assert.equal(result.status, "connected");
  const configFile = path.join(root, "runtime/xdg-config/opencode/opencode.json");
  const text = await readFile(configFile, "utf8");
  assert.ok(!text.includes("vendor-secret"));
  assert.equal(JSON.parse(text).provider.magpie.options.apiKey, fixture.gateway.key);
});

test("registers a model-aware Open Science agent descriptor", () => {
  assert.deepEqual(agent, {
    id: "openscience",
    name: "Open Science",
    config: "~/.config/open-science/magpie-connection.json",
    format: "json",
    model: "model",
    notice: "Reopen Open Science after connecting so its bundled OpenCode runtime reloads the connection.",
  });
});

test("translates supported injected values into a versioned companion intent", () => {
  assert.deepEqual(connect(fixture), {
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
    model: "route/research-group",
    models: [
      { id: "route/research-group", name: "Research group", context: 128000 },
      { id: "provider/model", ref: "catalog-entry" },
    ],
    agentMetadata: fixture.agent,
  });
});

test("supports lifecycle updates with only the injected selected model", () => {
  assert.deepEqual(connect({ gateway: fixture.gateway, model: "provider/second" }), {
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
    model: "provider/second",
  });
});

test("does not invent catalog or agent metadata when Magpie omits them", () => {
  assert.deepEqual(connect({ gateway: fixture.gateway }), {
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
  });
});

test("rejects absent gateway instead of probing or supplying a default", () => {
  assert.throws(() => connect({ model: "provider/model" }), /Magpie gateway supplied/);
});

test("has no Node or filesystem dependencies", async () => {
  const source = await readFile(new URL("./openscience.agent.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /from ["'](node:|fs|path|os)/);
  assert.doesNotMatch(source, /\b(process|Bun|setTimeout|setInterval|fetch)\b/);
});
