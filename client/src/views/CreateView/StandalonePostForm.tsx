import {
  Button,
  Container,
  Divider,
  Flex,
  Stack,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import {
  unstable_useBlocker as useBlocker,
  useNavigate,
} from "react-router-dom";
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { CreateStandalonePostSchema } from "../../model/standalone";
import * as Yup from "yup";
import { Paths } from "../../routes";
import { RedditPostValidationRules } from "../../model/validation";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTitleInput } from "./controls/FormTitleInput";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormImageInput } from "./controls/FormImageInput";
import { FormDateInput } from "./controls/FormDateInput";
import { FormTimeInput } from "./controls/FormTimeInput";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostDeletionOptions } from "./controls/FormPostDeletionOptions";
import { FormAutoCommentInput } from "./controls/FormAutoCommentInput";
import { FormMoreOptions } from "./controls/FormMoreOptions";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import { useApplicationContext } from "../../context/UserInfoContext";
import { useBasePostEditor } from "./hooks";
import DialogBox from "../../components/DialogBox";
import { useBeforeUnload } from "../../hooks/unload";
import { PostingWarnings } from "../../components/PostingWarnings";
import { useActionModal } from "../../components/ActionDialog";
import { useIsDesktop } from "../../hooks/desktop";

type ActionType = "create" | "edit";

const actionTypeToLabel: Record<ActionType, string> = {
  create: "Schedule",
  edit: "Update",
};

interface StandalonePostFormProps<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
  title: string;
  description?: string;
  actionType: ActionType;
  showSecondaryButton: boolean;
  showCancelButton: boolean;
  showPostType: boolean;
  onSubmit: (
    state: Yup.InferType<T>,
    rules: RedditPostValidationRules | undefined,
  ) => Promise<boolean>;
}

export function StandalonePostForm<T extends CreateStandalonePostSchema>(
  props: StandalonePostFormProps<T>,
) {
  const navigate = useNavigate();
  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const [submitting, setSubmitting] = React.useState(false);

  const { showModal } = useActionModal();

  const managed = useBasePostEditor(props.initialValues, true);

  const actionLabel = actionTypeToLabel[props.actionType];

  const isBlocked = managed.formik.dirty && submitting === false;
  const blocker = useBlocker((routerData) => {
    if (
      routerData.currentLocation.pathname ===
        routerData.nextLocation.pathname &&
      routerData.currentLocation.search === routerData.nextLocation.search
    ) {
      return false;
    }
    return isBlocked;
  });
  useBeforeUnload(
    "Are you sure you want to quit editing? This post will not be saved.",
    isBlocked,
  );

  const actionButtonDisabled =
    !managed.formik.isValid ||
    !managed.formik.dirty ||
    (managed.validationRules === undefined && managed.guardrailsOff === false);
  let actionButtonDisabledReason: string | undefined;

  if (!managed.formik.isValid && managed.formik.dirty) {
    actionButtonDisabledReason = "Post is incomplete or has errors";
  } else if (!managed.formik.dirty && props.actionType === "edit") {
    actionButtonDisabledReason = "Post not updated";
  }

  const submitPost = async () => {
    setSubmitting(true);
    const errors = await managed.formik.validateForm();
    if (Object.keys(errors).length > 0) {
      setSubmitting(false);
      return;
    }
    const success = await props.onSubmit(
      managed.formik.values,
      managed.validationRules,
    );
    if (success) {
      navigate(getLastView(), { replace: true });
    }
    setSubmitting(false);
  };

  const showGuardrailsOffModal = (action: () => Promise<void>) => {
    const subreddit = managed.formik.values.subreddit;
    showModal({
      title: "Submit Post?",
      children: (
        <Stack>
          <Text>
            PostDaddy currently cannot validate post rules for r/{subreddit}.
            This may occur if Reddit is down.
          </Text>
          <Text>
            If your post doesn't meet the requirements for r/{subreddit} at the
            scheduled date, it will fail to post.
          </Text>
          <Text>
            To automatically validate the post before its post date, edit the
            post at a later time.
          </Text>
          <Text>Continue?</Text>
        </Stack>
      ),
      action: async (close) => {
        close();
        await action();
      },
      actionButtonText: `${actionLabel} Post`,
      actionButtonProps: { colorScheme: "yellow" },
    });
  };

  const actionButton = (
    <Button
      width={isDesktop ? undefined : "100%"}
      isDisabled={actionButtonDisabled}
      colorScheme={managed.guardrailsOff ? "yellow" : "blue"}
      isLoading={submitting}
      onClick={async () => {
        if (managed.guardrailsOff) {
          showGuardrailsOffModal(submitPost);
        } else {
          await submitPost();
        }
      }}
    >
      {`${actionLabel} Post`}
    </Button>
  );

  const submitPostAndClearForm = async () => {
    setSubmitting(true);
    const errors = await managed.formik.validateForm();
    if (Object.keys(errors).length > 0) {
      setSubmitting(false);
      return;
    }
    const success = await props.onSubmit(
      managed.formik.values,
      managed.validationRules!,
    );
    if (success) {
      managed.formik.resetForm();
    }
    setSubmitting(false);
  };

  const secondaryButton = (
    <Button
      width={isDesktop ? undefined : "100%"}
      isDisabled={actionButtonDisabled}
      colorScheme={"gray"}
      isLoading={submitting}
      onClick={async () => {
        if (managed.guardrailsOff) {
          showGuardrailsOffModal(submitPostAndClearForm);
        } else {
          await submitPostAndClearForm();
        }
      }}
    >
      {`${actionLabel} + Create New`}
    </Button>
  );

  return (
    <Container maxW={"7xl"} my={8}>
      <DialogBox
        title={
          props.actionType === "create" ? "Cancel Post?" : "Cancel Editing?"
        }
        okButtonTitle={
          props.actionType === "create" ? "Discard Post" : "Discard Changes"
        }
        okButtonAction={() => blocker.proceed?.()}
        okButtonProps={{ colorScheme: "red" }}
        cancelButtonTitle="Keep Editing"
        isOpen={blocker.state === "blocked"}
        onClose={() => blocker.reset?.()}
        shouldRemoveClose
      >
        Are you sure you want to quit editing?{" "}
        {props.actionType === "create"
          ? "This post will not be saved."
          : "Changes to the post will not be saved."}
      </DialogBox>
      <PostingWarnings newPost={props.actionType === "create"} />
      <Stack
        alignItems={{ base: "stretch", md: "flex-end" }}
        direction={{ base: "column", md: "row" }}
        justifyContent={"space-between"}
        mb={isDesktop ? undefined : 4}
        spacing={isDesktop ? undefined : 3}
      >
        <HeadingGroup title={props.title} description={props.description} />
        {props.showPostType && (
          <FormPostTypeRadio
            formik={managed.formik}
            validationRules={managed.validationRules}
            reactive={true}
          />
        )}
      </Stack>
      {isDesktop && <Divider mt={4} mb={6}></Divider>}
      <form onSubmit={managed.formik.handleSubmit}>
        <Stack spacing={"4"} direction={"column"}>
          <FormRedditAccountSelect
            formik={managed.formik}
            changeContext={managed.onContextChange}
            subredditLoading={managed.subredditLoading}
            showAddNewAccount={true}
          />
          <FormSubredditSelect
            formik={managed.formik}
            subredditLoading={managed.subredditLoading}
            subredditError={managed.subredditError}
            changeContext={managed.onContextChange}
            lastSubreddit={managed.lastSubreddit}
            clearSubredditError={managed.clearSubredditError}
          />
          <FormTitleInput formik={managed.formik} />
          <Flex display={showIf(managed.formik.values.type, "text")}>
            <FormTextBodyInput
              formik={managed.formik}
              validationRules={managed.validationRules}
              reactive={true}
            />
          </Flex>
          <Flex display={showIf(managed.formik.values.type, "link")}>
            <FormLinkInput formik={managed.formik} />
          </Flex>
          <Flex
            direction={"column"}
            display={showIf(managed.formik.values.type, "media")}
          >
            <FormImageInput formik={managed.formik} />
          </Flex>
          <Stack
            direction={isDesktop ? "row" : "column"}
            spacing={isDesktop ? 8 : 4}
          >
            <FormDateInput
              formik={managed.formik}
              timezone={managed.timezone}
            />
            <FormTimeInput
              formik={managed.formik}
              timezone={managed.timezone}
              use24HourTime={managed.use24HourTime}
              lastSubreddit={managed.lastSubreddit}
            />
          </Stack>
          <Stack
            direction={{ base: "column", md: "row" }}
            spacing={{ base: "4", md: "8" }}
          >
            <FormPostTags
              formik={managed.formik}
              validationRules={managed.validationRules}
              reactive={true}
            />
            <FormPostFlair
              formik={managed.formik}
              linkFlair={managed.linkFlair}
            />
          </Stack>
          <FormMoreOptions formik={managed.formik} />
          {managed.formik.values.addComment && (
            <Flex>
              <FormAutoCommentInput formik={managed.formik} />
            </Flex>
          )}
          {managed.formik.values.postDeletionEnabled && (
            <FormPostDeletionOptions formik={managed.formik} />
          )}
          <Stack
            pt={4}
            spacing={4}
            direction={isDesktop ? "row-reverse" : "column"}
          >
            <Tooltip
              label={actionButtonDisabledReason}
              isDisabled={!actionButtonDisabled}
            >
              <span>{actionButton}</span>
            </Tooltip>
            {props.showSecondaryButton && (
              <Tooltip
                label={actionButtonDisabledReason}
                isDisabled={!actionButtonDisabled}
              >
                <span>{secondaryButton}</span>
              </Tooltip>
            )}
            {props.showCancelButton && (
              <Button
                width={isDesktop ? undefined : "100%"}
                colorScheme={"gray"}
                isDisabled={submitting}
                onClick={() => navigate(getLastView(), { replace: true })}
              >
                {"Cancel"}
              </Button>
            )}
          </Stack>
        </Stack>
      </form>
    </Container>
  );
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}

function getLastView() {
  return localStorage.getItem("schedule-last-view") ?? Paths.ScheduledPosts;
}
