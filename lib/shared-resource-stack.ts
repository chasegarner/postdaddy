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
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  alarmTopicArn: string;
}

export class SharedResourceStack extends Stack {
  fireDateIndexName: string;
  socialAccountsTableTokenRotationIndexName: string;

  notificationTopic: ITopic;
  alertTopic: Topic;
  alarmTopic: ITopic;

  postTable: Table;
  redditIndexTable: Table;
  contentFilesystemTable: Table;
  subredditManagementTable: Table;
  socialAccountsTable: Table;
  settingsTable: Table;
  subscriptionsTable: Table;
  pendingAuthorizationsTable: Table;
  usageTrackingTable: Table;
  redditPostImportTable: Table;
  miscAuthTable: Table;
  scheduledEventsTable: Table;
  teamTable: Table;
  usersTable: Table;
  filterTrackerTable: Table;
  thirdPartyUploadTrackerTable: Table;
  operationLockTable: Table;
  churnTable: Table;
  customerAnalyticsTable: Table;

  eventsQueue: Queue;
  eventsDlq: Queue;
  redditIndexingFifoQueue: Queue;
  redditIndexingFifoDlq: Queue;
  cleanupQueue: Queue;
  cleanupDlq: Queue;
  sendEmailQueue: Queue;
  sendEmailDlq: Queue;

  redditApplicationSecret: ISecret;
  lemonsqueezySecret: ISecret;
  ucSecret: ISecret;
  encKeySecret: ISecret;
  crispSecret: ISecret;
  redgifsSecret: ISecret;
  imgvaultSecret: ISecret;
  activeCampaignSecret: ISecret;
  maxmindSecret: ISecret;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    this.postTable = new Table(this, "PostTable", {
      partitionKey: { name: "entity_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      deletionProtection: true,
    });

    this.fireDateIndexName = "FireDateLookupIndex";

    this.postTable.addGlobalSecondaryIndex({
      indexName: this.fireDateIndexName,
      partitionKey: { name: "fire_date", type: AttributeType.STRING },
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.postTable.addGlobalSecondaryIndex({
      indexName: "GroupLookupIndex",
      partitionKey: { name: "entity_id", type: AttributeType.STRING },
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.postTable.addGlobalSecondaryIndex({
      indexName: "CalendarLookupIndex",
      partitionKey: { name: "entity_id", type: AttributeType.STRING },
      sortKey: { name: "calendar_key", type: AttributeType.STRING },
    });

    this.socialAccountsTable = new Table(this, "SocialAccountsTable", {
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      deletionProtection: true,
    });

    this.socialAccountsTableTokenRotationIndexName = "TokenRotationIndex";
    this.socialAccountsTable.addGlobalSecondaryIndex({
      indexName: this.socialAccountsTableTokenRotationIndexName,
      partitionKey: { name: "directive", type: AttributeType.STRING },
      sortKey: { name: "token_expiry_date", type: AttributeType.STRING },
      projectionType: ProjectionType.INCLUDE,
      nonKeyAttributes: [
        "id",
        "sk",
        "token_expiry_date",
        "service",
        "username",
        "directive",
      ],
    });

    this.settingsTable = new Table(this, "SettingsTable", {
      partitionKey: {
        name: "entity_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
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
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
        deletionProtection: true,
      },
    );

    this.usageTrackingTable = new Table(this, "UsageTrackingTable", {
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "usage_type",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.subscriptionsTable = new Table(this, "SubscriptionTable", {
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      deletionProtection: true,
      timeToLiveAttribute: "ttl",
    });

    // TODO: Delete this after prod deployment
    this.subscriptionsTable.addGlobalSecondaryIndex({
      partitionKey: {
        name: "stripe_id",
        type: AttributeType.STRING,
      },
      indexName: "ByStripeId",
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
    });

    this.subscriptionsTable.addGlobalSecondaryIndex({
      // type_id is customer_id or subscription_id depending on the context
      partitionKey: {
        name: "type_id",
        type: AttributeType.STRING,
      },
      indexName: "ByTypeId",
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
    });

    this.redditPostImportTable = new Table(this, "RedditPostImportTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "session_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    // Used for:
    // - Password reset confirmations
    // - Storing unique IDs in use for users and teams
    this.miscAuthTable = new Table(this, "MiscAuthTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.scheduledEventsTable = new Table(this, "ScheduledEventsTable", {
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      deletionProtection: true,
    });

    this.scheduledEventsTable.addGlobalSecondaryIndex({
      indexName: this.fireDateIndexName,
      partitionKey: { name: "next_fire_date", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
    });

    this.scheduledEventsTable.addGlobalSecondaryIndex({
      indexName: "ByLookupKey",
      partitionKey: { name: "principal_id", type: AttributeType.STRING },
      sortKey: { name: "lookup_key", type: AttributeType.STRING },
    });

    this.teamTable = new Table(this, "TeamTable", {
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "sk",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.teamTable.addGlobalSecondaryIndex({
      indexName: "ByUser",
      partitionKey: { name: "sk", type: AttributeType.STRING },
      sortKey: { name: "id", type: AttributeType.STRING },
    });

    this.contentFilesystemTable = new Table(this, "ContentFilesystemTable", {
      partitionKey: { name: "pid", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: "ttl",
      deletionProtection: true,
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

    this.usersTable = new Table(this, "UsersTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.usersTable.addGlobalSecondaryIndex({
      indexName: "ByEmailAddress",
      partitionKey: { name: "email", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
    });

    this.thirdPartyUploadTrackerTable = new Table(
      this,
      "ThirdPartyUploadTrackerTable",
      {
        partitionKey: { name: "pid", type: AttributeType.STRING },
        sortKey: { name: "sk", type: AttributeType.STRING },
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
        deletionProtection: true,
      },
    );

    this.operationLockTable = new Table(this, "OperationLockTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      timeToLiveAttribute: "ttl",
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.notificationTopic = new Topic(this, "NotificationTopic");

    this.alertTopic = new Topic(this, "AlertTopic");

    this.alarmTopic = Topic.fromTopicArn(
      this,
      "AlarmTopic",
      props.alarmTopicArn,
    );

    this.redditApplicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditApplicationKeys",
      "RedditApplicationKeys",
    );

    this.encKeySecret = Secret.fromSecretNameV2(
      this,
      "GenericEncryptionKey",
      "GenericEncryptionKey",
    );

    this.lemonsqueezySecret = Secret.fromSecretNameV2(
      this,
      "LemonsqueezyKeys",
      "LemonsqueezyKeys",
    );

    this.ucSecret = Secret.fromSecretNameV2(
      this,
      "UploadcareKeys",
      "UploadcareKeys",
    );

    this.crispSecret = Secret.fromSecretNameV2(this, "CrispKey", "CrispKey");

    this.redgifsSecret = Secret.fromSecretNameV2(
      this,
      "RedgifsKeys",
      "RedgifsKeys",
    );

    this.imgvaultSecret = Secret.fromSecretNameV2(
      this,
      "ImgvaultKey",
      "ImgvaultKey",
    );

    this.activeCampaignSecret = Secret.fromSecretNameV2(
      this,
      "ActiveCampaignKey",
      "ActiveCampaignKey",
    );

    this.maxmindSecret = Secret.fromSecretNameV2(
      this,
      "MaxmindKey",
      "MaxmindKey",
    );

    this.eventsDlq = new Queue(this, "EventsDLQ");
    this.eventsQueue = new Queue(this, "EventsQueue", {
      visibilityTimeout: Duration.minutes(1),
      deadLetterQueue: {
        queue: this.eventsDlq,
        maxReceiveCount: 3,
      },
    });

    this.cleanupDlq = new Queue(this, "CleanupDlq");
    this.cleanupQueue = new Queue(this, "CleanupQueue", {
      visibilityTimeout: Duration.minutes(20),
      deadLetterQueue: {
        queue: this.cleanupDlq,
        maxReceiveCount: 3,
      },
    });

    this.sendEmailDlq = new Queue(this, "SendEmailDlq");
    this.sendEmailQueue = new Queue(this, "SendEmailQueue", {
      visibilityTimeout: Duration.minutes(1),
      deadLetterQueue: {
        queue: this.sendEmailDlq,
        maxReceiveCount: 3,
      },
    });

    this.redditIndexingFifoDlq = new Queue(this, "RedditIndexingFifoDLQ", {
      fifo: true,
    });
    this.redditIndexingFifoQueue = new Queue(this, "RedditIndexingFifoQueue", {
      visibilityTimeout: Duration.seconds(180),
      deadLetterQueue: {
        queue: this.redditIndexingFifoDlq,
        maxReceiveCount: 3,
      },
      fifo: true,
    });

    this.redditIndexTable = new Table(this, "RedditIndexTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.redditIndexTable.addLocalSecondaryIndex({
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
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
        deletionProtection: true,
      },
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

    this.filterTrackerTable = new Table(this, "FilterTrackerTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    this.filterTrackerTable.addGlobalSecondaryIndex({
      indexName: "Recents",
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "last_touched", type: AttributeType.STRING },
    });

    this.churnTable = new Table(this, "SubscriptionChurnTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      deletionProtection: true,
    });

    this.customerAnalyticsTable = new Table(this, "CustomerAnalyticsTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sk", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      deletionProtection: true,
    });

    this.customerAnalyticsTable.addGlobalSecondaryIndex({
      partitionKey: { name: "sk", type: AttributeType.STRING },
      sortKey: { name: "timestamp", type: AttributeType.STRING },
      indexName: "ByType",
    });

    this.customerAnalyticsTable.addGlobalSecondaryIndex({
      partitionKey: { name: "sk2", type: AttributeType.STRING },
      sortKey: { name: "timestamp", type: AttributeType.STRING },
      indexName: "ByCompoundType",
    });

    // const emailDlq = new Queue(this, "NotificationEmailDLQ");
    // this.emailQueue = new Queue(this, "NotificationEmailQueue", {
    //   visibilityTimeout: Duration.minutes(1 * 6),
    //   deadLetterQueue: {
    //     queue: emailDlq,
    //     maxReceiveCount: 1, // Don't attempt to resend emails
    //   },
    // });
  }
}
