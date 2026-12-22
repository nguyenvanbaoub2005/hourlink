import re
import unicodedata
from typing import List, Optional, Set, Tuple

_DAY_PATTERNS: List[Tuple[str, Set[int]]] = [
    (r"\b(?:thu\s*2|t\s*2|monday)\b", {1}),
    (r"\b(?:thu\s*3|t\s*3|tuesday)\b", {2}),
    (r"\b(?:thu\s*4|t\s*4|wednesday)\b", {3}),
    (r"\b(?:thu\s*5|t\s*5|thursday|thurs)\b", {4}),
    (r"\b(?:thu\s*6|t\s*6|friday)\b", {5}),
    (r"\b(?:thu\s*7|t\s*7|saturday)\b", {6}),
    (r"\b(?:chu\s*nhat|cn|sunday)\b", {7}),
    (r"\b(?:cuoi\s*tuan|weekend)\b", {6, 7}),
    (r"\b(?:trong\s*tuan|ngay\s*thuong|weekday)\b", {1, 2, 3, 4, 5}),
]

_PERIOD_PATTERNS: List[Tuple[str, str]] = [
    (r"\b(?:buoi\s*)?sang\b|\bmorning\b", "morning"),
    (r"\b(?:buoi\s*)?trua\b|\bnoon\b", "noon"),
    (r"\b(?:buoi\s*)?chieu\b|\bafternoon\b", "afternoon"),
    (r"\b(?:buoi\s*)?toi\b|\bevening\b|\bnight\b", "evening"),
]

_FLEXIBLE_PATTERN = re.compile(
    r"\b(?:linh\s*hoat|bat\s*cu|moi\s*luc|thoai\s*mai|flexible|anytime)\b"
)


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text.replace("đ", "d").replace("Đ", "D"))
    without_marks = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", without_marks.lower()).strip()


def parse_vietnamese_time_hints(text: Optional[str]) -> Tuple[Set[int], Set[str], bool]:
    """Trích xuất tập thứ (ISO 1..7), buổi trong ngày và cờ linh hoạt từ mô tả tiếng Việt."""
    if not text or not text.strip():
        return set(), set(), False

    cleaned = _strip_accents(text)
    days: Set[int] = set()
    for pattern, mapped_days in _DAY_PATTERNS:
        if re.search(pattern, cleaned):
            days.update(mapped_days)

    periods: Set[str] = set()
    for pattern, period_key in _PERIOD_PATTERNS:
        if re.search(pattern, cleaned):
            periods.add(period_key)

    is_flexible = bool(_FLEXIBLE_PATTERN.search(cleaned))
    return days, periods, is_flexible


def compute_schedule_score(
    desired_time: Optional[str],
    free_time: Optional[str],
    schedule_overlap_ratio: Optional[float] = None,
    matched_time_slots: Optional[List[str]] = None,
    schedule_match_reason: Optional[str] = None,
) -> Tuple[float, Optional[str]]:
    """
    Tính điểm lịch rảnh [0.0, 1.0] và lý do hiển thị cho người dùng.
    Ưu tiên schedule_overlap_ratio tính từ bảng user_availability_slot thật ở BE;
    chỉ fallback sang phân tích mô tả văn bản khi mentor chưa cấu hình lịch tuần.
    """
    if schedule_overlap_ratio is not None:
        ratio = min(1.0, max(0.0, float(schedule_overlap_ratio)))
        custom_reason = (schedule_match_reason or "").strip()
        if custom_reason:
            return ratio, custom_reason

        clean_slots = [s.strip() for s in (matched_time_slots or []) if s and s.strip()]
        if clean_slots:
            shown = ", ".join(clean_slots[:3])
            suffix = "..." if len(clean_slots) > 3 else ""
            return ratio, f"Trùng {len(clean_slots)} khung giờ rảnh: {shown}{suffix}."

        if ratio >= 0.75:
            return ratio, "Lịch rảnh trùng khớp cao."
        if ratio > 0.0:
            return ratio, f"Trùng một phần lịch rảnh ({int(round(ratio * 100))}%)."
        return 0.0, None

    req_days, req_periods, req_flex = parse_vietnamese_time_hints(desired_time)
    helper_days, helper_periods, helper_flex = parse_vietnamese_time_hints(free_time)

    if helper_flex or req_flex:
        return 0.7, "Người hỗ trợ có lịch rảnh linh hoạt."

    if not req_days and not req_periods:
        return 0.0, None
    if not helper_days and not helper_periods:
        return 0.0, None

    # Nếu cả hai đều nêu rõ thứ cụ thể và không giao nhau -> KHÔNG khớp dù trùng buổi
    if req_days and helper_days and not req_days.intersection(helper_days):
        return 0.0, None

    day_match = bool(req_days and helper_days and req_days.intersection(helper_days))
    period_match = bool(req_periods and helper_periods and req_periods.intersection(helper_periods))

    if day_match and period_match:
        return 1.0, "Lịch rảnh mô tả có vẻ phù hợp."
    if day_match and (not req_periods or not helper_periods):
        return 0.85, "Lịch rảnh mô tả có vẻ phù hợp."
    if period_match and (not req_days or not helper_days):
        return 0.85, "Lịch rảnh mô tả có vẻ phù hợp."
    return 0.0, None


def compute_match_score(
    cosine_score: float,
    schedule_score: float,
    reputation_score: float,
) -> int:
    """Tính phần trăm phù hợp tổng hợp: Nội dung 60%, Lịch 20%, Uy tín 20%."""
    content = min(1.0, max(0.0, float(cosine_score)))
    schedule = min(1.0, max(0.0, float(schedule_score)))
    reputation = min(5.0, max(0.0, float(reputation_score))) / 5.0
    total = (content * 0.6) + (schedule * 0.2) + (reputation * 0.2)
    return min(100, max(0, int(round(total * 100))))
