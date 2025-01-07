"""API wrapper for V3 of the ActiveCampaign API."""

from enum import IntEnum
from http import HTTPStatus
import logging
import sys
from typing import Final, Literal, NotRequired, ReadOnly, TypedDict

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
from shared.metrics import MetricConstants, MetricsGenerator, Timer

logger: Final = logging.getLogger(__name__)
logger.addHandler(logging.StreamHandler(sys.stderr))


class _SubscriptionStatus(IntEnum):
    SUBSCRIBED = 1
    UNSUBSCRIBED = 2


_KnownErrorCode = Literal["duplicate", "email_invalid", "field_missing"]


class _RequestFieldValue(TypedDict):
    field: ReadOnly[int]
    value: ReadOnly[str]


class _CreateContactRequestData(TypedDict):
    email: ReadOnly[str]
    firstName: NotRequired[str]  # Whitelisted
    lastName: NotRequired[str]  # Whitelisted
    phone: NotRequired[str]  # Whitelisted
    fieldValues: NotRequired[list[_RequestFieldValue]]  # Whitelisted


class _CreateContactRequest(TypedDict):
    contact: ReadOnly[_CreateContactRequestData]


class _UpdateContactRequestData(TypedDict):
    email: NotRequired[str]  # Whitelisted
    firstName: NotRequired[str]  # Whitelisted
    lastName: NotRequired[str]  # Whitelisted
    phone: NotRequired[str]  # Whitelisted
    fieldValues: NotRequired[list[_RequestFieldValue]]  # Whitelisted


class _UpdateContactRequest(TypedDict):
    contact: ReadOnly[_UpdateContactRequestData]


class _UpdateContactListStatusRequestData(TypedDict):
    list: ReadOnly[str]
    contact: ReadOnly[str]
    status: ReadOnly[str]
    sourceid: ReadOnly[NotRequired[int]]


class _UpdateContactListStatusRequest(TypedDict):
    contactList: ReadOnly[_UpdateContactListStatusRequestData]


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
    title: ReadOnly[str]
    type: ReadOnly[_CustomFieldType]
    descript: NotRequired[str]  # Whitelisted
    perstag: NotRequired[str]  # Whitelisted
    defval: NotRequired[str]  # Whitelisted
    visible: ReadOnly[NotRequired[bool]]
    service: NotRequired[_CustomFieldAssociatedService]  # Whitelisted
    ordernum: NotRequired[int]  # Whitelisted
    isrequired: ReadOnly[bool]  # NotRequired? textarea?


class _CreateCustomFieldRequest(TypedDict):
    field: ReadOnly[_CreateCustomFieldRequestData]


class _AddFieldToListRequestData(TypedDict):
    field: ReadOnly[int]
    relid: ReadOnly[int]


class _AddFieldToListRequest(TypedDict):
    fieldRel: ReadOnly[_AddFieldToListRequestData]


class _ContactLinks(TypedDict):
    bounceLogs: ReadOnly[str]
    contactAutomations: ReadOnly[str]
    contactData: ReadOnly[str]
    contactGoals: ReadOnly[str]
    contactLists: ReadOnly[str]
    contactLogs: ReadOnly[str]
    contactTags: ReadOnly[str]
    contactDeals: ReadOnly[str]
    deals: ReadOnly[str]
    fieldValues: ReadOnly[str]
    geoIps: ReadOnly[str]
    notes: ReadOnly[str]
    organization: ReadOnly[str]
    plusAppend: ReadOnly[str]
    trackingLogs: ReadOnly[str]
    scoreValues: ReadOnly[str]


class _InitialContactData(TypedDict):
    email: ReadOnly[str]
    cdate: ReadOnly[str]
    udate: ReadOnly[str]
    orgid: ReadOnly[str]
    links: ReadOnly[_ContactLinks]
    id: ReadOnly[str]
    organization: ReadOnly[str]


class _FieldValueLinks(TypedDict):
    owner: ReadOnly[str]
    field: ReadOnly[str]


class _ResponseFieldValue(TypedDict):
    contact: ReadOnly[str]
    field: ReadOnly[str]
    value: ReadOnly[str]
    cdate: ReadOnly[str]
    udate: ReadOnly[str]
    links: ReadOnly[_FieldValueLinks]


class _CreateContactResponse(TypedDict):
    contact: ReadOnly[_InitialContactData]
    fieldValues: ReadOnly[list[_ResponseFieldValue]]


class _ContactData(TypedDict):
    cdate: ReadOnly[str]
    email: ReadOnly[str]
    phone: ReadOnly[str]
    firstName: ReadOnly[str]
    lastName: ReadOnly[str]
    orgid: ReadOnly[str]
    segmentio_id: ReadOnly[str]
    bounced_hard: ReadOnly[str]
    bounced_soft: ReadOnly[str]
    bounced_date: ReadOnly[str]
    ip: ReadOnly[str]
    ua: ReadOnly[str]
    hash: ReadOnly[str]
    socialdata_lastcheck: ReadOnly[str]
    email_local: ReadOnly[str]
    email_domain: ReadOnly[str]
    sentcnt: ReadOnly[str]
    rating_tstamp: ReadOnly[str]
    gravatar: ReadOnly[str]
    deleted: ReadOnly[str]
    anonymized: ReadOnly[str]
    adate: ReadOnly[str]
    udate: ReadOnly[str]
    edate: ReadOnly[str]
    deleted_at: ReadOnly[str]
    created_utc_timestamp: ReadOnly[str]
    updated_utc_timestamp: ReadOnly[str]
    links: ReadOnly[_ContactLinks]
    id: ReadOnly[str]
    organization: ReadOnly[str | None]


class _UpdateContactResponse(TypedDict):
    contact: ReadOnly[_ContactData]
    fieldValues: ReadOnly[list[_ResponseFieldValue]]


class _ListLinks(TypedDict):
    contactGoalLists: ReadOnly[str]
    user: ReadOnly[str]
    addressLists: ReadOnly[str]


class _List(TypedDict):
    stringid: ReadOnly[str]
    userid: ReadOnly[str]
    name: ReadOnly[str]
    cdate: ReadOnly[str]
    p_use_tracking: ReadOnly[str]
    p_use_analytics_read: ReadOnly[str]
    p_use_analytics_link: ReadOnly[str]
    p_use_twitter: ReadOnly[str]
    p_use_facebook: ReadOnly[str]
    p_embed_image: ReadOnly[str]
    p_use_captcha: ReadOnly[str]
    send_last_broadcast: ReadOnly[str]
    private: ReadOnly[str]
    analytics_domains: ReadOnly[str]
    analytics_source: ReadOnly[str]
    analytics_ua: ReadOnly[str]
    twitter_token: ReadOnly[str]
    twitter_token_secret: ReadOnly[str]
    facebook_session: ReadOnly[str]
    carboncopy: ReadOnly[str]
    subscription_notify: ReadOnly[str]
    unsubscription_notify: ReadOnly[str]
    require_name: ReadOnly[str]
    get_unsubscribe_reason: ReadOnly[str]
    to_name: ReadOnly[str]
    optinoptout: ReadOnly[str]
    sender_name: ReadOnly[str]
    sender_addr1: ReadOnly[str]
    sender_addr2: ReadOnly[str]
    sender_city: ReadOnly[str]
    sender_state: ReadOnly[str]
    sender_zip: ReadOnly[str]
    sender_country: ReadOnly[str]
    sender_phone: ReadOnly[str]
    sender_url: ReadOnly[str]
    sender_reminder: ReadOnly[str]
    fulladdress: ReadOnly[str]
    optinmessageid: ReadOnly[str]
    optoutconf: ReadOnly[str]
    deletestamp: ReadOnly[str]
    udate: ReadOnly[str]
    links: ReadOnly[_ListLinks]
    id: ReadOnly[str]
    user: ReadOnly[str]


class _ContactListLinks(TypedDict):
    automation: ReadOnly[str]
    list: ReadOnly[str]
    contact: ReadOnly[str]
    form: ReadOnly[str]
    autosyncLog: ReadOnly[str]
    campaign: ReadOnly[str]
    unsubscribeAutomation: ReadOnly[str]
    message: ReadOnly[str]


class _ContactList(TypedDict):
    contact: ReadOnly[str]
    list: ReadOnly[str]
    form: ReadOnly[str | None]
    seriesid: ReadOnly[str]
    sdate: ReadOnly[str]
    status: ReadOnly[str]
    responder: ReadOnly[str]
    sync: ReadOnly[str]
    unsubreason: ReadOnly[str]
    campaign: ReadOnly[str | None]
    message: ReadOnly[str | None]
    first_name: ReadOnly[str]
    last_name: ReadOnly[str]
    ip4Sub: ReadOnly[str]
    sourceid: ReadOnly[str]
    autosyncLog: ReadOnly[str | None]
    ip4_last: ReadOnly[str]
    ip4Unsub: ReadOnly[str]
    unsubscribeAutomation: ReadOnly[str | None]
    links: ReadOnly[_ContactListLinks]
    id: ReadOnly[str]
    automation: ReadOnly[str | None]


class _UpdateContactListStatusResponse(TypedDict):
    contacts: ReadOnly[list[_ContactData]]
    contactList: ReadOnly[_ContactList]


class _GetAllContactsPageInput(TypedDict):
    segmentid: ReadOnly[int | None]
    formid: ReadOnly[int]
    listid: ReadOnly[int]
    tagid: ReadOnly[int]
    limit: ReadOnly[int]
    offset: ReadOnly[int]
    search: ReadOnly[str | None]
    sort: ReadOnly[str | None]
    seriesid: ReadOnly[int]
    waitid: ReadOnly[int]
    status: ReadOnly[int]
    forceQuery: ReadOnly[int]
    cacheid: ReadOnly[str]


class _GetAllContactsMeta(TypedDict):
    total: ReadOnly[str]
    page_input: ReadOnly[_GetAllContactsPageInput]


class _GetAllContactsResponse(TypedDict):
    contacts: ReadOnly[list[_ContactData]]
    meta: ReadOnly[_GetAllContactsMeta]


class _ListMeta(TypedDict):
    total: ReadOnly[str]


class _GetListsResponse(TypedDict):
    lists: ReadOnly[list[_List]]
    meta: ReadOnly[_ListMeta]


class _CustomFieldResponseDataLinks(TypedDict):
    options: ReadOnly[str]
    relations: ReadOnly[str]


class _CustomFieldResponseData(TypedDict):
    title: ReadOnly[str]
    type: ReadOnly[_CustomFieldType]
    visible: ReadOnly[int]
    isrequired: ReadOnly[int]
    descript: ReadOnly[str]
    perstag: ReadOnly[str]
    created_by: ReadOnly[str]
    updated_by: ReadOnly[str]
    cdate: ReadOnly[str]
    udate: ReadOnly[str]
    ordernum: ReadOnly[int]
    links: ReadOnly[_CustomFieldResponseDataLinks]
    id: ReadOnly[str]


class _CreateCustomFieldResponse(TypedDict):
    field: ReadOnly[_CustomFieldResponseData]


class _AddFieldToListResponse(TypedDict):
    relid: ReadOnly[int]
    field: ReadOnly[int]
    cdate: ReadOnly[str]
    links: ReadOnly[list[str]]
    id: ReadOnly[str]


class _ForbiddenSingleError(TypedDict):
    status: ReadOnly[int]
    title: ReadOnly[str]
    detail: ReadOnly[str]


class _ForbiddenError(TypedDict):
    errors: ReadOnly[list[_ForbiddenSingleError]]


class _NotFoundError(TypedDict):
    message: ReadOnly[str]


class _UnprocessableEntitySingleErrorSource(TypedDict):
    pointer: ReadOnly[str]


class _UnprocessableEntitySingleError(TypedDict):
    title: ReadOnly[str]
    detail: ReadOnly[str]
    code: ReadOnly[_KnownErrorCode]
    source: ReadOnly[_UnprocessableEntitySingleErrorSource]


class _UnprocessableEntityError(TypedDict):
    errors: ReadOnly[list[_UnprocessableEntitySingleError]]


class ActiveCampaignAdapter:
    def __init__(
        self, *, account_name: str, api_key: str, metrics_generator: MetricsGenerator
    ):
        self._account_name = account_name
        self._api_headers = {
            "accept": "application/json",
            "content-type": "application/json",
            "api-token": api_key,
        }
        self._http_client = httpx.Client(headers=self._api_headers, timeout=5)
        self._metrics_generator = metrics_generator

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

        payload: _CreateContactRequest = {"contact": contact_data}

        request = httpx.Request(
            "POST",
            f"https://{self._account_name}.api-us1.com/api/3/contacts",
            headers=self._api_headers,
            json=payload,
        )

        response = self._send_api_request(
            request, friendly_name="CreateContact", endpoint="/api/3/contacts"
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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

        payload: _UpdateContactRequest = {"contact": contact_data}

        request = httpx.Request(
            "PUT",
            f"https://{self._account_name}.api-us1.com/api/3/contacts/{contact_id}",
            headers=self._api_headers,
            json=payload,
        )

        response = self._send_api_request(
            request,
            friendly_name="UpdateContact",
            endpoint="/api/3/contacts/<contact_id>",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        request = httpx.Request(
            "GET",
            f"https://{self._account_name}.api-us1.com/api/3/contacts?email={email_address}",
            headers=self._api_headers,
        )

        response = self._send_api_request(
            request,
            friendly_name="GetContactByEmailAddress",
            endpoint="/api/3/contacts?email=<email_address>",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        request = httpx.Request(
            "DELETE",
            f"https://{self._account_name}.api-us1.com/api/3/contacts/{contact_id}",
            headers=self._api_headers,
        )

        response = self._send_api_request(
            request,
            friendly_name="DeleteContact",
            endpoint="/api/3/contacts/<contact_id>",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        payload: _UpdateContactListStatusRequest = {
            "contactList": {
                "contact": str(contact_id),
                "list": str(list_id),
                "status": str(subscription_status),
                # This is required so the subscription will report "subscribed via API" rather than "subscribed by
                # an admin user".
                "sourceid": 4,
            }
        }

        request = httpx.Request(
            "POST",
            f"https://{self._account_name}.api-us1.com/api/3/contactLists",
            headers=self._api_headers,
            json=payload,
        )

        response = self._send_api_request(
            request,
            friendly_name="UpdateListStatusForContact",
            endpoint="/api/3/contactLists",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        request = httpx.Request(
            "GET",
            f"https://{self._account_name}.api-us1.com/api/3/lists",
            headers=self._api_headers,
        )

        response = self._send_api_request(
            request, friendly_name="GetLists", endpoint="/api/3/lists"
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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

        payload: _CreateCustomFieldRequest = {"field": custom_field_data}

        request = httpx.Request(
            "POST",
            f"https://{self._account_name}.api-us1.com/api/3/fields",
            headers=self._api_headers,
            json=payload,
        )

        response = self._send_api_request(
            request, friendly_name="CreateCustomField", endpoint="/api/3/fields"
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        request = httpx.Request(
            "DELETE",
            f"https://{self._account_name}.api-us1.com/api/3/fields/{custom_field_id}",
            headers=self._api_headers,
        )

        response = self._send_api_request(
            request,
            friendly_name="DeleteCustomField",
            endpoint="/api/3/fields/<custom_field_id>",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        payload: _AddFieldToListRequest = {
            "fieldRel": {"field": custom_field_id, "relid": list_id}
        }

        request = httpx.Request(
            "POST",
            f"https://{self._account_name}.api-us1.com/api/3/fieldRels",
            headers=self._api_headers,
            json=payload,
        )

        response = self._send_api_request(
            request, friendly_name="AddFieldToList", endpoint="/api/3/fieldRels"
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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
        request = httpx.Request(
            "DELETE",
            f"https://{self._account_name}.api-us1.com/api/3/fieldRels/{relationship_id}",
            headers=self._api_headers,
        )

        response = self._send_api_request(
            request,
            friendly_name="DeleteFieldFromList",
            endpoint="/api/3/fieldRels/<relationship_id>",
        )

        try:
            data = response.json()
        except Exception as e:
            logger.error(
                "Failed to convert ActiveCampaign response to JSON, body: %s",
                response.text,
            )
            raise PreconditionError from e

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

    def _send_api_request(
        self, request: httpx.Request, *, friendly_name: str, endpoint: str
    ) -> httpx.Response:
        with self._metrics_generator() as metrics:
            metrics.put_dimensions(
                {
                    MetricConstants.METHOD_NAME: friendly_name,
                    MetricConstants.EXTERNAL_DEPENDENCY: MetricConstants.DEPENDENCY_ACTIVECAMPAIGN,
                    MetricConstants.ENDPOINT: endpoint,
                    MetricConstants.HTTP_METHOD: request.method,
                }
            )
            try:
                with Timer() as timer:
                    response = self._http_client.send(request)
            except httpx.TimeoutException as e:
                metrics.put_metric(MetricConstants.TIMEOUT, 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception(
                    "Request timeout to ActiveCampaign: %s %s",
                    request.method,
                    request.url,
                )
                raise RequestTimeoutError from e
            except httpx.HTTPError as e:
                metrics.put_metric("HttpError", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception(
                    "HTTP-related error encountered during a call to ActiveCampaign: %s %s",
                    request.method,
                    request.url,
                )
                raise RequestError from e
            except httpx.InvalidURL as e:
                metrics.put_metric("InvalidUrl", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception(
                    "Invalid URL for a call to ActiveCampaign: %s %s",
                    request.method,
                    request.url,
                )
                raise PreconditionError from e
            except Exception as e:
                metrics.put_metric("OtherRequestError", 1)
                metrics.put_metric(MetricConstants.FAILURE, 1)
                logger.exception(
                    "Unhandled exception when making a request to ActiveCampaign: %s %s",
                    request.method,
                    request.url,
                )
                raise PreconditionError from e
            else:
                metrics.put_metric(MetricConstants.STATUS_CODE, response.status_code)
                metrics.put_metric(MetricConstants.RESPONSE_SIZE, len(response.content))
                metrics.put_metric(
                    MetricConstants.DURATION,
                    timer.elapsed_time_in_milliseconds,
                    MetricConstants.MILLISECONDS,
                )
                if (
                    response.status_code >= HTTPStatus.OK
                    and response.status_code < HTTPStatus.MULTIPLE_CHOICES
                ):
                    metrics.put_metric(MetricConstants.SUCCESS, 1)
                    metrics.put_metric(MetricConstants.TWO_XX_RESPONSE, 1)
                elif (
                    response.status_code >= HTTPStatus.MULTIPLE_CHOICES
                    and response.status_code < HTTPStatus.BAD_REQUEST
                ):
                    metrics.put_metric(MetricConstants.FAILURE, 1)
                    metrics.put_metric(MetricConstants.THREE_XX_RESPONSE, 1)
                elif (
                    response.status_code >= HTTPStatus.BAD_REQUEST
                    and response.status_code < HTTPStatus.INTERNAL_SERVER_ERROR
                ):
                    metrics.put_metric(MetricConstants.FAILURE, 1)
                    metrics.put_metric(MetricConstants.FOUR_XX_ERROR, 1)
                elif response.status_code >= HTTPStatus.INTERNAL_SERVER_ERROR:
                    metrics.put_metric(MetricConstants.TRANSIENT_FAILURE, 1)
                    metrics.put_metric(MetricConstants.FIVE_XX_ERROR, 1)
            finally:
                metrics.put_metric(MetricConstants.REQUEST_COUNT, 1)

            return response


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
