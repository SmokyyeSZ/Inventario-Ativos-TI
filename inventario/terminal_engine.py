"""
Motor Real do Terminal Administrativo (Exclusivo para Superusuários).
Executa comandos estruturados via shlex diretamente contra o Django ORM,
MotorMatematico e CVEService — ZERO mocks e ZERO execução de shell do SO.
"""

import shlex
import time
import numpy as np
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q

from .cve_service import CVEService
from .models import ConexaoRede, Equipamento, Factory_equipamento, Vulnerabilidade
from .motor_matematico import MotorMatematico


TIPOS_VALIDOS = {
    "servidor": "Servidor",
    "internal server": "Internal Server",
    "database": "Database",
    "gateway": "Gateway",
    "firewall": "Firewall",
    "workstation": "Workstation",
    "cloudendpoint": "CloudEndpoint",
    "cloud endpoint": "Cloud Endpoint",
}


class AdminTerminalEngine:
    def __init__(self, actor: User, default_asset_id=None, cve_service: CVEService | None = None):
        self.actor = actor
        self.default_asset_id = default_asset_id
        self.cve_service = cve_service or CVEService()

    def _parse_flags(self, tokens: list[str]) -> tuple[list[str], dict[str, str | bool]]:
        pos: list[str] = []
        flags: dict[str, str | bool] = {}
        i = 0
        while i < len(tokens):
            tok = tokens[i]
            if tok.startswith("--"):
                chave_bruta = tok[2:]
                if "=" in chave_bruta:
                    chave, valor = chave_bruta.split("=", 1)
                    flags[chave.lower()] = valor
                elif i + 1 < len(tokens) and not tokens[i + 1].startswith("--"):
                    # Flags booleanas conhecidas não consomem argumento posicional
                    if chave_bruta.lower() in ("admin", "manual", "superuser"):
                        flags[chave_bruta.lower()] = True
                    else:
                        flags[chave_bruta.lower()] = tokens[i + 1]
                        i += 1
                else:
                    flags[chave_bruta.lower()] = True
            else:
                pos.append(tok)
            i += 1
        return pos, flags

    def _resolver_ativo(self, identificador: str | None = None) -> Equipamento | None:
        alvo = identificador if identificador is not None else self.default_asset_id
        if alvo is None or str(alvo).strip() == "":
            return None
        texto = str(alvo).strip()
        if texto.isdigit():
            ativo = Equipamento.objects.filter(pk=int(texto)).first()
            if ativo:
                return ativo
        return Equipamento.objects.filter(nome__iexact=texto).first()

    def _calcular_lambda_max(self) -> float:
        ativos = list(Equipamento.objects.all())
        n = len(ativos)
        if n == 0:
            return 0.0
        matriz_a = np.zeros((n, n))
        mapa = {a.id: idx for idx, a in enumerate(ativos)}
        for i, ativo in enumerate(ativos):
            for c in ativo.conexoes_origem.all():
                if c.status == "Bloqueada" or c.destino_id not in mapa:
                    continue
                j = mapa[c.destino_id]
                if c.direcao == "Bidirecional":
                    matriz_a[i][j] = c.peso_propagacao
                    matriz_a[j][i] = c.peso_propagacao
                elif c.direcao == "Inbound":
                    matriz_a[j][i] = c.peso_propagacao
                else:
                    matriz_a[i][j] = c.peso_propagacao
        try:
            return float(max(abs(np.linalg.eigvals(matriz_a))))
        except Exception:
            return 0.0

    def executar(self, raw_command: str) -> dict:
        cmd_str = (raw_command or "").strip()
        if not cmd_str:
            return {"ok": True, "output": [], "mutated": False}

        try:
            tokens = shlex.split(cmd_str)
        except ValueError as exc:
            return {"ok": False, "output": [f"[ERRO SINTAXE] Aspas não fechadas: {exc}"], "mutated": False}

        raiz = tokens[0].lower()
        resto = tokens[1:]

        if raiz in ("help", "?"):
            return self._cmd_help()
        if raiz == "whoami":
            return self._cmd_whoami()
        if raiz == "status":
            return self._cmd_status()
        if raiz in ("users", "user"):
            return self._cmd_users(resto)
        if raiz in ("assets", "asset"):
            return self._cmd_assets(resto)
        if raiz in ("cve", "cves"):
            return self._cmd_cve(resto)
        if raiz in ("conn", "conns"):
            return self._cmd_conn(resto)
        if raiz == "risk":
            return self._cmd_risk(resto)
        if raiz == "ping":
            return self._cmd_ping(resto)
        if raiz == "isolate":
            return self._cmd_assets(["isolate"] + resto)
        if raiz == "restore":
            return self._cmd_assets(["restore"] + resto)

        return {
            "ok": False,
            "output": [f"[ERRO] Comando desconhecido: '{raiz}'. Digite 'help' para ver a lista de comandos reais."],
            "mutated": False,
        }

    def _cmd_help(self) -> dict:
        return {
            "ok": True,
            "mutated": False,
            "output": [
                "=== JESTER RISK :: TERMINAL ADMINISTRATIVO ROOT (SUPERUSER) ===",
                "Operações executadas diretamente no banco SQLite + Motor Espectral NumPy:",
                "",
                "[SISTEMA & TELEMETRIA]",
                "  whoami                              - Exibe o administrador autenticado",
                "  status                              - Estatísticas globais reais da rede e λmax",
                "  risk recalc                         - Força recálculo global (I - A)·x = b",
                "  ping [ativo]                        - Mede latência real e lista portas ativas no banco",
                "",
                "[GESTÃO DE USUÁRIOS & CONTAS ADMIN]",
                "  users list                          - Lista todas as contas e seus níveis de acesso",
                "  users create <user> <senha> [--admin] [--email=x@y.com]",
                "                                      - Cria conta comum ou Superusuário Admin (hash PBKDF2)",
                "  users promote <user>                - Promove usuário para Superusuário Admin",
                "  users demote <user>                 - Rebaixa Superusuário para Analista comum",
                "  users delete <user>                 - Remove conta do sistema",
                "",
                "[VULNERABILIDADES (CVEs) & AUTO-SCAN NIST]",
                "  cve list [ativo]                    - Lista CVEs cadastradas (todas ou de um ativo)",
                "  cve patch <CVE-CODE>                - Marca CVE como 'Corrigido' e recalcula risco",
                "  cve reopen <CVE-CODE>               - Reabre CVE para 'Ativa' e recalcula risco",
                "  cve link <ativo> <CVE-CODE> [--manual --cvss=9.8 --sev=Critical --desc=\"...\"]",
                "  cve unlink <ativo> <CVE-CODE>       - Remove vínculo de CVE do ativo",
                "  cve scan [ativo] [--query=\"OpenSSH 8.9\"] [--limit=5]",
                "                                      - Auto-Scan real no NIST NVD v2.0 por SO/Versão",
                "",
                "[ATIVOS, QUARENTENA & CONEXÕES]",
                "  assets list                         - Lista todos os ativos de todos os usuários",
                "  asset show [ativo]                  - Detalhes completos de um ativo",
                "  asset create <nome> <tipo> <ip> [--dept=TI] [--user=igor] [--os=\"Ubuntu 24.04\"]",
                "  asset update <ativo> [--nome=...] [--tipo=...] [--ip=...] [--dept=...] [--os=...] [--user=...]",
                "  asset delete <ativo>                - Exclui ativo e recalcula malha",
                "  asset isolate [ativo]               - QUARENTENA REAL: bloqueia conexões e isola nó",
                "  asset restore [ativo]               - Restaura ativo e reativa conexões (valida det != 0)",
                "  conn list [ativo]                   - Lista conexões de rede registradas",
                "  conn block <conn_id>                - Bloqueia conexão específica e recalcula risco",
                "  conn unblock <conn_id>              - Desbloqueia conexão (com rollback se singular)",
            ],
        }

    def _cmd_whoami(self) -> dict:
        return {
            "ok": True,
            "mutated": False,
            "output": [
                f"Usuário : {self.actor.username} (ID #{self.actor.id})",
                f"E-mail  : {self.actor.email or '(não informado)'}",
                "Perfil  : SUPERUSER ROOT (Acesso Administrativo Global)",
            ],
        }

    def _cmd_status(self) -> dict:
        total_users = User.objects.count()
        total_admins = User.objects.filter(is_superuser=True).count()
        total_ativos = Equipamento.objects.count()
        total_conns = ConexaoRede.objects.count()
        conns_bloqueadas = ConexaoRede.objects.filter(status="Bloqueada").count()
        cves_ativas = Vulnerabilidade.objects.exclude(status__iexact="Corrigido").count()
        cves_corrigidas = Vulnerabilidade.objects.filter(status__iexact="Corrigido").count()
        lambda_max = self._calcular_lambda_max()

        return {
            "ok": True,
            "mutated": False,
            "output": [
                "=== TELEMETRIA GLOBAL DO SISTEMA (DADOS REAIS DO BANCO) ===",
                f"  Contas cadastradas : {total_users} ({total_admins} Superusuários / {total_users - total_admins} Analistas)",
                f"  Ativos monitorados : {total_ativos}",
                f"  Conexões de rede   : {total_conns} ({total_conns - conns_bloqueadas} ativas / {conns_bloqueadas} bloqueadas)",
                f"  CVEs mapeadas      : {cves_ativas} ativas | {cves_corrigidas} corrigidas",
                f"  Raio Espectral λmax: {lambda_max:.4f} ({'ESTÁVEL (< 1.0)' if lambda_max < 1.0 else 'ALERTA CRÍTICO (>= 1.0)'})",
            ],
        }

    def _cmd_users(self, args: list[str]) -> dict:
        if not args or args[0].lower() == "list":
            usuarios = User.objects.all().order_by("id")
            linhas = ["ID | USUÁRIO | PAPEL | ATIVOS | E-MAIL", "-" * 65]
            for u in usuarios:
                papel = "SUPERUSER" if u.is_superuser else "ANALISTA"
                qtd = Equipamento.objects.filter(responsavel=u).count()
                linhas.append(f"#{u.id:<2} | {u.username:<18} | {papel:<9} | {qtd:<6} | {u.email or '-'}")
            return {"ok": True, "output": linhas, "mutated": False}

        sub = args[0].lower()
        pos, flags = self._parse_flags(args[1:])

        if sub == "create":
            if len(pos) < 2:
                return {
                    "ok": False,
                    "output": ["Uso: users create <username> <senha> [--admin] [--email=nome@empresa.com]"],
                    "mutated": False,
                }
            username = pos[0].strip()
            senha = pos[1]
            email = str(flags.get("email", "")).strip()
            is_admin = bool(flags.get("admin") or flags.get("superuser"))

            if User.objects.filter(username__iexact=username).exists():
                return {"ok": False, "output": [f"[ERRO] Usuário '{username}' já existe."], "mutated": False}

            temp_user = User(username=username, email=email)
            try:
                validate_password(senha, user=temp_user)
            except DjangoValidationError as exc:
                return {
                    "ok": False,
                    "output": ["[ERRO VALIDAÇÃO DE SENHA]"] + [f"  - {m}" for m in exc.messages],
                    "mutated": False,
                }

            if is_admin:
                novo = User.objects.create_superuser(username=username, email=email, password=senha)
                role_label = "SUPERUSER ADMIN"
            else:
                novo = User.objects.create_user(username=username, email=email, password=senha)
                role_label = "ANALISTA COMUM"

            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[OK] Conta '{novo.username}' (ID #{novo.id}) criada com sucesso!",
                    f"     Nível de acesso : {role_label}",
                    "     Armazenamento   : Hash criptográfico PBKDF2-SHA256 aplicado.",
                ],
            }

        if sub in ("promote", "demote", "delete"):
            if not pos:
                return {"ok": False, "output": [f"Uso: users {sub} <username>"], "mutated": False}
            alvo = User.objects.filter(username__iexact=pos[0]).first()
            if not alvo:
                return {"ok": False, "output": [f"[ERRO] Usuário '{pos[0]}' não encontrado."], "mutated": False}

            if sub == "promote":
                alvo.is_superuser = True
                alvo.is_staff = True
                alvo.save(update_fields=["is_superuser", "is_staff"])
                return {
                    "ok": True,
                    "mutated": True,
                    "output": [f"[OK] Usuário '{alvo.username}' promovido para SUPERUSER ADMIN."],
                }

            if sub == "demote":
                if alvo.id == self.actor.id:
                    return {
                        "ok": False,
                        "output": ["[BLOQUEADO] Você não pode rebaixar sua própria conta ativa."],
                        "mutated": False,
                    }
                if User.objects.filter(is_superuser=True).count() <= 1 and alvo.is_superuser:
                    return {
                        "ok": False,
                        "output": ["[BLOQUEADO] O sistema precisa manter ao menos 1 superusuário ativo."],
                        "mutated": False,
                    }
                alvo.is_superuser = False
                alvo.is_staff = False
                alvo.save(update_fields=["is_superuser", "is_staff"])
                return {
                    "ok": True,
                    "mutated": True,
                    "output": [f"[OK] Usuário '{alvo.username}' rebaixado para ANALISTA COMUM."],
                }

            if sub == "delete":
                if alvo.id == self.actor.id:
                    return {
                        "ok": False,
                        "output": ["[BLOQUEADO] Você não pode excluir a própria conta logada."],
                        "mutated": False,
                    }
                nome = alvo.username
                alvo.delete()
                return {
                    "ok": True,
                    "mutated": True,
                    "output": [f"[OK] Conta '{nome}' removida permanentemente do banco."],
                }

        return {"ok": False, "output": [f"[ERRO] Subcomando inválido em users: '{sub}'."], "mutated": False}

    def _cmd_assets(self, args: list[str]) -> dict:
        if not args or args[0].lower() == "list":
            ativos = Equipamento.objects.select_related("responsavel").all().order_by("-risco_final", "id")
            if not ativos:
                return {"ok": True, "output": ["Nenhum ativo cadastrado no inventário."], "mutated": False}
            linhas = ["ID | NOME | TIPO | IP | DONO | STATUS | RISCO", "-" * 78]
            for a in ativos:
                dono = a.responsavel.username if a.responsavel else "-"
                linhas.append(
                    f"#{a.id:<2} | {a.nome:<16} | {a.tipo:<15} | {a.ip or '-':<15} | {dono:<10} | {a.status:<9} | {a.risco_final:.2f}"
                )
            return {"ok": True, "output": linhas, "mutated": False}

        sub = args[0].lower()
        pos, flags = self._parse_flags(args[1:])

        if sub == "show":
            ativo = self._resolver_ativo(pos[0] if pos else None)
            if not ativo:
                return {"ok": False, "output": ["[ERRO] Ativo não encontrado. Use: asset show <id|nome>"], "mutated": False}
            dono = ativo.responsavel.username if ativo.responsavel else "-"
            cves = list(ativo.vulnerabilidades.all())
            conns = list(ConexaoRede.objects.filter(Q(origem=ativo) | Q(destino=ativo)))
            return {
                "ok": True,
                "mutated": False,
                "output": [
                    f"=== ATIVO #{ativo.id}: {ativo.nome} ===",
                    f"  Tipo / Exposição : {ativo.tipo} (x{Factory_equipamento({'tipo': ativo.tipo}).fator_exposicao():.1f})",
                    f"  Departamento     : {ativo.departamento}",
                    f"  Responsável      : {dono}",
                    f"  IP / MAC         : {ativo.ip or '-'} / {ativo.mac or '-'}",
                    f"  SO / Software    : {ativo.sistema_operacional or '-'}",
                    f"  Status           : {ativo.status}",
                    f"  Risco Próprio    : {ativo.risco_proprio:.2f} | Risco Final: {ativo.risco_final:.2f}",
                    f"  CVEs Vinculadas  : {len(cves)} | Conexões: {len(conns)}",
                ],
            }

        if sub == "create":
            if len(pos) < 3:
                return {
                    "ok": False,
                    "output": [
                        'Uso: asset create <nome> <tipo> <ip> [--dept="TI"] [--user=igor] [--os="Ubuntu 24.04"]'
                    ],
                    "mutated": False,
                }
            nome = pos[0].strip().upper()
            tipo_raw = pos[1].strip().lower()
            tipo = TIPOS_VALIDOS.get(tipo_raw)
            if not tipo:
                return {
                    "ok": False,
                    "output": [f"[ERRO] Tipo inválido '{pos[1]}'. Opções: {', '.join(sorted(set(TIPOS_VALIDOS.values())))}."],
                    "mutated": False,
                }
            ip = pos[2].strip()
            dept = str(flags.get("dept", "Infraestrutura")).strip()
            so = str(flags.get("os", "Ubuntu Linux 24.04 LTS")).strip()
            dono_nome = str(flags.get("user", "")).strip()
            dono = self.actor
            if dono_nome:
                dono = User.objects.filter(username__iexact=dono_nome).first()
                if not dono:
                    return {"ok": False, "output": [f"[ERRO] Usuário responsável '{dono_nome}' não existe."], "mutated": False}

            novo = Factory_equipamento({
                "nome": nome,
                "tipo": tipo,
                "ip": ip,
                "departamento": dept,
                "sistema_operacional": so,
                "responsavel": dono,
                "status": "online",
            })
            novo.save()
            MotorMatematico().calcular_risco_rede()
            novo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[OK] Ativo '{novo.nome}' (ID #{novo.id}) criado como {novo.tipo} (dono: {dono.username}).",
                    f"     Risco inicial: {novo.risco_final:.2f} | Motor espectral sincronizado.",
                ],
            }

        if sub == "update":
            if not pos:
                return {
                    "ok": False,
                    "output": ["Uso: asset update <id|nome> [--nome=...] [--tipo=...] [--ip=...] [--dept=...] [--os=...] [--status=...] [--user=...]"],
                    "mutated": False,
                }
            ativo = self._resolver_ativo(pos[0])
            if not ativo:
                return {"ok": False, "output": [f"[ERRO] Ativo '{pos[0]}' não encontrado."], "mutated": False}

            alteracoes = []
            if "nome" in flags:
                ativo.nome = str(flags["nome"]).strip().upper()
                alteracoes.append(f"nome={ativo.nome}")
            if "tipo" in flags:
                tipo = TIPOS_VALIDOS.get(str(flags["tipo"]).strip().lower())
                if not tipo:
                    return {"ok": False, "output": [f"[ERRO] Tipo inválido '{flags['tipo']}'."], "mutated": False}
                ativo.tipo = tipo
                alteracoes.append(f"tipo={tipo}")
            if "ip" in flags:
                ativo.ip = str(flags["ip"]).strip()
                alteracoes.append(f"ip={ativo.ip}")
            if "dept" in flags:
                ativo.departamento = str(flags["dept"]).strip()
                alteracoes.append(f"dept={ativo.departamento}")
            if "os" in flags:
                ativo.sistema_operacional = str(flags["os"]).strip()
                alteracoes.append(f"os={ativo.sistema_operacional}")
            if "status" in flags:
                ativo.status = str(flags["status"]).strip()
                alteracoes.append(f"status={ativo.status}")
            if "user" in flags:
                novo_dono = User.objects.filter(username__iexact=str(flags["user"]).strip()).first()
                if not novo_dono:
                    return {"ok": False, "output": [f"[ERRO] Usuário '{flags['user']}' não encontrado."], "mutated": False}
                ativo.responsavel = novo_dono
                alteracoes.append(f"responsavel={novo_dono.username}")

            if not alteracoes:
                return {"ok": False, "output": ["[AVISO] Nenhuma flag de alteração informada."], "mutated": False}

            ativo.save()
            MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[OK] Ativo #{ativo.id} atualizado: {', '.join(alteracoes)}.",
                    f"     Novo Risco Final: {ativo.risco_final:.2f}.",
                ],
            }

        if sub == "delete":
            ativo = self._resolver_ativo(pos[0] if pos else None)
            if not ativo:
                return {"ok": False, "output": ["[ERRO] Ativo não encontrado."], "mutated": False}
            nome = ativo.nome
            ativo.delete()
            MotorMatematico().calcular_risco_rede()
            return {
                "ok": True,
                "mutated": True,
                "output": [f"[OK] Ativo '{nome}' removido em cascata e risco da rede recalculado."],
            }

        if sub == "isolate":
            ativo = self._resolver_ativo(pos[0] if pos else None)
            if not ativo:
                return {"ok": False, "output": ["[ERRO] Informe o ativo para isolar: asset isolate <id|nome>"], "mutated": False}
            with transaction.atomic():
                ativo.status = "isolated"
                ativo.save(update_fields=["status"])
                afetadas = ConexaoRede.objects.filter(Q(origem=ativo) | Q(destino=ativo)).exclude(
                    status="Bloqueada"
                ).update(status="Bloqueada")
                MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[QUARENTENA ATIVADA] Ativo '{ativo.nome}' ({ativo.ip}) isolado no banco de dados.",
                    f"  Conexões bloqueadas : {afetadas}",
                    f"  Risco Próprio/Final : {ativo.risco_proprio:.2f} -> {ativo.risco_final:.2f} (contágio lateral zerado)",
                ],
            }

        if sub == "restore":
            ativo = self._resolver_ativo(pos[0] if pos else None)
            if not ativo:
                return {"ok": False, "output": ["[ERRO] Informe o ativo para restaurar: asset restore <id|nome>"], "mutated": False}
            with transaction.atomic():
                ativo.status = "online"
                ativo.save(update_fields=["status"])
                reativadas = ConexaoRede.objects.filter(
                    Q(origem=ativo) | Q(destino=ativo), status="Bloqueada"
                ).update(status="Ativa")
                if MotorMatematico().calcular_risco_rede() is None:
                    transaction.set_rollback(True)
                    return {
                        "ok": False,
                        "mutated": False,
                        "output": [
                            "[ROLLBACK] Não foi possível reativar todas as conexões: matriz (I - A) ficou singular (det = 0)."
                        ],
                    }
            ativo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[QUARENTENA REMOVIDA] Ativo '{ativo.nome}' voltou para status 'online'.",
                    f"  Conexões reativadas : {reativadas}",
                    f"  Novo Risco Final    : {ativo.risco_final:.2f}",
                ],
            }

        return {"ok": False, "output": [f"[ERRO] Subcomando inválido em asset: '{sub}'."], "mutated": False}

    def _cmd_cve(self, args: list[str]) -> dict:
        if not args or args[0].lower() == "list":
            pos, _ = self._parse_flags(args[1:])
            if pos or (not args and self.default_asset_id):
                ativo = self._resolver_ativo(pos[0] if pos else None)
                if pos and not ativo:
                    return {"ok": False, "output": [f"[ERRO] Ativo '{pos[0]}' não encontrado."], "mutated": False}
            else:
                ativo = self._resolver_ativo(None) if (len(args) == 1 and self.default_asset_id) else None

            if ativo:
                vulns = list(ativo.vulnerabilidades.all().order_by("-score"))
                cabecalho = f"CVEs vinculadas a '{ativo.nome}' ({len(vulns)}):"
            else:
                vulns = list(Vulnerabilidade.objects.all().order_by("-score"))
                cabecalho = f"Catálogo global de CVEs ({len(vulns)}):"

            if not vulns:
                return {"ok": True, "output": [cabecalho, "  Nenhuma vulnerabilidade encontrada."], "mutated": False}

            linhas = [cabecalho, "CVE-CODE | CVSS | SEVERIDADE | STATUS | DESCRIÇÃO", "-" * 78]
            for v in vulns:
                desc_curta = (v.descricao[:45] + "...") if len(v.descricao) > 48 else v.descricao
                linhas.append(f"{v.cve_code:<16} | {v.score:<4.1f} | {v.severidade:<10} | {v.status:<10} | {desc_curta}")
            return {"ok": True, "output": linhas, "mutated": False}

        sub = args[0].lower()
        pos, flags = self._parse_flags(args[1:])

        if sub in ("patch", "fix", "reopen"):
            if not pos:
                return {"ok": False, "output": [f"Uso: cve {sub} <CVE-CODE>"], "mutated": False}
            codigo = pos[0].strip().upper()
            vuln = Vulnerabilidade.objects.filter(cve_code__iexact=codigo).first()
            if not vuln:
                return {"ok": False, "output": [f"[ERRO] Vulnerabilidade '{codigo}' não encontrada no banco."], "mutated": False}

            novo_status = "Corrigido" if sub in ("patch", "fix") else "Ativa"
            vuln.status = novo_status
            vuln.save(update_fields=["status"])
            MotorMatematico().calcular_risco_rede()

            ativos_afetados = list(Equipamento.objects.filter(vulnerabilidades=vuln))
            linhas = [
                f"[OK] {vuln.cve_code} alterada para status '{novo_status}'.",
                f"     Motor espectral recalculado ({len(ativos_afetados)} ativo(s) impactado(s)):",
            ]
            for a in ativos_afetados:
                linhas.append(f"       -> {a.nome}: Risco Próprio={a.risco_proprio:.2f} | Risco Final={a.risco_final:.2f}")
            return {"ok": True, "output": linhas, "mutated": True}

        if sub == "link":
            if len(pos) < 2:
                return {
                    "ok": False,
                    "output": ['Uso: cve link <ativo> <CVE-CODE> [--manual --cvss=8.5 --sev=High --desc="..."]'],
                    "mutated": False,
                }
            ativo = self._resolver_ativo(pos[0])
            if not ativo:
                return {"ok": False, "output": [f"[ERRO] Ativo '{pos[0]}' não encontrado."], "mutated": False}

            codigo = pos[1].strip().upper()
            payload = {"id": codigo, "modo": "manual" if flags.get("manual") else "api"}
            if flags.get("manual"):
                payload["cvss"] = float(flags.get("cvss", 7.5))
                payload["severidade"] = str(flags.get("sev", "High"))
                payload["descricao"] = str(flags.get("desc", f"Vulnerabilidade {codigo} registrada via Terminal Admin."))

            vuln = self.cve_service.buscar_e_salvar_cve(codigo, payload, allow_overwrite=True)
            if not vuln:
                return {
                    "ok": False,
                    "output": [f"[ERRO] CVE '{codigo}' não encontrada no NIST NVD. Use --manual --cvss=X para registrar manualmente."],
                    "mutated": False,
                }
            ativo.vulnerabilidades.add(vuln)
            MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[OK] {vuln.cve_code} (CVSS {vuln.score:.1f}) vinculada a '{ativo.nome}'.",
                    f"     Novo Risco Final de '{ativo.nome}': {ativo.risco_final:.2f}.",
                ],
            }

        if sub == "unlink":
            if len(pos) < 2:
                return {"ok": False, "output": ["Uso: cve unlink <ativo> <CVE-CODE>"], "mutated": False}
            ativo = self._resolver_ativo(pos[0])
            if not ativo:
                return {"ok": False, "output": [f"[ERRO] Ativo '{pos[0]}' não encontrado."], "mutated": False}
            vuln = Vulnerabilidade.objects.filter(cve_code__iexact=pos[1].strip()).first()
            if not vuln:
                return {"ok": False, "output": [f"[ERRO] CVE '{pos[1]}' não encontrada."], "mutated": False}
            ativo.vulnerabilidades.remove(vuln)
            MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()
            return {
                "ok": True,
                "mutated": True,
                "output": [
                    f"[OK] {vuln.cve_code} desvinculada de '{ativo.nome}'.",
                    f"     Novo Risco Final: {ativo.risco_final:.2f}.",
                ],
            }

        if sub == "scan":
            ativo = self._resolver_ativo(pos[0] if pos else None)
            if not ativo:
                return {"ok": False, "output": ['Uso: cve scan <ativo> [--query="OpenSSH 8.9"] [--limit=5]'], "mutated": False}
            termo = str(flags.get("query") or ativo.sistema_operacional or ativo.nome).strip()
            limite = int(flags.get("limit", 5))
            try:
                encontradas = self.cve_service.buscar_cves_por_software(termo, limite=limite)
            except Exception as exc:
                return {"ok": False, "output": [f"[ERRO AUTO-SCAN NIST] {exc}"], "mutated": False}

            if not encontradas:
                return {
                    "ok": True,
                    "mutated": False,
                    "output": [f"[AUTO-SCAN] Nenhuma CVE com CVSS ativo encontrada no NIST para '{termo}'."],
                }

            for v in encontradas:
                ativo.vulnerabilidades.add(v)
            MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()

            linhas = [
                f"[AUTO-SCAN CONCLUÍDO] Termo: '{termo}' | {len(encontradas)} CVE(s) vinculada(s) a '{ativo.nome}':"
            ]
            for v in encontradas:
                linhas.append(f"  + {v.cve_code} | CVSS {v.score:.1f} ({v.severidade})")
            linhas.append(f"  -> Novo Risco Final de '{ativo.nome}': {ativo.risco_final:.2f}")
            return {"ok": True, "output": linhas, "mutated": True}

        return {"ok": False, "output": [f"[ERRO] Subcomando inválido em cve: '{sub}'."], "mutated": False}

    def _cmd_conn(self, args: list[str]) -> dict:
        if not args or args[0].lower() == "list":
            pos, _ = self._parse_flags(args[1:])
            ativo = self._resolver_ativo(pos[0] if pos else None) if (pos or self.default_asset_id) else None
            if pos and not ativo:
                return {"ok": False, "output": [f"[ERRO] Ativo '{pos[0]}' não encontrado."], "mutated": False}
            if ativo:
                conns = ConexaoRede.objects.select_related("origem", "destino").filter(
                    Q(origem=ativo) | Q(destino=ativo)
                )
            else:
                conns = ConexaoRede.objects.select_related("origem", "destino").all()

            conns = list(conns.order_by("id"))
            if not conns:
                return {"ok": True, "output": ["Nenhuma conexão de rede cadastrada."], "mutated": False}

            linhas = ["ID | ORIGEM -> DESTINO | PORTA | DIREÇÃO | PESO | STATUS", "-" * 78]
            for c in conns:
                linhas.append(
                    f"#{c.id:<2} | {c.origem.nome} -> {c.destino.nome} | {c.porta:<5} | {c.direcao:<12} | {c.peso_propagacao:<4.2f} | {c.status}"
                )
            return {"ok": True, "output": linhas, "mutated": False}

        sub = args[0].lower()
        pos, _ = self._parse_flags(args[1:])
        if sub in ("block", "unblock"):
            if not pos or not pos[0].isdigit():
                return {"ok": False, "output": [f"Uso: conn {sub} <conn_id>"], "mutated": False}
            conn = ConexaoRede.objects.filter(pk=int(pos[0])).first()
            if not conn:
                return {"ok": False, "output": [f"[ERRO] Conexão #{pos[0]} não encontrada."], "mutated": False}

            novo_status = "Bloqueada" if sub == "block" else "Ativa"
            with transaction.atomic():
                conn.status = novo_status
                conn.save(update_fields=["status"])
                if MotorMatematico().calcular_risco_rede() is None:
                    transaction.set_rollback(True)
                    return {
                        "ok": False,
                        "mutated": False,
                        "output": ["[ROLLBACK] Desbloquear esta conexão torna a matriz (I - A) não invertível."],
                    }

            return {
                "ok": True,
                "mutated": True,
                "output": [f"[OK] Conexão #{conn.id} ({conn.origem.nome} -> {conn.destino.nome}) alterada para '{novo_status}'."],
            }

        return {"ok": False, "output": [f"[ERRO] Subcomando inválido em conn: '{sub}'."], "mutated": False}

    def _cmd_risk(self, args: list[str]) -> dict:
        if args and args[0].lower() not in ("recalc", "eval"):
            return {"ok": False, "output": ["Uso: risk recalc"], "mutated": False}
        ok = MotorMatematico().calcular_risco_rede()
        if ok is None:
            return {
                "ok": False,
                "mutated": False,
                "output": ["[AVISO] Rede vazia ou matriz de dependências não invertível (det(I - A) ≈ 0)."],
            }
        lmax = self._calcular_lambda_max()
        top = list(Equipamento.objects.all().order_by("-risco_final")[:8])
        linhas = [
            f"[OK] Sistema linear (I - A)·x = b resolvido com sucesso | λmax = {lmax:.4f}",
            "Ranking de Criticidade Atualizado:",
        ]
        for a in top:
            linhas.append(f"  - {a.nome:<18} | Próprio={a.risco_proprio:<6.2f} | Final={a.risco_final:<6.2f} | Status={a.status}")
        return {"ok": True, "output": linhas, "mutated": True}

    def _cmd_ping(self, args: list[str]) -> dict:
        t0 = time.perf_counter()
        ativo = self._resolver_ativo(args[0] if args else None)
        if not ativo:
            return {"ok": False, "output": ["Uso: ping <id|nome>"], "mutated": False}
        portas = sorted(
            ConexaoRede.objects.filter(Q(origem=ativo) | Q(destino=ativo))
            .exclude(status="Bloqueada")
            .values_list("porta", flat=True)
            .distinct()
        )
        latencia_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "ok": True,
            "mutated": False,
            "output": [
                f"[DIAGNÓSTICO REAL] Alvo: {ativo.nome} ({ativo.ip or 'sem IP'}) | Status: {ativo.status}",
                f"  Latência de consulta ORM : {latencia_ms:.2f} ms",
                f"  Portas ativas no grafo   : {', '.join(str(p) for p in portas) if portas else 'Nenhuma conexão ativa mapeada'}",
            ],
        }
