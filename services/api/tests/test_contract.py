from io import StringIO
from pathlib import Path

from django.core.management import call_command

CONTRACT = Path(__file__).resolve().parents[3] / "packages" / "contract" / "openapi.yaml"


def test_committed_openapi_contract_matches_the_api():
    """The apps' generated types come from this file, so it must never drift from the code."""
    out = StringIO()
    call_command("spectacular", "--validate", "--fail-on-warn", stdout=out)
    assert out.getvalue() == CONTRACT.read_text(), (
        "packages/contract/openapi.yaml is stale. Regenerate it: "
        "python manage.py spectacular --validate --fail-on-warn --file ../../packages/contract/openapi.yaml "
        "&& node ../../scripts/gen-contract.mjs"
    )
