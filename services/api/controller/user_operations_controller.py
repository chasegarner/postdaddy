from contextlib import contextmanager

from shared.emails import EmailUpdater
from shared.flags import FlagAccessor, UserFlag
from shared.marketing.model import MarketingEmailType
from shared.user import User, UserManager


class UserOperationsController:
    def __init__(
        self,
        *,
        user_manager: UserManager,
        email_updater: EmailUpdater,
        flag_accessor: FlagAccessor,
    ):
        self._user_manager = user_manager
        self._email_updater = email_updater
        self._flag_accessor = flag_accessor

    def update_user_name(self, user: User, auth_token: str, name: str):
        self._user_manager.update_name(user, name.strip(), auth_token)

    def request_update_email_address(
        self,
        user: User,
        new_email: str,
    ):
        return self._email_updater.update_email_address(
            user,
            new_email,
            user.email,
            user.email_verified,
        )

    def resend_confirm_email_update_email(self, user: User):
        if not user.email_verified:
            self._email_updater.resend_confirm_email_message(user.id, user.email)

    def confirm_update_email_address(self, user: User, confirmation_id: str):
        return self._email_updater.confirm_change_record(
            user,
            confirmation_id,
            user.email_verified,
        )

    def update_user_password(
        self, *, auth_token: str, previous_password: str, new_password: str
    ):
        return self._user_manager.update_password(
            auth_token, previous_password, new_password
        )

    def subscribe_user_to_list(self, user: User, email_type: MarketingEmailType):
        self._user_manager.subscribe_user_to_list(user, email_type)

    def unsubscribe_user_from_list(self, user: User, email_type: MarketingEmailType):
        self._user_manager.unsubscribe_user_from_list(user, email_type)

    def get_user_flags(self, user: User):
        return self._flag_accessor.get_flags(user.id)

    def set_user_flags(
        self,
        user: User,
        *,
        set_flags: UserFlag | None = None,
        unset_flags: UserFlag | None = None,
    ):
        return self._flag_accessor.set_flags(
            user.id, set_flags=set_flags, unset_flags=unset_flags
        )

    @contextmanager
    def update_user_flags(
        self,
        user: User,
    ):
        with self._flag_accessor.update_user_flags(user.id) as current_flags:
            yield current_flags
