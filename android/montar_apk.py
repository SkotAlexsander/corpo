#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
Prato — monta o APK.

    python android/montar_apk.py            compila e assina
    python android/montar_apk.py --limpar   apaga a obra antes

O QUE ESTE SCRIPT FAZ E O QUE NÃO FAZ
-------------------------------------
FAZ:  copia os arquivos do app web para `assets/`, confere que a chave de
      assinatura existe (cria na primeira vez), chama o Gradle e leva o APK
      pronto para a Área de Trabalho.

NÃO FAZ:  não gera, não reescreve e não toca em nenhum `.java`, `.gradle`
      ou `AndroidManifest.xml`. Esses são código-fonte, versionados à mão.

> A regra vem de um prejuízo real: o `montar_app_local.py` da Vitrola
> REGERAVA as fontes Java, ficou atrasado em relação ao app, e rodá-lo
> derrubava a tela de bloqueio **em silêncio**. Gerador que reescreve o que
> foi editado à mão é armadilha de tempo. Este aqui só copia e compila.

A CHAVE DE ASSINATURA
---------------------
NÃO fica no projeto. Mora em `Documentos\chaves-prato\prato.jks` (ou onde
a variável PRATO_CHAVE apontar), e a senha vem de PRATO_SENHA. Este
repositório é público: chave e senha não entram nele, nem separadas.

Guardar essa chave é o que permite instalar a próxima versão POR CIMA desta,
sem apagar o histórico de quem usa. Perdê-la significa que a única saída
futura é desinstalar e perder tudo que estiver no aparelho. Faça backup.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PROJETO = AQUI / "projeto"
RAIZ_APP = AQUI.parent
ASSETS = PROJETO / "app" / "src" / "main" / "assets"

SDK = Path(r"A:\Dev\Android\Sdk")


def achar_jdk():
    """
    Um JDK entre 17 e 23.

    O limite de cima não é capricho: o JBR do Android Studio nesta máquina é
    o **JDK 25**, e o Gradle 8.11.1 morre nele com "Unsupported class file
    major version 69". O de baixo é o mínimo do AGP 8.9. Entre os dois,
    qualquer um serve — daí procurar em vez de fixar um caminho.
    """
    candidatos = []
    for base in [Path.home() / ".jdks", Path.home() / ".bubblewrap" / "jdk",
                 Path(r"C:\Program Files\Java"), Path(r"C:\Program Files\Eclipse Adoptium"),
                 Path(r"C:\Program Files\Microsoft"), Path(r"C:\Program Files\Zulu")]:
        if not base.exists():
            continue
        for jdk in base.iterdir():
            if (jdk / "bin" / "javac.exe").exists():
                candidatos.append(jdk)

    for jdk in candidatos:
        marca = jdk / "release"
        if not marca.exists():
            continue
        try:
            texto = marca.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for linha in texto.splitlines():
            if not linha.startswith("JAVA_VERSION="):
                continue
            versao = linha.split("=", 1)[1].strip().strip('"')
            try:
                maior = int(versao.split(".")[0])
            except ValueError:
                continue
            if 17 <= maior <= 23:
                return jdk, versao
    return None, None


JDK, JDK_VERSAO = achar_jdk()
GRADLE = Path.home() / ".gradle/wrapper/dists/gradle-8.11.1-bin/bpt9gzteqjrbo1mjrsomdt32c/gradle-8.11.1/bin/gradle.bat"

# A CHAVE E A SENHA VIVEM FORA DO PROJETO
#
# Este repositório é público. Chave de assinatura e senha não entram em
# repositório — nem separadas, nem "porque é de uso pessoal". Quem tem as
# duas consegue assinar um APK que o Android instala POR CIMA do Prato de
# quem já usa, como se fosse uma atualização legítima.
#
# Onde procurar, nesta ordem:
#   1. a variável de ambiente PRATO_CHAVE / PRATO_SENHA
#   2. Documentos\chaves-prato\prato.jks  (o padrão desta máquina)
#
# Perder a chave significa não conseguir mais atualizar o app instalado: o
# Android recusa uma versão assinada por outra chave, e a única saída passa
# a ser desinstalar — perdendo tudo que estiver no aparelho. Faça backup.
CHAVE = Path(os.environ.get("PRATO_CHAVE") or (Path.home() / "Documents/chaves-prato/prato.jks"))
SENHA = os.environ.get("PRATO_SENHA")

# A senha é obrigatória. A chave NÃO: se ela não existir, garantir_chave()
# cria uma nova mais adiante — é assim que a primeira execução funciona.
# (Se você JÁ publicou um APK e a chave sumiu, criar outra não resolve: o
# Android recusa a nova assinatura. Recupere o backup.)
if not SENHA:
    sys.exit(
        "Falta a senha da chave. Rode antes:\n"
        "    set PRATO_SENHA=a-senha-da-chave\n"
        "Ela nao fica no codigo de proposito: este repositorio e publico."
    )

# Exatamente o que o service worker guarda. Divergir aqui significa um
# arquivo faltando dentro do APK e uma tela branca no celular.
ARQUIVOS = [
    "index.html", "style.css", "app.js", "nucleo.js",
    "alimentos.js", "treinos.js", "fundo.js",
    "manifest.webmanifest",
    "icones/icone-192.png", "icones/icone-512.png", "icones/icone-maskable-512.png",
]


def erro(msg):
    print("\n  ERRO: " + msg + "\n")
    sys.exit(1)


def copiar_app():
    if ASSETS.exists():
        shutil.rmtree(ASSETS)
    ASSETS.mkdir(parents=True)

    faltando = []
    for rel in ARQUIVOS:
        origem = RAIZ_APP / rel
        if not origem.exists():
            faltando.append(rel)
            continue
        destino = ASSETS / rel
        destino.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(origem, destino)

    if faltando:
        erro("faltam arquivos do app: " + ", ".join(faltando))

    print("  %d arquivos do app copiados para assets/" % len(ARQUIVOS))


def garantir_chave():
    if CHAVE.exists():
        print("  chave de assinatura: %s (existente — atualiza por cima)" % CHAVE.name)
        return

    print("  chave de assinatura: criando %s pela primeira vez" % CHAVE.name)
    if JDK is None:
        erro("preciso de um JDK para criar a chave de assinatura")
    keytool = JDK / "bin" / "keytool.exe"
    r = subprocess.run([
        str(keytool), "-genkeypair", "-v",
        "-keystore", str(CHAVE),
        "-alias", "prato",
        "-keyalg", "RSA", "-keysize", "2048",
        "-validity", "10950",                       # 30 anos
        "-storepass", SENHA, "-keypass", SENHA,
        "-dname", "CN=Prato, OU=Pessoal, O=Prato, L=Cachoeirinha, ST=RS, C=BR",
    ], capture_output=True, text=True)
    if r.returncode != 0:
        erro("keytool falhou:\n" + (r.stderr or r.stdout))


def compilar(limpar):
    if JDK is None:
        erro("nenhum JDK entre 17 e 23 encontrado. "
             "O JBR do Android Studio é o 25 e o Gradle 8.11.1 não o aceita. "
             "Instale um JDK 21 (Adoptium) ou aponte JDK no topo deste arquivo.")
    if not GRADLE.exists():
        erro("Gradle não encontrado em %s" % GRADLE)
    if not SDK.exists():
        erro("SDK do Android não encontrado em %s" % SDK)

    ambiente = os.environ.copy()
    ambiente["JAVA_HOME"] = str(JDK)
    # As DUAS têm de concordar: o Gradle PARA quando discordam
    # ("Several environment variables contain different paths to the SDK").
    ambiente["ANDROID_HOME"] = str(SDK)
    ambiente["ANDROID_SDK_ROOT"] = str(SDK)
    ambiente["PRATO_KEYSTORE"] = str(CHAVE)
    ambiente["PRATO_SENHA"] = SENHA

    tarefas = (["clean"] if limpar else []) + ["assembleRelease"]
    print("  JDK %s  ·  %s" % (JDK_VERSAO, JDK))
    print("  compilando (%s)…" % " ".join(tarefas))

    r = subprocess.run(
        [str(GRADLE), "--no-daemon", "-q"] + tarefas,
        cwd=str(PROJETO), env=ambiente,
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if r.returncode != 0:
        saida = (r.stdout or "") + "\n" + (r.stderr or "")
        # Só as linhas que dizem alguma coisa; o Gradle é verborrágico.
        uteis = [l for l in saida.splitlines()
                 if any(m in l for m in ("error:", "ERROR", "FAILURE", "Caused by", "> ", "what went wrong"))]
        erro("o Gradle falhou:\n    " + "\n    ".join(uteis[:25] or saida.splitlines()[-25:]))


def entregar():
    apk = PROJETO / "app" / "build" / "outputs" / "apk" / "release" / "app-release.apk"
    if not apk.exists():
        erro("o Gradle terminou, mas o APK não apareceu em %s" % apk)

    area = Path(os.environ.get("OneDrive", str(Path.home()))) / "Desktop"
    if not area.exists():
        area = Path.home() / "Desktop"
    destino = area / "Prato.apk"
    shutil.copy2(apk, destino)

    tamanho = destino.stat().st_size / 1024 / 1024
    print("\n  APK pronto: %s  (%.1f MB)" % (destino, tamanho))
    return destino


def conferir(apk):
    """Confere a assinatura. APK que não instala não é entrega."""
    apksigner = None
    for versao in sorted((SDK / "build-tools").iterdir(), reverse=True):
        alvo = versao / "apksigner.bat"
        if alvo.exists():
            apksigner = alvo
            break
    if not apksigner:
        print("  (apksigner não encontrado — assinatura não conferida)")
        return

    ambiente = os.environ.copy()
    if JDK is not None:
        ambiente["JAVA_HOME"] = str(JDK)
    r = subprocess.run([str(apksigner), "verify", "--print-certs", str(apk)],
                       capture_output=True, text=True, env=ambiente,
                       encoding="utf-8", errors="replace")
    if r.returncode != 0:
        erro("o APK NÃO está assinado corretamente:\n" + (r.stderr or r.stdout))

    for linha in (r.stdout or "").splitlines():
        if "SHA-256" in linha or "signer" in linha.lower():
            print("  " + linha.strip())
    print("  assinatura conferida.")


if __name__ == "__main__":
    limpar = "--limpar" in sys.argv
    print("\n  Prato — montando o APK\n")
    copiar_app()
    garantir_chave()
    compilar(limpar)
    caminho = entregar()
    conferir(caminho)
    print("\n  Instale no celular abrindo esse arquivo pelo Gerenciador de Arquivos.\n")
