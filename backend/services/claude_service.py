"""
services/claude_service.py — All communication with the Anthropic Claude API.

generate_keyframes(prompt, refine, previous_data):
  - Validates prompt length (3–2000 chars)
  - Builds the messages array (with optional refinement context)
  - Calls Claude with a 30-second timeout
  - Strips accidental markdown fences and json.loads() the response
  - Retries once on JSON parse failure
  - Logs token usage
  - Raises HTTPException(503) on any Anthropic API error
"""
import json
import logging
import os
import re
from typing import Optional

from anthropic import AsyncAnthropic, APIError
from fastapi import HTTPException

logger = logging.getLogger("kinara.claude")

_client: Optional[AsyncAnthropic] = None


def _get_client() -> AsyncAnthropic:
    global _client
    if _client is None:
        _client = AsyncAnthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    return _client


SYSTEM_PROMPT = """You are Kinara, an AI animation assistant for professional animators.

When given a plain-language description of a motion sequence, you
return a structured JSON array of keyframes. Follow these rules:

1. Return ONLY valid JSON. No explanation, no markdown, no code fences.
2. The top-level response is an object with two keys:
   - "scene": short string describing the overall motion
   - "objects": array of animated objects

3. Each object in "objects" has:
   - "name": string (e.g. "ball", "camera", "character")
   - "keyframes": array of keyframe objects

4. Each keyframe has:
   - "frame":       integer (starting at 0)
   - "x":           float (horizontal position)
   - "y":           float (vertical position)
   - "z":           float (depth position)
   - "rotation_x":  float (degrees)
   - "rotation_y":  float (degrees)
   - "rotation_z":  float (degrees)
   - "scale":       float (1.0 = normal)
   - "opacity":     float (0.0 to 1.0)
   - "easing":      one of: "linear", "ease_in", "ease_out",
                    "ease_in_out", "spring", "bounce"

5. Assume 24fps unless specified otherwise.
6. Generate 3-30 keyframes per object.
7. Use physically plausible motion with natural acceleration/deceleration."""


def _strip_fences(text: str) -> str:
    """Remove accidental markdown code fences from Claude's response."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


async def _call_claude(messages: list) -> str:
    client = _get_client()
    response = await client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1000,
        system=SYSTEM_PROMPT,
        messages=messages,
        timeout=30.0,
    )
    usage = response.usage
    logger.info("Tokens used: %d/%d", usage.input_tokens, usage.output_tokens)
    return response.content[0].text


def _mock_keyframes(prompt: str) -> dict:
    """Return deterministic fake keyframe data when no API key is configured."""
    return {
        "scene": f"Mock: {prompt[:60]}",
        "objects": [
            {
                "name": "ball",
                "keyframes": [
                    {"frame": 0,  "x": 0.0,  "y": 5.0,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 0.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_in"},
                    {"frame": 12, "x": 0.0,  "y": 0.0,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 45.0, "scale": 1.0, "opacity": 1.0, "easing": "bounce"},
                    {"frame": 18, "x": 0.0,  "y": 1.5,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 90.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_out"},
                    {"frame": 24, "x": 0.0,  "y": 0.0,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 135.0, "scale": 1.0, "opacity": 1.0, "easing": "bounce"},
                    {"frame": 30, "x": 0.0,  "y": 0.5,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 160.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_out"},
                    {"frame": 36, "x": 0.0,  "y": 0.0,  "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 180.0, "scale": 1.0, "opacity": 1.0, "easing": "linear"},
                ],
            },
            {
                "name": "camera",
                "keyframes": [
                    {"frame": 0,  "x": 0.0, "y": 3.0, "z": 10.0, "rotation_x": -10.0, "rotation_y": 0.0, "rotation_z": 0.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_in_out"},
                    {"frame": 18, "x": 1.0, "y": 2.5, "z": 9.0,  "rotation_x": -8.0,  "rotation_y": 5.0, "rotation_z": 0.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_in_out"},
                    {"frame": 36, "x": 0.0, "y": 2.0, "z": 8.0,  "rotation_x": -5.0,  "rotation_y": 0.0, "rotation_z": 0.0, "scale": 1.0, "opacity": 1.0, "easing": "ease_in_out"},
                ],
            },
        ],
    }


async def generate_keyframes(
    prompt: str,
    refine: Optional[str] = None,
    previous_data: Optional[dict] = None,
) -> dict:
    if not prompt or len(prompt.strip()) < 3:
        raise ValueError("Prompt must be at least 3 characters")
    if len(prompt) > 2000:
        raise ValueError("Prompt must be at most 2000 characters")

    user_content = prompt.strip()
    if refine and previous_data:
        user_content += (
            f"\n\nPrevious keyframe data: {json.dumps(previous_data)}."
            f" Refinement: {refine}"
        )

    api_key = os.environ.get("ANTHROPIC_API_KEY", "")
    if not api_key or api_key.startswith("REPLACE_ME"):
        logger.warning("No valid ANTHROPIC_API_KEY set — returning mock keyframes")
        return _mock_keyframes(prompt)

    messages = [{"role": "user", "content": user_content}]

    try:
        raw = await _call_claude(messages)
        cleaned = _strip_fences(raw)
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            logger.warning("First JSON parse failed, retrying with correction prompt")
            messages.append({"role": "assistant", "content": raw})
            messages.append({
                "role": "user",
                "content": "Your previous response was not valid JSON. Return only JSON.",
            })
            raw2 = await _call_claude(messages)
            cleaned2 = _strip_fences(raw2)
            try:
                return json.loads(cleaned2)
            except json.JSONDecodeError:
                raise ValueError("AI returned invalid JSON")
    except (APIError, Exception) as exc:
        if isinstance(exc, ValueError):
            raise
        logger.error("Anthropic API error: %s", exc)
        raise HTTPException(status_code=503, detail="AI service temporarily unavailable")
