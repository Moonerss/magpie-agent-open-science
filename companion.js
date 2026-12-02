import { discoverRuntime } from "./runtime-discovery.js";
import { ConfigBridge } from "./config-bridge.js";

const RELOAD_ACTION = {
  reopen: "Reopen Open Science to load the Magpie connection.",
  restart: "Restart the local osd server to load the Magpie connection.",
};

function failure(status, discovery, error) {
  return {
    status,
    profile: discovery?.profile,
    action: status === "missing" ? "Start and initialize the selected Open Science runtime, then retry." :
      status === "ambiguous" ? "Select one Open Science runtime explicitly, then retry." :
      status === "unsupported" ? "Use a supported local Open Science Desktop or osd server profile." :
      status === "malformed" ? "Repair the OpenCode configuration or runtime marker, then retry." :
      status === "conflict" ? "Review the latest OpenCode configuration and resolve the Magpie ownership conflict before retrying." :
      "Check the selected Open Science runtime and retry.",
    ...(error ? { reason: error.message } : {}),
  };
}

/** Apply a descriptor-produced connection intent to exactly one verified local runtime. */
export function connectOpenScience(intent, options = {}) {
  if (!intent || intent.version !== 1 || intent.agent !== "openscience" ||
      !intent.gateway || typeof intent.gateway.v1 !== "string" || !intent.gateway.v1 ||
      typeof intent.gateway.key !== "string" || !intent.gateway.key ||
      (intent.model !== undefined && typeof intent.model !== "string") ||
      (intent.models !== undefined && !Array.isArray(intent.models))) {
    return failure("malformed", { profile: options.profile });
  }

  const discovery = discoverRuntime(options);
  if (discovery.status !== "ready") {
    const status = discovery.status === "multiple" ? "ambiguous" : discovery.status;
    return failure(status, discovery);
  }

  try {
    const bridge = new ConfigBridge({
      configFile: discovery.effectiveConfigFile,
      stateDir: options.stateDir ?? discovery.root,
    });
    const applied = bridge.connect(intent);
    return {
      status: applied.status,
      profile: discovery.profile,
      reload: discovery.reload,
      changed: applied.changed,
      action: RELOAD_ACTION[discovery.reload],
    };
  } catch (error) {
    const status = /locked|conflict|drift|Concurrent configuration edit/i.test(error.message) ? "conflict" :
      /Malformed|Unsupported OpenCode config|Unsafe config target/i.test(error.message) ? "malformed" : "write-failed";
    return failure(status, discovery, error);
  }
}
