import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  AttributeType,
  BillingMode,
  StreamViewType,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
import { Construct } from "constructs";

interface TableStackProps extends StackProps {
  stage: string;
}

export class TableStack extends Stack {
  postTable: Table;
  dateIndexName: string;
  redditAccountsTable: Table;
  subscriptionsTable: Table;
  pendingAuthorizationsTable: Table;
  usageTable: Table;
  importRedditPostTable: Table;
  passwordResetTable: Table;
  constructor(scope: Construct, id: string, props: TableStackProps) {
    super(scope, id, props);

    // TODO: Before going into production, some backup and replication options should be specified.
    this.postTable = new Table(this, "RedditPostTable", {
      partitionKey: { name: "app_team_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.dateIndexName = "FireDateLookupIndex";

    this.postTable.addGlobalSecondaryIndex({
      indexName: this.dateIndexName,
      partitionKey: { name: "fire_date", type: AttributeType.STRING },
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.postTable.addLocalSecondaryIndex({
      indexName: "GroupLookupIndex",
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.postTable.addLocalSecondaryIndex({
      indexName: "CalendarLookupIndex",
      sortKey: { name: "calendar_key", type: AttributeType.STRING },
    });

    this.redditAccountsTable = new Table(
      this,
      "RegisteredRedditAccountsTable",
      {
        partitionKey: {
          name: "app_team_id",
          type: AttributeType.STRING,
        },
        sortKey: {
          name: "sort_key",
          type: AttributeType.STRING,
        },
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy:
          props.stage !== "prod"
            ? RemovalPolicy.DESTROY
            : RemovalPolicy.SNAPSHOT,
        stream: StreamViewType.NEW_AND_OLD_IMAGES,
      }
    );

    this.pendingAuthorizationsTable = new Table(
      this,
      "PendingAuthorizationsTable",
      {
        partitionKey: {
          name: "auth_id",
          type: AttributeType.STRING,
        },
        timeToLiveAttribute: "ttl",
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy:
          props.stage !== "prod"
            ? RemovalPolicy.DESTROY
            : RemovalPolicy.SNAPSHOT,
      }
    );

    this.usageTable = new Table(this, "PerCycleUsageTable", {
      partitionKey: {
        name: "app_team_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "usage_type",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });

    this.subscriptionsTable = new Table(this, "SubscriptionTable", {
      tableName: "SubscriptionTable",
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "composite_key",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.importRedditPostTable = new Table(this, "ImportRedditPostTable", {
      partitionKey: { name: "app_team_id", type: AttributeType.STRING },
      sortKey: { name: "session_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });

    this.passwordResetTable = new Table(this, "PasswordResetTable", {
      partitionKey: { name: "confirmation_id", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });
  }
}
