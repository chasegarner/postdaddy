import { HttpApi, HttpMethod } from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";

interface FeedbackServiceStackProps extends StackProps {
  api: HttpApi;
  userPoolArn: string;
  stage: string;
  highPriorityAlertTopic: ITopic;
  userPoolId: string;
}

export class FeedbackServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: FeedbackServiceStackProps) {
    super(scope, id, props);

    const secret = Secret.fromSecretNameV2(
      this,
      "TelegramSecret",
      "TelegramFeedbackKey"
    );

    const alarmAction = new SnsAction(props.highPriorityAlertTopic);

    const feedbackLambda = new DockerImageFunction(this, "FeedbackLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["api.feedback.app.handler"],
        }
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        TELEGRAM_SECRET_NAME: secret.secretName,
        USER_POOL_ID: props.userPoolId,
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });
    new LogGroup(this, "FeedbackLambdaLogGroup", {
      logGroupName: `/aws/lambda/${feedbackLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    feedbackLambda.role?.attachInlinePolicy(
      new Policy(this, "ReadUserPoolPolicyForFeedback", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:GetUser"],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    secret.grantRead(feedbackLambda);

    const feedbackLambdaIntegration = new HttpLambdaIntegration(
      "RPSFeedbackLambdaApiIntegration",
      feedbackLambda
    );

    props.api.addRoutes({
      path: "/support/{proxy+}",
      integration: feedbackLambdaIntegration,
      methods: [HttpMethod.POST],
    });

    // TODO: Add a high latency alarm

    new Alarm(this, "FeedbackBotErrorAlarm", {
      metric: feedbackLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Feedback Bot failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "FeedbackBotThrottleAlarm", {
      metric: feedbackLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Feedback Bot is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
