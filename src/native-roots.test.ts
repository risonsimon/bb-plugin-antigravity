import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { resolveAntigravityNativeRoots } from "./native-roots.ts";

async function writeJson(filePath: string, value: unknown) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(value));
}

test("resolves enabled user and project agy plugin skill roots", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "bb-antigravity-roots-"));
  try {
    const home = path.join(root, "home");
    const repo = path.join(root, "repo");
    const cwd = path.join(repo, "packages", "app");
    await fs.mkdir(path.join(repo, ".git"), { recursive: true });
    await fs.mkdir(cwd, { recursive: true });

    // User plugins in ~/.gemini/config/plugins and ~/.gemini/plugins
    const configPlugins = path.join(home, ".gemini", "config", "plugins");
    await writeJson(path.join(configPlugins, "team", "plugin.json"), {});
    await writeJson(path.join(configPlugins, "dotted", ".antigravity-plugin", "plugin.json"), {});
    await writeJson(path.join(configPlugins, "switched-off", "plugin.json"), {});
    await writeJson(path.join(configPlugins, "ships-off", "plugin.json"), { disabled: true });
    await writeJson(path.join(configPlugins, "re-enabled", "plugin.json"), { disabled: true });
    await fs.mkdir(path.join(configPlugins, "no-manifest", "skills"), { recursive: true });

    const legacyPlugins = path.join(home, ".gemini", "plugins");
    await writeJson(path.join(legacyPlugins, "legacy", ".gemini-plugin", "plugin.json"), {});

    await writeJson(path.join(home, ".gemini", "config", "config.json"), {
      plugins: {
        "switched-off": { enabled: false },
        "re-enabled": { enabled: true },
      },
    });

    // Project plugins from repo root down to cwd (and one above git root that must be ignored)
    await writeJson(path.join(root, ".agents", "plugins", "above-root", "plugin.json"), {});
    await writeJson(path.join(repo, ".agents", "plugins", "repo-plugin", "plugin.json"), {});
    await writeJson(path.join(cwd, ".agent", "plugins", "cwd-plugin", "plugin.json"), {});

    const resolved = await resolveAntigravityNativeRoots({ cwd, homeDir: home });
    const paths = resolved.skills.map((entry) => ({
      origin: entry.origin,
      path: path.relative(root, entry.path),
      recursive: entry.recursive,
      shape: entry.shape,
    }));

    assert.deepEqual(paths, [
      { origin: "project", path: "repo/.agents/plugins/repo-plugin/skills", recursive: false, shape: "skills" },
      { origin: "project", path: "repo/packages/app/.agent/plugins/cwd-plugin/skills", recursive: false, shape: "skills" },
      { origin: "user", path: "home/.gemini/config/plugins/dotted/skills", recursive: false, shape: "skills" },
      { origin: "user", path: "home/.gemini/config/plugins/re-enabled/skills", recursive: false, shape: "skills" },
      { origin: "user", path: "home/.gemini/config/plugins/team/skills", recursive: false, shape: "skills" },
      { origin: "user", path: "home/.gemini/plugins/legacy/skills", recursive: false, shape: "skills" },
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("resolves user-only plugin roots when cwd is null", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "bb-antigravity-roots-null-"));
  try {
    const home = path.join(root, "home");
    await writeJson(path.join(home, ".gemini", "config", "plugins", "team", "plugin.json"), {});
    const resolved = await resolveAntigravityNativeRoots({ cwd: null, homeDir: home });
    assert.deepEqual(resolved.skills, [
      {
        origin: "user",
        path: path.join(home, ".gemini", "config", "plugins", "team", "skills"),
        recursive: false,
        shape: "skills",
      },
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
