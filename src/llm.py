import json
import re

from openai import APIError, OpenAI

from .config import Settings


def _extract_json(text: str) -> dict:
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.IGNORECASE | re.DOTALL)
    body = fence.group(1) if fence else text
    start = body.find("{")
    if start == -1:
        raise ValueError("応答に JSON オブジェクトがありません。")
    obj, _ = json.JSONDecoder().raw_decode(body, start)
    return obj


class LLMClient:
    def __init__(self, settings: Settings | None = None) -> None:
        settings = settings or Settings()
        settings.validate_llm()
        self._client = OpenAI(base_url=settings.LLM_BASE_URL, api_key=settings.LLM_API_KEY)
        self._model = settings.LLM_MODEL

    def chat_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.7) -> str:
        try:
            response = self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=temperature,
            )
        except APIError as exc:
            raise RuntimeError("LLM API の呼び出しに失敗しました。接続先と設定を確認してください。") from exc
        content = response.choices[0].message.content if response.choices else None
        if not content or not content.strip():
            raise ValueError("LLM の応答が空です。")
        return content.strip()

    def chat_json(
        self, system_prompt: str, user_prompt: str, temperature: float = 0.7, max_retries: int = 3,
    ) -> dict:
        """Retry malformed responses. The SDK handles transient API errors."""
        if max_retries < 0:
            raise ValueError("max_retries は 0 以上を指定してください。")
        prompt = system_prompt
        for attempt in range(max_retries + 1):
            try:
                return _extract_json(self.chat_text(prompt, user_prompt, temperature))
            except ValueError as exc:
                if attempt == max_retries:
                    raise ValueError("LLM の応答を JSON として読み取れませんでした。") from exc
                prompt = system_prompt + "\n説明を付けず、指定された形式の有効な JSON オブジェクトのみを返してください。"
