"""API wrapper for V3 of the ActiveCampaign API."""

from enum import IntEnum
from http import HTTPStatus
import logging
import sys
from typing import Literal, NotRequired, TypedDict

import httpx

from shared.marketing.exceptions import (
    BadRequestError,
    ContactNotFoundError,
    ContactNotFoundForEmailAddressError,
    CustomFieldNotFoundError,
    DuplicateContactError,
    DuplicateCustomFieldError,
    FieldListRelationshipNotFoundError,
    ForbiddenError,
    InvalidEmailError,
    NoTitleCustomFieldError,
    OtherCreateContactError,
    OtherCreateCustomFieldError,
    PreconditionError,
    RequestError,
    RequestTimeoutError,
)

logger = logging.getLogger(__name__)
logger.addHandler(logging.StreamHandler(sys.stderr))


class _SubscriptionStatus(IntEnum):
    SUBSCRIBED = 1
    UNSUBSCRIBED = 2


_KnownErrorCode = Literal["duplicate", "email_invalid", "field_missing"]


class _RequestFieldValue(TypedDict):
    field: int
    value: str


class _CreateContactRequestData(TypedDict):
    email: str
    firstName: NotRequired[str]
    lastName: NotRequired[str]
    phone: NotRequired[str]
    fieldValues: NotRequired[list[_RequestFieldValue]]


class _CreateContactRequest(TypedDict):
    contact: _CreateContactRequestData


class _UpdateContactRequestData(TypedDict):
    email: NotRequired[str]
    firstName: NotRequired[str]
    lastName: NotRequired[str]
    phone: NotRequired[str]
    fieldValues: NotRequired[list[_RequestFieldValue]]


class _UpdateContactRequest(TypedDict):
    contact: _UpdateContactRequestData


class _UpdateContactListStatusRequestData(TypedDict):
    list: str
    contact: str
    status: str
    sourceid: NotRequired[int]


class _UpdateContactListStatusRequest(TypedDict):
    contactList: _UpdateContactListStatusRequestData


_CustomFieldType = Literal[
    "dropdown",
    "hidden",
    "checkbox",
    "date",
    "text",
    "datetime",
    "textarea",
    "NULL",
    "listbox",
    "radio",
]


_CustomFieldAssociatedService = Literal[
    "nimble",
    "contactually",
    "mindbody",
    "salesforce",
    "highrise",
    "google_spreadsheets",
    "pipedrive",
    "onepage",
    "google_contacts",
    "freshbooks",
    "shopify",
    "zendesk",
    "etsy",
    "NULL",
    "bigcommerce",
    "capsule",
    "bigcommerce_oauth",
    "sugarcrm",
    "zohocrm",
    "batchbook",
]


class _CreateCustomFieldRequestData(TypedDict):
    title: str
    type: _CustomFieldType
    descript: NotRequired[str]
    perstag: NotRequired[str]
    defval: NotRequired[str]
    visible: NotRequired[bool]
    service: NotRequired[_CustomFieldAssociatedService]
    ordernum: NotRequired[int]
    isrequired: bool  # NotRequired? textarea?


class _CreateCustomFieldRequest(TypedDict):
    field: _CreateCustomFieldRequestData


class _AddFieldToListRequestData(TypedDict):
    field: int
    relid: int


class _AddFieldToListRequest(TypedDict):
    fieldRel: _AddFieldToListRequestData


class _ContactLinks(TypedDict):
    bounceLogs: str
    contactAutomations: str
    contactData: str
    contactGoals: str
    contactLists: str
    contactLogs: str
    contactTags: str
    contactDeals: str
    deals: str
    fieldValues: str
    geoIps: str
    notes: str
    organization: str
    plusAppend: str
    trackingLogs: str
    scoreValues: str


class _InitialContactData(TypedDict):
    email: str
    cdate: str
    udate: str
    orgid: str
    links: _ContactLinks
    id: str
    organization: str


class _FieldValueLinks(TypedDict):
    owner: str
    field: str


class _ResponseFieldValue(TypedDict):
    contact: str
    field: str
    value: str
    cdate: str
    udate: str
    links: _FieldValueLinks


class _CreateContactResponse(TypedDict):
    contact: _InitialContactData
    fieldValues: list[_ResponseFieldValue]


class _ContactData(TypedDict):
    cdate: str
    email: str
    phone: str
    firstName: str
    lastName: str
    orgid: str
    segmentio_id: str
    bounced_hard: str
    bounced_soft: str
    bounced_date: str
    ip: str
    ua: str
    hash: str
    socialdata_lastcheck: str
    email_local: str
    email_domain: str
    sentcnt: str
    rating_tstamp: str
    gravatar: str
    deleted: str
    anonymized: str
    adate: str
    udate: str
    edate: str
    deleted_at: str
    created_utc_timestamp: str
    updated_utc_timestamp: str
    links: _ContactLinks
    id: str
    organization: str | None


class _UpdateContactResponse(TypedDict):
    contact: _ContactData
    fieldValues: list[_ResponseFieldValue]


class _ListLinks(TypedDict):
    contactGoalLists: str
    user: str
    addressLists: str


class _List(TypedDict):
    stringid: str
    userid: str
    name: str
    cdate: str
    p_use_tracking: str
    p_use_analytics_read: str
    p_use_analytics_link: str
    p_use_twitter: str
    p_use_facebook: str
    p_embed_image: str
    p_use_captcha: str
    send_last_broadcast: str
    private: str
    analytics_domains: str
    analytics_source: str
    analytics_ua: str
    twitter_token: str
    twitter_token_secret: str
    facebook_session: str
    carboncopy: str
    subscription_notify: str
    unsubscription_notify: str
    require_name: str
    get_unsubscribe_reason: str
    to_name: str
    optinoptout: str
    sender_name: str
    sender_addr1: str
    sender_addr2: str
    sender_city: str
    sender_state: str
    sender_zip: str
    sender_country: str
    sender_phone: str
    sender_url: str
    sender_reminder: str
    fulladdress: str
    optinmessageid: str
    optoutconf: str
    deletestamp: str
    udate: str
    links: _ListLinks
    id: str
    user: str


class _ContactListLinks(TypedDict):
    automation: str
    list: str
    contact: str
    form: str
    autosyncLog: str
    campaign: str
    unsubscribeAutomation: str
    message: str


class _ContactList(TypedDict):
    contact: str
    list: str
    form: str | None
    seriesid: str
    sdate: str
    status: str
    responder: str
    sync: str
    unsubreason: str
    campaign: str | None
    message: str | None
    first_name: str
    last_name: str
    ip4Sub: str
    sourceid: str
    autosyncLog: str | None
    ip4_last: str
    ip4Unsub: str
    unsubscribeAutomation: str | None
    links: _ContactListLinks
    id: str
    automation: str | None


class _UpdateContactListStatusResponse(TypedDict):
    contacts: list[_ContactData]
    contactList: _ContactList


class _GetAllContactsPageInput(TypedDict):
    segmentid: int | None
    formid: int
    listid: int
    tagid: int
    limit: int
    offset: int
    search: str | None
    sort: str | None
    seriesid: int
    waitid: int
    status: int
    forceQuery: int
    cacheid: str


class _GetAllContactsMeta(TypedDict):
    total: str
    page_input: _GetAllContactsPageInput


class _GetAllContactsResponse(TypedDict):
    contacts: list[_ContactData]
    meta: _GetAllContactsMeta


class _ListMeta(TypedDict):
    total: str


class _GetListsResponse(TypedDict):
    lists: list[_List]
    meta: _ListMeta


class _CustomFieldResponseDataLinks(TypedDict):
    options: str
    relations: str


class _CustomFieldResponseData(TypedDict):
    title: str
    type: _CustomFieldType
    visible: int
    isrequired: int
    descript: str
    perstag: str
    created_by: str
    updated_by: str
    cdate: str
    udate: str
    ordernum: int
    links: _CustomFieldResponseDataLinks
    id: str


class _CreateCustomFieldResponse(TypedDict):
    field: _CustomFieldResponseData


class _AddFieldToListResponse(TypedDict):
    relid: int
    field: int
    cdate: str
    links: list[str]
    id: str


class _ForbiddenSingleError(TypedDict):
    status: int
    title: str
    detail: str


class _ForbiddenError(TypedDict):
    errors: list[_ForbiddenSingleError]


class _NotFoundError(TypedDict):
    message: str


class _UnprocessableEntitySingleErrorSource(TypedDict):
    pointer: str


class _UnprocessableEntitySingleError(TypedDict):
    title: str
    detail: str
    code: _KnownErrorCode
    source: _UnprocessableEntitySingleErrorSource


class _UnprocessableEntityError(TypedDict):
    errors: list[_UnprocessableEntitySingleError]


class ActiveCampaignAdapter:
    def __init__(self, account_name: str, api_key: str):
        self._account_name = account_name
        self._api_key = api_key

    def create_contact(
        self,
        email_address: str,
        *,
        first_name: str | None = None,
        last_name: str | None = None,
        phone: str | None = None,
        fields: dict[int, str] | None = None,
    ):
        contact_data: _CreateContactRequestData = {"email": email_address}
        if first_name:
            contact_data["firstName"] = first_name
        if last_name:
            contact_data["lastName"] = last_name
        if phone:
            contact_data["phone"] = phone
        if fields:
            contact_data["fieldValues"] = [
                {"field": field_id, "value": field_value}
                for field_id, field_value in fields.items()
            ]

        request: _CreateContactRequest = {"contact": contact_data}

        try:
            response = httpx.post(
                f"https://{self._account_name}.api-us1.com/api/3/contacts",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                json=request,
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.CREATED:
            if response.status_code == HTTPStatus.NOT_FOUND:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a not found error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise PreconditionError
            elif response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY:
                unprocessable_entity_response: _UnprocessableEntityError = data
                logger.error(
                    "Received an error response from ActiveCampaign; body: %s",
                    unprocessable_entity_response,
                )
                _process_create_user_error(email_address, unprocessable_entity_response)
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _CreateContactResponse = data

        return success_response["contact"]

    def update_contact(
        self,
        contact_id: int,
        *,
        email_address: str | None = None,
        first_name: str | None = None,
        last_name: str | None = None,
        phone: str | None = None,
        fields: dict[int, str] | None = None,
    ):
        if (
            email_address is None
            and first_name is None
            and last_name is None
            and phone is None
            and fields is None
        ):
            return None  # no-op

        contact_data: _UpdateContactRequestData = {}

        if email_address:
            contact_data["email"] = email_address
        if first_name:
            contact_data["firstName"] = first_name
        if last_name:
            contact_data["lastName"] = last_name
        if phone:
            contact_data["phone"] = phone
        if fields:
            contact_data["fieldValues"] = [
                {"field": field_id, "value": field_value}
                for field_id, field_value in fields.items()
            ]

        request: _UpdateContactRequest = {"contact": contact_data}

        try:
            response = httpx.put(
                f"https://{self._account_name}.api-us1.com/api/3/contacts/{contact_id}",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                json=request,
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.NOT_FOUND:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a not found error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise ContactNotFoundError(contact_id)
            elif response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY:
                unprocessable_entity_response: _UnprocessableEntityError = data
                logger.error(
                    "Received an error response from ActiveCampaign; body: %s",
                    unprocessable_entity_response,
                )
                if (
                    email_address
                    and unprocessable_entity_response["errors"][0]["code"]
                    == "duplicate"
                ):
                    raise DuplicateContactError(email_address)
                raise PreconditionError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _UpdateContactResponse = data

        return int(success_response["contact"]["id"])

    def get_contact_with_email_address(self, email_address: str):
        try:
            response = httpx.get(
                f"https://{self._account_name}.api-us1.com/api/3/contacts?email={email_address}",
                headers={
                    "accept": "application/json",
                    "api-token": self._api_key,
                },
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.BAD_REQUEST:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a bad request error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise BadRequestError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _GetAllContactsResponse = data

        if len(success_response["contacts"]) > 1:
            raise PreconditionError
        elif len(success_response["contacts"]) == 0:
            raise ContactNotFoundForEmailAddressError(email_address)

        return success_response["contacts"][0]

    def delete_contact(self, contact_id: int):
        try:
            response = httpx.delete(
                f"https://{self._account_name}.api-us1.com/api/3/contacts/{contact_id}",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.NOT_FOUND:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a not found error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise ContactNotFoundError(contact_id)
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

    def subscribe_contact_to_list(self, *, contact_id: int, list_id: int):
        return self._update_list_status_for_contact(
            contact_id=contact_id,
            list_id=list_id,
            subscription_status=_SubscriptionStatus.SUBSCRIBED,
        )

    def unsubscribe_contact_from_list(self, *, contact_id: int, list_id: int):
        # NOTE: that unsubscribing a user from a list more than once corrupts the unsubscribe date on ActiveCampaign.
        # (ie: operation is not fully idempotent)
        # NOTE: If a user is unsubscribed from a list that they aren't subscribed to, the subscription is first created
        # then immediately switched to the unsubscribed state.
        return self._update_list_status_for_contact(
            contact_id=contact_id,
            list_id=list_id,
            subscription_status=_SubscriptionStatus.UNSUBSCRIBED,
        )

    def _update_list_status_for_contact(
        self,
        *,
        contact_id: int,
        list_id: int,
        subscription_status: _SubscriptionStatus,
    ):
        request: _UpdateContactListStatusRequest = {
            "contactList": {
                "contact": str(contact_id),
                "list": str(list_id),
                "status": str(subscription_status),
                # This is required so the subscription will report "subscribed via API" rather than "subscribed by
                # an admin user".
                "sourceid": 4,
            }
        }

        try:
            response = httpx.post(
                f"https://{self._account_name}.api-us1.com/api/3/contactLists",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                json=request,
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code not in {HTTPStatus.OK, HTTPStatus.CREATED}:
            if response.status_code == HTTPStatus.BAD_REQUEST:
                logger.error(
                    "Received a bad request error from ActiveCampaign; body: %s",
                    data,
                )
                raise BadRequestError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _UpdateContactListStatusResponse = data

        return success_response

    def get_lists(self):
        try:
            response = httpx.get(
                f"https://{self._account_name}.api-us1.com/api/3/lists",
                headers={
                    "accept": "application/json",
                    "api-token": self._api_key,
                },
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.FORBIDDEN:
                forbidden_response: _ForbiddenError = data
                logger.error(
                    "Received a forbidden error from ActiveCampaign; body: %s",
                    forbidden_response,
                )
                raise ForbiddenError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        list_data: _GetListsResponse = data

        return list_data

    def create_custom_field(
        self,
        title: str,
        field_type: _CustomFieldType,
        *,
        description: str | None = None,
        is_required: bool = False,
        default_value: str | None = None,
        personalization_tag: str | None = None,
        order_number: int | None = None,
        visible_in_form_builder: bool = True,
        associated_service: _CustomFieldAssociatedService | None = None,
    ):
        custom_field_data: _CreateCustomFieldRequestData = {
            "title": title,
            "type": field_type,
            "visible": visible_in_form_builder,
            "isrequired": is_required,
        }

        if default_value:
            custom_field_data["defval"] = default_value
        if description:
            custom_field_data["descript"] = description
        if order_number:
            custom_field_data["ordernum"] = order_number
        if personalization_tag:
            custom_field_data["perstag"] = personalization_tag
        if associated_service:
            custom_field_data["service"] = associated_service

        request: _CreateCustomFieldRequest = {"field": custom_field_data}

        try:
            response = httpx.post(
                f"https://{self._account_name}.api-us1.com/api/3/fields",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                json=request,
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.CREATED:
            if response.status_code == HTTPStatus.FORBIDDEN:
                not_found_response: _ForbiddenError = data
                logger.error(
                    "Received a forbidden error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise ForbiddenError
            elif response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY:
                unprocessable_entity_response: _UnprocessableEntityError = data
                logger.error(
                    "Received an error response from ActiveCampaign; body: %s",
                    unprocessable_entity_response,
                )
                _process_create_custom_field_error(title, unprocessable_entity_response)
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _CreateCustomFieldResponse = data

        return success_response

    def delete_custom_field(self, custom_field_id: int):
        try:
            response = httpx.delete(
                f"https://{self._account_name}.api-us1.com/api/3/fields/{custom_field_id}",
                headers={
                    "accept": "application/json",
                    "api-token": self._api_key,
                },
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.NOT_FOUND:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a not found error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise CustomFieldNotFoundError(custom_field_id)
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

    def add_field_to_list(self, *, custom_field_id: int, list_id: int):
        request: _AddFieldToListRequest = {
            "fieldRel": {"field": custom_field_id, "relid": list_id}
        }

        try:
            response = httpx.post(
                f"https://{self._account_name}.api-us1.com/api/3/fieldRels",
                headers={
                    "accept": "application/json",
                    "content-type": "application/json",
                    "api-token": self._api_key,
                },
                json=request,
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.CREATED:
            if response.status_code == HTTPStatus.FORBIDDEN:
                forbidden_response: _ForbiddenError = data
                logger.error(
                    "Received a forbidden error from ActiveCampaign; body: %s",
                    forbidden_response,
                )
                raise PreconditionError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError

        success_response: _AddFieldToListResponse = data

        return success_response

    def add_field_to_all_lists(self, custom_field_id: int):
        return self.add_field_to_list(custom_field_id=custom_field_id, list_id=0)

    def delete_field_from_list(self, relationship_id: int):
        try:
            response = httpx.delete(
                f"https://{self._account_name}.api-us1.com/api/3/fieldRels/{relationship_id}",
                headers={
                    "accept": "application/json",
                    "api-token": self._api_key,
                },
                timeout=5,
            )
        except httpx.TimeoutException:
            raise RequestTimeoutError
        except httpx.RequestError:
            raise RequestError

        try:
            data = response.json()
        except Exception:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError

        if response.status_code != HTTPStatus.OK:
            if response.status_code == HTTPStatus.NOT_FOUND:
                not_found_response: _NotFoundError = data
                logger.error(
                    "Received a not found error from ActiveCampaign; body: %s",
                    not_found_response,
                )
                raise FieldListRelationshipNotFoundError(relationship_id)
            elif response.status_code == HTTPStatus.FORBIDDEN:
                forbidden_response: _ForbiddenError = data
                logger.error(
                    "Received a forbidden error from ActiveCampaign; body: %s",
                    forbidden_response,
                )
                raise PreconditionError
            else:
                logger.error(
                    "Got an unexpected response from ActiveCampaign; status code %s, body: %s",
                    response.status_code,
                    data,
                )
                raise PreconditionError


def _process_create_user_error(email_address: str, error: _UnprocessableEntityError):
    if len(error["errors"]) > 1:
        logger.critical(
            "Never expected to get back more than a single error for creating a contact on ActiveCampaign, will process the first error only"
        )
    first_error = error["errors"][0]

    if first_error["code"] == "email_invalid":
        raise InvalidEmailError(email_address)
    elif first_error["code"] == "duplicate":
        raise DuplicateContactError(email_address)

    raise OtherCreateContactError(email_address)


def _process_create_custom_field_error(title: str, error: _UnprocessableEntityError):
    if len(error["errors"]) > 1:
        logger.critical(
            "Never expected to get back more than a single error for creating a contact on ActiveCampaign, will process the first error only"
        )
    first_error = error["errors"][0]

    if first_error["code"] == "duplicate":
        raise DuplicateCustomFieldError(title)
    elif first_error["code"] == "field_missing":
        raise NoTitleCustomFieldError

    raise OtherCreateCustomFieldError(title)
