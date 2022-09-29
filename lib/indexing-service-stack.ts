import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { ApiGatewayv2DomainProperties } from "aws-cdk-lib/aws-route53-targets";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import path = require("path");
import { AuthorizerServiceStack } from "./authorizer-service-stack";

interface IndexingServiceStackProps extends StackProps {
  stage: string;
  domainName: string;
  certificate: Certificate;
  hostedZone: IHostedZone;
  authorizerServiceStack: AuthorizerServiceStack;
  userPoolId: string;
}

export class IndexingServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: IndexingServiceStackProps) {
    super(scope, id, props);

    // TODO: Alarms
    // TODO: Rate-limiting (WAF)
    const indexTable = new Table(this, "IndexTable", {
      partitionKey: { name: "id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.SNAPSHOT,
    });

    const indexRequestDLQ = new Queue(this, "IndexRequestDLQ");
    const indexRequestQueue = new Queue(this, "IndexRequestQueue", {
      visibilityTimeout: Duration.minutes(30),
      deadLetterQueue: {
        queue: indexRequestDLQ,
        maxReceiveCount: 3,
      },
    });

    const apiLambda = new DockerImageFunction(
      this,
      "IndexingServiceApiLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["app.indexing_api_handler"],
          }
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          INDEX_TABLE_NAME: indexTable.tableName,
          EVENT_QUEUE_URL: indexRequestQueue.queueUrl,
          USER_POOL_ID: props.userPoolId,
        },
        timeout: Duration.seconds(20),
      }
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "IndexingServiceApiLambdaIntegration",
      apiLambda
    );

    const domainName = new DomainName(this, "IndexingApiDomainName", {
      domainName: `blog.${props.domainName}`,
      certificate: props.certificate,
    });

    const debugOrigins =
      props.stage !== "prod"
        ? ["http://agent.internal:8080", "http://app.agent.internal:8081"]
        : [];
    // const alternateOrigins = props.otherDomainNames.flatMap(
    //   (domainName) => [`https://${domainName}`, `https://app.${domainName}`]
    // )

    const api = new HttpApi(this, "IndexingServiceApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-id",
          "x-as",
          "x-context",
          "x-spoof",
        ],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST],
        allowOrigins: [
          `https://${props.domainName}`,
          `https://app.${props.domainName}`,
          ...debugOrigins,
        ],
        allowCredentials: true,
      },
      defaultIntegration: lambdaIntegration,
      defaultAuthorizer: props.authorizerServiceStack.makeAuthorizer(),
      defaultDomainMapping: {
        domainName,
        mappingKey: "v1",
      },
    });

    api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS],
      authorizer: new HttpNoneAuthorizer(),
    });

    api.addRoutes({
      path: "/public/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET],
      authorizer: new HttpNoneAuthorizer(),
    });

    new ARecord(this, "ApiARecord", {
      target: RecordTarget.fromAlias(
        new ApiGatewayv2DomainProperties(
          domainName.regionalDomainName,
          domainName.regionalHostedZoneId
        )
      ),
      recordName: `blog.${props.domainName}`,
      zone: props.hostedZone,
    });

    indexTable.grant(apiLambda, "dynamodb:Query", "dynamodb:GetItem");

    indexRequestQueue.grantSendMessages(apiLambda);

    const indexingLambda = new DockerImageFunction(this, "IndexingLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.indexing_listener_handler"],
        }
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        INDEX_TABLE_NAME: indexTable.tableName,
      },
      timeout: Duration.minutes(5),
      reservedConcurrentExecutions: 2,
    });

    const sqsEventSource = new SqsEventSource(indexRequestQueue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    indexingLambda.addEventSource(sqsEventSource);
    indexRequestQueue.grantConsumeMessages(indexingLambda);

    indexTable.grant(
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
