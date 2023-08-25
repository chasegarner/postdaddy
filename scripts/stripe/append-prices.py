import os

import stripe

stripe.api_key = os.environ.get("STRIPE_API_KEY")


def main():
    # append_prices(
    #     "prod_Ng1TWnIrqVd2at",
    #     "prod_Ng1TIVrIOVEF5G",
    #     "prod_Ng1T2xsmugu6BU",
    #     "prod_Ng1TQA8dBUywOH",
    #     "prod_Ng1TErqHQRACCI",
    # )
    pass


def append_prices(
    basic_id: str, standard_id: str, premium_id: str, sb_id: str, enterprise_id: str
):
    stripe.Price.create(
        product=basic_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="basic_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "monthly"},
    )
    stripe.Price.create(
        product=basic_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="basic_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "annual"},
    )
    stripe.Price.create(
        product=standard_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="standard_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "monthly"},
    )
    stripe.Price.create(
        product=standard_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="standard_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "annual"},
    )
    stripe.Price.create(
        product=premium_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="premium_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "monthly"},
    )
    stripe.Price.create(
        product=premium_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="premium_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "annual"},
    )
    stripe.Price.create(
        product=sb_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="sb_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "monthly"},
    )
    stripe.Price.create(
        product=sb_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="sb_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "annual"},
    )
    stripe.Price.create(
        product=enterprise_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="enterprise_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "monthly"},
    )
    stripe.Price.create(
        product=enterprise_id,
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="enterprise_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "annual"},
    )


if __name__ == "__main__":
    main()
