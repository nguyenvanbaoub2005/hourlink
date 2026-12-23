import unittest

from schedule_scoring import (
    compute_match_score,
    compute_schedule_score,
    parse_vietnamese_time_hints,
)


class ScheduleScoringTest(unittest.TestCase):
    def test_prefers_structured_ratio_with_custom_reason(self):
        score, reason = compute_schedule_score(
            desired_time="Tối thứ 7",
            free_time="Sáng thứ 2",
            schedule_overlap_ratio=0.92,
            matched_time_slots=["T5 (19:00–21:00)", "CN (09:00–11:00)"],
            schedule_match_reason="Trùng 2 khung giờ rảnh: T5 (19:00–21:00), CN (09:00–11:00).",
        )
        self.assertAlmostEqual(score, 0.92)
        self.assertEqual(reason, "Trùng 2 khung giờ rảnh: T5 (19:00–21:00), CN (09:00–11:00).")

    def test_clamps_ratio_and_builds_reason_from_matched_slots(self):
        score, reason = compute_schedule_score(
            desired_time=None,
            free_time=None,
            schedule_overlap_ratio=1.5,
            matched_time_slots=["T3 (19:00–21:00)", "T5 (19:00–21:00)"],
        )
        self.assertAlmostEqual(score, 1.0)
        self.assertEqual(reason, "Trùng 2 khung giờ rảnh: T3 (19:00–21:00), T5 (19:00–21:00).")

    def test_zero_structured_ratio_returns_no_reason(self):
        score, reason = compute_schedule_score(
            desired_time="Tối thứ 7",
            free_time="Tối thứ 7",
            schedule_overlap_ratio=0.0,
        )
        self.assertAlmostEqual(score, 0.0)
        self.assertIsNone(reason)

    def test_partial_structured_ratio_generates_percentage_reason(self):
        score, reason = compute_schedule_score(
            desired_time=None,
            free_time=None,
            schedule_overlap_ratio=0.5,
        )
        self.assertAlmostEqual(score, 0.5)
        self.assertEqual(reason, "Trùng một phần lịch rảnh (50%).")

    def test_fallback_rejects_same_period_different_day(self):
        score, reason = compute_schedule_score(
            desired_time="Tối thứ 7",
            free_time="Tối thứ 3",
        )
        self.assertAlmostEqual(score, 0.0)
        self.assertIsNone(reason)

    def test_fallback_matches_same_day_and_period(self):
        score, reason = compute_schedule_score(
            desired_time="Tối cuối tuần",
            free_time="Tối T7 và CN",
        )
        self.assertAlmostEqual(score, 1.0)
        self.assertEqual(reason, "Lịch rảnh mô tả có vẻ phù hợp.")

    def test_fallback_handles_flexible_schedule(self):
        score, reason = compute_schedule_score(
            desired_time="Tối thứ 7",
            free_time="Linh hoạt các buổi",
        )
        self.assertAlmostEqual(score, 0.7)
        self.assertEqual(reason, "Người hỗ trợ có lịch rảnh linh hoạt.")

    def test_parse_hints_vietnamese_with_and_without_accents(self):
        days, periods, flex = parse_vietnamese_time_hints("Sáng thứ 2 và tối CN, khá linh hoạt")
        self.assertEqual(days, {1, 7})
        self.assertEqual(periods, {"morning", "evening"})
        self.assertTrue(flex)

    def test_compute_match_score_weights_and_bounds(self):
        self.assertEqual(compute_match_score(0.8, 1.0, 5.0), 88)
        self.assertEqual(compute_match_score(0.5, 0.0, 4.0), 46)
        self.assertEqual(compute_match_score(1.5, 2.0, 6.0), 100)
        self.assertEqual(compute_match_score(-0.2, -0.5, -1.0), 0)


if __name__ == "__main__":
    unittest.main()
