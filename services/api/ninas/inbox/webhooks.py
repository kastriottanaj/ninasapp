"""
Inbound-only webhook endpoints, one per channel. They never send anything to a provider.

Every POST is authenticated by the provider's HMAC signature over the raw body before it is
parsed or stored. Correctly signed bodies are acknowledged with 200 once stored, even if an event
inside them could not be applied: the stored delivery can be reprocessed, while a non-200 would
only make the provider resend the whole batch. A body that could not be stored gets a 503 so the
provider retries it (Meta retries for up to 36 hours, Viber a few times).
"""

import hmac
import logging

from django.http import HttpRequest, HttpResponse, HttpResponseForbidden, HttpResponseNotAllowed
from django.views.decorators.csrf import csrf_exempt

from .channels import config
from .ingest import NotStored, note_rejected, note_verified, receive
from .models import Channel
from .signatures import valid_meta_signature, valid_viber_signature

log = logging.getLogger("ninas.inbox")
MAX_CHALLENGE = 256


def _meta_challenge(request: HttpRequest, channel: str) -> HttpResponse:
    """GET hub.mode=subscribe&hub.verify_token=…&hub.challenge=… → echo the challenge."""
    expected = config(channel)["verify_token"]
    given = request.GET.get("hub.verify_token", "")
    challenge = request.GET.get("hub.challenge", "")
    if (
        expected
        and request.GET.get("hub.mode") == "subscribe"
        and hmac.compare_digest(given.encode(), expected.encode())
        and 0 < len(challenge) <= MAX_CHALLENGE
    ):
        note_verified(channel)
        return HttpResponse(challenge, content_type="text/plain; charset=utf-8")
    note_rejected(channel)
    return HttpResponseForbidden()


def _accept(channel: str, raw: bytes) -> HttpResponse:
    try:
        receive(channel, raw)
    except ValueError:
        log.warning("inbox: %s body is not a JSON object", channel)
        return HttpResponse(status=400)
    except NotStored as exc:
        log.error("inbox: %s delivery could not be stored (%s)", channel, type(exc.__cause__).__name__)
        return HttpResponse(status=503)
    return HttpResponse(status=200)


def _meta_webhook(request: HttpRequest, channel: str) -> HttpResponse:
    if request.method == "GET":
        return _meta_challenge(request, channel)
    if request.method != "POST":
        return HttpResponseNotAllowed(["GET", "POST"])
    raw = request.body
    if not valid_meta_signature(raw, request.headers.get("X-Hub-Signature-256"), config(channel)["app_secret"]):
        note_rejected(channel)
        return HttpResponseForbidden()
    return _accept(channel, raw)


@csrf_exempt
def instagram(request: HttpRequest) -> HttpResponse:
    return _meta_webhook(request, Channel.INSTAGRAM)


@csrf_exempt
def whatsapp(request: HttpRequest) -> HttpResponse:
    return _meta_webhook(request, Channel.WHATSAPP)


@csrf_exempt
def viber(request: HttpRequest) -> HttpResponse:
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    raw = request.body
    if not valid_viber_signature(raw, request.headers.get("X-Viber-Content-Signature"), config(Channel.VIBER)["auth_token"]):
        note_rejected(Channel.VIBER)
        return HttpResponseForbidden()
    return _accept(Channel.VIBER, raw)
