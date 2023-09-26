from collections.abc import Callable
from decimal import Decimal

# from shared.alerts import send_alarm
from shared.config import MarketingModel
from shared.marketing import exceptions as marketing_exceptions
from shared.marketing.active_campaign import ActiveCampaignAdapter


class ContactManager:
    def __init__(
        self,
        active_campaign_adapter: ActiveCampaignAdapter | None,
        marketing_configuration_getter: Callable[[], MarketingModel],
    ):
        self._active_campaign_adapter = active_campaign_adapter
        self._marketing_configuration_getter = marketing_configuration_getter

    def add_user_as_contact(self, email_address: str, user_id: str, opt_in: bool):
        if self._active_campaign_adapter is None:
            return -1

        config = self._marketing_configuration_getter()
        try:
            contact_data = self._active_campaign_adapter.create_contact(
                email_address=email_address,
                fields={config["fields"]["user_id"]: user_id},
            )
        except marketing_exceptions.DuplicateContactError:
            contact_data = self._active_campaign_adapter.get_contact_with_email_address(
                email_address
            )
            contact_id = int(contact_data["id"])
            self._active_campaign_adapter.update_contact(
                contact_id,
                fields={config["fields"]["user_id"]: user_id},
            )
            was_customer = True
        else:
            was_customer = False
            contact_id = int(contact_data["id"])

        if opt_in:
            if not was_customer:
                self._active_campaign_adapter.subscribe_contact_to_list(
                    contact_id=contact_id,
                    list_id=config["lists"]["leads_id"],
                )
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id,
                list_id=config["lists"]["product_updates_id"],
            )
        self._active_campaign_adapter.subscribe_contact_to_list(
            contact_id=contact_id,
            list_id=config["lists"]["service_terms_updates_id"],
        )

        return contact_id

    def update_contact_name(self, new_name: str):
        pass

    def update_contact_email_address(self, contact_id: int | Decimal, new_email: str):
        if not self._active_campaign_adapter:
            return
        try:
            self._active_campaign_adapter.update_contact(
                contact_id=int(contact_id), email_address=new_email
            )
        except marketing_exceptions.RequestTimeoutError:
            pass
        except marketing_exceptions.RequestError:
            pass
        except marketing_exceptions.PreconditionError:
            pass
        except marketing_exceptions.ContactNotFoundError:
            pass

    def unsubscribe_user(self, user_id: str):
        pass

    def recatagorize_user(self):
        pass
