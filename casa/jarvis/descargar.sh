#!/usr/bin/env bash
# Voz, oído y modelo de Jarvis. Comprueba la huella de cada archivo grande; si no cuadra, lo aparta.
set -euo pipefail
HF=https://huggingface.co
baja() { # destino url [sha256]
  [ -s "$1" ] && { echo "ya estaba $1"; return; }
  curl -fsSL --retry 5 -C - -o "$1.parte" "$2"
  if [ -n "${3:-}" ]; then echo "$3  $1.parte" | sha256sum -c --quiet || { mv "$1.parte" "$1.MAL"; echo "HUELLA MAL $1"; exit 1; }; fi
  mv "$1.parte" "$1"; echo "ok $1"
}
cd ~/jarvis
V=$HF/rhasspy/piper-voices/resolve/main/es/es_ES/davefx/medium
O=$HF/dropbox-dash/faster-whisper-large-v3-turbo/resolve/main
case $1 in
voz)
  baja voz/es_ES-davefx-medium.onnx $V/es_ES-davefx-medium.onnx d2c9224e122321aac3c33343957fff4d0f465226cb74c66b0f520ca3f8c0dd07
  baja voz/es_ES-davefx-medium.onnx.json $V/es_ES-davefx-medium.onnx.json
  baja voz/MODEL_CARD $V/MODEL_CARD
  baja piper/piper_tts-1.9.3-cp39-abi3-manylinux_2_17_x86_64.manylinux2014_x86_64.manylinux_2_28_x86_64.whl https://files.pythonhosted.org/packages/52/a0/4c6cbb48f649325f6085671316030e9cf359f21a8d57956735169aa00bc8/piper_tts-1.9.3-cp39-abi3-manylinux_2_17_x86_64.manylinux2014_x86_64.manylinux_2_28_x86_64.whl f84d62c0135feead44764c4c01c4c16c6808dff6494318f77002213ed72d6002;;
oido)
  for f in config.json preprocessor_config.json tokenizer.json vocabulary.json; do baja oido/$f $O/$f; done
  baja oido/model.bin $O/model.bin e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da;;
modelo)
  baja ~/becario/modelos/davidondrej_Qwen4-35B-A3B-Cloudroom-GGUF/Qwen4-35B-A3B-Cloudroom-2bit.gguf $HF/davidondrej/Qwen4-35B-A3B-Cloudroom-GGUF/resolve/main/Qwen4-35B-A3B-Cloudroom-2bit.gguf 449ec8a484c5573258aa71ec69fca20014fba5a476280ae67444d3ec4860f8db;;
esac
