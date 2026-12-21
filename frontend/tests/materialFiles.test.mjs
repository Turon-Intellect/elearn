import test from "node:test";
import assert from "node:assert/strict";
import { materialConfig, formatFileSize, safeMaterialLink, validateMaterialInput } from "../src/utils/materialFiles.js";
test("software limit accommodates a 110 MB installer and differs from document limits", () => {
  assert.equal(materialConfig("software").max_bytes, 2 * 1024 ** 3);
  assert.equal(materialConfig("literature").max_bytes, 100 * 1024 ** 2);
  assert.doesNotThrow(() => validateMaterialInput({ kind: "software", file: { name: "postgresql.exe", size: 110 * 1024 ** 2 } }));
  assert.throws(() => validateMaterialInput({ kind: "software", file: { name: "too-big.exe", size: 2 * 1024 ** 3 + 1 } }), /2 GB/);
});
test("server policy overrides the displayed and validated upload limit", () => {
  const policy = { software: { extensions: [".exe"], max_bytes: 512 * 1024 ** 2 } };
  assert.equal(formatFileSize(materialConfig("software", policy).max_bytes), "512 MB");
  assert.throws(() => validateMaterialInput({ kind: "software", file: { name: "large.exe", size: 600 * 1024 ** 2 } }, policy), /512 MB/);
});
test("file, link, or lecture text can provide the material content", () => {
  assert.doesNotThrow(() => validateMaterialInput({ kind: "software", external_url: "https://www.postgresql.org/download/" }));
  assert.doesNotThrow(() => validateMaterialInput({ kind: "lecture", lecture_text: "Local notes" }));
  assert.doesNotThrow(() => validateMaterialInput({ kind: "software", existingFile: true }));
  assert.throws(() => validateMaterialInput({ kind: "software" }), /Fayl yoki havola/);
});
test("active schemes and embedded credentials are not exposed as clickable links", () => {
  for (const value of ["javascript:alert(1)", "data:text/html,test", "file:///C:/test.exe", "ftp://example.org/file", "https://user:pass@example.org/", "//example.org/path"]) assert.equal(safeMaterialLink(value), null);
  assert.equal(safeMaterialLink("http://203.0.113.10/programs/"), "http://203.0.113.10/programs/");
});
test("programs use their own extension allowlist and original file size label", () => {
  assert.throws(() => validateMaterialInput({ kind: "literature", file: { name: "program.exe", size: 500 } }), /formatlar/);
  assert.equal(formatFileSize(2 * 1024 ** 3), "2 GB");
  assert.equal(formatFileSize(110 * 1024 ** 2), "110 MB");
});
