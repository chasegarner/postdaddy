import base64
from http import HTTPStatus
import logging
from typing import Any, Literal, NotRequired, TypedDict, cast

import httpx

# https://dev.maxmind.com/geoip/docs/web-services/responses

_COUNTRY_API_PATH = "https://geoip.maxmind.com/geoip/v2.1/country/{}"
_CITY_PLUS_API_PATH = "https://geoip.maxmind.com/geoip/v2.1/city/{}"
_INSIGHTS_API_PATH = "https://geoip.maxmind.com/geoip/v2.1/insights/{}"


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

logger = logging.getLogger(__name__)


class _Names(
    TypedDict(
        "_Names",
        {"pt-BR": NotRequired[str], "zh-CN": NotRequired[str]},
    ),
):
    en: str
    es: NotRequired[str]
    fr: NotRequired[str]
    ja: NotRequired[str]
    ru: NotRequired[str]
    de: NotRequired[str]


class _City(TypedDict):
    geoname_id: int
    names: NotRequired[_Names]


class _InsightsCity(_City):
    confidence: int


class _Continent(TypedDict):
    code: str
    geoname_id: int
    names: NotRequired[_Names]


class _Country(TypedDict):
    is_in_european_union: NotRequired[bool]
    iso_code: str
    geoname_id: int
    names: NotRequired[_Names]


class _RepresentedCountry(TypedDict):
    type: Literal["military"]


class _InsightsCountry(_Country):
    confidence: int


class _Location(TypedDict):
    accuracy_radius: int
    latitude: float
    longitude: float
    metro_code: NotRequired[int]
    time_zone: str


class _InsightsLocation(_Location):
    average_income: int
    population_density: int


class _Maxmind(TypedDict):
    queries_remaining: int


class _Postal(TypedDict):
    code: str


class _InsightsPostal(_Postal):
    confidence: int


class _Subdivision(TypedDict):
    iso_code: str
    geoname_id: int
    names: NotRequired[_Names]


class _InsightsSubdivision(_Subdivision):
    confidence: int


class _Traits(TypedDict):
    autonomous_system_number: int
    autonomous_system_organization: str
    isp: str
    organization: str
    ip_address: str
    network: str
    domain: NotRequired[str]


class _InsightsTraits(_Traits):
    static_ip_score: NotRequired[float]
    is_anonymous: NotRequired[Literal[True]]
    is_anonymous_vpn: NotRequired[Literal[True]]
    is_hosting_provider: NotRequired[Literal[True]]
    user_count: NotRequired[int]
    user_type: IpUserType
    is_public_proxy: NotRequired[Literal[True]]
    is_residential_proxy: NotRequired[Literal[True]]


class _InsightsApiResponse(TypedDict):
    city: _InsightsCity
    continent: _Continent
    country: _InsightsCountry
    location: _InsightsLocation
    maxmind: _Maxmind
    postal: _InsightsPostal
    registered_country: _InsightsCountry
    represented_country: _RepresentedCountry
    subdivisions: list[_InsightsSubdivision]
    traits: _InsightsTraits


class _CityPlusApiResponse(TypedDict):
    city: _City
    continent: _Continent
    country: _Country
    location: _Location
    maxmind: _Maxmind
    postal: _Postal
    registered_country: _Country
    represented_country: _RepresentedCountry
    subdivisions: list[_Subdivision]
    traits: _Traits


class _ErrorResponse(TypedDict):
    code: _ErrorCode
    error: str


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
