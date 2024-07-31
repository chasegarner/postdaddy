import React from "react";
import { StandalonePostState } from "../../../model/standalone";

type CampaignPostData = Partial<StandalonePostState> | undefined;

type CampaignContextType = {
  posts: Record<string, CampaignPostData>;
  createPost: () => string;
  updatePost: (id: string, data: CampaignPostData) => void;
  getPostKeys: () => string[];
  areAllPostsValid: () => boolean;
};

const defaultContext: CampaignContextType = {
  posts: {},
  createPost: () => "",
  updatePost: (id: string, data: CampaignPostData) => {},
  getPostKeys: () => [],
  areAllPostsValid: () => false,
} as const;

const CampaignFormContext = React.createContext(defaultContext);

export const useCampaignContext = () => React.useContext(CampaignFormContext);

type Props = {
  children: React.ReactElement;
};

export function CampaignContext(props: Props) {
  const [posts, setPosts] = React.useState<Record<string, CampaignPostData>>(
    {},
  );

  const createPost = React.useCallback(() => {
    const quickUuid = generateQuickGuid();
    updatePost(quickUuid, undefined);
    return quickUuid;
  }, [setPosts]);

  const updatePost = React.useCallback(
    (id: string, data: CampaignPostData) => {
      setPosts((prev) => ({ ...prev, [id]: data }));
    },
    [setPosts],
  );

  const getPostKeys = React.useCallback(() => {
    return Object.keys(posts);
  }, [posts]);

  const areAllPostsValid = React.useCallback(() => {
    return Object.values(posts).every((data) => data !== undefined);
  }, [posts]);

  return (
    <CampaignFormContext.Provider
      value={{ posts, createPost, getPostKeys, updatePost, areAllPostsValid }}
    >
      {props.children}
    </CampaignFormContext.Provider>
  );
}

function generateQuickGuid() {
  return (
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}
