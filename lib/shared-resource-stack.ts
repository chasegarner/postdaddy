import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  AttributeType,
  BillingMode,
  ProjectionType,
  StreamViewType,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
import { ISecret, Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

interface Props extends StackProps {
  stage: string;
  alarmTopicArn: string;
}

export class SharedResourceStack extends Stack {
  fireDateIndexName: string;

  standardAlertSnsTopic: Topic;
  alarmTopic: ITopic;

  postTable: Table;
  indexTable: Table;
  contentFilesystemTable: Table;
  subredditManagementTable: Table;
  redditAccountsTable: Table;
  settingsTable: Table;
  subscriptionsTable: Table;
  pendingAuthorizationsTable: Table;
  usageTable: Table;
  importRedditPostTable: Table;
  miscAuthTable: Table;
  autoResponderTable: Table;
  scheduledEventsTable: Table;
  teamTable: Table;

  eventQueue: Queue;
  eventDlq: Queue;
  indexingQueue: Queue;
  indexingDlq: Queue;

  redditApplicationSecret: ISecret;
  stripeSecret: ISecret;
  indexBotSecret: ISecret;
  sfwIndexBotSecret: ISecret;
  ucSecret: ISecret;
  encKeySecret: ISecret;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    // TODO: Before going into production, some backup and replication options should be specified.
    this.postTable = new Table(this, "PostTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.fireDateIndexName = "FireDateLookupIndex";

    this.postTable.addGlobalSecondaryIndex({
      indexName: this.fireDateIndexName,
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

    this.redditAccountsTable = new Table(this, "RedditAccountsTable", {
      partitionKey: {
        name: "principal_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sort_key",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.settingsTable = new Table(this, "SettingsTable", {
      partitionKey: {
        name: "principal_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sort_key",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });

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
        name: "principal_id",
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

    this.subscriptionsTable.addGlobalSecondaryIndex({
      partitionKey: {
        name: "stripe_id",
        type: AttributeType.STRING,
      },
      indexName: "ByStripeId",
      sortKey: {
        name: "composite_key",
        type: AttributeType.STRING,
      },
    });

    this.importRedditPostTable = new Table(this, "ImportRedditPostTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "session_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });

    // Used for:
    // - Password reset confirmations
    // - Storing unique IDs in use for users and teams
    this.miscAuthTable = new Table(this, "MiscAuthTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
    });

    this.autoResponderTable = new Table(this, "AutoResponderTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.scheduledEventsTable = new Table(this, "ScheduledEventsTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.scheduledEventsTable.addGlobalSecondaryIndex({
      indexName: this.fireDateIndexName,
      partitionKey: { name: "next_fire_date", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
    });

    this.teamTable = new Table(this, "TeamTable", {
      partitionKey: {
        name: "team_context_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sort_key",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      // stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.teamTable.addGlobalSecondaryIndex({
      indexName: "ByUser",
      partitionKey: { name: "sort_key", type: AttributeType.STRING },
      sortKey: { name: "team_context_id", type: AttributeType.STRING },
    });

    this.contentFilesystemTable = new Table(this, "ContentFilesystemTable", {
      partitionKey: { name: "pid", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.SNAPSHOT,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: "ttl",
    });

    // TODO: Restore this before prod, if comment size is unlimited
    // "comment" is the only field that shouldn't be projected
    // const filesystemTableProjectedAttributes = [
    //   "pid",
    //   "sk",
    //   "sk2",
    //   "upload_date",
    //   "last_modified",
    //   "filename",
    //   "type",
    //   "nsfw",
    //   "transforms",
    //   "last_posted",
    //   "tags",
    //   "times_posted",
    //   "size",
    //   "resolution",
    //   "uploaded_by",
    // ];

    this.contentFilesystemTable.addGlobalSecondaryIndex({
      indexName: "ByFilename",
      partitionKey: { name: "pid", type: AttributeType.STRING },
      sortKey: { name: "sk2", type: AttributeType.STRING },
      // projectionType: ProjectionType.INCLUDE,
      // nonKeyAttributes: filesystemTableProjectedAttributes,
    });

    this.contentFilesystemTable.addGlobalSecondaryIndex({
      indexName: "ByUploadDate",
      partitionKey: { name: "pid", type: AttributeType.STRING },
      sortKey: { name: "upload_date", type: AttributeType.STRING },
      // projectionType: ProjectionType.INCLUDE,
      // nonKeyAttributes: filesystemTableProjectedAttributes,
    });

    // TODO: This has been axed right now because it doesn't provide as much value as the others.
    // Decide its fate.
    // this.contentFilesystemTable.addGlobalSecondaryIndex({
    //   indexName: "ByLastModifiedDate",
    //   partitionKey: {name: "pid", type: AttributeType.STRING},
    //   sortKey: {name: "last_modified", type: AttributeType.STRING},
    //   projectionType: ProjectionType.INCLUDE,
    //   nonKeyAttributes: filesystemTableProjectedAttributes,
    // })

    this.contentFilesystemTable.addGlobalSecondaryIndex({
      indexName: "ByLastPostedDate",
      partitionKey: { name: "pid", type: AttributeType.STRING },
      sortKey: { name: "last_posted", type: AttributeType.STRING },
      // projectionType: ProjectionType.INCLUDE,
      // nonKeyAttributes: filesystemTableProjectedAttributes,
    });

    this.standardAlertSnsTopic = new Topic(this, "StandardAlertTopic", {
      displayName: "UserSignupAlertTopic",
    });

    this.alarmTopic = Topic.fromTopicArn(
      this,
      "AlarmTopic",
      props.alarmTopicArn
    );

    this.redditApplicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditApplicationKeys",
      "RedditApplicationKeys"
    );

    this.encKeySecret = Secret.fromSecretNameV2(
      this,
      "GenericEncryptionKey",
      "GenericEncryptionKey"
    );

    this.stripeSecret = Secret.fromSecretNameV2(
      this,
      "StripeKeys",
      "StripeKeys"
    );

    this.indexBotSecret = Secret.fromSecretNameV2(
      this,
      "RedditIndexingUserNSFW",
      "RedditIndexingUser_NSFW"
    );

    this.sfwIndexBotSecret = Secret.fromSecretNameV2(
      this,
      "RedditIndexingUserSFW",
      "RedditIndexingUser_SFW"
    );

    this.ucSecret = Secret.fromSecretNameV2(
      this,
      "UploadcareKeys",
      "UploadcareKeys"
    );

    this.eventDlq = new Queue(this, "EventsDLQ");
    this.eventQueue = new Queue(this, "EventsQueue", {
      // Should be six times the timeout of the processing lambda according to AWS documentation
      // This is high. However, there are so many event types, there's no guarantee that they're all idempotent, so
      // will leave this as-is for now.
      visibilityTimeout: Duration.seconds(20 * 6),
      deadLetterQueue: {
        queue: this.eventDlq,
        maxReceiveCount: 3,
      },
    });

    this.indexingDlq = new Queue(this, "IndexRequestDLQ");
    this.indexingQueue = new Queue(this, "IndexRequestQueue", {
      visibilityTimeout: Duration.seconds(120),
      deadLetterQueue: {
        queue: this.indexingDlq,
        maxReceiveCount: 3,
      },
    });

    this.indexTable = new Table(this, "IndexTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.SNAPSHOT,
    });

    this.indexTable.addLocalSecondaryIndex({
      indexName: "Secondary",
      sortKey: {
        name: "sk2",
        type: AttributeType.STRING,
      },
    });

    this.subredditManagementTable = new Table(
      this,
      "SubredditManagementTable",
      {
        partitionKey: { name: "id", type: AttributeType.STRING },
        sortKey: { name: "sk", type: AttributeType.STRING },
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy: RemovalPolicy.SNAPSHOT,
      }
    );

    this.subredditManagementTable.addGlobalSecondaryIndex({
      indexName: "FilterLookups",
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
      projectionType: ProjectionType.INCLUDE,
      nonKeyAttributes: [
        "name",
        "scheduled_count",
        "completed_count",
        "draft_count",
        "attention_count",
      ],
    });
  }
}
