"""Shared App Store Connect transport for PapuPay's CI jobs."""

import os
import time

import jwt
import requests

API = "https://api.appstoreconnect.apple.com/v1"
APP = "6826778125"


class AppleError(Exception):
    def __init__(self, status, detail):
        self.status = status
        super().__init__(f"App Store Connect returned {status}: {detail}")


def request(method, path, params=None, data=None):
    now = int(time.time())
    token = jwt.encode(
        {
            "iss": os.environ["APP_STORE_CONNECT_ISSUER_ID"],
            "iat": now,
            "exp": now + 600,
            "aud": "appstoreconnect-v1",
        },
        os.environ["APP_STORE_CONNECT_PRIVATE_KEY"],
        algorithm="ES256",
        headers={"kid": os.environ["APP_STORE_CONNECT_KEY_IDENTIFIER"], "typ": "JWT"},
    )
    response = requests.request(
        method,
        API + path,
        params=params,
        json=data,
        headers={"Authorization": "Bearer " + token},
        timeout=30,
        allow_redirects=False,
    )
    if not 200 <= response.status_code < 300:
        try:
            detail = "; ".join(
                f"{err['code']}: {err['detail']}" for err in response.json()["errors"]
            )
        except (KeyError, ValueError):
            detail = response.reason
        raise AppleError(response.status_code, detail)
    return response.json() if response.content else {}
