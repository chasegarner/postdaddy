from collections.abc import Callable

# from shared.alerts import send_alarm
from shared.config import MarketingModel
from shared.marketing import exceptions as marketing_exceptions
from shared.marketing.active_campaign import ActiveCampaignAdapter
from shared.user import MarketingTier, User


class ContactManager:
    def __init__(
        self,
        active_campaign_adapter: ActiveCampaignAdapter | None,
        marketing_configuration_getter: Callable[[], MarketingModel],
    ):
        self._active_campaign_adapter = active_campaign_adapter
        self._marketing_configuration_getter = marketing_configuration_getter

    def add_user_as_contact(self, user: User):
        if self._active_campaign_adapter is None:
            return -1

        config = self._marketing_configuration_getter()
        try:
            contact_data = self._active_campaign_adapter.create_contact(
                email_address=user.email,
                fields={config["fields"]["user_id"]: user.id},
                first_name=user.name if user.name is not None else None,
            )
        except marketing_exceptions.DuplicateContactError:
            contact_data = self._active_campaign_adapter.get_contact_with_email_address(
                user.email
            )
            contact_id = int(contact_data["id"])
            self._active_campaign_adapter.update_contact(
                contact_id,
                first_name=user.name if user.name is not None else None,
                fields={config["fields"]["user_id"]: user.id},
            )
            was_customer = True
        else:
            was_customer = False
            contact_id = int(contact_data["id"])

        match user.marketing["tier"]:
            case MarketingTier.LEAD:
                list_id = config["lists"]["leads_id"]
            case MarketingTier.PERSONAL:
                list_id = config["lists"]["personal_customers_id"]
            case MarketingTier.ENTERPRISE:
                list_id = config["lists"]["enterprise_customers_id"]
            case MarketingTier.NONE:
                list_id = None

        if (
            user.marketing["preferences"]["product_offers"]
            and list_id is not None
            and not was_customer
        ):
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id,
                list_id=list_id,
            )
        if user.marketing["preferences"]["product_updates"]:
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id,
                list_id=config["lists"]["product_updates_id"],
            )
        self._active_campaign_adapter.subscribe_contact_to_list(
            contact_id=contact_id,
            list_id=config["lists"]["service_terms_updates_id"],
        )

        return contact_id

    def update_contact_name(self, contact_id: int, new_name: str):
        if self._active_campaign_adapter is None:
            return -1

        self._active_campaign_adapter.update_contact(
            contact_id,
            first_name=new_name,
        )

    def update_contact_email_address(self, contact_id: int, new_email: str):
        if not self._active_campaign_adapter:
            return
        try:
            self._active_campaign_adapter.update_contact(
                contact_id=contact_id, email_address=new_email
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
