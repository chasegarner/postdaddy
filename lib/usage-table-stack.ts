import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { AttributeType, Table } from "aws-cdk-lib/aws-dynamodb";
import { Construct } from "constructs";

interface UsageTableStackProps extends StackProps {
  stage: string;
}

export class UsageTableStack extends Stack {
  usageTable: Table;
  constructor(scope: Construct, id: string, props: UsageTableStackProps) {
    super(scope, id, props);

    this.usageTable = new Table(this, "PerCycleUsageTable", {
      tableName: "PerCycleCustomerUsageTable",
      partitionKey: {
        name: "app_team_id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "usage_type",
        type: AttributeType.STRING,
      },
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }
}
