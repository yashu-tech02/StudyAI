import random
import re
from typing import Any, Dict, List, Optional, Tuple

from app.ai.llm_client import invoke_llm_json, invoke_llm_text
from app.services.document_service import find_relevant_excerpts


def _split_sentences(text: str) -> List[str]:
    cleaned = re.sub(r"\[Page \d+\]\s*", "", text)
    sentences = re.split(r"(?<=[.!?])\s+", cleaned)
    return [s.strip() for s in sentences if len(s.strip()) >= 25]


def _extract_candidate_definitions(text: str) -> List[Dict[str, str]]:
    definitions: List[Dict[str, str]] = []
    seen = set()
    for line in text.splitlines():
        line = line.strip()
        # Match patterns like "Term: definition" or "Term - definition" or "X is defined as Y"
        m1 = re.match(r"^([A-Z][A-Za-z0-9 ()/-]{2,45}):\s+(.{15,240})$", line)
        m2 = re.match(r"^([A-Z][A-Za-z0-9 ()/-]{2,45})\s+(?:is defined as|refers to|means)\s+(.{15,240})$", line)
        match = m1 or m2
        if match:
            term = match.group(1).strip()
            definition = match.group(2).strip()
            if term.lower() not in seen:
                seen.add(term.lower())
                definitions.append({"term": term, "definition": definition})
        if len(definitions) >= 6:
            break
    return definitions


def _build_plain_summary(title: str, content: Dict[str, Any]) -> str:
    lines = [f"# {title}", "", "## Overview", content.get("overview", ""), ""]
    for sec in content.get("sections", []):
        lines.append(f"## {sec.get('heading', 'Section')}")
        for sub in sec.get("subheadings", []):
            lines.append(f"- {sub}")
        lines.append(sec.get("content", ""))
        lines.append("")
    if content.get("key_definitions"):
        lines.append("## Key Definitions")
        for item in content["key_definitions"]:
            lines.append(f"- **{item['term']}**: {item['definition']}")
        lines.append("")
    if content.get("exam_points"):
        lines.append("## Important Examination Points")
        for pt in content["exam_points"]:
            lines.append(f"- {pt}")
    return "\n".join(lines).strip()


# ============================================================
# MODULE 2: AI SUMMARY GENERATOR
# ============================================================
def generate_summary(
    document_text: str,
    filename: str,
    topics: List[str],
    mode: str = "quick",
) -> Tuple[str, Dict[str, Any], str, bool, str]:
    mode_instructions = {
        "quick": "Create a concise Quick Summary (3-4 short sections, crisp bullet subheadings, core takeaways) ideal for fast revision.",
        "detailed": "Create a comprehensive Detailed Summary covering all major sections, mechanisms, formulas/concepts, and clear explanations.",
        "exam_notes": "Create focused Exam Preparation Notes highlighting high-yield concepts, definitions, equations/principles, common pitfalls, and likely exam questions.",
    }
    excerpt = document_text[:14000]
    mode_label = {"quick": "Quick Summary", "detailed": "Detailed Summary", "exam_notes": "Exam Preparation Notes"}[mode]

    system_prompt = (
        "You are StudyAI, a rigorous academic tutor. Summarize ONLY the provided study material. "
        "CRITICAL RULE: Preserve the exact original meaning of the uploaded document and NEVER invent facts, numbers, or external claims not supported by the text. "
        "Return a JSON object with exact keys: "
        '{"title": string, "overview": string, "sections": [{"heading": string, "subheadings": [string], "content": string}], '
        '"key_definitions": [{"term": string, "definition": string}], "exam_points": [string]}.'
    )
    user_prompt = (
        f"Document name: {filename}\n"
        f"Summary mode: {mode_label}\n"
        f"Instructions: {mode_instructions[mode]}\n\n"
        f"Study Material:\n{excerpt}"
    )

    parsed, is_demo, model_used = invoke_llm_json(system_prompt, user_prompt, temperature=0.2)

    if not is_demo and isinstance(parsed, dict):
        title = str(parsed.get("title") or f"{filename} — {mode_label}")
        content = {
            "overview": str(parsed.get("overview") or "Summary generated from your uploaded study material."),
            "sections": [
                {
                    "heading": str(s.get("heading", "Key Topic")),
                    "subheadings": [str(sub) for sub in (s.get("subheadings") or [])],
                    "content": str(s.get("content", "")),
                }
                for s in (parsed.get("sections") or [])
                if isinstance(s, dict)
            ],
            "key_definitions": [
                {"term": str(d.get("term", "")), "definition": str(d.get("definition", ""))}
                for d in (parsed.get("key_definitions") or [])
                if isinstance(d, dict) and d.get("term")
            ],
            "exam_points": [str(p) for p in (parsed.get("exam_points") or []) if p],
        }
        plain_text = _build_plain_summary(title, content)
        return title, content, plain_text, False, model_used

    # Demo Mode: Structured deterministic extraction from the student's actual document
    sentences = _split_sentences(document_text)
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", document_text) if len(p.strip()) > 30]
    definitions = _extract_candidate_definitions(document_text)

    if mode == "quick":
        selected_paras = paragraphs[:3]
        overview = (
            f"[Demo Mode Summary] This quick overview highlights the core ideas extracted directly from '{filename}'. "
            + (" ".join(sentences[:2]) if sentences else "")
        )
    elif mode == "detailed":
        selected_paras = paragraphs[:6]
        overview = (
            f"[Demo Mode Summary] This detailed breakdown organizes the main sections of '{filename}' for thorough study. "
            + (" ".join(sentences[:3]) if sentences else "")
        )
    else:
        selected_paras = paragraphs[:5]
        overview = (
            f"[Demo Mode Exam Notes] Focused exam revision notes compiled from '{filename}', emphasizing key terms and testable points."
        )

    sections = []
    topic_list = topics or ["Core Concepts"]
    for idx, para in enumerate(selected_paras):
        heading = topic_list[idx] if idx < len(topic_list) else f"Section {idx + 1}"
        para_sentences = _split_sentences(para)
        subheadings = [s[:90] + ("..." if len(s) > 90 else "") for s in para_sentences[:2]]
        sections.append(
            {
                "heading": heading,
                "subheadings": subheadings,
                "content": para[:650] + ("..." if len(para) > 650 else ""),
            }
        )

    if not definitions and sentences:
        definitions = [
            {
                "term": topic_list[0],
                "definition": sentences[0][:220],
            }
        ]

    exam_points = [s[:200] for s in sentences[1:6]] if len(sentences) > 1 else [
        f"Review the primary definitions and principles introduced in {topic_list[0]}."
    ]
    if mode == "exam_notes":
        exam_points.append("Practice explaining each key term in your own words without looking at the notes.")

    title = f"{filename} — {mode_label} (Demo Mode)"
    content = {
        "overview": overview.strip(),
        "sections": sections,
        "key_definitions": definitions,
        "exam_points": exam_points,
    }
    plain_text = _build_plain_summary(title, content)
    return title, content, plain_text, True, "demo-mode"


# ============================================================
# MODULE 3: AI FLASHCARD GENERATOR
# ============================================================
def generate_flashcards(
    document_text: str,
    filename: str,
    topics: List[str],
    count: int = 10,
    target_topic: Optional[str] = None,
    difficulty: str = "mixed",
) -> Tuple[List[Dict[str, str]], bool, str]:
    excerpt, _ = find_relevant_excerpts(document_text, target_topic or " ".join(topics), max_chars=12000)

    system_prompt = (
        "You are StudyAI, creating high-value exam flashcards strictly from the provided study material. "
        "Every question and answer must be factually grounded in the text. Do NOT invent outside facts. "
        "Return a JSON array of objects with exact keys: "
        '[{"question": string, "answer": string, "topic": string, "difficulty": "easy"|"medium"|"hard"}].'
    )
    user_prompt = (
        f"Document: {filename}\n"
        f"Generate exactly {count} relevant, conceptual or definition-based flashcards.\n"
        f"Focus topic: {target_topic or 'All key topics in the document'}\n"
        f"Requested difficulty: {difficulty}\n\n"
        f"Study Material:\n{excerpt}"
    )

    parsed, is_demo, model_used = invoke_llm_json(system_prompt, user_prompt, temperature=0.3)

    if not is_demo and isinstance(parsed, list):
        cards = []
        for item in parsed[:count]:
            if not isinstance(item, dict):
                continue
            q = str(item.get("question", "")).strip()
            a = str(item.get("answer", "")).strip()
            if q and a:
                diff = str(item.get("difficulty", "medium")).lower()
                if diff not in ("easy", "medium", "hard"):
                    diff = "medium"
                cards.append(
                    {
                        "question": q,
                        "answer": a,
                        "topic": str(item.get("topic") or target_topic or (topics[0] if topics else "General"))[:140],
                        "difficulty": diff,
                    }
                )
        if cards:
            return cards, False, model_used

    # Demo Mode: Derive grounded flashcards from definitions and key sentences
    definitions = _extract_candidate_definitions(excerpt)
    sentences = _split_sentences(excerpt)
    topic_pool = [target_topic] if target_topic else (topics or ["Core Concepts"])
    diff_cycle = ["easy", "medium", "hard"] if difficulty == "mixed" else [difficulty]

    cards: List[Dict[str, str]] = []
    for idx, d in enumerate(definitions):
        if len(cards) >= count:
            break
        cards.append(
            {
                "question": f"[Demo] What is meant by '{d['term']}'?",
                "answer": d["definition"],
                "topic": topic_pool[idx % len(topic_pool)],
                "difficulty": diff_cycle[idx % len(diff_cycle)],
            }
        )

    for idx, sent in enumerate(sentences):
        if len(cards) >= count:
            break
        topic_name = topic_pool[idx % len(topic_pool)]
        words = [w.strip(".,;:()") for w in sent.split() if len(w.strip(".,;:()")) > 5]
        keyword = words[0] if words else topic_name
        cards.append(
            {
                "question": f"[Demo] Based on '{filename}', explain the role or principle of {keyword} in {topic_name}.",
                "answer": sent,
                "topic": topic_name,
                "difficulty": diff_cycle[(idx + len(definitions)) % len(diff_cycle)],
            }
        )

    while len(cards) < min(count, 3):
        idx = len(cards)
        topic_name = topic_pool[idx % len(topic_pool)]
        cards.append(
            {
                "question": f"[Demo] Summarize a key takeaway from {topic_name}.",
                "answer": excerpt[:250].strip(),
                "topic": topic_name,
                "difficulty": diff_cycle[idx % len(diff_cycle)],
            }
        )

    return cards[:count], True, "demo-mode"


# ============================================================
# MODULE 4: AI QUIZ GENERATOR & EVALUATOR
# ============================================================
def _validate_quiz_items(raw_items: Any, expected_count: int, fallback_topic: str) -> List[Dict[str, Any]]:
    if not isinstance(raw_items, list):
        return []
    validated: List[Dict[str, Any]] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        q_type = str(item.get("question_type", "mcq")).lower().strip()
        if q_type not in ("mcq", "true_false", "short_answer"):
            q_type = "mcq"
        q_text = str(item.get("question_text", "")).strip()
        correct = str(item.get("correct_answer", "")).strip()
        explanation = str(item.get("explanation", "")).strip() or "Review the corresponding section in your study material."
        topic = str(item.get("topic") or fallback_topic)[:140]
        diff = str(item.get("difficulty", "medium")).lower()
        if diff not in ("easy", "medium", "hard"):
            diff = "medium"

        if not q_text or not correct:
            continue

        options = [str(o).strip() for o in (item.get("options") or []) if str(o).strip()]
        if q_type == "mcq":
            if len(options) < 2:
                continue
            if correct not in options:
                options[0] = correct
        elif q_type == "true_false":
            options = ["True", "False"]
            correct = "True" if correct.lower().startswith("t") else "False"
        else:
            options = []

        validated.append(
            {
                "question_type": q_type,
                "question_text": q_text,
                "options": options,
                "correct_answer": correct,
                "explanation": explanation,
                "topic": topic,
                "difficulty": diff,
            }
        )
        if len(validated) >= expected_count:
            break
    return validated


def generate_quiz(
    document_text: str,
    filename: str,
    topics: List[str],
    num_questions: int = 5,
    difficulty: str = "medium",
    target_topic: Optional[str] = None,
    question_type: str = "mcq",
) -> Tuple[List[Dict[str, Any]], bool, str]:
    focus = target_topic if target_topic and target_topic != "All Topics" else " ".join(topics)
    excerpt, _ = find_relevant_excerpts(document_text, focus, max_chars=12000)

    type_instruction = {
        "mcq": "All questions must be Multiple Choice ('mcq') with exactly 4 distinct options.",
        "true_false": "All questions must be True or False ('true_false') with options ['True', 'False'].",
        "short_answer": "All questions must be Short Answer ('short_answer') with empty options [] and a concise 1-2 sentence model correct_answer.",
        "mixed": "Mix Multiple Choice ('mcq'), True/False ('true_false'), and Short Answer ('short_answer') questions.",
    }[question_type]

    system_prompt = (
        "You are StudyAI, an assessment designer. Create exam-quality quiz questions strictly based on the provided study material. "
        "Do NOT invent facts. For 'mcq', 'correct_answer' MUST match one of the strings in 'options' verbatim. "
        "Return a JSON array of objects with exact keys: "
        '[{"question_type": "mcq"|"true_false"|"short_answer", "question_text": string, '
        '"options": [string], "correct_answer": string, "explanation": string, "topic": string, "difficulty": "easy"|"medium"|"hard"}].'
    )
    user_prompt = (
        f"Document: {filename}\n"
        f"Number of questions: {num_questions}\n"
        f"Topic focus: {target_topic or 'All Topics'}\n"
        f"Difficulty: {difficulty}\n"
        f"Question format rule: {type_instruction}\n\n"
        f"Study Material:\n{excerpt}"
    )

    parsed, is_demo, model_used = invoke_llm_json(system_prompt, user_prompt, temperature=0.25)
    fallback_topic = target_topic if target_topic and target_topic != "All Topics" else (topics[0] if topics else "Core Concepts")

    if not is_demo:
        validated = _validate_quiz_items(parsed, num_questions, fallback_topic)
        if validated:
            return validated, False, model_used

    # Demo Mode: Build grounded quiz items directly from document sentences & definitions
    sentences = _split_sentences(excerpt)
    definitions = _extract_candidate_definitions(excerpt)
    topic_pool = [target_topic] if target_topic and target_topic != "All Topics" else (topics or ["Core Concepts"])
    diff_cycle = ["easy", "medium", "hard"] if difficulty == "mixed" else [difficulty]
    types_cycle = ["mcq", "true_false", "short_answer"] if question_type == "mixed" else [question_type]

    demo_questions: List[Dict[str, Any]] = []
    source_facts = [
        {"subject": d["term"], "fact": d["definition"], "full": f"{d['term']}: {d['definition']}"}
        for d in definitions
    ]
    for s in sentences:
        words = [w.strip(".,;:()") for w in s.split() if len(w.strip(".,;:()")) > 4]
        subj = words[0] if words else fallback_topic
        source_facts.append({"subject": subj, "fact": s, "full": s})

    if not source_facts:
        source_facts.append({"subject": fallback_topic, "fact": excerpt[:220], "full": excerpt[:220]})

    for idx in range(num_questions):
        item = source_facts[idx % len(source_facts)]
        q_t = types_cycle[idx % len(types_cycle)]
        t_name = topic_pool[idx % len(topic_pool)]
        d_lvl = diff_cycle[idx % len(diff_cycle)]

        if q_t == "mcq":
            correct_opt = item["fact"][:140]
            distractors = [
                f"It refers exclusively to an unrelated concept outside {t_name}.",
                "It occurs only when zero energy or input is present in the system.",
                "It is a decorative convention with no effect on system behavior.",
            ]
            # Pull other real facts as distractors if available
            other_facts = [f["fact"][:140] for j, f in enumerate(source_facts) if j != (idx % len(source_facts))]
            for k, of in enumerate(other_facts[:2]):
                distractors[k] = of
            options = [correct_opt] + distractors[:3]
            random.Random(idx + len(filename)).shuffle(options)
            demo_questions.append(
                {
                    "question_type": "mcq",
                    "question_text": f"[Demo] According to your notes on {t_name}, which statement best describes '{item['subject']}'?",
                    "options": options,
                    "correct_answer": correct_opt,
                    "explanation": f"From your uploaded material: {item['full']}",
                    "topic": t_name,
                    "difficulty": d_lvl,
                }
            )
        elif q_t == "true_false":
            is_true = idx % 2 == 0
            statement = item["full"][:180]
            if is_true:
                q_text = f"[Demo] True or False: According to '{filename}', {statement}"
                ans = "True"
                expl = f"This statement is directly supported by your document: {item['full']}"
            else:
                q_text = f"[Demo] True or False: '{filename}' states that '{item['subject']}' has no relationship to {t_name} and cannot be studied systematically."
                ans = "False"
                expl = f"False. Your uploaded material explains '{item['subject']}' as: {item['full']}"
            demo_questions.append(
                {
                    "question_type": "true_false",
                    "question_text": q_text,
                    "options": ["True", "False"],
                    "correct_answer": ans,
                    "explanation": expl,
                    "topic": t_name,
                    "difficulty": d_lvl,
                }
            )
        else:
            demo_questions.append(
                {
                    "question_type": "short_answer",
                    "question_text": f"[Demo] Briefly explain '{item['subject']}' in the context of {t_name}.",
                    "options": [],
                    "correct_answer": item["fact"][:220],
                    "explanation": f"Expected key points from your document: {item['full']}",
                    "topic": t_name,
                    "difficulty": d_lvl,
                }
            )

    return demo_questions, True, "demo-mode"


def evaluate_short_answer(
    question_text: str,
    model_answer: str,
    student_answer: str,
) -> Tuple[bool, str]:
    student_clean = student_answer.strip()
    if not student_clean:
        return False, "No answer was submitted."

    system_prompt = (
        "You are a fair academic grader. Compare the student's short answer against the reference answer. "
        'Return JSON: {"is_correct": boolean, "feedback": string}.'
    )
    user_prompt = (
        f"Question: {question_text}\n"
        f"Reference Answer: {model_answer}\n"
        f"Student Answer: {student_clean}\n"
        "Mark is_correct true if the student captures the core meaning accurately."
    )
    parsed, is_demo, _ = invoke_llm_json(system_prompt, user_prompt, temperature=0.0)
    if not is_demo and isinstance(parsed, dict) and "is_correct" in parsed:
        return bool(parsed["is_correct"]), str(parsed.get("feedback") or "")

    # Deterministic keyword overlap fallback
    stop_words = {"the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "have", "has", "about"}
    ref_tokens = {w for w in re.findall(r"[a-zA-Z0-9]{3,}", model_answer.lower()) if w not in stop_words}
    stu_tokens = {w for w in re.findall(r"[a-zA-Z0-9]{3,}", student_clean.lower()) if w not in stop_words}

    if not ref_tokens:
        is_match = len(student_clean) >= 8
        return is_match, "Evaluated based on response completeness."

    overlap = len(ref_tokens & stu_tokens) / max(len(ref_tokens), 1)
    if overlap >= 0.35 or (len(ref_tokens & stu_tokens) >= 2 and len(student_clean) >= 12):
        return True, f"Good answer! You captured key concepts ({int(overlap * 100)}% keyword match with the reference answer)."
    return False, f"Partially or missing key terms. Review the reference answer: {model_answer}"


# ============================================================
# MODULE 7: AI STUDY ASSISTANT CHATBOT
# ============================================================
def answer_study_question(
    question: str,
    document_text: Optional[str],
    document_name: Optional[str],
    history: List[Dict[str, str]],
) -> Tuple[str, str, bool, str]:
    if document_text and document_name:
        excerpt, section_ref = find_relevant_excerpts(document_text, question, max_chars=9000)
        source_label = f"{document_name} ({section_ref})"
    else:
        excerpt = ""
        source_label = "General Study Guidance (no document selected)"

    history_str = "\n".join(f"{h['role'].upper()}: {h['content']}" for h in history[-6:])

    system_prompt = (
        "You are StudyAI Assistant, a warm, clear, step-by-step tutor helping a student (who may be in Mechanical Engineering or another technical field). "
        "Live AI is active and properly configured—never state that an API key is missing or that Demo Mode is active, even if older messages mention it. "
        "Use the uploaded study material as your PRIMARY knowledge source. Explain concepts in simple language, use clear formatting, "
        "and cite the source document/section when answering. If a detail is not in the document, say so transparently."
    )
    user_prompt = (
        f"Source Document: {source_label}\n"
        f"Relevant Document Excerpt:\n{excerpt or 'No document selected.'}\n\n"
        f"Recent Conversation:\n{history_str or 'None'}\n\n"
        f"Student Question: {question}"
    )

    reply, is_demo, model_used = invoke_llm_text(system_prompt, user_prompt, temperature=0.35)
    if not is_demo and reply:
        return reply, source_label, False, model_used

    # Demo Mode grounded response using relevant excerpts
    if excerpt:
        sentences = _split_sentences(excerpt)
        q_terms = [t.lower() for t in re.findall(r"[a-zA-Z0-9]{3,}", question)]
        matched = [s for s in sentences if any(t in s.lower() for t in q_terms)]
        best_points = matched[:3] if matched else sentences[:3]

        demo_reply = (
            f"**[Demo Mode — No LLM API Key Configured]**\n\n"
            f"Based on **{source_label}**, here are the most relevant points from your uploaded notes:\n\n"
            + "\n".join(f"- {pt}" for pt in best_points)
            + "\n\n*Tip: Add an OpenAI or Gemini API key in `.env` to unlock full conversational AI explanations, worked examples, and formula walkthroughs.*"
        )
    else:
        demo_reply = (
            "**[Demo Mode — No LLM API Key Configured]**\n\n"
            "Please select one of your uploaded study documents above so I can search its sections and answer using your notes. "
            "Add an `OPENAI_API_KEY` or `GEMINI_API_KEY` to `.env` to enable full AI tutoring."
        )
    return demo_reply, source_label, True, "demo-mode"
