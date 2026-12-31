// Asks Claude which flags are in a photo.
const Anthropic = require("@anthropic-ai/sdk");

const enabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

const PROMPT = `This photo is from a flag scavenger hunt: a person poses with a flag they found.
List each flag you can see.

- name: the usual short name of what the flag stands for, such as "Brazil", "Vermont" or "Transgender pride". Give a distinct variant its own name, such as "Philadelphia pride". For a flag you cannot name, describe it briefly.
- role: "main" for the flag the person is posing with, "background" for any other. If they pose with several, each is "main".
- sure: true only if you can see enough of the design to rule out similar flags. A guess from the setting, a few colors or a distant shape is false.

note: one short sentence on what you can make out, to help the person name anything you were unsure of.`;

const SCHEMA = {
  type: "object",
  properties: {
    flags: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          role: { type: "string", enum: ["main", "background"] },
          sure: { type: "boolean" },
        },
        required: ["name", "role", "sure"],
        additionalProperties: false,
      },
    },
    note: { type: "string" },
  },
  required: ["flags", "note"],
  additionalProperties: false,
};

async function identify(jpeg) {
  const res = await new Anthropic().messages.create({
    model: "claude-opus-5-6",
    max_tokens: 16000,
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
        { type: "text", text: PROMPT },
      ],
    }],
  });
  if (res.stop_reason !== "end_turn") throw new Error(`no usable answer (${res.stop_reason})`);
  return JSON.parse(res.content.find((b) => b.type === "text").text);
}

module.exports = { identify, enabled };
