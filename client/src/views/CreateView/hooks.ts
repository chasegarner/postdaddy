import React from "react";
import "react-day-picker/dist/style.css";
import { useFormik } from "formik";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import {
  createStandalonePostSchema,
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "../../model/standalone";
import * as Yup from "yup";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "../../model/validation";
import {
  getSubredditLinkFlair,
  getSubredditRules,
  LinkFlair,
} from "../../api/subreddits";
import {
  NotificationType,
  generateNotification,
} from "../../context/NotificationContext";
import { useToast } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { HelpPaths, Paths } from "../../routes";
import { ContentFile, getContentFile } from "../../api/content";

interface ManagedEditorState<T extends CreateStandalonePostSchema> {
  formik: ReturnType<typeof useFormik<Yup.InferType<T>>>;
  onContextChange: (
    account: string,
    subreddit: string,
    formikInstance: ReturnType<typeof useFormik<Yup.InferType<T>>>,
  ) => void;
  subredditLoading: boolean;
  validationRules: RedditPostValidationRules | undefined;
  timezone: string | undefined;
  subredditError: SubredditAccessError | undefined;
  clearSubredditError: () => void;
  lastSubreddit: string | undefined;
  use24HourTime: boolean;
  linkFlair: LinkFlair[] | "error" | undefined;
  guardrailsOff: boolean;
  hasAccounts: boolean;
  selectedFile: ContentFile | "loading" | "unknown" | undefined;
  setSelectedFile: (
    file: ContentFile | "loading" | "unknown" | undefined,
  ) => void;
  nsfwLocked: boolean;
}

export type FormTouchType = "none" | "all" | "non-default";

export function useBasePostEditor<T extends CreateStandalonePostSchema>(
  initialValues: Yup.InferType<T>,
  formAutoRespondsToValidationRules: boolean,
  startTouched?: FormTouchType,
) {
  const toast = useToast();
  const navigate = useNavigate();

  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [selectedFile, setSelectedFile] = React.useState<
    ContentFile | "loading" | "unknown" | undefined
  >();
  const [linkFlair, setLinkFlair] = React.useState<
    LinkFlair[] | "error" | undefined
  >();
  const [nsfwLocked, setNsfwLocked] = React.useState(false);
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);
  const [lastSubreddit, setLastSubreddit] = React.useState<
    string | undefined
  >();
  const [guardrailsOff, setGuardrailsOff] = React.useState(false);

  const { timezone, use24HourTime } = useDatePreferences();

  const knownAccounts = useApplicationContext().context.reddit.accounts;
  const knownAccountNames = knownAccounts.map((account) => account.username);

  const schema = React.useMemo(
    () =>
      createStandalonePostSchema(
        knownAccountNames,
        timezone,
        validationRules,
        linkFlair === "error" ? undefined : linkFlair,
      ),
    [validationRules, timezone],
  );

  async function revalidateForm() {
    await formik.validateForm();
  }

  React.useEffect(() => {
    revalidateForm();
  }, [validationRules]);

  const loadFile = async (fileId: string) => {
    const [success, response] = await getContentFile(fileId);

    if (success) {
      setSelectedFile(response.file);
    } else {
      setSelectedFile("unknown");
    }
  };

  React.useEffect(() => {
    const selectedFileId = formik.values.fileId;
    if (selectedFileId !== undefined && selectedFileId.trim() !== "") {
      loadFile(selectedFileId);
    }
  }, []);

  function performAdditonalValidation(values: CreateStandalonePostState) {
    if (values.account.trim() !== "") {
      const matchingAccount = knownAccounts.find(
        (searchAccount) =>
          searchAccount.username.toLowerCase() === values.account.toLowerCase(),
      );
      if (matchingAccount !== undefined) {
        if (matchingAccount.linked === false) {
          return {
            account: "Account must be reauthorized to schedule a post.",
          };
        }
      }
    }
    return;
  }

  const formik = useFormik({
    initialValues,
    validationSchema: schema,
    validate: performAdditonalValidation,
    onSubmit: async (values) => {},
    validateOnMount: true,
    // TODO: This is not sufficiently complex enough for creating a post from a duplicate
    initialTouched:
      startTouched === "all"
        ? markAllAsTouched(schema.fields)
        : startTouched === "non-default"
        ? markNonDefaultsAsTouched(initialValues)
        : {},
    enableReinitialize: true,
  });

  async function onContextChange(
    account: string,
    subreddit: string,
    formikInstance: typeof formik,
  ) {
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setGuardrailsOff(false);
      setValidationRules(undefined);
      setLastSubreddit(undefined);
      setLinkFlair(undefined);
      return;
    }

    if (knownAccountNames.length < 1) {
      return;
    }

    // If the account is set to a recently disconnected account, set the account string to empty to use
    // another account's credentials to verify post parameters.
    const isAccountConnected = knownAccountNames.find(
      (knownAccount) => knownAccount.toLowerCase() === account.toLowerCase(),
    );
    if (!isAccountConnected) {
      account = "";
    }

    setSubredditLoading(true);

    const subredditRulesCall = getSubredditRules(subreddit, account);
    const subredditFlairCall = getSubredditLinkFlair(account, subreddit);

    const [rulesData, flairData] = await Promise.all([
      subredditRulesCall,
      subredditFlairCall,
    ]);

    const [rulesSuccess, rulesResponse, rulesCode] = rulesData;
    const [flairSuccess, flairResponse, flairCode] = flairData;

    // TODO: Have an option to manually switch off guard rails.

    if (flairSuccess) {
      setLinkFlair(flairResponse.flair);
    } else {
      setLinkFlair("error");
    }

    setLastSubreddit(subreddit);
    setSubredditLoading(false);

    if (rulesSuccess) {
      if (rulesResponse.available) {
        setValidationRules(rulesResponse.rules);
        setGuardrailsOff(false);
        setSubredditError(undefined);
        if (formAutoRespondsToValidationRules) {
          updateFormWithNewRules(
            rulesResponse.rules,
            rulesResponse.display_name ?? subreddit,
            formikInstance,
            toast,
          );
        }
      } else {
        setValidationRules(undefined);
        setGuardrailsOff(
          rulesResponse.code === "reddit_error" ||
            rulesResponse.code === "other",
        );
        setSubredditError(rulesResponse.code);
      }
    } else {
      setValidationRules(undefined);
      if (rulesCode !== 403 && flairCode !== 403) {
        setGuardrailsOff(true);
      }
      setSubredditError(undefined);
    }

    // TODO: Have a more information button that links to the knowledge base explaining the error.
    if (
      !rulesSuccess ||
      (!rulesResponse.available &&
        (rulesResponse.code === "reddit_error" ||
          rulesResponse.code === "other"))
    ) {
      if (rulesCode === 403 || flairCode === 403) {
        // TODO: Replace this with a modal window to make room for more explanation
        generateNotification(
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
                window.open(HelpPaths.DisconnectedAccount, "_blank"),
              shouldClose: false,
            },
          },
          toast,
          false,
        );
      } else {
        generateNotification(
          {
            title: "Validation Temporarily Unavailable",
            description: `PostDaddy cannot validate your post against the rules for r/${subreddit}. This may occur if Reddit is down. Before scheduling your post, manually verify that its contents meet the requirements for r/${subreddit}, or try again later.`,
            hasClose: true,
            type: NotificationType.Warning,
          },
          toast,
          false,
        );
      }
    }
  }

  React.useEffect(() => {
    onContextChange(initialValues.account, initialValues.subreddit, formik);
  }, []);

  // Locks the NSFW option if media is classified as NSFW
  React.useEffect(() => {
    if (
      formik.values.type === "media" &&
      selectedFile !== "loading" &&
      selectedFile !== "unknown" &&
      selectedFile !== undefined
    ) {
      if (selectedFile.classification !== "sfw") {
        setNsfwLocked(true);
        formik.setFieldValue("nsfw", true);
      } else {
        setNsfwLocked(false);
        formik.setFieldValue("nsfw", false);
      }
    } else {
      setNsfwLocked(false);
    }
  }, [formik.values.type, selectedFile]);

  const state: ManagedEditorState<T> = {
    formik,
    onContextChange,
    subredditLoading,
    validationRules,
    timezone,
    subredditError,
    clearSubredditError: () => setSubredditError(undefined),
    lastSubreddit,
    use24HourTime,
    linkFlair,
    guardrailsOff,
    hasAccounts: knownAccountNames.length > 0,
    selectedFile,
    setSelectedFile,
    nsfwLocked,
  };

  return state;
}

function updateFormWithNewRules(
  newRules: RedditPostValidationRules,
  subredditDisplayName: string,
  formik: any,
  toast: ReturnType<typeof useToast>,
) {
  if (!newRules.original_content_enabled) {
    formik.setFieldValue("originalContent", false);
  }
  if (newRules.original_content_required) {
    formik.setFieldValue("originalContent", true);
  }
  if (!newRules.spoilers_enabled) {
    formik.setFieldValue("spoilers", false);
  }
  if (!newRules.links_enabled && formik.values.type !== "text") {
    generateNotification(
      {
        title: "Post Type Changed",
        description: `The post type was changed because "r/${subredditDisplayName}" only supports text posts.`,
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast,
    );
    formik.setFieldValue("type", "text");
  } else if (!newRules.text_enabled && formik.values.type === "text") {
    generateNotification(
      {
        title: "Post Type Changed",
        description: `The post type was changed because "r/${subredditDisplayName}" does not support text posts.`,
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast,
    );
    formik.setFieldValue("type", "link");
  }
}

function markAllAsTouched(obj: object) {
  const touched: any = {};
  for (const k in obj) {
    if (Object.hasOwn(obj, k)) {
      touched[k] = true;
    }
  }
  return touched;
}

function markNonDefaultsAsTouched(
  initialState: CreateStandalonePostState,
): Record<keyof CreateStandalonePostState, boolean> {
  return {
    type: true,
    title: initialState.title !== "",
    link: initialState.link !== undefined && initialState.link !== "",
    fileId: initialState.fileId !== undefined && initialState.fileId !== "",
    subreddit: initialState.subreddit !== "",
    nsfw: true,
    spoilers: true,
    originalContent: true,
    repliesToInbox: true,
    account: initialState.account !== "",
    // Not 100% accurate, but good enough
    day: false,
    hour: initialState.hour !== undefined,
    minute: initialState.minute !== undefined,
    text: initialState.text !== undefined && initialState.text !== "",
    postDeletionEnabled: true,
    postDeletionKarmaThresholdEnabled: true,
    autodeletionIntervalInHours: true,
    autodeletionKarmaThreshold: true,
    addComment: true,
    comment: initialState.comment !== undefined && initialState.comment !== "",
    flairId: initialState.flairId !== undefined,
  };
}
