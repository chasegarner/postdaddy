import {
  HStack,
  Icon,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaCog, FaMoon, FaSun } from "react-icons/fa";
import { updateSettings } from "../api/settings";
import { showErrorNotification } from "../context/NotificationContext";
import {
  useApplicationData,
  useReloadApplicationState,
} from "../context/ApplicationStateContext";
import { AllSettings } from "../model/app-context";
import { ManagableDialogProps } from "./ActionDialog";
import { RadioCard, RadioCardGroup } from "./RadioCardGroup";

interface OwnProps {}

type Props = ManagableDialogProps & OwnProps;

const colorModeOptions = [
  {
    title: "System",
    description: "Match your system's color mode.",
    value: "system",
    icon: FaCog,
  },
  {
    title: "Light",
    description: "Always use the light color mode.",
    value: "light",
    icon: FaSun,
  },
  {
    title: "Dark",
    description: "Always use the dark color mode.",
    value: "dark",
    icon: FaMoon,
  },
] as const;

export function SwitchColorModeModal(props: Props) {
  const toast = useToast();

  const settings = useApplicationData().user.settings;
  const reloadApplicationState = useReloadApplicationState();

  const initialMode = settings.color_mode;

  async function updateColorMode(colorMode: AllSettings["color_mode"]) {
    props.onClose();

    if (colorMode === settings.color_mode) {
      return;
    }

    const [success, response] = await updateSettings(
      { color_mode: colorMode },
      reloadApplicationState,
    );

    if (!success) {
      showErrorNotification(toast, "Could not update color mode", response);
    }
  }

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Color Mode</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <RadioCardGroup defaultValue={initialMode} spacing="3">
            {colorModeOptions.map((option) => (
              <RadioCard
                key={option.value}
                onClick={() => updateColorMode(option.value)}
                value={option.value}
              >
                <HStack pl={2} spacing={5}>
                  <Icon as={option.icon} boxSize={6} />
                  <Stack spacing={0}>
                    <Text
                      color="emphasized"
                      fontSize="sm"
                      fontWeight="medium"
                      userSelect="none"
                    >
                      {option.title}
                    </Text>
                    <Text color="muted" fontSize="sm" userSelect="none">
                      {option.description}
                    </Text>
                  </Stack>
                </HStack>
              </RadioCard>
            ))}
          </RadioCardGroup>
        </ModalBody>
        <ModalFooter />
      </ModalContent>
    </Modal>
  );
}
