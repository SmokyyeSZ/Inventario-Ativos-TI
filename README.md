[ SOBRE O USO DE IA ]
arte do site foi criado primeiro com google flows usando sites reais do mercado de trabalho, desenhos feitos a mão e cores escolhidas por mim que eu considerei perfeitas para o sistema, ou seja o flows criou as imagens de exemplos.

Usando um prompt gerado pelo gemini mais as imagens geradas pelo flow eu pedi para que o google studio AI desse vida as imagens, ele criou todo o html e css sem tocar em nada do backend que foi uma das principais regras descritas no meu prompt.

Por fim usei o copilot pra debugar meu codigo e apontar todas as falhas que tiver.

o uso da IA foi utilizado somento pra gerar o frontend e e marcar falhas ou seja somente pra "maquiar a cara do app", backend, correção de bugs e etc foram feitos a mão

---

<p align="center">
  <img src="./docs/assets/jester-banner.svg" alt="Jester Risk — Inventário Inteligente de Ativos de TI e Propagação Espectral de Risco" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Release-v4.0-ef4444?style=for-the-badge&labelColor=090e1a" alt="Release v4.0" />
  <img src="https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white&labelColor=090e1a" alt="Python 3.12+" />
  <img src="https://img.shields.io/badge/Django-6.1-092E20?style=for-the-badge&logo=django&logoColor=white&labelColor=090e1a" alt="Django 6.1" />
  <img src="https://img.shields.io/badge/DRF-JWT_Blacklist-ef4444?style=for-the-badge&logo=jsonwebtokens&logoColor=white&labelColor=090e1a" alt="DRF + SimpleJWT Blacklist" />
  <img src="https://img.shields.io/badge/NumPy-Linear_Algebra-013243?style=for-the-badge&logo=numpy&logoColor=22d3ee&labelColor=090e1a" alt="NumPy" />
  <img src="https://img.shields.io/badge/React-19_+_React_Flow_13-61DAFB?style=for-the-badge&logo=react&logoColor=61DAFB&labelColor=090e1a" alt="React 19 + React Flow" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=090e1a" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4&labelColor=090e1a" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Pytest-43%2F43_Zero_Mocks-10b981?style=for-the-badge&logo=pytest&logoColor=white&labelColor=090e1a" alt="Pytest 43/43" />
  <img src="https://img.shields.io/badge/Docker-Nginx_+_Gunicorn-2496ED?style=for-the-badge&logo=docker&logoColor=white&labelColor=090e1a" alt="Docker" />
</p>

<p align="center">
  <b>Plataforma Full-Stack de Cibersegurança para Inventário Polimórfico de Ativos de TI, Auto-Scan de CVEs (NIST NVD v2.0), Modelagem Matemática de Propagação Lateral de Risco em Grafos e Terminal Administrativo Root.</b><br/>
  <sub>📖 Consulte também o <a href="./docs/GUIA_ESTUDOS_E_APRESENTACAO.md">Guia Completo de Arquitetura, Estudos e Apresentação</a></sub>
</p>

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🛡️ Visão Geral — JESTER RISK (v4.0)

<img align="right" src="./docs/assets/spore-reading.webp?v=1" width="128" alt="Spore — Mascote 3D lendo a documentação" />

O **JESTER RISK** (*Jester Security Intelligence — Risk Propagation Model*) é uma plataforma web full-stack voltada a equipes de **SOC (Security Operations Center)**, Infraestrutura e Cibersegurança. O sistema unifica o gerenciamento polimórfico de ativos computacionais com um **motor algébrico espectral** que quantifica tanto o risco intrínseco de cada máquina quanto o **risco propagado lateralmente pela topologia da rede corporativa**.

Ao cadastrar servidores, bancos de dados, endpoints em nuvem, gateways, firewalls e estações de trabalho, o operador modela conexões direcionais (`Outbound`, `Inbound`, `Bidirecional`), descobre vulnerabilidades via **Auto-Scan por Software/Versão** ou **Código CVE** na API oficial do **NIST NVD v2.0** e observa o recálculo instantâneo do sistema linear $(I - A) \cdot x = b$ em um grafo interativo de nível profissional construído com **`@xyflow/react` (React Flow v13)**.

<br clear="right" />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## ✨ Principais Funcionalidades (v4.0)

- **🔐 Autenticação Segura, Cadastro, Logout Real & RBAC (JWT + Token Blacklist):**
  - Cadastro de contas (`POST /api/auth/register/`) com validação de força de senha, hash seguro **PBKDF2-SHA256** (`User.objects.create_user`), auto-login JWT e zero exposição de senhas ou hashes na API.
  - **Logout Real (`POST /api/auth/logout/`):** revogação criptográfica permanente do `refresh` token via `rest_framework_simplejwt.token_blacklist`, com rotação automática de tokens (`ROTATE_REFRESH_TOKENS=True`).
  - **Multi-Tenancy & RBAC:** analistas comuns visualizam e operam **apenas** os ativos sob sua responsabilidade, enquanto **Superusuários Administradores** possuem visão global e acesso exclusivo ao **Terminal Administrativo Root**.
- **🖥️ Terminal Administrativo Root com Autocompletar Inteligente (`Tab`):**
  - Disponível em `/terminal` e no modal contextual de cada ativo **exclusivamente para Superusuários** (`IsSuperUser` — `403 Forbidden` para analistas comuns).
  - Parser seguro com `shlex.split` (zero `eval`/`subprocess`/RCE) com **sugestões em tempo real por sequência de letras**, texto fantasma estilo *Fish Shell*, autocompletar dinâmico de nomes reais de ativos/CVEs com **`Tab`** e atalhos em 1 clique.
  - Executa mutações reais no banco e no motor espectral: criar contas comuns/admin (`users create ... --admin`), corrigir/reabrir CVEs (`cve patch` / `cve reopen`), disparar Auto-Scan NIST (`cve scan`), colocar ativos em **quarentena real** (`asset isolate` / `asset restore`) e recalcular $(I - A) \cdot x = b$.
- **🕸️ Topologia Interativa com `@xyflow/react` v13 (React Flow):**
  - Canvas profissional com **Pan**, **Scroll Zoom**, **MiniMap**, **arraste individual de nós**, **Tela Cheia (`Esc` fecha)** e **busca com voo suave de câmera**.
  - **Leitura imediata "De onde vem → Para onde vai":** cards HTML/Tailwind nítidos diferenciando 🔴 **ORIGEM (CVE ativa)**, 🟠 **CONTÁGIO PROPAGADO** (ativo sem CVE própria contaminado pela rede) e 🔵 **SEGURO**, conectados por setas animadas direcionais (`→`, `←`, `↔`).
  - **Duplo Auto-Layout Matemático:** inicia em **Clusters por Sub-rede (BFS + Fruchterman–Reingold)** com alternância em 1 clique para **Camadas Arquiteturais (Sugiyama)**.
- **🧬 Gestão Híbrida & Auto-Scan de Vulnerabilidades (NIST NVD v2.0):**
  - **Auto-Scan por Software/SO + Versão (`POST /api/equipamentos/<id>/scan-cves/`):** consulta `?keywordSearch=` no NIST NVD v2.0, filtra métricas CVSS válidas (v3.1/v3.0/v2.0) e vincula as top CVEs críticas.
  - **Busca por Código CVE & Cadastro Manual:** alternativas resilientes para demonstrações controladas, *rate limit* (`429`) ou ambientes *air-gapped*.
- **📊 Telemetria Espectral & Matriz de Calor Adaptativa:**
  - Cálculo em tempo real do **Raio Espectral ($\lambda_{\max}$)**, **Densidade ($\rho$)** e **Matriz de Calor $A_{ij}$** com expansão automática, submatriz de ativos conectados vs matriz completa ($50 \times 50$) e cabeçalhos *sticky*.

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🔒 Blindagem & Segurança Contra Usuários Não Confiáveis

| Camada de Defesa | Proteção Implementada |
| :--- | :--- |
| **Anti-IDOR Horizontal (S5_10)** | `EquipamentoDetalheAPI`, `AdicionarConexaoAPI` e `RemoverConexaoAPI` validam posse estrita (`obter_equipamentos_do_usuario` + `Q(origem=ativo) \| Q(destino=ativo)`), impedindo edição, exclusão ou ligação com recursos de terceiros (`404`). |
| **Anti-Envenenamento de CVEs** | Analistas comuns usam `get_or_create` no modo manual e recebem `403` em `POST /api/vulnerabilidades/` — impedindo adulteração de score/status de CVEs globais compartilhadas (ex.: Log4Shell). |
| **Anti-Mass-Assignment** | `risco_proprio`, `risco_final`, `peso_propagacao`, `vulnerabilidades` e `conexoes` marcados como `read_only_fields` no `EquipamentoSerializers`. |
| **Sanitização Estrita de Inputs** | Rejeição com `HTTP 400` para `NaN`/`Infinity`, pesos fora de `[0, 1]`, portas fora de `[1, 65535]`, CVSS fora de `[0, 10]`, códigos CVE malformados e auto-conexões. |
| **Proteção Contra Força Bruta & DoS** | Rate Limiting DRF (`AnonRateThrottle`, `UserRateThrottle`, `ScopedRateThrottle` em cadastro/scan) + limite de payload de `2 MB` no Django e Nginx. |
| **Hardening de Runtime & Proxy (S5_15)** | `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` e `SQLITE_DB_PATH` via variáveis de ambiente (chave aleatória `secrets.token_urlsafe(50)` no volume Docker), `server_tokens off`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` e `.dockerignore` isolando artefatos sensíveis. |
| **Zero RCE no Terminal Root** | Permissão `IsSuperUser` no servidor (`403` para comuns) + parser `shlex.split` whitelisted exclusivamente via Django ORM (zero `os.system`/`subprocess`/`eval`). |

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🧩 Orientação a Objetos & Polimorfismo

Em `inventario/models.py`, o sistema utiliza **Herança Multi-Tabela**, **Polimorfismo** (`fator_exposicao()`) e **Factory Pattern** (`Factory_equipamento`):

| Classe Especializada | Tipo na Interface | `fator_exposicao()` | Papel Arquitetural |
| :--- | :--- | :---: | :--- |
| `Servidor` | `Internal Server` | **`1.5x`** | Serviços críticos de aplicação; alto impacto em caso de comprometimento. |
| `Database` | `Database` | **`1.5x`** | Repositório central de dados sensíveis; alvo primário de exfiltração. |
| `CloudEndpoint` | `Cloud Endpoint` | **`1.5x`** | Superfície exposta ou integrada a provedores externos e APIs em nuvem. |
| `Gateway` | `Gateway` | **`1.0x`** | Roteamento e transição entre sub-redes internas e externas. |
| `Firewall` | `Firewall` | **`0.5x`** | Ativo endurecido (*hardened*) dedicado à filtragem e contenção de perímetro. |
| `Workstation` | `Workstation` | **`0.5x`** | Estação de usuário final com escopo local reduzido. |

<p align="center">
  <img src="./docs/assets/spore-peeking.webp?v=1" width="128" alt="Spore espiando o motor espectral" /><br/>
  <img src="./docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📐 Motor Matemático de Propagação Espectral

Implementado em `inventario/motor_matematico.py` com **NumPy**, modelando a rede como um grafo direcionado ponderado $G = (V, E)$:

$$
b_i = \left( \sum_{v \in \text{CVEs ativas}(i)} \text{CVSS}_v \right) \cdot f_{\text{exp}}(i), \qquad x = b + A x \implies (I - A) \cdot x = b
$$

$$
\lambda_{\max}(A) = \max_{1 \le k \le n} |\lambda_k|, \qquad \rho(A) = \frac{\text{nnz}(A)}{n^2}
$$

- **Garantia Transacional de Invertibilidade:** Se uma nova conexão ou edição gerar matriz singular ($\det(I - A) \approx 0$), o motor retorna `None`, a view executa **rollback atômico** (`transaction.set_rollback(True)`) e devolve `HTTP 400 Bad Request` com `{"erro": "Matriz de dependências não invertível"}`, preservando a integridade do grafo.

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🏗️ Arquitetura Full-Stack & Containers

```mermaid
flowchart LR
    User(["Analista SOC / Superuser (Browser)"]) -->|"HTTP :2215"| Nginx["Nginx Alpine (:80)<br/>Hardened Headers + Reverse Proxy"]
    Nginx -->|"Static Bundle"| React["React 19 + React Flow 13<br/>TypeScript + Tailwind 4"]
    Nginx -->|"/api/* -> :2215"| Gunicorn["Gunicorn (>=23) + Django 6.1<br/>DRF + SimpleJWT Blacklist"]
    Gunicorn --> Engine["Motor Matemático<br/>NumPy (I - A)x = b"]
    Gunicorn --> Term["AdminTerminalEngine<br/>(Exclusivo Superuser)"]
    Gunicorn --> DB[("SQLite 3 Persistente<br/>Volume trab02_2026_2_12621CBS215_sqlite")]
    Gunicorn -->|"HTTPS REST"| NVD["NIST NVD API v2.0<br/>CVE Lookup + Auto-Scan"]
```

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 📂 Estrutura do Repositório

```text
📁 Inventario-Ativos-TI/
├── 📄 .dockerignore                     # Impede envio de .git, venv e bancos locais ao build Docker
├── 📄 .env.example                      # Modelo documentado de variáveis de ambiente (Hardening S5_15)
├── 📄 Dockerfile                        # Imagem Python 3.12-slim + Gunicorn (>=23) na porta interna 2215
├── 📄 docker-compose.yml                # Orquestração trab02_2026_2_12621CBS215 + volume SQLite persistente
├── 📄 entrypoint.sh                     # Chave criptográfica persistente, migrações e seed idempotente ('igor')
├── 📄 manage.py                         # CLI administrativo Django
├── 📄 pytest.ini & conftest.py          # Configuração e relatório amigável multiplataforma do Pytest
├── 📄 testar_projeto.py                 # Executor 1-comando da suíte de testes (Windows & Linux)
├── 📄 consolidar.py                     # Utilitário para consolidar código-fonte para revisão/estudos
├── 📄 requirements.txt                  # Dependências Python auditadas (pip-audit 0 vulnerabilidades)
│
├── 📁 .github/workflows/
│   └── 📄 ci.yml                        # CI automático: Pytest (43 testes) + pip-audit + tsc + Vite build
│
├── 📁 docs/
│   ├── 📄 GUIA_ESTUDOS_E_APRESENTACAO.md # Mapeamento completo do projeto, exemplos matemáticos e roteiro
│   └── 📁 assets/                       # Banners e divisores vetoriais SVG
│
├── 📁 projeto_inventario/               # Configurações globais Django (env vars, JWT Blacklist, Throttling)
├── 📁 inventario/                       # Core Backend
│   ├── 📄 models.py                     # Herança polimórfica, Factory_equipamento, Vulnerabilidade, ConexaoRede
│   ├── 📄 motor_matematico.py           # Solver (I - A)x = b com detecção de singularidade (NumPy)
│   ├── 📄 cve_service.py                # Cliente NIST NVD v2.0 (Lookup CVE, Auto-Scan SO/Versão e Manual)
│   ├── 📄 terminal_engine.py            # Motor whitelisted do Terminal Administrativo Root (shlex + ORM)
│   ├── 📄 permissions.py                # Permissão estrita IsSuperUser
│   ├── 📄 serializers.py                # RegisterSerializer (PBKDF2), Anti-Mass-Assignment, Espelhamento
│   ├── 📄 views.py & urls.py            # APIs REST Auth, Terminal Root, Inventário, Auto-Scan e Métricas
│   └── 📄 tests.py                      # 43 testes automatizados em 10 módulos (100% Zero Mocks)
│
└── 📁 frontend/                         # SPA React 19 + TypeScript + Tailwind CSS 4 + React Flow 13
    ├── 📄 Dockerfile & .dockerignore    # Build multi-stage (Node 20 Alpine -> Nginx Alpine)
    ├── 📄 nginx.conf                    # Reverse Proxy /api/ -> backend:2215 + Headers de Segurança
    └── 📁 src/
        ├── 📁 services/api.ts           # Cliente Axios com JWT + fila de refresh rotacionado
        ├── 📁 types/index.ts            # Contratos TypeScript sincronizados com o backend
        ├── 📁 utils/terminalCommands.ts # Catálogo e motor de autocompletar dinâmico [Tab]
        └── 📁 components/               # NetworkTopologyGraph (React Flow), AdminTerminalView, Dashboard...
```

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🔌 Endpoints da API REST

| Método | Endpoint | Acesso | Descrição |
| :---: | :--- | :---: | :--- |
| `POST` | `/api/auth/register/` | Público | Cadastra nova conta com hash PBKDF2-SHA256 e retorna tokens JWT. |
| `POST` | `/api/token/` | Público | Autentica credenciais e emite `access` + `refresh` JWT. |
| `POST` | `/api/token/refresh/` | Público | Renova `access` e rotaciona `refresh` token com segurança. |
| `GET` | `/api/auth/me/` | Autenticado | Retorna perfil autoritativo (`username`, `email`, `isSuperuser`). |
| `POST` | `/api/auth/logout/` | Autenticado | Revoga criptograficamente o `refresh` token na *blacklist*. |
| `POST` | `/api/admin/terminal/` | **Superuser** | Executa comandos administrativos reais (`403` para analistas comuns). |
| `GET` | `/api/metrics/` | Autenticado | Raio espectral ($\lambda_{\max}$), densidade ($\rho$), matriz $A_{ij}$ e contadores. |
| `GET` `POST` | `/api/equipamentos/` | Autenticado | Lista ativos no escopo do usuário e instancia novos via Factory. |
| `GET` `PATCH` `DELETE` | `/api/equipamentos/<id>/` | Autenticado | Consulta, atualiza ou remove um ativo recalculando a rede. |
| `POST` | `/api/equipamentos/<id>/cves/` | Autenticado | Vincula CVE via NIST NVD v2.0 ou cadastro manual validado. |
| `POST` | `/api/equipamentos/<id>/scan-cves/` | Autenticado | **Auto-Scan NIST:** busca e vincula CVEs críticas pelo SO/versão. |
| `DELETE` | `/api/equipamentos/<id>/cves/<code/>` | Autenticado | Desvincula CVE e recalcula o risco propagado. |
| `POST` | `/api/equipamentos/<id>/connections/` | Autenticado | Cria enlace direcional (anti-IDOR + rollback em matriz singular). |
| `PATCH` `DELETE` | `/api/equipamentos/<id>/connections/<cid>/` | Autenticado | Edita/bloqueia ou remove conexão validando posse do ativo. |
| `POST` | `/api/equipamentos/<id>/ping/` | Autenticado | Latência ORM real e portas ativas das conexões do equipamento. |

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## 🚀 Como Executar (Windows, Linux / Fedora & Docker)

### Opção 1 — Docker Compose (Recomendado — 1 Comando)

```bash
# 1. Clone o repositório
git clone https://github.com/SmokyyeSZ/Inventario-Ativos-TI.git
cd Inventario-Ativos-TI

# 2. Construa as imagens e suba os containers em segundo plano
docker compose up -d --build
```

- **Interface Web (Frontend + Proxy API):** acesse **`http://localhost:2215`**
- **Persistência de Dados (`trab02_2026_2_12621CBS215`):** o SQLite (`/usr/src/app/data/db.sqlite3`) e a chave criptográfica ficam salvos no volume `trab02_2026_2_12621CBS215_sqlite`, sobrevivendo a reinícios e reconstruções.
- **Credenciais iniciais de Superusuário (`entrypoint.sh`):** usuário **`igor`** | senha **`senha123`**.
- **Rodar os 43 testes automatizados dentro do container Linux:**
  ```bash
  docker compose exec backend pytest
  ```

---

### Opção 2 — Execução Local (Desenvolvimento)

```bash
# Backend (Windows / Linux)
python -m venv venv
# Windows: .\venv\Scripts\Activate.ps1   |   Linux/Fedora: source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver

# Testes automatizados (43 testes — 100% Zero Mocks)
python testar_projeto.py
```

Em um segundo terminal para o Frontend:
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

<img src="./docs/assets/divider.svg" alt="" width="100%" />

<p align="center">
  <img src="./docs/assets/spore-wave.webp?v=1" width="105" alt="Spore acenando" /><br/>
  Desenvolvido para estudos avançados de <b>Programação Orientada a Objetos, Arquitetura Full-Stack, Segurança de Aplicações e Cibersegurança Quantitativa</b>.<br/>
  <sub>JESTER RISK v4.0 · Security Intelligence &amp; Spectral Risk Propagation</sub>
</p>
