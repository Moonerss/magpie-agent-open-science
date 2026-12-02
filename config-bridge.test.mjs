import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, writeFile, lstat, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { test } from "node:test";
import { ConfigBridge } from "./config-bridge.js";

const createHash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const setup = async (source) => {
  const root = await mkdtemp(path.join(tmpdir(), "openscience-bridge-"));
  const configFile = path.join(root, "opencode.jsonc");
  await writeFile(configFile, source);
  return { root, configFile, stateDir: path.join(root, "state"), bridge: new ConfigBridge({ configFile, stateDir: path.join(root, "state") }) };
};
const intent = { gateway: { v1: "https://magpie.invalid/v1", key: "gateway-secret" }, model: "routing/research", models: [{ id: "routing/research", name: "Research", context: 64000 }] };
const parse = async (file) => JSON.parse((await readFile(file, "utf8")).replace(/^﻿/, ""));
const config = () => `﻿{\n // user comment\n "$schema":"https://opencode.ai/config.json",\n "theme":"dark", "provider":{"other":{"options":{"apiKey":"user"}}},\n "mcp":{"keep":true},\n}`;

test("connects JSONC with owned provider and preserves unrelated settings with outside backup", async () => {
  const ctx = await setup(config());
  const result = ctx.bridge.connect(intent);
  const saved = await parse(ctx.configFile);
  assert.equal(result.status, "connected");
  assert.equal(saved.provider.magpie.options.baseURL, intent.gateway.v1);
  assert.equal(saved.provider.magpie.options.apiKey, intent.gateway.key);
  assert.equal(saved.provider.magpie.models["routing/research"].name, "Research");
  assert.equal(saved.model, "magpie/routing/research");
  assert.equal(saved.theme, "dark");
  assert.deepEqual(saved.mcp, { keep: true });
  assert.equal(saved.provider.other.options.apiKey, "user");
  assert.equal(await readFile(path.join(ctx.root, "state", "openscience-config", "original.bak"), "utf8"), config());
});

test("restores a pre-existing model when its ID overlaps the managed catalog", async () => {
  const source = config().replace('"other":{"options":{"apiKey":"user"}}', '"other":{"options":{"apiKey":"user"}},"magpie":{"npm":"user-provider","options":{"baseURL":"https://user.invalid","apiKey":"user-key"},"models":{"routing/research":{"name":"User research","options":{"temperature":0.2}}}}');
  const ctx = await setup(source);
  ctx.bridge.connect(intent);
  ctx.bridge.update({ ...intent, models: [{ id: "routing/research", name: "Updated research" }] });
  ctx.bridge.disconnect();
  const restored = await parse(ctx.configFile);
  assert.deepEqual(restored.provider.magpie, { npm: "user-provider", options: { baseURL: "https://user.invalid", apiKey: "user-key" }, models: { "routing/research": { name: "User research", options: { temperature: 0.2 } } } });
});

test("updates models then merged disconnect restores only owned fields", async () => {
  const ctx = await setup(config());
  ctx.bridge.connect(intent);
  const userEdit = await parse(ctx.configFile);
  userEdit.theme = "light"; userEdit.mcp.changed = true;
  await writeFile(ctx.configFile, JSON.stringify(userEdit));
  ctx.bridge.update({ ...intent, model: "routing/second", models: [{ id: "routing/second", name: "Second" }] });
  const updated = await parse(ctx.configFile);
  assert.equal(updated.provider.magpie.models["routing/second"].name, "Second");
  assert.equal(updated.model, "magpie/routing/second");
  ctx.bridge.disconnect();
  const restored = await parse(ctx.configFile);
  assert.equal(restored.provider.magpie, undefined); assert.equal(restored.model, undefined);
  assert.equal(restored.theme, "light"); assert.deepEqual(restored.mcp, { keep: true, changed: true });
});


test("preserves exact route IDs and only maps metadata supplied by the descriptor contract", async () => {
  const ctx = await setup(config());
  ctx.bridge.connect({ ...intent, model: "routing/group/model", models: [{ id: "routing/group/model", name: "Known", context: 32000, ref: "reasoning", rate: 1, rateWas: 2, output: 9000, modalities: ["text", "image"], pricing: { input: 1 } }, { id: "routing/unknown", mystery: true }] });
  const models = (await parse(ctx.configFile)).provider.magpie.models;
  assert.deepEqual(models["routing/group/model"], { name: "Known", context: 32000, ref: "reasoning", rate: 1, rateWas: 2 });
  assert.deepEqual(models["routing/unknown"], {});
  assert.equal((await parse(ctx.configFile)).model, "magpie/routing/group/model");
});

test("keeps a valid in-app selection during catalog updates and preserves removed models", async () => {
  const ctx = await setup(config());
  const initial = { ...intent, models: [{ id: "routing/research", name: "Research" }, { id: "routing/second", name: "Second" }] };
  ctx.bridge.connect(initial);
  const userChoice = await parse(ctx.configFile);
  userChoice.model = "magpie/routing/second";
  await writeFile(ctx.configFile, JSON.stringify(userChoice));
  ctx.bridge.update({ ...initial, model: "routing/research", models: [{ id: "routing/research", name: "Research v2" }] });
  const updated = await parse(ctx.configFile);
  assert.equal(updated.model, "magpie/routing/second");
  assert.equal(updated.provider.magpie.models["routing/research"].name, "Research v2");
  assert.equal(updated.provider.magpie.models["routing/second"].name, "Second");
  assert.equal(updated.provider.magpie.models["routing/second"].options.disabled, true);
});

test("accepts an in-app choice among managed models through update and disconnect", async () => {
  const ctx = await setup(config());
  ctx.bridge.connect({ ...intent, models: [...intent.models, { id: "routing/second", name: "Second" }] });
  const chosen = await parse(ctx.configFile);
  chosen.model = "magpie/routing/second";
  await writeFile(ctx.configFile, JSON.stringify(chosen));
  assert.equal(ctx.bridge.update(intent).status, "updated");
  assert.equal((await parse(ctx.configFile)).model, "magpie/routing/second");
  assert.equal(ctx.bridge.disconnect().status, "disconnected");
  assert.equal((await parse(ctx.configFile)).model, undefined);
  assert.equal(await readFile(path.join(ctx.root, "state", "openscience-config", "manifest.json"), "utf8").then(() => "present", () => "removed"), "removed");
});

test("disconnect restores original default after a valid in-app choice of any enabled managed model", async () => {
  const ctx = await setup(config());
  ctx.bridge.connect({ ...intent, models: [...intent.models, { id: "routing/second", name: "Second" }] });
  const chosen = await parse(ctx.configFile);
  chosen.model = "magpie/routing/second";
  await writeFile(ctx.configFile, JSON.stringify(chosen));
  ctx.bridge.disconnect();
  assert.equal((await parse(ctx.configFile)).model, undefined);
});

test("disconnect preserves user edits to managed-model metadata", async () => {
  const source = config().replace('"other":{"options":{"apiKey":"user"}}', '"other":{"options":{"apiKey":"user"}},"magpie":{"npm":"user-provider","options":{"baseURL":"https://user.invalid","apiKey":"user-key"},"models":{"routing/research":{"name":"Original name","options":{"temperature":0.2}}}}');
  const ctx = await setup(source); ctx.bridge.connect(intent);
  const edited = await parse(ctx.configFile);
  edited.provider.magpie.models["routing/research"].options = { temperature: 0.4 };
  edited.provider.magpie.models["routing/research"].userTag = "favorite";
  edited.provider.magpie.models["routing/research"].name = "My research";
  await writeFile(ctx.configFile, JSON.stringify(edited));
  ctx.bridge.disconnect();
  const restored = await parse(ctx.configFile);
  assert.deepEqual(restored.provider.magpie.models["routing/research"], { name: "Original name", options: { temperature: 0.4 }, userTag: "favorite" });
});

test("rejects endpoint, protocol and credential ownership changes without deleting recovery artifacts", async () => {
  for (const mutate of [
    (provider) => { provider.options.baseURL = "https://other.invalid"; },
    (provider) => { provider.npm = "other-provider"; },
    (provider) => { provider.options.apiKey = "user-owned"; },
  ]) {
    const ctx = await setup(config()); ctx.bridge.connect(intent);
    const edited = await parse(ctx.configFile); mutate(edited.provider.magpie);
    await writeFile(ctx.configFile, JSON.stringify(edited));
    assert.throws(() => ctx.bridge.disconnect(), /conflict/i);
    const state = path.join(ctx.root, "state", "openscience-config");
    assert.ok(await readFile(path.join(state, "manifest.json")));
    assert.ok(await readFile(path.join(state, "original.bak")));
    assert.equal((await parse(ctx.configFile)).provider.magpie.options.apiKey, edited.provider.magpie.options.apiKey);
  }
});

test("rejects managed provider drift and preserves recovery data", async () => {
  const ctx = await setup(config()); ctx.bridge.connect(intent);
  const edited = await parse(ctx.configFile); edited.provider.magpie.options.baseURL = "https://different.invalid";
  await writeFile(ctx.configFile, JSON.stringify(edited));
  assert.throws(() => ctx.bridge.update(intent), /drift|conflict/i);
  assert.throws(() => ctx.bridge.disconnect(), /conflict/i);
  assert.equal((await parse(ctx.configFile)).provider.magpie.options.baseURL, "https://different.invalid");
  assert.ok(await readFile(path.join(ctx.root, "state", "openscience-config", "original.bak")));
});

test("malformed targets fail closed and journal conflicts retain recovery material", async () => {
  const bad = await setup("{broken"); assert.throws(() => bad.bridge.connect(intent));
  const ctx = await setup(config()); ctx.bridge.connect(intent);
  const journal = path.join(ctx.root, "state", "openscience-config", "journal.json");
  await writeFile(journal, JSON.stringify({ version: 1, beforeFingerprint: "other", afterFingerprint: "other", afterBytes: Buffer.from("{}").toString("base64") }));
  assert.throws(() => ctx.bridge.update(intent), /recover\(\)/);
  assert.throws(() => ctx.bridge.recover(), /Recovery conflict/);
  assert.ok(await readFile(journal));
});

test("recover finishes disconnect cleanup before and after config replacement then permits reconnect", async () => {
  for (const replaced of [false, true]) {
    const ctx = await setup(config()); ctx.bridge.connect(intent);
    const state = path.join(ctx.root, "state", "openscience-config");
    const manifestBytes = await readFile(path.join(state, "manifest.json"));
    const beforeBytes = await readFile(ctx.configFile);
    const beforeConfig = await parse(ctx.configFile);
    delete beforeConfig.provider.magpie; delete beforeConfig.model;
    if (Object.keys(beforeConfig.provider).length === 0) delete beforeConfig.provider;
    const afterBytes = Buffer.from(JSON.stringify(beforeConfig, null, 2));
    const beforeFingerprint = createHash(beforeBytes);
    if (replaced) await writeFile(ctx.configFile, afterBytes);
    await writeFile(path.join(state, "journal.json"), JSON.stringify({ version: 1, action: "disconnect", beforeFingerprint, afterFingerprint: createHash(afterBytes), afterBytes: afterBytes.toString("base64"), manifest: manifestBytes.toString("base64") }));
    assert.equal(ctx.bridge.recover().status, "completed");
    await assert.rejects(readFile(path.join(state, "manifest.json")), { code: "ENOENT" });
    await assert.rejects(readFile(path.join(state, "journal.json")), { code: "ENOENT" });
    assert.equal(ctx.bridge.disconnect().changed, false);
    assert.equal(ctx.bridge.connect(intent).status, "connected");
  }
});

test("rejects an edit injected after journaling before config replacement", async () => {
  const ctx = await setup(config());
  const bridge = new ConfigBridge({
    configFile: ctx.configFile,
    stateDir: ctx.stateDir,
    beforeReplace(file) {
      const source = fs.readFileSync(file, "utf8");
      fs.writeFileSync(file, source.replace('"theme":"dark"', '"theme":"concurrent edit"'));
    },
  });
  assert.throws(() => bridge.connect(intent), /Concurrent configuration edit/);
  assert.match(await readFile(ctx.configFile, "utf8"), /"theme":"concurrent edit"/);
  assert.ok(await readFile(path.join(ctx.stateDir, "openscience-config", "journal.json")));
});

test("rejects symlinked config targets", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "openscience-link-"));
  const real = path.join(root, "real.json"); const link = path.join(root, "link.json");
  await writeFile(real, config()); await symlink(real, link);
  const bridge = new ConfigBridge({ configFile: link, stateDir: path.join(root, "state") });
  assert.equal((await lstat(link)).isSymbolicLink(), true); assert.throws(() => bridge.connect(intent), /Unsafe config target/);
  await rm(root, { recursive: true, force: true });
});
