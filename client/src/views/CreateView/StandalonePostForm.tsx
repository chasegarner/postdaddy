import {
  Button,
  Container,
  Divider,
  Flex,
  MenuGroup,
  MenuItem,
  MenuList,
  Stack,
  Text,
  Tooltip,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import {
  unstable_useBlocker as useBlocker,
  useNavigate,
} from "react-router-dom";
import { HeadingGroup } from "@/views/UserSettings/HeadingGroup";
import {
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "@/model/standalone";
import * as Yup from "yup";
import { HelpPaths, Paths } from "@/routes";
import { RedditPostValidationRules } from "@/model/validation";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTitleInput } from "./controls/FormTitleInput";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormImageInput } from "./controls/FormImageInput";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import { FormTouchType, useBasePostEditor } from "./hooks";
import DialogBox from "@/components/DialogBox";
import { useBeforeUnload } from "@/hooks/unload";
import { PostingWarnings } from "@/components/PostingWarnings";
import { useActionModal } from "@/components/ActionDialog";
import { useIsDesktop } from "@/hooks/desktop";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "@/query";
import { SplitMenuButton } from "@/components/filter/button/SplitMenuButton";
import { FiCopy, FiPlus } from "react-icons/fi";
import { useDatePreferences } from "@/context/ApplicationStateContext";
import { buildCleanFormState, getInitialDate } from "./shared";
import { Crisp } from "crisp-sdk-web";
import {
  NotificationType,
  showNotification,
} from "@/context/NotificationContext";
import { FormIncludeComment } from "./controls/FormIncludeComment";
import { FormPostAutoDeletion } from "./controls/FormPostAutoDeletion";
import { FormScheduledDateInput } from "./controls/FormScheduledDateInput";
import { FaRegQuestionCircle } from "react-icons/fa";
import { FormRedditPostOptions } from "./controls/FormRedditPostOptions";

type ActionType = "create" | "edit";

const actionTypeToLabel: Record<ActionType, string> = {
  create: "Schedule",
  edit: "Update",
};

interface StandalonePostFormProps<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
  resetInitialValues?: (newInitialValues: CreateStandalonePostState) => void;
  title: string;
  description?: string;
  actionType: ActionType;
  showSecondaryPostingOptions: boolean;
  showCancelButton: boolean;
  showPostType: boolean;
  onSubmit: ({
    state,
    dynamicState,
    validationRules,
    bypassWarnings,
    retry,
  }: {
    state: Yup.InferType<T>;
    dynamicState: {
      subredditDisplayName: string;
    };
    validationRules: RedditPostValidationRules | undefined;
    bypassWarnings: boolean;
    retry: (bypassWarnings: boolean) => Promise<void>;
  }) => Promise<boolean>;
  startTouched: FormTouchType;
}

export function StandalonePostForm<T extends CreateStandalonePostSchema>(
  props: StandalonePostFormProps<T>,
) {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const toast = useToast();
  const [submitting, setSubmitting] = React.useState(false);
  const { timezone } = useDatePreferences();

  const { showModal } = useActionModal();
  const queryClient = useQueryClient();

  const singleDateRow = useBreakpointValue({ base: false, lg: true });

  React.useEffect(() => {
    Crisp.chat.hide();
    return () => Crisp.chat.show();
  }, []);

  const showAccountDisconnectedError = React.useCallback(
    (account: string) => {
      showNotification(
        {
          title: "Account Deauthorized",
          description: `Your Reddit account ${account} is no longer authorized with PostDaddy. Please relink your account in Account Settings to continue posting with ${account}.`,
          hasClose: true,
          type: NotificationType.Error,
          primaryButton: {
            title: "Settings",
            onClick: () => navigate(Paths.ConnectedAccounts),
          },
          secondaryButton: {
            title: "Help",
            onClick: () =>
              window.open(HelpPaths.RedditAccountDeauthorized, "_blank"),
            shouldClose: false,
          },
        },
        toast,
        {
          autoclose: false,
          reference: {
            id: "post-account-not-authorized",
            mode: "update",
          },
        },
      );
    },
    [toast],
  );

  const managed = useBasePostEditor({
    initialValues: props.initialValues,
    formAutoRespondsToValidationRules: true,
    startTouched: props.startTouched,
    onAccountDisconnectionError: showAccountDisconnectedError,
  });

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
    managed.hasAccounts === false ||
    !managed.formik.isValid ||
    !managed.formik.dirty ||
    (managed.subreddit.validationRules === undefined &&
      managed.subreddit.guardrailsOff === false);
  let actionButtonDisabledReason: string | undefined;

  if (managed.hasAccounts === false) {
    actionButtonDisabledReason = "Connect a Reddit account to schedule posts";
  } else if (!managed.formik.isValid && managed.formik.dirty) {
    actionButtonDisabledReason = "Post is incomplete or has errors";
  } else if (!managed.formik.dirty && props.actionType === "edit") {
    actionButtonDisabledReason = "Post has no changes";
  }

  async function submitPostImpl(
    bypassWarnings: boolean,
    retry: (bypassWarnings: boolean) => Promise<void>,
  ) {
    setSubmitting(true);
    const errors = await managed.formik.validateForm();
    if (Object.keys(errors).length > 0) {
      setSubmitting(false);
      return false;
    }
    const success = await props.onSubmit({
      state: managed.formik.values,
      dynamicState: {
        subredditDisplayName: managed.subreddit.displayName,
      },
      validationRules: managed.subreddit.validationRules,
      bypassWarnings,
      retry,
    });
    if (success) {
      queryClient.invalidateQueries([Query.QueueSubredditFilters]);
    }
    setSubmitting(false);
    return success;
  }

  async function submitPost(bypassWarnings: boolean) {
    if (await submitPostImpl(bypassWarnings, submitPost)) {
      navigate(getLastView(), { replace: true });
    }
  }

  async function submitPostAndClearForm(bypassWarnings: boolean) {
    if (await submitPostImpl(bypassWarnings, submitPostAndClearForm)) {
      const cleanState = buildCleanFormState(managed.formik.values, timezone);
      props.resetInitialValues?.(cleanState);
      // Required for the case where the clean state == initial state
      managed.formik.resetForm();
    }
  }

  async function submitPostAndDuplicatePost(bypassWarnings: boolean) {
    if (await submitPostImpl(bypassWarnings, submitPostAndDuplicatePost)) {
      await managed.formik.setValues({
        ...managed.formik.values,
        stagedSubreddit: "",
        subreddit: "",
        day: getInitialDate(null, timezone),
        hour: undefined,
        minute: undefined,
      });
      await managed.formik.setTouched({
        ...managed.formik.touched,
        stagedSubreddit: false,
        subreddit: false,
        day: false,
        hour: false,
        minute: false,
      });
    }
  }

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
            If your post doesn&apos;t meet the requirements for r/{subreddit} at
            the scheduled date, it will fail to post.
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

  const showBypassWarningsModal = (action: () => Promise<void>) => {
    showModal({
      title: "Submit Post?",
      children: (
        <Stack spacing={3}>
          <Text>Your post contains unresolved warnings.</Text>
          <Text>
            PostDaddy recommends reviewing all warnings and making any necessary
            corrections before submission to avoid failed posts or negative
            consequences to your Reddit account.
          </Text>
          <Text>
            You can edit the post to address the warnings or submit the post
            as-is.
          </Text>
        </Stack>
      ),
      action: async (close) => {
        close();
        await action();
      },
      actionButtonText: `${actionLabel} Post`,
      actionButtonProps: { colorScheme: "yellow" },
      cancelButtonText: "Continue Editing",
    });
  };

  const submitPostAction = async () => {
    if (managed.subreddit.guardrailsOff) {
      showGuardrailsOffModal(() => submitPost(false));
    } else if (managed.warnings.count > 0) {
      showBypassWarningsModal(() => submitPost(false));
    } else {
      await submitPost(false);
    }
  };

  const submitPostAndCreateNewAction = async () => {
    if (managed.subreddit.guardrailsOff) {
      showGuardrailsOffModal(() => submitPostAndClearForm(false));
    } else if (managed.warnings.count > 0) {
      showBypassWarningsModal(() => submitPostAndClearForm(false));
    } else {
      await submitPostAndClearForm(false);
    }
  };

  const submitPostAndCreateDuplicateAction = async () => {
    if (managed.subreddit.guardrailsOff) {
      showGuardrailsOffModal(() => submitPostAndDuplicatePost(false));
    } else if (managed.warnings.count > 0) {
      showBypassWarningsModal(() => submitPostAndDuplicatePost(false));
    } else {
      await submitPostAndDuplicatePost(false);
    }
  };

  const commonActionButtonProps = {
    colorScheme:
      managed.subreddit.guardrailsOff || managed.warnings.count > 0
        ? "yellow"
        : "blue",
    isDisabled: actionButtonDisabled,
    isLoading: submitting,
    onClick: submitPostAction,
    width: isDesktop ? undefined : "100%",
  };

  const actionButton = props.showSecondaryPostingOptions ? (
    <SplitMenuButton
      label={`${actionLabel} Post`}
      menuList={
        <MenuList>
          <MenuGroup title="Scheduling Options">
            <MenuItem
              icon={<FiPlus />}
              onClick={submitPostAndCreateNewAction}
            >{`${actionLabel} and Create New`}</MenuItem>
            <MenuItem
              icon={<FiCopy />}
              onClick={submitPostAndCreateDuplicateAction}
            >{`${actionLabel} and Create Duplicate`}</MenuItem>
          </MenuGroup>
        </MenuList>
      }
      placement="top-end"
      {...commonActionButtonProps}
    />
  ) : (
    <Button {...commonActionButtonProps}>{`${actionLabel} Post`}</Button>
  );

  return (
    <Container maxW="5xl" my={8}>
      <DialogBox
        cancelButtonTitle="Keep Editing"
        isOpen={blocker.state === "blocked"}
        okButtonAction={() => blocker.proceed?.()}
        okButtonProps={{ colorScheme: "red" }}
        okButtonTitle={
          props.actionType === "create" ? "Discard Post" : "Discard Changes"
        }
        onClose={() => blocker.reset?.()}
        shouldRemoveClose
        title={
          props.actionType === "create" ? "Cancel Post?" : "Cancel Editing?"
        }
      >
        Are you sure you want to quit editing?{" "}
        {props.actionType === "create"
          ? "This post will not be saved."
          : "Changes to the post will not be saved."}
      </DialogBox>
      <PostingWarnings newPost={props.actionType === "create"} />
      <Stack
        alignItems={isDesktop ? "flex-end" : "center"}
        direction={"row"}
        justifyContent="space-between"
        spacing={isDesktop ? undefined : 3}
      >
        <HeadingGroup description={props.description} title={props.title} />
        <Button
          variant={"outline"}
          leftIcon={<FaRegQuestionCircle />}
          size={isDesktop ? "sm" : "xs"}
          as={"a"}
          href={HelpPaths.RedditPostGuidelines}
          target="_blank"
        >
          Guidelines
        </Button>
      </Stack>
      <Divider mb={6} mt={4} />
      <form onSubmit={managed.formik.handleSubmit}>
        <Stack direction="column" spacing="4">
          <FormRedditAccountSelect
            formik={managed.formik}
            showAddNewAccount
            mode="placeholder"
          />
          <Stack
            direction="column"
            p="4"
            spacing="4"
            backgroundColor="bg-surface"
            borderRadius="lg"
            borderWidth="1px"
          >
            <FormSubredditSelect
              formik={managed.formik}
              subredditError={managed.subreddit.accessError}
              subredditLoading={managed.subreddit.loading}
              mode="placeholder"
            />
            <Divider />
            {props.showPostType && (
              <FormPostTypeRadio
                formik={managed.formik}
                reactive
                validationRules={managed.subreddit.validationRules}
                fullWidth={true}
              />
            )}
            <FormTitleInput
              formik={managed.formik}
              overriddenLength={
                managed.subreddit.validationRules?.title_max_length ?? undefined
              }
              mode="placeholder"
            />
            <Flex display={showIf(managed.formik.values.type, "text")}>
              <FormTextBodyInput
                formik={managed.formik}
                reactive
                validationRules={managed.subreddit.validationRules}
                mode="placeholder"
              />
            </Flex>
            <Flex display={showIf(managed.formik.values.type, "link")}>
              <FormLinkInput formik={managed.formik} mode="placeholder" />
            </Flex>
            <Flex
              direction="column"
              display={showIf(managed.formik.values.type, "media")}
            >
              <FormImageInput
                formik={managed.formik}
                validationRules={managed.subreddit.validationRules}
                selectedFile={managed.media.file}
                setSelectedFile={managed.media.setFile}
                mode="placeholder"
                subredditName={managed.subreddit.displayName}
                accountName={managed.formik.values.account}
                warnings={managed.warnings.fields.file_id}
              />
            </Flex>
            <FormPostFlair
              formik={managed.formik}
              linkFlair={managed.subreddit.linkFlair}
              mode="placeholder"
              subredditName={managed.subreddit.displayName}
            />
            <FormPostTags
              formik={managed.formik}
              reactive
              validationRules={managed.subreddit.validationRules}
              nsfwLocked={managed.media.nsfwLocked}
              mode="placeholder"
              stackProps={{
                px: 1,
                pt: 1,
              }}
            />
            <Divider />
            <FormRedditPostOptions
              formik={managed.formik}
              flexProps={{
                px: 1,
              }}
            />
          </Stack>
          <FormScheduledDateInput
            formik={managed.formik}
            timezone={managed.timezone}
            use24HourTime={managed.use24HourTime}
            singleRow={singleDateRow ?? false}
            subredditName={managed.subreddit.displayName}
            accountName={managed.formik.values.account}
            warnings={managed.warnings.fields.scheduled_date}
          />
          <FormIncludeComment formik={managed.formik} />
          <FormPostAutoDeletion formik={managed.formik} />
          <Stack
            direction={isDesktop ? "row-reverse" : "column"}
            pt={4}
            spacing={4}
          >
            <Tooltip
              isDisabled={!actionButtonDisabled}
              label={actionButtonDisabledReason}
            >
              <span>{actionButton}</span>
            </Tooltip>
            {props.showCancelButton && (
              <Button
                colorScheme="gray"
                isDisabled={submitting}
                onClick={() => navigate(getLastView(), { replace: true })}
                width={isDesktop ? undefined : "100%"}
              >
                Cancel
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
