// Host artifact: bb's published ACP bridge runs `agy acp`, and the
// "antigravity-plugin" dialect adds Antigravity system-prompt delivery,
// sign-in/install metadata, and quota from agy's own usage report.
// The default host entry resolves skills from enabled Antigravity plugins.
import os from "node:os";
import {
  experimental_defineHostEntry,
  experimental_filterResolvedNativeRoots,
  experimental_nativeRootsHostContract,
} from "@get-bb/plugin-sdk/host";
import { experimental_registerAcpDialect } from "@get-bb/plugin-sdk/provider-bridge/acp";
import { z } from "zod";

import { resolveAntigravityNativeRoots } from "./src/native-roots";
import { cachedUsage } from "./src/usage";

export { experimental_acpProviderBridge as experimental_providerBridge } from "@get-bb/plugin-sdk/provider-bridge/acp";

const antigravitySystemPromptAppendSchema = z.object({
  antigravity: z.object({
    systemPrompt: z.object({ append: z.literal(true) }),
  }),
});

experimental_registerAcpDialect({
  id: "antigravity-plugin",
  systemPromptParams: (instructions, capabilities) =>
    antigravitySystemPromptAppendSchema.safeParse(capabilities.meta).success
      ? { _meta: { antigravity: { systemPrompt: { append: instructions } } } }
      : undefined,
  maintenance: {
    loginCommand: "agy acp --login",
    installer: () => ({
      command: "/bin/sh",
      args: ["-c", "curl -fsSL https://antigravity.google/cli/install.sh | bash"],
      displayCommand: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
    }),
    // Health runs often and must stay fast; the only sign-in check agy offers
    // is the ~4-9 s usage report, so health reports ready once agy is installed
    // and a missing sign-in surfaces on the Usage screen instead.
    async readAccount() {
      return { email: null };
    },
    async readUsage() {
      const report = await cachedUsage();
      if (report.status === "ok") {
        return {
          supported: true,
          usage: { status: "ok", accountEmail: null, planLabel: null, windows: report.windows },
        };
      }
      if (report.status === "error") {
        return {
          supported: true,
          usage: { status: "error", message: report.message, accountEmail: null, planLabel: null },
        };
      }
      return { supported: true, usage: { status: report.status } };
    },
  },
});

export default experimental_defineHostEntry({
  contract: experimental_nativeRootsHostContract,
  handlers: {
    resolveNativeRoots: async (input) => {
      if (input.providerId !== "antigravity") {
        return {};
      }
      const answer = await resolveAntigravityNativeRoots({
        cwd: input.cwd,
        homeDir: os.homedir(),
      });
      return experimental_filterResolvedNativeRoots(answer, { warn: console.warn }).answer;
    },
  },
});
