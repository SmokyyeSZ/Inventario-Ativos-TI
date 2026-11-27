from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers
from .models import Equipamento, Vulnerabilidade, ConexaoRede, Factory_equipamento


class UserProfileSerializer(serializers.ModelSerializer):
    """Retorna dados públicos/seguros do usuário autenticado (nunca expõe password/hash)."""

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'is_superuser', 'is_staff', 'date_joined']
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    """
    Cadastro de nova conta de analista com validação de força de senha
    e armazenamento seguro via hash PBKDF2-SHA256 (User.objects.create_user).
    """

    username = serializers.CharField(min_length=3, max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    password = serializers.CharField(write_only=True, min_length=8, style={'input_type': 'password'})
    password_confirm = serializers.CharField(
        write_only=True, required=False, allow_blank=True, style={'input_type': 'password'}
    )

    def validate_username(self, value):
        username = value.strip()
        if not username:
            raise serializers.ValidationError("O nome de usuário não pode estar vazio.")
        if ' ' in username:
            raise serializers.ValidationError("O nome de usuário não pode conter espaços.")
        if User.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError("Este nome de usuário já está em uso.")
        return username

    def validate(self, attrs):
        password = attrs.get('password', '')
        password_confirm = attrs.get('password_confirm')

        if password_confirm is not None and password_confirm != '' and password != password_confirm:
            raise serializers.ValidationError({"password_confirm": "As senhas informadas não conferem."})

        temp_user = User(username=attrs.get('username', ''), email=attrs.get('email', ''))
        try:
            validate_password(password, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})

        return attrs

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', '').strip(),
            password=validated_data['password'],
            is_superuser=False,
            is_staff=False,
        )


class ResponsavelField(serializers.Field):
    def to_representation(self, value):
        return value.username if value else ''

    def to_internal_value(self, data):
        if data is None or str(data).strip() == '':
            return None
        valor = str(data).strip()
        usuario = User.objects.filter(username__iexact=valor).first()
        if not usuario and valor.isdigit():
            usuario = User.objects.filter(pk=int(valor)).first()
        if not usuario:
            raise serializers.ValidationError(f"Usuário '{valor}' não encontrado.")
        return usuario


class VulnerabilidadeSerializers(serializers.ModelSerializer):
    id = serializers.CharField(source='cve_code', read_only=True)
    cvss = serializers.FloatField(source='score', read_only=True)

    class Meta:
        model = Vulnerabilidade
        fields = '__all__'


class ConexaoRedeSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    destino_nome = serializers.CharField(source='destino.nome', read_only=True)
    origem_id = serializers.CharField(source='origem.id', read_only=True)
    destino_id = serializers.CharField(source='destino.id', read_only=True)

    class Meta:
        model = ConexaoRede
        fields = [
            'id', 'origem_id', 'destino_id', 'destino_nome',
            'porta', 'protocolo', 'peso_propagacao', 'direcao', 'status',
        ]


VALID_EQUIPAMENTO_TIPOS = {
    'Servidor',
    'Internal Server',
    'Firewall',
    'Equipamento',
    'Database',
    'Gateway',
    'Workstation',
    'CloudEndpoint',
    'Cloud Endpoint',
}
VALID_EQUIPAMENTO_STATUS = {'online', 'warning', 'compromised', 'isolated'}


class EquipamentoSerializers(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    responsavel = ResponsavelField(required=False, allow_null=True)
    fator_exposicao = serializers.SerializerMethodField()
    cves = VulnerabilidadeSerializers(source='vulnerabilidades', many=True, read_only=True)
    conexoes = serializers.SerializerMethodField()

    class Meta:
        model = Equipamento
        fields = '__all__'
        # Anti-Mass-Assignment: métricas calculadas e relações M2M não podem ser forjadas no POST/PATCH
        read_only_fields = ['id', 'risco_proprio', 'risco_final', 'peso_propagacao', 'vulnerabilidades', 'conexoes']

    def validate_tipo(self, value):
        if value not in VALID_EQUIPAMENTO_TIPOS:
            raise serializers.ValidationError(
                f"Tipo de equipamento inválido '{value}'. Opções: {', '.join(sorted(VALID_EQUIPAMENTO_TIPOS))}."
            )
        return value

    def validate_status(self, value):
        if value not in VALID_EQUIPAMENTO_STATUS:
            raise serializers.ValidationError(
                f"Status inválido '{value}'. Opções: online, warning, compromised, isolated."
            )
        return value

    def create(self, validated_data):
        vulnerabilidades = validated_data.pop('vulnerabilidades', [])
        instancia = Factory_equipamento(validated_data)
        instancia.save()
        if vulnerabilidades:
            instancia.vulnerabilidades.set(vulnerabilidades)
        return instancia

    def get_fator_exposicao(self, obj):
        return Factory_equipamento({'tipo': obj.tipo}).fator_exposicao()

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        if ret.get('responsavel') is None:
            ret['responsavel'] = ''
        return ret

    def get_conexoes(self, obj):
        conexoes_qs = ConexaoRede.objects.filter(Q(origem=obj) | Q(destino=obj))
        resultado = []
        for conn in conexoes_qs:
            if conn.origem_id == obj.id:
                resultado.append({
                    'id': str(conn.id),
                    'origem_id': str(conn.origem_id),
                    'destino_id': str(conn.destino_id),
                    'destino_nome': conn.destino.nome,
                    'porta': conn.porta,
                    'protocolo': conn.protocolo,
                    'peso_propagacao': conn.peso_propagacao,
                    'direcao': conn.direcao,
                    'status': conn.status,
                })
            else:
                direcao_inversa = (
                    'Inbound' if conn.direcao == 'Outbound'
                    else 'Outbound' if conn.direcao == 'Inbound'
                    else 'Bidirecional'
                )
                resultado.append({
                    'id': str(conn.id),
                    'origem_id': str(obj.id),
                    'destino_id': str(conn.origem_id),
                    'destino_nome': conn.origem.nome,
                    'porta': conn.porta,
                    'protocolo': conn.protocolo,
                    'peso_propagacao': conn.peso_propagacao,
                    'direcao': direcao_inversa,
                    'status': conn.status,
                })
        return resultado
