import base64
from http import HTTPStatus
import logging
from typing import Any, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

import httpx

# https://dev.maxmind.com/geoip/docs/web-services/responses

_COUNTRY_API_PATH: Final = "https://geoip.maxmind.com/geoip/v2.1/country/{}"
_CITY_PLUS_API_PATH: Final = "https://geoip.maxmind.com/geoip/v2.1/city/{}"
_INSIGHTS_API_PATH: Final = "https://geoip.maxmind.com/geoip/v2.1/insights/{}"


IpUserType = Literal[
    "business",
    "cafe",
    "cellular",
    "college",
    "consumer_privacy_network",
    "content_delivery_network",
    "government",
    "hosting",
    "library",
    "military",
    "residential",
    "router",
    "school",
    "search_engine_spider",
    "traveler",
]


_ErrorCode = Literal[
    "IP_ADDRESS_INVALID",  # 400
    "IP_ADDRESS_REQUIRED",  # 400
    "IP_ADDRESS_RESERVED",  # 400
    "AUTHORIZATION_INVALID",  # 401
    "LICENSE_KEY_REQUIRED",  # 401
    "ACCOUNT_ID_REQUIRED",  # 401
    "INSUFFICIENT_FUNDS",  # 402
    "PERMISSION_REQUIRED",  # 402
    "IP_ADDRESS_NOT_FOUND",  # 404
]

logger: Final = logging.getLogger(__name__)


class _Names(
    TypedDict(
        "_Names",
        {"pt-BR": NotRequired[ReadOnly[str]], "zh-CN": NotRequired[ReadOnly[str]]},
    ),
):
    en: ReadOnly[str]
    es: ReadOnly[NotRequired[str]]
    fr: ReadOnly[NotRequired[str]]
    ja: ReadOnly[NotRequired[str]]
    ru: ReadOnly[NotRequired[str]]
    de: ReadOnly[NotRequired[str]]


class _City(TypedDict):
    geoname_id: ReadOnly[int]
    names: ReadOnly[NotRequired[_Names]]


class _InsightsCity(_City):
    confidence: ReadOnly[int]


class _Continent(TypedDict):
    code: ReadOnly[str]
    geoname_id: ReadOnly[int]
    names: ReadOnly[NotRequired[_Names]]


class _Country(TypedDict):
    is_in_european_union: ReadOnly[NotRequired[bool]]
    iso_code: ReadOnly[str]
    geoname_id: ReadOnly[int]
    names: ReadOnly[NotRequired[_Names]]


class _RepresentedCountry(TypedDict):
    type: ReadOnly[Literal["military"]]


class _InsightsCountry(_Country):
    confidence: ReadOnly[int]


class _Location(TypedDict):
    accuracy_radius: ReadOnly[int]
    latitude: ReadOnly[float]
    longitude: ReadOnly[float]
    metro_code: ReadOnly[NotRequired[int]]
    time_zone: ReadOnly[str]


class _InsightsLocation(_Location):
    average_income: ReadOnly[int]
    population_density: ReadOnly[int]


class _Maxmind(TypedDict):
    queries_remaining: ReadOnly[int]


class _Postal(TypedDict):
    code: ReadOnly[str]


class _InsightsPostal(_Postal):
    confidence: ReadOnly[int]


class _Subdivision(TypedDict):
    iso_code: ReadOnly[str]
    geoname_id: ReadOnly[int]
    names: ReadOnly[NotRequired[_Names]]


class _InsightsSubdivision(_Subdivision):
    confidence: ReadOnly[int]


class _Traits(TypedDict):
    autonomous_system_number: ReadOnly[int]
    autonomous_system_organization: ReadOnly[str]
    isp: ReadOnly[str]
    organization: ReadOnly[str]
    ip_address: ReadOnly[str]
    network: ReadOnly[str]
    domain: ReadOnly[NotRequired[str]]


class _InsightsTraits(_Traits):
    static_ip_score: ReadOnly[NotRequired[float]]
    is_anonymous: ReadOnly[NotRequired[Literal[True]]]
    is_anonymous_vpn: ReadOnly[NotRequired[Literal[True]]]
    is_hosting_provider: ReadOnly[NotRequired[Literal[True]]]
    user_count: ReadOnly[NotRequired[int]]
    user_type: ReadOnly[IpUserType]
    is_public_proxy: ReadOnly[NotRequired[Literal[True]]]
    is_residential_proxy: ReadOnly[NotRequired[Literal[True]]]


class _InsightsApiResponse(TypedDict):
    city: ReadOnly[_InsightsCity]
    continent: ReadOnly[_Continent]
    country: ReadOnly[_InsightsCountry]
    location: ReadOnly[_InsightsLocation]
    maxmind: ReadOnly[_Maxmind]
    postal: ReadOnly[_InsightsPostal]
    registered_country: ReadOnly[_InsightsCountry]
    represented_country: ReadOnly[_RepresentedCountry]
    subdivisions: ReadOnly[list[_InsightsSubdivision]]
    traits: ReadOnly[_InsightsTraits]


class _CityPlusApiResponse(TypedDict):
    city: ReadOnly[_City]
    continent: ReadOnly[_Continent]
    country: ReadOnly[_Country]
    location: ReadOnly[_Location]
    maxmind: ReadOnly[_Maxmind]
    postal: ReadOnly[_Postal]
    registered_country: ReadOnly[_Country]
    represented_country: ReadOnly[_RepresentedCountry]
    subdivisions: ReadOnly[list[_Subdivision]]
    traits: ReadOnly[_Traits]


class _ErrorResponse(TypedDict):
    code: ReadOnly[_ErrorCode]
    error: ReadOnly[str]


class IpInfoResolver:
    def __init__(self, account_id: str, license_key: str):
        self._authorization_header = _make_basic_authentication_header_value(
            account_id=account_id, license_key=license_key
        )

    def get_basic_info_for_ip(self, ip_address: str):
        return cast(
            _CityPlusApiResponse, self._make_request(ip_address, _CITY_PLUS_API_PATH)
        )

    def get_full_info_for_ip(self, ip_address: str):
        return cast(
            _InsightsApiResponse, self._make_request(ip_address, _INSIGHTS_API_PATH)
        )

    def _make_request(self, ip_address: str, endpoint: str):
        try:
            response = httpx.get(
                endpoint.format(ip_address),
                headers={"Authorization": self._authorization_header},
            )
        except httpx.TimeoutException:
            raise RequestError(ip_address, was_timeout=True)
        except httpx.RequestError:
            raise RequestError(ip_address, was_timeout=False)

        if response.status_code != HTTPStatus.OK:
            if response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
                logger.error(
                    "Failed to retrieve an IP's data from Maxmind (%s), response: %s",
                    response.status_code,
                    response.text,
                )
                raise ServiceError(ip_address)
            error_response: _ErrorResponse = response.json()
            if "code" in error_response:
                _handle_400_level_errors(ip_address, error_response)
            raise UnknownResponseError(ip_address, response.status_code, response.text)

        try:
            return response.json()
        except ValueError:
            logger.error(
                "Failed to parse IP data from Maxmind (%s), data: %s",
                response.status_code,
                response.text,
            )
            raise ResponseError(ip_address)


def _make_basic_authentication_header_value(*, account_id: str, license_key: str):
    credentials = base64.b64encode(f"{account_id}:{license_key}".encode()).decode(
        "ascii"
    )
    return f"Basic {credentials}"


def _handle_400_level_errors(ip_address: str, error_response: _ErrorResponse):
    match error_response["code"]:
        case "IP_ADDRESS_INVALID" | "IP_ADDRESS_RESERVED":
            raise InvalidIpAddressError(ip_address)
        case "ACCOUNT_ID_REQUIRED" | "LICENSE_KEY_REQUIRED" | "AUTHORIZATION_INVALID":
            raise AuthorizationError(ip_address)
        case "INSUFFICIENT_FUNDS" | "PERMISSION_REQUIRED":
            raise AttentionRequiredError(ip_address)
        case "IP_ADDRESS_REQUIRED":
            raise IpAddressNotProvidedError
        case "IP_ADDRESS_NOT_FOUND":
            raise IpAddressNotFoundError(ip_address)

    raise UnknownCodeError(ip_address, error_response["code"])


class IpResolverError(Exception):
    pass


class IpAddressNotProvidedError(IpResolverError):
    def __init__(self):
        super().__init__("An IP address was not provided")


class IpAddressResolutionError(IpResolverError):
    def __init__(self, ip_address: str, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.ip_address = ip_address


class RequestError(IpAddressResolutionError):
    def __init__(self, ip_address: str, *, was_timeout: bool):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, there was an issue or timeout making a request for information",
        )
        self.was_timeout = was_timeout


class InvalidIpAddressError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"The requested IP address {ip_address} is invalid or not in use",
        )


class AuthorizationError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, authorization info is missing or invalid",
        )


class AttentionRequiredError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, permissions error from the source",
        )


class IpAddressNotFoundError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, IP address not found in the database",
        )


class ServiceError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, service is unavailable",
        )


class ResponseError(IpAddressResolutionError):
    def __init__(self, ip_address: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, the response could not be processed",
        )


class UnknownCodeError(IpAddressResolutionError):
    def __init__(self, ip_address: str, code: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, recieved an unknown error code from the server ({code})",
        )
        self.code = code


class UnknownResponseError(IpAddressResolutionError):
    def __init__(self, ip_address: str, status_code: int, response: str):
        super().__init__(
            ip_address,
            f"Failed to retrieve data for IP address {ip_address}, received an unknown response ({status_code}) from the server: {response}",
        )
        self.status_code = status_code
        self.response = response
