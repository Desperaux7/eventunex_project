# EventUnex — Plataforma de Eventos Acadêmicos e Inscrições

## Descrição do Projeto

O **EventUnex** é uma aplicação web full-stack desenvolvida para a divulgação de eventos acadêmicos (palestras, minicursos, workshops e semanas acadêmicas) e gerenciamento completo das inscrições dos participantes.

A solução segue a arquitetura **REST** no back-end (Node.js + Express) integrada a um banco de dados **MongoDB Atlas** em nuvem, e conta com uma interface web responsiva (*Mobile First*) desenvolvida em HTML5, CSS3 e JavaScript puro (Vanilla JS com consumo via `fetch` e manipulação dinâmica do DOM).

### Funcionalidades e Regras de Negócio Implementadas

* **Vitrine Pública de Eventos:** Carrossel de destaques e listagem com cálculo em tempo real de vagas restantes, busca por título e filtragem por eventos futuros (`?data=futuros`) ou área do conhecimento.
* **Gestão de Eventos (CRUD Completo):** Criação, visualização, edição (total e parcial) e exclusão de eventos acadêmicos, com remoção em cascata das inscrições vinculadas ao excluir um evento.
* **Gestão de Participantes (CRUD Completo):** Cadastro, consulta, edição e remoção de participantes, garantindo unicidade de e-mail (`409 Conflict`).
* **Sistema de Inscrições e Check-in:**
  * Impede inscrições em eventos já encerrados (`409 Conflict`).
  * Impede inscrições em eventos com lotação máxima atingida (`409 Conflict`).
  * Impede inscrição duplicada do mesmo participante no mesmo evento (`409 Conflict`).
  * Permite o cancelamento de inscrições e o registro de presença (`check-in`) pela área do organizador.

---

## Tecnologias Utilizadas

* **Back-end:** Node.js, Express (`^5.2.1`), CORS (`^2.8.6`), Dotenv (`^17.4.2`)
* **Banco de Dados:** MongoDB Atlas (driver oficial `mongodb ^7.1.0`)
* **Front-end:** HTML5, CSS3 (Mobile First, Grid/Flexbox, Variáveis CSS) e JavaScript (ES6+, Fetch API, SPA com rotas via Hash)

---

## Estrutura de Pastas

```text
eventunex_project-main/
├── API/
│   ├── .env.example        # Modelo das variáveis de ambiente necessárias
│   ├── .gitignore          # Arquivos ignorados pelo Git (.env e node_modules)
│   ├── package.json        # Dependências e configurações do projeto Node.js
│   └── Server.js           # Servidor Express, conexão com MongoDB e rotas REST
├── css/
│   └── style.css           # Folha de estilos responsiva (Mobile First)
├── img/
│   └── unex_logo.png       # Logotipo institucional
├── js/
│   ├── api.js              # Camada de integração HTTP (fetch) com a API
│   └── app.js              # Lógica da interface, rotas e manipulação do DOM
└── index.html              # Página principal da aplicação
```

---

## Orientações de Instalação e Execução

### Pré-requisitos

* [Node.js](https://nodejs.org/) instalado (versão 18 ou superior recomendada).
* Uma conta e cluster ativo no [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (ou instância MongoDB acessível).

### Passo 1: Clonar o repositório

```bash
git clone <https://github.com/Desperaux7/eventunex_project>
cd eventunex_project-main
```

### Passo 2: Instalar as dependências do Back-end

Acesse o diretório `API` e execute a instalação dos pacotes:

```bash
cd API
npm install
```

### Passo 3: Configurar as Variáveis de Ambiente

Na pasta `API`, crie um arquivo chamado `.env` utilizando como base o arquivo `.env.example`:

```bash
cp .env.example .env
```

Edite o arquivo `.env` e preencha a string de conexão do seu banco de dados MongoDB Atlas:

```env
MONGODB_URI=mongodb+srv://<usuario>:<senha>@<cluster>.mongodb.net/eventunex
```

### Passo 4: Iniciar o Servidor da API

Ainda dentro da pasta `API`, inicie o servidor Express:

```bash
node Server.js
```

Se tudo estiver configurado corretamente, o terminal exibirá:

```text
Conectado com sucesso ao MongoDB!
Servidor rodando na porta http://localhost:3000
```

### Passo 5: Executar o Front-end

Abra a raiz do projeto (`eventunex_project-main/`) utilizando um servidor HTTP local (por exemplo, a extensão **Live Server** no VS Code, ou `npx serve .` na raiz).

> **Nota sobre a URL da API no Front-end:** Por padrão, o arquivo `js/api.js` aponta para o caminho relativo `/api` (ideal para ambientes com proxy reverso ou hospedagem unificada). Caso execute o front-end separadamente em outra porta durante o desenvolvimento local (ex.: Live Server na porta `5500`), altere a constante `API_URL` na linha 1 do arquivo `js/api.js` para:
> ```javascript
> const API_URL = 'http://localhost:3000/api';
> ```

---

## Documentação dos Endpoints da API

A URL base padrão para desenvolvimento local é `http://localhost:3000`. Todas as requisições e respostas utilizam o formato `application/json`.

### 1. Status da API

| Método | Rota | Descrição | Exemplo de Corpo (Request Body) | Exemplo de Resposta (Response) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/teste` | Verifica se o servidor da API está online e respondendo. | *Não requer corpo* | **200 OK**<br>`"API EventUnex está funcionando perfeitamente!"` |

---

### 2. Recurso: Eventos (`/api/eventos`)

| Método | Rota | Descrição | Exemplo de Corpo (Request Body) | Exemplo de Resposta (Response) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/eventos` | Lista todos os eventos cadastrados, incluindo o cálculo dinâmico de `vagasRestantes`. | *Não requer corpo* | **200 OK**<br>`[{"_id": "665f1a...", "titulo": "Semana de Tecnologia", "descricao": "Palestras e workshops", "data": "2026-12-10T19:00:00.000Z", "local": "Auditório Principal", "numeroVagas": 100, "vagasRestantes": 85}]` |
| `GET` | `/api/eventos?data=futuros` | Filtra e retorna apenas os eventos cuja data é maior ou igual à data atual. | *Não requer corpo* | **200 OK**<br>`[{"_id": "665f1a...", "titulo": "Workshop Node.js", "data": "2026-12-15T18:30:00.000Z", "local": "Lab 02", "numeroVagas": 30, "vagasRestantes": 12}]` |
| `GET` | `/api/eventos/:id` | Busca os detalhes de um evento específico pelo seu `ObjectId`. | *Não requer corpo* | **200 OK**<br>`{"_id": "665f1a...", "titulo": "Workshop Node.js", "descricao": "Prática de APIs REST", "data": "2026-12-15T18:30:00.000Z", "local": "Lab 02", "numeroVagas": 30, "vagasRestantes": 12}`<br>**404 Not Found**<br>`{"erro": "Evento não encontrado."}` |
| `POST` | `/api/eventos` | Cadastra um novo evento acadêmico. Valida campos obrigatórios e número de vagas (`>= 1`). | `{"titulo": "Maratona de Programação", "descricao": "Competição em equipes", "data": "2026-12-20T08:00:00.000Z", "local": "Bloco B", "numeroVagas": 50}` | **201 Created**<br>`{"mensagem": "Evento criado com sucesso!", "evento": {"_id": "665f2b...", "titulo": "Maratona de Programação", "descricao": "Competição em equipes", "data": "2026-12-20T08:00:00.000Z", "local": "Bloco B", "numeroVagas": 50}}` |
| `PUT` | `/api/eventos/:id` | Atualiza todos os campos de um evento existente. | `{"titulo": "Maratona Unex 2026", "descricao": "Competição oficial", "data": "2026-12-20T09:00:00.000Z", "local": "Auditório", "numeroVagas": 60}` | **200 OK**<br>`{"mensagem": "Evento atualizado com sucesso!"}` |
| `PATCH` | `/api/eventos/:id` | Atualiza parcialmente um ou mais campos de um evento existente. | `{"local": "Auditório Central", "numeroVagas": 80}` | **200 OK**<br>`{"mensagem": "Evento atualizado com sucesso!"}` |
| `DELETE` | `/api/eventos/:id` | Exclui um evento pelo ID e remove automaticamente todas as inscrições vinculadas a ele. | *Não requer corpo* | **204 No Content**<br>*(Sem corpo na resposta)* |
| `GET` | `/api/eventos/:id/inscritos` | Lista todos os participantes inscritos em um evento específico (via `$lookup`), com status de check-in. | *Não requer corpo* | **200 OK**<br>`{"evento": "Workshop Node.js", "totalInscritos": 1, "inscritos": [{"inscricaoId": "665f3c...", "participanteId": "665f4d...", "nome": "Ana Silva", "email": "ana@email.com", "curso": "Sistemas de Informação", "dataInscricao": "2026-11-25T14:00:00.000Z", "checkin": false}]}` |

---

### 3. Recurso: Participantes (`/api/participantes`)

| Método | Rota | Descrição | Exemplo de Corpo (Request Body) | Exemplo de Resposta (Response) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/participantes` | Lista todos os participantes cadastrados no sistema. | *Não requer corpo* | **200 OK**<br>`[{"_id": "665f4d...", "nome": "Ana Silva", "email": "ana@email.com", "curso": "Sistemas de Informação"}]` |
| `GET` | `/api/participantes/:id` | Retorna os dados de um participante específico pelo ID. | *Não requer corpo* | **200 OK**<br>`{"_id": "665f4d...", "nome": "Ana Silva", "email": "ana@email.com", "curso": "Sistemas de Informação"}` |
| `POST` | `/api/participantes` | Cadastra um novo participante. Retorna `409` caso o e-mail já esteja em uso. | `{"nome": "Carlos Souza", "email": "carlos@email.com", "curso": "Engenharia de Software"}` | **201 Created**<br>`{"mensagem": "Participante cadastrado com sucesso!", "participante": {"_id": "665f5e...", "nome": "Carlos Souza", "email": "carlos@email.com", "curso": "Engenharia de Software"}}`<br>**409 Conflict**<br>`{"erro": "Este e-mail já está cadastrado."}` |
| `PUT` | `/api/participantes/:id` | Atualiza os dados cadastrais de um participante. | `{"nome": "Carlos A. Souza", "email": "carlos@email.com", "curso": "Sistemas de Informação"}` | **200 OK**<br>`{"mensagem": "Participante atualizado com sucesso!"}` |
| `DELETE` | `/api/participantes/:id` | Remove um participante pelo ID e exclui suas inscrições associadas. | *Não requer corpo* | **204 No Content**<br>*(Sem corpo na resposta)* |

---

### 4. Recurso: Inscrições e Check-in (`/api/inscricoes`)

| Método | Rota | Descrição | Exemplo de Corpo (Request Body) | Exemplo de Resposta (Response) |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/inscricoes` | Realiza a inscrição de um participante em um evento. Valida evento encerrado, lotação máxima e duplicidade (`409`). | `{"eventoId": "665f1a...", "participanteId": "665f4d..."}` | **201 Created**<br>`{"mensagem": "Inscrição realizada com sucesso!", "inscricao": {"_id": "665f3c...", "eventoId": "665f1a...", "participanteId": "665f4d...", "dataInscricao": "2026-11-30T10:15:00.000Z", "checkin": false}}`<br>**409 Conflict**<br>`{"erro": "Este participante já está inscrito neste evento."}` |
| `DELETE` | `/api/inscricoes/:id` | Cancela uma inscrição existente pelo seu ID. | *Não requer corpo* | **204 No Content**<br>*(Sem corpo na resposta)* |
| `PATCH` | `/api/inscricoes/:id/checkin` | Confirma a presença do participante no evento (`checkin: true`). | *Não requer corpo* | **200 OK**<br>`{"mensagem": "Check-in realizado com sucesso! Presença confirmada."}` |

---

## Resumo dos Códigos de Status HTTP Tratados

* **`200 OK`**: Requisição bem-sucedida (`GET`, `PUT`, `PATCH`).
* **`201 Created`**: Recurso criado com sucesso (`POST`).
* **`204 No Content`**: Recurso removido com sucesso (`DELETE`).
* **`400 Bad Request`**: Dados obrigatórios ausentes, valores inválidos ou formato de ID incorreto.
* **`404 Not Found`**: Evento, participante ou inscrição não encontrado no banco de dados.
* **`409 Conflict`**: Violação de regra de negócio (e-mail duplicado, evento encerrado, evento lotado ou inscrição duplicada).
* **`500 Internal Server Error`**: Falha inesperada no servidor ou na comunicação com o banco de dados.
