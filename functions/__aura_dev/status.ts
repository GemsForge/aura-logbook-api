import { handleFitStatus } from "../_lib/devConsole";

/** Pages route: /__aura_dev/status. Shared hosted dev console: safe FIT readiness only. */
export const onRequestGet = handleFitStatus;
