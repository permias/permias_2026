import unittest
from unittest.mock import patch

import requests

import app as backend


def adzuna_result(job_id: str, title: str) -> dict:
    return {
        "id": job_id,
        "title": title,
        "company": {"display_name": "Example Co"},
        "location": {"display_name": "Boston, MA"},
        "description": "Work with <b>Python</b>.",
        "created": "2026-11-28T12:00:00Z",
        "redirect_url": f"https://www.adzuna.com/jobs/{job_id}",
    }


class FakeResponse:
    def __init__(self, results: list[dict], count=None):
        self.payload = {"results": results, "count": len(results) if count is None else count}

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict:
        return self.payload


class JobsEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = backend.app.test_client()

    @patch.object(backend, "ADZUNA_APP_ID", "test-id")
    @patch.object(backend, "ADZUNA_APP_KEY", "test-key")
    @patch("app.requests.get")
    def test_all_returns_normalized_internship_and_new_grad_listings(self, get):
        get.side_effect = [
            FakeResponse([adzuna_result("1", "**Software Engineer Intern**")]),
            FakeResponse([adzuna_result("2", "Graduate Software Engineer")]),
            FakeResponse([]),
        ]

        response = self.client.get("/api/jobs?type=all&q=engineer&location=Boston")

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["count"], 2)
        self.assertEqual([job["type"] for job in payload["jobs"]], ["internship", "new-grad"])
        self.assertEqual(payload["jobs"][0]["title"], "Software Engineer Intern")
        self.assertEqual(payload["jobs"][0]["description"], "Work with Python.")
        self.assertEqual(get.call_count, 3)
        self.assertEqual(get.call_args_list[0].kwargs["params"]["where"], "Boston")
        self.assertEqual(get.call_args_list[0].kwargs["params"]["what"], "engineer internship")
        self.assertEqual(get.call_args_list[0].kwargs["params"]["sort_by"], "relevance")

    @patch.object(backend, "ADZUNA_APP_ID", "test-id")
    @patch.object(backend, "ADZUNA_APP_KEY", "test-key")
    @patch("app.requests.get")
    def test_irrelevant_category_and_keyword_results_are_filtered(self, get):
        get.return_value = FakeResponse(
            [
                adzuna_result("1", "Software Engineer"),
                adzuna_result("2", "Nursing Internship"),
                {
                    **adzuna_result("3", "Software Engineer Intern"),
                    "location": {"display_name": "International, King County"},
                },
            ]
        )

        response = self.client.get(
            "/api/jobs?type=internship&q=software%20engineer&location=Seattle"
        )

        self.assertEqual(response.status_code, 200)
        jobs = response.get_json()["jobs"]
        self.assertEqual(len(jobs), 0)

    @patch.object(backend, "ADZUNA_APP_ID", "test-id")
    @patch.object(backend, "ADZUNA_APP_KEY", "test-key")
    @patch("app.requests.get")
    def test_pagination_requests_next_provider_page(self, get):
        get.return_value = FakeResponse([adzuna_result("21", "Intern")], count=42)

        response = self.client.get("/api/jobs?type=internship&page=2")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["has_more"])
        self.assertTrue(get.call_args.args[0].endswith("/search/2"))

    @patch.object(backend, "ADZUNA_APP_ID", "")
    @patch.object(backend, "ADZUNA_APP_KEY", "")
    def test_missing_credentials_returns_service_unavailable(self):
        response = self.client.get("/api/jobs")

        self.assertEqual(response.status_code, 503)
        self.assertIn("error", response.get_json())

    @patch.object(backend, "ADZUNA_APP_ID", "test-id")
    @patch.object(backend, "ADZUNA_APP_KEY", "test-key")
    @patch("app.requests.get")
    def test_invalid_type_is_rejected_without_provider_call(self, get):
        response = self.client.get("/api/jobs?type=contract")

        self.assertEqual(response.status_code, 400)
        get.assert_not_called()

    @patch.object(backend, "ADZUNA_APP_ID", "test-id")
    @patch.object(backend, "ADZUNA_APP_KEY", "test-key")
    @patch("app.requests.get", side_effect=requests.Timeout)
    def test_provider_timeout_returns_gateway_error(self, _get):
        response = self.client.get("/api/jobs?type=internship")

        self.assertEqual(response.status_code, 502)
        self.assertIn("error", response.get_json())


if __name__ == "__main__":
    unittest.main()
