from django.urls import path
from . import views

urlpatterns = [
    # Autenticação & Sessão
    path('api/auth/register/', views.RegisterAPI.as_view(), name='api_auth_register'),
    path('api/auth/me/', views.CurrentUserAPI.as_view(), name='api_auth_me'),
    path('api/auth/logout/', views.LogoutAPI.as_view(), name='api_auth_logout'),

    # Terminal Administrativo Real (Exclusivo Superusuários)
    path('api/admin/terminal/', views.AdminTerminalAPI.as_view(), name='api_admin_terminal'),

    # Inventário, Vulnerabilidades, Auto-Scan e Motor Espectral
    path('api/equipamentos/', views.EquipamentoListCreate.as_view(), name='api_equipamentos'),
    path('api/vulnerabilidades/', views.VulnerabilidadesListCreate.as_view(), name='api_vulnerabilidades'),
    path('api/equipamentos/<int:pk>/', views.EquipamentoDetalheAPI.as_view(), name='api_equipamento'),
    path('api/equipamentos/<int:pk>/connections/', views.AdicionarConexaoAPI.as_view(), name='api_adicionar_conexao'),
    path('api/equipamentos/<int:pk>/cves/', views.AdicionarCveAPI.as_view(), name='api_adicionar_cve'),
    path('api/equipamentos/<int:pk>/scan-cves/', views.ScanCvesAPI.as_view(), name='api_scan_cves'),
    path('api/metrics/', views.DashboardMetricsAPI.as_view(), name='api_metrics'),
    path('api/equipamentos/<int:pk>/connections/<int:conexao_id>/', views.RemoverConexaoAPI.as_view(), name='api_remover_conexao'),
    path('api/equipamentos/<int:pk>/cves/<str:cve_code>/', views.RemoverCveAPI.as_view(), name='api_remover_cve'),
    path('api/equipamentos/<int:pk>/ping/', views.TestarPingAPI.as_view(), name='api_ping_equipamento'),
]
