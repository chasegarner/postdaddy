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


class RequestError(EmailCampaignError):
    pass


class RequestTimeoutError(RequestError):
    pass


class BadRequestError(EmailCampaignError):
    pass


class ForbiddenError(EmailCampaignError):
    pass
