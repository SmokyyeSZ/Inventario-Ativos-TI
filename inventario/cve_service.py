import math
import os
import re
import requests
from inventario.models import Vulnerabilidade

DEFAULT_NVD_BASE_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"
CVE_CODE_RE = re.compile(r"^[A-Z0-9][A-Z0-9._-]{1,19}$")
VALID_CVE_STATUSES = {"Ativa", "Mitigando", "Corrigido"}
VALID_SEVERITIES = {"Critical", "High", "Medium", "Low"}


class CVEService:
    def __init__(self, base_url: str | None = None, timeout: int = 8):
        self.base_url = (
            base_url
            or os.environ.get("NVD_API_BASE_URL", "").strip()
            or DEFAULT_NVD_BASE_URL
        )
        self.timeout = timeout

    def _headers(self) -> dict[str, str]:
        headers = {"Accept": "application/json", "User-Agent": "JesterRisk-SOC/4.0"}
        api_key = os.environ.get("NVD_API_KEY", "").strip()
        if api_key:
            headers["apiKey"] = api_key
        return headers

    def _get(self, params: dict) -> requests.Response:
        session = requests.Session()
        if self.base_url.startswith(("http://127.0.0.1", "http://localhost")):
            session.trust_env = False
        try:
            return session.get(
                self.base_url,
                params=params,
                headers=self._headers(),
                timeout=self.timeout,
            )
        finally:
            session.close()

    def _validar_codigo_cve(self, cve_id: str) -> str:
        codigo = str(cve_id or "").strip().upper()
        if not codigo or not CVE_CODE_RE.match(codigo):
            raise ValueError(
                "Código CVE inválido. Use entre 2 e 20 caracteres alfanuméricos/hífen (ex.: CVE-2021-44228)."
            )
        return codigo

    def _validar_score(self, valor) -> float:
        try:
            score = float(valor)
        except (TypeError, ValueError) as exc:
            raise ValueError("Score CVSS inválido: informe um número entre 0.0 e 10.0.") from exc
        if not math.isfinite(score) or score < 0.0 or score > 10.0:
            raise ValueError("Score CVSS fora do intervalo permitido (0.0 a 10.0).")
        return round(score, 1)

    def _normalizar_status(self, status_raw) -> str:
        if status_raw in (None, "", "Ativo", "Ativa"):
            return "Ativa"
        st = str(status_raw).strip()
        if st not in VALID_CVE_STATUSES:
            raise ValueError(f"Status de CVE inválido '{st}'. Use: Ativa, Mitigando ou Corrigido.")
        return st

    def _normalizar_severidade(self, sev_raw, score: float) -> str:
        sev = str(sev_raw or "").strip().capitalize()
        if sev in VALID_SEVERITIES:
            return sev
        if score >= 9.0:
            return "Critical"
        if score >= 7.0:
            return "High"
        if score >= 4.0:
            return "Medium"
        return "Low"

    def _extrair_metricas_nvd(self, item_cve: dict) -> tuple[float, str, str]:
        """Extrai baseScore, severidade e attackVector suportando CVSS v3.1, v3.0 e v2.0."""
        metrics = item_cve.get("metrics", {})
        for chave in ("cvssMetricV31", "cvssMetricV30"):
            lista = metrics.get(chave)
            if lista and isinstance(lista, list):
                cvss_data = lista[0].get("cvssData", {})
                score = float(cvss_data.get("baseScore", 0.0))
                sev = str(cvss_data.get("baseSeverity", "Medium")).capitalize()
                vetor = str(cvss_data.get("attackVector", "Network / Unauthenticated"))[:100]
                return score, sev, vetor

        lista_v2 = metrics.get("cvssMetricV2")
        if lista_v2 and isinstance(lista_v2, list):
            cvss_data = lista_v2[0].get("cvssData", {})
            score = float(cvss_data.get("baseScore", 0.0))
            sev_raw = lista_v2[0].get("baseSeverity") or ("High" if score >= 7.0 else "Medium")
            sev = str(sev_raw).capitalize()
            vetor = str(cvss_data.get("accessVector", "Network / Unauthenticated"))[:100]
            return score, sev, vetor

        return 0.0, "Medium", "Network / Unauthenticated"

    def _salvar_item_nvd(self, item_cve: dict, cve_id_fallback: str = "") -> Vulnerabilidade | None:
        cve_id = str(item_cve.get("id") or cve_id_fallback).strip().upper()[:20]
        if not cve_id:
            return None

        descriptions = item_cve.get("descriptions", [])
        descricao = ""
        for desc in descriptions:
            if desc.get("lang") == "en" and desc.get("value"):
                descricao = desc["value"]
                break
        if not descricao and descriptions:
            descricao = descriptions[0].get("value", "")
        if not descricao:
            descricao = f"Vulnerabilidade oficial {cve_id}"

        publicado = str(item_cve.get("published", ""))[:10]
        score, severidade, vetor_ataque = self._extrair_metricas_nvd(item_cve)

        vuln, criada = Vulnerabilidade.objects.get_or_create(
            cve_code=cve_id,
            defaults={
                "descricao": descricao,
                "categoria": "Cibersegurança",
                "severidade": severidade,
                "status": "Ativa",
                "score": score,
                "vetor_ataque": vetor_ataque,
                "data_descoberta": publicado,
            },
        )
        if criada:
            print(f"✅ Nova falha {cve_id} salva no banco!")
        else:
            print(f"ℹ️ A falha {cve_id} já existia no banco.")
        return vuln

    def buscar_e_salvar_cve(self, cve_id, dados_fallback=None, allow_overwrite: bool = False):
        if not cve_id:
            return None

        cve_id = self._validar_codigo_cve(cve_id)
        dados_fallback = dados_fallback or {}
        modo = str(dados_fallback.get("modo", "")).lower()

        # Cadastro manual validado: somente superusuário pode sobrescrever CVE já existente
        # (evita envenenamento/adulteração do catálogo compartilhado por usuário não confiável!)
        if modo == "manual":
            score = self._validar_score(dados_fallback.get("cvss", 0.0))
            severidade = self._normalizar_severidade(dados_fallback.get("severidade"), score)
            status_norm = self._normalizar_status(dados_fallback.get("status"))
            defaults = {
                "descricao": str(
                    dados_fallback.get("descricao") or "Vulnerabilidade registrada manualmente."
                )[:2000],
                "categoria": "Cibersegurança",
                "severidade": severidade,
                "status": status_norm,
                "score": score,
                "vetor_ataque": str(
                    dados_fallback.get("vetor_ataque")
                    or dados_fallback.get("vetorAtaque")
                    or "Network / Unauthenticated"
                )[:100],
                "data_descoberta": str(
                    dados_fallback.get("data_descoberta") or dados_fallback.get("dataDescoberta") or ""
                )[:50],
            }
            if allow_overwrite:
                vuln, _ = Vulnerabilidade.objects.update_or_create(
                    cve_code=cve_id, defaults=defaults
                )
            else:
                vuln, _ = Vulnerabilidade.objects.get_or_create(
                    cve_code=cve_id, defaults=defaults
                )
            return vuln

        try:
            response = self._get({"cveId": cve_id})
            if response.status_code == 200:
                dados = response.json()
                if dados.get("vulnerabilities"):
                    item = dados["vulnerabilities"][0]["cve"]
                    return self._salvar_item_nvd(item, cve_id_fallback=cve_id)
        except Exception as e:
            print(f"Erro ao buscar CVE: {e}")

        if modo == "api":
            return None

        tem_dados_manuais = any(
            k in dados_fallback for k in ("cvss", "descricao", "severidade", "vetor_ataque", "vetorAtaque")
        )
        if tem_dados_manuais:
            score = self._validar_score(dados_fallback.get("cvss", 0.0))
            severidade = self._normalizar_severidade(dados_fallback.get("severidade"), score)
            status_norm = self._normalizar_status(dados_fallback.get("status"))
            vuln, criada = Vulnerabilidade.objects.get_or_create(
                cve_code=cve_id,
                defaults={
                    "descricao": str(
                        dados_fallback.get("descricao", "Vulnerabilidade registrada manualmente.")
                    )[:2000],
                    "categoria": "Cibersegurança",
                    "severidade": severidade,
                    "status": status_norm,
                    "score": score,
                    "vetor_ataque": str(
                        dados_fallback.get("vetor_ataque")
                        or dados_fallback.get("vetorAtaque")
                        or "Network / Unauthenticated"
                    )[:100],
                    "data_descoberta": str(
                        dados_fallback.get("data_descoberta") or dados_fallback.get("dataDescoberta") or ""
                    )[:50],
                },
            )
            if criada:
                print(f"⚠️ CVE Manual {cve_id} salva via fallback do formulário!")
            return vuln

        return None

    def buscar_cves_por_software(self, termo_busca: str, limite: int = 5) -> list[Vulnerabilidade]:
        """
        Consulta real na API NIST NVD v2.0 usando keywordSearch (ex.: 'Apache 2.4.49', 'OpenSSH 8.9',
        'PostgreSQL 15.4'), filtra CVEs com pontuação CVSS válida, ordena da mais crítica para a menor
        e salva/retorna até `limite` vulnerabilidades reais (sem dados fictícios em caso de falha).
        """
        termo = str(termo_busca or "").strip()[:120]
        if not termo:
            raise ValueError("Informe o nome do software/SO e versão para o Auto-Scan (ex.: 'OpenSSH 8.9').")

        limite_seguro = max(1, min(int(limite), 15))
        results_per_page = max(limite_seguro * 3, 15)

        try:
            response = self._get({"keywordSearch": termo, "resultsPerPage": results_per_page})
        except requests.RequestException as exc:
            raise RuntimeError(
                f"Falha de comunicação com a API do NIST NVD v2.0 ({exc}). "
                "Verifique a conexão ou utilize a aba 'Cadastrar Manualmente'."
            ) from exc

        if response.status_code == 429:
            raise RuntimeError(
                "Limite de taxa (HTTP 429) da API pública do NIST NVD atingido. "
                "Aguarde alguns segundos ou cadastre manualmente."
            )
        if response.status_code != 200:
            raise RuntimeError(
                f"A API do NIST NVD retornou HTTP {response.status_code} para a busca '{termo}'."
            )

        dados = response.json()
        candidatos = []
        for entry in dados.get("vulnerabilities", []):
            item_cve = entry.get("cve", {})
            score, _, _ = self._extrair_metricas_nvd(item_cve)
            if score > 0:
                candidatos.append((score, item_cve))

        candidatos.sort(key=lambda par: par[0], reverse=True)

        salvas: list[Vulnerabilidade] = []
        for _, item_cve in candidatos[:limite_seguro]:
            vuln = self._salvar_item_nvd(item_cve)
            if vuln is not None:
                salvas.append(vuln)

        return salvas
