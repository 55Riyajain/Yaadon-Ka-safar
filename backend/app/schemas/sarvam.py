from datetime import datetime
from typing import Any, Dict, List, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field


# --- Token Factory & Sarvam 105B ---
class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(..., min_length=1, max_length=32000)


class TokenFactoryChatRequest(BaseModel):
    model: Optional[str] = Field(
        default=None,
        description="Defaults to SARVAM_LLM_MODEL (sarvam-105b). Supports sarvam-105b-conversations or any model returned by GET /api/sarvam/models.",
    )
    messages: List[ChatMessage] = Field(..., min_length=1, max_length=50)
    temperature: float = Field(default=0.2, ge=0.0, le=2.0)
    max_tokens: int = Field(default=700, ge=1, le=8192)


class StoryGenerateRequest(BaseModel):
    transcript: str = Field(..., min_length=5, max_length=20000)
    title: str = Field(default="Untitled family memory", max_length=160)
    member_name: Optional[str] = Field(default=None, max_length=120)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class StorySummarizeRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=20000)
    title: str = Field(default="", max_length=160)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class MetadataSuggestRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=20000)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class TimelineMemoryInput(BaseModel):
    title: str = Field(default="", max_length=160)
    date: str = Field(default="", max_length=64)
    member_name: str = Field(default="", max_length=120)
    location: str = Field(default="", max_length=140)
    text: str = Field(default="", max_length=4000)


class TimelineExtractRequest(BaseModel):
    memories: List[TimelineMemoryInput] = Field(..., min_length=1, max_length=20)


class StoryChaptersRequest(BaseModel):
    text: str = Field(..., min_length=10, max_length=20000)
    title: str = Field(default="", max_length=160)
    duration_sec: int = Field(default=0, ge=0, le=36000)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class StoryHighlightsRequest(BaseModel):
    text: str = Field(..., min_length=10, max_length=20000)
    title: str = Field(default="", max_length=160)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class StoryGapsRequest(BaseModel):
    text: str = Field(default="", max_length=20000)
    title: str = Field(default="", max_length=160)
    metadata_note: str = Field(default="", max_length=1000)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)


class SingleMemoryAskRequest(BaseModel):
    title: str = Field(default="", max_length=160)
    member_name: str = Field(default="", max_length=120)
    memory_date: str = Field(default="", max_length=64)
    location: str = Field(default="", max_length=140)
    text: str = Field(..., min_length=5, max_length=20000)
    question: str = Field(..., min_length=2, max_length=800)


class IntelligenceMemoryInput(BaseModel):
    title: str = Field(default="", max_length=160)
    member_name: str = Field(default="", max_length=120)
    year: str = Field(default="", max_length=16)
    location: str = Field(default="", max_length=140)
    text: str = Field(default="", max_length=2000)


class KnownMemberInput(BaseModel):
    name: str = Field(default="", max_length=120)
    relation: str = Field(default="", max_length=120)


class FamilyConnectionsRequest(BaseModel):
    memories: List[IntelligenceMemoryInput] = Field(..., min_length=1, max_length=25)
    known_members: List[KnownMemberInput] = Field(default_factory=list, max_length=40)


class FamilyQuizRequest(BaseModel):
    memories: List[IntelligenceMemoryInput] = Field(..., min_length=1, max_length=20)
    language_code: str = Field(default="en-IN", min_length=2, max_length=16)
    count: int = Field(default=5, ge=1, le=8)


# --- Sarvam Prism (Decisions API) ---
class PrismQuestion(BaseModel):
    type: Literal["noul", "choice", "score"]
    instructions: Optional[str] = Field(default=None, max_length=2000)
    criteria: Optional[Union[Dict[str, str], List[str]]] = None


class PrismDecisionRequest(BaseModel):
    state: Union[str, Dict[str, Any]]
    questions: Dict[str, PrismQuestion] = Field(..., min_length=1, max_length=25)
    model: Optional[str] = None


class MemoryClassifyRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=20000)


# --- Mayura / Sarvam Translate ---
class TranslateRequest(BaseModel):
    input: str = Field(..., min_length=1, max_length=2000)
    source_language_code: str = Field(default="auto", min_length=2, max_length=16)
    target_language_code: str = Field(default="en-IN", min_length=2, max_length=16)
    model: Literal["mayura:v1", "sarvam-translate:v1"] = "mayura:v1"
    mode: Optional[
        Literal["formal", "classic-colloquial", "modern-colloquial", "code-mixed"]
    ] = None
    output_script: Optional[
        Literal["roman", "fully-native", "spoken-form-in-native"]
    ] = None
    numerals_format: Optional[Literal["international", "native"]] = None
    speaker_gender: Optional[Literal["Male", "Female"]] = None


# --- Bulbul Direct TTS ---
class BulbulSpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language_code: str = Field(default="hi-IN", min_length=2, max_length=16)
    speaker: Optional[str] = Field(default=None, max_length=100)


# --- Content Studio: Instant Voice Cloning & Dubbing ---
class VoiceCloneSpeakRequest(BaseModel):
    voice_id: str = Field(..., min_length=3, max_length=128)
    text: str = Field(..., min_length=1, max_length=2000)
    language_code: Optional[str] = Field(default=None, min_length=2, max_length=16)
    speech_sample_rate: Optional[int] = Field(default=22050, ge=8000, le=48000)
    consent_granted: bool = Field(
        default=False,
        description="Explicit confirmation that the speaker gave consent to synthesize their voice.",
    )
    subject_name: Optional[str] = Field(default=None, max_length=150)
    consent_note: Optional[str] = Field(default=None, max_length=500)


class DubbingJobCreateRequest(BaseModel):
    source_language_code: Optional[str] = Field(default=None, min_length=2, max_length=16)
    target_language_codes: List[str] = Field(..., min_length=1, max_length=12)
    num_speakers: Optional[int] = Field(default=None, ge=1, le=20)
    export_options: Optional[List[str]] = None
    editor_flow: bool = False
    consent_granted: bool = Field(
        default=False,
        description="Explicit confirmation that recorded family members consented to dubbing.",
    )
    subject_name: Optional[str] = Field(default=None, max_length=150)


# --- Voice Agents (Samvaad) ---
class VoiceAgentDeploymentRequest(BaseModel):
    payload: Dict[str, Any] = Field(
        ...,
        description="Deployment configuration payload forwarded to Sarvam Voice Agents App Authoring API.",
    )


# --- Consent & Usage Logging ---
class ConsentCreateRequest(BaseModel):
    consent_type: Literal["voice_cloning", "sensitive_recording", "ai_processing", "dubbing"]
    subject_name: str = Field(..., min_length=2, max_length=150)
    memory_id: Optional[str] = None
    granted: bool = True
    consent_note: Optional[str] = Field(default=None, max_length=500)


class ConsentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    memory_id: Optional[str] = None
    consent_type: str
    subject_name: str
    granted: bool
    consent_note: Optional[str] = None
    granted_at: datetime
    revoked_at: Optional[datetime] = None


class UsageLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    service: str
    model: Optional[str] = None
    operation: str
    status_code: Optional[int] = None
    latency_ms: Optional[int] = None
    input_chars: Optional[int] = None
    success: bool
    error_summary: Optional[str] = None
    created_at: datetime
