import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { buildBeta, createBridge } from "./bridge.mjs";

const fixture = {
  "module.json": JSON.stringify({ id: "ptr1e-etiquetas-es", version: "0.1.0",
    esmodules: ["scripts/ficha.mjs"], languages: [{ path: "lang/es.json" }] }),
  "scripts/ficha.mjs": "/* fixture */",
  "lang/es.json": "{}",
  "LEEME.txt": "Prueba 0.1.0"
};
const read = path => Buffer.from(fixture[path]);
const first = buildBeta("v0.2.0-beta.1", read);
const second = buildBeta("v0.2.0-beta.2", read);
const manifest = JSON.parse(first.manifest);

test("version from tag and fixed private update URLs", () => {
  assert.throws(() => buildBeta("v0.2.0/latest", read));
  assert.equal(manifest.id, "ptr1e-etiquetas-es");
  assert.equal(manifest.version, "0.2.0-beta.1");
  assert.equal(manifest.manifest, "http://127.0.0.1:39137/ptr1e/module.json");
  assert.equal(manifest.download, "http://127.0.0.1:39137/ptr1e/v0.2.0-beta.1.zip");
});

test("archive contains only the module files and generated manifest", () => {
  const zip = first.archive;
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 4);
  const files = {};
  let position = 0;
  while (position < zip.readUInt32LE(end + 16)) {
    assert.equal(zip.readUInt32LE(position), 0x04034b50);
    const nameStart = position + 30;
    const bodyStart = nameStart + zip.readUInt16LE(position + 26);
    const bodyEnd = bodyStart + zip.readUInt32LE(position + 18);
    const body = zip.subarray(bodyStart, bodyEnd);
    assert.equal(crc32(body), zip.readUInt32LE(position + 14));
    files[zip.toString("utf8", nameStart, bodyStart)] = body.toString();
    position = bodyEnd;
  }
  assert.deepEqual(files, Object.fromEntries(Object.entries({
    ...fixture, "module.json": first.manifest, "LEEME.txt": "Beta 0.2.0-beta.1"
  }).map(([name, body]) => ["ptr1e-etiquetas-es/" + name, body])));
});

test("HTTP fallback, version pinning, and request boundaries", async t => {
  let next;
  const server = createBridge(() => {
    if (!next) throw new Error("offline");
    return next;
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  function get(path, method = "GET", host = "127.0.0.1:39137") {
    return new Promise((resolve, reject) => {
      const req = request({ hostname: "127.0.0.1", port: server.address().port, path, method,
        headers: { host } }, response => {
        const chunks = [];
        response.on("data", chunk => chunks.push(chunk));
        response.on("end", () => resolve({ code: response.statusCode, body: Buffer.concat(chunks) }));
      });
      req.on("error", reject);
      req.end();
    });
  }
  const stable = "/ptr1e/module.json";
  assert.equal((await get(stable)).code, 503);
  next = first;
  assert.equal((await get(stable)).body.toString(), first.manifest);
  next = second;
  assert.equal((await get(stable)).body.toString(), second.manifest);
  next = undefined;
  assert.equal((await get(stable)).body.toString(), second.manifest);
  assert.deepEqual((await get("/ptr1e/v0.2.0-beta.1.zip")).body, first.archive);
  assert.equal((await get(stable, "HEAD")).body.length, 0);
  assert.equal((await get("/ptr1e/../module.json")).code, 404);
  assert.equal((await get(stable, "POST")).code, 405);
  assert.equal((await get(stable, "GET", "example.org")).code, 403);
});
