import argparse
import os

import stripe

stripe.api_key = os.environ.get("STRIPE_API_KEY")


def main():
    args = parse_args()
    if args.recreate:
        create_basic_plan()
        create_standard_plan()
        create_premium_plan()
        create_small_business_plan()
        create_enterprise_plan()
    else:
        print(stripe.Price.list())


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--recreate", action="store_true", help="recreates base products"
    )
    return parser.parse_args()


def create_basic_plan():
    product = stripe.Product.create(
        name="PostDaddy - Basic Plan",
        tax_code="txcd_10103000",
        statement_descriptor="PostDaddy-Basic",
    )

    default_price = stripe.Price.create(
        product=product["id"],
        unit_amount=2000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="basic_monthly_default",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="basic_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=20000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="basic_annual_default",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "annual"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="basic_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "basic", "period": "annual"},
    )

    stripe.Product.modify(product["id"], default_price=default_price["id"])

    stripe.Price.create(
        product=product["id"],
        unit_amount=1400,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="basic_monthly_30_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "basic",
            "period": "monthly",
            "pricing_tier": "introductory",
        },
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=12000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="basic_annual_40_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "basic",
            "period": "annual",
            "pricing_tier": "introductory",
        },
    )


def create_standard_plan():
    product = stripe.Product.create(
        name="PostDaddy - Standard Plan",
        tax_code="txcd_10103000",
        statement_descriptor="PostDaddy-Standard",
    )

    default_price = stripe.Price.create(
        product=product["id"],
        unit_amount=3000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="standard_monthly_default",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="standard_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=30000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="standard_annual_default",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "annual"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="standard_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "standard", "period": "annual"},
    )

    stripe.Product.modify(product["id"], default_price=default_price["id"])

    stripe.Price.create(
        product=product["id"],
        unit_amount=2100,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="standard_monthly_30_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "standard",
            "period": "monthly",
            "pricing_tier": "introductory",
        },
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=18000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="standard_annual_40_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "standard",
            "period": "annual",
            "pricing_tier": "introductory",
        },
    )


def create_premium_plan():
    product = stripe.Product.create(
        name="PostDaddy - Premium Plan",
        tax_code="txcd_10103000",
        statement_descriptor="PostDaddy-Premium",
    )

    default_price = stripe.Price.create(
        product=product["id"],
        unit_amount=5000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="premium_monthly_default",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="premium_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=50000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="premium_annual_default",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "annual"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="premium_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "premium", "period": "annual"},
    )

    stripe.Product.modify(product["id"], default_price=default_price["id"])

    stripe.Price.create(
        product=product["id"],
        unit_amount=3500,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="premium_monthly_30_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "premium",
            "period": "monthly",
            "pricing_tier": "introductory",
        },
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=30000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="premium_annual_40_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "premium",
            "period": "annual",
            "pricing_tier": "introductory",
        },
    )


def create_small_business_plan():
    product = stripe.Product.create(
        name="PostDaddy - Small Business Plan",
        tax_code="txcd_10103001",
        statement_descriptor="PostDaddy-SmBiz",
    )

    default_price = stripe.Price.create(
        product=product["id"],
        unit_amount=10000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="sb_monthly_default",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="sb_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=100000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="sb_annual_default",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "annual"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="sb_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "small_business", "period": "annual"},
    )

    stripe.Product.modify(product["id"], default_price=default_price["id"])

    stripe.Price.create(
        product=product["id"],
        unit_amount=7000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="sb_monthly_30_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "small_business",
            "period": "monthly",
            "pricing_tier": "introductory",
        },
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=60000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="sb_annual_40_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "small_business",
            "period": "annual",
            "pricing_tier": "introductory",
        },
    )


def create_enterprise_plan():
    product = stripe.Product.create(
        name="PostDaddy - Enterprise Plan",
        tax_code="txcd_10103001",
        statement_descriptor="PostDaddy-Entrprise",
    )

    default_price = stripe.Price.create(
        product=product["id"],
        unit_amount=25000,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="enterprise_monthly_default",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="enterprise_monthly_comp",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "monthly"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=250000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="enterprise_annual_default",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "annual"},
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=0,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="enterprise_annual_comp",
        tax_behavior="exclusive",
        metadata={"plan": "enterprise", "period": "annual"},
    )

    stripe.Product.modify(product["id"], default_price=default_price["id"])

    stripe.Price.create(
        product=product["id"],
        unit_amount=17500,
        currency="usd",
        recurring={"interval": "month"},
        lookup_key="enterprise_monthly_30_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "enterprise",
            "period": "monthly",
            "pricing_tier": "introductory",
        },
    )

    stripe.Price.create(
        product=product["id"],
        unit_amount=150000,
        currency="usd",
        recurring={"interval": "year"},
        lookup_key="enterprise_annual_40_off_introductory",
        tax_behavior="exclusive",
        metadata={
            "plan": "enterprise",
            "period": "annual",
            "pricing_tier": "introductory",
        },
    )


if __name__ == "__main__":
    main()
