import { version } from "../../package.json";

// Keep visible labels and exported diagnostics aligned with the package.
export const appVersion = version;
export { channel as releaseChannel } from "../../release.config.json";
