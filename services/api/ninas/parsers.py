from io import BytesIO

from rest_framework.exceptions import APIException
from rest_framework.parsers import JSONParser, MultiPartParser


class RequestTooLarge(APIException):
    status_code = 413
    default_detail = "The request body exceeds the allowed size."
    default_code = "request_too_large"


class BoundedParser:
    def parse(self, stream, media_type=None, parser_context=None):
        body = stream.read(self.max_body_bytes + 1)
        if len(body) > self.max_body_bytes:
            raise RequestTooLarge()
        return super().parse(BytesIO(body), media_type, parser_context)


class BoundedJSONParser(BoundedParser, JSONParser):
    max_body_bytes = 256 * 1024


class MenuPhotoParser(BoundedParser, MultiPartParser):
    # Leave room for multipart headers around the permitted photo file.
    max_body_bytes = 11 * 1024 * 1024
