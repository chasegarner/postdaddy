import { Context, SQSBatchResponse, SQSEvent } from "aws-lambda";
import {
  EmailMessageBody,
  EmailPayload,
  Recipient,
  emailBuilders,
} from "./model";
import { SES } from "@aws-sdk/client-ses";

const ses = new SES();
const domainName: string = process.env["DOMAIN_NAME"] ?? "";

export async function handler(
  event: SQSEvent,
  _context: Context,
): Promise<SQSBatchResponse> {
  const failureIds: string[] = [];

  console.info(process.env["DOMAIN_NAME"]);

  console.info(`Received email send event: ${JSON.stringify(event, null, 2)}`);

  const processingPromises = event.Records.map(async (record) => {
    const recordId = record.messageId;

    let emailMessage: EmailPayload;
    try {
      emailMessage = JSON.parse(record.body);
    } catch (e) {
      console.error(
        "Failed to parse messages body to JSON, body: %s",
        record.body,
      );
      failureIds.push(recordId);
      return;
    }

    const succeeded = await processEmailMessage(ses, emailMessage);
    if (!succeeded) {
      console.error("Failed to send email");
      failureIds.push(recordId);
    }
  });

  await Promise.all(processingPromises);

  return generateBatchItemFailures(failureIds);
}

async function processEmailMessage(ses: SES, message: EmailPayload) {
  const emailContents = buildEmail(message.body, message.recipient);

  if (emailContents === undefined) {
    console.error("Could not generate email contents");
    return false;
  }

  console.info("About to send email");

  // TODO: Try/catch
  try {
    const output = await ses.sendEmail({
      Source: `no-reply@${domainName}`,
      Destination: {
        ToAddresses: [message.recipient.email],
      },
      Message: {
        Body: {
          Html: {
            Charset: "UTF-8",
            Data: emailContents.contents,
          },
        },
        Subject: {
          Charset: "UTF-8",
          Data: emailContents.subject,
        },
      },
    });
    console.info(JSON.stringify(output));
  } catch (e) {
    console.info("Error hit");
    console.error(e);
    // TODO: false
    return true;
  }

  console.info("Operation succeeded");

  return true;
}

function buildEmail(body: EmailMessageBody, recipient: Recipient) {
  const builder = emailBuilders[body.type];

  if (builder === undefined) {
    console.log(
      "Couldn't find a email builder for message %s",
      JSON.stringify(body),
    );
    return undefined;
  }

  return builder(domainName, recipient, body);
}

function generateBatchItemFailures(failureIds: string[]): {
  batchItemFailures: { itemIdentifier: string }[];
} {
  return {
    batchItemFailures: failureIds.map((id) => ({ itemIdentifier: id })),
  };
}
