import unittest

import numpy as np

from hybrid_classifier import (
    blend_probabilities,
    build_semantic_classifier,
    build_text_classifier,
)


class HybridClassifierTest(unittest.TestCase):
    def test_blend_aligns_different_class_order(self):
        classes, probabilities = blend_probabilities(
            np.array([1, 2]),
            np.array([[0.8, 0.2]]),
            np.array([2, 1]),
            np.array([[0.7, 0.3]]),
        )

        np.testing.assert_array_equal(classes, np.array([1, 2]))
        np.testing.assert_allclose(probabilities, np.array([[0.5, 0.5]]))

    def test_blend_rejects_invalid_weights(self):
        with self.assertRaises(ValueError):
            blend_probabilities(
                np.array([1]), np.array([[1.0]]),
                np.array([1]), np.array([[1.0]]),
                text_weight=0.7, semantic_weight=0.7,
            )

    def test_blend_handles_disjoint_classes(self):
        classes, probabilities = blend_probabilities(
            np.array([1, 2]),
            np.array([[0.9, 0.1]]),
            np.array([2, 3]),
            np.array([[0.4, 0.6]]),
            text_weight=0.4,
            semantic_weight=0.6,
        )

        np.testing.assert_array_equal(classes, np.array([1, 2, 3]))
        np.testing.assert_allclose(probabilities, np.array([[0.36, 0.28, 0.36]]))

    def test_text_classifier_trains_and_predicts_vietnamese_with_and_without_accents(self):
        texts = [
            "học lập trình java spring boot api",
            "sửa lỗi react native và typescript",
            "thiết kế giao diện figma ui ux",
            "chỉnh sửa logo và poster photoshop",
            "luyện giao tiếp tiếng anh ielts",
            "học tiếng nhật n3 đọc hiểu ngữ pháp",
        ]
        labels = np.array([1, 1, 3, 3, 2, 2])

        clf = build_text_classifier()
        clf.fit(texts, labels)

        self.assertEqual(int(clf.predict(["cần học lập trình java spring boot"])[0]), 1)
        self.assertEqual(int(clf.predict(["can hoc lap trinh java api"])[0]), 1)
        self.assertEqual(int(clf.predict(["thiet ke giao dien figma"])[0]), 3)
        self.assertEqual(int(clf.predict(["luyen tieng nhat n3"])[0]), 2)

    def test_semantic_classifier_fits_and_returns_probability_matrix(self):
        vectors = np.array([
            [1.0, 0.0, 0.0],
            [0.9, 0.1, 0.0],
            [0.0, 1.0, 0.0],
            [0.1, 0.9, 0.0],
            [0.0, 0.0, 1.0],
            [0.0, 0.1, 0.9],
        ])
        labels = np.array([1, 1, 2, 2, 3, 3])

        clf = build_semantic_classifier()
        clf.fit(vectors, labels)
        probabilities = clf.predict_proba(np.array([[0.95, 0.05, 0.0], [0.0, 0.05, 0.95]]))

        self.assertEqual(probabilities.shape, (2, 3))
        np.testing.assert_allclose(probabilities.sum(axis=1), np.array([1.0, 1.0]), atol=1e-6)
        self.assertEqual(int(clf.classes_[np.argmax(probabilities[0])]), 1)
        self.assertEqual(int(clf.classes_[np.argmax(probabilities[1])]), 3)


if __name__ == '__main__':
    unittest.main()
