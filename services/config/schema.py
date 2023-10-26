CONFIGURATION_SCHEMA = {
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
        "priceDetails": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "monthly": {
                    "type": "object",
                    "additionalProperties": {"type": "string"},
                },
                "annual": {
                    "type": "object",
                    "additionalProperties": {"type": "string"},
                },
            },
            "required": ["monthly", "annual"],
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
                "business": {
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
                                    "buyable": {"type": "boolean"},
                                },
                                "required": ["name", "buyable"],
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
                                    "buyable": {"type": "boolean"},
                                },
                                "required": ["name", "buyable"],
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
            "required": ["business", "personal", "sale_timezone"],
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
    },
    "required": ["limits", "indexing", "access", "pricing", "marketing"],
}
