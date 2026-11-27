from rest_framework.permissions import BasePermission


class IsSuperUser(BasePermission):
    """
    Permite acesso exclusivo a usuários autenticados com is_superuser=True
    (administradores da empresa / SOC root).
    """

    message = "Acesso restrito a Superusuários Administradores."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_superuser
        )
