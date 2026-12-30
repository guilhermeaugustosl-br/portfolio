// Abre o site em um navegador de verdade. "todo" marca um problema conhecido da auditoria:
// o teste roda e aparece no relatório, mas não reprova. Ao corrigir o problema, apague o "todo".
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { servir } from "./servidor.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let site, navegador;
before(async () => { site = await servir(); navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); site?.fechar(); });

async function abrir(t, { largura = 1280, altura = 800, calmo = true, bloquear, contraste, data } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, reducedMotion: calmo ? "reduce" : "no-preference", ...(contraste && { forcedColors: "active", colorScheme: contraste }) });
  t.after(() => contexto.close());
  const pagina = await contexto.newPage();
  pagina.erros = [];
  pagina.on("pageerror", (e) => pagina.erros.push(e.message));
  pagina.on("console", (m) => { if (m.type() === "error") pagina.erros.push(m.text()); });
  if (data) await pagina.clock.setFixedTime(new Date(data));
  if (bloquear) await pagina.route("**/" + bloquear, (r) => r.abort());
  await pagina.goto(site.url, { waitUntil: "load" });
  return pagina;
}
const veredito = (p) => p.locator(".veredito").textContent();
const ataque = (p, i) => p.locator(".quem button").nth(i).click();
// Fotografa o retrato enquanto o mouse passa por ele e devolve quantas imagens diferentes apareceram.
// 1 quer dizer parado. Compara o que está desenhado, sem depender de como o código desenha.
async function imagensDoRetrato(p) {
  const tela = p.locator("#hex"), caixa = await tela.boundingBox();
  const vistas = new Set();
  for (let i = 0; i <= 8; i++) {
    await p.mouse.move(caixa.x + caixa.width * (0.2 + 0.07 * i), caixa.y + caixa.height * 0.4);
    await p.waitForTimeout(100);
    vistas.add(await tela.evaluate((c) => c.toDataURL()));
  }
  return vistas.size;
}
// Espera o retrato aparecer: uma tela vazia também ficaria "parada".
const retratoPronto = (p) => p.waitForFunction(() => {
  const c = document.querySelector("#hex"), { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
  let pintados = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) pintados++;
  return pintados > data.length / 4 * 0.05;
});

test("a página abre sem erro e monta as partes interativas", async (t) => {
  const p = await abrir(t);
  assert.deepEqual(p.erros, []);
  assert.ok(await p.locator("#retrato").isVisible());
  assert.ok(await p.locator(".opcoes button").count() > 0);
  assert.equal(await p.locator(".quem button").count(), 8);
  assert.equal(await p.locator(".portas button").count(), 9);
});

test("o site continua funcionando se retrato.js não carregar", async (t) => {
  const p = await abrir(t, { bloquear: "retrato.js" });
  // O único erro aceito é o do próprio arquivo bloqueado.
  assert.deepEqual(p.erros.filter((e) => !e.startsWith("Failed to load resource")), []);
  assert.equal(await p.locator("#retrato").isVisible(), false, "a legenda e o botão do retrato não podem sobrar sozinhos");

  await p.locator(".opcoes button").nth(1).click();
  assert.equal(await p.locator("#caminho").getAttribute("href"), "#pessoas");
  assert.equal(await p.locator(".quem button").count(), 8);
  const antes = await veredito(p);
  await p.getByRole("switch", { name: antes.replace("Parou em: ", ""), exact: true }).click();
  assert.notEqual(await veredito(p), antes);
  await p.locator("#aba-rede").click();
  assert.ok(await p.locator("#exp-rede").isVisible());
  assert.ok(await p.locator(".atalhos button").count() > 0);

  const celular = await abrir(t, { largura: 390, altura: 844, bloquear: "retrato.js" });
  const topo = await celular.locator(".topo").boundingBox(), nome = await celular.locator("h1").boundingBox();
  assert.ok(nome.y >= topo.y + topo.height, "o nome ficou atrás do menu do topo");
});

test("simulador: a barreira segura, desligada deixa passar e religada volta a segurar", async (t) => {
  const p = await abrir(t);
  let mudaram = 0;
  for (let i = 0; i < 8; i++) {
    await ataque(p, i);
    const antes = await veredito(p);
    assert.ok(antes);
    if (!antes.startsWith("Parou em: ")) continue;
    await p.getByRole("switch", { name: antes.slice(10), exact: true }).click();
    assert.notEqual(await veredito(p), antes);
    mudaram++;
    await p.locator("#religar").click();
    assert.equal(await veredito(p), antes);
  }
  assert.ok(mudaram >= 6, `só ${mudaram} ataques foram barrados`);
});

for (const [largura, altura] of [[390, 667], [390, 812], [812, 375]]) {
  test(`simulador: o resultado acompanha as barreiras em ${largura} x ${altura}`, async (t) => {
    const p = await abrir(t, { largura, altura });
    const chaves = await p.locator(".portas button").all(), menu = await p.locator(".secoes").boundingBox();
    const conferir = async (nome) => {
      const v = await p.locator(".veredito").boundingBox(), c = await p.locator(":focus").boundingBox();
      assert.ok(v.y >= 59 && v.y + v.height <= menu.y, `${nome}: resultado de ${Math.round(v.y)} a ${Math.round(v.y + v.height)}`);
      const lado = v.x + v.width <= c.x || c.x + c.width <= v.x;
      assert.ok(lado || c.y >= v.y + v.height, `${nome}: o resultado cobre a barreira`);
    };
    for (const chave of chaves) {
      const nome = await chave.getAttribute("aria-label");
      await chave.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await chave.click();
      await conferir(nome);
      await chave.click();
    }
    // De baixo para cima pelo teclado, a barreira em foco para abaixo do resultado.
    for (let i = chaves.length - 2; i >= 0; i--) {
      await p.keyboard.press("Shift+Tab");
      await conferir(`Shift+Tab ${i}`);
    }
  });
}

test("menu: cada link leva à sua seção e fica marcado", async (t) => {
  const p = await abrir(t);
  for (const alvo of ["projeto", "seguranca", "historia", "futuro", "contato"]) {
    await p.locator(`.secoes a[href="#${alvo}"]`).click();
    await p.waitForFunction((a) => document.querySelector(".secoes [aria-current]")?.hash === "#" + a, alvo, { timeout: 3000 });
  }
});

// 640 x 400 equivale a uma janela de 1280 x 800 com zoom de 200%.
for (const [largura, altura] of [[1280, 800], [390, 812]]) {
  test(`menu: marca só a seção que está na tela em ${largura} x ${altura}`, async (t) => {
    const p = await abrir(t, { largura, altura });
    // Riscos e Pessoas não têm item no menu: nelas, nada fica marcado.
    const esperado = { inicio: [], projeto: ["#projeto"], seguranca: ["#seguranca"], riscos: [], historia: ["#historia"], pessoas: [], futuro: ["#futuro"], contato: ["#contato"] };
    assert.deepEqual(await p.locator("main > section").evaluateAll((s) => s.map((x) => x.id)), Object.keys(esperado));
    // Desce e volta: a marca também precisa sair quando a pessoa sobe.
    for (const id of [...Object.keys(esperado), ...Object.keys(esperado).reverse()]) {
      await p.locator("#" + id).evaluate((s) => scrollTo({ top: s.getBoundingClientRect().top + scrollY - 60, behavior: "instant" }));
      await p.waitForTimeout(80);
      assert.deepEqual(await p.locator(".secoes [aria-current]").evaluateAll((l) => l.map((a) => a.hash)), esperado[id], `em ${id}`);
    }
    assert.equal(await p.locator(".secoes a").count(), 5);
  });
}

for (const [largura, altura] of [[375, 812], [640, 400], [812, 375], [860, 812], [1280, 800]]) {
  test(`menu: não cobre o item em foco em ${largura} x ${altura}`, async (t) => {
    const p = await abrir(t, { largura, altura });
    const cobertos = [];
    // Percorre a página inteira com Tab e volta com Shift+Tab.
    for (const tecla of ["Tab", "Shift+Tab"]) {
      let paradas = 0;
      for (; paradas < 150; paradas++) {
        await p.keyboard.press(tecla);
        const r = await p.evaluate(() => {
          const e = document.activeElement;
          if (e === document.body) return "fim";
          if (e.closest(".topo, .pular")) return null;
          const c = e.getBoundingClientRect();
          const topo = document.querySelector(".topo").getBoundingClientRect().bottom;
          const menu = document.querySelector(".secoes"), embaixo = getComputedStyle(menu).position === "fixed";
          const fundo = embaixo ? menu.getBoundingClientRect().top : innerHeight;
          // O contorno do foco tem 3 px e fica a 3 px do item: também não pode ficar atrás do menu.
          // Sem o menu, sobra 1 px para arredondamento da rolagem.
          const contorno = embaixo ? 6 : -1;
          // Um item maior que o espaço livre não cabe inteiro: basta começar dentro dele.
          const cabe = c.height + contorno * 2 <= fundo - topo;
          const visivel = cabe ? c.top - contorno >= topo && c.bottom + contorno <= fundo : c.top < fundo && c.bottom > topo;
          return visivel ? null : `${(e.getAttribute("aria-label") || e.textContent.trim() || e.id).slice(0, 30)} (${Math.round(c.top)} a ${Math.round(c.bottom)}, livre de ${Math.round(topo)} a ${Math.round(fundo)})`;
        });
        if (r === "fim") break;
        if (r) cobertos.push(`${tecla}: ${r}`);
      }
      assert.ok(paradas > 40 && paradas < 150, `${tecla} parou depois de ${paradas} itens`);
    }
    assert.deepEqual(cobertos, []);
  });
}

for (const [largura, altura] of [[320, 640], [375, 812], [768, 1024], [1280, 800], [1920, 1080]]) {
  test(`responsividade: ${largura} px sem rolagem lateral`, async (t) => {
    const p = await abrir(t, { largura, altura });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  });
}

test("sub-rede: um IP inválido não mantém o resultado anterior", async (t) => {
  const p = await abrir(t);
  await p.locator("#aba-rede").click();
  const ip = p.locator("#ip"), painel = p.locator("#exp-rede .ver"), valores = p.locator("#ficha dd");
  const valido = await painel.innerText(), altura = (await painel.boundingBox()).height;
  assert.match(valido, /192\.168\.10\.64\/26/);
  for (const errado of ["192.168.10.", "192.168.10.999", "abc", ""]) {
    await ip.fill(errado);
    assert.equal(await ip.getAttribute("aria-invalid"), "true");
    assert.notEqual(await p.locator("#ip-erro").innerText(), "");
    assert.deepEqual([...new Set(await valores.allInnerTexts())], ["–"], `"${errado}": a ficha manteve um resultado`);
    assert.doesNotMatch(await p.locator("#bits").innerText(), /[01]/, `"${errado}": os bits antigos continuam`);
    // Mexer no prefixo com o IP ainda errado também não pode trazer nada de volta.
    await p.locator("#prefixo").press("ArrowLeft");
    assert.doesNotMatch(await painel.innerText(), /\d+\.\d+/);
    await p.locator("#prefixo").press("ArrowRight");
    assert.ok(Math.abs((await painel.boundingBox()).height - altura) < 1, `"${errado}": o painel mudou de altura`);
  }
  await ip.fill("192.168.10.77");
  assert.equal(await painel.innerText(), valido);
  assert.equal(await p.locator("#ip-erro").innerText(), "");
});

for (const [largura, altura] of [[568, 320], [667, 375], [812, 375], [844, 390]]) {
  test(`responsividade: a abertura cabe no celular deitado em ${largura} x ${altura}`, async (t) => {
    const p = await abrir(t, { largura, altura });
    const topo = await p.locator(".topo").boundingBox(), menu = await p.locator(".secoes").boundingBox();
    const conferir = async (seletor) => {
      const c = await p.locator(seletor).boundingBox();
      assert.ok(c.y >= topo.y + topo.height && c.y + c.height <= menu.y + 1, `${seletor}: de ${Math.round(c.y)} a ${Math.round(c.y + c.height)}, menu em ${Math.round(menu.y)}`);
    };
    await conferir("#nome");
    await conferir(".quadro");
    // A frase muda conforme a resposta do visitante: todas precisam caber.
    for (const opcao of [null, ...await p.locator(".opcoes button").all()]) {
      if (opcao) await opcao.click();
      await p.evaluate(() => scrollTo(0, 0));
      await conferir("#frase");
    }
  });
}

for (const largura of [375, 1280]) {
  test(`acessibilidade: nenhuma violação automática em ${largura} px`, async (t) => {
    const p = await abrir(t, { largura });
    await p.evaluate(AXE);
    const achados = [];
    for (const aba of await p.locator(".abas [role=tab]").all()) {
      await aba.click();
      const { violations } = await p.evaluate(() => axe.run());
      achados.push(...violations.map((v) => v.id));
    }
    assert.deepEqual(achados, []);
  });
}

test("teclado: as setas trocam as abas dos experimentos", async (t) => {
  const p = await abrir(t);
  await p.locator("#aba-hash").focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator("#aba-senha").getAttribute("aria-selected"), "true");
  assert.ok(await p.locator("#exp-senha").isVisible());
});

test("retrato: reage ao mouse quando o movimento é permitido", async (t) => {
  const p = await abrir(t, { calmo: false });
  await retratoPronto(p);
  await p.waitForTimeout(1500);
  const n = await imagensDoRetrato(p);
  assert.ok(n >= 5, `só ${n} imagens diferentes em 9`);
});

test("movimento reduzido: o retrato fica parado com o mouse em cima", async (t) => {
  const p = await abrir(t);
  await retratoPronto(p);
  assert.equal(await imagensDoRetrato(p), 1);
});

test("movimento reduzido: vale também quando é ligado durante a visita", async (t) => {
  const p = await abrir(t, { calmo: false });
  await retratoPronto(p);
  await p.waitForTimeout(1500);
  assert.ok(await p.locator("#espalhar").isVisible());
  // Liga a preferência com as partículas espalhadas, no meio do movimento.
  await p.locator("#espalhar").click();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(100);
  assert.equal(await imagensDoRetrato(p), 1, "o retrato continuou se movendo");
  assert.ok(await p.locator("#espalhar").isHidden(), "o botão que espalha o retrato continuou na tela");
  const parado = await p.locator("#hex").evaluate((c) => c.toDataURL());
  const calmo = await abrir(t);
  await retratoPronto(calmo);
  assert.equal(parado, await calmo.locator("#hex").evaluate((c) => c.toDataURL()), "o retrato parou fora do lugar");
  await p.emulateMedia({ reducedMotion: "no-preference" });
  assert.ok(await imagensDoRetrato(p) >= 5, "o retrato não voltou a reagir");
});

test("movimento reduzido: interrompe a abertura do retrato e do nome", async (t) => {
  const p = await abrir(t, { calmo: false });
  await p.waitForFunction(() => document.querySelector("#nome").textContent !== "Guilherme\nAugusto");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(100);
  assert.equal(await p.locator("#nome").textContent(), "Guilherme\nAugusto");
  await retratoPronto(p);
  assert.equal(await imagensDoRetrato(p), 1, "a abertura continuou");
  assert.deepEqual(p.erros, []);
});

test("movimento reduzido: pausa o vídeo que estava tocando", async (t) => {
  const p = await abrir(t, { calmo: false });
  const video = p.locator("#demo"), pausado = () => video.evaluate((v) => v.paused);
  await video.evaluate((v) => v.scrollIntoView({ block: "center", behavior: "instant" }));
  await p.locator("#tocar").click();
  await p.waitForFunction(() => !document.querySelector("#demo").paused);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(100);
  assert.equal(await pausado(), true);
  // Sair e voltar à seção não religa o vídeo sozinho.
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await p.waitForTimeout(200);
  await video.evaluate((v) => v.scrollIntoView({ block: "center", behavior: "instant" }));
  await p.waitForTimeout(300);
  assert.equal(await pausado(), true);
  assert.equal(await p.locator("#tocar").textContent(), "Reproduzir vídeo");
});

for (const contraste of ["dark", "light"]) {
  test(`alto contraste: nada importante depende só do fundo, em tema ${contraste}`, async (t) => {
    const p = await abrir(t, { contraste });
    assert.ok(await p.evaluate(() => matchMedia("(forced-colors: active)").matches));
    const foto = async (alvo) => (await alvo.screenshot()).toString("base64");
    // Compara o elemento com e sem o estado: se as fotos forem iguais, a pessoa não vê a diferença.
    const muda = async (nome, alvo, trocar) => {
      await alvo.scrollIntoViewIfNeeded();
      const antes = await foto(alvo);
      await trocar(alvo);
      assert.notEqual(await foto(alvo), antes, `${nome}: o estado não aparece`);
    };
    const inverter = (atributo) => (alvo) => alvo.evaluate((e, a) => e.setAttribute(a, e.getAttribute(a) !== "true"), atributo);
    await muda("seção atual no menu", p.locator(".secoes a").nth(1), inverter("aria-current"));
    await muda("opção da abertura", p.locator(".opcoes button").first(), inverter("aria-pressed"));
    await muda("cena do vídeo", p.locator(".cenas button").first(), inverter("aria-pressed"));
    await muda("ataque escolhido", p.locator(".quem button").nth(1), inverter("aria-pressed"));
    await muda("aba", p.locator(".abas button").nth(1), inverter("aria-selected"));
    await muda("chave", p.locator(".portas .chave").nth(2), (c) => c.evaluate((e) => e.parentElement.setAttribute("aria-checked", "false")));

    await p.locator("#aba-rede").click();
    const fundo = (seletor) => p.locator(seletor).first().evaluate((e) => getComputedStyle(e).backgroundColor);
    assert.equal(new Set([await fundo("#bits .b-rede"), await fundo("#bits .b-host"), await fundo("body")]).size, 3, "os bits de rede e de equipamento se confundem");

    // As barras da linha do tempo e da legenda são só fundo: escondê-las precisa mudar a foto.
    const barras = await p.locator(".trilhas li, .cores li").all(), fotos = [];
    assert.ok(barras.length > 8);
    for (const b of barras) fotos.push(await foto(b));
    await p.evaluate(() => document.styleSheets[0].insertRule(".trilhas li::before,.cores li::before{visibility:hidden!important}", document.styleSheets[0].cssRules.length));
    for (const [i, b] of barras.entries()) assert.notEqual(await foto(b), fotos[i], `barra ${i + 1} não aparece`);
  });
}

for (const largura of [1280, 390]) {
  test(`linha do tempo: "Hoje" acompanha a data da visita, com ${largura}px`, async (t) => {
    // Meses desde janeiro de 2019. Antes de 2027 e depois de 2029, a linha para nas pontas.
    for (const [data, mes] of [["2020-05-10T12:00", 96], ["2027-07-01T12:00", 102], ["2028-12-31T12:00", 120], ["2035-01-15T12:00", 131]]) {
      const p = await abrir(t, { largura, data });
      const m = await p.evaluate(() => {
        const trilhas = document.querySelector(".trilhas"), caixa = trilhas.getBoundingClientRect(), risco = getComputedStyle(trilhas, "::after");
        const barra = (nome) => { const b = getComputedStyle(document.querySelector(nome), "::before"); return { inicio: parseFloat(b.left), fim: parseFloat(b.left) + parseFloat(b.width) }; };
        return {
          mes: caixa.width / 132,
          linha: trilhas.matches(".fim") ? caixa.width - parseFloat(risco.right) : parseFloat(risco.left),
          lider: barra(".t-lider"), meta: barra(".t-meta"), sobra: document.documentElement.scrollWidth - innerWidth,
          rotulo: caixa.left + parseFloat(risco.left) + parseFloat(risco.width), tela: innerWidth,
        };
      });
      const perto = (a, b, oque) => assert.ok(Math.abs(a - b) < 1.5, `${data}: ${oque} em ${a}, esperado ${b}`);
      perto(m.linha, mes * m.mes, "linha de hoje");
      perto(m.lider.fim, m.linha, "fim da barra do cargo atual");
      perto(m.meta.inicio, m.linha + m.mes, "início da meta");
      assert.ok(m.rotulo <= m.tela && m.sobra <= 0, `${data}: "Hoje" sai da tela`);
      assert.deepEqual(p.erros, []);
    }
  });
}

test("textos: nada na página depende de um período que já terá passado", async (t) => {
  const texto = await (await abrir(t)).locator("main").textContent();
  assert.doesNotMatch(texto, /(primeiro|segundo|terceiro|quarto|quinto) semestre|em diante|de janeiro a abril/i);
});

test("RESENHA HUB: a página e o terminal avisam que dá para testar sem conta", async (t) => {
  const p = await abrir(t), TESTE = "https://resenhahub.com.br/#experimente";
  assert.equal(await p.getByRole("link", { name: "Testar o RESENHA HUB sem conta" }).getAttribute("href"), TESTE);
  assert.match(await p.locator("#projeto .fatos").textContent(), /simulação aberta, sem conta/);
  await p.locator(".terminal input").fill("projeto");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".terminal").getByRole("link", { name: "resenhahub.com.br" }).getAttribute("href"), TESTE);
});

test("laboratórios: são dois, separados, e cada um avisa que é da graduação, simulado e fictício", async (t) => {
  const labs = await (await abrir(t)).locator("#seguranca .laboratorio").allTextContents();
  assert.equal(labs.length, 2);
  for (const lab of labs) assert.match(lab, /graduação, (também )?em ambiente simulado \(Packet Tracer\) e com uma empresa fictícia/);
  assert.match(labs[0], /rotas estáticas/);
  assert.doesNotMatch(labs[0], /VLAN/);
  assert.match(labs[1], /VLANs/);
  assert.doesNotMatch(labs[1], /escritório/);
});

test("Linux: o texto cita a prática de permissões sem dizer que foi na graduação", async (t) => {
  const uso = await (await abrir(t)).locator("#exp-permissao .uso").textContent();
  assert.equal(uso, "Já pratiquei permissões de arquivos no Linux. Na graduação, instalei um Ubuntu Server em uma máquina virtual e verifiquei a rede pelo terminal.");
});

test("CCI: aparece nos três cargos, com os períodos certos, e nunca na seção de riscos", async (t) => {
  const p = await abrir(t);
  for (const [id, periodo] of [["monitor", "Set/2022 a abr/2025"], ["assist", "Abr/2025 a abr/2026"], ["lider", "Abr/2026 até hoje"]]) {
    assert.equal(await p.locator(`#d-${id}`).textContent(), `${periodo}CCI Gerenciamento de Riscos`);
  }
  assert.match(await p.locator(".capitulos").textContent(), /Operador de Monitoramento na CCI Gerenciamento de Riscos/);
  assert.doesNotMatch(await p.locator("#riscos").textContent(), /CCI/);
});

test("cursos: a página e o terminal citam o de sistemas operacionais, e os de liderança ficam em pessoas", async (t) => {
  const p = await abrir(t);
  assert.match(await p.locator("#futuro .listas").textContent(), /Operating Systems Basics/);
  assert.match(await p.locator("#pessoas").textContent(), /Treinamento de Liderança \(CCI\).*FGV.*Alura/);
  await p.locator(".terminal input").fill("cursos");
  await p.keyboard.press("Enter");
  assert.match(await p.locator("#saida").textContent(), /Redes, Hardware e Sistemas Operacionais \(Cisco\)/);
});

for (const [largura, arquivo] of [[1280, "demo-4k.mp4"], [390, "demo-1080.mp4"]]) {
  test(`vídeo: não baixa nada até a pessoa pedir, com ${largura}px`, async (t) => {
    const p = await abrir(t, { largura, calmo: false }), pedidos = [];
    p.on("request", (r) => { if (r.url().endsWith(".mp4")) pedidos.push(r.url()); });
    await p.reload({ waitUntil: "load" });
    const video = p.locator("#demo"), pausado = () => video.evaluate((v) => v.paused);
    const mostrar = () => video.evaluate((v) => v.scrollIntoView({ block: "center", behavior: "instant" }));
    await mostrar();
    await p.waitForTimeout(500);
    assert.deepEqual(pedidos, []);
    assert.equal(await pausado(), true);
    await p.locator("#tocar").click();
    await p.waitForFunction(() => document.querySelector("#demo").currentTime > 0.2);
    assert.ok(pedidos.length > 0 && pedidos.every((u) => u.endsWith(arquivo)), pedidos.join());
    // Fora da tela, pausa. Na volta, continua, porque a pessoa já tinha pedido.
    await p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await p.waitForFunction(() => document.querySelector("#demo").paused);
    await mostrar();
    await p.waitForFunction(() => !document.querySelector("#demo").paused);
    assert.deepEqual(p.erros, []);
  });
}

for (const calmo of [false, true]) {
  test(`vídeo: a cena escolhida abre mesmo antes de ele ter baixado${calmo ? ", sem tocar com movimento reduzido" : ""}`, async (t) => {
    const p = await abrir(t, { calmo }), cena = p.getByRole("button", { name: "Ver a vitória" });
    await cena.click();
    await p.waitForFunction(() => document.querySelector("#demo").currentTime >= 8.6);
    await p.waitForFunction(() => document.querySelectorAll(".cenas button")[2].getAttribute("aria-pressed") === "true");
    assert.equal(await p.locator("#demo").evaluate((v) => v.paused), calmo);
  });
}

test("retrato: descansa com o mouse parado e volta a reagir quando ele se move ou sai", async (t) => {
  const p = await abrir(t, { calmo: false });
  await p.addInitScript(() => {
    const original = window.requestAnimationFrame;
    window.quadros = 0;
    window.requestAnimationFrame = (f) => { window.quadros++; return original.call(window, f); };
  });
  await p.reload({ waitUntil: "load" });
  await retratoPronto(p);
  const tela = p.locator("#hex"), foto = () => tela.evaluate((c) => c.toDataURL());
  const quadros = async (ms) => { const n = await p.evaluate(() => window.quadros); await p.waitForTimeout(ms); return (await p.evaluate(() => window.quadros)) - n; };
  // Espera a abertura e o passeio pelo rosto acabarem.
  const descansar = async (quando) => {
    for (let i = 0; i < 25; i++) if (!(await quadros(200))) return;
    assert.fail(`o retrato não descansou ${quando}`);
  };
  await p.waitForTimeout(3000);
  await descansar("depois da abertura");
  const inteiro = await foto(), c = await tela.boundingBox();

  await p.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.4);
  assert.ok(await quadros(200) > 0, "não reagiu ao mouse");
  await descansar("com o mouse sobre o rosto");
  const aberto = await foto();
  assert.notEqual(aberto, inteiro, "o desvio sumiu quando o mouse parou");

  await p.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.5);
  assert.ok(await quadros(200) > 0, "não voltou a reagir");
  await descansar("depois de mover de novo");
  assert.notEqual(await foto(), aberto);

  await p.mouse.move(5, 300);
  await descansar("com o mouse longe do rosto");
  assert.equal(await foto(), inteiro, "o retrato não se recompôs");

  // Sair da abertura com o retrato já em descanso também precisa recompor o rosto.
  await p.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.4);
  await descansar("antes de sair");
  await p.locator("#inicio").dispatchEvent("pointerleave");
  await descansar("depois de sair");
  assert.equal(await foto(), inteiro, "o retrato ficou aberto depois que o mouse saiu");
  assert.deepEqual(p.erros, []);
});

test("abertura: o retrato é escrito aos poucos e termina igual, mesmo se for interrompido", async (t) => {
  // O teste passa os quadros à mão, para o resultado não depender da velocidade do computador.
  const manual = async () => {
    const p = await abrir(t, { calmo: false });
    await p.addInitScript(() => {
      let fila = [];
      window.escritos = 0;
      window.requestAnimationFrame = (f) => fila.push(f);
      window.passo = (t) => { const agora = fila; fila = []; window.escritos = 0; agora.forEach((f) => f(t)); return window.escritos; };
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...a) { window.escritos++; return original.apply(this, a); };
    });
    await p.reload({ waitUntil: "load" });
    // O retrato só fica do tamanho da área depois que a fonte carrega.
    await p.waitForFunction(() => document.querySelector("#hex").width !== 300);
    return p;
  };
  const foto = (p) => p.locator("#hex").evaluate((c) => c.toDataURL());
  const calmo = await abrir(t);
  await retratoPronto(calmo);
  const inteiro = await foto(calmo);
  const total = await calmo.evaluate(() => RETRATO.brilho.join("").replaceAll("0", "").length);

  const p = await manual();
  // São 1,3 s de abertura. O quadro seguinte já começa o passeio pelo rosto.
  const porQuadro = await p.evaluate(() => Array.from({ length: 83 }, (_, i) => window.passo(1000 + i * 16)));
  assert.ok(Math.max(...porQuadro) < total * 0.4, `um quadro escreveu ${Math.max(...porQuadro)} de ${total} caracteres`);
  assert.ok(await foto(p) === inteiro, "a abertura terminou com um retrato diferente");

  const q = await manual();
  await q.evaluate(() => { for (let i = 0; i < 30; i++) window.passo(1000 + i * 16); });
  assert.ok(await foto(q) !== inteiro, "a abertura já tinha acabado");
  await q.emulateMedia({ reducedMotion: "reduce" });
  await q.waitForTimeout(100);
  assert.ok(await foto(q) === inteiro, "a interrupção deixou o retrato incompleto");
  assert.deepEqual([...p.erros, ...q.erros], []);
});
