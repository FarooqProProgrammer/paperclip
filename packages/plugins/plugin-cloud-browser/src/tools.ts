const text = (description: string) => ({ type: "string", description });
const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties) });

export const TOOLS = [
  { name: "browser_open", displayName: "Open web page", description: "Open a web address in the company's shared Cloud Browser.", parametersSchema: object({ url: text("Web address") }) },
  { name: "browser_read", displayName: "Read web page", description: "Read the visible text of the current Cloud Browser page.", parametersSchema: object({}) },
  { name: "browser_click", displayName: "Click on web page", description: "Click the element showing this text in the Cloud Browser.", parametersSchema: object({ text: text("Visible text to click") }) },
  { name: "browser_type", displayName: "Type on web page", description: "Type into the focused field of the Cloud Browser.", parametersSchema: object({ text: text("Text to type") }) },
  { name: "browser_key", displayName: "Press key", description: "Press a key such as Enter or Tab in the Cloud Browser.", parametersSchema: object({ key: text("Key name") }) },
];
