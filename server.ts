// Registers Google Antigravity as a bb agent provider. Threads run on bb's
// ACP bridge (`agy acp`, see host.ts); the Usage screen reads agy's quota.
import type { BbPluginApi } from "@get-bb/plugin-sdk";

import { registerUsageSource } from "./src/usage-source";

const SKILL_ROOTS = {
  user: [
    { path: ".gemini/config/skills" },
    { path: ".gemini/skills" },
    { path: ".agents/skills" },
  ],
  project: [
    { path: ".agents/skills", ancestors: true },
    { path: ".agent/skills", ancestors: true },
  ],
};

export default async function plugin(bb: BbPluginApi) {
  bb.providers.register({
    id: "antigravity",
    displayName: "Antigravity",
    family: "acp",
    icon: "./icons/antigravity.svg",
    strings: {
      signInHint: "Run `agy acp --login` on the machine to sign in.",
      expiredHint: "Your Antigravity session expired. Run `agy acp --login`, then reload.",
      installUrl: "https://antigravity.google/docs/cli",
    },
    serviceTiers: [
      { id: "default", label: "Default" },
      { id: "fast", label: "Fast" },
    ],
    experimental_visibility: "installed",
    experimental_nativeSkillRoots: SKILL_ROOTS,
    experimental_resolvesNativeRoots: true,
    experimental_bridgeOptions: {
      acpDialect: "antigravity-plugin",
      acpLaunchSpec: {
        displayName: "Antigravity",
        command: "agy",
        args: ["acp"],
        env: {},
        // Inserted after "acp": agy reads this as an acp flag.
        permissionCli: { full: ["--dangerously-skip-permissions"], insertAfterArgs: 1 },
        nativeSkillRoots: SKILL_ROOTS,
      },
    },
    models: { scope: "host" },
    maintenance: { health: true, usage: true, installation: false },
    capabilities: {
      supportsServiceTier: true,
      supportsNativeUserQuestion: true,
      supportsManualCompaction: true,
      supportsThreadArchive: false,
      supportsThreadRename: false,
      fork: "none",
      permissionModes: ["accept-edits", "full"],
      reasoningLevels: ["low", "medium", "high", "xhigh"],
    },
    composerActions: [],
  });
  registerUsageSource(bb);
}
