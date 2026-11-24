import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "CareDesk AI",
  version: packageJson.version,
  copyright: `© ${currentYear}, CareDesk AI.`,
  meta: {
    title: "CareDesk AI",
    description: "AI receptionist and clinic operations platform.",
  },
};
