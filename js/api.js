const API = (() => {
  const API_URL = "/api";

  // Erro com o status HTTP junto, pra mostrar no front a mensagem certa.
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }

  // normalização do ID.
  const norm = (o) => (o ? { ...o, id: o.id ?? o._id } : o);

  // Função única de requisição
  async function http(method, path, body) {
    const res = await fetch(API_URL + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null; // sem conteúdo (ex.: DELETE)
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data?.erro || "Erro ao falar com o servidor.");
    return data;
  }

  // Acrescenta ao evento se já encerrou e quantas vagas restam.
  const eventoComExtras = (e) => {
    e = norm(e);
    const data = e.dataEvento ?? e.data;
    const vagas = e.vagasTotais ?? e.vagas;
    return { ...e, area: e.area || "Tecnologia", data, vagas, encerrado: new Date(data) < new Date(), vagasRestantes: e.vagasRestantes ?? vagas };
  };

  // Converte o evento da tela para os nomes do server.
  const eventoParaServidor = (c) => ({
    titulo: c.titulo, descricao: c.descricao, dataEvento: c.data,
    local: c.local, vagasTotais: c.vagas, area: c.area,
  });

  return {
    ApiError,

    // Eventos
    listarEventos: async ({ data } = {}) =>
      (await http("GET", "/eventos" + (data ? `?data=${data}` : ""))).map(eventoComExtras),
    criarEvento: async (corpo) => eventoComExtras(await http("POST", "/eventos", eventoParaServidor(corpo))),
    atualizarEvento: async (id, corpo) => eventoComExtras(await http("PUT", `/eventos/${id}`, eventoParaServidor(corpo))),
    removerEvento: (id) => http("DELETE", `/eventos/${id}`),
    inscritos: async (eventoId) =>
      (await http("GET", `/eventos/${eventoId}/inscritos`)).map((i) => ({
        ...norm(i),
        participante: { nome: i.nome, email: i.email, curso: i.curso },
        presenca: i.checkin,
      })),

    //  Inscrições
    inscrever: (eventoId, participanteId) =>
      http("POST", "/inscricoes", { eventoId, participanteId }),
    cancelarInscricao: (id) => http("DELETE", `/inscricoes/${id}`),
    checkin: (id, presenca = true) => http("PATCH", `/inscricoes/${id}/checkin`, { presenca }),
    minhasInscricoes: async (participanteId) =>
      (await http("GET", `/inscricoes?participante=${participanteId}`)).map((i) => ({
        ...norm(i), evento: eventoComExtras(i.evento), presenca: i.checkin,
      })),

    //  Conta 
    login: async (corpo) => { const r = await http("POST", "/auth/login", corpo); return { ...r, usuario: norm(r.usuario) }; },
    registrar: async (corpo) => { const r = await http("POST", "/auth/registro", corpo); return { ...r, usuario: norm(r.usuario) }; },
  };
})();
