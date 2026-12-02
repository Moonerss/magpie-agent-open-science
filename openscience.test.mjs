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

test("registers the descriptor as a direct Open Science Desktop config adapter", () => {
  assert.equal(pkg.magpie.agent, "./openscience.agent.js");
  assert.ok(registry.plugins.some((item) => item.package === pkg.name && item.kind === "agent" && item.community === true));
  assert.equal(agent.config, "$APPDATA/com.ai4s.workbench/runtime/xdg-config/opencode/opencode.json");
  assert.equal(agent.format, "json");
  assert.deepEqual(agent.merge, ["provider.magpie.models"]);
});

const fixture = {
  gateway: { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "magpie-openscience" },
  model: { id: "route/research-group", name: "Research group", context: 128000, output: 8192, images: 1, efforts: ["high"] },
  models: [
    { id: "route/research-group", name: "Research group", context: 128000, output: 8192, images: 1, efforts: ["high"] },
    { id: "provider/model", name: "Provider model" },
  ],
  agent: { id: "openscience", config: "C:/Users/test/AppData/Roaming/com.ai4s.workbench/runtime/xdg-config/opencode/opencode.json" },
};

test("companion consumes its explicit versioned intent independently of the Magpie descriptor", async () => {
  const root = tempRoot("companion-connect");
  await runtimeFixture(root, { config: '{"$schema":"https://opencode.ai/config.json","theme":"dark","mcp":{"keep":true}}' });
  const intent = {
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
    model: fixture.model.id,
    models: [{ id: fixture.model.id, name: fixture.model.name, context: fixture.model.context }],
  };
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
  const companionIntent = { version: 1, agent: "openscience", gateway: fixture.gateway };
  assert.equal(connectOpenScience({ version: 9, agent: "openscience" }, { profile: "desktop" }).status, "malformed");
  assert.equal(connectOpenScience(companionIntent, { profile: "remote" }).status, "unsupported");
  assert.equal(connectOpenScience(companionIntent, { profile: "desktop", desktopRoot: tempRoot("missing") }).status, "missing");
  const first = tempRoot("ambiguous-a"), second = tempRoot("ambiguous-b");
  await runtimeFixture(first); await runtimeFixture(second);
  assert.equal(connectOpenScience(companionIntent, { profile: "desktop", candidateRoots: [first, second] }).status, "ambiguous");
  const root = tempRoot("conflict");
  await runtimeFixture(root, { config: "{ broken" });
  assert.equal(connectOpenScience(companionIntent, { profile: "desktop", desktopRoot: root }).status, "malformed");
  const conflictRoot = tempRoot("write-conflict"); await runtimeFixture(conflictRoot);
  const conflictState = path.join(conflictRoot, "state", "openscience-config");
  await mkdir(conflictState, { recursive: true });
  await writeFile(path.join(conflictState, "lock"), "held");
  assert.equal(connectOpenScience(companionIntent, { profile: "desktop", desktopRoot: conflictRoot, stateDir: path.join(conflictRoot, "state") }).status, "conflict");
});

test("descriptor ignores unsupported fields and never accepts upstream credentials", () => {
  const result = connect({ ...fixture, vendorCredential: "vendor-secret" });
  assert.equal(JSON.stringify(result).includes("vendor-secret"), false);
  assert.equal(result["provider.magpie"].options.apiKey, fixture.gateway.key);
});

test("registers a model-aware Open Science agent descriptor", () => {
  assert.deepEqual(agent, {
    id: "openscience",
    name: "Open Science",
    icon: "data:image/png;base64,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",
    config: "$APPDATA/com.ai4s.workbench/runtime/xdg-config/opencode/opencode.json",
    format: "json",
    model: "model",
    prefix: "magpie/",
    merge: ["provider.magpie.models"],
    notice: "Reopen Open Science to load the Magpie connection.",
  });
});

test("translates Magpie's real injected values into direct OpenCode config fields", () => {
  assert.deepEqual(connect(fixture), {
    "provider.magpie": {
      npm: "@ai-sdk/openai-compatible",
      options: { baseURL: fixture.gateway.v1, apiKey: fixture.gateway.key },
      models: {
        "route/research-group": {
          name: "Research group",
          limit: { context: 128000, output: 8192 },
          modalities: { input: ["text", "image"], output: ["text"] },
        },
        "provider/model": { name: "Provider model" },
      },
    },
  });
});

test("maps Magpie model catalog entries and exact route IDs", () => {
  const result = connect({ gateway: fixture.gateway, models: fixture.models });
  assert.deepEqual(result["provider.magpie"].models, {
    "route/research-group": {
      name: "Research group",
      limit: { context: 128000, output: 8192 },
      modalities: { input: ["text", "image"], output: ["text"] },
    },
    "provider/model": { name: "Provider model" },
  });
});

test("supports Magpie lifecycle updates with only the injected model selection", () => {
  assert.deepEqual(connect({ gateway: fixture.gateway, model: { id: "provider/second", name: "Second" } }), {
    "provider.magpie": {
      npm: "@ai-sdk/openai-compatible",
      options: { baseURL: fixture.gateway.v1, apiKey: fixture.gateway.key },
      models: {},
    },
  });
});

test("omits the model catalog when Magpie does not supply it", () => {
  assert.deepEqual(connect({ gateway: fixture.gateway }), {
    "provider.magpie": {
      npm: "@ai-sdk/openai-compatible",
      options: { baseURL: fixture.gateway.v1, apiKey: fixture.gateway.key },
      models: {},
    },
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
