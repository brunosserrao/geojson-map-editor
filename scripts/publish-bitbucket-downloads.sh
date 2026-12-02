#!/bin/sh
set -eu

: "${BITBUCKET_DOWNLOADS_TOKEN:?Configure BITBUCKET_DOWNLOADS_TOKEN nas variáveis protegidas do Bitbucket.}"
: "${BITBUCKET_REPO_FULL_NAME:?BITBUCKET_REPO_FULL_NAME não foi definido pela pipeline.}"

case "$BITBUCKET_REPO_FULL_NAME" in
  */*) ;;
  *)
    echo "BITBUCKET_REPO_FULL_NAME deve ter o formato workspace/repository." >&2
    exit 1
    ;;
esac

downloads_url="https://api.bitbucket.org/2.0/repositories/${BITBUCKET_REPO_FULL_NAME}/downloads"
uploaded=0

for artifact in release/*.dmg release/*.deb release/*.exe; do
  [ -f "$artifact" ] || continue
  echo "Enviando $(basename "$artifact") para Bitbucket Downloads."
  curl --fail --silent --show-error \
    --header "Authorization: Bearer ${BITBUCKET_DOWNLOADS_TOKEN}" \
    --form "files=@${artifact}" \
    "$downloads_url"
  printf '\n'
  uploaded=$((uploaded + 1))
done

if [ "$uploaded" -lt 3 ]; then
  echo "Esperava pelo menos um DMG, um DEB e um instalador EXE; arquivos enviados: $uploaded." >&2
  exit 1
fi

echo "Publicação concluída: $uploaded artefatos enviados."
