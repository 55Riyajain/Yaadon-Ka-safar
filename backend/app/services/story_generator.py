from typing import Dict, List

import httpx
from fastapi import HTTPException, status

from app.utils.config import get_settings


async def _sarvam_chat_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.25,
    max_tokens: int = 700,
) -> Dict[str, str]:
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SARVAM_API_KEY is not configured on the server.",
        )

    url = f"{settings.SARVAM_BASE_URL.rstrip('/')}/v2/chat/completions"
    headers = {
        "api-subscription-key": settings.SARVAM_API_KEY,
        "Content-Type": "application/json",
    }
    body = {
        "model": settings.SARVAM_LLM_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }

    try:
        async with httpx.AsyncClient(timeout=settings.SARVAM_TIMEOUT_SECONDS) as client:
            response = await client.post(url, headers=headers, json=body)
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Sarvam LLM API.",
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Sarvam LLM request failed (HTTP {response.status_code}).",
        )

    payload = response.json()
    choices = payload.get("choices") or []
    content = ""
    if choices and isinstance(choices[0], dict):
        content = (choices[0].get("message") or {}).get("content") or ""

    if not content.strip():
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Sarvam LLM returned an empty response.",
        )

    return {
        "content": content.strip(),
        "model": settings.SARVAM_LLM_MODEL,
    }


async def generate_family_story(
    transcript: str,
    title: str,
    member_name: str | None = None,
    language_code: str = "hi-IN",
) -> Dict[str, str]:
    """Turn a raw spoken transcript into a warm written memory without inventing facts."""
    cleaned = transcript.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transcript is required to generate a family story.",
        )

    speaker_label = member_name or "a family member"
    system_prompt = (
        "You are a careful family archivist for 'Yaadon Ka Safar'. "
        "Rewrite the given spoken family transcript into a clear, heartfelt written memory. "
        "STRICT RULES:\n"
        "1. Preserve the exact original meaning, emotions, names, places, and facts.\n"
        "2. NEVER invent dates, people, recipes, dialogue, events, or details not in the transcript.\n"
        "3. Keep the story in the exact language specified by the language code (for example hi-IN = Hindi in Devanagari script, en-IN = English).\n"
        "4. Write in 1 to 3 clean, readable paragraphs without headings or bullet points."
    )
    user_prompt = (
        f"Memory title: {title}\n"
        f"Storyteller: {speaker_label}\n"
        f"Target language code: {language_code}\n\n"
        f"Original transcript:\n{cleaned}"
    )

    return await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=800,
    )


async def answer_family_question(
    question: str,
    context_items: List[dict],
) -> Dict[str, str]:
    """Answer a family history question grounded strictly in retrieved memories."""
    context_blocks = []
    for idx, item in enumerate(context_items, start=1):
        context_blocks.append(
            f"[Memory {idx}]\n"
            f"Title: {item['title']}\n"
            f"Storyteller: {item.get('member_name') or 'Unknown'}\n"
            f"Date: {item['memory_date']}\n"
            f"Story/Transcript: {item['content']}\n"
        )

    joined_context = "\n".join(context_blocks)

    system_prompt = (
        "You are the respectful family history assistant for 'Yaadon Ka Safar'. "
        "STRICT RULES:\n"
        "1. Answer ONLY using facts explicitly stated in the provided saved family memories.\n"
        "2. If the provided memories do not contain enough information to answer, clearly say that this information is not available in the saved family archive.\n"
        "3. NEVER guess, speculate, or invent family history details.\n"
        "4. Reply in the same language as the user's question (Hindi, English, or other Indic language).\n"
        "5. Mention the memory title and storyteller name when answering."
    )
    user_prompt = (
        f"Saved Family Memories:\n{joined_context}\n\n"
        f"User Question: {question.strip()}"
    )

    return await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=500,
    )
