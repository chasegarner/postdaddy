const path = require("path");
const webpack = require("webpack");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const CopyPlugin = require("copy-webpack-plugin");

module.exports = (env) => {
  console.log(`Compilation mode is "${env.mode}"`);
  const isDevelopment = env.mode === "development";
  return {
    mode: isDevelopment ? "development" : "production",
    optimization: {
      usedExports: true,
      runtimeChunk: "single",
      splitChunks: {
        chunks: "all",
      },
    },
    entry: "./src/index.tsx",
    devtool: isDevelopment ? "inline-source-map" : false,
    devServer: {
      static: "./dist",
      historyApiFallback: {
        index: "/",
      },
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          use: "ts-loader",
          exclude: /node_modules/,
        },
        {
          test: /\.(png|svg|jpg|jpeg|gif)$/i,
          type: "asset/resource",
        },
        {
          test: /\.css$/i,
          use: ["style-loader", "css-loader"],
        },
      ],
    },
    resolve: {
      extensions: [".tsx", ".ts", ".js"],
    },
    output: {
      filename: "[name].bundle.js",
      path: path.resolve(__dirname, "dist"),
      clean: true,
      publicPath: "/",
    },
    plugins: [
      new HtmlWebpackPlugin({
        template: "public/index.html",
      }),
      new MiniCssExtractPlugin(),
      new CopyPlugin({
        patterns: [
          { from: "static", to: "static" },
          { from: "public/config.json", to: "config.json" },
        ],
      }),
      new webpack.EnvironmentPlugin({
        GIT_VERSION: git("describe --always"),
      }),
    ],
  };
};

const child_process = require("child_process");
function git(command) {
  return "a2";
  return child_process.execSync(`git ${command}`, { encoding: "utf8" }).trim();
}
