import type { GatsbyConfig, PluginRef } from "gatsby";

const buildEnv = process.env["BUILD_ENV"];

console.warning(`Buildenv is ${buildEnv}`);

let additionalPlugins: PluginRef[] = [];

if (buildEnv !== "prod") {
  additionalPlugins.push("gatsby-plugin-no-index");
}

const config: GatsbyConfig = {
  flags: {
    DEV_SSR: true,
  },
  siteMetadata: {
    title: `PostDaddy`,
    siteUrl: `https://postdaddy.com`,
    image: "/favicon.svg",
    description: "...",
  },
  // More easily incorporate content into your pages through automatic TypeScript type generation and better GraphQL IntelliSense.
  // If you use VSCode you can also use the GraphQL plugin
  // Learn more at: https://gatsby.dev/graphql-typegen
  graphqlTypegen: true,
  plugins: [
    {
      resolve: "@chakra-ui/gatsby-plugin",
      options: {
        // /**
        //  * @property {boolean} [resetCSS=true]
        //  * if false, this plugin will not use `<CSSReset />
        //  */
        // resetCSS: true,
        // /**
        //  * @property {boolean} [isUsingColorMode=true]
        //  * if false, this plugin will not use <ColorModeProvider />
        //  */
        // isUsingColorMode: true,
      },
    },
    "gatsby-plugin-emotion",
    // {
    //   resolve: "gatsby-plugin-manifest",
    //   options: {
    //     icon: "src/images/icon.svg",
    //     theme_color: "#2b6cb0",
    //     background_color: "#2b6cb0",
    //   },
    // },
    {
      resolve: `gatsby-env-variables`,
      options: {
        envFolderPath: `config/`,
      },
    },
    ...additionalPlugins,
  ],
};

export default config;
