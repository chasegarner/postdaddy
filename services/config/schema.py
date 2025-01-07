from typing import Final

CONFIGURATION_SCHEMA: Final = {
    "$schema": "http://json-schema.org/draft-07/schema#",
    "type": "object",
    "definitions": {
        "planDetails": {
            "type": "object",
            "additionalProperties": {
                "type": "object",
                "properties": {
                    "monthly_posts": {"type": ["integer", "null"]},
                    "reddit_accounts": {"type": ["integer", "null"]},
                    "storage_bytes": {"type": ["integer", "null"]},
                    "team_members": {"type": ["integer", "null"]},
                    "support": {"type": "string"},
                },
                "required": [
                    "monthly_posts",
                    "reddit_accounts",
                    "storage_bytes",
                    "support",
                ],
            },
        },
        "perStage": {
            "type": "object",
            "properties": {
                "dev": {"type": "string"},
                "beta": {"type": "string"},
                "prod": {"type": "string"},
            },
            "required": ["dev", "beta", "prod"],
        },
        "priceDetails": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "monthly": {
                    "type": "object",
                    "additionalProperties": {"$ref": "#/definitions/perStage"},
                },
                "annual": {
                    "type": "object",
                    "additionalProperties": {"$ref": "#/definitions/perStage"},
                },
            },
            "required": ["monthly", "annual"],
        },
        "controlPerStage": {
            "type": "object",
            "properties": {
                "change_subscription_enabled": {"type": "boolean"},
                "new_subscriptions_enabled": {"type": "boolean"},
                "resume_subscription_enabled": {"type": "boolean"},
                "sign_in_enabled": {"type": "boolean"},
                "sign_up_enabled": {"type": "boolean"},
            },
        },
    },
    "properties": {
        "limits": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "business": {"$ref": "#/definitions/planDetails"},
                "personal": {"$ref": "#/definitions/planDetails"},
            },
            "required": ["business", "personal"],
        },
        "indexing": {
            "type": "object",
            "properties": {
                "subreddit": {
                    "type": "object",
                    "properties": {
                        "autocomplete": {"type": "string"},
                        "metadata": {"type": "string"},
                        "posts": {
                            "type": "object",
                            "additionalProperties": False,
                            "properties": {
                                "all_time": {"type": "string"},
                                "year": {"type": "string"},
                                "month": {"type": "string"},
                            },
                            "required": ["all_time", "year", "month"],
                        },
                    },
                    "required": ["autocomplete", "metadata", "posts"],
                },
            },
            "required": ["subreddit"],
        },
        "access": {
            "type": "object",
            "properties": {
                "blacklist": {
                    "type": "object",
                    "additionalProperties": {"type": "null"},
                },
                "whitelist": {
                    "type": "object",
                    "additionalProperties": {
                        "type": ["array", "null"],
                        "items": {"type": "string"},
                    },
                },
                "reddit_blacklist": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["blacklist", "whitelist", "reddit_blacklist"],
        },
        "pricing": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "personal": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "plans": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": False,
                                "properties": {
                                    "name": {"type": "string"},
                                    "product_id": {"$ref": "#/definitions/perStage"},
                                    "buyable": {"type": "boolean"},
                                },
                                "required": ["name", "product_id", "buyable"],
                            },
                        },
                        "prices": {
                            "type": "object",
                            "additionalProperties": False,
                            "properties": {
                                "default": {"$ref": "#/definitions/priceDetails"},
                                "complimentary": {"$ref": "#/definitions/priceDetails"},
                                "tiers": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "additionalProperties": False,
                                        "properties": {
                                            "name": {"type": "string"},
                                            "recurring": {"type": "boolean"},
                                            "prices": {
                                                "$ref": "#/definitions/priceDetails"
                                            },
                                        },
                                        "required": ["name", "recurring", "prices"],
                                    },
                                },
                            },
                            "required": ["default", "complimentary", "tiers"],
                        },
                        "sales": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": False,
                                "properties": {
                                    "title": {"type": "string"},
                                    "description": {"type": "string"},
                                    "start_date": {"type": "string", "format": "date"},
                                    "end_date": {"type": "string", "format": "date"},
                                    "tier": {"type": "string"},
                                },
                                "required": [
                                    "title",
                                    "description",
                                    "start_date",
                                    "end_date",
                                    "tier",
                                ],
                            },
                        },
                    },
                    "required": ["plans", "prices", "sales"],
                },
                "sale_timezone": {"type": "string"},
            },
            "required": ["personal", "sale_timezone"],
        },
        "marketing": {
            "type": "object",
            "properties": {
                "fields": {
                    "type": "object",
                    "properties": {
                        "user_id": {"type": "integer"},
                    },
                    "required": ["user_id"],
                },
                "lists": {
                    "type": "object",
                    "properties": {
                        "product_updates_id": {"type": "integer"},
                        "leads_id": {"type": "integer"},
                        "personal_customers_id": {"type": "integer"},
                        "enterprise_customers_id": {"type": "integer"},
                        "service_terms_updates_id": {"type": "integer"},
                        "retargeting_id": {"type": "integer"},
                        "product_feedback_id": {"type": "integer"},
                    },
                    "required": [
                        "product_updates_id",
                        "leads_id",
                        "personal_customers_id",
                        "enterprise_customers_id",
                        "service_terms_updates_id",
                        "retargeting_id",
                        "product_feedback_id",
                    ],
                },
                "referrals": {
                    "type": "object",
                    "properties": {
                        "sources": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "name": {"type": "string"},
                                    "mediums": {
                                        "type": "array",
                                        "items": {"type": "string"},
                                    },
                                    "campaigns": {
                                        "type": ["array", "null"],
                                        "items": {"type": "string"},
                                    },
                                },
                                "required": ["name", "mediums", "campaigns"],
                            },
                        },
                    },
                    "required": ["sources"],
                },
            },
            "required": ["fields", "lists", "referrals"],
        },
        "service": {
            "type": "object",
            "properties": {
                "reddit_post_submission_service": {
                    "type": "object",
                    "properties": {
                        "suspension_detection": {
                            "type": "object",
                            "properties": {"enabled": {"type": "boolean"}},
                            "required": ["enabled"],
                        },
                    },
                    "required": ["suspension_detection"],
                },
            },
            "required": ["reddit_post_submission_service"],
        },
        "control": {
            "type": "object",
            "properties": {
                "dev": {
                    "$ref": "#/definitions/controlPerStage",
                },
                "beta": {
                    "$ref": "#/definitions/controlPerStage",
                },
                "prod": {
                    "$ref": "#/definitions/controlPerStage",
                },
            },
            "required": ["dev", "beta", "prod"],
        },
    },
    "required": [
        "limits",
        "indexing",
        "access",
        "pricing",
        "marketing",
        "service",
        "control",
    ],
}
