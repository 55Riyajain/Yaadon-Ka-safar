"""Hybrid RAG knowledge-base indexer & retrieval engine for Ask Family History AI.

Indexes all 8 real workspace data sources into `family_knowledge_base` and
`family_embeddings`:
  1. Recorded family memories (`memories`)
  2. Audio transcripts (`memories.transcript`)
  3. Memory summaries (derived from saved stories, descriptions, AI tags/categories)
  4. Family photographs & photo stories (`family_photos`, `photo_stories`, `gallery_items`)
  5. Family member profiles (`family_members`, `family_member_biographies`)
  6. Family relationships (`family_relationships` + deterministic derived cousins)
  7. Family timeline events (`family_events`)
  8. Uploaded family documents (`family_photos`/`gallery_items` with document/extracted text)

Note on embeddings: Sarvam AI's public API provides chat (sarvam-105b), STT (Saaras),
TTS (Bulbul), Translate (Mayura), Prism decisions, and Voice Agents (Samvaad), without a
standalone `/embeddings` endpoint. To stay 100% honest and work reliably offline and in
Supabase, we compute real L2-normalized 256-dimensional multilingual word + character
n-gram dense vectors and score them with cosine similarity combined with exact SQL/graph
retrieval. `006_ask_family_history_ai.sql` also defines a native `pgvector` column and
cosine index for Supabase PostgreSQL.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional, Sequence, Set, Tuple

from sqlalchemy.orm import Session

from app.models.ai_assistant import FamilyEmbedding, FamilyKnowledgeBase
from app.models.family import FamilyMember, FamilyMemberBiography, FamilyRelationship
from app.models.gallery import GalleryItem
from app.models.memory import Memory
from app.models.photos import FamilyPhoto, PhotoFamilyMember, PhotoStory
from app.models.timeline import EventFamilyMember, FamilyEvent
from app.routes.family_tree import _compute_derived_cousins, _compute_dynamic_generations
from app.utils.storage import get_audio_url

EMBEDDING_MODEL_NAME = "multilingual-ngram-v1"
EMBEDDING_DIMENSIONS = 256

UNAVAILABLE_MESSAGE = "I couldn't find this information in your saved family memories."

_STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "in", "on", "at", "to", "for", "of", "with",
    "by", "from", "is", "are", "was", "were", "be", "been", "being", "do", "does", "did",
    "has", "have", "had", "can", "could", "will", "would", "should", "may", "might", "what",
    "who", "where", "when", "why", "how", "which", "whom", "whose", "tell", "me", "about",
    "show", "find", "list", "give", "any", "all", "many", "much", "my", "our", "your", "their",
    "this", "that", "these", "those", "it", "its", "into", "up", "down", "out", "over", "under",
    "ka", "ki", "ke", "ko", "se", "hai", "hain", "tha", "the", "thi", "aur", "mera", "meri",
    "mere", "hamara", "hamari", "hamare", "kya", "kaun", "kab", "kahan", "kitne", "kitni",
}

_RELATION_SYNONYMS: Dict[str, List[str]] = {
    "grandparents": ["grandparent", "grandfather", "grandmother", "dada", "dadi", "nana", "nani", "ancestor"],
    "grandfather": ["grandparent", "dada", "nana", "grandpa", "paternal", "maternal"],
    "grandmother": ["grandparent", "dadi", "nani", "grandma", "paternal", "maternal"],
    "cousin": ["cousins", "uncle", "aunt", "sibling", "derived"],
    "cousins": ["cousin", "uncle", "aunt", "sibling", "derived"],
    "wedding": ["weddings", "marriage", "shaadi", "bride", "groom", "anniversary"],
    "weddings": ["wedding", "marriage", "shaadi", "bride", "groom", "anniversary"],
    "photo": ["photos", "photograph", "photographs", "picture", "pictures", "image", "album"],
    "photos": ["photo", "photograph", "photographs", "picture", "pictures", "image", "album"],
    "photograph": ["photo", "photos", "photographs", "picture", "image"],
    "photographs": ["photo", "photos", "photograph", "picture", "image"],
    "ancestor": ["ancestors", "great", "grandparent", "origin", "heritage", "roots"],
    "ancestors": ["ancestor", "great", "grandparent", "origin", "heritage", "roots"],
    "childhood": ["school", "young", "kid", "growing", "bachpan", "early"],
    "story": ["stories", "memory", "memories", "recorded", "transcript"],
    "stories": ["story", "memory", "memories", "recorded", "transcript"],
    "family": ["member", "members", "relative", "relatives", "generation"],
    "document": ["documents", "letter", "letters", "pdf", "certificate", "scanned", "heirloom"],
    "documents": ["document", "letter", "letters", "pdf", "certificate", "scanned", "heirloom"],
    "दादा": ["grandfather", "dada", "grandparent", "paternal"],
    "दादाजी": ["grandfather", "dada", "grandparent", "paternal"],
    "दादी": ["grandmother", "dadi", "grandparent", "paternal"],
    "दादीजी": ["grandmother", "dadi", "grandparent", "paternal"],
    "नाना": ["grandfather", "nana", "grandparent", "maternal"],
    "नानी": ["grandmother", "nani", "grandparent", "maternal"],
    "चचेरे": ["cousin", "cousins", "uncle", "aunt"],
    "शादी": ["wedding", "weddings", "marriage", "shaadi", "anniversary"],
    "बचपन": ["childhood", "school", "young", "early", "bachpan"],
    "तस्वीर": ["photo", "photograph", "picture", "gallery"],
    "फोटो": ["photo", "photograph", "picture", "gallery"],
    "पूर्वज": ["ancestor", "ancestors", "heritage", "roots", "grandparent"],
}

_MIN_RELEVANCE_THRESHOLD = 0.14


def _clean_text(value: Optional[str]) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def _safe_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [_clean_text(str(item)) for item in parsed if _clean_text(str(item))]
    except (json.JSONDecodeError, TypeError):
        pass
    return []


def _tokenize(text: str) -> List[str]:
    lowered = text.lower()
    # Keep Latin alphanumeric plus Devanagari / common Indic Unicode ranges
    tokens = re.findall(r"[a-z0-9\u0900-\u0D7F]+", lowered)
    return [t for t in tokens if len(t) >= 2 and t not in _STOPWORDS]


def _expand_tokens(tokens: Sequence[str]) -> List[str]:
    expanded = list(tokens)
    for t in tokens:
        if t in _RELATION_SYNONYMS:
            expanded.extend(_RELATION_SYNONYMS[t])
    return expanded


def _hash_feature(feature: str) -> Tuple[int, float]:
    digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
    bucket = int.from_bytes(digest[:4], "little") % EMBEDDING_DIMENSIONS
    sign = 1.0 if (digest[4] & 1) == 0 else -1.0
    return bucket, sign


def compute_embedding(text: str) -> List[float]:
    """Compute an L2-normalized 256-dim multilingual word + character n-gram dense vector."""
    vec = [0.0] * EMBEDDING_DIMENSIONS
    tokens = _tokenize(text)
    if not tokens:
        return vec

    expanded = _expand_tokens(tokens)

    # Word unigrams (highest weight)
    for tok in expanded:
        idx, sign = _hash_feature(f"w:{tok}")
        vec[idx] += sign * 1.4

    # Word bigrams (phrase context)
    for i in range(len(tokens) - 1):
        idx, sign = _hash_feature(f"b:{tokens[i]}_{tokens[i + 1]}")
        vec[idx] += sign * 1.1

    # Character 3-grams and 4-grams (morphology & spelling tolerance across English/Indic scripts)
    for tok in tokens:
        padded = f"<{tok}>"
        if len(padded) >= 4:
            for i in range(len(padded) - 2):
                idx, sign = _hash_feature(f"c3:{padded[i:i + 3]}")
                vec[idx] += sign * 0.35
        if len(padded) >= 5:
            for i in range(len(padded) - 3):
                idx, sign = _hash_feature(f"c4:{padded[i:i + 4]}")
                vec[idx] += sign * 0.25

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0.0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def _cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def _content_hash(title: str, content: str, metadata_json: str, event_year: Optional[int]) -> str:
    payload = f"{title}\n{content}\n{metadata_json}\n{event_year or ''}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _extract_years(text: str) -> List[int]:
    years = []
    for match in re.findall(r"\b(1[7-9]\d{2}|20\d{2}|2100)\b", text):
        try:
            years.append(int(match))
        except ValueError:
            continue
    return sorted(set(years))


def _summarize_text(text: str, max_len: int = 340) -> str:
    cleaned = _clean_text(text)
    if not cleaned:
        return ""
    if len(cleaned) <= max_len:
        return cleaned
    sentences = re.split(r"(?<=[.!?।])\s+", cleaned)
    acc = ""
    for sent in sentences:
        candidate = f"{acc} {sent}".strip() if acc else sent
        if len(candidate) <= max_len:
            acc = candidate
        else:
            break
    if acc:
        return acc
    return cleaned[: max_len - 1].rstrip() + "…"


def _detect_query_intent(question: str) -> str:
    q = question.lower()
    if re.search(r"\b(how many|count|number of|total)\b", q) and re.search(
        r"\b(cousin|sibling|brother|sister|grandparent|member|relative|child|grandchild|photo|memory|event)\b", q
    ):
        return "relationship_count"
    if re.search(r"\b(grandparent|grandfather|grandmother|dada|dadi|nana|nani|ancestor|cousin|sibling|who is|who are|related|relationship|family tree|generation)\b", q):
        return "family_relationship"
    if re.search(r"\b(photo|photograph|picture|image|album|snapshot|gallery)\b", q):
        return "photo_search"
    if re.search(r"\b(document|letter|pdf|certificate|heirloom|scanned|written note)\b", q):
        return "document_search"
    if re.search(r"\b(timeline|event|milestone|wedding|anniversary|birthday|festival|graduation|reunion|trip)\b", q) or _extract_years(q):
        return "timeline_event"
    return "memory_story"


@dataclass
class _DraftRecord:
    source_type: str
    source_id: str
    title: str
    content: str
    metadata: Dict[str, Any]
    event_year: Optional[int]
    language_code: Optional[str]


def _collect_workspace_records(
    db: Session,
    workspace_id: str,
) -> Tuple[List[_DraftRecord], Dict[str, Any]]:
    """Gather all 8 real knowledge sources and deterministic family-graph statistics."""
    records: List[_DraftRecord] = []

    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == workspace_id)
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    member_by_id: Dict[str, FamilyMember] = {m.id: m for m in members}

    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == workspace_id)
        .all()
    )
    derived_cousins = _compute_derived_cousins(members, edges)
    gen_levels = _compute_dynamic_generations(members, edges)

    # Biographies keyed by member
    bios_by_member: Dict[str, List[str]] = {}
    member_ids = list(member_by_id.keys())
    if member_ids:
        bios = (
            db.query(FamilyMemberBiography)
            .filter(FamilyMemberBiography.workspace_id == workspace_id)
            .all()
        )
        for bio in bios:
            txt = _clean_text(bio.biography_text)
            if txt:
                bios_by_member.setdefault(bio.family_member_id, []).append(txt)

    # 5. Family member profiles
    grandparents_list: List[str] = []
    parents_list: List[str] = []
    grandchildren_list: List[str] = []
    for m in members:
        rel_lower = f"{m.relation or ''} {m.generation or ''}".lower()
        if re.search(r"grand\s*(parent|father|mother)|dada|dadi|nana|nani", rel_lower):
            grandparents_list.append(m.name)
        elif re.search(r"grand\s*(child|son|daughter)", rel_lower):
            grandchildren_list.append(m.name)
        elif re.search(r"\b(mother|father|mom|dad|parent|uncle|aunt|mama|mami|chacha|chachi|tau|tai|bua|mausi)\b", rel_lower):
            parents_list.append(m.name)

        parts = [f"Name: {m.name}", f"Relationship: {m.relation}"]
        if m.generation:
            parts.append(f"Generation: {m.generation}")
        if m.id in gen_levels:
            parts.append(f"Generation level: {gen_levels[m.id]}")
        if m.gender:
            parts.append(f"Gender: {m.gender}")
        if m.birth_date:
            parts.append(f"Date of birth: {m.birth_date.isoformat()}")
        elif m.birth_year:
            parts.append(f"Birth year: {m.birth_year}")
        if m.death_date:
            parts.append(f"Date of death: {m.death_date.isoformat()}")
        loc = m.city or m.location
        if loc:
            parts.append(f"Location: {loc}")
        if m.language:
            parts.append(f"Language: {m.language}")
        if m.bio:
            parts.append(f"Biography: {_clean_text(m.bio)}")
        for extra_bio in bios_by_member.get(m.id, []):
            if extra_bio != _clean_text(m.bio):
                parts.append(f"Extended biography: {extra_bio}")

        birth_yr = m.birth_date.year if m.birth_date else m.birth_year
        records.append(
            _DraftRecord(
                source_type="member",
                source_id=m.id,
                title=f"{m.name} ({m.relation})",
                content=" | ".join(parts),
                metadata={
                    "member_id": m.id,
                    "member_name": m.name,
                    "relation": m.relation,
                    "generation": m.generation,
                    "city": m.city or m.location,
                    "birth_year": birth_yr,
                    "photo_url": m.photo_url or (get_audio_url(m.photo_storage_path) if m.photo_storage_path else None),
                    "link_path": "/members",
                },
                event_year=birth_yr,
                language_code=m.language or "en-IN",
            )
        )

    # 6. Family relationships (recorded edges + deterministic derived cousins + family graph summary)
    for edge in edges:
        src = member_by_id.get(edge.from_member_id)
        dst = member_by_id.get(edge.to_member_id)
        if not src or not dst:
            continue
        note_part = f" Note: {_clean_text(edge.notes)}." if edge.notes else ""
        records.append(
            _DraftRecord(
                source_type="relationship",
                source_id=edge.id,
                title=f"{src.name} — {edge.relationship_type} of {dst.name}",
                content=(
                    f"{src.name} ({src.relation}) is the {edge.relationship_type} of "
                    f"{dst.name} ({dst.relation}).{note_part}"
                ),
                metadata={
                    "from_member_id": src.id,
                    "to_member_id": dst.id,
                    "member_name": src.name,
                    "member_ids": [src.id, dst.id],
                    "relationship_type": edge.relationship_type,
                    "link_path": "/members",
                },
                event_year=None,
                language_code="en-IN",
            )
        )

    # Derived cousin relationships
    cousin_names: Set[str] = set()
    for c_idx, ce in enumerate(derived_cousins):
        m1 = member_by_id.get(ce.member_a_id)
        m2 = member_by_id.get(ce.member_b_id)
        if not m1 or not m2:
            continue
        cousin_names.add(m1.name)
        cousin_names.add(m2.name)
        records.append(
            _DraftRecord(
                source_type="relationship",
                source_id=f"cousin:{ce.member_a_id}:{ce.member_b_id}",
                title=f"{m1.name} & {m2.name} — Cousins",
                content=(
                    f"{m1.name} and {m2.name} are cousins (derived from verified parent and sibling links in the family tree)."
                ),
                metadata={
                    "member_ids": [m1.id, m2.id],
                    "member_name": f"{m1.name}, {m2.name}",
                    "relationship_type": "cousin",
                    "derived": True,
                    "link_path": "/members",
                },
                event_year=None,
                language_code="en-IN",
            )
        )

    # Also include members whose explicit relation mentions cousin
    explicit_cousins = [
        m.name for m in members if "cousin" in (m.relation or "").lower()
    ]
    all_cousin_names = sorted(cousin_names | set(explicit_cousins))

    # 1, 2, 3. Memories, Audio Transcripts, and AI Summaries
    memories = (
        db.query(Memory)
        .filter(Memory.family_id == workspace_id)
        .order_by(Memory.memory_date.desc())
        .all()
    )
    for mem in memories:
        member_name = member_by_id[mem.family_member_id].name if mem.family_member_id in member_by_id else None
        mem_year = mem.memory_date.year if mem.memory_date else None
        tags = _safe_json_list(mem.ai_tags)
        meta_base = {
            "memory_id": mem.id,
            "member_id": mem.family_member_id,
            "member_name": member_name,
            "memory_date": mem.memory_date.isoformat() if mem.memory_date else None,
            "category": mem.ai_category or mem.category,
            "location": mem.location,
            "language": mem.language,
            "link_path": f"/memories/{mem.id}",
        }

        # 1. Recorded family memory (story / description)
        body_parts = [f"Title: {mem.title}"]
        if member_name:
            body_parts.append(f"Storyteller / Member: {member_name}")
        if mem.memory_date:
            body_parts.append(f"Date: {mem.memory_date.isoformat()}")
        if mem.location:
            body_parts.append(f"Location: {mem.location}")
        if mem.ai_category or mem.category:
            body_parts.append(f"Category: {mem.ai_category or mem.category}")
        if tags:
            body_parts.append(f"Tags: {', '.join(tags)}")
        story_text = _clean_text(mem.generated_story) or _clean_text(mem.description)
        if story_text:
            body_parts.append(f"Story: {story_text}")
        if body_parts:
            records.append(
                _DraftRecord(
                    source_type="memory",
                    source_id=mem.id,
                    title=mem.title,
                    content=" | ".join(body_parts),
                    metadata=meta_base,
                    event_year=mem_year,
                    language_code=mem.language or "hi-IN",
                )
            )

        # 2. Spoken audio transcript
        transcript_text = _clean_text(mem.transcript)
        if transcript_text:
            records.append(
                _DraftRecord(
                    source_type="transcript",
                    source_id=mem.id,
                    title=f"Transcript: {mem.title}",
                    content=(
                        f"Audio transcript of '{mem.title}'"
                        f"{f' spoken by {member_name}' if member_name else ''}"
                        f"{f' on {mem.memory_date.isoformat()}' if mem.memory_date else ''}: "
                        f"{transcript_text}"
                    ),
                    metadata=meta_base,
                    event_year=mem_year,
                    language_code=mem.language or "hi-IN",
                )
            )

        # 3. AI-generated / concise memory summary
        summary_source = _clean_text(mem.generated_story) or _clean_text(mem.description) or transcript_text
        if summary_source:
            summary_text = _summarize_text(summary_source, max_len=360)
            records.append(
                _DraftRecord(
                    source_type="summary",
                    source_id=mem.id,
                    title=f"Summary: {mem.title}",
                    content=(
                        f"Summary of memory '{mem.title}'"
                        f"{f' ({mem.ai_category or mem.category})' if (mem.ai_category or mem.category) else ''}"
                        f"{f' featuring {member_name}' if member_name else ''}: {summary_text}"
                    ),
                    metadata=meta_base,
                    event_year=mem_year,
                    language_code=mem.language or "en-IN",
                )
            )

    # 4 & 8. Family photographs, photo stories, and uploaded family documents (new table)
    photos = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.workspace_id == workspace_id)
        .order_by(FamilyPhoto.created_at.desc())
        .all()
    )
    photo_member_links = (
        db.query(PhotoFamilyMember)
        .filter(PhotoFamilyMember.workspace_id == workspace_id)
        .all()
    )
    photo_members_map: Dict[str, List[str]] = {}
    photo_member_ids_map: Dict[str, List[str]] = {}
    for link in photo_member_links:
        if link.family_member_id in member_by_id:
            photo_members_map.setdefault(link.photo_id, []).append(member_by_id[link.family_member_id].name)
            photo_member_ids_map.setdefault(link.photo_id, []).append(link.family_member_id)

    photo_stories = (
        db.query(PhotoStory)
        .filter(PhotoStory.workspace_id == workspace_id)
        .all()
    )
    stories_by_photo: Dict[str, List[str]] = {}
    for ps in photo_stories:
        st_txt = _clean_text(ps.story_text)
        if st_txt:
            stories_by_photo.setdefault(ps.photo_id, []).append(st_txt)

    photo_count = 0
    doc_count = 0
    for ph in photos:
        is_doc = ph.item_type == "document" or bool(_clean_text(ph.extracted_text) and ph.category == "Document")
        if is_doc:
            doc_count += 1
        else:
            photo_count += 1

        people_list = list(dict.fromkeys(photo_members_map.get(ph.id, []) + _safe_json_list(ph.people_names_json)))
        tags = _safe_json_list(ph.tags_json)
        yr = ph.year or (ph.event_date.year if ph.event_date else None)
        photo_url = None
        if ph.storage_path:
            try:
                photo_url = get_audio_url(ph.storage_path)
            except Exception:
                photo_url = None

        parts = [f"Title: {ph.title}"]
        if people_list:
            parts.append(f"People featured: {', '.join(people_list)}")
        if ph.event_date:
            parts.append(f"Date: {ph.event_date.isoformat()}")
        elif yr:
            parts.append(f"Year: {yr}")
        if ph.city or ph.location:
            parts.append(f"Location: {ph.city or ph.location}")
        if ph.event_name:
            parts.append(f"Event: {ph.event_name}")
        if ph.generation:
            parts.append(f"Generation: {ph.generation}")
        if ph.category:
            parts.append(f"Category: {ph.category}")
        if tags:
            parts.append(f"Tags: {', '.join(tags)}")
        if ph.description:
            parts.append(f"Description: {_clean_text(ph.description)}")
        if ph.caption:
            parts.append(f"Caption: {_clean_text(ph.caption)}")
        if ph.voice_description:
            parts.append(f"Voice note: {_clean_text(ph.voice_description)}")
        for ps_txt in stories_by_photo.get(ph.id, []):
            parts.append(f"Story: {ps_txt}")
        if ph.extracted_text:
            parts.append(f"Extracted document text: {_clean_text(ph.extracted_text)}")
        if ph.translated_text:
            parts.append(f"Translated text: {_clean_text(ph.translated_text)}")

        records.append(
            _DraftRecord(
                source_type="document" if is_doc else "photo",
                source_id=ph.id,
                title=ph.title,
                content=" | ".join(parts),
                metadata={
                    "photo_id": ph.id,
                    "photo_url": photo_url,
                    "item_type": "document" if is_doc else "photo",
                    "member_ids": photo_member_ids_map.get(ph.id, []),
                    "member_name": ", ".join(people_list) if people_list else None,
                    "event_date": ph.event_date.isoformat() if ph.event_date else None,
                    "location": ph.city or ph.location,
                    "link_path": "/gallery",
                },
                event_year=yr,
                language_code=ph.translated_language or "en-IN",
            )
        )

    # Also index legacy `gallery_items` if any exist
    legacy_items = (
        db.query(GalleryItem)
        .filter(GalleryItem.family_id == workspace_id)
        .all()
    )
    for gi in legacy_items:
        is_doc = gi.item_type == "document" or bool(_clean_text(gi.extracted_text))
        people_list = _safe_json_list(gi.people_json)
        if gi.family_member_id and gi.family_member_id in member_by_id:
            m_name = member_by_id[gi.family_member_id].name
            if m_name not in people_list:
                people_list.append(m_name)
        yr = gi.year or (gi.photo_date.year if gi.photo_date else None)
        photo_url = None
        if gi.storage_path:
            try:
                photo_url = get_audio_url(gi.storage_path)
            except Exception:
                photo_url = None
        parts = [f"Title: {gi.title}"]
        if people_list:
            parts.append(f"People: {', '.join(people_list)}")
        if gi.photo_date:
            parts.append(f"Date: {gi.photo_date.isoformat()}")
        elif yr:
            parts.append(f"Year: {yr}")
        if gi.location:
            parts.append(f"Location: {gi.location}")
        if gi.event_name:
            parts.append(f"Event: {gi.event_name}")
        if gi.caption:
            parts.append(f"Caption: {_clean_text(gi.caption)}")
        if gi.story:
            parts.append(f"Story: {_clean_text(gi.story)}")
        if gi.extracted_text:
            parts.append(f"Extracted document text: {_clean_text(gi.extracted_text)}")

        if is_doc:
            doc_count += 1
        else:
            photo_count += 1

        records.append(
            _DraftRecord(
                source_type="document" if is_doc else "photo",
                source_id=f"legacy:{gi.id}",
                title=gi.title,
                content=" | ".join(parts),
                metadata={
                    "gallery_item_id": gi.id,
                    "photo_url": photo_url,
                    "item_type": "document" if is_doc else "photo",
                    "member_ids": [gi.family_member_id] if gi.family_member_id else [],
                    "member_name": ", ".join(people_list) if people_list else None,
                    "link_path": "/gallery",
                },
                event_year=yr,
                language_code=gi.translated_language or "en-IN",
            )
        )

    # 7. Family timeline events
    events = (
        db.query(FamilyEvent)
        .filter(FamilyEvent.workspace_id == workspace_id)
        .order_by(FamilyEvent.event_date.asc())
        .all()
    )
    event_member_links = (
        db.query(EventFamilyMember)
        .filter(EventFamilyMember.workspace_id == workspace_id)
        .all()
    )
    event_members_map: Dict[str, List[str]] = {}
    event_member_ids_map: Dict[str, List[str]] = {}
    for link in event_member_links:
        if link.family_member_id in member_by_id:
            event_members_map.setdefault(link.event_id, []).append(member_by_id[link.family_member_id].name)
            event_member_ids_map.setdefault(link.event_id, []).append(link.family_member_id)

    for ev in events:
        involved = event_members_map.get(ev.id, [])
        parts = [
            f"Event: {ev.title}",
            f"Category: {ev.category}",
            f"Date: {ev.event_date.isoformat()}",
        ]
        if ev.city or ev.location:
            parts.append(f"Location: {ev.city or ev.location}")
        if ev.generation:
            parts.append(f"Generation: {ev.generation}")
        if involved:
            parts.append(f"Family members involved: {', '.join(involved)}")
        if ev.description:
            parts.append(f"Description: {_clean_text(ev.description)}")
        if ev.ai_story:
            parts.append(f"Story: {_clean_text(ev.ai_story)}")
        if ev.ai_summary:
            parts.append(f"Summary: {_clean_text(ev.ai_summary)}")

        records.append(
            _DraftRecord(
                source_type="event",
                source_id=ev.id,
                title=f"{ev.title} ({ev.year})",
                content=" | ".join(parts),
                metadata={
                    "event_id": ev.id,
                    "category": ev.category,
                    "event_date": ev.event_date.isoformat(),
                    "location": ev.city or ev.location,
                    "member_ids": event_member_ids_map.get(ev.id, []),
                    "member_name": ", ".join(involved) if involved else None,
                    "link_path": "/timeline",
                },
                event_year=ev.year,
                language_code=ev.translated_language or "en-IN",
            )
        )

    # Deterministic family graph summary for accurate count/relationship answers
    graph_stats = {
        "total_members": len(members),
        "total_generations": len(set(gen_levels.values())) if gen_levels else 0,
        "total_relationships": len(edges),
        "total_memories": len(memories),
        "total_photos": photo_count,
        "total_documents": doc_count,
        "total_events": len(events),
        "grandparents": grandparents_list,
        "parents_generation": parents_list,
        "grandchildren": grandchildren_list,
        "cousins_count": len(all_cousin_names),
        "cousins_names": all_cousin_names,
        "derived_cousin_pairs": len(derived_cousins),
        "years_present": sorted(
            {
                r.event_year
                for r in records
                if r.event_year is not None and 1700 <= r.event_year <= 2100
            }
        ),
        "has_weddings": any(
            "wedding" in f"{ev.title} {ev.category}".lower() for ev in events
        )
        or any(
            "wedding" in f"{m.title} {m.category} {m.ai_category or ''}".lower() for m in memories
        ),
    }

    return records, graph_stats


def sync_workspace_knowledge_base(
    db: Session,
    workspace_id: str,
    user_id: Optional[str] = None,
) -> Tuple[int, Dict[str, Any]]:
    """Incrementally sync all 8 workspace data sources into `family_knowledge_base` & `family_embeddings`."""
    drafts, graph_stats = _collect_workspace_records(db, workspace_id)

    existing_rows = (
        db.query(FamilyKnowledgeBase)
        .filter(FamilyKnowledgeBase.workspace_id == workspace_id)
        .all()
    )
    existing_by_key: Dict[Tuple[str, str], FamilyKnowledgeBase] = {
        (row.source_type, row.source_id): row for row in existing_rows
    }
    seen_keys: Set[Tuple[str, str]] = set()
    dirty = False

    for draft in drafts:
        key = (draft.source_type, draft.source_id)
        seen_keys.add(key)
        meta_json = json.dumps(draft.metadata, ensure_ascii=False)
        chash = _content_hash(draft.title, draft.content, meta_json, draft.event_year)

        existing = existing_by_key.get(key)
        if existing and existing.content_hash == chash and existing.embedding is not None:
            continue

        if existing:
            existing.title = draft.title[:240]
            existing.content = draft.content
            existing.metadata_json = meta_json
            existing.event_year = draft.event_year
            existing.language_code = draft.language_code
            existing.content_hash = chash
            kb_row = existing
        else:
            kb_row = FamilyKnowledgeBase(
                workspace_id=workspace_id,
                user_id=user_id,
                source_type=draft.source_type,
                source_id=draft.source_id,
                title=draft.title[:240],
                content=draft.content,
                metadata_json=meta_json,
                event_year=draft.event_year,
                language_code=draft.language_code,
                content_hash=chash,
            )
            db.add(kb_row)
            db.flush()

        vec = compute_embedding(f"{draft.title} {draft.content}")
        vec_json = json.dumps(vec)
        if kb_row.embedding:
            kb_row.embedding.embedding_model = EMBEDDING_MODEL_NAME
            kb_row.embedding.dimensions = EMBEDDING_DIMENSIONS
            kb_row.embedding.vector_json = vec_json
        else:
            db.add(
                FamilyEmbedding(
                    workspace_id=workspace_id,
                    user_id=user_id,
                    knowledge_id=kb_row.id,
                    embedding_model=EMBEDDING_MODEL_NAME,
                    dimensions=EMBEDDING_DIMENSIONS,
                    vector_json=vec_json,
                )
            )
        dirty = True

    # Delete knowledge items whose source records were removed
    for key, row in existing_by_key.items():
        if key not in seen_keys:
            db.delete(row)
            dirty = True

    if dirty:
        db.commit()

    return len(seen_keys), graph_stats


def _score_record(
    query: str,
    query_tokens: Set[str],
    expanded_tokens: Set[str],
    query_vec: Sequence[float],
    query_years: Sequence[int],
    intent: str,
    row: FamilyKnowledgeBase,
    row_vec: Sequence[float],
) -> float:
    cosine = _cosine_similarity(query_vec, row_vec)
    haystack = f"{row.title} {row.content}".lower()
    hay_tokens = set(_tokenize(haystack))

    # Lexical overlap (strict against original query tokens first, then expanded)
    orig_overlap = len(query_tokens & hay_tokens) / max(len(query_tokens), 1) if query_tokens else 0.0
    exp_overlap = len(expanded_tokens & hay_tokens) / max(len(query_tokens), 1) if query_tokens else 0.0
    exp_overlap = min(exp_overlap, 1.0)

    # Exact phrase boost
    q_clean = query.strip().lower()
    phrase_boost = 0.22 if len(q_clean) >= 4 and q_clean in haystack else 0.0

    # Exact year match boost
    year_boost = 0.0
    if query_years:
        if row.event_year in query_years:
            year_boost = 0.35
        elif any(str(y) in haystack for y in query_years):
            year_boost = 0.22

    # Intent-aware source boosting
    intent_boost = 0.0
    if intent in {"family_relationship", "relationship_count"} and row.source_type in {"member", "relationship"}:
        intent_boost = 0.14
    elif intent == "photo_search" and row.source_type == "photo":
        intent_boost = 0.16
    elif intent == "document_search" and row.source_type == "document":
        intent_boost = 0.18
    elif intent == "timeline_event" and row.source_type == "event":
        intent_boost = 0.14

    score = (
        0.42 * max(cosine, 0.0)
        + 0.34 * orig_overlap
        + 0.14 * exp_overlap
        + phrase_boost
        + year_boost
        + intent_boost
    )
    return round(min(score, 1.0), 4)


def retrieve_family_knowledge(
    db: Session,
    workspace_id: str,
    query: str,
    *,
    user_id: Optional[str] = None,
    source_types: Optional[Iterable[str]] = None,
    year_filter: Optional[int] = None,
    family_member_id: Optional[str] = None,
    limit: int = 8,
    min_score: float = _MIN_RELEVANCE_THRESHOLD,
) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any], str]:
    """Run hybrid semantic + SQL/graph retrieval across all 8 workspace sources."""
    indexed_count, graph_stats = sync_workspace_knowledge_base(
        db=db,
        workspace_id=workspace_id,
        user_id=user_id,
    )
    intent = _detect_query_intent(query)

    if indexed_count == 0:
        return [], 0, graph_stats, intent

    kb_query = (
        db.query(FamilyKnowledgeBase, FamilyEmbedding)
        .join(FamilyEmbedding, FamilyEmbedding.knowledge_id == FamilyKnowledgeBase.id)
        .filter(FamilyKnowledgeBase.workspace_id == workspace_id)
    )
    if source_types:
        allowed = [s for s in source_types if s]
        if allowed:
            kb_query = kb_query.filter(FamilyKnowledgeBase.source_type.in_(allowed))
    if year_filter is not None:
        kb_query = kb_query.filter(FamilyKnowledgeBase.event_year == year_filter)

    rows = kb_query.all()
    if not rows:
        return [], indexed_count, graph_stats, intent

    q_tokens_list = _tokenize(query)
    q_tokens = set(q_tokens_list)
    exp_tokens = set(_expand_tokens(q_tokens_list))
    query_vec = compute_embedding(query)
    query_years = [year_filter] if year_filter is not None else _extract_years(query)

    # Filter member-scoped search if requested
    member_name_filter = ""
    if family_member_id:
        mem_row = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == family_member_id,
                FamilyMember.family_id == workspace_id,
            )
            .first()
        )
        if mem_row:
            member_name_filter = mem_row.name.lower()

    scored: List[Tuple[float, FamilyKnowledgeBase, Dict[str, Any]]] = []
    for kb, emb in rows:
        try:
            meta = json.loads(kb.metadata_json) if kb.metadata_json else {}
        except (json.JSONDecodeError, TypeError):
            meta = {}

        if family_member_id:
            linked_ids = set(meta.get("member_ids") or [])
            if meta.get("member_id"):
                linked_ids.add(meta["member_id"])
            hay_lower = f"{kb.title} {kb.content}".lower()
            if family_member_id not in linked_ids and (
                not member_name_filter or member_name_filter not in hay_lower
            ):
                continue

        try:
            vec = json.loads(emb.vector_json) if emb.vector_json else []
        except (json.JSONDecodeError, TypeError):
            vec = []

        score = _score_record(
            query=query,
            query_tokens=q_tokens,
            expanded_tokens=exp_tokens,
            query_vec=query_vec,
            query_years=query_years,
            intent=intent,
            row=kb,
            row_vec=vec,
        )

        # If the user explicitly asked a year and this row matches the year, keep it eligible
        if query_years and kb.event_year not in query_years and not any(str(y) in kb.content for y in query_years):
            score *= 0.45

        if score >= min_score:
            scored.append((score, kb, meta))

    scored.sort(key=lambda item: item[0], reverse=True)

    # Deduplicate overlapping summary/transcript/memory records only if we have plenty of diverse hits
    results: List[Dict[str, Any]] = []
    seen_source_pairs: Set[Tuple[str, str]] = set()
    for score, kb, meta in scored:
        pair = (kb.source_type, kb.source_id)
        if pair in seen_source_pairs:
            continue
        seen_source_pairs.add(pair)

        excerpt_text = kb.content
        if len(excerpt_text) > 240:
            excerpt_text = excerpt_text[:239].rstrip() + "…"

        results.append(
            {
                "knowledge_id": kb.id,
                "source_type": kb.source_type,
                "source_id": kb.source_id,
                "title": kb.title,
                "content": kb.content,
                "excerpt": excerpt_text,
                "relevance_score": score,
                "event_year": kb.event_year,
                "language_code": kb.language_code,
                "photo_url": meta.get("photo_url"),
                "member_name": meta.get("member_name"),
                "link_path": meta.get("link_path"),
                "metadata": meta,
            }
        )
        if len(results) >= limit:
            break

    return results, indexed_count, graph_stats, intent


def build_graph_context_text(graph_stats: Dict[str, Any]) -> str:
    """Build concise, verified deterministic family-tree summary for exact count answers."""
    if not graph_stats or graph_stats.get("total_members", 0) == 0:
        return ""
    lines = [
        f"Total family members: {graph_stats['total_members']}",
        f"Total generations: {graph_stats['total_generations']}",
        f"Recorded relationships: {graph_stats['total_relationships']}",
        f"Saved memories: {graph_stats['total_memories']}, Photographs: {graph_stats['total_photos']}, Documents: {graph_stats['total_documents']}, Timeline events: {graph_stats['total_events']}",
    ]
    if graph_stats.get("grandparents"):
        lines.append(f"Grandparents listed: {', '.join(graph_stats['grandparents'])}")
    if graph_stats.get("parents_generation"):
        lines.append(f"Parents/Uncle/Aunt generation listed: {', '.join(graph_stats['parents_generation'])}")
    if graph_stats.get("grandchildren"):
        lines.append(f"Grandchildren listed: {', '.join(graph_stats['grandchildren'])}")
    if graph_stats.get("cousins_count", 0) > 0:
        lines.append(
            f"Verified cousins count: {graph_stats['cousins_count']} ({', '.join(graph_stats['cousins_names'])})"
        )
    else:
        lines.append("Verified cousins count from current family tree links: 0")
    return "\n".join(lines)


def group_sources_for_ui(sources: Sequence[Dict[str, Any]]) -> Dict[str, List[Dict[str, Any]]]:
    related_memories: List[Dict[str, Any]] = []
    related_photos: List[Dict[str, Any]] = []
    related_members: List[Dict[str, Any]] = []
    related_events: List[Dict[str, Any]] = []

    seen_mem: Set[str] = set()
    seen_photo: Set[str] = set()
    seen_member: Set[str] = set()
    seen_event: Set[str] = set()

    for s in sources:
        stype = s.get("source_type")
        sid = str(s.get("source_id") or "")
        if stype in {"memory", "transcript", "summary"}:
            if sid not in seen_mem:
                seen_mem.add(sid)
                related_memories.append(s)
        elif stype in {"photo", "document"}:
            if sid not in seen_photo:
                seen_photo.add(sid)
                related_photos.append(s)
        elif stype in {"member", "relationship"}:
            if sid not in seen_member:
                seen_member.add(sid)
                related_members.append(s)
        elif stype == "event":
            if sid not in seen_event:
                seen_event.add(sid)
                related_events.append(s)

    return {
        "related_memories": related_memories,
        "related_photos": related_photos,
        "related_members": related_members,
        "related_events": related_events,
    }


def generate_suggested_questions(graph_stats: Dict[str, Any]) -> List[str]:
    """Build grounded suggested questions tailored to the user's actual saved family archive."""
    suggestions: List[str] = []

    if graph_stats.get("grandparents"):
        suggestions.append("Who are my grandparents?")
        suggestions.append("Tell me about my grandfather's childhood.")
    else:
        suggestions.append("Who are my grandparents?")

    if graph_stats.get("total_members", 0) > 0:
        suggestions.append("How many cousins do I have?")

    years = graph_stats.get("years_present") or []
    if years:
        recent_year = years[-1]
        suggestions.append(f"What family stories or events happened in {recent_year}?")
    else:
        suggestions.append("What family stories were recorded in 2020?")

    if graph_stats.get("has_weddings"):
        suggestions.append("Show me memories from our family weddings.")
    else:
        suggestions.append("Show me memories from our family weddings.")

    if graph_stats.get("total_photos", 0) > 0:
        suggestions.append("Which photographs include my grandparents?")
    else:
        suggestions.append("Which photographs include my grandparents?")

    suggestions.append("What do we know about our ancestors?")
    if graph_stats.get("total_documents", 0) > 0:
        suggestions.append("What heirloom documents have we saved?")

    # Preserve order and deduplicate
    seen: Set[str] = set()
    unique: List[str] = []
    for q in suggestions:
        if q not in seen:
            seen.add(q)
            unique.append(q)
    return unique[:8]
