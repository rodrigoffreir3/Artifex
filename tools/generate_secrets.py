#!/usr/bin/env python3
import secrets
import base64
from werkzeug.security import generate_password_hash

try:
    import pyotp
    has_pyotp = True
except ImportError:
    has_pyotp = False

def generate_secrets():
    print("=" * 60)
    print("🔒 GERADOR DE SEGREDOS CRIPTOGRÁFICOS — MAKER LABS PAAS")
    print("Este utilitário gera credenciais seguras para o seu arquivo .env")
    print("=" * 60)
    
    # 1. Gerar SECRET_KEY robusta (hexadecimal de 32 bytes)
    secret_key = secrets.token_hex(32)
    
    # 2. Solicitar e hash da senha do Administrador usando scrypt
    print("\n[ADMINISTRADOR] Defina a nova senha do Painel de Controle.")
    password = input("Digite a nova senha desejada: ").strip()
    if not password:
        password = "admin_default_pass_2026"
        print(f"⚠️ Nenhuma senha fornecida. Usando senha padrão temporária: '{password}'")
        
    password_hash = generate_password_hash(password, method='scrypt')
    
    # 3. Gerar segredo TOTP em Base32 (compatível com Google Authenticator)
    if has_pyotp:
        totp_secret = pyotp.random_base32()
    else:
        # Fallback manual em caso de ambiente isolado
        random_bytes = secrets.token_bytes(20)
        totp_secret = base64.b32encode(random_bytes).decode('utf-8').replace('=', '')
        
    print("\n" + "=" * 60)
    print("📝 COPIE E COLE ESTAS LINHAS NO SEU ARQUIVO .env:")
    print("=" * 60)
    print(f"SECRET_KEY={secret_key}")
    print(f"DATABASE_URL=sqlite:///instance/hardware.db")
    print(f"ADMIN_PASSWORD_HASH={password_hash}")
    print(f"ADMIN_TOTP_SECRET={totp_secret}")
    print("=" * 60)
    
    print("\nℹ️ Instruções para ativar o MFA/2FA do administrador:")
    if has_pyotp:
        totp = pyotp.TOTP(totp_secret)
        provisioning_uri = totp.provisioning_uri(name="admin@makerlabs.paas", issuer_name="Maker Labs PaaS")
        print(f"1. Escaneie este link URI em seu app Authenticator (Google/Authy) ou adicione a chave manualmente:")
        print(f"   Chave Manual: {totp_secret}")
        print(f"   Link de Provisionamento: {provisioning_uri}")
    else:
        print(f"1. Adicione manualmente esta chave secreta em seu aplicativo Authenticator:")
        print(f"   Chave Manual: {totp_secret}")
        
    print("2. Salve o arquivo .env e reinicie os containers Docker!")
    print("=" * 60 + "\n")

if __name__ == '__main__':
    generate_secrets()
