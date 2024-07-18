import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Architecture, Runtime, Tracing } from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import { StageName } from "./types";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { ITopic } from "aws-cdk-lib/aws-sns";

interface Props extends StackProps {
  sendEmailQueue: Queue;
  sendEmailDlq: Queue;
  stage: StageName;
  alarmTopic: ITopic;
  domainName: string;
}

export class EmailSenderServiceStack extends Stack {
  logGroup: LogGroup;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const lambda = new NodejsFunction(this, "EmailSenderService", {
      entry: "js_services/email/sender.ts",
      handler: "handler",
      depsLockFilePath: "js_services/package-lock.json",
      memorySize: 1024,
      architecture: Architecture.ARM_64,
      environment: {
        DOMAIN_NAME: props.domainName,
        STAGE: props.stage,
      },
      timeout: Duration.seconds(30),
      logFormat: "JSON",
      tracing: Tracing.ACTIVE,
      runtime: Runtime.NODEJS_LATEST,
      bundling: {
        forceDockerBundling: true,
        tsconfig: "js_services/tsconfig.json",
        // References:
        // - https://github.com/aws/aws-cdk/issues/14823
        // - https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_lambda_nodejs-readme.html#externals
        commandHooks: {
          beforeBundling(inputDir: string, _outputDir: string) {
            return [`cd ${inputDir}`, "pnpm install"];
          },
          beforeInstall() {
            return [];
          },
          afterBundling() {
            return [];
          },
        },
      },
    });
    this.logGroup = new LogGroup(this, "EmailSenderServiceLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    lambda.role?.attachInlinePolicy(
      new Policy(this, "EmailSenderServicePolicy", {
        statements: [
          new PolicyStatement({
            actions: ["ses:SendEmail"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    const sqsEventSource = new SqsEventSource(props.sendEmailQueue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    lambda.addEventSource(sqsEventSource);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "EmailSenderServiceErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The EmailSenderService failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "EmailSenderServiceThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The EmailSenderService is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    new Alarm(this, "EmailSenderServiceFailureDlqAlarm", {
      metric: props.sendEmailDlq.metricApproximateNumberOfMessagesVisible({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Email send failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
