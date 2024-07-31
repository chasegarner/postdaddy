import {
  Button,
  Container,
  Divider,
  Flex,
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
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { BaseCampaignPostState } from "../../model/standalone";
import * as Yup from "yup";
import { HelpPaths, Paths } from "../../routes";
import { RedditPostValidationRules } from "../../model/validation";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormTitleInput } from "./controls/FormTitleInput";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormImageInput } from "./controls/FormImageInput";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import {
  FormTouchType,
  useBaseCampaignEditor,
  useBasePostEditor,
} from "./hooks";
import DialogBox from "../../components/DialogBox";
import { useBeforeUnload } from "../../hooks/unload";
import { PostingWarnings } from "../../components/PostingWarnings";
import { useActionModal } from "../../components/ActionDialog";
import { useIsDesktop } from "../../hooks/desktop";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "../../query";
import { Crisp } from "crisp-sdk-web";
import {
  NotificationType,
  showNotification,
} from "../../context/NotificationContext";
import { FormIncludeComment } from "./controls/FormIncludeComment";
import { FormPostAutoDeletion } from "./controls/FormPostAutoDeletion";
import { FormScheduledDateInput } from "./controls/FormScheduledDateInput";
import { FaRegQuestionCircle } from "react-icons/fa";
import { FormRedditPostOptions } from "./controls/FormRedditPostOptions";
import { useCampaignContext } from "./components/CampaignContext";
import { CampaignPost } from "./components/CampaignPost";
import { FormNsfwTag } from "./controls/FormNsfwTag";

// type Props<T extends CreateStandalonePostSchema> = {
//   // onSubmit: ({
//   //   state,
//   //   dynamicState,
//   //   validationRules,
//   //   bypassWarnings,
//   //   retry,
//   // }: {
//   //   state: Yup.InferType<T>;
//   //   dynamicState: {
//   //     subredditDisplayName: string;
//   //   };
//   //   validationRules: RedditPostValidationRules | undefined;
//   //   bypassWarnings: boolean;
//   //   retry: (bypassWarnings: boolean) => Promise<void>;
//   // }) => Promise<boolean>;
// };

export function CampaignPostForm() {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const toast = useToast();
  const [submitting, setSubmitting] = React.useState(false);

  const { posts, createPost, getPostKeys, areAllPostsValid } =
    useCampaignContext();

  const { showModal } = useActionModal();
  const queryClient = useQueryClient();

  const singleDateRow = useBreakpointValue({ base: false, lg: true });
  const [baseCampaignState, setBaseCampaignState] =
    React.useState<BaseCampaignPostState>(getEmptyBaseCampaignState());

  // const [posts, setPosts] =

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

  const managed = useBaseCampaignEditor({
    initialValues: baseCampaignState,
    onAccountDisconnectionError: showAccountDisconnectedError,
  });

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
    "Are you sure you want to quit editing? These posts will not be saved",
    isBlocked,
  );

  const actionButtonDisabled =
    managed.hasAccounts === false ||
    !managed.formik.isValid ||
    !managed.formik.dirty;
  let actionButtonDisabledReason: string | undefined;

  if (managed.hasAccounts === false) {
    actionButtonDisabledReason = "Connect a Reddit account to schedule posts";
  } else if (!managed.formik.isValid && managed.formik.dirty) {
    actionButtonDisabledReason = "Post is incomplete or has errors";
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
    // const success = await props.onSubmit({
    //   state: managed.formik.values,
    //   dynamicState: {
    //     subredditDisplayName: managed.subredditDisplayName,
    //   },
    //   validationRules: managed.validationRules,
    //   bypassWarnings,
    //   retry,
    // });
    // if (success) {
    //   queryClient.invalidateQueries([Query.QueueSubredditFilters]);
    // }
    setSubmitting(false);
    return true;
  }

  async function submitPost(bypassWarnings: boolean) {
    if (await submitPostImpl(bypassWarnings, submitPost)) {
      navigate(getLastView(), { replace: true });
    }
  }

  const submitPostAction = async () => {
    await submitPost(false);
  };

  const commonActionButtonProps = {
    colorScheme: "blue",
    isDisabled: actionButtonDisabled,
    isLoading: submitting,
    onClick: submitPostAction,
    width: isDesktop ? undefined : "100%",
  };

  const actionButton = (
    <Button {...commonActionButtonProps}>{"Schedule Posts"}</Button>
  );

  return (
    <Container maxW="5xl" my={8}>
      <DialogBox
        cancelButtonTitle="Keep Editing"
        isOpen={blocker.state === "blocked"}
        okButtonAction={() => blocker.proceed?.()}
        okButtonProps={{ colorScheme: "red" }}
        okButtonTitle="Discard Posts"
        onClose={() => blocker.reset?.()}
        shouldRemoveClose
        title="Cancel Posts?"
      >
        Are you sure you want to quit editing? These posts will not be saved.
      </DialogBox>
      <PostingWarnings newPost={true} />
      <Stack
        alignItems={isDesktop ? "flex-end" : "center"}
        direction={"row"}
        justifyContent="space-between"
        spacing={isDesktop ? undefined : 3}
      >
        <HeadingGroup title="Create Campaign" />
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
            <FormPostTypeRadio
              formik={managed.formik}
              reactive
              validationRules={undefined}
              fullWidth={true}
            />
            <Flex display={showIf(managed.formik.values.type, "text")}>
              <FormTextBodyInput
                formik={managed.formik}
                validationRules={undefined}
                mode="placeholder"
                reactive={false}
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
                validationRules={undefined}
                selectedFile={managed.media.file}
                setSelectedFile={managed.media.setFile}
                mode="placeholder"
              />
            </Flex>
            <FormNsfwTag
              formik={managed.formik}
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
          {getPostKeys().map((id, index) => (
            <CampaignPost
              parentValues={managed.formik.values}
              timezone={managed.timezone}
              id={id}
              key={id}
              closable={index !== 0}
            />
          ))}
          <Button onClick={() => createPost()}>Create Post</Button>
          {/*<FormScheduledDateInput
            formik={managed.formik}
            lastSubreddit={managed.lastSubreddit}
            timezone={managed.timezone}
            use24HourTime={managed.use24HourTime}
            singleRow={singleDateRow ?? false}
          />
          <FormIncludeComment formik={managed.formik} />
          <FormPostAutoDeletion formik={managed.formik} /> */}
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

function getInitialState() {}

function getEmptyBaseCampaignState() {
  const initialState: BaseCampaignPostState = {
    type: "link",
    link: "",
    fileId: "",
    nsfw: false,
    repliesToInbox: false,
    account: "",
    text: "",
  };
  return initialState;
}
