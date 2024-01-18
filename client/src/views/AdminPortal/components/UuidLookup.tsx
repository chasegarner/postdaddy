import { Button, FormControl, FormLabel, Input, Stack } from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../../UserSettings/HeadingGroup";
import { Card } from "../../../components/Card";
import { useIsDesktop } from "../../../hooks/desktop";
import { adminGetEmailOrEntityId } from "../../../api/admin";

export function UuidLookup() {
  const isDesktop = useIsDesktop();

  const [identifier, setIdentifier] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [response, setResponse] = React.useState<string | undefined>();

  const lookupButtonDisabled = loading || identifier.trim() === "";

  async function lookupEntity() {
    setLoading(true);
    const [success, response] = await adminGetEmailOrEntityId(identifier);
    if (success) {
      setResponse(response.id);
    } else {
      setResponse("not found");
    }
    setLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Look up the email address or entity ID for a user or team."
        size="xs"
        title="Email/Entity Lookup"
      />
      <Card>
        <Stack spacing={4}>
          <Stack spacing={4} direction={isDesktop ? "row" : "column"}>
            <FormControl>
              <Input
                isReadOnly={loading}
                name="identifier"
                onChange={(e) => {
                  setResponse("");
                  setIdentifier(e.target.value);
                }}
                onKeyDown={async (event) => {
                  if (event.key === "Enter" && !lookupButtonDisabled) {
                    await lookupEntity();
                  }
                }}
                placeholder="known email or entity_id"
                value={identifier}
              />
            </FormControl>
            <FormControl>
              <Input
                isReadOnly={true}
                value={response ?? ""}
                onClick={() => {
                  if (response !== undefined) {
                    navigator.clipboard.writeText(response);
                  }
                }}
              />
            </FormControl>
          </Stack>
          <Button
            colorScheme="blue"
            isDisabled={lookupButtonDisabled}
            isLoading={loading}
            loadingText="Sending..."
            onClick={lookupEntity}
          >
            Resolve Email/UUID
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
