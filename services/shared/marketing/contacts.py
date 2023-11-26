from collections.abc import Callable

# from shared.alerts import send_alarm
from shared.config import MarketingConfig
from shared.marketing import exceptions as marketing_exceptions
from shared.marketing.active_campaign import ActiveCampaignAdapter
from shared.marketing.model import MarketingEmailType, MarketingTier
from shared.user import User


class ContactManager:
    def __init__(
        self,
        active_campaign_adapter: ActiveCampaignAdapter | None,
        marketing_configuration_getter: Callable[[], MarketingConfig],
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

        list_id = _get_list_id_for_marketing_tier(user.marketing["tier"], config)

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
        if user.marketing["preferences"].get("product_feedback", False):
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id,
                list_id=config["lists"]["product_feedback_id"],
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
        return None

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
        except marketing_exceptions.DuplicateContactError:
            # TODO (PD-263): Handle this case later
            pass

    def subscribe_contact_to_list(
        self,
        contact_id: int,
        marketing_tier: MarketingTier,
        email_type: MarketingEmailType,
    ):
        if self._active_campaign_adapter is None:
            return

        config = self._marketing_configuration_getter()
        if email_type == MarketingEmailType.PRODUCT_UPDATES:
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id, list_id=config["lists"]["product_updates_id"]
            )
        elif email_type == MarketingEmailType.PRODUCT_FEEDBACK:
            self._active_campaign_adapter.subscribe_contact_to_list(
                contact_id=contact_id, list_id=config["lists"]["product_feedback_id"]
            )
        else:
            marketing_list_id = _get_list_id_for_marketing_tier(marketing_tier, config)
            if marketing_list_id is not None:
                self._active_campaign_adapter.subscribe_contact_to_list(
                    contact_id=contact_id, list_id=marketing_list_id
                )

    def unsubscribe_contact_from_list(
        self,
        contact_id: int,
        marketing_tier: MarketingTier,
        email_type: MarketingEmailType,
    ):
        if self._active_campaign_adapter is None:
            return

        config = self._marketing_configuration_getter()
        if email_type == MarketingEmailType.PRODUCT_UPDATES:
            self._active_campaign_adapter.unsubscribe_contact_from_list(
                contact_id=contact_id, list_id=config["lists"]["product_updates_id"]
            )
        elif email_type == MarketingEmailType.PRODUCT_FEEDBACK:
            self._active_campaign_adapter.unsubscribe_contact_from_list(
                contact_id=contact_id, list_id=config["lists"]["product_feedback_id"]
            )
        else:
            marketing_list_id = _get_list_id_for_marketing_tier(marketing_tier, config)
            if marketing_list_id is not None:
                self._active_campaign_adapter.unsubscribe_contact_from_list(
                    contact_id=contact_id, list_id=marketing_list_id
                )

    def update_marketing_tier_for_user(self, user: User, new_tier: MarketingTier):
        if self._active_campaign_adapter is None:
            return

        if not user.marketing["preferences"]["product_offers"]:
            return

        contact_id = user.marketing["contact_id"]

        if contact_id is None:
            return

        config = self._marketing_configuration_getter()

        old_tier = user.marketing["tier"]

        if old_tier == new_tier:
            return

        old_tier_list_id = _get_list_id_for_marketing_tier(old_tier, config)

        if old_tier_list_id is not None:
            self._active_campaign_adapter.unsubscribe_contact_from_list(
                contact_id=int(contact_id), list_id=old_tier_list_id
            )

        new_tier_list_id = _get_list_id_for_marketing_tier(new_tier, config)

        if new_tier_list_id is None:
            return

        self._active_campaign_adapter.subscribe_contact_to_list(
            contact_id=int(contact_id), list_id=new_tier_list_id
        )


def _get_list_id_for_marketing_tier(tier: MarketingTier, config: MarketingConfig):
    match tier:
        case MarketingTier.LEAD:
            return config["lists"]["leads_id"]
        case MarketingTier.PERSONAL:
            return config["lists"]["personal_customers_id"]
        case MarketingTier.ENTERPRISE:
            return config["lists"]["enterprise_customers_id"]
        case MarketingTier.RETARGETING:
            return config["lists"]["retargeting_id"]
        case MarketingTier.NONE:
            return None
