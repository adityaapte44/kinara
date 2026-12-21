"""
services/keyframe_schema.py — The shape of an animation (scene + objects + keyframes).

Everything that enters the app as keyframe data goes through AnimationData:
Claude's replies, projects saved by the client, and saved rows on export.
The Blender export writes these values into a Python script the user runs, so
numbers must really be finite numbers by the time they get there.
"""
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

EASINGS = ("linear", "ease_in", "ease_out", "ease_in_out", "spring", "bounce")

MAX_OBJECTS = 100
MAX_KEYFRAMES = 1000
MAX_FRAME = 100_000


class Keyframe(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    frame: int = Field(0, ge=0, le=MAX_FRAME)
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0
    rotation_x: float = 0.0
    rotation_y: float = 0.0
    rotation_z: float = 0.0
    scale: float = 1.0
    opacity: float = 1.0
    easing: Literal[EASINGS] = "linear"

    @field_validator("frame", mode="before")
    @classmethod
    def round_frame(cls, v: Any) -> Any:
        # Blender only accepts whole frames; int() of inf/nan would raise OverflowError
        if isinstance(v, float) and abs(v) <= MAX_FRAME:
            return round(v)
        return v

    @field_validator("easing", mode="before")
    @classmethod
    def unknown_easing_is_linear(cls, v: Any) -> Any:
        return v if v in EASINGS else "linear"


class AnimatedObject(BaseModel):
    name: str = Field("object", min_length=1, max_length=200)
    keyframes: list[Keyframe] = Field(..., max_length=MAX_KEYFRAMES)


class AnimationData(BaseModel):
    scene: str = Field("", max_length=2000)
    objects: list[AnimatedObject] = Field(default_factory=list, max_length=MAX_OBJECTS)


def normalize_animation(data: Any) -> dict:
    """Validate and return plain, safe keyframe data. Raises ValueError
    (pydantic.ValidationError) if the data isn't a usable animation."""
    return AnimationData.model_validate(data).model_dump()
