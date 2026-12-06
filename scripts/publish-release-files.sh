#!/bin/sh
# Publica os instaladores de release/ no repositório via Git LFS.
#
# O plano Free do Bitbucket não permite usar a API de Downloads (resposta 402),
# então os instaladores são versionados no próprio repositório com Git LFS
# (1 GB de cota no plano Free; apague os antigos em Repository settings →
# Git Large File Storage quando a cota apertar).
#
# Uso (após npm run dist:*):
#   npm run publish:installers               # publica todos os instaladores de release/
#   npm run publish:installers caminho/...   # ou apenas os arquivos indicados
#
# Requer git-lfs (brew install git-lfs) e permissão de push na branch atual.
set -eu

project_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$project_root"

command -v git-lfs >/dev/null 2>&1 || {
  echo "Git LFS não está instalado. Instale com: brew install git-lfs" >&2
  exit 1
}

version=$(node -p "require('./package.json').version")
added=0

publish_one() {
  artifact=$1
  [ -f "$artifact" ] || { echo "Arquivo não encontrado: $artifact" >&2; exit 1; }
  filter=$(git check-attr filter -- "$artifact" | sed 's/.*: //')
  [ "$filter" = "lfs" ] || {
    echo "$artifact não está rastreado pelo Git LFS. Adicione-o ao .gitattributes." >&2
    exit 1
  }
  case "$artifact" in
    *"$version"*) ;;
    *) echo "Aviso: $(basename "$artifact") não contém a versão atual ($version)." >&2 ;;
  esac
  git add -- "$artifact"
  added=$((added + 1))
}

if [ "$#" -gt 0 ]; then
  for artifact in "$@"; do
    publish_one "$artifact"
  done
else
  found=0
  for artifact in release/*.deb release/*.exe release/*.dmg release/*.AppImage; do
    [ -f "$artifact" ] || continue
    publish_one "$artifact"
    found=1
  done
  [ "$found" -eq 1 ] || {
    echo "Nenhum instalador encontrado em release/. Gere os pacotes (npm run dist:*)." >&2
    exit 1
  }
fi

if git diff --cached --quiet; then
  echo "Nenhum instalador novo para publicar (tudo já commitado)."
  exit 0
fi

git commit -m "release: instaladores $version"
git push origin HEAD

echo "Publicação concluída: instaladores $version enviados via Git LFS."