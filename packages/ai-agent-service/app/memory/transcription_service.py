"""Speech-to-text transcription for audio and video memory items."""

from pathlib import Path

import httpx

from app.config import Settings


class TranscriptionService:
    """OpenAI Whisper-compatible transcription with stub fallback."""

    def __init__(self, settings: Settings, http_client: httpx.Client | None = None) -> None:
        self._settings = settings
        self._http = http_client or httpx.Client(timeout=120.0)

    def close(self) -> None:
        self._http.close()

    def transcribe_file(self, file_path: str) -> str:
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"Recording file not found: {file_path}")

        if not self._settings.llm_api_key.strip():
            return (
                f"[stub transcript] Audio/video file {path.name} received. "
                "Configure LLM_API_KEY for live transcription."
            )

        with path.open("rb") as handle:
            response = self._http.post(
                f"{self._settings.speech_api_base.rstrip('/')}/audio/transcriptions",
                headers={"Authorization": f"Bearer {self._settings.llm_api_key}"},
                files={"file": (path.name, handle)},
                data={"model": self._settings.speech_model},
            )

        if response.status_code >= 400:
            raise RuntimeError(f"Transcription failed ({response.status_code}): {response.text}")

        payload = response.json()
        text = payload.get("text")
        if not isinstance(text, str) or not text.strip():
            raise RuntimeError("Transcription provider returned empty text")
        return text.strip()
