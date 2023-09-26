class EmailCampaignError(Exception):
    pass


class PreconditionError(EmailCampaignError):
    pass


class CreateContactError(EmailCampaignError):
    def __init__(self, message: str, email_address: str):
        super().__init__(message)
        self.email_address = email_address


class InvalidEmailError(CreateContactError):
    def __init__(self, email_address: str):
        super().__init__(
            f'"{email_address}" is not a valid email address', email_address
        )


class DuplicateContactError(CreateContactError):
    def __init__(self, email_address: str):
        super().__init__(f'"{email_address}" is already a contact', email_address)


class OtherCreateContactError(CreateContactError):
    def __init__(self, email_address: str):
        super().__init__(
            f'A contact for "{email_address}" could not be created; unhandled error',
            email_address,
        )


class ContactNotFoundError(EmailCampaignError):
    def __init__(self, contact_id: int):
        super().__init__(f'Could not find a contact for id "{contact_id}"')
        self.contact_id = contact_id


class ContactNotFoundForEmailAddressError(EmailCampaignError):
    def __init__(self, email_address: str):
        super().__init__(
            f'Could not find a contact for email address "{email_address}"'
        )
        self.email_address = email_address


class CreateCustomFieldError(EmailCampaignError):
    def __init__(self, message: str, title: str):
        super().__init__(message)
        self.title = title


class DuplicateCustomFieldError(CreateCustomFieldError):
    def __init__(self, title: str):
        super().__init__(
            f'"{title}" is already a custom field',
            title,
        )


class NoTitleCustomFieldError(EmailCampaignError):
    def __init__(self):
        super().__init__(
            "A title for the custom field is required",
        )


class OtherCreateCustomFieldError(CreateCustomFieldError):
    def __init__(self, title: str):
        super().__init__(
            f'The custom field "{title}" could not be created; unhandled error',
            title,
        )


class CustomFieldNotFoundError(EmailCampaignError):
    def __init__(self, custom_field_id: int):
        super().__init__(f'Could not find a custom field with id "{custom_field_id}"')
        self.custom_field_id = custom_field_id


class FieldListRelationshipNotFoundError(EmailCampaignError):
    def __init__(self, custom_field_id: int):
        super().__init__(
            f'Could not find a field to list relationship with id "{custom_field_id}"'
        )
        self.custom_field_id = custom_field_id


class RequestError(EmailCampaignError):
    pass


class RequestTimeoutError(RequestError):
    pass


class BadRequestError(EmailCampaignError):
    pass


class ForbiddenError(EmailCampaignError):
    pass
