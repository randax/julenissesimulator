import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { resolve, join } from "node:path";

const source = resolve("src/components/sleigh");
const output = resolve(process.argv[2] ?? "artifacts/nissekomm");
const destination = join(output, "src/components/sleigh");
if (destination === source)
  throw new Error("Select an empty export directory.");
await mkdir(destination, { recursive: true });
for (const file of await readdir(source)) {
  if (!/\.(tsx?|css)$/.test(file) || file.endsWith(".test.ts")) continue;
  // The demo uses explicit .ts imports for Node's native test runner.
  // Preserve the worker URL, which must include the actual file extension.
  const code = (await readFile(join(source, file), "utf8")).replace(
    /(from\s+["']\.\/[^"']+)\.ts(["'])/g,
    "$1$2",
  );
  await writeFile(join(destination, file), code);
}
const page = join(output, "src/app/slede");
await mkdir(page, { recursive: true });
await writeFile(
  join(page, "page.tsx"),
  `import SleighSimulator from "@/components/sleigh/SleighSimulator";

export default function SledePage() {
  return <SleighSimulator />;
}
`,
);
console.log("Exported /slede and simulator to", output);

await mkdir(join(output, "public/models"), { recursive: true });
await copyFile(
  "public/models/juleferd.glb",
  join(output, "public/models/juleferd.glb"),
);
