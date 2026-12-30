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
V=$HF/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323
O=$HF/dropbox-dash/faster-whisper-large-v3-turbo/resolve/main
case $1 in
voz)
  mkdir -p voz/supertonic/onnx voz/supertonic/voice_styles
  baja voz/supertonic/onnx/duration_predictor.onnx $V/onnx/duration_predictor.onnx c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db
  baja voz/supertonic/onnx/text_encoder.onnx $V/onnx/text_encoder.onnx c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff
  baja voz/supertonic/onnx/vector_estimator.onnx $V/onnx/vector_estimator.onnx 883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c
  baja voz/supertonic/onnx/vocoder.onnx $V/onnx/vocoder.onnx 085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba
  for f in onnx/tts.json onnx/unicode_indexer.json voice_styles/{M,F}{1,2,3,4,5}.json LICENSE; do baja voz/supertonic/$f $V/$f; done
  baja voz/supertonic-1.3.1-py3-none-any.whl https://files.pythonhosted.org/packages/8f/9f/d3c0367115b378d09a3866502609841c283fbd48c5b8f58902a03f81b752/supertonic-1.3.1-py3-none-any.whl 0079c9d4166008b8a6eeae95f20c092148786b7232192dd3dd9f358960c6c077
  python3 -I -m zipfile -e voz/supertonic-1.3.1-py3-none-any.whl voz/lib;;
oido)
  for f in config.json preprocessor_config.json tokenizer.json vocabulary.json; do baja oido/$f $O/$f; done
  baja oido/model.bin $O/model.bin e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da;;
modelo)
  baja ~/becario/modelos/davidondrej_Qwen4-35B-A3B-Cloudroom-GGUF/Qwen4-35B-A3B-Cloudroom-2bit.gguf $HF/davidondrej/Qwen4-35B-A3B-Cloudroom-GGUF/resolve/main/Qwen4-35B-A3B-Cloudroom-2bit.gguf 449ec8a484c5573258aa71ec69fca20014fba5a476280ae67444d3ec4860f8db;;
esac
