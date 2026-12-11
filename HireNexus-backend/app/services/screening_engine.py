"""
Baseline resume screening engine.

Pure-Python, dependency-free extraction and scoring so the platform works
end to end without an external ML service. Everything the rest of the app
needs goes through two functions:

    extract_candidate_data(text, fallback_name)  -> dict
    score_candidate(candidate, resume_text, job) -> dict

To plug in a stronger AI/ML model later, keep these two signatures and
replace the internals; routes and the frontend do not need to change.

Score weights (match the frontend "AI Score Breakdown" panel):
    skills 40% | experience 30% | education 15% | semantic 15%
"""

import math
import re
from collections import Counter
from datetime import datetime, timezone

WEIGHTS = {"skill": 0.40, "experience": 0.30, "education": 0.15, "semantic": 0.15}

# --------------------------------------------------------------------------
# Skills
# --------------------------------------------------------------------------

SKILL_VOCAB = [
    # languages
    "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "Go",
    "Rust", "Ruby", "PHP", "Swift", "Kotlin", "Scala", "R", "MATLAB", "Bash",
    # data stores
    "SQL", "NoSQL", "MongoDB", "PostgreSQL", "MySQL", "Redis", "SQLite",
    "Oracle", "Elasticsearch", "Cassandra", "DynamoDB",
    # web / frameworks
    "React", "Angular", "Vue", "Next.js", "Node.js", "Express", "Django",
    "Flask", "FastAPI", "Spring Boot", "Spring", ".NET", "HTML", "CSS",
    "Tailwind CSS", "Sass", "Redux", "GraphQL", "REST API", "gRPC",
    "Microservices", "React Native", "Flutter", "Android", "iOS",
    # cloud / devops
    "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Terraform", "Ansible",
    "Jenkins", "CI/CD", "Git", "GitHub", "GitLab", "Linux", "DevOps",
    "MLOps", "Kafka", "RabbitMQ", "Nginx",
    # data / ml
    "Spark", "Hadoop", "Airflow", "Pandas", "NumPy", "scikit-learn",
    "TensorFlow", "PyTorch", "Keras", "NLP", "Machine Learning",
    "Deep Learning", "Computer Vision", "LLM", "OpenCV", "Data Analysis",
    "Data Visualization", "Statistics", "Tableau", "Power BI", "Excel",
    # quality / process
    "Selenium", "Pytest", "JUnit", "Cypress", "Agile", "Scrum", "Jira",
    "System Design", "Unit Testing",
    # product / business
    "Figma", "UI/UX", "Product Management", "Product Strategy",
    "Project Management", "Communication", "Leadership", "SEO",
    "Salesforce", "SAP", "Recruitment", "Content Marketing", "Firebase",
]

# canonical (lowercase) -> aliases that should count as the same skill
SKILL_ALIASES = {
    "javascript": ["js", "ecmascript"],
    "typescript": ["ts"],
    "postgresql": ["postgres", "psql"],
    "mongodb": ["mongo"],
    "kubernetes": ["k8s"],
    "node.js": ["nodejs", "node"],
    "react": ["reactjs", "react.js"],
    "vue": ["vuejs", "vue.js"],
    "angular": ["angularjs"],
    "machine learning": ["ml"],
    "nlp": ["natural language processing"],
    "aws": ["amazon web services"],
    "gcp": ["google cloud", "google cloud platform"],
    "ci/cd": ["cicd", "ci-cd"],
    "go": ["golang"],
    "scikit-learn": ["sklearn", "scikit learn"],
    "rest api": ["restful", "restful api", "rest apis"],
    "ui/ux": ["ux", "ui ux"],
    "tailwind css": ["tailwind"],
    "llm": ["llms", "large language models"],
    "spring boot": ["springboot"],
    ".net": ["dotnet", ".net core"],
}

_ALIAS_TO_CANON: dict[str, str] = {}
for _canon, _aliases in SKILL_ALIASES.items():
    for _a in _aliases:
        _ALIAS_TO_CANON.setdefault(_a, _canon)


def _canonical(skill: str) -> str:
    key = skill.strip().lower()
    return _ALIAS_TO_CANON.get(key, key)


def _variants(canonical: str) -> list[str]:
    names = {canonical}
    names.update(SKILL_ALIASES.get(canonical, []))
    return sorted(names, key=len, reverse=True)


_pattern_cache: dict[str, re.Pattern] = {}


def _skill_pattern(canonical: str) -> re.Pattern:
    """Word-boundary pattern for a skill and its aliases."""
    cached = _pattern_cache.get(canonical)
    if cached is not None:
        return cached

    parts = []
    for name in _variants(canonical):
        if name.isalpha() and len(name) <= 2:
            # "Go", "R", "ML": match only the capitalised/upper form so we do
            # not match ordinary words ("go to", "r" in running text).
            forms = "|".join(dict.fromkeys([re.escape(name.upper()), re.escape(name.capitalize())]))
            parts.append(f"(?-i:{forms})")
        else:
            parts.append(re.escape(name))

    body = "|".join(parts)
    pattern = re.compile(
        rf"(?<![A-Za-z0-9+#])(?:{body})(?![A-Za-z0-9+#])", re.IGNORECASE
    )
    _pattern_cache[canonical] = pattern
    return pattern


def _has_skill(text: str, skill: str) -> bool:
    return bool(_skill_pattern(_canonical(skill)).search(text))


def find_skills(text: str, extra_skills: list[str] | None = None) -> list[str]:
    """Skills from the vocabulary plus any job-specific skills found in text."""
    found: dict[str, str] = {}
    for skill in list(extra_skills or []) + SKILL_VOCAB:
        canon = _canonical(skill)
        if canon in found:
            continue
        if _has_skill(text, skill):
            found[canon] = skill.strip()
    return list(found.values())


# --------------------------------------------------------------------------
# Contact details / name
# --------------------------------------------------------------------------

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?\d{1,3}[\s.\-]?)?(?:\(?\d{2,5}\)?[\s.\-]?)\d{3,5}[\s.\-]?\d{3,5}(?!\d)")
_NAME_SKIP = re.compile(
    r"resume|curriculum|vitae|\bcv\b|profile|summary|objective|report|http|www\.|@|linkedin|github",
    re.IGNORECASE,
)


def _extract_email(text: str) -> str | None:
    match = _EMAIL_RE.search(text)
    return match.group(0) if match else None


def _extract_phone(text: str) -> str | None:
    for match in _PHONE_RE.finditer(text):
        digits = re.sub(r"\D", "", match.group(0))
        if 10 <= len(digits) <= 13:
            return match.group(0).strip()
    return None


def _clean_filename_stem(filename: str) -> str:
    stem = re.sub(r"\.[A-Za-z0-9]+$", "", filename or "")
    stem = re.sub(r"[_\-.]+", " ", stem)
    stem = re.sub(r"(?i)\b(resume|cv|final|updated|new|copy)\b", " ", stem)
    stem = re.sub(r"\s+", " ", stem).strip()
    return stem.title() if re.fullmatch(r"[A-Za-z ]{3,40}", stem) else ""


def _extract_name(text: str, fallback_name: str) -> str:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    for line in lines[:10]:
        if _NAME_SKIP.search(line) or any(ch.isdigit() for ch in line):
            continue
        words = line.replace(",", " ").split()
        if not 2 <= len(words) <= 4:
            continue
        if not all(re.fullmatch(r"[A-Za-z][A-Za-z.'\-]*", w) for w in words):
            continue
        if line.isupper() or all(w[0].isupper() for w in words):
            return line.title() if line.isupper() else line
    return _clean_filename_stem(fallback_name) or "Unknown Candidate"


# --------------------------------------------------------------------------
# Education
# --------------------------------------------------------------------------

_EDU_SAFE = [
    (4, re.compile(r"\b(?:ph\.?\s?d|doctorate|doctoral)\b", re.I)),
    (3, re.compile(r"\b(?:master(?:'?s)?|m\.?\s?tech|m\.?\s?sc|mba|mca|m\.?\s?eng)\b", re.I)),
    (2, re.compile(r"\b(?:bachelor(?:'?s)?|b\.?\s?tech|b\.?\s?sc|bca|bba|b\.?\s?com|b\.?\s?eng|undergraduate)\b", re.I)),
    (1, re.compile(r"\b(?:diploma|associate(?:'?s)? degree)\b", re.I)),
]
# Ambiguous abbreviations: only when written in capitals ("BE" the verb is lowercase)
_EDU_CASED = [
    (3, re.compile(r"(?<![A-Za-z])(?:M\.E\.?|M\.S\.?|MS|ME)(?![A-Za-z])")),
    (2, re.compile(r"(?<![A-Za-z])(?:B\.E\.?|B\.S\.?|BS|BE)(?![A-Za-z])")),
]


def _education_level(line: str) -> int:
    level = 0
    for lvl, rx in _EDU_SAFE + _EDU_CASED:
        if rx.search(line):
            level = max(level, lvl)
    return level


def _extract_education(text: str) -> list[str]:
    seen, result = set(), []
    for raw in text.splitlines():
        line = re.sub(r"\s+", " ", raw).strip(" •-–\t")
        if not line or len(line) > 120:
            continue
        if _education_level(line) and line.lower() not in seen:
            seen.add(line.lower())
            result.append(line)
        if len(result) >= 5:
            break
    return result


# --------------------------------------------------------------------------
# Experience
# --------------------------------------------------------------------------

_MONTHS = {
    m: i for i, m in enumerate(
        ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1
    )
}
_MONTH_RX = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"
_RANGE_RE = re.compile(
    rf"(?:(?P<m1>{_MONTH_RX})[\s,]+)?(?P<y1>(?:19|20)\d{{2}})\s*(?:-|–|—|to)\s*"
    rf"(?:(?P<m2>{_MONTH_RX})[\s,]+)?(?P<y2>(?:19|20)\d{{2}}|present|current|now|ongoing|till date)",
    re.IGNORECASE,
)
_EXPLICIT_YEARS = [
    re.compile(
        r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:[A-Za-z/&\-]+\s+){0,3}experience",
        re.IGNORECASE,
    ),
    re.compile(
        r"experience[^.\n]{0,30}?(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)",
        re.IGNORECASE,
    ),
]
_EDU_LINE_HINT = re.compile(
    r"university|college|institute|school|b\.?tech|m\.?tech|bachelor|master|diploma|"
    r"degree|ph\.?d|b\.?sc|m\.?sc|\bmba\b|graduat|gpa|cgpa|class\s+x",
    re.IGNORECASE,
)


def _month_index(year: int, month_token: str | None, default_month: int) -> int:
    month = default_month
    if month_token:
        month = _MONTHS.get(month_token[:3].lower(), default_month)
    return year * 12 + month


def _years_from_date_ranges(text: str) -> float:
    now = datetime.now(timezone.utc)
    now_idx = now.year * 12 + now.month
    spans: list[tuple[int, int]] = []

    for line in text.splitlines():
        if _EDU_LINE_HINT.search(line):
            continue  # study periods are not work experience
        for m in _RANGE_RE.finditer(line):
            start = _month_index(int(m.group("y1")), m.group("m1"), 1)
            end_token = m.group("y2").lower()
            if end_token.isdigit():
                end = _month_index(int(end_token), m.group("m2"), 12)
            else:
                end = now_idx
            end = min(end, now_idx)
            if end > start:
                spans.append((start, end))

    if not spans:
        return 0.0

    spans.sort()
    merged = [list(spans[0])]
    for s, e in spans[1:]:
        if s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return sum(e - s for s, e in merged) / 12.0


def _estimate_experience_years(text: str) -> float | None:
    explicit = 0.0
    for rx in _EXPLICIT_YEARS:
        for m in rx.finditer(text):
            explicit = max(explicit, float(m.group(1)))
    computed = _years_from_date_ranges(text)
    years = max(explicit, computed)
    if years <= 0:
        return None
    return round(min(years, 45.0), 1)


def _extract_experience_lines(text: str) -> list[str]:
    result, seen = [], set()
    for raw in text.splitlines():
        line = re.sub(r"\s+", " ", raw).strip(" •-–\t")
        if not line or len(line) > 200 or _EDU_LINE_HINT.search(line):
            continue
        if _RANGE_RE.search(line) and line.lower() not in seen:
            seen.add(line.lower())
            result.append(line)
        if len(result) >= 8:
            break
    return result


# --------------------------------------------------------------------------
# Semantic similarity (term-frequency cosine)
# --------------------------------------------------------------------------

_STOPWORDS = frozenset(
    """a an and are as at be been by for from has have in is it its of on or that the
    this to was were will with we you your our their they he she i my me not but if
    then than so such can may must should would about into over per also other
    more most any all each using use used work working experience years year
    responsible ability strong good new etc job role team candidate required
    requirements preferred skills skill""".split()
)
_TOKEN_RE = re.compile(r"[a-z][a-z0-9+#.]{1,}")


def _term_vector(text: str) -> Counter:
    tokens = [t.strip(".") for t in _TOKEN_RE.findall(text.lower())]
    counts = Counter(t for t in tokens if len(t) > 2 and t not in _STOPWORDS)
    return Counter({t: 1.0 + math.log(c) for t, c in counts.items()})


def _cosine(a: Counter, b: Counter) -> float:
    if not a or not b:
        return 0.0
    dot = sum(a[t] * b[t] for t in a.keys() & b.keys())
    na = math.sqrt(sum(v * v for v in a.values()))
    nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na and nb else 0.0


# --------------------------------------------------------------------------
# Public API
# --------------------------------------------------------------------------

def extract_candidate_data(
    text: str, fallback_name: str = "", job_skills: list[str] | None = None
) -> dict:
    """Turn raw resume text into the structured candidate fields."""
    text = text or ""
    return {
        "name": _extract_name(text, fallback_name),
        "email": _extract_email(text),
        "phone": _extract_phone(text),
        "skills": find_skills(text, job_skills),
        "education": _extract_education(text),
        "experience": _extract_experience_lines(text),
        "experience_years": _estimate_experience_years(text),
    }


def _clamp(value: float) -> float:
    return max(0.0, min(100.0, value))


def score_candidate(candidate: dict, resume_text: str, job: dict) -> dict:
    """Score one candidate against one job. All scores are on a 0-100 scale."""
    required = [s for s in job.get("required_skills", []) if s.strip()]
    preferred = [s for s in job.get("preferred_skills", []) if s.strip()]

    # --- skills -----------------------------------------------------------
    req_hits = [s for s in required if _has_skill(resume_text, s)]
    pref_hits = [s for s in preferred if _has_skill(resume_text, s)]
    if required and preferred:
        skill_score = 80 * len(req_hits) / len(required) + 20 * len(pref_hits) / len(preferred)
    elif required:
        skill_score = 100 * len(req_hits) / len(required)
    elif preferred:
        skill_score = 100 * len(pref_hits) / len(preferred)
    else:
        skill_score = 50.0  # nothing to compare against

    # --- experience -------------------------------------------------------
    min_exp = float(job.get("min_experience") or 0)
    years = candidate.get("experience_years")
    if min_exp <= 0:
        experience_score = 100.0
    elif not years:
        experience_score = 0.0
    else:
        experience_score = 100 * min(years / min_exp, 1.0)

    # --- education --------------------------------------------------------
    required_level = _education_level(job.get("education", "") or "")
    candidate_level = max(
        [_education_level(line) for line in candidate.get("education", [])] or [0]
    )
    if required_level == 0:
        education_score = 100.0
    elif candidate_level == 0:
        education_score = 0.0
    else:
        education_score = 100 * min(candidate_level / required_level, 1.0)

    # --- semantic fit -----------------------------------------------------
    job_doc = " ".join(
        [job.get("title", ""), job.get("description", ""), " ".join(required), " ".join(preferred)]
    )
    similarity = _cosine(_term_vector(job_doc), _term_vector(resume_text))
    semantic_score = _clamp(similarity * 300)  # cosine ~0.33+ counts as a full match

    overall = (
        WEIGHTS["skill"] * _clamp(skill_score)
        + WEIGHTS["experience"] * _clamp(experience_score)
        + WEIGHTS["education"] * _clamp(education_score)
        + WEIGHTS["semantic"] * semantic_score
    )

    matched = req_hits + pref_hits
    missing = [s for s in required if s not in req_hits] + [
        s for s in preferred if s not in pref_hits
    ]

    parts = []
    if required:
        parts.append(f"Matches {len(req_hits)} of {len(required)} required skills.")
    if preferred:
        parts.append(f"Matches {len(pref_hits)} of {len(preferred)} preferred skills.")
    if years:
        parts.append(
            f"About {years:g} years of experience detected"
            + (f" against {min_exp:g} required." if min_exp else ".")
        )
    elif min_exp:
        parts.append(f"Years of experience could not be detected (role asks for {min_exp:g}).")
    if required_level and not candidate_level:
        parts.append("No matching education was detected.")
    if missing:
        parts.append("Missing: " + ", ".join(missing[:6]) + ".")

    return {
        "skill_score": round(_clamp(skill_score), 1),
        "experience_score": round(_clamp(experience_score), 1),
        "education_score": round(_clamp(education_score), 1),
        "semantic_score": round(semantic_score, 1),
        "overall_score": round(overall, 1),
        "matched_skills": matched,
        "missing_skills": missing,
        "explanation": " ".join(parts) or "Not enough job criteria to explain this score.",
    }
