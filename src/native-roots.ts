// Resolves skill roots contributed by enabled Antigravity plugins, matching
// bb 0.51.0's built-in acp-antigravity native roots resolver.
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export type ResolvedSkillRoot = {
  path: string;
  origin: "project" | "user";
  recursive: boolean;
  shape: "skills";
};

const PLUGIN_MANIFEST_PATHS = [
  "plugin.json",
  path.join(".antigravity-plugin", "plugin.json"),
  path.join(".gemini-plugin", "plugin.json"),
];
const PROJECT_PLUGIN_DIRECTORIES = [".agents", ".agent"];

const pluginManifestSchema = z
  .object({ disabled: z.boolean().optional() })
  .passthrough();

const configSchema = z
  .object({
    plugins: z
      .record(
        z.string(),
        z.object({ enabled: z.boolean().optional() }).passthrough(),
      )
      .optional(),
  })
  .passthrough();
type AntigravityConfig = z.infer<typeof configSchema>;

async function readJsonFile<T>(
  filePath: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  let content: string;
  try {
    content = await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return null;
  }
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

async function hasProjectRootMarker(directoryPath: string): Promise<boolean> {
  try {
    await fs.lstat(path.join(directoryPath, ".git"));
    return true;
  } catch {
    return false;
  }
}

async function resolveProjectAncestorDirectories(cwd: string): Promise<string[]> {
  const directories: string[] = [];
  let directoryPath = cwd;
  while (true) {
    directories.push(directoryPath);
    if (await hasProjectRootMarker(directoryPath)) {
      break;
    }
    const parentPath = path.dirname(directoryPath);
    if (parentPath === directoryPath) {
      directories.splice(1);
      break;
    }
    directoryPath = parentPath;
  }
  return directories.reverse();
}

async function childDirectoryPaths(directoryPath: string): Promise<string[]> {
  try {
    return (await fs.readdir(directoryPath, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(directoryPath, entry.name))
      .sort();
  } catch {
    return [];
  }
}

async function pluginEnabled(
  pluginRootPath: string,
  config: AntigravityConfig | null,
): Promise<boolean> {
  for (const manifestPath of PLUGIN_MANIFEST_PATHS) {
    const manifest = await readJsonFile(
      path.join(pluginRootPath, manifestPath),
      pluginManifestSchema,
    );
    if (manifest !== null) {
      const choice = config?.plugins?.[path.basename(pluginRootPath)]?.enabled;
      return choice ?? manifest.disabled !== true;
    }
  }
  return false;
}

async function pluginSkillRoots(
  pluginsPath: string,
  origin: "project" | "user",
  config: AntigravityConfig | null,
): Promise<ResolvedSkillRoot[]> {
  const roots: ResolvedSkillRoot[] = [];
  for (const pluginRootPath of await childDirectoryPaths(pluginsPath)) {
    if (await pluginEnabled(pluginRootPath, config)) {
      roots.push({
        origin,
        path: path.join(pluginRootPath, "skills"),
        recursive: false,
        shape: "skills",
      });
    }
  }
  return roots;
}

async function projectPluginsPaths(cwd: string | null): Promise<string[]> {
  if (cwd === null) {
    return [];
  }
  const directories = await resolveProjectAncestorDirectories(cwd);
  return directories.flatMap((directoryPath) =>
    PROJECT_PLUGIN_DIRECTORIES.map((directoryName) =>
      path.join(directoryPath, directoryName, "plugins"),
    ),
  );
}

export async function resolveAntigravityNativeRoots(args: {
  cwd: string | null;
  homeDir: string;
}): Promise<{ skills: ResolvedSkillRoot[] }> {
  const geminiDir = path.join(args.homeDir, ".gemini");
  const config = await readJsonFile(
    path.join(geminiDir, "config", "config.json"),
    configSchema,
  );
  const skills: ResolvedSkillRoot[] = [];
  for (const pluginsPath of await projectPluginsPaths(args.cwd)) {
    skills.push(...(await pluginSkillRoots(pluginsPath, "project", config)));
  }
  for (const pluginsPath of [
    path.join(geminiDir, "config", "plugins"),
    path.join(geminiDir, "plugins"),
  ]) {
    skills.push(...(await pluginSkillRoots(pluginsPath, "user", config)));
  }
  return { skills };
}
