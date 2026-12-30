// Não precisa instalar nada: usa só o Node.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import vm from "node:vm";
import { dentroDaRaiz, RAIZ, servir } from "./servidor.js";

const ler = (nome) => readFileSync(join(RAIZ, nome), "utf8");
const html = ler("index.html"), css = ler("style.css");

test("os arquivos JavaScript não têm erro de sintaxe", () => {
  for (const nome of ["app.js", "retrato.js"]) execFileSync(process.execPath, ["--check", join(RAIZ, nome)]);
});

test("retrato.js entrega uma grade completa", () => {
  const r = vm.runInNewContext(ler("retrato.js") + ";RETRATO");
  assert.ok(r.colunas > 0);
  assert.ok(r.brilho.length > 0);
  assert.ok(r.brilho.every((linha) => linha.length === r.colunas && /^[0-9a-f]+$/.test(linha)));
});

test("retrato.js é carregado antes de app.js", () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ["retrato.js", "app.js"]);
});

test("todo arquivo citado no HTML e no CSS existe", () => {
  const citados = [
    ...[...html.matchAll(/(?:src|href|poster)="([^"#:]+)"/g)].map((m) => m[1]),
    ...[...css.matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]),
  ].filter((c) => !c.startsWith("data:"));
  assert.ok(citados.length > 5);
  assert.deepEqual(citados.filter((c) => !existsSync(join(RAIZ, c))), []);
});

test("todo link interno aponta para uma seção que existe", () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links.filter((l) => !ids.has(l)), []);
});

test("nenhum número de telefone foi publicado", () => {
  for (const nome of ["index.html", "app.js", "README.md"]) {
    const texto = ler(nome);
    assert.doesNotMatch(texto, /tel:|wa\.me/i, nome);
    assert.doesNotMatch(texto, /\(?\b\d{2}\)?[ .-]?9\d{4}[ .-]?\d{4}\b/, nome);
  }
});

test("o servidor de testes só entrega arquivos do site", async (t) => {
  assert.ok(dentroDaRaiz(RAIZ, join(RAIZ, "assets", "icone.svg")));
  assert.ok(!dentroDaRaiz(RAIZ, RAIZ));
  assert.ok(!dentroDaRaiz(RAIZ, dirname(RAIZ)));
  assert.ok(!dentroDaRaiz(join(RAIZ, "site"), join(RAIZ, "site-copia", "x.txt")), "pasta vizinha com nome parecido");

  // Um arquivo que existe de verdade fora da raiz: se o servidor deixar escapar, a resposta é 200.
  const fora = mkdtempSync(join(tmpdir(), "portfolio-"));
  writeFileSync(join(fora, "segredo.txt"), "fora do site");
  const fuga = "/" + relative(RAIZ, join(fora, "segredo.txt")).replaceAll("\\", "/");
  const site = await servir();
  t.after(() => { site.fechar(); rmSync(fora, { recursive: true }); });
  // Pedido direto, porque fetch e navegador arrumam o ".." antes de enviar.
  const pedir = (path) => new Promise((ok, erro) => {
    request(site.url, { path }, (res) => { res.resume(); ok(res.statusCode); }).on("error", erro).end();
  });
  assert.equal(await pedir("/"), 200);
  assert.equal(await pedir("/assets/icone.svg?v=1"), 200);
  for (const path of [fuga, fuga.replaceAll("..", "%2e%2e"), fuga.replaceAll("../", "..%2f"), "/assets/.." + fuga, "/../", "/.gitignore", "/.git/HEAD", "/%", "/%00"])
    assert.equal(await pedir(path), 404, path);
});

test("a política de segurança só aceita arquivos do próprio site", () => {
  const { headers } = JSON.parse(ler("vercel.json")).headers[0];
  const csp = headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe|\*/);
});
