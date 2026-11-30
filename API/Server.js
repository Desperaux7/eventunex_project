require('dotenv').config(); // lê o .env (senha do banco)
const express = require('express');
const cors = require('cors');
const path = require('path');
const { scryptSync, randomBytes, timingSafeEqual } = require('crypto');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
app.use(cors());
app.use(express.json()); // entende JSON

if (!process.env.MONGODB_URI) {
  console.error('Configure MONGODB_URI no arquivo API/.env');
  process.exit(1);
}

const client = new MongoClient(process.env.MONGODB_URI);
let db;

// testar se tá vivo
app.get('/api/teste', (req, res) => {
  res.json({ mensagem: 'Funcionando!' });
});


// EVENTOS

// LISTAR todos (com vagasRestantes). Filtro: /api/eventos?data=futuros
app.get('/api/eventos', async (req, res) => {
  try {
    const filtro = {};
    // se pediram só os futuros, filtra pela data
    if (req.query.data === 'futuros') {
      filtro.dataEvento = { $gte: new Date() };
    }

    const eventos = await db.collection('eventos')
      .find(filtro)
      .sort({ dataEvento: 1 }) // mais próximos primeiro
      .toArray();

    // conta quantas inscrições cada evento tem
    const contagens = await db.collection('inscricoes').aggregate([
      { $group: { _id: '$eventoId', total: { $sum: 1 } } },
    ]).toArray();

    // vira um "dicionário": id do evento -> total de inscritos
    const mapa = {};
    contagens.forEach((c) => {
      mapa[String(c._id)] = c.total;
    });

    // vagasRestantes = vagas totais - inscritos
    const lista = eventos.map((e) => ({
      ...e,
      vagasRestantes: e.vagasTotais - (mapa[String(e._id)] || 0),
    }));

    res.json(lista);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// BUSCAR um pelo id
app.get('/api/eventos/:id', async (req, res) => {
  // id torto = 400
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const evento = await db.collection('eventos')
      .findOne({ _id: new ObjectId(req.params.id) });

    // não achou = 404
    if (!evento) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }

    const total = await db.collection('inscricoes')
      .countDocuments({ eventoId: evento._id });

    res.json({ ...evento, vagasRestantes: evento.vagasTotais - total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// CRIAR
app.post('/api/eventos', async (req, res) => {
  const { titulo, descricao, dataEvento, local, vagasTotais, area } = req.body || {};

  // Validação: o cliente é rato, dá pra confiar não (faltou algo = 400)
  if (!titulo || !dataEvento || !local || !Number.isInteger(vagasTotais) || vagasTotais < 1) {
    return res.status(400).json({ erro: 'Campos obrigatórios: titulo, dataEvento, local, vagasTotais (inteiro > 0)' });
  }
  if (isNaN(new Date(dataEvento))) {
    return res.status(400).json({ erro: 'dataEvento inválida' });
  }

  try {
    const novo = {
      titulo,
      descricao: descricao || '',
      dataEvento: new Date(dataEvento),
      local,
      vagasTotais,
      area: area || 'Tecnologia',
    };
    const result = await db.collection('eventos').insertOne(novo); // salva no banco
    res.status(201).json({ _id: result.insertedId, ...novo }); // 201 = criado
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// EDITAR tudo (PUT)
app.put('/api/eventos/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }

  const { titulo, descricao, dataEvento, local, vagasTotais, area } = req.body || {};

  // mesma validação do POST
  if (!titulo || !dataEvento || !local || !Number.isInteger(vagasTotais) || vagasTotais < 1) {
    return res.status(400).json({ erro: 'Campos obrigatórios: titulo, dataEvento, local, vagasTotais (inteiro > 0)' });
  }
  if (isNaN(new Date(dataEvento))) {
    return res.status(400).json({ erro: 'dataEvento inválida' });
  }

  try {
    // acha pelo id e troca os campos
    const resultado = await db.collection('eventos').findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $set: { titulo, descricao: descricao || '', dataEvento: new Date(dataEvento), local, vagasTotais, ...(area !== undefined ? { area } : {}) } },
      { returnDocument: 'after' } // devolve já editado
    );

    // não achou = 404
    if (!resultado) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }
    res.json(resultado);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// EDITAR em partes (PATCH)
app.patch('/api/eventos/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }

  const { titulo, descricao, dataEvento, local, vagasTotais, area } = req.body || {};

  // só entra aqui o que o cliente mandou
  const mudancas = {};

  if (titulo !== undefined) {
    if (!titulo) return res.status(400).json({ erro: 'titulo não pode ser vazio' });
    mudancas.titulo = titulo;
  }
  if (descricao !== undefined) {
    mudancas.descricao = descricao;
  }
  if (local !== undefined) {
    if (!local) return res.status(400).json({ erro: 'local não pode ser vazio' });
    mudancas.local = local;
  }
  if (dataEvento !== undefined) {
    if (isNaN(new Date(dataEvento))) {
      return res.status(400).json({ erro: 'dataEvento inválida' });
    }
    mudancas.dataEvento = new Date(dataEvento);
  }
  if (vagasTotais !== undefined) {
    if (!Number.isInteger(vagasTotais) || vagasTotais < 1) {
      return res.status(400).json({ erro: 'vagasTotais deve ser inteiro > 0' });
    }
    mudancas.vagasTotais = vagasTotais;
  }
  if (area !== undefined) mudancas.area = area;

  // não mandou nada pra mudar = 400
  if (Object.keys(mudancas).length === 0) {
    return res.status(400).json({ erro: 'Mande pelo menos um campo pra alterar' });
  }

  try {
    const resultado = await db.collection('eventos').findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $set: mudancas }, // só troca o que tá em "mudancas"
      { returnDocument: 'after' }
    );

    if (!resultado) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }
    res.json(resultado);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// APAGAR
app.delete('/api/eventos/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const _id = new ObjectId(req.params.id);
    const resultado = await db.collection('eventos').deleteOne({ _id });

    // apagou 0 = não existia = 404
    if (resultado.deletedCount === 0) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }

    // apaga também as inscrições desse evento (senão ficam órfãs no banco)
    await db.collection('inscricoes').deleteMany({ eventoId: _id });

    res.status(204).send(); // deu certo, sem resposta
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// LISTA DE PRESENÇA: quem se inscreveu num evento (tela de check-in)
app.get('/api/eventos/:id/inscritos', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const eventoId = new ObjectId(req.params.id);

    // o evento existe?
    const evento = await db.collection('eventos').findOne({ _id: eventoId });
    if (!evento) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }

    // aggregate + $lookup = "juntar" inscricoes com participantes (tipo um JOIN)
    const inscritos = await db.collection('inscricoes').aggregate([
      { $match: { eventoId } }, // só as inscrições desse evento
      {
        $lookup: {
          from: 'participantes',
          localField: 'participanteId',
          foreignField: '_id',
          as: 'participante',
        },
      },
      { $unwind: '$participante' }, // transforma a lista de 1 item em objeto
      {
        $project: {
          _id: 1, // id da inscrição (usado no check-in)
          checkin: 1,
          dataInscricao: 1,
          nome: '$participante.nome',
          email: '$participante.email',
          curso: '$participante.curso',
        },
      },
      { $sort: { nome: 1 } },
    ]).toArray();

    res.json(inscritos);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});


// PARTICIPANTES

// LISTAR todos
app.get('/api/participantes', async (req, res) => {
  try {
    const lista = await db.collection('participantes')
  .find({}, { projection: { senhaHash: 0, senhaSalt: 0, senha: 0 } })
  .sort({ nome: 1 })
  .toArray();
    res.json(lista);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// BUSCAR um pelo id
app.get('/api/participantes/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const participante = await db.collection('participantes')
      .findOne(
  { _id: new ObjectId(req.params.id) },
  { projection: { senhaHash: 0, senhaSalt: 0, senha: 0 } }
);

    if (!participante) {
      return res.status(404).json({ erro: 'Participante não encontrado' });
    }
    res.json(participante);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// CRIAR
app.post('/api/participantes', async (req, res) => {
  const { nome, email, curso } = req.body || {};

  // nome e email são obrigatórios
  if (!nome || !email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ erro: 'Campos obrigatórios: nome e email (válido)' });
  }

  try {
    // email repetido = 409 (conflito)
    const jaExiste = await db.collection('participantes').findOne({ email });
    if (jaExiste) {
      return res.status(409).json({ erro: 'E-mail já cadastrado' });
    }

    const novo = { nome, email, curso: curso || '' };
    const result = await db.collection('participantes').insertOne(novo);
    res.status(201).json({ _id: result.insertedId, ...novo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// EDITAR tudo (PUT)
app.put('/api/participantes/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }

  const { nome, email, curso } = req.body || {};

  if (!nome || !email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ erro: 'Campos obrigatórios: nome e email (válido)' });
  }

  try {
    const _id = new ObjectId(req.params.id);

    // o email já é de OUTRO participante? (o $ne ignora ele mesmo)
    const outro = await db.collection('participantes').findOne({ email, _id: { $ne: _id } });
    if (outro) {
      return res.status(409).json({ erro: 'E-mail já cadastrado' });
    }

    const resultado = await db.collection('participantes').findOneAndUpdate(
      { _id },
      { $set: { nome, email, curso: curso || '' } },
      { returnDocument: 'after', projection: { senhaHash: 0, senhaSalt: 0, senha: 0 } }
    );

    if (!resultado) {
      return res.status(404).json({ erro: 'Participante não encontrado' });
    }
    res.json(resultado);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// APAGAR
app.delete('/api/participantes/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const _id = new ObjectId(req.params.id);
    const resultado = await db.collection('participantes').deleteOne({ _id });

    if (resultado.deletedCount === 0) {
      return res.status(404).json({ erro: 'Participante não encontrado' });
    }

    // apaga as inscrições dele também
    await db.collection('inscricoes').deleteMany({ participanteId: _id });

    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});


// INSCRIÇÕES (aqui ficam as regras de negócio)

// INSCREVER um participante num evento
app.post('/api/inscricoes', async (req, res) => {
  const { eventoId, participanteId } = req.body || {};

  // 1. mandou os dois? (400)
  if (!eventoId || !participanteId) {
    return res.status(400).json({ erro: 'Campos obrigatórios: eventoId e participanteId' });
  }
  // 2. os ids têm formato válido? (400)
  if (!ObjectId.isValid(eventoId) || !ObjectId.isValid(participanteId)) {
    return res.status(400).json({ erro: 'IDs inválidos' });
  }

  try {
    const eventoOid = new ObjectId(eventoId);
    const participanteOid = new ObjectId(participanteId);

    // 3. o evento existe? (404)
    const evento = await db.collection('eventos').findOne({ _id: eventoOid });
    if (!evento) {
      return res.status(404).json({ erro: 'Evento não encontrado' });
    }

    // 4. o participante existe? (404)
    const participante = await db.collection('participantes').findOne({ _id: participanteOid });
    if (!participante) {
      return res.status(404).json({ erro: 'Participante não encontrado' });
    }

    // 5. evento já encerrado? (409)
    if (evento.dataEvento < new Date()) {
      return res.status(409).json({ erro: 'Evento já encerrado' });
    }

    // 6. já está inscrito nesse evento? (409)
    const duplicada = await db.collection('inscricoes')
      .findOne({ eventoId: eventoOid, participanteId: participanteOid });
    if (duplicada) {
      return res.status(409).json({ erro: 'Participante já inscrito neste evento' });
    }

    // 7. evento lotado? (409)
    const total = await db.collection('inscricoes').countDocuments({ eventoId: eventoOid });
    if (total >= evento.vagasTotais) {
      return res.status(409).json({ erro: 'Evento lotado' });
    }

    // passou em tudo: salva (checkin começa false)
    const nova = {
      eventoId: eventoOid,
      participanteId: participanteOid,
      dataInscricao: new Date(),
      checkin: false,
    };
    const result = await db.collection('inscricoes').insertOne(nova);

    // devolve 201 com as vagas que sobraram
    res.status(201).json({
      _id: result.insertedId,
      ...nova,
      vagasRestantes: evento.vagasTotais - total - 1,
    });
  } catch (err) {
    // 11000 = erro de índice único do Mongo (duas requisições ao mesmo tempo)
    if (err.code === 11000) {
      return res.status(409).json({ erro: 'Participante já inscrito neste evento' });
    }
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// CANCELAR inscrição
app.delete('/api/inscricoes/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const resultado = await db.collection('inscricoes')
      .deleteOne({ _id: new ObjectId(req.params.id) });

    if (resultado.deletedCount === 0) {
      return res.status(404).json({ erro: 'Inscrição não encontrada' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// CHECK-IN (presença) 
app.patch('/api/inscricoes/:id/checkin', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido' });
  }
  try {
    const resultado = await db.collection('inscricoes').findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $set: { checkin: req.body?.presenca !== false } },
      { returnDocument: 'after' }
    );

    if (!resultado) {
      return res.status(404).json({ erro: 'Inscrição não encontrada' });
    }
    res.json(resultado);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

// conecta no banco e só depois liga o servidor

function usuarioPublico(u) {
  return { _id: u._id, nome: u.nome, email: u.email, curso: u.curso || '', tipo: u.tipo };
}

app.post('/api/auth/registro', async (req, res) => {
  const { nome, email, senha, tipo, curso } = req.body || {};
  if (typeof nome !== 'string' || !nome.trim() || typeof email !== 'string' || !email.includes('@') || typeof senha !== 'string' || senha.length < 6 || !['participante', 'organizador'].includes(tipo)) {
    return res.status(400).json({ erro: 'Dados de cadastro inválidos' });
  }
  try {
    const chave = email.trim().toLowerCase();
    if (await db.collection('participantes').findOne({ email: chave })) return res.status(409).json({ erro: 'E-mail já cadastrado' });
    const senhaSalt = randomBytes(16).toString('hex');
    const senhaHash = scryptSync(senha, senhaSalt, 64).toString('hex');
    const novo = { nome: nome.trim(), email: chave, tipo, curso: curso || '', senhaSalt, senhaHash };
    const r = await db.collection('participantes').insertOne(novo);
    res.status(201).json({ usuario: usuarioPublico({ ...novo, _id: r.insertedId }) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ erro: 'E-mail já cadastrado' });
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, senha } = req.body || {};
  if (typeof email !== 'string' || typeof senha !== 'string' || !email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha' });
  try {
    const u = await db.collection('participantes').findOne({ email: email.trim().toLowerCase() });
    if (!u?.senhaHash || !u?.senhaSalt || !u?.tipo || !timingSafeEqual(Buffer.from(u.senhaHash, 'hex'), scryptSync(senha, u.senhaSalt, 64))) return res.status(401).json({ erro: 'E-mail ou senha inválidos' });
    res.json({ usuario: usuarioPublico(u) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

app.get('/api/inscricoes', async (req, res) => {
  if (typeof req.query.participante !== 'string' || !ObjectId.isValid(req.query.participante)) return res.status(400).json({ erro: 'ID de participante inválido' });
  try {
    const lista = await db.collection('inscricoes').aggregate([
      { $match: { participanteId: new ObjectId(req.query.participante) } },
      { $lookup: { from: 'eventos', localField: 'eventoId', foreignField: '_id', as: 'evento' } },
      { $unwind: '$evento' }
    ]).toArray();
    res.json(lista);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  }
});

app.use('/css', express.static(path.join(__dirname, '../css')));
app.use('/js', express.static(path.join(__dirname, '../js')));
app.use('/img', express.static(path.join(__dirname, '../img')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../index.html')));
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

client.connect()
  .then(() => {
    db = client.db(process.env.MONGODB_DB || undefined);
    console.log('Conectado ao MongoDB!');
    app.listen(3000, '127.0.0.1', () => console.log('Rodando na porta 3000'));
  })
  .catch((err) => {
    console.error('Falha ao conectar no MongoDB:', err.message);
  });