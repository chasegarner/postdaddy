import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Schedule } from "aws-cdk-lib/aws-events";
import { ToolkitCleaner } from "cloudstructs/lib/toolkit-cleaner";
import { Construct } from "constructs";

export class CdkCleanupStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    new ToolkitCleaner(this, "CdkGarbageCollector", {
      retainAssetsNewerThan: Duration.days(30),
      schedule: Schedule.rate(Duration.days(7)),
    });
  }
}
