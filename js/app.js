(function () {
  "use strict";

  const AREAS = ["Tecnologia", "Saúde", "Direito", "Gestão", "Humanas", "Exatas"];
  const SESSION_KEY = "eventunex_sessao";

  const state = {
    user: null,
    futuros: [],      // eventos futuros (vitrine)
    todos: [],        // todos os eventos (organizador)
    minhas: [],       // inscrições do participante logado
    area: "Todas",
    busca: "",
    eventoAberto: null, // id do evento no pop-up
    pendente: null,     // evento que o usuário queria abrir antes de entrar
    inscritos: { eventoId: null, lista: [] },
  };

  /* ---------- utilitários ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const isOrg = () => state.user?.tipo === "organizador";
  const isPart = () => state.user?.tipo === "participante";

  const diaDoMes = (iso) => String(new Date(iso).getDate()).padStart(2, "0");
  const mesCurto = (iso) => new Date(iso).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  const dataCompleta = (iso) => new Date(iso).toLocaleString("pt-BR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const dataCurta = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const paraInputLocal = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

  function vagasInfo(e) {
    if (e.encerrado) return { cls: "is-closed", txt: "Encerrado" };
    if (e.vagasRestantes <= 0) return { cls: "is-full", txt: "Lotado" };
    const n = e.vagasRestantes;
    return { cls: n <= 5 ? "is-low" : "", txt: `${n} ${n === 1 ? "vaga restante" : "vagas restantes"}` };
  }

  function msgErro(e) {
    if (e instanceof TypeError) return "Não foi possível conectar à API. Entre em contato com a administração do site.";
    return e?.message || "Algo deu errado. Tente novamente.";
  }

  function toast(msg, erro = false) {
    const el = document.createElement("div");
    el.className = "toast" + (erro ? " is-error" : "");
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function mostrarErroForm(form, msg) {
    const p = $(".form-error", form);
    p.textContent = msg; p.hidden = !msg;
  }

  /* ---------- sessão ---------- */
  function salvarSessao(usuario, token) {
    state.user = usuario;
    API.setToken(token);
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ usuario, token })); } catch (_) {}
  }
  function carregarSessao() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY));
      if (s?.usuario) { state.user = s.usuario; API.setToken(s.token); }
    } catch (_) {}
  }
  function sair() {
    state.user = null; state.minhas = []; state.todos = [];
    API.setToken(null);
    try { localStorage.removeItem(SESSION_KEY); } catch (_) {}
    renderNav(); renderTudo();
    toast("Você saiu da conta.");
  }

  /* ---------- carregar dados ---------- */
  async function carregarEventos() {
    try {
      state.futuros = await API.listarEventos({ data: "futuros" });
      if (isOrg()) state.todos = await API.listarEventos();
      if (isPart()) state.minhas = await API.minhasInscricoes(state.user.id);
      state.erro = null;
    } catch (e) {
      state.erro = msgErro(e);
    }
    renderTudo();
  }

  /* ---------- componentes ---------- */
  function cardEvento(e) {
    const v = vagasInfo(e);
    return `
      <button class="card" data-action="abrir-evento" data-id="${esc(e.id)}" aria-label="${esc(e.titulo)}, ${esc(v.txt)}. Abrir detalhes">
        <span class="card__date"><span class="card__day">${diaDoMes(e.data)}</span><span class="card__month">${esc(mesCurto(e.data))}</span></span>
        <span>
          <span class="card__area">${esc(e.area)}</span>
          <span class="card__title">${esc(e.titulo)}</span>
        </span>
        <span class="card__meta">${esc(e.local)} · ${esc(new Date(e.data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }))}</span>
        <span class="card__foot">
          <span class="badge ${v.cls}">${esc(v.txt)}</span>
          <span class="card__cta">Ver detalhes</span>
        </span>
      </button>`;
  }

  const blocoErro = () => `
    <div class="empty">${esc(state.erro)}<br><button class="btn btn--outline" data-action="recarregar">Tentar de novo</button></div>`;

  /* ---------- slider automático na vitrine ---------- */
  const reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const INTERVALO = 6500; // ms entre um evento e outro
  const slider = { i: 0, n: 0, timer: null, pausado: reduzMovimento };

  function slideEvento(e, k, total) {
    const v = vagasInfo(e);
    return `
      <article class="slide" data-action="abrir-evento" data-id="${esc(e.id)}" role="group" aria-roledescription="slide" aria-label="${k + 1} de ${total}">
        <div class="slide__inner">
          <div class="slide__date" aria-hidden="true"><span class="slide__day">${diaDoMes(e.data)}</span><span class="slide__month">${esc(mesCurto(e.data))}</span></div>
          <div class="slide__text">
            <p class="slide__area">${esc(e.area)}</p>
            <h2 class="slide__title">${esc(e.titulo)}</h2>
            <p class="slide__desc">${esc(e.descricao)}</p>
            <p class="slide__meta">${esc(dataCompleta(e.data))} · ${esc(e.local)}</p>
            <div class="slide__foot">
              <span class="badge ${v.cls}">${esc(v.txt)}</span>
              <button class="btn btn--green">Ver detalhes e se inscrever</button>
            </div>
          </div>
        </div>
      </article>`;
  }

  const slideMensagem = (html) =>
    `<div class="slide is-active" style="cursor:default"><div class="slide__inner"><div class="slide__text">${html}</div></div></div>`;

  function renderSlider() {
    const slides = $("#slides"), controles = $("#sliderControls");
    if (state.erro) {
      slides.innerHTML = slideMensagem(`<h2 class="slide__title">Não foi possível carregar os eventos</h2><p class="slide__desc">${esc(state.erro)}</p><div class="slide__foot"><button class="btn btn--green" data-action="recarregar">Tentar de novo</button></div>`);
      slider.n = 0; controles.hidden = true; pararAuto(); return;
    }
    const lista = state.futuros.slice(0, 6); // vai puxar os 6 eventos mais próximos
    slider.n = lista.length;
    if (!lista.length) {
      slides.innerHTML = slideMensagem(`<h2 class="slide__title">Nenhum evento programado</h2><p class="slide__desc">Novos eventos aparecem aqui assim que forem cadastrados. Volte em breve.</p>`);
      controles.hidden = true; pararAuto(); return;
    }
    slides.innerHTML = lista.map((e, k) => slideEvento(e, k, lista.length)).join("");
    $("#dots").innerHTML = lista.map((_, k) => `<button class="dot" data-action="slide-go" data-i="${k}" aria-label="Ir para o evento ${k + 1}"></button>`).join("");
    controles.hidden = lista.length < 2;
    irPara(Math.min(slider.i, lista.length - 1));
    iniciarAuto();
  }

  function irPara(i) {
    if (!slider.n) return;
    slider.i = (i + slider.n) % slider.n;
    $$("#slides .slide").forEach((s, k) => {
      s.classList.toggle("is-active", k === slider.i);
      s.setAttribute("aria-hidden", k !== slider.i);
    });
    $$("#dots .dot").forEach((d, k) => {
      if (k === slider.i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
    });
  }

  function pararAuto() { clearInterval(slider.timer); slider.timer = null; }
  function iniciarAuto() {
    pararAuto();
    if (slider.pausado || slider.n < 2) return;
    slider.timer = setInterval(() => {
      if (document.hidden || $("dialog[open]")) return; // não troca com pop-up aberto ou se a aba tiver escondida
      irPara(slider.i + 1);
    }, INTERVALO);
  }
  function mover(delta) { irPara(slider.i + delta); iniciarAuto(); }

  function alternarPausa() {
    slider.pausado = !slider.pausado;
    const b = $("#btnPausa");
    b.setAttribute("aria-pressed", slider.pausado);
    b.setAttribute("aria-label", slider.pausado ? "Retomar troca automática" : "Pausar troca automática");
    iniciarAuto();
  }

  /* ---------- vitrine ---------- */
  function renderChips() {
    $("#chips").innerHTML = ["Todas", ...AREAS]
      .map((a) => `<button class="chip" data-action="filtro" data-area="${esc(a)}" aria-pressed="${a === state.area}">${esc(a)}</button>`)
      .join("");
  }

  function renderLista() {
    const grid = $("#grid");
    if (state.erro) { grid.innerHTML = blocoErro(); return; }
    const termo = state.busca.trim().toLowerCase();
    const lista = state.futuros.filter((e) =>
      (state.area === "Todas" || e.area === state.area) && (!termo || e.titulo.toLowerCase().includes(termo)));
    if (!lista.length) {
      grid.innerHTML = `<div class="empty">Nenhum evento encontrado${state.area !== "Todas" ? ` em ${esc(state.area)}` : ""}.
        <br><button class="btn btn--outline" data-action="limpar-filtros">Ver todas as áreas</button></div>`;
      return;
    }
    grid.innerHTML = lista.map(cardEvento).join("");
  }

  /* ---------- área do participante ---------- */
  const porta = (msg, comBotao = true) => `
    <div class="gate"><p>${esc(msg)}</p>${comBotao ? `<button class="btn btn--green" data-action="abrir-auth">Entrar ou criar conta</button>` : ""}</div>`;

  function renderParticipante() {
    const el = $("#participanteBody");
    if (!state.user) { el.innerHTML = porta("Entre na sua conta para ver suas inscrições."); return; }
    if (!isPart()) { el.innerHTML = porta("Esta área é para participantes. Você está com uma conta de organizador.", false); return; }
    if (state.erro) { el.innerHTML = blocoErro(); return; }

    const nome = esc(state.user.nome.split(" ")[0]);
    const cab = `<p style="margin-bottom:1rem;color:var(--muted-on-dark)">Olá, ${nome}. Aqui estão os eventos em que você está inscrito.</p>`;
    if (!state.minhas.length) {
      el.innerHTML = cab + `<div class="gate"><p>Você ainda não se inscreveu em nenhum evento.</p>
        <a class="btn btn--green" href="#/">Ver eventos disponíveis</a></div>`;
      return;
    }
    el.innerHTML = cab + `<ul class="list">${state.minhas.map((i) => {
      const e = i.evento;
      const status = i.presenca ? `<span class="badge is-ok">Presença confirmada</span>`
        : e.encerrado ? `<span class="badge is-closed">Encerrado</span>` : `<span class="badge">Inscrição confirmada</span>`;
      return `<li class="row">
        <div class="row__main"><strong>${esc(e.titulo)}</strong><span>${esc(dataCompleta(e.data))}</span><span>${esc(e.local)}</span></div>
        <div class="row__actions">${status}
          ${e.encerrado ? "" : `<button class="btn btn--danger btn--sm" data-action="cancelar-inscricao" data-id="${esc(i.id)}">Cancelar inscrição</button>`}
        </div></li>`;
    }).join("")}</ul>`;
  }

  /* ---------- área do organizador ---------- */
  function renderOrganizador() {
    const el = $("#organizadorBody");
    $("#btnNovoEvento").hidden = !isOrg();
    if (!state.user) { el.innerHTML = porta("Entre com uma conta de organizador para gerenciar eventos."); return; }
    if (!isOrg()) { el.innerHTML = porta("Esta área é exclusiva para organizadores.", false); return; }
    if (state.erro) { el.innerHTML = blocoErro(); return; }
    if (!state.todos.length) { el.innerHTML = `<div class="gate"><p>Nenhum evento cadastrado ainda.</p></div>`; return; }

    el.innerHTML = `<ul class="list">${state.todos.map((e) => {
      const v = vagasInfo(e);
      return `<li class="row">
        <div class="row__main"><strong>${esc(e.titulo)}</strong>
          <span>${esc(dataCompleta(e.data))} · ${esc(e.local)}</span>
          <span>${esc(e.area)} · ${e.inscritos ?? e.vagas - e.vagasRestantes} de ${e.vagas} vagas ocupadas</span></div>
        <div class="row__actions">
          <span class="badge ${v.cls}">${esc(v.txt)}</span>
          <button class="btn btn--ghost btn--sm" data-action="ver-inscritos" data-id="${esc(e.id)}">Inscritos e check-in</button>
          <button class="btn btn--ghost btn--sm" data-action="editar-evento" data-id="${esc(e.id)}">Editar</button>
          <button class="btn btn--danger btn--sm" data-action="excluir-evento" data-id="${esc(e.id)}">Excluir</button>
        </div></li>`;
    }).join("")}</ul>`;
  }

  /* ---------- navegação ---------- */
  function renderNav() {
    $("#btnAuth").textContent = state.user ? `Sair (${state.user.nome.split(" ")[0]})` : "Entrar";
    $("#btnAuth").dataset.action = state.user ? "sair" : "abrir-auth";
  }

  function renderTudo() {
    renderSlider(); renderChips(); renderLista();
    renderParticipante(); renderOrganizador();
    if ($("#dlgEvento").open) renderDlgEvento();
  }

  function rota() {
    const h = location.hash.replace("#/", "");
    const view = ["participante", "organizador"].includes(h) ? h : "home";
    $$(".view").forEach((v) => { v.hidden = v.dataset.view !== view; });
    $$("[data-nav]").forEach((a) => {
      if (a.dataset.nav === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    fecharMenu();
    window.scrollTo(0, 0);
  }

  function fecharMenu() {
    $("#nav").classList.remove("is-open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  }

  /* ---------- pop-up do evento ---------- */
  function achar(id) {
    return state.futuros.find((e) => e.id === id) || state.todos.find((e) => e.id === id)
      || state.minhas.find((i) => i.evento.id === id)?.evento;
  }
  const inscricaoDe = (eventoId) => state.minhas.find((i) => i.evento.id === eventoId);

  function renderDlgEvento() {
    const e = achar(state.eventoAberto);
    if (!e) { $("#dlgEvento").close(); return; }
    const v = vagasInfo(e);
    const minha = isPart() ? inscricaoDe(e.id) : null;

    let acoes = "", nota = "";
    if (isOrg()) {
      nota = "Você está com uma conta de organizador. Organizadores gerenciam eventos, mas não se inscrevem.";
      acoes = `<button class="btn btn--ghost" data-action="ver-inscritos" data-id="${esc(e.id)}">Inscritos e check-in</button>
               <button class="btn btn--ghost" data-action="editar-evento" data-id="${esc(e.id)}">Editar evento</button>`;
    } else if (minha) {
      nota = "Você está inscrito neste evento.";
      acoes = e.encerrado ? "" : `<button class="btn btn--danger" data-action="cancelar-inscricao" data-id="${esc(minha.id)}">Cancelar inscrição</button>`;
    } else if (e.encerrado) {
      acoes = `<button class="btn btn--green" disabled>Evento encerrado</button>`;
    } else if (e.vagasRestantes <= 0) {
      acoes = `<button class="btn btn--green" disabled>Evento lotado</button>`;
    } else if (!state.user) {
      acoes = `<button class="btn btn--green" data-action="entrar-para-inscrever" data-id="${esc(e.id)}">Entrar para se inscrever</button>`;
    } else {
      acoes = `<button class="btn btn--green" data-action="inscrever" data-id="${esc(e.id)}">Inscrever-se</button>`;
    }

    $("#dlgEventoBody").innerHTML = `
      <p class="ev__area">${esc(e.area)}</p>
      <h2 id="evTitulo">${esc(e.titulo)}</h2>
      <p class="ev__desc">${esc(e.descricao)}</p>
      <ul class="ev__info">
        <li><b>Quando</b><span>${esc(dataCompleta(e.data))}</span></li>
        <li><b>Onde</b><span>${esc(e.local)}</span></li>
        <li><b>Vagas</b><span><span class="badge ${v.cls}">${esc(v.txt)}</span> <span style="color:var(--muted)">de ${e.vagas} no total</span></span></li>
      </ul>
      ${nota ? `<p class="ev__note">${esc(nota)}</p>` : ""}
      <div class="ev__actions">${acoes}</div>`;
  }

  function abrirEvento(id) {
    state.eventoAberto = id;
    renderDlgEvento();
    const d = $("#dlgEvento");
    if (!d.open) d.showModal();
  }

  /* ---------- ações ---------- */
  async function inscrever(id) {
    try {
      await API.inscrever(id, state.user.id);
      toast("Inscrição confirmada!");
    } catch (e) {
      toast(msgErro(e), true);
    }
    await carregarEventos(); // atualiza vagas restantes e o pop-up junto
  }

  async function cancelarInscricao(id) {
    if (!confirm("Cancelar esta inscrição?")) return;
    try { await API.cancelarInscricao(id); toast("Inscrição cancelada."); }
    catch (e) { toast(msgErro(e), true); }
    await carregarEventos();
  }

  async function excluirEvento(id) {
    const e = achar(id);
    if (!confirm(`Excluir "${e?.titulo}"? As inscrições deste evento também serão removidas.`)) return;
    try { await API.removerEvento(id); toast("Evento excluído."); $("#dlgEvento").close(); }
    catch (err) { toast(msgErro(err), true); }
    await carregarEventos();
  }

  function abrirFormEvento(id) {
    const form = $("#formEvento");
    form.reset(); mostrarErroForm(form, "");
    const e = id ? achar(id) : null;
    $("#formTitulo").textContent = e ? "Editar evento" : "Cadastrar evento";
    form.eventoId.value = e?.id || "";
    if (e) {
      form.titulo.value = e.titulo; form.descricao.value = e.descricao;
      form.data.value = paraInputLocal(e.data); form.local.value = e.local;
      form.vagas.value = e.vagas; form.area.value = e.area;
    }
    $("#dlgEvento").close();
    $("#dlgForm").showModal();
  }

  async function abrirInscritos(id) {
    const e = achar(id);
    $("#dlgEvento").close();
    const d = $("#dlgInscritos");
    d.classList.add("wide");
    $("#dlgInscritosBody").innerHTML = `<p class="loading">Carregando inscritos…</p>`;
    if (!d.open) d.showModal();
    try {
      state.inscritos = { eventoId: id, lista: await API.inscritos(id) };
      renderInscritos(e);
    } catch (err) {
      $("#dlgInscritosBody").innerHTML = `<p class="form-error">${esc(msgErro(err))}</p>`;
    }
  }

  function renderInscritos(e) {
    e = e || achar(state.inscritos.eventoId);
    const lista = state.inscritos.lista;
    const presentes = lista.filter((i) => i.presenca).length;
    $("#dlgInscritosBody").innerHTML = `
      <h2 id="inscTitulo">${esc(e.titulo)}</h2>
      <p style="color:var(--muted)">${esc(dataCompleta(e.data))} · ${esc(e.local)}</p>
      <div class="stats">
        <span class="badge">${lista.length} ${lista.length === 1 ? "inscrito" : "inscritos"}</span>
        <span class="badge is-ok">${presentes} ${presentes === 1 ? "presente" : "presentes"}</span>
        <span class="badge ${vagasInfo(e).cls}">${esc(vagasInfo(e).txt)}</span>
      </div>
      ${lista.length ? lista.map((i) => `
        <div class="checkin">
          <div class="checkin__who"><strong>${esc(i.participante.nome)}</strong><span>${esc(i.participante.email)}${i.participante.curso ? " · " + esc(i.participante.curso) : ""}</span></div>
          <button class="btn btn--ghost btn--sm checkin__btn" data-action="checkin" data-id="${esc(i.id)}" aria-pressed="${!!i.presenca}">
            ${i.presenca ? "Presente ✓" : "Fazer check-in"}</button>
        </div>`).join("") : `<p class="gate">Ninguém se inscreveu neste evento ainda.</p>`}`;
  }

  async function alternarCheckin(id) {
    const item = state.inscritos.lista.find((i) => i.id === id);
    if (!item) return;
    try {
      await API.checkin(id, !item.presenca);
      item.presenca = !item.presenca;
      renderInscritos();
    } catch (e) { toast(msgErro(e), true); }
  }

  /* ---------- login / cadastro ---------- */
  function abrirAuth(aba = "login") {
    trocarAba(aba);
    $$("#dlgAuth form").forEach((f) => mostrarErroForm(f, ""));
    const d = $("#dlgAuth");
    if (!d.open) d.showModal();
  }

  function trocarAba(aba) {
    const login = aba === "login";
    $("#formLogin").hidden = !login; $("#formRegistro").hidden = login;
    $("#tabLogin").setAttribute("aria-selected", login);
    $("#tabRegistro").setAttribute("aria-selected", !login);
  }

  async function concluirLogin(resp) {
    salvarSessao(resp.usuario, resp.token);
    $("#dlgAuth").close();
    renderNav();
    toast(`Bem-vindo(a), ${resp.usuario.nome.split(" ")[0]}!`);
    await carregarEventos();
    if (state.pendente) { const id = state.pendente; state.pendente = null; abrirEvento(id); }
  }

  /* ---------- eventos de clique ---------- */
  const acoes = {
    "abrir-evento": (el) => abrirEvento(el.dataset.id),
    "filtro": (el) => { state.area = el.dataset.area; renderChips(); renderLista(); },
    "limpar-filtros": () => { state.area = "Todas"; state.busca = ""; $("#busca").value = ""; renderChips(); renderLista(); },
    "fechar-dlg": (el) => el.closest("dialog").close(),
    "abrir-auth": () => abrirAuth("login"),
    "entrar-para-inscrever": (el) => { state.pendente = el.dataset.id; $("#dlgEvento").close(); abrirAuth("login"); },
    "tab-auth": (el) => trocarAba(el.dataset.tab),
    "sair": sair,
    "inscrever": (el) => inscrever(el.dataset.id),
    "cancelar-inscricao": (el) => cancelarInscricao(el.dataset.id),
    "novo-evento": () => abrirFormEvento(null),
    "editar-evento": (el) => abrirFormEvento(el.dataset.id),
    "excluir-evento": (el) => excluirEvento(el.dataset.id),
    "ver-inscritos": (el) => abrirInscritos(el.dataset.id),
    "checkin": (el) => alternarCheckin(el.dataset.id),
    "recarregar": carregarEventos,
    "slide-prev": () => mover(-1),
    "slide-next": () => mover(1),
    "slide-go": (el) => { irPara(parseInt(el.dataset.i, 10)); iniciarAuto(); },
    "slide-pause": alternarPausa,
    "ver-todos": () => $("#lista").scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth" }),
  };

  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-action]");
    if (el && acoes[el.dataset.action]) acoes[el.dataset.action](el);
  });

  // clicar fora do pop-up fecha ele
  $$("dialog").forEach((d) => d.addEventListener("click", (ev) => { if (ev.target === d) d.close(); }));

  $("#menuToggle").addEventListener("click", () => {
    const aberto = $("#nav").classList.toggle("is-open");
    $("#menuToggle").setAttribute("aria-expanded", aberto);
  });

  // ----- slider: pausa ao passar o mouse, gestos de arrastar e controle por setas -----
  const sliderEl = $("#slider");
  sliderEl.addEventListener("mouseenter", pararAuto);
  sliderEl.addEventListener("mouseleave", iniciarAuto);
  sliderEl.addEventListener("focusin", (ev) => { if (ev.target.matches(":focus-visible")) pararAuto(); });
  sliderEl.addEventListener("focusout", iniciarAuto);
  sliderEl.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") mover(-1);
    if (ev.key === "ArrowRight") mover(1);
  });
  let toqueX = null;
  sliderEl.addEventListener("touchstart", (ev) => { toqueX = ev.touches[0].clientX; pararAuto(); }, { passive: true });
  sliderEl.addEventListener("touchend", (ev) => {
    if (toqueX !== null) {
      const dx = ev.changedTouches[0].clientX - toqueX;
      if (Math.abs(dx) > 50) irPara(slider.i + (dx < 0 ? 1 : -1));
    }
    toqueX = null; iniciarAuto();
  });
  $("#btnPausa").setAttribute("aria-pressed", slider.pausado);

  $("#busca").addEventListener("input", (ev) => { state.busca = ev.target.value; renderLista(); });
  window.addEventListener("hashchange", rota);

  /* ---------- formulários ---------- */
  $("#formLogin").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const email = f.email.value.trim(), senha = f.senha.value;
    if (!email || !senha) return mostrarErroForm(f, "Preencha e-mail e senha.");
    try { await concluirLogin(await API.login({ email, senha })); f.reset(); }
    catch (e) { mostrarErroForm(f, msgErro(e)); }
  });

  $("#formRegistro").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const dados = { tipo: f.tipo.value, nome: f.nome.value, email: f.email.value, senha: f.senha.value, curso: f.curso.value };
    if (!dados.nome.trim() || !dados.email.trim() || !dados.senha) return mostrarErroForm(f, "Preencha todos os campos.");
    if (dados.senha.length < 6) return mostrarErroForm(f, "A senha precisa ter pelo menos 6 caracteres.");
    if (dados.tipo === "participante" && !dados.curso) return mostrarErroForm(f, "Selecione seu curso.");
    try { await concluirLogin(await API.registrar(dados)); f.reset(); }
    catch (e) { mostrarErroForm(f, msgErro(e)); }
  });

  // curso só aparece para participante
  $$('#formRegistro input[name="tipo"]').forEach((r) => r.addEventListener("change", () => {
    $("#campoCurso").hidden = $('#formRegistro input[name="tipo"]:checked').value !== "participante";
  }));

  $("#formEvento").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const id = f.eventoId.value;
    const dt = new Date(f.data.value);
    const corpo = {
      titulo: f.titulo.value.trim(), descricao: f.descricao.value.trim(),
      data: isNaN(dt) ? "" : dt.toISOString(), local: f.local.value.trim(),
      vagas: parseInt(f.vagas.value, 10), area: f.area.value,
    };
    if (!corpo.titulo || !corpo.descricao || !corpo.local || !corpo.data || !corpo.area || !(corpo.vagas >= 1))
      return mostrarErroForm(f, "Preencha todos os campos. As vagas devem ser pelo menos 1.");
    if (!id && dt < new Date()) return mostrarErroForm(f, "Escolha uma data futura para o novo evento.");
    try {
      if (id) await API.atualizarEvento(id, corpo); else await API.criarEvento(corpo);
      $("#dlgForm").close();
      toast(id ? "Evento atualizado." : "Evento cadastrado.");
      await carregarEventos();
    } catch (e) { mostrarErroForm(f, msgErro(e)); }
  });

  /* ---------- início ---------- */
function init() {
  // preenche o campo "Área" do formulário de evento
  $("#formEvento").area.innerHTML = `<option value="">Selecione a área</option>` + AREAS.map((a) => `<option>${a}</option>`).join("");
  carregarSessao();   // recupera o usuário que já estava logado
  renderNav();     
  rota(); 
  carregarEventos();  // busca os eventos na API e desenha o slider e a lista
}
init();
})();
