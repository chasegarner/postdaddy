import argparse
import os

import stripe


stripe.api_key = os.environ.get("STRIPE_API_KEY")


def main():
    args = parse_args()
    remove_lookup_key(args.id)


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("id", help="price id to reset")
    return parser.parse_args()


def remove_lookup_key(price_id: str):
    stripe.Price.modify(price_id, lookup_key="")


if __name__ == "__main__":
    main()
