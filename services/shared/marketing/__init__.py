from typing import ReadOnly, TypedDict


class ActiveCampaignSecret(TypedDict):
    account_name: ReadOnly[str]
    key: ReadOnly[str]
