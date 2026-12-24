export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      ["site", "scripts", "gb", "gbc", "nes", "snes", "genesis"],
    ],
  },
};
