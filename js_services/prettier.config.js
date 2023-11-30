/** @type {import("prettier").Options} */
export default {
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindFunctions: ["clsx", "twJoin", "twMerge", "cn", "cva"],
};
