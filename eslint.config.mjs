import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Formatting is Prettier's job: turn off the stylistic rules that would conflict with it.
  prettier,
  {
    rules: {
      // Object shapes are interfaces (and extend each other) rather than `type` aliases.
      "@typescript-eslint/consistent-type-definitions": ["error", "interface"],
      // Functions are `const` arrow functions, not hoisted `function` declarations.
      "func-style": ["error", "expression"],
      // Modules export named pieces only.
      "import/no-default-export": "error",
    },
  },
  {
    // Next.js and the tools' config files require a default export.
    files: [
      "*.config.{js,mjs,ts,mts}",
      "src/app/**/{page,layout,not-found,error,global-error,loading,template,default}.tsx",
      "src/app/**/{opengraph-image,twitter-image,icon,apple-icon}.tsx",
      "src/app/**/{sitemap,robots,manifest}.ts",
    ],
    rules: { "import/no-default-export": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "tmp/**",
    "output/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
  ]),
]);

export default eslintConfig;
