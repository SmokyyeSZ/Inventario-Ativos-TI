# 📘 Guia Completo de Estudos, Arquitetura e Apresentação — JESTER RISK

Este documento mapeia **100% do projeto `Inventario-Ativos-TI` (JESTER RISK)** — arquivo por arquivo, decisão por decisão — para você estudar com segurança e apresentar com total domínio técnico ao professor.

---

## 1. Resumo Executivo (Como explicar o projeto em 1 minuto)

O **JESTER RISK** é uma plataforma Full-Stack de Cibersegurança (**Django 6.1 + DRF + NumPy + React 19 + TypeScript + Docker**) que resolve um problema real de **SOC (Security Operations Center)**:

> Em uma rede corporativa real, uma máquina sem nenhuma falha própria ainda corre risco grave se estiver conectada a um servidor vulnerável. O JESTER RISK modela os ativos da empresa com **POO polimórfica**, coleta vulnerabilidades reais da **API do NIST NVD v2.0** (por Auto-Scan de software/versão, por código CVE ou manual) e resolve o sistema linear $(I - A) \cdot x = b$ com **NumPy** para calcular a **propagação lateral de risco** em tempo real.

```mermaid
flowchart LR
    Browser["Browser (Analista / Superuser)"] -->|"HTTP :2215"| Nginx["Nginx Alpine (:80)<br/>Frontend React + Reverse Proxy"]
    Nginx -->|"Static Bundle"| React["React 19 + TS + Tailwind 4"]
    Nginx -->|"/api/* -> :2215"| Gunicorn["Gunicorn (>=23) + Django 6.1<br/>DRF + SimpleJWT Blacklist"]
    Gunicorn --> Engine["Motor Matemático<br/>NumPy: (I - A)·x = b"]
    Gunicorn --> Terminal["AdminTerminalEngine<br/>(Exclusivo Superuser)"]
    Gunicorn --> DB[("SQLite Persistente<br/>Volume trab02_2026_2_12621CBS215_sqlite")]
    Gunicorn -->|"HTTPS REST"| NIST["NIST NVD API v2.0<br/>CVE Lookup & Auto-Scan"]
```

---

## 2. Mapa Completo de Arquivos (O que cada arquivo faz)

### A. Backend (Python / Django / NumPy)
| Arquivo | Responsabilidade Principal |
| :--- | :--- |
| `projeto_inventario/settings.py` | Configuração global hardening (**S5_15**): lê `DJANGO_SECRET_KEY`, `DJANGO_SECRET_KEY_FILE`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` e `SQLITE_DB_PATH` de variáveis de ambiente; configura `CamelCaseJSONRenderer/Parser`, `SimpleJWT` com rotação e `token_blacklist`. |
| `projeto_inventario/urls.py` | Rotas raiz (`/admin/`, `/api/token/`, `/api/token/refresh/` e inclusão de `inventario/urls.py`). |
| `inventario/models.py` | **Domínio POO:** `Equipamento` (classe base), 6 subclasses polimórficas (`Servidor`, `Database`, `CloudEndpoint`, `Gateway`, `Firewall`, `Workstation`), `Factory_equipamento`, `Vulnerabilidade` e `ConexaoRede` (`unique_together = ('origem', 'destino')`). |
| `inventario/motor_matematico.py` | **Cérebro algébrico (NumPy):** monta o vetor intrínseco $b$ e a matriz de adjacência $A$, verifica invertibilidade $\det(I - A) \neq 0$, resolve $(I - A)\cdot x = b$ via `np.linalg.solve` e persiste `risco_proprio`, `risco_final` e `peso_propagacao`. |
| `inventario/cve_service.py` | **Cliente NIST NVD v2.0:** extrai CVSS v3.1 / v3.0 / v2.0, faz busca por código CVE (`buscar_e_salvar_cve`), cadastro manual e **Auto-Scan por software/versão** (`buscar_cves_por_software` via `keywordSearch`). |
| `inventario/permissions.py` | Permissão estrita `IsSuperUser` — exige usuário autenticado com `is_superuser=True` (retorna `403 Forbidden` para analistas comuns). |
| `inventario/serializers.py` | `RegisterSerializer` (validação de força de senha + hash **PBKDF2-SHA256** via `User.objects.create_user`), `UserProfileSerializer` (nunca expõe senha), `ResponsavelField`, `EquipamentoSerializers` (com espelhamento automático `Outbound ↔ Inbound` na perspectiva de cada nó). |
| `inventario/terminal_engine.py` | **Motor do Terminal Administrativo Root:** parser seguro via `shlex.split` (zero `eval`/`subprocess`) que executa comandos reais no Django ORM (`users create --admin`, `cve patch`, `cve scan`, `asset isolate`, `asset restore`, `conn block/unblock`, `risk recalc`, `ping`, `status`). |
| `inventario/views.py` | Endpoints REST protegidos por JWT e anti-IDOR (**S5_10**): Auth (`RegisterAPI`, `CurrentUserAPI`, `LogoutAPI`), `AdminTerminalAPI`, CRUD de ativos, conexões (com `transaction.atomic()` e rollback se matriz singular), CVEs, `ScanCvesAPI`, `DashboardMetricsAPI` ($\lambda_{\max}$ e matriz de calor) e `TestarPingAPI`. |
| `inventario/urls.py` | Mapeia todas as rotas `/api/auth/*`, `/api/admin/terminal/`, `/api/equipamentos/*`, `/api/vulnerabilidades/` e `/api/metrics/`. |

### B. Frontend (React 19 / TypeScript / Tailwind CSS 4)
| Arquivo | Responsabilidade Principal |
| :--- | :--- |
| `frontend/src/types/index.ts` | Contratos TypeScript (`Asset`, `CveItem`, `NetworkConnection`, `RiskPropagationMetrics`, `AuthUser`, `TerminalExecutionResponse`, `CveScanResponse`). |
| `frontend/src/services/api.ts` | Cliente Axios com injeção automática do JWT (`Authorization: Bearer ...`) e interceptor `401` com fila única (`refreshTokenPromise`) que renova o `accessToken` e persiste o `refreshToken` rotacionado. Zero mocks. |
| `frontend/src/App.tsx` | Estado central da SPA, rotas (`/` → `/dashboard`, `/inventario`, `/equipamentos`, `/terminal`, `/login`, `/register`), carregamento simultâneo de `/auth/me/`, `/metrics/` e `/equipamentos/`, e fluxo real de `handleLogout`. |
| `frontend/src/components/LoginView.tsx` | Tela de autenticação com abas **Entrar** e **Criar Conta** (auto-login imediato + exibição real dos erros de validação de senha do Django). |
| `frontend/src/components/Navbar.tsx` | Navegação principal, badge de perfil (`ADMIN` vs `ANALISTA`), botão **Terminal Admin** (renderizado apenas para `isSuperuser`) e botão **Sair** (logout com blacklist). |
| `frontend/src/components/DashboardView.tsx` | 4 KPIs espectrais (`Total de Ativos`, `λmax`, `CVEs Não Corrigidas`, `Densidade`), Grafo Interativo e posicionamento adaptativo da Matriz de Calor. |
| `frontend/src/components/NetworkTopologyGraph.tsx` | Canvas interativo construído com **`@xyflow/react` (React Flow — padrão de mercado usado por Supabase, n8n e painéis SOC)**: Pan/Zoom suave, MiniMap, Tela Cheia, cards legíveis diferenciando **Origem (CVE ativa)** vs **Contágio Propagado**, setas direcionais animadas (`→`, `←`, `↔`), 1 clique para focar/arrastar e duplo clique para inspecionar, além de duplo auto-layout (**Clusters Force-Directed de Fruchterman–Reingold** e **Camadas Arquiteturais Sugiyama**). |
| `frontend/src/components/RiskHeatmapMatrix.tsx` | Matriz de calor $A_{ij}$ com expansão automática/manual, filtro de *Submatriz Ativa vs Completa*, rolagem com cabeçalhos *sticky* e ranking de Top Alvos Críticos. |
| `frontend/src/components/AssetInventoryTable.tsx` | Tabela filtrável/ordenável do inventário com busca por nome/IP/departamento, filtro de severidade e botão **Terminal Root** visível apenas para Superusuários. |
| `frontend/src/components/EquipmentDetails.tsx` | Inspeção detalhada de um ativo, CRUD de conexões (exibindo erro `400` real se matriz singular), lista de CVEs e ações rápidas. |
| `frontend/src/components/LinkCveModal.tsx` | Modal híbrido com 3 abas: **Auto-Scan SO/Versão (NIST)**, **Código CVE (NIST)** e **Cadastro Manual** (+ catálogo rápido em 1 clique). |
| `frontend/src/components/AdminTerminalView.tsx` | Console Administrativo Root de tela cheia em `/terminal` (histórico com setas ↑/↓, atalhos reais, bloqueio `403` visual para não-superusers). |
| `frontend/src/components/ConnectTerminalModal.tsx` | Modal de terminal contextual por ativo conectado ao `POST /api/admin/terminal/` real (exclusivo Superusuários). |
| `frontend/src/components/AddAssetModal.tsx` & `EditAssetModal.tsx` | Modais de criação/edição de ativos (campo `Responsável` opcional com fallback pro usuário logado; risco exibido como *read-only* calculado pelo motor). |

### C. Infraestrutura Docker, Testes & CI/CD
| Arquivo | Responsabilidade Principal |
| :--- | :--- |
| `Dockerfile` | Imagem Python `3.12-slim`, instala `requirements.txt`, converte CRLF→LF no `entrypoint.sh` e sobe `gunicorn` na porta interna `2215`. |
| `frontend/Dockerfile` | Build multi-stage: compila o React com `node:20-alpine` e entrega apenas os estáticos finais em `nginx:alpine`. |
| `frontend/nginx.conf` | Serve a SPA React (`try_files ... /index.html`) e faz **Reverse Proxy** de `/api/` e `/admin/` para `http://backend:2215`. |
| `docker-compose.yml` | Orquestração com convenção docente `trab02_2026_2_12621CBS215`, `restart: unless-stopped`, `DJANGO_DEBUG=False` e **volume persistente** `trab02_2026_2_12621CBS215_sqlite:/usr/src/app/data`. |
| `entrypoint.sh` | Cria pasta do volume, gera chave criptográfica persistente via `secrets.token_urlsafe(50)` se não passada por env, roda `migrate` (incluindo `token_blacklist`) e cria o superusuário `igor` de forma idempotente. |
| `inventario/tests.py` & `conftest.py` | **40 testes automatizados em 9 módulos — 100% Zero Mocks** (testes do NIST usam `ThreadingHTTPServer` TCP real em loopback `127.0.0.1`!). |
| `testar_projeto.py` & `pytest.ini` | Executor multiplataforma (Windows e Linux) com relatório explicativo em português. |
| `.github/workflows/ci.yml` | Pipeline CI automático (GitHub Actions): roda os 40 testes Pytest, auditoria `pip-audit` de vulnerabilidades em `requirements.txt`, `tsc --noEmit` e `vite build`. |

---

## 3. Os 7 Pilares Técnicos Explicados em Detalhe

### Pilar 1 — POO, Herança Multi-Tabela e Factory Pattern (`models.py`)
No Django ORM, `Servidor`, `Database`, `CloudEndpoint`, `Gateway`, `Firewall` e `Workstation` herdam de `Equipamento`. Cada uma sobrescreve o método polimórfico `fator_exposicao()`:
- **Alta exposição (`1.5x`):** `Servidor`, `Database`, `CloudEndpoint` — hospedam dados críticos ou serviços expostos.
- **Exposição intermediária (`1.0x`):** `Gateway` — roteamento entre sub-redes.
- **Menor exposição (`0.5x`):** `Firewall`, `Workstation` — perímetro endurecido ou estação individual.

O **`Factory_equipamento(dados)`** recebe o dicionário vindo do serializer DRF, limpa campos `ManyToMany` (`vulnerabilidades`, `conexoes`) que só podem ser atribuídos após `save()` e instancia dinamicamente a subclasse correta sem encher as views de `if/elif`.

---

### Pilar 2 — A Matemática Espectral Passo a Passo (`motor_matematico.py`)
Para explicar no quadro se o professor perguntar:

1. **Vetor de risco próprio ($b$):**
   $$b_i = \left(\sum_{v \in \text{CVEs ativas}(i)} \text{CVSS}_v\right) \times f_{\text{exp}}(i)$$
   *(CVEs com `status == "Corrigido"` são ignoradas!)*

2. **Matriz de adjacência ponderada ($A$):**
   Cada conexão ativa (`status != "Bloqueada"`) com peso $w \in (0, 1]$ preenche:
   - `Outbound` ($i \to j$): $A_{ij} = w$
   - `Inbound` ($j \to i$): $A_{ji} = w$
   - `Bidirecional` ($i \leftrightarrow j$): $A_{ij} = A_{ji} = w$

3. **Equação de propagação lateral:**
   O risco total de cada nó é seu risco próprio somado à fração do risco recebida de seus vizinhos:
   $$x = b + A x \iff (I - A) \cdot x = b$$

4. **Exemplo numérico rápido para demonstrar na apresentação:**
   - Suponha 2 ativos: **A** (`Servidor`, $f_{\text{exp}} = 1.5$, com CVE `10.0` $\Rightarrow b_A = 15.0$) e **B** (`Database`, sem CVEs $\Rightarrow b_B = 0.0$).
   - Conexão `Outbound` de **B** para **A** (ou `Bidirecional`) com peso $w = 0.5$:
     $$A = \begin{bmatrix} 0 & 0.5 \\ 0.5 & 0 \end{bmatrix}, \quad I - A = \begin{bmatrix} 1 & -0.5 \\ -0.5 & 1 \end{bmatrix}$$
     $$\det(I - A) = 1 \cdot 1 - (-0.5)(-0.5) = 0.75 \neq 0 \quad (\text{invertível!})$$
     Resolvendo $(I - A)x = b$:
     - $x_A = 20.0$ *(o risco próprio 15.0 cresceu para 20.0 pelo eco/retroalimentação na aresta bidirecional)*
     - $x_B = 10.0$ *(mesmo tendo 0 CVEs próprias, B herda risco crítico 10.0 por estar ligado a A!)*
   - Se alguém tentar colocar peso $w = 1.0$ bidirecional:
     $$\det(I - A) = 1 - 1 = 0 \implies \text{matriz singular!}$$
     O motor detecta `np.isclose(det, 0)` e retorna `None`. A view chama `transaction.set_rollback(True)` dentro de `transaction.atomic()` e devolve **`HTTP 400 Bad Request`** com `{"erro": "Matriz de dependências não invertível"}`, sem salvar a conexão inválida no SQLite!

5. **Raio Espectral ($\lambda_{\max}$):**
   É o maior módulo entre os autovalores de $A$: $\lambda_{\max}(A) = \max_k |\lambda_k|$. Quando $\lambda_{\max} < 1$, a série geométrica $(I - A)^{-1} = \sum_{k=0}^\infty A^k$ converge e o risco é estável. Quando $\lambda_{\max} \ge 1$, a topologia possui ciclos densos instáveis que exigem segmentação (bloquear arestas / quarentena).

---

### Pilar 3 — Segurança (Sprint 5: S5_08, S5_10, S5_15)
- **Hash de Senhas (`S5_08`):** `POST /api/auth/register/` valida a senha nos 4 validadores oficiais do Django (`UserAttributeSimilarity`, `MinimumLength`, `CommonPassword`, `NumericPassword`), cria a conta com `User.objects.create_user()` (hash **PBKDF2-SHA256** com *salt* aleatório) e usa `write_only=True` para nunca devolver senha nem hash no JSON.
- **Logout Real com Blacklist:** `POST /api/auth/logout/` chama `RefreshToken(refresh).blacklist()`, gravando o *jti* na tabela `token_blacklist_blacklistedtoken`. Qualquer tentativa de renovar a sessão com aquele token retorna `401 Unauthorized`.
- **Fechamento de IDOR (`S5_10`):**
  1. `RemoverConexaoAPI` (`PATCH`/`DELETE`): filtra `ConexaoRede` exigindo `Q(origem=ativo_atual) | Q(destino=ativo_atual)` — um analista não consegue alterar/apagar conexão de terceiro passando o `conexao_id` alheio.
  2. `AdicionarConexaoAPI`: exige que tanto `origem` quanto `destino` pertençam ao escopo de `obter_equipamentos_do_usuario(request.user)` e proíbe auto-conexão (`origem == destino`).
  3. `EquipamentoListCreate` / `EquipamentoDetalheAPI`: somente superusuários podem atribuir `responsavel` para outro usuário; analistas comuns sempre têm `responsavel = request.user` forçado no servidor.
- **Hardening (`S5_15`):** `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` e `SQLITE_DB_PATH` vêm do ambiente. No Docker, se `DJANGO_SECRET_KEY` não for definida, o `entrypoint.sh` gera uma chave aleatória forte (`secrets.token_urlsafe(50)`) e a persiste com permissão `600` no volume.

---

### Pilar 4 — Terminal Administrativo Root (`terminal_engine.py`)
- **Por que NÃO tem vulnerabilidade de Command Injection (RCE)?**
  O backend **nunca** chama `os.system`, `subprocess` nem `eval`. Ele tokeniza a entrada com `shlex.split()` e despacha para métodos Python tipados que executam operações reais no Django ORM.
- **RBAC rigoroso:** `AdminTerminalAPI` usa `permission_classes = [IsSuperUser]`. Mesmo que um analista comum tente chamar `POST /api/admin/terminal/` via `curl` ou Postman, recebe **`403 Forbidden`**.
- **Comandos de destaque para demonstrar ao vivo:**
  - `status` — telemetria global em tempo real ($\lambda_{\max}$, contas, ativos, CVEs ativas vs corrigidas).
  - `users list` e `users create admin_demo SenhaRoot!2026 --admin` — cria um novo Superusuário Admin com hash PBKDF2.
  - `cve patch CVE-2021-44228` — marca a CVE como `Corrigido` no banco e recalcula o risco da rede inteira na hora!
  - `asset isolate SRV-API-CORE01` — **Quarentena real**: muda status para `isolated`, bloqueia todas as conexões do servidor no SQLite e zera o contágio lateral nos vizinhos!
  - `asset restore SRV-API-CORE01` — desfaz a quarentena (validando invertibilidade da matriz).

---

### Pilar 5 — Auto-Scan Híbrido de CVEs (`cve_service.py`)
O sistema combina 3 estratégias reais no mesmo modal (`LinkCveModal.tsx`):
1. **Auto-Scan por Software/Versão (`POST /api/equipamentos/<id>/scan-cves/`):** consulta `?keywordSearch=<SO/versão>` na API NIST NVD v2.0, filtra entradas com métrica CVSS válida, ordena da maior criticidade para a menor e vincula as top $K$ CVEs automaticamente.
2. **Busca por Código CVE:** consulta `?cveId=CVE-XXXX-YYYY` para buscar uma vulnerabilidade exata.
3. **Cadastro Manual:** garante resiliência operacional quando a API do NIST atingir *rate limit* (`HTTP 429`) ou para falhas internas/zero-day em redes isoladas.

---

## 4. Roteiro Prático de Apresentação ao Professor (8 a 10 minutos)

O ambiente Docker em **`http://localhost:2215`** já está populado e persistido no volume `trab02_2026_2_12621CBS215_sqlite` com **50 ativos corporativos**, **20 CVEs** (18 ativas + 2 corrigidas), **18 conexões** e **2 contas** prontas:
- **Superusuário Admin:** `igor` / `senha123` (enxerga todos os **50 ativos** + tem acesso ao **Terminal Admin**).
- **Analista Comum:** `analista_demo` / `AnalistaForte!2026` (enxerga apenas os **5 ativos** sob sua responsabilidade e **não** tem acesso ao Terminal Admin).

### Passo a passo da demonstração ao vivo:
1. **Abertura — Cadastro, Isolamento e Segurança (2 min):**
   - Na tela de login (`http://localhost:2215/login`), mostre a aba **Criar Conta** (explicando validação de senha forte + hash PBKDF2-SHA256) ou entre com `analista_demo` / `AnalistaForte!2026`.
   - Mostre que o analista comum vê apenas **5 ativos**, o badge mostra `ANALISTA`, e o botão **Terminal Admin** nem aparece.
   - Tente abrir `http://localhost:2215/terminal` na barra de endereços → mostre a tela de **403 Acesso Negado**.
   - Clique em **Sair** (explicando a revogação criptográfica do *refresh token* na *blacklist*).
2. **Dashboard Espectral com 50 Ativos (2 min):**
   - Faça login como Superusuário (`igor` / `senha123`).
   - Mostre os 4 KPIs (`50 ativos`, `λmax`, `18 CVEs não corrigidas`, `Densidade`), o **Grafo Interativo** com partículas vermelhas seguindo a direção real (`Outbound →`, `Inbound ←`, `Bidirecional ↔`) e o botão *Conectados / Ver Todos (50)*.
   - Role para a **Matriz de Calor Adaptativa** (mostre o botão *Submatriz Ativa vs Completa 50×50* e o botão *Lateral / Expandir*).
3. **Validação Matemática + Rollback Atômico (2 min):**
   - Abra um ativo em **Equipamento** (ex.: `SRV-API-CORE01`), abra **Nova Conexão** e tente forçar uma conexão bidirecional com peso `1.0` entre dois nós isolados (ex.: `WS-RH-01` ↔ `WS-DIR-CEO`).
   - Mostre o alerta vermelho vindo direto do Django: **`Matriz de dependências não invertível`** (`HTTP 400`), provando o rollback transacional.
4. **Terminal Administrativo Root & Resposta a Incidentes ao Vivo (2 min):**
   - Clique em **Terminal Admin** (`/terminal`).
   - Rode `status` → mostra métricas reais.
   - Rode `asset isolate SRV-API-CORE01` → mostra o bloqueio real das conexões e a queda do risco nos bancos vizinhos (`DB-CORE-PG01`).
   - Rode `cve patch CVE-2021-44228` → mostra a vulnerabilidade mudando para `Corrigido` e o risco caindo instantaneamente. *(Se quiser desfazer depois: `cve reopen CVE-2021-44228` e `asset restore SRV-API-CORE01`).*
   - Mostre `users create novo_admin SenhaForte!2026 --admin` para demonstrar criação de administradores.
5. **Qualidade de Engenharia: Pytest + Docker + CI (1–2 min):**
   - No terminal do PC, rode:
     ```bash
     docker compose exec backend pytest
     ```
   - Mostre os **40/40 testes aprovados em ~3.8s** dentro do container Linux, sem nenhum `unittest.mock`, além do pipeline [.github/workflows/ci.yml](file:///C:/Users/FoolishWeaverr/Desktop/Estudos/Inventario-Ativos-TI/.github/workflows/ci.yml) com `pip-audit` zerado!

---

## 5. Perguntas Prováveis da Banca / Professor (com Respostas Prontas)

1. **"Por que usar $(I - A)\cdot x = b$ em vez de somar o CVSS dos vizinhos uma única vez?"**
   > Porque em redes reais existem caminhos de múltiplos saltos e ciclos (ex.: `Gateway → API → Database → Auth → API`). Somar uma vez só captura 1 salto; resolver $(I - A)\cdot x = b$ equivale à série infinita de Neumann $x = (I + A + A^2 + A^3 + \dots)b$, convergindo o risco acumulado de todos os caminhos da topologia de uma só vez.
2. **"O que acontece se o usuário criar um ciclo com peso 1.0?"**
   > A matriz $(I - A)$ se torna singular ($\det(I - A) = 0$) e o sistema não tem solução única. O `MotorMatematico` detecta `np.isclose(det, 0)` antes do `np.linalg.solve`, retorna `None`, e a view executa `transaction.set_rollback(True)` devolvendo `HTTP 400 Bad Request` para o React.
3. **"Por que você usou Nginx na frente do Gunicorn no Docker?"**
   > O Nginx serve o *bundle* estático do React compilado em multi-stage (imagem final minúscula, sem Node em produção) e atua como *Reverse Proxy* encaminhando `/api/` para `http://backend:2215` na rede interna do Docker. Assim expomos apenas uma porta externa (`2215`), evitando problemas de CORS e bloqueio de firewall.
4. **"Se eu derrubar o container com `docker compose down`, perco os 50 ativos?"**
   > Não! O banco SQLite fica salvo em `/usr/src/app/data/db.sqlite3`, montado no volume nomeado `trab02_2026_2_12621CBS215_sqlite`. Os dados e a chave criptográfica persistem entre reinícios e reconstruções (`--build`).
5. **"Como você garantiu que o Terminal Admin não vire uma brecha de execução remota de comandos (RCE)?"**
   > Primeiro, o endpoint `POST /api/admin/terminal/` exige `IsSuperUser` no servidor (qualquer analista comum recebe `403`). Segundo, o `AdminTerminalEngine` nunca chama `os.system`, `subprocess` ou `eval`; ele faz *parse* léxico com `shlex.split` e só executa ações whitelisted diretamente via Django ORM.
6. **"Como você fechou as brechas de IDOR na API?"**
   > Todas as consultas em `EquipamentoDetalheAPI`, `AdicionarConexaoAPI` e `RemoverConexaoAPI` filtram os registros pelo escopo do usuário (`obter_equipamentos_do_usuario`) e verificam posse da conexão (`Q(origem=ativo_atual) | Q(destino=ativo_atual)`). Isso está provado automaticamente no teste `test_33_anti_idor_conexoes_e_atribuicao_responsavel`.
7. **"Como funciona o logout com JWT se JWT é *stateless*?"**
   > Ativamos `rest_framework_simplejwt.token_blacklist` com rotação de *refresh tokens*. No logout (`POST /api/auth/logout/`), o servidor grava o *refresh token* na *blacklist* no SQLite, impedindo qualquer renovação futura da sessão (`401`), e o React descarta o *access token* da memória e do `localStorage`.
8. **"Como vocês testaram a API do NIST nos testes sem usar `unittest.mock`?"**
   > Subimos um servidor HTTP TCP real em memória (`http.server.ThreadingHTTPServer`) em `127.0.0.1` numa porta efêmera durante os testes `test_23` e `test_35`, e apontamos `NVD_API_BASE_URL` para ele. Assim o `requests` executa o ciclo real de rede HTTP/JSON e no `test_24` testamos falha real contra uma porta fechada!
9. **"Como o grafo topológico se organiza sozinho sem virar um emaranhado de fios quando novas conexões são criadas?"**
   > Implementamos em `NetworkTopologyGraph.tsx` a decomposição em **Componentes Conexos via BFS** (separando cada sub-rede independente) seguida pelo algoritmo físico **Force-Directed de Fruchterman–Reingold (1991)** com *Simulated Annealing*: todos os nós se repelem por força de Coulomb ($F_{\text{rep}} = k^2/d$), enquanto nós conectados se atraem como molas de Hooke ($F_{\text{att}} = d^2/k$), convergindo para equilíbrio mínimo de energia e mínimo cruzamento de arestas, com passe elíptico anti-colisão para os rótulos.
