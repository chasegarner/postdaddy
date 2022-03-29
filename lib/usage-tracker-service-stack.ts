import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { AttributeType, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import * as path from "path";

interface UsageTrackerServiceStackProps extends StackProps {
  stage: string;
}

export class UsageTrackerServiceStack extends Stack {
  usageTable: Table;
  constructor(
    scope: Construct,
    id: string,
    props: UsageTrackerServiceStackProps
  ) {
    super(scope, id, props);

    this.usageTable = new Table(this, "PerCycleUsageTable", {
      tableName: "PerCycleUsageTable",
      partitionKey: {
        name: "app_team_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "usage_type",
        type: AttributeType.STRING,
      },
    });

    const lambda = new DockerImageFunction(this, "UsageTrackerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.usage_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        USAGE_TABLE_NAME: this.usageTable.tableName,
      },
      timeout: Duration.seconds(20),
    });

    this.usageTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query"
    );
  }
}
