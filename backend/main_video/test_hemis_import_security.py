from io import StringIO
from unittest.mock import Mock, patch

import requests
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, override_settings

from main_video.management.commands import import_hemis_users as hemis


class HemisImportSecurityTests(SimpleTestCase):
    @override_settings(OUTBOUND_INTEGRATIONS_ENABLED=False)
    def test_disabled_integration_never_creates_a_network_session(self):
        with patch.object(hemis.requests, "Session") as session:
            with self.assertRaisesMessage(CommandError, "o'chirilgan"):
                call_command("import_hemis_users", stdout=StringIO())
            session.assert_not_called()

    @override_settings(OUTBOUND_INTEGRATIONS_ENABLED=True)
    def test_missing_credentials_fail_before_any_network_session(self):
        with patch.multiple(hemis, BASE_URL="", LOGIN="", PASSWORD=""):
            with patch.object(hemis.requests, "Session") as session:
                with self.assertRaisesMessage(CommandError, "talab qilinadi"):
                    call_command("import_hemis_users", stdout=StringIO())
                session.assert_not_called()

    @override_settings(OUTBOUND_INTEGRATIONS_ENABLED=True)
    def test_plain_http_is_rejected_before_sending_credentials(self):
        with patch.multiple(hemis, BASE_URL="http://example.invalid/api", LOGIN="fixture", PASSWORD="fixture-only"):
            with patch.object(hemis.requests, "Session") as session:
                with self.assertRaisesMessage(CommandError, "HTTPS"):
                    call_command("import_hemis_users", stdout=StringIO())
                session.assert_not_called()

    @override_settings(OUTBOUND_INTEGRATIONS_ENABLED=True)
    def test_login_exception_does_not_disclose_credentials(self):
        marker = "synthetic-password-sentinel"
        output = StringIO()
        with patch.multiple(hemis, BASE_URL="https://example.invalid/api", LOGIN="fixture", PASSWORD=marker):
            with patch.object(hemis.requests, "Session"), patch.object(hemis.Command, "_api_login", side_effect=requests.HTTPError(marker)):
                with self.assertRaises(CommandError) as error:
                    call_command("import_hemis_users", stdout=output)
        self.assertNotIn(marker, str(error.exception))
        self.assertNotIn(marker, output.getvalue())
        self.assertTrue(error.exception.__suppress_context__)

    def test_retry_messages_do_not_disclose_request_exception_details(self):
        marker = "synthetic-password-sentinel"
        output = StringIO()
        command = hemis.Command(stdout=output)
        session = Mock()
        session.request.side_effect = requests.Timeout(marker)
        with patch.object(hemis.time, "sleep"):
            with self.assertRaises(RuntimeError) as error:
                command._request_with_retry(session=session, method="POST", url="https://example.invalid/api", timeout=(1, 1), retries=2, retry_wait=0)
        self.assertEqual(session.request.call_count, 2)
        self.assertNotIn(marker, str(error.exception))
        self.assertNotIn(marker, output.getvalue())

    def test_login_does_not_redirect_credentials(self):
        command = hemis.Command(stdout=StringIO())
        response = Mock()
        response.json.return_value = {"token": "synthetic-session"}
        with patch.object(command, "_request_with_retry", return_value=response) as request:
            command._api_login(Mock(), timeout=(1, 1), retries=1, retry_wait=0)
        self.assertFalse(request.call_args.kwargs["allow_redirects"])
