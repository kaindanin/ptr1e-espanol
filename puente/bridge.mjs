import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32 } from "node:zlib";

const repo = "https://github.com/kaindanin/ptr1e-etiquetas-es.git";
const base = "http://127.0.0.1:39137/ptr1e";
const tagPattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-beta\.(0|[1-9]\d*)$/;
const paths = ["module.json", "scripts/ficha.mjs", "lang/es.json", "LEEME.txt"];

function git(cwd, ...args) {
  return execFileSync("git", args, {
    cwd, timeout: 6000, maxBuffer: 1024 * 1024, windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" },
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function newestTag(refs) {
  return refs.split(/\r?\n/).map(line => line.split("\trefs/tags/")[1])
    .filter(tag => tagPattern.test(tag))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
}

function zip(files) {
  const records = [];
  const directory = [];
  let offset = 0;
  let directoryLength = 0;
  for (const [path, data] of files) {
    const name = Buffer.from("ptr1e-etiquetas-es/" + path);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4);
    central.writeUInt32LE(offset, 42);
    records.push(local, name, data);
    directory.push(central, name);
    offset += local.length + name.length + data.length;
    directoryLength += central.length + name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directoryLength, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...records, ...directory, end]);
}

export function buildBeta(tag, read) {
  if (!tagPattern.test(tag)) throw new Error("Etiqueta no válida");
  const files = new Map(paths.map(path => [path, read(path)]));
  const source = JSON.parse(files.get("module.json"));
  if (source.id !== "ptr1e-etiquetas-es" || source.esmodules?.join() !== "scripts/ficha.mjs"
    || source.languages?.length !== 1 || source.languages[0].path !== "lang/es.json") {
    throw new Error("Manifiesto inesperado");
  }
  JSON.parse(files.get("lang/es.json"));
  const version = tag.slice(1);
  const manifest = JSON.stringify({
    id: source.id, title: source.title, description: source.description, version,
    compatibility: source.compatibility, relationships: { systems: [{ id: "ptu", type: "system" }] },
    esmodules: ["scripts/ficha.mjs"], languages: [{lang: "es", name: "Español", path: "lang/es.json"}],
    manifest: base + "/module.json", download: base + "/" + tag + ".zip"
  }, null, 2);
  files.set("module.json", Buffer.from(manifest));
  files.set("LEEME.txt", Buffer.from(files.get("LEEME.txt").toString().replace("Prueba 0.1.0", "Beta " + version)));
  return { tag, manifest, archive: zip(files) };
}

function loadBeta(current, requested) {
  const refs = git(undefined, "ls-remote", "--tags", "--refs", repo, "refs/tags/v*-beta.*").toString();
  const tag = requested ?? newestTag(refs);
  if (!tag || !refs.split(/\r?\n/).some(line => line.endsWith("\trefs/tags/" + tag))) {
    throw new Error("Etiqueta no disponible");
  }
  if (tag === current?.tag) return current;
  const temp = mkdtempSync(join(tmpdir(), "ptr-beta-"));
  try {
    git(temp, "init", "--bare", "--quiet");
    git(temp, "fetch", "--quiet", "--no-tags", "--depth=1", repo, "refs/tags/" + tag);
    return buildBeta(tag, path => git(temp, "cat-file", "blob", "FETCH_HEAD:" + path));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function createBridge(load = loadBeta) {
  let current;
  const versions = new Map();
  return createServer((req, res) => {
    const reply = (status, type, body) => {
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store",
        "Content-Length": Buffer.byteLength(body) });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    if (req.headers.host !== "127.0.0.1:39137") return reply(403, "text/plain", "Host no permitido");
    if (!["GET", "HEAD"].includes(req.method)) return reply(405, "text/plain", "Método no permitido");
    if (req.url === "/ptr1e/module.json") {
      try {
        current = load(current);
        versions.set(current.tag, current);
      } catch {
        if (!current) return reply(503, "text/plain", "No hay una beta disponible");
      }
      return reply(200, "application/json", current.manifest);
    }
    const tag = req.url?.match(/^\/ptr1e\/(v[\d.]+-beta\.\d+)\.zip$/)?.[1];
    if (!tag || !tagPattern.test(tag)) return reply(404, "text/plain", "Ruta no disponible");
    try {
      if (!versions.has(tag)) versions.set(tag, load(current, tag));
    } catch {
      return reply(503, "text/plain", "Beta no disponible");
    }
    return reply(200, "application/zip", versions.get(tag).archive);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createBridge().listen(39137, "127.0.0.1", () => console.log(base + "/module.json"));
}
