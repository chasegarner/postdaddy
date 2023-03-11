import {
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import path = require("path");
import { AuthorizerServiceStack } from "./authorizer-service-stack";

interface Props extends StackProps {
  stage: string;
  domainName: string;
  certificate: Certificate;
  hostedZone: IHostedZone;
  authorizerServiceStack: AuthorizerServiceStack;
  userPoolId: string;
  mainApi: HttpApi;
  redditIndexTable: Table;
  redditIndexingQueue: Queue;
  indexBotSecret: ISecret;
  sfwIndexBotSecret: ISecret;
  settingsTable: Table;
}

export class RedditIndexingServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    // TODO: Alarms
    // TODO: Rate-limiting (WAF)

    const apiLambda = new DockerImageFunction(
      this,
      "IndexingServiceApiLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["indexing.api.handler"],
          }
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          INDEX_TABLE_NAME: props.redditIndexTable.tableName,
          EVENT_QUEUE_URL: props.redditIndexingQueue.queueUrl,
          USER_POOL_ID: props.userPoolId,
          INDEX_BOT_SECRET_NAME: props.indexBotSecret.secretName,
          SETTINGS_TABLE_NAME: props.settingsTable.tableName,
        },
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      }
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "IndexingServiceApiLambdaIntegration",
      apiLambda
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
      authorizer: new HttpNoneAuthorizer(),
    });

    props.mainApi.addRoutes({
      path: "/admin/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.PUT],
      authorizer: props.authorizerServiceStack.makeHmacAuthorizer(
        "IndexingApiAdminAuthorizer"
      ),
    });

    props.redditIndexTable.grant(
      apiLambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchGetItem"
    );

    props.redditIndexingQueue.grantSendMessages(apiLambda);

    props.indexBotSecret.grantRead(apiLambda);
    props.sfwIndexBotSecret.grantRead(apiLambda);

    props.settingsTable.grant(apiLambda, "dynamodb:GetItem");

    const indexProfilingGroup = new ProfilingGroup(
      this,
      "IndexingLambdaProfilingGroup",
      {
        profilingGroupName: "IndexingLambda",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      }
    );

    const indexingLambda = new DockerImageFunction(this, "IndexingLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["indexing.listener.handler"],
        }
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        INDEX_TABLE_NAME: props.redditIndexTable.tableName,
        INDEX_BOT_SECRET_NAME: props.indexBotSecret.secretName,
        INDEX_BOT_SFW_SECRET_NAME: props.sfwIndexBotSecret.secretName,
      },
      timeout: Duration.seconds(90),
      reservedConcurrentExecutions: 10,
    });

    indexProfilingGroup.grantPublish(indexingLambda);

    const sqsEventSource = new SqsEventSource(props.redditIndexingQueue, {
      reportBatchItemFailures: true,
      batchSize: 1,
    });
    indexingLambda.addEventSource(sqsEventSource);
    props.redditIndexingQueue.grantConsumeMessages(indexingLambda);
    props.indexBotSecret.grantRead(indexingLambda);
    props.sfwIndexBotSecret.grantRead(indexingLambda);

    props.redditIndexTable.grant(
      indexingLambda,
      "dynamodb:BatchGetItem",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem"
    );
  }
}
