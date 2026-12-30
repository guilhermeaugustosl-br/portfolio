"use strict";
const $ = (seletor) => document.querySelector(seletor);
// A pessoa pode pedir menos movimento durante a visita: a preferência vale na hora, não só ao abrir.
const pedidoDeCalma = matchMedia("(prefers-reduced-motion: reduce)");
let semMovimento = pedidoDeCalma.matches;
pedidoDeCalma.addEventListener("change", () => { semMovimento = pedidoDeCalma.matches; });

/* Retrato: cada caractere vem da apresentação abaixo, convertida para hexadecimal.
   Parado, ele é uma imagem pronta. Com o mouse por cima, cada caractere vira uma partícula que desvia e volta.
   A grade vem de retrato.js. Se ela não carregar, o retrato fica invisível, mas guarda o lugar:
   no celular, é ele que afasta o nome do menu. O resto da página continua funcionando. */
if (typeof RETRATO === "undefined") $("#retrato").style.visibility = "hidden";
else {
  const BIO =
    "Oi! Sou o Guilherme, estudante de Segurança da Informação e Defesa Cibernética. " +
    "Enquanto estudo como proteger sistemas, construo produtos digitais usando IA, e o primeiro já está no ar. " +
    "Também sou Líder de Riscos em uma central de operações, onde acompanho a equipe, analiso riscos e tomo decisões em tempo real. ";
  const hex = [...new TextEncoder().encode(BIO)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  const area = $("#inicio"), quadro = $(".quadro"), tela = $("#hex"), botao = $("#espalhar");
  const ctx = tela.getContext("2d");
  const { colunas, brilho, ambar } = RETRATO;
  const linhas = brilho.length;
  const quente = ambar.map((l) => BigInt("0x" + l).toString(2).padStart(colunas, "0"));
  const CORES = ["#26e562", "#7dfaa5", "#e2ffea", "#ffb02e"], DIGITOS = "0123456789ABCDEF";
  const DURACAO = 1300;

  // Uma partícula por célula acesa do retrato.
  const pontos = [];
  for (let y = 0; y < linhas; y++) {
    for (let x = 0; x < colunas; x++) {
      const luz = parseInt(brilho[y][x], 16) / 15;
      if (luz < 0.05) continue;
      pontos.push({
        x, y, luz,
        cor: quente[y][x] === "1" ? 3 : luz > 0.88 ? 2 : luz > 0.6 ? 1 : 0,
        digito: DIGITOS.indexOf(hex[(y * colunas + x) % hex.length]),
        // Cada uma tem peso e giro próprios, para a nuvem não abrir como um círculo perfeito.
        leveza: 0.1 + Math.random() ** 1.5 * 2.1, giro: (Math.random() - 0.5) * 1.5, mola: 46 + Math.random() * 60,
        dx: 0, dy: 0, vx: 0, vy: 0,
      });
    }
  }

  let lado = 0, escala = 1, lx = 1, ly = 1;
  const parado = document.createElement("canvas"), letras = document.createElement("canvas");
  const borda = (n, passo) => Math.round(n * passo);

  const celula = (c, p, digito, forca, fundo) => {
    const x = borda(p.x, lx), y = borda(p.y, ly);
    c.fillStyle = CORES[p.cor];
    if (fundo) {
      // Um fundo leve em cada célula ajuda o rosto a aparecer entre os caracteres.
      c.globalAlpha = p.luz * 0.4;
      c.fillRect(x, y, borda(p.x + 1, lx) - x, borda(p.y + 1, ly) - y);
    }
    c.globalAlpha = forca;
    c.fillText(digito, p.x * lx, p.y * ly);
  };
  const fonte = (c) => { c.font = `800 ${ly * 1.02}px Mono, monospace`; c.textBaseline = "top"; };

  // Desenha a imagem pronta até a linha pedida. A abertura pede aos poucos, para não travar aparelhos lentos.
  let feitos = 0;
  const completar = (linha) => {
    if (feitos === pontos.length || pontos[feitos].y >= linha) return;
    const c = parado.getContext("2d");
    fonte(c);
    for (; feitos < pontos.length && pontos[feitos].y < linha; feitos++) {
      const p = pontos[feitos];
      celula(c, p, DIGITOS[p.digito], 0.08 + p.luz * 0.92, true);
    }
  };

  const preparar = () => {
    parado.width = tela.width;
    parado.height = tela.height;
    feitos = 0;
    // Os 16 dígitos em cada cor, já desenhados: mover uma partícula passa a ser copiar um pedacinho de imagem.
    letras.width = Math.ceil(lx * 1.3) * 16;
    letras.height = Math.ceil(ly * 1.2) * CORES.length;
    const l = letras.getContext("2d");
    fonte(l);
    CORES.forEach((cor, i) => {
      l.fillStyle = cor;
      [...DIGITOS].forEach((d, j) => l.fillText(d, j * Math.ceil(lx * 1.3), i * Math.ceil(ly * 1.2)));
    });
  };

  // Abertura: a leitura desce pelo retrato; o que acabou de chegar aparece embaralhado.
  // As linhas que já terminaram vêm da imagem pronta, e só as últimas 14 são escritas de novo.
  const revelar = (progresso) => {
    const frente = progresso * (linhas + 14);
    completar(frente - 14);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.drawImage(parado, 0, 0);
    fonte(ctx);
    for (let i = feitos; i < pontos.length; i++) {
      const p = pontos[i], chegou = frente - p.y;
      if (chegou < 0) break;
      const certo = chegou > 14 || chegou > (p.x * 7) % 14;
      celula(ctx, p, DIGITOS[certo ? p.digito : (Math.random() * 16) | 0], certo ? 0.08 + p.luz * 0.92 : 0.5, certo);
    }
    ctx.globalAlpha = 1;
  };

  const desenhar = () => {
    if (!lado) return; // Ainda sem tamanho na tela: o ResizeObserver desenha depois.
    completar(linhas);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.drawImage(parado, 0, 0);
    const fora = pontos.filter((p) => Math.abs(p.dx) + Math.abs(p.dy) > 0.6);
    for (const p of fora) {
      const x = borda(p.x, lx), y = borda(p.y, ly);
      ctx.clearRect(x, y, borda(p.x + 1, lx) - x, borda(p.y + 1, ly) - y);
    }
    const w = Math.ceil(lx * 1.3), h = Math.ceil(ly * 1.2);
    for (const p of fora) {
      const longe = Math.min((Math.abs(p.dx) + Math.abs(p.dy)) / (lado * 0.08), 1);
      ctx.globalAlpha = Math.min(1, 0.08 + p.luz * 0.92 + longe * 0.45);
      const cor = p.cor === 3 ? 3 : longe > 0.75 ? 2 : longe > 0.3 ? Math.max(1, p.cor) : p.cor;
      ctx.drawImage(letras, p.digito * w, cor * h, w, h, p.x * lx + p.dx * escala, p.y * ly + p.dy * escala, w, h);
    }
    ctx.globalAlpha = 1;
  };

  /* Movimento. A posição do mouse define para onde cada partícula quer ir, e uma mola a leva até lá e de volta. */
  let mouse = null, rodando = 0, antes = 0, pronto = false;
  // Devolve se alguma partícula ainda está a caminho. Com o mouse parado, todas chegam e a animação descansa.
  const mover = (dt) => {
    const alcance = lado * 0.17;
    let aCaminho = false;
    for (const p of pontos) {
      let alvoX = 0, alvoY = 0;
      if (mouse) {
        const ax = ((p.x + 0.5) / colunas) * lado - mouse.x, ay = ((p.y + 0.5) / linhas) * lado - mouse.y;
        const d2 = ax * ax + ay * ay;
        if (d2 < alcance * alcance) {
          const d = Math.sqrt(d2) || 1, perto = 1 - d / alcance, empurrao = perto * alcance * p.leveza;
          alvoX = ((ax - ay * p.giro) / d) * empurrao;
          alvoY = ((ay + ax * p.giro) / d) * empurrao;
        }
      }
      if (!alvoX && !alvoY && !p.dx && !p.dy && !p.vx && !p.vy) continue;
      const puxao = alvoX || alvoY ? p.mola * 2.2 : p.mola;
      p.vx += ((alvoX - p.dx) * puxao - p.vx * 9) * dt;
      p.vy += ((alvoY - p.dy) * puxao - p.vy * 9) * dt;
      p.dx += p.vx * dt;
      p.dy += p.vy * dt;
      if (!alvoX && !alvoY && Math.abs(p.dx) + Math.abs(p.dy) < 0.25 && Math.abs(p.vx) + Math.abs(p.vy) < 4) p.dx = p.dy = p.vx = p.vy = 0;
      if (Math.abs(alvoX - p.dx) + Math.abs(alvoY - p.dy) > 0.05 || Math.abs(p.vx) + Math.abs(p.vy) > 0.5) aCaminho = true;
    }
    return aCaminho;
  };
  const quadroAQuadro = (t) => {
    let resta = Math.min(t - antes, 48) / 1000, aCaminho = true;
    antes = t;
    for (; resta > 0; resta -= 0.008) aCaminho = mover(Math.min(resta, 0.008));
    desenhar();
    rodando = aCaminho ? requestAnimationFrame(quadroAQuadro) : 0;
  };
  const acordar = () => {
    if (rodando || !pronto || semMovimento) return;
    antes = performance.now();
    rodando = requestAnimationFrame(quadroAQuadro);
  };
  const espalhar = (cx, cy) => {
    if (!pronto || semMovimento) return;
    for (const p of pontos) {
      const ax = ((p.x + 0.5) / colunas) * lado - cx, ay = ((p.y + 0.5) / linhas) * lado - cy;
      const d = Math.hypot(ax, ay) || 1, forca = (lado * (0.9 + 2.1 * Math.random())) / (1 + (d / lado) * 2.6);
      p.vx += ((ax - ay * p.giro * 0.6) / d) * forca;
      p.vy += ((ay + ax * p.giro * 0.6) / d) * forca;
    }
    acordar();
  };

  let interagiu = false;
  // Depois da leitura, um passeio curto pelo rosto mostra que o retrato reage.
  const passeio = (t0) => {
    const passo = (t) => {
      if (interagiu || semMovimento) return;
      const p = Math.min(Math.max(t - t0, 0) / 1500, 1), s = p * p * (3 - 2 * p);
      mouse = p < 1 ? { x: lado * (0.2 + 0.62 * s), y: lado * (0.62 - 0.34 * Math.sin(Math.PI * s)) } : null;
      acordar();
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };
  let inicio = 0;
  const abrir = (t) => {
    if (pronto) return;
    inicio ||= t;
    const p = Math.min((t - inicio) / DURACAO, 1);
    if (p < 1) { revelar(1 - (1 - p) ** 2); requestAnimationFrame(abrir); return; }
    pronto = true;
    desenhar();
    passeio(t + 250);
  };
  const medir = () => {
    lado = quadro.clientWidth;
    escala = Math.min(devicePixelRatio || 1, 2);
    tela.width = tela.height = Math.round(lado * escala);
    lx = tela.width / colunas;
    ly = tela.height / linhas;
    preparar();
    if (pronto) { desenhar(); acordar(); }
  };
  document.fonts.load("800 12px Mono").catch(() => {}).then(() => {
    medir();
    new ResizeObserver(() => { if (quadro.clientWidth !== lado) medir(); }).observe(quadro);
    if (semMovimento) { pronto = true; desenhar(); }
    else requestAnimationFrame(abrir);
  });

  const local = (e) => {
    const c = quadro.getBoundingClientRect();
    return { x: e.clientX - c.left, y: e.clientY - c.top };
  };
  area.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || semMovimento) return;
    interagiu = true;
    mouse = local(e);
    acordar();
  });
  area.addEventListener("pointerleave", () => { if (interagiu) { mouse = null; acordar(); } });
  quadro.addEventListener("click", (e) => {
    interagiu = true;
    if (e.pointerType === "touch") mouse = null;
    const { x, y } = local(e);
    espalhar(x, y);
  });
  botao.hidden = semMovimento;
  pedidoDeCalma.addEventListener("change", () => {
    botao.hidden = semMovimento;
    if (!semMovimento || !lado) return;
    // Para tudo onde estiver, até a abertura, e mostra o retrato inteiro.
    cancelAnimationFrame(rodando);
    rodando = 0;
    mouse = null;
    for (const p of pontos) p.dx = p.dy = p.vx = p.vy = 0;
    pronto = true;
    desenhar();
  });
  botao.addEventListener("click", () => { interagiu = true; mouse = null; espalhar(lado * 0.5, lado * 0.45); });
}

/* O nome começa cifrado e se resolve letra por letra, junto com o retrato.
   Adaptado do DecoderText de Hamish Williams (github.com/HamishMW/portfolio), licença MIT. Veja creditos.txt. */
if (!semMovimento) {
  const alvo = $("#nome"), certo = [...alvo.textContent], HEX = "0123456789ABCDEF";
  let comeco = 0, ultimo = 0;
  const passo = (t) => {
    comeco ||= t;
    const posicao = semMovimento ? certo.length : ((t - comeco) / 1300) * certo.length;
    if (t - ultimo > 45) {
      ultimo = t;
      alvo.textContent = certo.map((c, i) => (i < posicao || c === "\n" ? c : HEX[(Math.random() * 16) | 0])).join("");
    }
    if (posicao < certo.length) requestAnimationFrame(passo);
    else alvo.textContent = certo.join("");
  };
  requestAnimationFrame(passo);
}

/* Menu: marca a seção que está na tela. Riscos e Pessoas não têm item, então nelas nada fica marcado. */
{
  const links = [...document.querySelectorAll(".secoes a")];
  const secoes = [...document.querySelectorAll("main > section")];
  let agendado = false;
  const marcar = () => {
    agendado = false;
    const linha = innerHeight * 0.4;
    const fim = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const atual = fim ? secoes.at(-1) : secoes.findLast((s) => s.getBoundingClientRect().top <= linha);
    links.forEach((a) => (a.hash === `#${atual?.id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  };
  addEventListener("scroll", () => { if (!agendado) { agendado = true; requestAnimationFrame(marcar); } }, { passive: true });
  marcar();
}

/* Abertura: a frase e o caminho mudam conforme quem está visitando. */
{
  const VISITAS = [
    ["Te conhecer", "Estudo como proteger sistemas e construo produtos digitais usando IA.", "#projeto", "Ver o que já construí"],
    ["Recrutar", "Lidero uma equipe de riscos, curso Cibersegurança e já coloquei um produto no ar.", "#pessoas", "Ver como eu lidero"],
    ["Falar de segurança", "Comecei protegendo cargas. Agora estudo como proteger dados e sistemas.", "#seguranca", "Tentar passar pelas barreiras"],
    ["Falar de produto", "Parto de um problema que conheço de perto. A IA escreve o código, e eu decido o rumo.", "#projeto", "Ver o RESENHA HUB"],
  ];
  const frase = $("#frase"), caminho = $("#caminho"), opcoes = $(".opcoes");
  const botoes = VISITAS.map(([nome, texto, destino, rotulo], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.setAttribute("aria-pressed", i === 0);
    b.addEventListener("click", () => {
      botoes.forEach((outro) => outro.setAttribute("aria-pressed", outro === b));
      frase.textContent = texto;
      caminho.href = destino;
      caminho.textContent = rotulo;
      frase.classList.remove("troca");
      void frase.offsetWidth;
      frase.classList.add("troca");
    });
    opcoes.append(b);
    return b;
  });
}

/* Vídeo: só baixa e toca quando a pessoa pede. Fora da tela, pausa; na volta, continua de onde estava. */
{
  const video = $("#demo"), botao = $("#tocar");
  let pausadoPelaPessoa = true;
  const rotulo = () => { botao.textContent = video.paused ? "Reproduzir vídeo" : "Pausar vídeo"; };
  video.addEventListener("play", rotulo);
  video.addEventListener("pause", rotulo);
  botao.addEventListener("click", () => {
    pausadoPelaPessoa = !video.paused;
    video.paused ? video.play().catch(() => {}) : video.pause();
  });
  // Cada botão leva o vídeo ao começo de uma cena.
  const CENAS = [["Marcar horário", 0], ["Sortear times", 3.9], ["Ver a vitória", 8.6], ["Conferir o ranking", 12]];
  let destino;
  const irPara = (segundo) => {
    if (video.readyState) { video.currentTime = segundo; return; }
    // Antes do primeiro pedido nada foi baixado: espera o vídeo abrir para mudar de cena.
    if (destino === undefined) {
      video.addEventListener("loadedmetadata", () => { video.currentTime = destino; }, { once: true });
      if (video.networkState !== video.NETWORK_LOADING) { video.preload = "metadata"; video.load(); }
    }
    destino = segundo;
  };
  const botoes = CENAS.map(([nome, segundo]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.addEventListener("click", () => {
      irPara(segundo + 0.01);
      if (!semMovimento) { pausadoPelaPessoa = false; video.play().catch(() => {}); }
    });
    $(".cenas").append(b);
    return b;
  });
  const cena = () => {
    const atual = CENAS.findLastIndex(([, s]) => video.currentTime >= s);
    botoes.forEach((b, i) => b.setAttribute("aria-pressed", i === atual));
  };
  video.addEventListener("timeupdate", cena);
  video.addEventListener("seeked", cena);
  cena();
  const observador = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !pausadoPelaPessoa) video.play().catch(() => {});
    else video.pause();
  }, { threshold: 0.35 });
  observador.observe(video);
  pedidoDeCalma.addEventListener("change", () => { if (semMovimento) { pausadoPelaPessoa = true; video.pause(); } });
}

/* Simulação das barreiras. Cada ataque enfrenta só as barreiras do seu caminho, em ordem.
   A primeira que estiver ligada e souber segurar aquele ataque encerra a tentativa. */
{
  const BARREIRAS = {
    captcha: ["CAPTCHA", "Separa pessoas de robôs"],
    limite: ["Limite de tentativas", "Trava quem erra a senha demais"],
    convite: ["Convite", "Só cria conta quem foi chamado"],
    vazadas: ["Senhas vazadas", "Recusa senha que já apareceu em vazamento"],
    dois: ["Dois fatores", "Pede um código do celular além da senha"],
    papel: ["Papel da conta", "Confere o que cada pessoa pode fazer"],
    navegador: ["Regras do navegador", "Só roda script que o site autorizou"],
    banco: ["Regras no banco", "Cada tabela confere quem está pedindo"],
    auditoria: ["Auditoria", "Registra quem fez o quê"],
  };
  // caminho: barreiras que o ataque enfrenta. segura: o que acontece quando cada uma o detém.
  const ATAQUES = [
    {
      nome: "Um robô com senhas vazadas",
      golpe: "Credential stuffing: testar em um site as senhas que vazaram de outro.",
      licao: "Repetir senha transforma o vazamento de um site no problema de todos.",
      caminho: ["captcha", "limite", "vazadas", "dois"],
      segura: {
        captcha: "O robô nem chega à senha. O CAPTCHA segura o acesso automático logo na entrada.",
        limite: "Sem o CAPTCHA, o robô começa a testar. Depois de alguns erros, novas tentativas ficam bloqueadas.",
        vazadas: "O robô testa à vontade, mas a lista dele não serve: senhas que já vazaram foram recusadas no cadastro.",
        dois: "Uma das senhas funciona. Falta o código do celular, que o robô não tem.",
      },
      passou: "O robô acha uma senha repetida e entra na conta. Foi preciso desligar quatro barreiras para isso.",
    },
    {
      nome: "Alguém chutando senhas",
      golpe: "Força bruta: tentar uma senha atrás da outra até acertar.",
      licao: "Não basta a senha ser boa. O sistema precisa perceber que alguém está insistindo.",
      caminho: ["captcha", "limite", "dois"],
      segura: {
        limite: "É uma pessoa, então o CAPTCHA deixa passar. Depois de algumas senhas erradas, a conta para de aceitar tentativas por um tempo.",
        dois: "Com tempo de sobra, a pessoa acerta a senha. Sem o celular do dono, ela para aqui.",
      },
      passou: "Sem limite e sem segundo fator, é só uma questão de tempo até acertar.",
    },
    {
      nome: "Quem roubou a senha de um admin",
      golpe: "Phishing: uma página falsa convence a pessoa a entregar a própria senha.",
      licao: "Uma senha certa não prova quem está digitando. Por isso o admin precisa de um segundo fator.",
      caminho: ["captcha", "limite", "vazadas", "dois", "papel", "auditoria"],
      segura: {
        dois: "A senha está certa, e as primeiras barreiras não têm do que desconfiar. O código do celular segura a tentativa.",
      },
      passou: "Para o sistema, é o admin de verdade. A auditoria não impede, mas mostra depois o que foi feito e quando.",
      semRastro: "Para o sistema, é o admin de verdade. Sem a auditoria, ninguém consegue reconstruir o que foi feito.",
    },
    {
      nome: "Um curioso sem convite",
      golpe: "Acesso não autorizado: entrar em um lugar fechado porque a porta parecia aberta.",
      licao: "Quanto menos gente pode chegar até o sistema, menos há para defender.",
      caminho: ["captcha", "convite", "papel"],
      segura: {
        convite: "Não basta encontrar o site. Sem convite, não existe conta para entrar.",
        papel: "A pessoa cria uma conta, mas ela nasce como jogador comum. O painel de administração continua fechado.",
      },
      passou: "Qualquer pessoa cria uma conta e chega ao painel de administração.",
    },
    {
      nome: "Um jogador que quer ser admin",
      golpe: "Escalonamento de privilégio: usar uma conta comum para fazer o que só o admin pode.",
      licao: "Menor privilégio: cada pessoa recebe só o acesso de que precisa.",
      caminho: ["papel", "banco"],
      segura: {
        papel: "A conta é válida, mas o papel de jogador não permite essa ação. O servidor confere isso a cada pedido.",
        banco: "O site deixou passar, mas a pessoa ainda tenta gravar direto no banco, e ele não aceita.",
      },
      passou: "O jogador vira admin sozinho. O login funcionou, e mesmo assim o sistema falhou.",
    },
    {
      nome: "Quem pula o site e vai ao banco",
      golpe: "Acesso direto à API: ignorar as telas e pedir os dados na fonte.",
      licao: "Esconder um botão não é segurança. A regra precisa estar perto do dado.",
      caminho: ["banco"],
      segura: {
        banco: "As barreiras do site ficaram para trás, porque a pessoa nem passou por ele. O banco confere o pedido e recusa.",
      },
      passou: "Os dados saem sem que nenhuma tela do site seja aberta. As outras barreiras não ajudam aqui.",
    },
    {
      nome: "Um script escondido na página",
      golpe: "XSS: fazer o navegador da vítima rodar um código que não é do site.",
      licao: "Tudo o que uma pessoa digita é texto, e nunca deve virar código.",
      caminho: ["navegador"],
      segura: {
        navegador: "O navegador recebe a lista do que pode rodar. Esse script não está nela e é bloqueado.",
      },
      passou: "O script roda na página de quem está logado e age no lugar da pessoa, sem precisar da senha.",
    },
    {
      nome: "Um admin de verdade",
      legitimo: true,
      golpe: "Não é um ataque. É o uso normal, que a segurança também precisa permitir.",
      licao: "Quem tem mais acesso também deixa mais rastro.",
      caminho: ["captcha", "limite", "vazadas", "dois", "papel", "banco", "auditoria"],
      segura: {},
      passou: "O admin passa por todas as barreiras, faz o trabalho e a ação fica registrada.",
      semRastro: "O admin trabalha normalmente, mas ninguém sabe depois quem mudou o quê.",
    },
  ];
  const lista = $(".portas"), grupo = $(".quem"), laudo = $(".laudo"), religar = $("#religar");
  const ligada = Object.fromEntries(Object.keys(BARREIRAS).map((id) => [id, true]));
  let atual = 0, espera = [];

  const linhas = Object.entries(BARREIRAS).map(([id, [nome, texto]]) => {
    const li = document.createElement("li"), b = document.createElement("button");
    const rotulo = document.createElement("b"), desc = document.createElement("span"), estado = document.createElement("i"), chave = document.createElement("u");
    b.type = "button";
    b.setAttribute("role", "switch");
    b.setAttribute("aria-label", nome);
    rotulo.textContent = nome;
    desc.textContent = texto;
    estado.className = "estado";
    chave.className = "chave";
    b.append(rotulo, desc, estado, chave);
    b.addEventListener("click", () => { ligada[id] = !ligada[id]; simular(true); });
    li.append(b);
    lista.append(li);
    return { id, li, b, estado };
  });

  const simular = (comMovimento) => {
    const a = ATAQUES[atual];
    const parou = a.caminho.find((id) => ligada[id] && a.segura[id]);
    const semRastro = !parou && a.semRastro && !ligada.auditoria;
    espera.forEach(clearTimeout);
    espera = [];
    [...grupo.children].forEach((b, i) => b.setAttribute("aria-pressed", i === atual));
    lista.classList.toggle("legitimo", !!a.legitimo);

    let ordem = 0, encerrado = false, faltam = a.caminho.length;
    for (const { id, li, b, estado } of linhas) {
      const enfrenta = a.caminho.includes(id) && !encerrado;
      let classe = "", texto = "";
      if (!ligada[id]) { classe = enfrenta ? "aberta" : "fora"; texto = "Desligada"; }
      else if (id === parou) { classe = "segurou"; texto = "Segurou"; }
      else if (enfrenta && id === "auditoria") { classe = "registrou"; texto = "Registrou"; }
      else if (enfrenta) { classe = "passou"; texto = a.legitimo ? "Liberou" : "Passou"; }
      else { classe = "fora"; texto = encerrado && a.caminho.includes(id) ? "Nem chegou aqui" : "Fora do caminho"; }
      if (a.caminho.includes(id)) faltam--;
      // A linha do ataque continua por trás das barreiras que ele contorna no meio do caminho.
      else if (!encerrado && faltam && faltam < a.caminho.length) classe += " desvio";
      if (id === parou) encerrado = true;
      b.setAttribute("aria-checked", ligada[id]);
      const marcar = () => { li.className = classe; estado.textContent = texto; };
      if (comMovimento && !semMovimento && enfrenta) {
        li.className = "";
        estado.textContent = "";
        espera.push(setTimeout(marcar, ordem++ * 110));
      } else marcar();
    }

    laudo.classList.toggle("caiu", !parou && !a.legitimo);
    $(".veredito").textContent = parou ? `Parou em: ${BARREIRAS[parou][0]}` : a.legitimo ? (semRastro ? "Entrou, sem registro" : "Entrou, como deveria") : "Conseguiu passar";
    $(".relato").textContent = parou ? a.segura[parou] : semRastro ? a.semRastro : a.passou;
    $(".nome-golpe").textContent = a.golpe;
    $(".licao").textContent = a.licao;
    religar.disabled = Object.values(ligada).every(Boolean);
  };
  ATAQUES.forEach(({ nome }, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.addEventListener("click", () => { atual = i; simular(true); });
    grupo.append(b);
  });
  religar.addEventListener("click", () => {
    for (const id in ligada) ligada[id] = true;
    simular(true);
    grupo.children[atual].focus({ preventScroll: true });
  });
  atual = 2;
  simular(false);
}

/* Bancada: quatro experimentos. Nada é enviado nem guardado. */
{
  const abas = [...document.querySelectorAll(".abas [role=tab]")];
  const abrir = (aba) => abas.forEach((a) => {
    const ativa = a === aba;
    a.setAttribute("aria-selected", ativa);
    a.tabIndex = ativa ? 0 : -1;
    $("#" + a.getAttribute("aria-controls")).hidden = !ativa;
  });
  abas.forEach((a, i) => {
    a.addEventListener("click", () => abrir(a));
    a.addEventListener("keydown", (e) => {
      const passo = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[e.key];
      if (passo === undefined) return;
      e.preventDefault();
      const nova = abas[(passo + abas.length) % abas.length];
      abrir(nova);
      nova.focus();
    });
  });
  abrir(abas[0]);

  // Hash: SHA-256 calculado pelo próprio navegador.
  {
    const a = $("#hash-a"), b = $("#hash-b");
    const resumo = async (texto) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)))];
    const hex = (bytes) => bytes.map((n) => n.toString(16).padStart(2, "0")).join("");
    let pedido = 0;
    const calcular = async () => {
      const meu = ++pedido;
      const [x, y] = await Promise.all([resumo(a.value), resumo(b.value)]);
      if (meu !== pedido) return;
      const hx = hex(x), hy = hex(y);
      $("#hash-1").textContent = hx;
      const alvo = $("#hash-2");
      alvo.replaceChildren(...[...hy].map((c, i) => {
        if (c === hx[i]) return document.createTextNode(c);
        const m = document.createElement("mark");
        m.textContent = c;
        return m;
      }));
      const bits = x.reduce((soma, n, i) => soma + (n ^ y[i]).toString(2).replaceAll("0", "").length, 0);
      $("#hash-veredito").textContent = bits ? `Mensagem alterada: ${bits} dos 256 bits mudaram.` : "Mensagem intacta: os dois hashes são iguais.";
    };
    if (globalThis.crypto?.subtle) {
      a.addEventListener("input", calcular);
      b.addEventListener("input", calcular);
      calcular();
    } else $("#hash-veredito").textContent = "Abra o site por HTTPS para calcular o hash.";
  }

  // Senha: conta de combinações, sem pedir a senha de ninguém.
  {
    const tamanho = $("#tamanho"), extras = [["#maiusculas", 26], ["#numeros", 10], ["#simbolos", 32]];
    const POR_SEGUNDO = 1e11, ANO = 31557600;
    const inteiro = (n) => Math.round(n).toLocaleString("pt-BR");
    const GRANDES = [[1e12, "trilhão", "trilhões"], [1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"], [1e3, "mil", "mil"]];
    const extenso = (n) => {
            for (const [v, um, varios] of GRANDES) if (n >= v) { const q = Math.floor(n / v); return v === 1e3 && q === 1 ? "mil" : `${inteiro(q)} ${q === 1 ? um : varios}`; }
      return inteiro(Math.floor(n));
    };
    const tempo = (s) => {
      if (s < 1) return "Menos de 1 segundo";
      for (const [v, um, varios] of [[ANO, "ano", "anos"], [86400, "dia", "dias"], [3600, "hora", "horas"], [60, "minuto", "minutos"], [1, "segundo", "segundos"]]) {
        if (s < v) continue;
        const n = s / v;
        if (n >= 1e15) return "Mais de mil trilhões de anos";
        const texto = extenso(n);
        return `Cerca de ${texto}${/ilh/.test(texto) ? " de" : ""} ${Math.floor(n) === 1 ? um : varios}`;
      }
    };
    const calcular = () => {
      const n = +tamanho.value, tipos = 26 + extras.reduce((t, [id, q]) => t + ($(id).checked ? q : 0), 0);
      $("#tamanho-valor").textContent = `${n} caracteres`;
      $("#senha-tempo").textContent = tempo(tipos ** n / POR_SEGUNDO);
      $("#senha-conta").textContent = `São ${tipos} opções para cada um dos ${n} caracteres.`;
    };
    tamanho.addEventListener("input", calcular);
    extras.forEach(([id]) => $(id).addEventListener("change", calcular));
    calcular();
  }

  // Sub-rede: as mesmas contas feitas à mão com a máscara.
  {
    const ip = $("#ip"), prefixo = $("#prefixo"), erro = $("#ip-erro"), ficha = $("#ficha");
    const ler = (texto) => {
      const partes = texto.trim().split(".");
      if (partes.length !== 4 || !partes.every((p) => /^\d{1,3}$/.test(p) && +p <= 255)) return null;
      return partes.reduce((n, p) => n * 256 + +p, 0);
    };
    const escrever = (n) => [24, 16, 8, 0].map((d) => (n >>> d) & 255).join(".");
    const uso = (n) => {
      const a = n >>> 24, b = (n >>> 16) & 255;
      if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "Privado, usado dentro de casa ou da empresa";
      if (a === 127) return "Loopback, o próprio equipamento";
      if (a === 169 && b === 254) return "Automático, quando o DHCP não responde";
      if (a === 0 || a >= 224) return "Reservado, não identifica um equipamento comum";
      if (a === 100 && b >= 64 && b <= 127) return "Compartilhado, usado dentro da operadora";
      return "Público, visível na internet";
    };
    const calcular = () => {
      const p = +prefixo.value, n = ler(ip.value);
      $("#prefixo-valor").textContent = `/${p}`;
      ip.setAttribute("aria-invalid", n === null);
      erro.textContent = n === null ? "Use quatro números de 0 a 255, separados por ponto." : "";
      if (n === null) {
        // Sem endereço válido, não há resultado: os traços guardam o lugar para o painel não pular.
        for (const s of document.querySelectorAll("#bits span span")) { s.textContent = "·"; s.className = ""; }
        for (const dd of ficha.querySelectorAll("dd")) if (dd.textContent !== "–") dd.textContent = "–";
        return;
      }
      const mascara = (0xffffffff << (32 - p)) >>> 0, rede = (n & mascara) >>> 0, fim = (rede | ~mascara) >>> 0;
      const binario = (n >>> 0).toString(2).padStart(32, "0");
      $("#bits").replaceChildren(...[0, 8, 16, 24].map((c) => {
        const octeto = document.createElement("span");
        [...binario.slice(c, c + 8)].forEach((bit, i) => {
          const s = document.createElement("span");
          s.className = c + i < p ? "b-rede" : "b-host";
          s.textContent = bit;
          octeto.append(s);
        });
        return octeto;
      }));
      ficha.replaceChildren(...[
        ["Rede", `${escrever(rede)}/${p}`],
        ["Máscara", escrever(mascara)],
        ["Endereços para equipamentos", `${escrever(rede + 1)} a ${escrever(fim - 1)}`],
        ["Broadcast", escrever(fim)],
        ["Quantos cabem", (fim - rede - 1).toLocaleString("pt-BR")],
        ["Tipo", uso(n)],
      ].map(([nome, valor]) => {
        const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
        dt.textContent = nome;
        dd.textContent = valor;
        d.append(dt, dd);
        return d;
      }));
    };
    ip.addEventListener("input", calcular);
    prefixo.addEventListener("input", calcular);
    calcular();
  }

  // Permissões: três grupos de três bits viram o número do chmod.
  {
    const QUEM = ["Dono", "Grupo", "Outros"], ACOES = [["ler", 4, "r"], ["alterar", 2, "w"], ["executar", 1, "x"]];
    const caixas = QUEM.map((quem, i) => {
      const tr = document.createElement("tr"), th = document.createElement("th");
      th.scope = "row";
      th.textContent = quem;
      tr.append(th);
      const linha = ACOES.map(([acao, valor]) => {
        const td = document.createElement("td"), l = document.createElement("label"), c = document.createElement("input");
        c.type = "checkbox";
        c.checked = !!([6, 6, 6][i] & valor);
        c.setAttribute("aria-label", `${quem} pode ${acao}`);
        c.addEventListener("change", () => calcular());
        l.append(c);
        td.append(l);
        tr.append(td);
        return c;
      });
      $(".matriz tbody").append(tr);
      return linha;
    });
    const calcular = () => {
      const [dono, grupo, outros] = caixas.map((l) => l.reduce((t, c, i) => t + (c.checked ? ACOES[i][1] : 0), 0));
      const letras = caixas.map((l) => l.map((c, i) => (c.checked ? ACOES[i][2] : "-")).join("")).join("");
      $("#chmod").textContent = `chmod ${dono}${grupo}${outros} relatorio.txt`;
      $("#lsl").textContent = `-${letras}  relatorio.txt`;
      $("#parecer").textContent =
        outros & 2 ? "Perigoso: qualquer usuário do sistema pode alterar o arquivo. Tire a permissão dos outros."
        : (dono | grupo | outros) & 1 ? "Suspeito: um relatório não precisa ser executado. Isso só faz sentido para programas."
        : outros & 4 ? "Aberto demais para um dado sigiloso: qualquer usuário do sistema consegue ler."
        : !(dono & 4) ? "Restrito demais: nem o dono consegue ler o próprio arquivo."
        : grupo & 2 ? "Bom para trabalho em equipe: o grupo altera, e quem está de fora não vê."
        : grupo & 4 ? "Bom equilíbrio: o grupo lê, e quem está de fora não vê."
        : "Bem fechado: só o dono tem acesso.";
    };
    calcular();
  }
}

/* Linha do tempo: "Hoje" acompanha o calendário de quem visita. O desenho termina em dezembro de 2029. */
{
  const trilhas = document.querySelector(".trilhas"), d = new Date();
  const mes = (d.getFullYear() - 2019) * 12 + d.getMonth() + d.getDate() / 31;
  const hoje = Math.min(131, Math.max(96, mes));
  trilhas.style.setProperty("--hoje", hoje.toFixed(2));
  trilhas.classList.toggle("fim", hoje > 110);
}

/* Linha do tempo: as datas aparecem com o mouse, com o teclado ou com um toque. */
{
  const linhas = [...document.querySelectorAll(".trilhas li")];
  const mostrar = (alvo) => linhas.forEach((li) => li.classList.toggle("aberta", li === alvo));
  linhas.forEach((li) => {
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") mostrar(li); });
    li.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") mostrar(null); });
    const b = li.querySelector("button");
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) mostrar(li); });
    b.addEventListener("blur", () => mostrar(null));
    b.addEventListener("click", () => mostrar(li));
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") mostrar(null); });
  addEventListener("pointerdown", (e) => { if (!e.target.closest(".trilhas li")) mostrar(null); });
}

/* Terminal: tudo entra na página como texto, nunca como HTML. */
{
  const LINKEDIN = "https://www.linkedin.com/in/guilhermeaugustosl", GITHUB = "https://github.com/guilhermeaugustosl-br";
  const RESPOSTAS = {
    ajuda: ["Comandos: sobre, projeto, seguranca, riscos, historia, futuro, cursos, github, contato, limpar"],
    sobre: ["Guilherme Augusto, de Campinas. Curso Cibersegurança, construo produtos digitais usando IA e sou Líder de Riscos."],
    projeto: ["RESENHA HUB: organiza partidas de CS2 de uma comunidade, com lobbies, times equilibrados, veto de mapas, agenda e ranking.\nDá para testar sem conta: ", "https://resenhahub.com.br/#experimente"],
    seguranca: ["No RESENHA HUB: CAPTCHA, limite de login, convite, recusa de senha vazada, dois fatores, papéis de acesso, regras no navegador e no banco, auditoria e cópia diária criptografada.\nPara ver funcionando, suba até a seção Segurança."],
    riscos: ["Identidade: validar primeiro, liberar depois.\nPadrão: procurar a origem.\nPrivilégio: só o acesso necessário.\nResposta: protocolo pronto antes do problema."],
    historia: ["2019  Aprendiz na UNICAMP\n2022  Operador de Monitoramento\n2024  Prospecção e vendas, como autônomo (PJ)\n2025  Assistente de Riscos\n2026  Líder de Riscos, estudante de Cibersegurança e AI Builder, com o RESENHA HUB no ar"],
    futuro: ["Meta: ser AI Product Engineer, criando produtos com IA dentro deles, como chatbots e agentes, e sabendo protegê-los.\nNo caminho: concluir a graduação em Cibersegurança em 2029 e refazer o Convergência Kids do zero."],
    cursos: ["Em andamento: Especialista em IA (Alura).\nConcluídos: Claude Code e Claude Platform (Anthropic), Cybersecurity (FIAP), Redes, Hardware e Sistemas Operacionais (Cisco) e LGPD (Fundação Bradesco)."],
    github: ["Meu GitHub: ", GITHUB],
    contato: ["LinkedIn: ", LINKEDIN, "\nE-mail: guilhermeaugustosl2003@gmail.com\nGitHub: ", GITHUB],
    sudo: ["Permissão negada. Aqui vale o menor privilégio."],
  };
  const APELIDOS = { help: "ajuda", "?": "ajuda", whoami: "sobre", ls: "ajuda", clear: "limpar", projetos: "projeto", trajetoria: "historia", estudos: "cursos", certificados: "cursos", linkedin: "contato", git: "github" };
  const saida = $("#saida"), campo = $("#comando"), atalhos = $(".atalhos");
  const historico = [];
  let posicao = 0;
  const escrever = (partes, classe) => {
    const p = document.createElement("p");
    if (classe) p.className = classe;
    for (const parte of partes) {
      if (parte.startsWith("https://")) {
        const a = document.createElement("a");
        a.href = parte;
        a.textContent = parte.replace("https://", "").replace("www.", "");
        p.append(a);
      } else p.append(parte);
    }
    saida.append(p);
    saida.scrollTop = saida.scrollHeight;
  };
  const executar = (bruto) => {
    const texto = bruto.trim().slice(0, 80);
    if (!texto) return;
    historico.push(texto);
    posicao = historico.length;
    const palavra = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/)[0];
    const comando = APELIDOS[palavra] ?? palavra;
    if (comando === "limpar") return saida.replaceChildren();
    escrever(["visitante@gui:~$ " + texto], "pedido");
    escrever(Object.hasOwn(RESPOSTAS, comando) ? RESPOSTAS[comando] : [`Não conheço "${texto}". Digite ajuda para ver os comandos.`]);
  };
  $("#linha").addEventListener("submit", (e) => {
    e.preventDefault();
    executar(campo.value || campo.placeholder);
    campo.value = "";
  });
  campo.addEventListener("keydown", (e) => {
    // Tab completa o comando. Com o campo vazio ou completo, segue para o próximo controle.
    if (e.key === "Tab" && !e.shiftKey && campo.value) {
      const achado = [...Object.keys(RESPOSTAS), "limpar"].find((c) => c.startsWith(campo.value.toLowerCase()) && c !== campo.value.toLowerCase());
      if (achado) { e.preventDefault(); campo.value = achado; }
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    posicao = Math.max(0, Math.min(historico.length, posicao + (e.key === "ArrowUp" ? -1 : 1)));
    campo.value = historico[posicao] ?? "";
  });
  for (const nome of ["projeto", "seguranca", "riscos", "historia", "futuro", "cursos", "github", "contato"]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.addEventListener("click", () => executar(nome));
    atalhos.append(b);
  }
  executar("sobre");
}
