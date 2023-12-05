import { HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import path = require("path");
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface Props extends StackProps {
  stage: StageName;
  domainName: string;
  hostedZone: IHostedZone;
  authorizerServiceStack: AuthorizerServiceStack;
  userPoolId: string;
  userPoolArn: string;
  mainApi: HttpApi;
  redditIndexTable: Table;
  redditIndexingQueue: Queue;
  redditIndexingDlq: Queue;
  settingsTable: Table;
  alarmTopic: ITopic;
  redditSecret: ISecret;
  socialAccountsTable: ITable;
  usersTable: ITable;
  appConfigBucket: IBucket;
}

export class RedditIndexingServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    // TODO (PD-17): Rate-limiting (WAF)

    const apiLambda = new DockerImageFunction(
      this,
      "IndexingServiceApiLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["indexing.api.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          INDEX_TABLE_NAME: props.redditIndexTable.tableName,
          EVENT_QUEUE_URL: props.redditIndexingQueue.queueUrl,
          USER_POOL_ID: props.userPoolId,
          SETTINGS_TABLE_NAME: props.settingsTable.tableName,
          SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
          REDDIT_SECRET_NAME: props.redditSecret.secretName,
          USERS_TABLE_NAME: props.usersTable.tableName,
          APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "IndexingApi",
        },
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      },
    );
    new LogGroup(this, "IndexingServiceApiLambdaLogGroup", {
      logGroupName: `/aws/lambda/${apiLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const latest = apiLambda.addAlias("Live");

    if (props.stage === "prod") {
      const autoScaling = latest.addAutoScaling({
        maxCapacity: 5,
      });

      autoScaling.scaleOnUtilization({
        utilizationTarget: 0.7,
      });
    }

    apiLambda.role?.attachInlinePolicy(
      new Policy(this, "IndexingApiServiceInlinePolicy", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:AdminGetUser"],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: [
              "appconfig:GetConfiguration",
              "appconfig:StartConfigurationSession",
              "appconfig:GetLatestConfiguration",
            ],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["dynamodb:GetItem", "dynamodb:UpdateItem"],
            resources: [props.socialAccountsTable.tableArn],
            effect: Effect.ALLOW,
            conditions: {
              "ForAllValues:StringEquals": {
                "dynamodb:LeadingKeys": ["PostDaddy"],
              },
            },
          }),
        ],
      }),
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "IndexingServiceApiLambdaIntegration",
      props.stage === "prod" ? latest : apiLambda,
    );

    props.mainApi.addRoutes({
      path: "/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET],
    });

    props.mainApi.addRoutes({
      path: "/public/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.PUT],
      authorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "IndexingApiPublicAuthorizer",
      ),
    });

    props.mainApi.addRoutes({
      path: "/admin/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.PUT],
      authorizer: props.authorizerServiceStack.makeHmacAuthorizer(
        "IndexingApiAdminAuthorizer",
      ),
    });

    props.redditIndexTable.grant(
      apiLambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchGetItem",
    );

    props.usersTable.grant(apiLambda, "dynamodb:Query", "dynamodb:GetItem");

    props.redditIndexingQueue.grantSendMessages(apiLambda);
    props.redditSecret.grantRead(apiLambda);

    props.settingsTable.grant(apiLambda, "dynamodb:GetItem");

    props.appConfigBucket.grantRead(apiLambda);

    const indexProfilingGroup = new ProfilingGroup(
      this,
      "IndexingLambdaProfilingGroup",
      {
        profilingGroupName: "IndexingLambda",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      },
    );

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "IndexingApiErrorsAlarm", {
      metric: apiLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The indexing API is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "IndexingApiThrottlingAlarm", {
      metric: apiLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The indexing API is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const indexingLambda = new DockerImageFunction(this, "IndexingLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["indexing.listener.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        INDEX_TABLE_NAME: props.redditIndexTable.tableName,
        REDDIT_SECRET_NAME: props.redditSecret.secretName,
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "IndexingService",
      },
      timeout: Duration.seconds(90),
      reservedConcurrentExecutions: 10,
    });
    new LogGroup(this, "IndexingLambdaLogGroup", {
      logGroupName: `/aws/lambda/${indexingLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    indexProfilingGroup.grantPublish(indexingLambda);

    indexingLambda.role?.attachInlinePolicy(
      new Policy(this, "IndexingLambdaInlinePolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "dynamodb:Query",
              "dynamodb:GetItem",
              "dynamodb:UpdateItem",
            ],
            resources: [props.socialAccountsTable.tableArn],
            effect: Effect.ALLOW,
            conditions: {
              "ForAllValues:StringEquals": {
                "dynamodb:LeadingKeys": ["PostDaddy"],
              },
            },
          }),
        ],
      }),
    );

    const sqsEventSource = new SqsEventSource(props.redditIndexingQueue, {
      reportBatchItemFailures: true,
      batchSize: 1,
    });
    indexingLambda.addEventSource(sqsEventSource);
    props.redditIndexingQueue.grantConsumeMessages(indexingLambda);
    props.redditSecret.grantRead(indexingLambda);

    props.redditIndexTable.grant(
      indexingLambda,
      "dynamodb:BatchGetItem",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    new Alarm(this, "IndexingServiceErrorAlarm", {
      metric: indexingLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Reddit indexing service is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "IndexingServiceThrottleAlarm", {
      metric: indexingLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Post Submitter is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "IndexingServiceDlqAlarm", {
      metric: props.redditIndexingDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Indexing Service has jobs in the DLQ.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
