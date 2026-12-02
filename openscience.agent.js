// Magpie loads agent descriptors in a restricted embedded JS runtime.
const AGENT_ID = "openscience";

export const agent = {
  id: AGENT_ID,
  name: "Open Science",
  config: "$APPDATA/com.ai4s.workbench/runtime/xdg-config/opencode/opencode.json",
  format: "json",
  model: "model",
  prefix: "magpie/",
  merge: ["provider.magpie.models"],
  notice: "Reopen Open Science to load the Magpie connection.",
};

function validGateway(gateway) {
  return gateway && typeof gateway.v1 === "string" && gateway.v1.length > 0 &&
    typeof gateway.key === "string" && gateway.key.length > 0;
}


export function connect(input) {
  const { gateway, models } = input ?? {};
  if (!validGateway(gateway)) {
    throw new Error("Open Science requires the Magpie gateway supplied by the agent contract");
  }

  const intent = {
    "provider.magpie": {
      npm: "@ai-sdk/openai-compatible",
      options: { baseURL: gateway.v1, apiKey: gateway.key },
      models: Object.fromEntries((Array.isArray(models) ? models : []).map((entry) => {
        if (!entry || typeof entry.id !== "string" || entry.id.length === 0) return null;
        const model = {};
        if (typeof entry.name === "string") model.name = entry.name;
        if (Number.isFinite(entry.context) && entry.context > 0) {
          model.limit = { context: entry.context };
          if (Number.isFinite(entry.output) && entry.output > 0) model.limit.output = entry.output;
        }
        if (typeof entry.images === "number" && entry.images > 0) {
          model.modalities = { input: ["text", "image"], output: ["text"] };
        }
        return [entry.id, model];
      }).filter(Boolean)),
    },
  };
  return intent;
}
