#!/usr/bin/env bash
# Phase 2: downloads the MediaPipe Face Landmarker model (Apache-2.0) so camera AI runs fully self-hosted.
set -e
cd "$(dirname "$0")/../apps/web/public/mediapipe"
curl -fL -o face_landmarker.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
echo "Model saved to apps/web/public/mediapipe/face_landmarker.task"
