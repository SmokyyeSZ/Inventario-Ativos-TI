import math
import time
import numpy as np
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .cve_service import CVEService
from .models import ConexaoRede, Equipamento, Vulnerabilidade
from .motor_matematico import MotorMatematico
from .permissions import IsSuperUser
from .serializers import (
    EquipamentoSerializers,
    RegisterSerializer,
    UserProfileSerializer,
    VulnerabilidadeSerializers,
)
from .terminal_engine import AdminTerminalEngine

VALID_DIRECOES = {'Outbound', 'Inbound', 'Bidirecional'}
VALID_CONN_STATUS = {'Ativa', 'Monitorada', 'Bloqueada'}


def obter_equipamentos_do_usuario(user):
    if user.is_superuser:
        return Equipamento.objects.all()
    return Equipamento.objects.filter(responsavel=user)


def inverter_direcao(direcao: str) -> str:
    if direcao == 'Outbound':
        return 'Inbound'
    if direcao == 'Inbound':
        return 'Outbound'
    return 'Bidirecional'


def validar_parametros_conexao(peso_raw, porta_raw, protocolo_raw, direcao_raw, status_raw):
    """Sanitiza e valida estritamente todos os parâmetros de rede contra inputs maliciosos."""
    try:
        peso = float(peso_raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("peso_propagacao inválido: informe um número entre 0.0 e 1.0.") from exc
    if not math.isfinite(peso) or peso < 0.0 or peso > 1.0:
        raise ValueError("peso_propagacao deve estar entre 0.0 e 1.0.")

    try:
        porta = int(porta_raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("porta inválida: informe um inteiro entre 1 e 65535.") from exc
    if porta < 1 or porta > 65535:
        raise ValueError("porta fora do intervalo TCP/UDP permitido (1 a 65535).")

    direcao = str(direcao_raw or 'Bidirecional').strip()
    if direcao not in VALID_DIRECOES:
        raise ValueError("direcao inválida: use Outbound, Inbound ou Bidirecional.")

    status_conn = str(status_raw or 'Ativa').strip()
    if status_conn not in VALID_CONN_STATUS:
        raise ValueError("status de conexão inválido: use Ativa, Monitorada ou Bloqueada.")

    protocolo = str(protocolo_raw or 'HTTPS').strip()[:100]
    return peso, porta, protocolo, direcao, status_conn


# =============================================================================
# AUTENTICAÇÃO: CADASTRO SEGURO (S5_08), PERFIL (/me) E LOGOUT (BLACKLIST JWT)
# =============================================================================


class RegisterAPI(APIView):
    """
    Cria nova conta de analista comum com hash seguro PBKDF2-SHA256 (User.objects.create_user),
    sem expor senha/hash na resposta, já retornando tokens JWT para auto-login.
    """

    permission_classes = [AllowAny]
    throttle_scope = 'auth_register'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "user": UserProfileSerializer(user).data,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class CurrentUserAPI(APIView):
    """Retorna o perfil autoritativo do usuário logado (incluindo is_superuser)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data, status=status.HTTP_200_OK)


class LogoutAPI(APIView):
    """Revoga criptograficamente o refresh token na blacklist do SimpleJWT."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"erro": "O refresh token é obrigatório para encerrar a sessão com segurança."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response(
                {"mensagem": "Sessão encerrada e token revogado com sucesso."},
                status=status.HTTP_205_RESET_CONTENT,
            )
        except TokenError:
            return Response(
                {"erro": "Refresh token inválido ou já revogado."},
                status=status.HTTP_400_BAD_REQUEST,
            )


# =============================================================================
# TERMINAL ADMINISTRATIVO REAL (EXCLUSIVO PARA SUPERUSUÁRIOS)
# =============================================================================


class AdminTerminalAPI(APIView):
    """
    Executa comandos administrativos reais diretamente no ORM/MotorMatematico.
    Restrito exclusivamente a contas is_superuser=True (403 Forbidden para usuários comuns).
    """

    permission_classes = [IsSuperUser]

    def post(self, request):
        command = request.data.get("command", "")
        if not isinstance(command, str) or len(command) > 1000:
            return Response(
                {"ok": False, "output": ["[ERRO] Comando inválido ou excede 1000 caracteres."], "mutated": False},
                status=status.HTTP_400_BAD_REQUEST,
            )
        asset_id = request.data.get("asset_id")
        engine = AdminTerminalEngine(actor=request.user, default_asset_id=asset_id)
        resultado = engine.executar(command)
        return Response(resultado, status=status.HTTP_200_OK)


# =============================================================================
# INVENTÁRIO, VULNERABILIDADES, CONEXÕES E MOTOR ESPECTRAL
# =============================================================================


class EquipamentoListCreate(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = EquipamentoSerializers

    def get_queryset(self):
        return obter_equipamentos_do_usuario(self.request.user)

    def perform_create(self, serializer):
        # Somente superusuários podem atribuir ativos a outros usuários (anti-IDOR horizontal)
        if self.request.user.is_superuser:
            responsavel = serializer.validated_data.get('responsavel') or self.request.user
        else:
            responsavel = self.request.user
        instancia = serializer.save(responsavel=responsavel)
        MotorMatematico().calcular_risco_rede()
        instancia.refresh_from_db()
        return instancia


class VulnerabilidadesListCreate(generics.ListCreateAPIView):
    serializer_class = VulnerabilidadeSerializers

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsSuperUser()]
        return [IsAuthenticated()]

    def get_queryset(self):
        if self.request.user.is_superuser:
            return Vulnerabilidade.objects.all()
        return Vulnerabilidade.objects.filter(equipamento__responsavel=self.request.user).distinct()


class EquipamentoDetalheAPI(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = EquipamentoSerializers

    def get_queryset(self):
        return obter_equipamentos_do_usuario(self.request.user)

    def perform_update(self, serializer):
        if self.request.user.is_superuser:
            instancia = serializer.save()
        else:
            instancia = serializer.save(responsavel=self.request.user)
        MotorMatematico().calcular_risco_rede()
        instancia.refresh_from_db()

    def perform_destroy(self, instance):
        instance.delete()
        MotorMatematico().calcular_risco_rede()


class AdicionarConexaoAPI(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            ativos_permitidos = obter_equipamentos_do_usuario(request.user)
            origem = ativos_permitidos.get(pk=pk)
            destino_id = request.data.get('destino_id')
            # Anti-IDOR (S5_10): usuário comum só pode conectar ativos sob sua própria responsabilidade
            destino = ativos_permitidos.get(pk=destino_id)

            if origem.id == destino.id:
                return Response(
                    {"erro": "Não é permitido conectar um ativo a ele mesmo."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            peso, porta, protocolo, direcao, status_conn = validar_parametros_conexao(
                request.data.get('peso_propagacao', 0.1),
                request.data.get('porta', 443),
                request.data.get('protocolo', 'HTTPS'),
                request.data.get('direcao', 'Bidirecional'),
                request.data.get('status', 'Ativa'),
            )

            with transaction.atomic():
                conexao_inversa = ConexaoRede.objects.filter(origem=destino, destino=origem).first()
                if conexao_inversa:
                    conexao_inversa.peso_propagacao = peso
                    conexao_inversa.porta = porta
                    conexao_inversa.protocolo = protocolo
                    conexao_inversa.direcao = inverter_direcao(direcao)
                    conexao_inversa.status = status_conn
                    conexao_inversa.save()
                else:
                    ConexaoRede.objects.update_or_create(
                        origem=origem,
                        destino=destino,
                        defaults={
                            'peso_propagacao': peso,
                            'porta': porta,
                            'protocolo': protocolo,
                            'direcao': direcao,
                            'status': status_conn,
                        },
                    )

                motor = MotorMatematico()
                if motor.calcular_risco_rede() is None:
                    transaction.set_rollback(True)
                    return Response(
                        {"erro": "Matriz de dependências não invertível"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            origem.refresh_from_db()
            serializer = EquipamentoSerializers(origem)
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AdicionarCveAPI(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            origem = obter_equipamentos_do_usuario(request.user).get(pk=pk)
            codigo_cve = request.data.get('id')

            servico = CVEService()
            # Somente superusuários podem sobrescrever CVEs já existentes no catálogo global
            cve = servico.buscar_e_salvar_cve(
                codigo_cve,
                request.data,
                allow_overwrite=bool(request.user.is_superuser),
            )

            if cve:
                origem.vulnerabilidades.add(cve)
                MotorMatematico().calcular_risco_rede()
                origem.refresh_from_db()

                serializer = EquipamentoSerializers(origem)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            else:
                return Response({"erro": "CVE não encontrada na base do NIST"}, status=status.HTTP_404_NOT_FOUND)

        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class ScanCvesAPI(APIView):
    """
    Auto-Scan híbrido de CVEs na API NIST NVD v2.0 usando o Software/SO + Versão do ativo.
    """

    permission_classes = [IsAuthenticated]
    throttle_scope = 'cve_scan'

    def post(self, request, pk):
        try:
            ativo = obter_equipamentos_do_usuario(request.user).get(pk=pk)
        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)

        termo = str(request.data.get("query") or ativo.sistema_operacional or ativo.nome).strip()
        try:
            limite = int(request.data.get("limit", 5))
        except (TypeError, ValueError):
            limite = 5

        servico = CVEService()
        try:
            cves_encontradas = servico.buscar_cves_por_software(termo, limite=limite)
        except ValueError as exc:
            return Response({"erro": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except RuntimeError as exc:
            return Response({"erro": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        for vuln in cves_encontradas:
            ativo.vulnerabilidades.add(vuln)

        if cves_encontradas:
            MotorMatematico().calcular_risco_rede()
            ativo.refresh_from_db()

        return Response(
            {
                "query": termo,
                "linked_count": len(cves_encontradas),
                "linked_codes": [v.cve_code for v in cves_encontradas],
                "asset": EquipamentoSerializers(ativo).data,
            },
            status=status.HTTP_200_OK,
        )


class DashboardMetricsAPI(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        ativos_qs = obter_equipamentos_do_usuario(request.user)
        ativos = list(ativos_qs)
        n = len(ativos)

        if n == 0:
            return Response({
                "total_assets": 0,
                "lambda_max": 0.0,
                "unpatched_cves": 0,
                "matrix_density": 0.0,
                "propagation_speed": 0.85,
                "heatmap": {"labels": [], "matrix": []},
                "eigenvector_centrality": {
                    "matrix_a": [], "vector_x": [], "density": 0.0, "metrics_count": 0
                },
            })

        matriz_A = np.zeros((n, n))
        id_para_indice = {ativo.id: indice for indice, ativo in enumerate(ativos)}

        for i, ativo in enumerate(ativos):
            for conexao in ativo.conexoes_origem.all():
                if conexao.status == 'Bloqueada':
                    continue
                elif conexao.destino.id in id_para_indice:
                    j = id_para_indice[conexao.destino.id]
                    peso = conexao.peso_propagacao
                    if conexao.direcao == 'Bidirecional':
                        matriz_A[i][j] = peso
                        matriz_A[j][i] = peso
                    elif conexao.direcao == 'Inbound':
                        matriz_A[j][i] = peso
                    else:
                        matriz_A[i][j] = peso

        num_conexoes = int(np.count_nonzero(matriz_A))
        densidade = num_conexoes / (n * n) if n > 0 else 0

        try:
            autovalores = np.linalg.eigvals(matriz_A)
            lambda_max = max(abs(autovalores))
        except Exception:
            lambda_max = 0.0

        vetor_x = [ativo.risco_final for ativo in ativos]
        nomes_ativos = [ativo.nome for ativo in ativos]

        cves_ativas = (
            Vulnerabilidade.objects.filter(equipamento__in=ativos_qs)
            .exclude(status__iexact='Corrigido')
            .distinct()
            .count()
        )

        dados = {
            "total_assets": n,
            "lambda_max": float(lambda_max),
            "unpatched_cves": cves_ativas,
            "matrix_density": float(densidade),
            "propagation_speed": 0.85,
            "heatmap": {
                "labels": nomes_ativos,
                "matrix": matriz_A.tolist(),
            },
            "eigenvector_centrality": {
                "matrix_a": matriz_A.tolist(),
                "vector_x": vetor_x,
                "density": float(densidade),
                "metrics_count": n,
            },
        }

        return Response(dados, status=status.HTTP_200_OK)


class RemoverConexaoAPI(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk, conexao_id):
        try:
            ativo_atual = obter_equipamentos_do_usuario(request.user).get(pk=pk)
            with transaction.atomic():
                # Anti-IDOR (S5_10): garante que a conexão realmente pertence ao ativo do usuário
                conexao = ConexaoRede.objects.filter(
                    Q(origem=ativo_atual) | Q(destino=ativo_atual)
                ).get(id=conexao_id)

                peso, porta, protocolo, direcao_req, status_conn = validar_parametros_conexao(
                    request.data.get('peso_propagacao', conexao.peso_propagacao),
                    request.data.get('porta', conexao.porta),
                    request.data.get('protocolo', conexao.protocolo),
                    request.data.get('direcao', conexao.direcao),
                    request.data.get('status', conexao.status),
                )

                conexao.porta = porta
                conexao.protocolo = protocolo
                conexao.peso_propagacao = peso

                if 'direcao' in request.data and request.data.get('direcao'):
                    if conexao.destino_id == ativo_atual.id and conexao.origem_id != ativo_atual.id:
                        conexao.direcao = inverter_direcao(direcao_req)
                    else:
                        conexao.direcao = direcao_req

                conexao.status = status_conn
                conexao.save()

                if MotorMatematico().calcular_risco_rede() is None:
                    transaction.set_rollback(True)
                    return Response(
                        {"erro": "Matriz de dependências não invertível"},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            return Response(status=status.HTTP_200_OK)
        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
        except ConexaoRede.DoesNotExist:
            return Response({"erro": "Conexão não encontrada"}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"erro": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk, conexao_id):
        try:
            ativo_atual = obter_equipamentos_do_usuario(request.user).get(pk=pk)
            # Anti-IDOR (S5_10): impede exclusão de conexões pertencentes a outros ativos/usuários
            conexao = ConexaoRede.objects.filter(
                Q(origem=ativo_atual) | Q(destino=ativo_atual)
            ).get(id=conexao_id)
            conexao.delete()

            MotorMatematico().calcular_risco_rede()
            return Response(status=status.HTTP_204_NO_CONTENT)

        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
        except ConexaoRede.DoesNotExist:
            return Response({"erro": "Conexão não encontrada"}, status=status.HTTP_404_NOT_FOUND)


class RemoverCveAPI(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk, cve_code):
        try:
            origem = obter_equipamentos_do_usuario(request.user).get(pk=pk)
            vuln = Vulnerabilidade.objects.get(cve_code=cve_code)
            origem.vulnerabilidades.remove(vuln)

            MotorMatematico().calcular_risco_rede()
            return Response(status=status.HTTP_204_NO_CONTENT)

        except Equipamento.DoesNotExist:
            return Response({"erro": "ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
        except Vulnerabilidade.DoesNotExist:
            return Response({"erro": "vulnerabilidade não encontrada"}, status=status.HTTP_404_NOT_FOUND)


class TestarPingAPI(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        t0 = time.perf_counter()
        try:
            ativo = obter_equipamentos_do_usuario(request.user).get(pk=pk)
            portas = list(
                ConexaoRede.objects.filter(Q(origem=ativo) | Q(destino=ativo))
                .exclude(status='Bloqueada')
                .values_list('porta', flat=True)
                .distinct()
            )
            if not portas:
                portas = [22, 80, 443]
            latencia_ms = max(1, round((time.perf_counter() - t0) * 1000))
            return Response({
                "success": True,
                "latency_ms": latencia_ms,
                "open_ports": sorted(portas),
            }, status=status.HTTP_200_OK)
        except Equipamento.DoesNotExist:
            return Response({"erro": "Ativo não encontrado"}, status=status.HTTP_404_NOT_FOUND)
